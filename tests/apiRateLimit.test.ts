import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import test from "node:test";
import mongoose, { type Mongoose, Types } from "mongoose";
import { NextRequest } from "next/server";
import { POST as demoLoginRoute } from "../app/api/auth/demo-login/route";
import { POST as loginRoute } from "../app/api/auth/login/route";
import { POST as logoutRoute } from "../app/api/auth/logout/route";
import { GET as getPatientsSearchRoute } from "../app/api/patients/search/route";
import { POST as postPatientsRoute } from "../app/api/patients/route";
import {
  createApiGuard,
  setApiRateLimitTestOverrides,
} from "../lib/apiRateLimit";
import { signToken } from "../lib/jwt";
import { MongoRateLimitStore } from "../lib/mongoRateLimitStore";
import { getClientIp, isNetlifyRuntime, RATE_LIMIT_POLICIES, validIp } from "../lib/rateLimit";
import UserModel from "../models/User";
import { createProxy } from "../proxy";
import { UserRole } from "../types";

interface StoredRateLimitDocument {
  _id: string;
  events?: Date[];
  accepted?: boolean;
  expiresAt: Date;
}

class InMemoryRateLimitCollection {
  readonly documents = new Map<string, StoredRateLimitDocument>();
  now = Date.parse("2026-12-21T18:00:00.000Z");

  async createIndex(): Promise<string> {
    return "prms_rate_limit_state_expires_at";
  }

  async findOneAndUpdate(
    filter: Record<string, unknown>,
    pipeline: Array<{ $set: Record<string, unknown> }>
  ): Promise<StoredRateLimitDocument | null> {
    const key = String(filter._id);
    const set = pipeline[0].$set;
    const eventCondition = (
      set.events as { $cond: [Record<string, unknown>, unknown, unknown] }
    ).$cond[0];
    const limit = Number((eventCondition.$lt as unknown[])[1]);
    const windowMilliseconds = Number(
      (set.expiresAt as { $add: unknown[] }).$add[1]
    );
    const existing = this.documents.get(key);
    const activeEvents = (existing?.events ?? []).filter(
      (event) => event.getTime() > this.now - windowMilliseconds
    );
    const accepted = activeEvents.length < limit;
    const events = accepted
      ? [...activeEvents, new Date(this.now)]
      : activeEvents;
    const expiryBase = accepted
      ? this.now
      : Math.max(...activeEvents.map((event) => event.getTime()));
    const updated: StoredRateLimitDocument = {
      _id: key,
      events,
      accepted,
      expiresAt: new Date(expiryBase + windowMilliseconds),
    };
    this.documents.set(key, updated);
    return updated;
  }
}

class EmptyCoordinationCollection {
  async findOne(): Promise<null> {
    return null;
  }
}

function installRateLimitDatabaseFake() {
  const rateLimitCollection = new InMemoryRateLimitCollection();
  const coordinationCollection = new EmptyCoordinationCollection();
  const database = {
    collection(name: string) {
      if (name === "prms_rate_limit_state") return rateLimitCollection;
      if (name === "prms_demo_write_coordination") return coordinationCollection;
      throw new Error(`Unexpected rate-limit collection: ${name}`);
    },
  };
  const previousConn = global.mongooseCache?.conn ?? null;
  const previousPromise = global.mongooseCache?.promise ?? null;
  const previousConnect = mongoose.connect;
  const cache = (global.mongooseCache ??= { conn: null, promise: null });
  cache.conn = {
    connection: {
      name: "prms_demo",
      readyState: 1,
      db: database,
    },
  } as unknown as Mongoose;
  cache.promise = null;
  mongoose.connect = (async () => {
    throw new Error("Unit test must reuse mocked mongoose cache.");
  }) as typeof mongoose.connect;
  return {
    rateLimitCollection,
    restore() {
      cache.conn = previousConn;
      cache.promise = previousPromise;
      mongoose.connect = previousConnect;
    },
  };
}

function collectApiRoutes(directory: string): string[] {
  const files: string[] = [];
  for (const entry of fs.readdirSync(directory, { withFileTypes: true })) {
    const fullPath = path.join(directory, entry.name);
    if (entry.isDirectory()) {
      files.push(...collectApiRoutes(fullPath));
    } else if (entry.name === "route.ts") {
      files.push(fullPath);
    }
  }
  return files;
}

function withProductionEnvironment(
  updates: Record<string, string | undefined>,
  run: () => Promise<void> | void
): Promise<void> {
  const previousNodeEnv = process.env.NODE_ENV;
  const previousValues = new Map<string, string | undefined>();
  for (const key of Object.keys(updates)) {
    previousValues.set(key, process.env[key]);
    const next = updates[key];
    if (next === undefined) delete process.env[key];
    else process.env[key] = next;
  }
  Reflect.set(process.env, "NODE_ENV", "production");

  return Promise.resolve()
    .then(() => run())
    .finally(() => {
      Reflect.set(process.env, "NODE_ENV", previousNodeEnv);
      for (const [key, value] of previousValues) {
        if (value === undefined) delete process.env[key];
        else process.env[key] = value;
      }
    });
}

test("every API route handler is wrapped by the shared server-side rate-limit guard", () => {
  const apiRoot = path.resolve(process.cwd(), "app", "api");
  const routeFiles = collectApiRoutes(apiRoot);
  assert.equal(routeFiles.length, 50);

  for (const routeFile of routeFiles) {
    const source = fs.readFileSync(routeFile, "utf8");
    const methodExports = [...source.matchAll(
      /export\s+const\s+(GET|POST|PUT|PATCH|DELETE|HEAD|OPTIONS)\s*=\s*([^\n;]+)/g
    )];
    const unwrappedFunctionExports = [...source.matchAll(
      /^\s*export\s+(?:async\s+)?function\s+(GET|POST|PUT|PATCH|DELETE|HEAD|OPTIONS)\b/gm
    )];
    assert.equal(
      unwrappedFunctionExports.length,
      0,
      `Found unwrapped function export in ${path.relative(process.cwd(), routeFile)}`
    );
    assert.ok(
      methodExports.length > 0,
      `No HTTP method exports found in ${path.relative(process.cwd(), routeFile)}`
    );
    for (const match of methodExports) {
      const rhs = match[2];
      assert.ok(
        rhs.startsWith("withProtectedApiRateLimit(") ||
          rhs.startsWith("withPublicApiRateLimit(") ||
          rhs.startsWith("withApiRateLimit("),
        `${path.relative(process.cwd(), routeFile)} export ${match[1]} must use shared API rate-limit wrapper`
      );
    }
  }
});


test("Netlify runtime detection and strict client IP validation reject spoofed, multiple, and malformed headers", () => {
  assert.equal(
    isNetlifyRuntime({
      SITE_ID: "site-123",
      SITE_NAME: "prms-demo",
      URL: "https://prms-demo.netlify.app",
    }),
    true
  );
  assert.equal(isNetlifyRuntime({ NETLIFY: "true" }), true);
  assert.equal(isNetlifyRuntime({}), false);

  const validIpv4 = new Request(
    "https://prms.example.test/api/auth/demo-login",
    {
      headers: { "x-nf-client-connection-ip": "198.51.100.42" },
    }
  );

  const validIpv6 = new Request(
    "https://prms.example.test/api/auth/demo-login",
    {
      headers: { "x-nf-client-connection-ip": "2001:db8::1" },
    }
  );

  assert.equal(
    getClientIp(validIpv4, { production: true, netlify: true }),
    "198.51.100.42"
  );
  assert.equal(
    getClientIp(validIpv6, { production: true, netlify: true }),
    "2001:db8::1"
  );

  assert.equal(validIp(" 198.51.100.42 "), null);
  assert.equal(validIp("198.51.100.42 "), null);

  const invalidCases: Array<Record<string, string>> = [
    {},
    { "x-forwarded-for": "198.51.100.42" },
    {
      "x-prms-edge-ip": "198.51.100.42",
      "x-real-ip": "198.51.100.42",
      "client-ip": "198.51.100.42",
    },
    { "x-nf-client-connection-ip": "198.51.100.42, 10.0.0.1" },
    { "x-nf-client-connection-ip": "198.51.100.42:443" },
    { "x-nf-client-connection-ip": "198.51.100.42 198.51.100.43" },
    { "x-nf-client-connection-ip": "192.168.01.1" },
    { "x-nf-client-connection-ip": "[2001:db8::1]" },
    { "x-nf-client-connection-ip": "2001:db8::1%eth0" },
    {
      "x-nf-client-connection-ip": "not-an-ip",
      "x-forwarded-for": "198.51.100.42",
    },
  ];

  for (const headers of invalidCases) {
    assert.equal(
      getClientIp(
        new Request(
          "https://prms.example.test/api/auth/demo-login",
          { headers }
        ),
        {
          production: true,
          netlify: true,
        }
      ),
      null,
      `Expected null for headers: ${JSON.stringify(headers)}`
    );
  }

  // Non-Netlify production fails closed even if the header is forged.
  assert.equal(
    getClientIp(validIpv4, { production: true, netlify: false }),
    null
  );

  // Valid IPv6 addresses, including embedded IPv4 and compressed forms.
  assert.equal(validIp("2001:db8::1"), "2001:db8::1");
  assert.equal(validIp("::ffff:192.0.2.1"), "::ffff:192.0.2.1");
  assert.equal(validIp("1:2:3:4:5:6:7::"), "1:2:3:4:5:6:7::");

  // Invalid IPv6 addresses.
  assert.equal(validIp("192.0.2.1::"), null);
  assert.equal(validIp("1:2:3:4:5:6:7:192.0.2.1"), null);
  assert.equal(validIp("2001:db8:::1"), null);
});

test("direct Serverless Route Handler invocations enforce rate limits and reject forged headers in production", async () => {
  await withProductionEnvironment(
    {
      SITE_ID: "site-123",
      SITE_NAME: "prms-demo",
      URL: "https://prms-demo.netlify.app",
      DEMO_MODE: "true",
      DEMO_MONGODB_URI: "mongodb://127.0.0.1:27017/prms_demo",
      APP_ORIGIN: "https://prms-demo.netlify.app",
    },
    async () => {
      assert.throws(
        () => setApiRateLimitTestOverrides({ demoResetLocked: async () => false }),
        /forbidden in production/
      );

      const previousError = console.error;
      console.error = () => undefined;
      try {
        // Forged x-forwarded-for and custom IP headers must fail closed at the Route Handler boundary.
        const forgedDemoLogin = await demoLoginRoute(
          new NextRequest("https://prms-demo.netlify.app/api/auth/demo-login", {
            method: "POST",
            headers: {
              "x-forwarded-for": "198.51.100.10",
              "x-real-ip": "198.51.100.10",
              "x-prms-edge-ip": "198.51.100.10",
              "client-ip": "198.51.100.10",
              "content-type": "application/json",
            },
            body: JSON.stringify({ role: UserRole.ADMIN }),
          })
        );
        assert.equal(forgedDemoLogin.status, 503);
        assert.deepEqual(await forgedDemoLogin.json(), {
          success: false,
          message: "Rate-limit enforcement is unavailable.",
          code: "CLIENT_IP_UNAVAILABLE",
          data: null,
        });

        const forgedLogin = await loginRoute(
          new NextRequest("https://prms-demo.netlify.app/api/auth/login", {
            method: "POST",
            headers: {
              "x-forwarded-for": "198.51.100.10",
              "content-type": "application/json",
            },
            body: JSON.stringify({ email: "x@example.test", password: "SyntheticPassword123" }),
          })
        );
        assert.equal(forgedLogin.status, 503);
        assert.equal((await forgedLogin.json()).code, "CLIENT_IP_UNAVAILABLE");

        const forgedLogout = await logoutRoute(
          new NextRequest("https://prms-demo.netlify.app/api/auth/logout", {
            method: "POST",
            headers: { "x-forwarded-for": "198.51.100.10" },
          })
        );
        assert.equal(forgedLogout.status, 503);
        assert.equal((await forgedLogout.json()).code, "CLIENT_IP_UNAVAILABLE");

        const forgedProtectedGet = await getPatientsSearchRoute(
          new NextRequest("https://prms-demo.netlify.app/api/patients/search", {
            headers: { "x-forwarded-for": "198.51.100.10" },
          })
        );
        assert.equal(forgedProtectedGet.status, 503);
        assert.equal((await forgedProtectedGet.json()).code, "CLIENT_IP_UNAVAILABLE");

        const forgedProtectedPost = await postPatientsRoute(
          new NextRequest("https://prms-demo.netlify.app/api/patients", {
            method: "POST",
            headers: { "x-forwarded-for": "198.51.100.10" },
          })
        );
        assert.equal(forgedProtectedPost.status, 503);
        assert.equal((await forgedProtectedPost.json()).code, "CLIENT_IP_UNAVAILABLE");
      } finally {
        console.error = previousError;
      }
    }
  );
});

test("end-to-end Netlify Serverless flow succeeds with trusted IP, persists MongoDB rate-limit records, expires windows, and blocks excess requests", async () => {
  const { rateLimitCollection, restore } = installRateLimitDatabaseFake();
  const previousFindOne = UserModel.findOne;
  const adminAccount = {
    _id: new Types.ObjectId("650000000000000000000001"),
    username: "greenfield-admin",
    email: "admin@greenfield.example.test",
    role: UserRole.ADMIN,
  };
  (UserModel as unknown as { findOne: () => unknown }).findOne = () => ({
    select: () => ({
      lean: () => ({
        exec: async () => adminAccount,
      }),
    }),
  });

  try {
    await withProductionEnvironment(
      {
        SITE_ID: "site-123",
        SITE_NAME: "prms-demo",
        URL: "https://prms-demo.netlify.app",
        DEMO_MODE: "true",
        DEMO_MONGODB_URI: "mongodb://127.0.0.1:27017/prms_demo",
        APP_ORIGIN: "https://prms-demo.netlify.app",
        JWT_SECRET: "0123456789abcdef0123456789abcdef",
      },
      async () => {
        const proxy = createProxy();

        // Cross-origin CSRF still rejected by proxy before reaching Route Handler.
        const csrfRejected = await proxy(
          new NextRequest("https://prms-demo.netlify.app/api/auth/demo-login", {
            method: "POST",
            headers: {
              origin: "https://evil.example.test",
              "x-nf-client-connection-ip": "198.51.100.24",
              "content-type": "application/json",
            },
            body: JSON.stringify({ role: UserRole.ADMIN }),
          })
        );
        assert.equal(csrfRejected.status, 403);
        assert.equal(rateLimitCollection.documents.size, 0);

        const makeTrustedDemoLogin = (ip = "198.51.100.24") =>
          new NextRequest("https://prms-demo.netlify.app/api/auth/demo-login", {
            method: "POST",
            headers: {
              origin: "https://prms-demo.netlify.app",
              "x-nf-client-connection-ip": ip,
              "x-forwarded-for": "203.0.113.99",
              "content-type": "application/json",
            },
            body: JSON.stringify({ role: UserRole.ADMIN }),
          });

        // Up to demoLogin limit (20 per 15 minutes): proxy passes, handler persists rate-limit entries and signs JWT cookie.
        for (let i = 0; i < RATE_LIMIT_POLICIES.demoLogin.limit; i += 1) {
          const req = makeTrustedDemoLogin("198.51.100.24");
          const proxyResult = await proxy(req);
          assert.equal(proxyResult.status, 200);
          const response = await demoLoginRoute(req);
          assert.equal(response.status, 200);
          const cookie = response.cookies.get("prms_token");
          assert.ok(cookie?.value);
        }

        // MongoDB rate-limit documents written for demoMutation, demoLogin, and generalApi policies.
        const storedKeys = [...rateLimitCollection.documents.keys()];
        assert.ok(storedKeys.some((key) => key.startsWith("demoMutation:")));
        assert.ok(storedKeys.some((key) => key.startsWith("demoLogin:")));
        assert.ok(storedKeys.some((key) => key.startsWith("generalApi:")));
        assert.equal(storedKeys.some((key) => key.includes("198.51.100.24")), false);

        // 21st request from the same IP is rejected with 429 even if attacker spoofs x-forwarded-for.
        const throttledReq = makeTrustedDemoLogin("198.51.100.24");
        assert.equal((await proxy(throttledReq)).status, 200);
        const throttledRes = await demoLoginRoute(throttledReq);
        assert.equal(throttledRes.status, 429);

        // Requests from an IPv6 Netlify client are isolated and succeed independently.
        const ipv6Req = makeTrustedDemoLogin("2001:db8::9");
        assert.equal((await proxy(ipv6Req)).status, 200);
        assert.equal((await demoLoginRoute(ipv6Req)).status, 200);

        // After advancing past the 15-minute window, expired rate-limit records allow new requests.
        rateLimitCollection.now += 15 * 60_000 + 1;
        const afterExpiryReq = makeTrustedDemoLogin("198.51.100.24");
        assert.equal((await demoLoginRoute(afterExpiryReq)).status, 200);

        // Demo mutation limit (60 per minute) enforces independently on state-changing requests.
        const adminJwt = await signToken({
          userId: String(adminAccount._id),
          email: adminAccount.email,
          role: UserRole.ADMIN,
        });
        const guard = createApiGuard();
        for (let i = 0; i < RATE_LIMIT_POLICIES.demoMutation.limit; i += 1) {
          const blocked = await guard(
            new NextRequest("https://prms-demo.netlify.app/api/patients", {
              method: "POST",
              headers: {
                origin: "https://prms-demo.netlify.app",
                "x-nf-client-connection-ip": "198.51.100.50",
                cookie: `prms_token=${adminJwt}`,
              },
            }),
            "protected"
          );
          assert.equal(blocked, null);
        }
        const mutationBlocked = await guard(
          new NextRequest("https://prms-demo.netlify.app/api/patients", {
            method: "POST",
            headers: {
              origin: "https://prms-demo.netlify.app",
              "x-nf-client-connection-ip": "198.51.100.50",
              cookie: `prms_token=${adminJwt}`,
            },
          }),
          "protected"
        );
        assert.equal(mutationBlocked?.status, 429);
      }
    );
  } finally {
    (UserModel as unknown as { findOne: unknown }).findOne = previousFindOne;
    restore();
  }
});

test("MongoRateLimitStore expires inactive sliding-window records", async () => {
  const collection = new InMemoryRateLimitCollection();
  const store = new MongoRateLimitStore({
    collection: () => collection,
  } as unknown as ConstructorParameters<typeof MongoRateLimitStore>[0]);

  const first = await store.consume("demoLogin:test-key", 1, 60_000);
  assert.equal(first.success, true);
  assert.equal((await store.consume("demoLogin:test-key", 1, 60_000)).success, false);
  collection.now += 60_001;
  const expired = await store.consume("demoLogin:test-key", 1, 60_000);
  assert.equal(expired.success, true);
});

import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import test from "node:test";
import mongoose, { type Mongoose, Types } from "mongoose";
import { globSync } from "glob";
import { POST as demoLoginRoute } from "../app/api/auth/demo-login/route";
import { GET as getPatientsSearchRoute } from "../app/api/patients/search/route";
import { POST as postPatientsRoute } from "../app/api/patients/route";
import { UserRole } from "../types";
import UserModel from "../models/User";
import { MongoLoginAttemptStore, LOGIN_RATE_LIMIT_COLLECTION } from "../lib/loginRateLimit";
import { NextRequest, NextResponse } from "next/server";
import type { Db, Document } from "mongodb";
import { POST as logoutRoute } from "../app/api/auth/logout/route";
import { GET as expiredSessionRoute } from "../app/session-expired/route";
import { createProxy } from "../proxy";
const proxy = createProxy();
import { AUTH_COOKIE_OPTIONS } from "../lib/authCookie";
import { signToken } from "../lib/jwt";
import { POST as loginRoute } from "../app/api/auth/login/route";
import {
  createApiGuard,
  enforceApiRateLimit,
  createMongoRateLimitCheck,
  setApiRateLimitTestOverrides,
  withApiRateLimit,
  type ApiRateLimitDependencies,
} from "../lib/apiRateLimit";
import {
  API_RATE_LIMIT_COLLECTION,
  DEMO_RATE_LIMIT_COLLECTION,
  API_RATE_LIMIT_TTL_INDEX,
  MongoRateLimitStore,
} from "../lib/mongoRateLimitStore";
import {
  getClientIp,
  validIp,
  RATE_LIMIT_POLICIES,
  getTrustedClientIp,
  isNetlifyRuntime,
  type RateLimitPolicy,
  type RateLimitResult,
} from "../lib/rateLimit";

interface StateDocument {
  _id: string;
  events: Date[];
  accepted: boolean;
  expiresAt: Date;
}

class AtomicCollectionFake {
  readonly documents = new Map<string, StateDocument>();
  readonly indexes: Array<{ keys: Document; options: Document }> = [];
  now = Date.parse("2026-12-24T00:00:00.000Z");
  fail = false;

  async createIndex(keys: Document, options: Document): Promise<string> {
    if (this.fail) throw new Error("synthetic store outage");
    this.indexes.push({ keys, options });
    return String(options.name);
  }

  async findOneAndUpdate(
    filter: { _id: string },
    pipeline: Document[]
  ): Promise<StateDocument | null> {
    if (this.fail) throw new Error("synthetic store outage");
    const set = pipeline[0].$set as Document;
    const limit = Number((set.accepted as { $lt: unknown[] }).$lt[1]);
    const windowMs = Number((set.expiresAt as { $add: unknown[] }).$add[1]);
    const old = this.documents.get(filter._id);
    const events = (old?.events ?? []).filter((event) => event.getTime() > this.now - windowMs);
    const accepted = events.length < limit;
    const nextEvents = accepted ? [...events, new Date(this.now)] : events;
    const state: StateDocument = {
      _id: filter._id,
      events: nextEvents,
      accepted,
      expiresAt: new Date((nextEvents[0]?.getTime() ?? this.now) + windowMs),
    };
    this.documents.set(filter._id, state);
    return state;
  }
}

function makeStore() {
  const collection = new AtomicCollectionFake();
  const database = {
    collection: () => collection,
  } as unknown as Db;
  return { collection, store: new MongoRateLimitStore(database, API_RATE_LIMIT_COLLECTION) };
}

function apiRequest(headers: Record<string, string> = {}): NextRequest {
  return new NextRequest("https://prms.example.test/api/patients", { headers });
}

function success(limit: number): RateLimitResult {
  return { success: true, limit, remaining: limit - 1, reset: Date.now() + 60_000 };
}

async function withEnvironment(
  values: Record<string, string | undefined>,
  run: () => Promise<void> | void
): Promise<void> {
  const previous = new Map<string, string | undefined>();
  for (const [key, value] of Object.entries(values)) {
    previous.set(key, process.env[key]);
    if (value === undefined) delete process.env[key];
    else process.env[key] = value;
  }
  try {
    await run();
  } finally {
    for (const [key, value] of previous) {
      if (value === undefined) delete process.env[key];
      else process.env[key] = value;
    }
  }
}

test("only login and logout are exempt from API rate-limit wrapping", () => {
  const expectedExemptions = new Set([
    "app/api/auth/login/route.ts",
    "app/api/auth/logout/route.ts",
  ]);
  const foundExemptions = new Set<string>();
  const routeFiles = globSync("app/api/**/route.ts", { cwd: process.cwd(), absolute: true });
  assert.ok(routeFiles.length > 0);
  assert.equal(routeFiles.length, 50);
  for (const routeFile of routeFiles) {
    const source = fs.readFileSync(routeFile, "utf8");
    const relative = path.relative(process.cwd(), routeFile).replaceAll(path.sep, "/");
    assert.doesNotMatch(source, /^\s*export\s+(?:async\s+)?function\s+(?:GET|POST|PUT|PATCH|DELETE|HEAD|OPTIONS)\b/m);
    const exports = [...source.matchAll(/export\s+const\s+(GET|POST|PUT|PATCH|DELETE|HEAD|OPTIONS)\s*=\s*([^\n;]+)/g)];
    assert.ok(exports.length > 0, `${relative} has no explicit HTTP method exports`);
    if (expectedExemptions.has(relative)) {
      foundExemptions.add(relative);
      assert.equal(exports.length, 1, `${relative} must expose one HTTP method`);
      assert.equal(exports[0][1], "POST", `${relative} must expose POST`);
      assert.doesNotMatch(exports[0][2], /with(?:Api|ProtectedApi|PublicApi)RateLimit/);
      if (relative === "app/api/auth/login/route.ts") {
        assert.match(exports[0][2], /^createLoginPost\(/);
      }
      if (relative === "app/api/auth/logout/route.ts") {
        assert.doesNotMatch(source, /from\s+["'][^"']*lib\/(?:apiRateLimit|mongoRateLimitStore)["']/);
      }
      continue;
    }
    for (const [, method, expression] of exports) {
      assert.match(expression, /^with(?:ProtectedApi|PublicApi)RateLimit\(/, `${relative} ${method} must use the shared limiter`);
      if (["POST", "PUT", "PATCH", "DELETE"].includes(method)) {
        assert.match(expression, /^with(?:ProtectedApi|PublicApi)RateLimit\(withDemoWriterPermit\(/);
      }
    }
  }
  assert.deepEqual([...foundExemptions].sort(), [...expectedExemptions].sort());
});

test("DashboardShell delegates logout to the shared LogoutButton", () => {
  const shell = fs.readFileSync(
    path.join(process.cwd(), "components/layout/DashboardShell.tsx"),
    "utf8"
  );
  assert.match(shell, /import LogoutButton from "@\/components\/ui\/LogoutButton"/);
  assert.doesNotMatch(shell, /fetch\s*\(\s*["'`]\/api\/auth\/logout/);
  assert.doesNotMatch(shell, /handleSignOut/);
});

test("logout clears the cookie without consulting the rate-limit store or reading a body", async () => {
  let storeCalls = 0;
  setApiRateLimitTestOverrides({
    rateLimit: async () => {
      storeCalls += 1;
      throw new Error("synthetic MongoDB outage");
    },
  });
  try {
    const response = await logoutRoute(new NextRequest("https://prms.example.test/api/auth/logout", {
      method: "POST",
      body: "not-json-and-not-read",
    }));
    const setCookie = response.headers.get("set-cookie") ?? "";
    assert.equal(response.status, 200);
    assert.equal(storeCalls, 0);
    assert.match(setCookie, /^prms_token=;/);
    assert.match(setCookie, /Path=\//i);
    assert.match(setCookie, /Max-Age=0/i);
    assert.match(setCookie, /Expires=Thu, 01 Jan 1970 00:00:00 GMT/i);
    assert.match(setCookie, /HttpOnly/i);
    assert.match(setCookie, /SameSite=lax/i);
    assert.equal(/; Secure/i.test(setCookie), AUTH_COOKIE_OPTIONS.secure);
  } finally {
    setApiRateLimitTestOverrides(null);
  }
});

test("logout succeeds when the configured rate-limit store throws on every call", async () => {
  let calls = 0;
  setApiRateLimitTestOverrides({
    rateLimit: async () => {
      calls += 1;
      throw new Error("store unavailable");
    },
    getClientIp: () => {
      calls += 1;
      return null;
    },
  });
  try {
    const response = await logoutRoute(new NextRequest("https://prms.example.test/api/auth/logout", { method: "POST" }));
    assert.equal(response.status, 200);
    const cookie = response.headers.get("set-cookie") ?? "";
    assert.match(cookie, /^prms_token=;/);
    assert.match(cookie, /Max-Age=0/i);
    assert.match(cookie, /Expires=Thu, 01 Jan 1970 00:00:00 GMT/i);
    assert.equal(calls, 0);
  } finally {
    setApiRateLimitTestOverrides(null);
  }
});

test("stale dashboard sessions clear the cookie before redirecting to login", async () => {
  const layoutSource = fs.readFileSync(
    path.join(process.cwd(), "app/dashboard/layout.tsx"),
    "utf8"
  );
  assert.match(layoutSource, /if\s*\(!user\)\s*redirect\(["']\/session-expired["']\)/);

  const response = expiredSessionRoute(
    new NextRequest("https://prms.example.test/session-expired")
  );
  const setCookie = response.headers.get("set-cookie") ?? "";
  assert.equal(response.status, 307);
  assert.equal(response.headers.get("location"), "https://prms.example.test/login");
  assert.match(setCookie, /^prms_token=;/);
  assert.match(setCookie, /Max-Age=0/i);
  assert.match(setCookie, /Expires=Thu, 01 Jan 1970 00:00:00 GMT/i);
});

test("proxy redirects dashboard requests without the cleared cookie to login", async () => {
  const response = await proxy(new NextRequest("https://prms.example.test/dashboard"));
  assert.equal(response.status, 307);
  assert.equal(response.headers.get("location"), "https://prms.example.test/login");
});

test("MongoDB store enforces both configured thresholds and records the TTL index", async () => {
  const { collection, store } = makeStore();
  for (const [name, limit] of [["user", 120], ["ip", 300]] as const) {
    for (let attempt = 0; attempt < limit; attempt += 1) {
      assert.equal((await store.consume(name, limit, 60_000)).success, true);
    }
    assert.equal((await store.consume(name, limit, 60_000)).success, false);
  }
  assert.equal(collection.indexes.length, 1);
  assert.deepEqual(collection.indexes[0], {
    keys: { expiresAt: 1 },
    options: { expireAfterSeconds: 0, name: API_RATE_LIMIT_TTL_INDEX },
  });
  assert.equal(API_RATE_LIMIT_COLLECTION, "prms_api_rate_limit_state");
});

test("sliding-window expiry admits requests after the window expires", async () => {
  const { collection, store } = makeStore();
  assert.equal((await store.consume("expiry-key", 1, 1_000)).success, true);
  assert.equal((await store.consume("expiry-key", 1, 1_000)).success, false);
  collection.now += 1_001;
  assert.equal((await store.consume("expiry-key", 1, 1_000)).success, true);
});

test("trusted IP parsing rejects spoofed, multi-value, padded, and invalid headers", () => {
  const rawHeader = (name: string, value: string) => ({
    headers: { get: (headerName: string) => headerName === name ? value : null },
  }) as unknown as Request;
  for (const value of ["198.51.100.1, 10.0.0.1", " 198.51.100.1", "198.51.100.1 ", "not-an-ip", "198.51.100.1:443"]) {
    const request = rawHeader("x-nf-client-connection-ip", value);
    assert.equal(getClientIp(request, { production: true, netlify: true }), null, value);
  }
  assert.equal(getClientIp(rawHeader("x-forwarded-for", "198.51.100.1, 10.0.0.1"), { production: false, netlify: false }), null);
  assert.equal(getClientIp(new Request("https://prms.example.test/api", {
    headers: { "x-nf-client-connection-ip": "2001:db8::1" },
  }), { production: true, netlify: true }), "2001:db8::1");
});

test("Netlify detection recognizes each supported signal", () => {
  assert.equal(isNetlifyRuntime({ PRMS_NETLIFY_RUNTIME: "true" }), true);
  assert.equal(isNetlifyRuntime({ NETLIFY: "true" }), true);
  assert.equal(isNetlifyRuntime({
    SITE_ID: "site-id",
    SITE_NAME: "site-name",
    URL: "https://example.netlify.app",
  }), true);
  assert.equal(isNetlifyRuntime({ SITE_ID: " ", SITE_NAME: "name", URL: "url" }), false);
  assert.equal(isNetlifyRuntime({}), false);
});

test("missing Netlify IP logs expected header, safe detection signal, and fails login and API closed", async () => {
  const originalError = console.error;
  const logged: unknown[][] = [];
  console.error = (...values: unknown[]) => logged.push(values);
  const privateSiteId = "private-netlify-site-id";
  const privateSiteName = "private-netlify-site-name";
  const privateUrl = "https://private-netlify-site.example";

  try {
    await withEnvironment({
      NODE_ENV: "production",
      PRMS_NETLIFY_RUNTIME: undefined,
      NETLIFY: undefined,
      SITE_ID: privateSiteId,
      SITE_NAME: privateSiteName,
      URL: privateUrl,
    }, async () => {
      const request = new NextRequest("https://prms.example.test/api/patients", {
        method: "POST",
        headers: {
          "x-forwarded-for": "198.51.100.77",
          origin: "https://prms.example.test",
          "content-type": "application/json",
        },
        body: JSON.stringify({}),
      });
      assert.equal(getTrustedClientIp(request), null);

      const apiResponse = await enforceApiRateLimit(request, {
        rateLimit: async () => success(300),
      });
      assert.equal(apiResponse?.status, 503);

      const loginResponse = await loginRoute(new NextRequest("https://prms.example.test/api/auth/login", {
        method: "POST",
        headers: { "content-type": "application/json", "x-forwarded-for": "198.51.100.77" },
        body: JSON.stringify({ email: "test@example.test", password: "SyntheticPassword123" }),
      }));
      assert.equal(loginResponse.status, 503);
    });
  } finally {
    console.error = originalError;
  }

  assert.equal(logged.length, 3);
  for (const [message, metadata] of logged) {
    assert.equal(message, "[rate-limit] trusted client IP unavailable");
    assert.deepEqual(metadata, {
      expectedHeader: "x-nf-client-connection-ip",
      netlifyDetected: true,
      netlifySignal: "SITE_ID/SITE_NAME/URL",
      signalPresence: {
        PRMS_NETLIFY_RUNTIME: false,
        NETLIFY: false,
        SITE_ID: true,
        SITE_NAME: true,
        URL: true,
      },
    });
  }
  const serializedLogs = JSON.stringify(logged);
  assert.equal(serializedLogs.includes(privateSiteId), false);
  assert.equal(serializedLogs.includes(privateSiteName), false);
  assert.equal(serializedLogs.includes(privateUrl), false);
  assert.equal(serializedLogs.includes("198.51.100.77"), false);
});

test("every API route handler is wrapped by the shared server-side rate-limit guard", () => {
  const files = globSync("app/api/**/route.ts", { cwd: process.cwd(), absolute: true });
  assert.equal(files.length, 50);
  for (const file of files) {
    const relative = path.relative(process.cwd(), file).replaceAll(path.sep, "/");
    const source = fs.readFileSync(file, "utf8");
    const methods = [...source.matchAll(/^export\s+const\s+(GET|POST|PUT|PATCH|DELETE|HEAD|OPTIONS)\s*=\s*([\s\S]*?);/gm)];
    assert.doesNotMatch(source, /^\s*export\s+(?:async\s+)?function\s+(?:GET|POST|PUT|PATCH|DELETE|HEAD|OPTIONS)\b/m);
    assert.ok(methods.length > 0, relative);
    if (relative === "app/api/auth/login/route.ts" || relative === "app/api/auth/logout/route.ts") continue;
    for (const [, , expression] of methods) {
      assert.match(expression, /^with(?:ProtectedApi|PublicApi)RateLimit\(/, relative);
    }
  }
});

test("no runtime source file outside rateLimit reads NETLIFY directly", () => {
  const files = globSync("**/*.{ts,tsx,js,jsx,mjs,cjs}", {
    cwd: process.cwd(),
    absolute: true,
    ignore: ["node_modules/**", ".next/**", ".git/**", "tests/**"],
  });
  const pattern = new RegExp(["process", "\\.env\\.", "NETLIFY\\b"].join(""));
  const violations = files.filter((file) => {
    const relative = path.relative(process.cwd(), file).replaceAll(path.sep, "/");
    return relative !== "lib/rateLimit.ts" && pattern.test(fs.readFileSync(file, "utf8"));
  });
  assert.deepEqual(violations, []);
});

test("authenticated requests consume the IP and verified-user buckets", async () => {
  const calls: Array<[RateLimitPolicy, string]> = [];
  const dependencies: ApiRateLimitDependencies = {
    getClientIp: () => "198.51.100.9",
    getVerifiedUserId: async () => "650000000000000000000001",
    rateLimit: async (policy, identifier) => {
      calls.push([policy, identifier]);
      return success(policy === "generalApi" ? 300 : 120);
    },
  };
  assert.equal(await enforceApiRateLimit(apiRequest(), dependencies), null);
  assert.deepEqual(calls, [
    ["generalApi", "198.51.100.9"],
    ["authenticatedApi", "650000000000000000000001"],
  ]);
});

test("only the verified JWT payload supplies a user bucket", async () => {
  const userId = "650000000000000000000001";
  const validToken = await signToken({ userId, email: "verified@example.test", role: UserRole.DOCTOR });
  const calls: Array<[RateLimitPolicy, string]> = [];
  const rateLimit: ApiRateLimitDependencies["rateLimit"] = async (policy, identifier) => {
    calls.push([policy, identifier]);
    return success(policy === "generalApi" ? 300 : 120);
  };
  await enforceApiRateLimit(apiRequest({ cookie: `prms_token=${validToken}` }), {
    getClientIp: () => "198.51.100.9",
    rateLimit,
  });
  assert.deepEqual(calls, [
    ["generalApi", "198.51.100.9"],
    ["authenticatedApi", userId],
  ]);

  calls.length = 0;
  await enforceApiRateLimit(apiRequest({ cookie: "prms_token=forged.payload.value" }), {
    getClientIp: () => "198.51.100.9",
    rateLimit,
  });
  assert.deepEqual(calls, [["generalApi", "198.51.100.9"]]);
});

test("authenticated user threshold returns 429 while the IP check still runs", async () => {
  const calls: RateLimitPolicy[] = [];
  const denied = { success: false, limit: 120, remaining: 0, reset: Date.now() + 60_000 };
  const response = await enforceApiRateLimit(apiRequest(), {
    getClientIp: () => "198.51.100.9",
    getVerifiedUserId: async () => "650000000000000000000001",
    rateLimit: async (policy) => {
      calls.push(policy);
      return policy === "authenticatedApi" ? denied : success(300);
    },
  });
  assert.equal(response?.status, 429);
  assert.deepEqual(calls, ["generalApi", "authenticatedApi"]);
});

test("store outages fail closed with a generic response and secret-free log", async () => {
  const originalError = console.error;
  const logged: unknown[][] = [];
  console.error = (...values: unknown[]) => logged.push(values);
  try {
    const response = await enforceApiRateLimit(apiRequest(), {
      getClientIp: () => "198.51.100.9",
      getVerifiedUserId: async () => null,
      rateLimit: async () => { throw new Error("mongodb://sensitive.example/secret"); },
    });
    assert.equal(response?.status, 503);
    assert.deepEqual(await response?.json(), {
      success: false,
      message: "Rate-limit enforcement is unavailable.",
      data: null,
    });
    assert.deepEqual(logged, [["[api-rate-limit] MongoDB store unavailable"]]);
  } finally {
    console.error = originalError;
  }
});

test("wrapped handlers preserve dynamic route context arguments", async () => {
  let received: unknown;
  setApiRateLimitTestOverrides({
    getClientIp: () => "198.51.100.1",
    getVerifiedUserId: async () => null,
    rateLimit: async () => success(300),
  });
  const wrapped = withApiRateLimit(async (_request: NextRequest, context: { params: Promise<{ id: string }> }) => {
    received = context;
    return NextResponse.json({ ok: true });
  });
  const expected = { params: Promise.resolve({ id: "item-1" }) };
  try {
    const response = await wrapped(apiRequest(), expected);
    assert.equal(response.status, 200);
    assert.equal(received, expected);
  } finally {
    setApiRateLimitTestOverrides(null);
  }
});

test("rate-limit identifiers are hashed before reaching the MongoDB key", async () => {
  const { collection, store } = makeStore();
  const check = createMongoRateLimitCheck(store);
  await check("authenticatedApi", "user-id-secret");
  const key = [...collection.documents.keys()][0];
  assert.match(key, /^authenticatedApi:[a-f0-9]{64}$/);
  assert.equal(key.includes("user-id-secret"), false);
});

function withProductionEnvironment(values: Record<string, string | undefined>, run: () => Promise<void> | void) {
  return withEnvironment({ ...values, NODE_ENV: "production" }, run);
}

function installRateLimitDatabaseFake() {
  const rateLimitCollection = new AtomicCollectionFake();
  const permits = new Map<string, object>();
  const session = () => ({
    withTransaction: async (operation: () => Promise<unknown>) => operation(),
    endSession: async () => undefined,
    inTransaction: () => false,
  });
  const coordination = {
    findOne: async () => null,
    updateOne: async () => ({}),
    findOneAndUpdate: async () => ({}),
  };
  const permitCollection = {
    findOneAndUpdate: async (filter: { _id: string }) => {
      const permit = {};
      permits.set(filter._id, permit);
      return permit;
    },
    findOne: async (filter: { _id: string }) => permits.get(filter._id) ?? null,
    deleteOne: async (filter: { _id: string }) => permits.delete(filter._id),
  };
  const database = {
    client: { startSession: session },
    collection(name: string) {
      if (name === DEMO_RATE_LIMIT_COLLECTION) return rateLimitCollection;
      if (name === "prms_demo_write_coordination") return coordination;
      if (name === "prms_demo_writer_permits") return permitCollection;
      throw new Error("Unexpected collection: " + name);
    },
  };
  const previousConn = global.mongooseCache?.conn ?? null;
  const previousPromise = global.mongooseCache?.promise ?? null;
  const previousConnect = mongoose.connect;
  const cache = (global.mongooseCache ??= { conn: null, promise: null });
  cache.conn = {
    connection: { name: "prms_demo", readyState: 1, db: database, startSession: async () => session() },
  } as unknown as Mongoose;
  cache.promise = null;
  mongoose.connect = (async () => { throw new Error("Unit test must reuse mocked mongoose cache."); }) as typeof mongoose.connect;
  return {
    rateLimitCollection,
    restore() {
      cache.conn = previousConn;
      cache.promise = previousPromise;
      mongoose.connect = previousConnect;
    },
  };
}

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
        assert.equal(forgedLogin.headers.get("x-login-diagnostic-code"), "LOGIN_LIMITER_UNEXPECTED");

        const forgedLogout = await logoutRoute(
          new NextRequest("https://prms-demo.netlify.app/api/auth/logout", {
            method: "POST",
            headers: { "x-forwarded-for": "198.51.100.10" },
          })
        );
        assert.equal(forgedLogout.status, 200);
        assert.match(forgedLogout.headers.get("set-cookie") ?? "", /Max-Age=0/i);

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
  const collection = new AtomicCollectionFake();
  const store = new MongoRateLimitStore({
    collection: () => collection,
  } as unknown as ConstructorParameters<typeof MongoRateLimitStore>[0], API_RATE_LIMIT_COLLECTION);

  const first = await store.consume("generalApi:test-key", 1, 60_000);
  assert.equal(first.success, true);
  assert.equal((await store.consume("generalApi:test-key", 1, 60_000)).success, false);
  collection.now += 60_001;
  const expired = await store.consume("generalApi:test-key", 1, 60_000);
  assert.equal(expired.success, true);
});


test("API, staff login, and demo rate limiters use distinct MongoDB collections", async () => {
  const names: string[] = [];
  const fake = new AtomicCollectionFake();
  const database = {
    collection(name: string) {
      names.push(name);
      if (name === LOGIN_RATE_LIMIT_COLLECTION) throw new Error("login collection observed");
      return fake;
    },
  } as unknown as Db;
  const api = new MongoRateLimitStore(database, API_RATE_LIMIT_COLLECTION);
  const demo = new MongoRateLimitStore(database, DEMO_RATE_LIMIT_COLLECTION);
  const login = new MongoLoginAttemptStore(database);
  await api.consume("generalApi:collection-check", 1, 60_000);
  await demo.consume("demoLogin:collection-check", 1, 60_000);
  await assert.rejects(() => login.consumeIpAttempt("198.51.100.1"), /login collection observed/);
  assert.deepEqual(new Set(names), new Set([
    API_RATE_LIMIT_COLLECTION, LOGIN_RATE_LIMIT_COLLECTION, DEMO_RATE_LIMIT_COLLECTION,
  ]));
  assert.equal(new Set([API_RATE_LIMIT_COLLECTION, LOGIN_RATE_LIMIT_COLLECTION, DEMO_RATE_LIMIT_COLLECTION]).size, 3);
});

import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import test from "node:test";
import { globSync } from "glob";
import { NextRequest, NextResponse } from "next/server";
import type { Db, Document } from "mongodb";
import { POST as logoutRoute } from "../app/api/auth/logout/route";
import { GET as expiredSessionRoute } from "../app/session-expired/route";
import { proxy } from "../proxy";
import { AUTH_COOKIE_OPTIONS } from "../lib/authCookie";
import { signToken } from "../lib/jwt";
import { POST as loginRoute } from "../app/api/auth/login/route";
import {
  enforceApiRateLimit,
  createMongoRateLimitCheck,
  setApiRateLimitTestOverrides,
  withApiRateLimit,
  type ApiRateLimitDependencies,
} from "../lib/apiRateLimit";
import {
  API_RATE_LIMIT_COLLECTION,
  API_RATE_LIMIT_TTL_INDEX,
  MongoRateLimitStore,
} from "../lib/mongoRateLimitStore";
import {
  getClientIp,
  getTrustedClientIp,
  isNetlifyRuntime,
  type RateLimitPolicy,
  type RateLimitResult,
} from "../lib/rateLimit";
import { UserRole } from "../types";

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
  return { collection, store: new MongoRateLimitStore(database) };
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
  for (const routeFile of routeFiles) {
    const source = fs.readFileSync(routeFile, "utf8");
    const relative = path.relative(process.cwd(), routeFile).replaceAll(path.sep, "/");
    const exports = [...source.matchAll(/export\s+const\s+(GET|POST|PUT|PATCH|DELETE|HEAD|OPTIONS)\s*=\s*([^\n;]+)/g)];
    assert.ok(exports.length > 0, `${relative} has no explicit HTTP method exports`);
    if (expectedExemptions.has(relative)) {
      foundExemptions.add(relative);
      assert.equal(exports.length, 1, `${relative} must expose one HTTP method`);
      assert.equal(exports[0][1], "POST", `${relative} must expose POST`);
      assert.doesNotMatch(exports[0][2], /withApiRateLimit/);
      if (relative === "app/api/auth/login/route.ts") {
        assert.match(exports[0][2], /^createLoginPost\(/);
      }
      if (relative === "app/api/auth/logout/route.ts") {
        assert.doesNotMatch(source, /from\s+["'][^"']*lib\/(?:apiRateLimit|mongoRateLimitStore)["']/);
      }
      continue;
    }
    for (const [, method, expression] of exports) {
      assert.match(expression, /^withApiRateLimit\(/, `${relative} ${method} must use the shared limiter`);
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

test("no source file outside rateLimit reads NETLIFY directly", () => {
  const files = globSync("**/*.{ts,tsx,js,jsx,mjs,cjs}", {
    cwd: process.cwd(),
    absolute: true,
    ignore: ["node_modules/**", ".next/**", ".git/**"],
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

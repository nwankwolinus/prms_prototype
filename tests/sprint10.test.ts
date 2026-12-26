import assert from "node:assert/strict";
import test from "node:test";
import { NextRequest } from "next/server";
import { POST as loginRoute } from "../app/api/auth/login/route";
import { createLoginPost } from "../lib/loginRoute";
import {
  LOGIN_LIMITER_DIAGNOSTIC_CODES,
  LoginRateLimiterError,
  MongoLoginAttemptStore,
  type LoginAttemptStore,
  type LoginRateLimitResult,
} from "../lib/loginRateLimit";
import type { Db } from "mongodb";
import { assertJwtSecretStrength } from "../lib/jwt";
import { validateMongoUri } from "../lib/mongodb";
import { createRateLimitService, getClientIp, getRateLimitHeaders, RATE_LIMIT_POLICIES, type RateLimitInstances } from "../lib/rateLimit";
import { RateLimitConfigurationError, RateLimitStorageUnavailableError } from "../lib/mongoRateLimitStore";
import {
  ApiRateLimitCategory,
  createApiGuard,
} from "../lib/apiRateLimit";
import { createProxy } from "../proxy";
import { hasTrustedRequestOrigin } from "../lib/requestOrigin";
import { getSeedConfiguration } from "../scripts/seedConfiguration";
import { buildManagementReportResponse } from "../services/reportingService";
import { LoginRequestSchema } from "../types/auth";
import { PROTECTED_ROUTES } from "../utils/constants";
import { UserRole } from "../types";

function createCountingRateLimiters(): RateLimitInstances {
  const counts = new Map<string, number>();
  const instance = (policy: keyof typeof RATE_LIMIT_POLICIES) => ({
    limit: async (identifier: string) => {
      const key = `${policy}:${identifier}`;
      const count = (counts.get(key) ?? 0) + 1;
      counts.set(key, count);
      const limit = RATE_LIMIT_POLICIES[policy].limit;
      return {
        success: count <= limit,
        limit,
        remaining: Math.max(0, limit - count),
        reset: Date.now() + 60_000,
      };
    },
  });
  return {
    login: instance("login"),
    demoLogin: instance("demoLogin"),
    authenticatedApi: instance("authenticatedApi"),
    generalApi: instance("generalApi"),
    demoMutation: instance("demoMutation"),
  };
}

function testProxy(overrides: Parameters<typeof createProxy>[0] = {}) {
  return {
    proxy: createProxy(overrides),
  };
}

function testApiGuard(overrides: Parameters<typeof createApiGuard>[0] = {}) {
  const rateLimiters = createCountingRateLimiters();
  return {
    guard: createApiGuard({
      rateLimit: createRateLimitService(rateLimiters),
      getClientIp: (request) => getClientIp(request, {
        production: false,
        netlify: false,
      }),
      demoResetLocked: async () => false,
      ...overrides,
    }),
  };
}

async function runProxyThenGuard(
  proxy: ReturnType<typeof createProxy>,
  guard: ReturnType<typeof createApiGuard>,
  request: NextRequest,
  category: ApiRateLimitCategory
): Promise<Response> {
  const proxyResponse = await proxy(request);
  if (proxyResponse.status !== 200) return proxyResponse;
  const blocked = await guard(request, category);
  return blocked ?? proxyResponse;
}

function loginRequest(ip = "203.0.113.10"): NextRequest {
  return new NextRequest("https://prms.example.test/api/auth/login", {
    method: "POST",
    headers: {
      origin: "https://prms.example.test",
      "x-forwarded-for": ip,
    },
  });
}

function createMemoryLoginStore(now: () => number): LoginAttemptStore {
  const windows = new Map<string, number[]>();
  const consume = (key: string, limit: number): LoginRateLimitResult => {
    const active = (windows.get(key) ?? []).filter((time) => time > now() - 15 * 60_000);
    const allowed = active.length < limit;
    if (allowed) active.push(now());
    windows.set(key, active);
    return { allowed, count: active.length, resetAt: (active[0] ?? now()) + 15 * 60_000 };
  };
  return {
    consumeIpAttempt: (ip) => Promise.resolve(consume(`ip:${ip}`, 20)),
    recordFailedAccountAttempt: (identifier) => Promise.resolve(consume(`account:${identifier.trim().toLowerCase()}`, 10)),
    resetAccountFailures: async (identifier) => { windows.delete(`account:${identifier.trim().toLowerCase()}`); },
  };
}

test("Sprint 10 login contract rejects malformed, oversized, and unknown input", () => {
  assert.equal(LoginRequestSchema.safeParse({
    email: "synthetic@example.test",
    password: "SyntheticPassword123",
  }).success, true);
  assert.equal(LoginRequestSchema.safeParse({
    email: "not-an-email",
    password: "SyntheticPassword123",
  }).success, false);
  assert.equal(LoginRequestSchema.safeParse({
    email: "synthetic@example.test",
    password: "SyntheticPassword123",
    role: "ADMIN",
  }).success, false);
  assert.equal(LoginRequestSchema.safeParse({
    email: "synthetic@example.test",
    password: "x".repeat(129),
  }).success, false);
});

test("Sprint 10 login route rejects unknown fields before authentication", async () => {
  const response = await loginRoute(new NextRequest("http://localhost:3000/api/auth/login", {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({
      email: "synthetic@example.test",
      password: "SyntheticPassword123",
      role: "ADMIN",
    }),
  }));
  assert.equal(response.status, 400);
});

test("login diagnostics expose safe stage outcomes and final status only", async () => {
  const originalInfo = console.info;
  const events: string[] = [];
  console.info = (...values: unknown[]) => { events.push(values.join(" ")); };
  try {
    const handler = createLoginPost({
      getIp: () => "198.51.100.8",
      getStore: async () => ({
        consumeIpAttempt: async () => ({ allowed: true, count: 1, resetAt: Date.now() + 60_000 }),
        recordFailedAccountAttempt: async () => ({ allowed: true, count: 1, resetAt: Date.now() + 60_000 }),
        resetAccountFailures: async () => undefined,
      }),
      authenticate: async () => ({
        success: false,
        message: "Invalid email or password.",
      }),
    });
    const response = await handler(new NextRequest("http://localhost/api/auth/login", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ email: "diagnostic-secret@example.test", password: "diagnostic-password" }),
    }));
    assert.equal(response.status, 401);
  } finally {
    console.info = originalInfo;
  }

  const output = events.join("\n");
  for (const stage of [
    "handler_entry",
    "client_ip_resolution",
    "login_attempt_store_connection",
    "authentication_service",
    "final_response_status",
  ]) assert.match(output, new RegExp(stage));
  assert.match(output, /\"status\":401/);
  assert.doesNotMatch(output, /diagnostic-secret@example\.test|diagnostic-password|198\.51\.100\.8/);
});

test("limiter 503 diagnostics identify connection, TTL, atomic, and unexpected failures safely", async () => {
  const originalInfo = console.info;
  const logLines: string[] = [];
  console.info = (...values: unknown[]) => { logLines.push(values.join(" ")); };
  const request = () => new NextRequest("http://localhost/api/auth/login", {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({ email: "private-user@example.test", password: "private-password" }),
  });
  const makeStore = (failAt: "ttl" | "atomic"): LoginAttemptStore => {
    const collection = {
      createIndex: async () => {
        if (failAt === "ttl") throw new Error("mongodb://private:credential@host/private-db");
        return "ttl-index";
      },
      findOneAndUpdate: async () => {
        if (failAt === "atomic") throw new Error("private counter detail");
        return { events: [new Date()], accepted: true, expiresAt: new Date() };
      },
      deleteOne: async () => ({ acknowledged: true, deletedCount: 0 }),
    };
    return new MongoLoginAttemptStore({ collection: () => collection } as unknown as Db);
  };
  const cases: Array<{
    expectedCode: string;
    getStore: () => Promise<LoginAttemptStore>;
  }> = [
    {
      expectedCode: LOGIN_LIMITER_DIAGNOSTIC_CODES.mongodbConnection,
      getStore: async () => { throw new LoginRateLimiterError(LOGIN_LIMITER_DIAGNOSTIC_CODES.mongodbConnection); },
    },
    {
      expectedCode: LOGIN_LIMITER_DIAGNOSTIC_CODES.ttlIndex,
      getStore: async () => makeStore("ttl"),
    },
    {
      expectedCode: LOGIN_LIMITER_DIAGNOSTIC_CODES.atomicCounter,
      getStore: async () => makeStore("atomic"),
    },
    {
      expectedCode: LOGIN_LIMITER_DIAGNOSTIC_CODES.unexpected,
      getStore: async () => ({
        consumeIpAttempt: async () => { throw new Error("secret raw database failure"); },
        recordFailedAccountAttempt: async () => ({ allowed: true, count: 1, resetAt: Date.now() }),
        resetAccountFailures: async () => undefined,
      }),
    },
  ];

  try {
    for (const failureCase of cases) {
      const handler = createLoginPost({
        getIp: () => "198.51.100.24",
        getStore: failureCase.getStore,
        authenticate: async () => ({ success: false, message: "Invalid email or password." }),
      });
      const response = await handler(request());
      assert.equal(response.status, 503);
      assert.equal(response.headers.get("x-login-diagnostic-code"), failureCase.expectedCode);
      const requestId = response.headers.get("x-request-id");
      assert.match(requestId ?? "", /^[0-9a-f-]{36}$/i);
      const responseText = await response.text();
      assert.match(responseText, /Login is temporarily unavailable\. Please try again later\./);
      assert.doesNotMatch(responseText, /private-user|private-password|198\.51\.100\.24|credential|private-db|counter detail|raw database failure/i);
      assert.ok(logLines.some((line) => line.includes(requestId ?? "missing-request-id")));
    }
  } finally {
    console.info = originalInfo;
  }
});

test("diagnostic 503 support leaves login rate limiting enforced", async () => {
  let authenticationCalls = 0;
  const handler = createLoginPost({
    getIp: () => "198.51.100.25",
    getStore: async () => ({
      consumeIpAttempt: async () => ({ allowed: false, count: 20, resetAt: Date.now() + 60_000 }),
      recordFailedAccountAttempt: async () => ({ allowed: true, count: 1, resetAt: Date.now() }),
      resetAccountFailures: async () => undefined,
    }),
    authenticate: async () => {
      authenticationCalls += 1;
      return { success: false, message: "Invalid email or password." };
    },
  });
  const response = await handler(new NextRequest("http://localhost/api/auth/login", {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({ email: "private-user@example.test", password: "private-password" }),
  }));
  assert.equal(response.status, 429);
  assert.equal(authenticationCalls, 0);
  assert.equal(response.headers.has("x-login-diagnostic-code"), false);
});

test("Sprint 10 origin policy accepts only the configured request origin", () => {
  const matchingRequest = new Request("https://prms.example.test/api/patients", {
    method: "POST",
    headers: { origin: "https://prms.example.test" },
  });
  assert.equal(hasTrustedRequestOrigin(matchingRequest, {
    configuredOrigin: "https://prms.example.test/",
    production: true,
  }), true);

  const mismatchedRequest = new Request("https://prms.example.test/api/patients", {
    method: "POST",
    headers: { origin: "https://attacker.example.test" },
  });
  assert.equal(hasTrustedRequestOrigin(mismatchedRequest, {
    configuredOrigin: "https://prms.example.test",
    production: true,
  }), false);

  const refererRequest = new Request("https://prms.example.test/api/patients", {
    method: "POST",
    headers: { referer: "https://prms.example.test/dashboard" },
  });
  assert.equal(hasTrustedRequestOrigin(refererRequest, {
    configuredOrigin: "https://prms.example.test",
    production: true,
  }), true);
  assert.equal(hasTrustedRequestOrigin(matchingRequest, { production: true }), false);
});

test("Sprint 10 Proxy blocks cross-origin mutations and protects clinical APIs", async () => {
  let rateLimitCalls = 0;
  const { proxy } = testProxy();
  const { guard } = testApiGuard({
    rateLimit: async () => {
      rateLimitCalls += 1;
      return { success: true, limit: 300, remaining: 299, reset: Date.now() + 60_000 };
    },
  });
  const rejected = await runProxyThenGuard(
    proxy,
    guard,
    new NextRequest("https://prms.example.test/api/auth/login", {
      method: "POST",
      headers: {
        origin: "https://attacker.example.test",
        "x-forwarded-for": "203.0.113.10",
      },
    }),
    "login"
  );
  assert.equal(rejected.status, 403);
  assert.equal(rateLimitCalls, 0);

  const accepted = await runProxyThenGuard(proxy, guard, loginRequest(), "login");
  assert.equal(accepted.status, 200);

  const protectedRoute = await proxy(new NextRequest(
    "https://prms.example.test/api/clinical-encounters"
  ));
  assert.equal(protectedRoute.status, 307);
  assert.equal(
    protectedRoute.headers.get("location"),
    "https://prms.example.test/login"
  );
});

test("Sprint 10 rate-limit policies use the configured sliding-window thresholds", () => {
  assert.deepEqual(RATE_LIMIT_POLICIES, {
    login: { limit: 5, window: "15 m" },
    demoLogin: { limit: 20, window: "15 m" },
    authenticatedApi: { limit: 120, window: "1 m" },
    generalApi: { limit: 300, window: "1 m" },
    demoMutation: { limit: 60, window: "1 m" },
  });
});

test("Sprint 10 client IP extraction trusts Netlify IP only on Netlify", () => {
  const netlifyRequest = new Request("https://prms.example.test/api/patients", {
    headers: { "x-nf-client-connection-ip": "198.51.100.24" },
  });
  assert.equal(getClientIp(netlifyRequest, { production: true, netlify: true }), "198.51.100.24");
  assert.equal(getClientIp(new Request(netlifyRequest.url, {
    headers: { "x-forwarded-for": "198.51.100.24" },
  }), { production: true, netlify: true }), null);
  assert.equal(getClientIp(new Request(netlifyRequest.url, {
    headers: {
      "x-nf-client-connection-ip": "not-an-ip",
      "x-forwarded-for": "198.51.100.24",
    },
  }), { production: true, netlify: true }), null);
  assert.equal(getClientIp(netlifyRequest, { production: true, netlify: false }), null);
  assert.equal(getClientIp(new Request(netlifyRequest.url, {
    headers: { "x-forwarded-for": "192.0.2.10, 10.0.0.1" },
  }), { production: false, netlify: false }), null);
});

test("Sprint 10 rate limiters enforce login and keep client-IP buckets independent", async () => {
  const limiter = createRateLimitService(createCountingRateLimiters());
  const loginIpA = Array.from({ length: 5 }, () => limiter("login", "203.0.113.1"));
  const allowed = await Promise.all(loginIpA);
  assert.equal(allowed.every((result) => result.success), true);
  assert.equal((await limiter("login", "203.0.113.1")).success, false);
  assert.equal((await limiter("login", "203.0.113.2")).success, true);

  const generalIpA = Array.from({ length: 300 }, () => limiter("generalApi", "203.0.113.1"));
  assert.equal((await Promise.all(generalIpA)).every((result) => result.success), true);
  assert.equal((await limiter("generalApi", "203.0.113.1")).success, false);
  assert.equal((await limiter("generalApi", "203.0.113.2")).success, true);
});

test("Sprint 10 general API policy applies once per request and separates client IPs", async () => {
  const { guard } = testApiGuard();
  const apiRequest = (ip: string) => new NextRequest(
    "https://prms.example.test/api/public-status",
    { headers: { "x-forwarded-for": ip } }
  );
  for (let attempt = 0; attempt < 300; attempt += 1) {
    assert.equal(await guard(apiRequest("203.0.113.30"), "public"), null);
  }
  assert.equal((await guard(apiRequest("203.0.113.30"), "public"))?.status, 429);
  assert.equal(await guard(apiRequest("203.0.113.31"), "public"), null);
});

test("Sprint 10 API guard applies and enforces the login IP policy before handlers", async () => {
  const { guard } = testApiGuard();
  const responses: Array<Response | null> = [];
  for (let attempt = 0; attempt < 5; attempt += 1) {
    responses.push(await guard(loginRequest(), "login"));
  }
  assert.equal(responses.every((response) => response === null), true);
  const denied = await guard(loginRequest(), "login");
  assert.equal(denied?.status, 429);
  assert.equal((await denied?.json())?.success, false);
});

test("Sprint 10 authenticated API limits by verified user ID and preserves the general IP limit", async () => {
  const verifiedUser = (userId: string) => ({
    valid: true as const,
    payload: {
      userId,
      email: `${userId}@example.test`,
      role: UserRole.DOCTOR,
    },
  });
  const { guard } = testApiGuard({
    verifyToken: async (token) => verifiedUser(token === "token-b"
      ? "bbbbbbbbbbbbbbbbbbbbbbbb"
      : "aaaaaaaaaaaaaaaaaaaaaaaa"),
  });
  const authenticatedRequest = (token = "token-a") => new NextRequest(
    "https://prms.example.test/api/patients",
    { headers: { cookie: `prms_token=${token}`, "x-forwarded-for": "203.0.113.55" } }
  );

  for (let attempt = 0; attempt < 120; attempt += 1) {
    assert.equal(await guard(authenticatedRequest(), "protected"), null);
  }
  assert.equal((await guard(authenticatedRequest(), "protected"))?.status, 429);
  assert.equal(await guard(authenticatedRequest("token-b"), "protected"), null);
});

test("Sprint 10 429 responses include accurate standard rate-limit headers", async () => {
  const reset = Date.now() + 4_500;
  const { guard } = testApiGuard({
    rateLimit: async (policy) => policy === "login"
      ? { success: false, limit: 5, remaining: 0, reset }
      : { success: true, limit: 300, remaining: 299, reset },
  });
  const response = await guard(loginRequest(), "login");
  assert.ok(response);
  assert.equal(response.status, 429);
  assert.equal(response.headers.get("Retry-After"), "5");
  assert.equal(response.headers.get("X-RateLimit-Limit"), "5");
  assert.equal(response.headers.get("X-RateLimit-Remaining"), "0");
  assert.equal(response.headers.get("X-RateLimit-Reset"), String(reset));
  assert.equal(getRateLimitHeaders({
    limit: 7,
    remaining: -1,
    reset: 10_000,
  }, 8_500).get("Retry-After"), "2");
});

test("Sprint 10 MongoDB failures and missing trusted production IP fail closed", async () => {
  const previousDemoMode = process.env.DEMO_MODE;
  process.env.DEMO_MODE = "false";
  try {
    const { guard } = testApiGuard({
      rateLimit: async () => {
        throw new RateLimitStorageUnavailableError();
      },
    });
    const originalError = console.error;
    const logged: unknown[][] = [];
    console.error = (...args: unknown[]) => logged.push(args);
    try {
      const unavailable = await guard(loginRequest(), "login");
      assert.ok(unavailable);
      assert.equal(unavailable.status, 503);
      assert.deepEqual(await unavailable.json(), {
        success: false,
        message: "Rate-limit enforcement is unavailable.",
        code: "RATE_LIMIT_STORE_UNAVAILABLE",
        data: null,
      });
      assert.equal(logged[0][0], "[rate-limit] storage unavailable");
      assert.deepEqual(logged[0][1], {
        policy: "login",
        code: "RATE_LIMIT_STORE_UNAVAILABLE",
        errorName: "RateLimitStorageUnavailableError",
        causeName: "NotProvided",
        runtime: "other",
      });

      const configGuard = testApiGuard({
        rateLimit: async () => {
          throw new RateLimitConfigurationError(new Error("DEMO_MONGODB_URI secret-leak"));
        },
      }).guard;
      const configError = await configGuard(loginRequest(), "login");
      assert.ok(configError);
      assert.equal(configError.status, 503);
      const configBodyText = await configError.text();
      assert.equal(configBodyText.includes("secret-leak"), false);
      assert.deepEqual(JSON.parse(configBodyText), {
        success: false,
        message: "Rate-limit enforcement is unavailable.",
        code: "RATE_LIMIT_CONFIGURATION_ERROR",
        data: null,
      });
      assert.equal(logged[1][0], "[rate-limit] configuration error");
      assert.deepEqual(logged[1][1], {
        policy: "login",
        code: "RATE_LIMIT_CONFIGURATION_ERROR",
        errorName: "RateLimitConfigurationError",
        causeName: "Error",
        runtime: "other",
      });
    } finally {
      console.error = originalError;
    }

    const missingIpGuard = createApiGuard({
      rateLimit: async () => {
        throw new Error("must not be called");
      },
      getClientIp: () => null,
    });
    const previousError = console.error;
    console.error = () => undefined;
    try {
      const noIp = await missingIpGuard(loginRequest(), "login");
      assert.ok(noIp);
      assert.equal(noIp.status, 503);
      assert.deepEqual(await noIp.json(), {
        success: false,
        message: "Rate-limit enforcement is unavailable.",
        code: "CLIENT_IP_UNAVAILABLE",
        data: null,
      });
    } finally {
      console.error = previousError;
    }
  } finally {
    if (previousDemoMode === undefined) delete process.env.DEMO_MODE;
    else process.env.DEMO_MODE = previousDemoMode;
  }
});

test("Sprint 10 dashboard navigation bypasses API rate limits", async () => {
  const { proxy } = testProxy();
  const response = await proxy(new NextRequest("https://prms.example.test/dashboard"));
  assert.equal(response.status, 307);
});

test("Sprint 10 unauthenticated protected APIs retain their login redirect", async () => {
  const { proxy } = testProxy();
  const response = await proxy(new NextRequest(
    "https://prms.example.test/api/patients",
    { headers: { "x-forwarded-for": "192.0.2.7" } }
  ));
  assert.equal(response.status, 307);
  assert.equal(response.headers.get("location"), "https://prms.example.test/login");
});

test("Sprint 10 JWT production secret policy requires at least 32 bytes", () => {
  assert.doesNotThrow(() => assertJwtSecretStrength(new Uint8Array(32), true));
  assert.throws(() => assertJwtSecretStrength(new Uint8Array(31), true), /32 bytes/);
  assert.doesNotThrow(() => assertJwtSecretStrength(new Uint8Array(1), false));
});

test("Sprint 10 MongoDB URI validation rejects non-MongoDB and malformed targets", () => {
  assert.equal(validateMongoUri("mongodb://127.0.0.1:27017/prms_test"), "mongodb://127.0.0.1:27017/prms_test");
  assert.equal(validateMongoUri("mongodb+srv://cluster.example.test/prms_test"), "mongodb+srv://cluster.example.test/prms_test");
  assert.throws(() => validateMongoUri(undefined), /MONGODB_URI/);
  assert.throws(() => validateMongoUri("https://example.test/prms"), /mongodb/);
  assert.throws(() => validateMongoUri("mongodb+srv://cluster.example.test:27017/prms_test"), /SRV host/);
  assert.throws(() => validateMongoUri("mongodb://example.test:99999/prms_test"), /mongodb/);
});

test("Sprint 10 clinical encounter API is included in protected route prefixes", () => {
  assert.equal(PROTECTED_ROUTES.includes("/api/clinical-encounters"), true);
});

test("Sprint 10 seed target requires explicit approved non-production confirmations", () => {
  assert.throws(() => getSeedConfiguration({
    MONGODB_URI: "mongodb://127.0.0.1:27017/prms_dev",
  }, []), /MONGODB_SEED_URI/);

  const environment = {
    MONGODB_SEED_URI: "mongodb://localhost:27017/prms_dev",
    MONGODB_SEED_APPROVED_HOSTS: "localhost:27017",
  };
  assert.equal(getSeedConfiguration(environment, [
    "--confirm-host=localhost:27017",
    "--confirm-database=prms_dev",
    "--environment=development",
  ]).databaseName, "prms_dev");
  assert.throws(() => getSeedConfiguration({
    ...environment,
    MONGODB_SEED_URI: "mongodb://localhost:27017/prms_production",
  }, [
    "--confirm-host=localhost:27017",
    "--confirm-database=prms_production",
    "--environment=development",
  ]), /non-production/);
});

test("Sprint 10 report response preserves empty defaults and financial reconciliation", () => {
  const empty = buildManagementReportResponse(
    new Date("2026-01-01T00:00:00.000Z"),
    new Date("2026-01-31T23:59:59.999Z"),
    null,
    null
  );
  assert.equal(empty.patientRegistration.registered, 0);
  assert.equal(empty.financial.paymentCount, 0);
  assert.deepEqual(empty.financial.invoicedMinorByCurrency, {});
  assert.equal(empty.reconciliation.reconciles, true);

  const financial = {
    invoicedMinorByCurrency: { NGN: 1200 },
    paidMinorByCurrency: { NGN: 400 },
    outstandingMinorByCurrency: { NGN: 800 },
    paymentCount: 1,
    recordedPaidMinorByCurrency: { NGN: 400 },
    allocatedPaidMinorByCurrency: { NGN: 400 },
  };
  assert.equal(buildManagementReportResponse(
    new Date("2026-01-01T00:00:00.000Z"),
    new Date("2026-01-31T23:59:59.999Z"),
    null,
    financial
  ).reconciliation.reconciles, true);
  assert.equal(buildManagementReportResponse(
    new Date("2026-01-01T00:00:00.000Z"),
    new Date("2026-01-31T23:59:59.999Z"),
    null,
    { ...financial, allocatedPaidMinorByCurrency: { NGN: 300 } }
  ).reconciliation.reconciles, false);
});

test("Mongo login limiter enforces IP and failed-account windows and resets expired windows", async () => {
  let now = 1_000_000;
  const store = createMemoryLoginStore(() => now);
  for (let attempt = 0; attempt < 20; attempt += 1) {
    assert.equal((await store.consumeIpAttempt("203.0.113.20")).allowed, true);
  }
  assert.equal((await store.consumeIpAttempt("203.0.113.20")).allowed, false);
  assert.equal((await store.consumeIpAttempt("203.0.113.21")).allowed, true);

  for (let attempt = 0; attempt < 10; attempt += 1) {
    assert.equal((await store.recordFailedAccountAttempt(" Staff@Example.test ")).allowed, true);
  }
  assert.equal((await store.recordFailedAccountAttempt("staff@example.test")).allowed, false);
  now += 15 * 60_000 + 1;
  assert.equal((await store.recordFailedAccountAttempt("staff@example.test")).allowed, true);
});

test("login route fails closed on limiter outage, counts only failed accounts, and issues cookies only on success", async () => {
  let currentTime = 2_000_000;
  let currentIp = "203.0.113.70";
  let authenticationCalls = 0;
  let shouldAuthenticate = false;
  let store: LoginAttemptStore = createMemoryLoginStore(() => currentTime);
  const handler = createLoginPost({
    getIp: () => currentIp,
    getStore: async () => store,
    authenticate: async () => {
      authenticationCalls += 1;
      return shouldAuthenticate
        ? {
            success: true,
            token: "synthetic-signed-token",
            user: { _id: "507f1f77bcf86cd799439011", username: "staff", email: "staff@example.test", role: UserRole.RECEPTIONIST },
          }
        : { success: false, message: "Invalid email or password." };
    },
  });
  const request = () => new NextRequest("http://localhost/api/auth/login", {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({ email: "staff@example.test", password: "wrong-password" }),
  });

  store = {
    consumeIpAttempt: async () => { throw new Error("synthetic store outage"); },
    recordFailedAccountAttempt: async () => ({ allowed: true, count: 1, resetAt: currentTime }),
    resetAccountFailures: async () => undefined,
  };
  const unavailable = await handler(request());
  assert.equal(unavailable.status, 503);
  assert.equal(authenticationCalls, 0);

  store = createMemoryLoginStore(() => currentTime);
  let lastFailure: Response | null = null;
  for (let attempt = 0; attempt < 10; attempt += 1) lastFailure = await handler(request());
  assert.equal(lastFailure?.status, 401);
  const lockedOut = await handler(request());
  assert.equal(lockedOut.status, 429);
  assert.equal((await lockedOut.json()).message, "Too many attempts, try again later");

  shouldAuthenticate = true;
  const successful = await handler(request());
  assert.equal(successful.status, 200);
  assert.match(successful.headers.get("set-cookie") ?? "", /HttpOnly/i);
  currentIp = "203.0.113.71";
  currentTime += 1;
  shouldAuthenticate = false;
  for (let attempt = 0; attempt < 10; attempt += 1) lastFailure = await handler(request());
  assert.equal(lastFailure?.status, 401);
  assert.equal(lastFailure?.headers.has("set-cookie"), false);
});

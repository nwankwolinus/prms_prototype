import assert from "node:assert/strict";
import test from "node:test";
import { NextRequest } from "next/server";
import { POST as loginRoute } from "../app/api/auth/login/route";
import { createLoginPost } from "../app/api/auth/login/route";
import type { LoginAttemptStore, LoginRateLimitResult } from "../lib/loginRateLimit";
import { assertJwtSecretStrength } from "../lib/jwt";
import { validateMongoUri } from "../lib/mongodb";
import {
  createRateLimitService,
  getClientIp,
  getRateLimitHeaders,
  RATE_LIMIT_POLICIES,
  RateLimitInstances,
  validateRateLimitConfiguration,
} from "../lib/rateLimit";
import { hasTrustedRequestOrigin } from "../lib/requestOrigin";
import { createProxy } from "../proxy";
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
    authenticatedApi: instance("authenticatedApi"),
    generalApi: instance("generalApi"),
  };
}

function testProxy(overrides: Parameters<typeof createProxy>[0] = {}) {
  const rateLimiters = createCountingRateLimiters();
  return {
    proxy: createProxy({
      rateLimit: createRateLimitService(rateLimiters),
      getClientIp: (request) => getClientIp(request, {
        production: false,
        netlify: false,
      }),
      ...overrides,
    }),
  };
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
  const { proxy } = testProxy({
    rateLimit: async () => {
      rateLimitCalls += 1;
      return { success: true, limit: 300, remaining: 299, reset: Date.now() + 60_000 };
    },
  });
  const rejected = await proxy(new NextRequest("https://prms.example.test/api/auth/login", {
    method: "POST",
    headers: {
      origin: "https://attacker.example.test",
      "x-forwarded-for": "203.0.113.10",
    },
  }));
  assert.equal(rejected.status, 403);
  assert.equal(rateLimitCalls, 0);

  const accepted = await proxy(loginRequest());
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
    authenticatedApi: { limit: 120, window: "1 m" },
    generalApi: { limit: 300, window: "1 m" },
  });
  assert.equal(validateRateLimitConfiguration({
    UPSTASH_REDIS_REST_URL: "https://redis.example.test",
    UPSTASH_REDIS_REST_TOKEN: "synthetic-token",
  }, true), true);
  assert.throws(() => validateRateLimitConfiguration({}, true), /configuration/);
  assert.equal(validateRateLimitConfiguration({}, false), false);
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
  }), { production: false, netlify: false }), "192.0.2.10");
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
  const { proxy } = testProxy();
  const apiRequest = (ip: string) => new NextRequest(
    "https://prms.example.test/api/public-status",
    { headers: { "x-forwarded-for": ip } }
  );
  for (let attempt = 0; attempt < 300; attempt += 1) {
    assert.equal((await proxy(apiRequest("203.0.113.30"))).status, 200);
  }
  assert.equal((await proxy(apiRequest("203.0.113.30"))).status, 429);
  assert.equal((await proxy(apiRequest("203.0.113.31"))).status, 200);
});

test("Sprint 10 proxy lets staff login reach its handler without Upstash", async () => {
  let calls = 0;
  const { proxy } = testProxy({
    rateLimit: async () => {
      calls += 1;
      throw new Error("synthetic Redis failure");
    },
  });
  const responses: Response[] = [];
  for (let attempt = 0; attempt < 6; attempt += 1) {
    responses.push(await proxy(loginRequest()));
  }
  assert.equal(responses.every((response) => response.status === 200), true);
  assert.equal(calls, 0);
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
  const { proxy } = testProxy({
    verifyToken: async (token) => verifiedUser(token === "token-b"
      ? "bbbbbbbbbbbbbbbbbbbbbbbb"
      : "aaaaaaaaaaaaaaaaaaaaaaaa"),
  });
  const authenticatedRequest = (token = "token-a") => new NextRequest(
    "https://prms.example.test/api/patients",
    { headers: { cookie: `prms_token=${token}`, "x-forwarded-for": "203.0.113.55" } }
  );

  for (let attempt = 0; attempt < 120; attempt += 1) {
    assert.equal((await proxy(authenticatedRequest())).status, 200);
  }
  assert.equal((await proxy(authenticatedRequest())).status, 429);
  assert.equal((await proxy(authenticatedRequest("token-b"))).status, 200);
});

test("staff login bypasses Upstash limits while other API requests remain rate limited", async () => {
  const reset = Date.now() + 4_500;
  let calls = 0;
  const { proxy } = testProxy({
    rateLimit: async () => {
      calls += 1;
      return { success: false, limit: 5, remaining: 0, reset };
    },
  });
  const loginResponse = await proxy(loginRequest());
  assert.equal(loginResponse.status, 200);
  assert.equal(calls, 0);

  const response = await proxy(new NextRequest("https://prms.example.test/api/patients", {
    headers: { "x-forwarded-for": "203.0.113.55" },
  }));
  assert.equal(response.status, 429);
  assert.equal(response.headers.get("Retry-After"), "5");
  assert.equal(response.headers.get("X-RateLimit-Limit"), "5");
  assert.equal(response.headers.get("X-RateLimit-Remaining"), "0");
  assert.equal(response.headers.get("X-RateLimit-Reset"), String(reset));
  assert.equal(calls, 1);
  assert.equal(getRateLimitHeaders({
    limit: 7,
    remaining: -1,
    reset: 10_000,
  }, 8_500).get("Retry-After"), "2");
});

test("Sprint 10 Redis failures and missing trusted production IP fail closed", async () => {
  const { proxy } = testProxy({
    rateLimit: async () => {
      throw new Error("synthetic Redis failure");
    },
  });
  const originalError = console.error;
  const logged: unknown[][] = [];
  console.error = (...args: unknown[]) => logged.push(args);
  try {
    const unavailable = await proxy(new NextRequest("https://prms.example.test/api/patients", {
      headers: { "x-forwarded-for": "203.0.113.55" },
    }));
    assert.equal(unavailable.status, 503);
    assert.deepEqual(await unavailable.json(), {
      success: false,
      message: "Rate-limit enforcement is unavailable.",
      data: null,
    });
    assert.deepEqual(logged[0], [
      "[rate-limit] enforcement unavailable",
      { policy: "generalApi" },
    ]);
  } finally {
    console.error = originalError;
  }

  const missingIpProxy = createProxy({
    rateLimit: async () => {
      throw new Error("must not be called");
    },
    getClientIp: () => null,
  });
  const previousError = console.error;
  console.error = () => undefined;
  try {
    const noIp = await missingIpProxy(new NextRequest("https://prms.example.test/api/patients"));
    assert.equal(noIp.status, 503);
  } finally {
    console.error = previousError;
  }
});

test("Sprint 10 dashboard navigation bypasses API rate limits", async () => {
  let calls = 0;
  const { proxy } = testProxy({
    rateLimit: async () => {
      calls += 1;
      return { success: true, limit: 1, remaining: 0, reset: Date.now() + 60_000 };
    },
  });
  const response = await proxy(new NextRequest("https://prms.example.test/dashboard"));
  assert.equal(response.status, 307);
  assert.equal(calls, 0);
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

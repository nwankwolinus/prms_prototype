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
import { getClientIp } from "../lib/rateLimit";
import { hasTrustedRequestOrigin } from "../lib/requestOrigin";
import { getSeedConfiguration } from "../scripts/seedConfiguration";
import { buildManagementReportResponse } from "../services/reportingService";
import { LoginRequestSchema } from "../types/auth";
import { PROTECTED_ROUTES } from "../utils/constants";
import { UserRole } from "../types";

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

import assert from "node:assert/strict";
import test from "node:test";
import { NextRequest } from "next/server";
import { POST as demoLoginRoute } from "../app/api/auth/demo-login/route";
import {
  assertDemoConnectedDatabase,
  assertDemoDatabaseUri,
  assertDemoResetConnectedDatabase,
  assertDemoResetDatabaseTarget,
  isDemoMode,
  runtimeMongoUriVariable,
} from "../lib/demoMode";
import { createApiGuard, setApiRateLimitTestOverrides } from "../lib/apiRateLimit";
import { createProxy } from "../proxy";
import { loginAsDemoRole } from "../services/demoAuthService";
import {
  createStaff,
  createStaffAccount,
  updateStaff,
  updateStaffAccount,
} from "../services/administrationService";
import { createServiceCharge, updateServiceCharge } from "../services/billingService";
import { deletePatient } from "../services/patientService";
import { CurrentUser } from "../lib/currentUser";
import { UserRole } from "../types";
import {
  RateLimitConfigurationError,
  RateLimitStorageUnavailableError,
} from "../lib/mongoRateLimitStore";

const actor: CurrentUser = {
  userId: "650000000000000000000001",
  username: "greenfield-admin",
  email: "admin@greenfield.example.test",
  role: UserRole.ADMIN,
};

function setDemoMode(value: string | undefined): () => void {
  const previous = process.env.DEMO_MODE;
  if (value === undefined) delete process.env.DEMO_MODE;
  else process.env.DEMO_MODE = value;
  return () => {
    if (previous === undefined) delete process.env.DEMO_MODE;
    else process.env.DEMO_MODE = previous;
  };
}

test("demo mode requires the exact flag and isolated database name", () => {
  assert.equal(isDemoMode({ DEMO_MODE: "true" }), true);
  assert.equal(isDemoMode({ DEMO_MODE: "1" }), false);
  assert.equal(isDemoMode({ DEMO_MODE: "TRUE" }), false);
  assert.equal(
    runtimeMongoUriVariable({
      DEMO_MODE: "true",
      MONGODB_URI: "mongodb://localhost:27017/prms",
      DEMO_MONGODB_URI: "mongodb://localhost:27017/prms_demo",
    }),
    "DEMO_MONGODB_URI"
  );
  assert.equal(
    runtimeMongoUriVariable({
      DEMO_MODE: "false",
      MONGODB_URI: "mongodb://localhost:27017/prms",
      DEMO_MONGODB_URI: "mongodb://localhost:27017/prms_demo",
    }),
    "MONGODB_URI"
  );
  assertDemoDatabaseUri("mongodb://localhost:27017/prms_demo");
  assert.throws(
    () => assertDemoDatabaseUri("mongodb://localhost:27017/prms"),
    /prms_demo/
  );
  assert.throws(() => assertDemoConnectedDatabase(undefined), /cannot verify/);
  assert.throws(() => assertDemoConnectedDatabase("prms"), /refused/);
  assert.equal(
    assertDemoResetDatabaseTarget(
      "mongodb://localhost:27017/prms_demo",
      "mongodb://localhost:27017/prms_demo"
    ),
    "mongodb://localhost:27017/prms_demo"
  );
  assert.throws(
    () => assertDemoResetDatabaseTarget(
      "mongodb://localhost:27017/prms_demo",
      "mongodb://localhost:27017/prms"
    ),
    /must match/
  );
  assert.throws(
    () => assertDemoResetDatabaseTarget(
      "mongodb://localhost:27017/prms",
      "mongodb://localhost:27017/prms"
    ),
    /prms_demo/
  );
});

test("demo reset integration is restricted to the approved disposable database", () => {
  const testUri = "mongodb://localhost:27017/prms_transaction_test";
  const applicationUri = "mongodb://localhost:27017/prms";
  const approvedEnvironment = {
    MONGODB_DEMO_TEST_URI: testUri,
    MONGODB_DEMO_TEST_APPROVED: "true",
  };
  assert.equal(
    assertDemoResetDatabaseTarget(testUri, applicationUri, approvedEnvironment),
    testUri
  );
  assert.doesNotThrow(() =>
    assertDemoResetConnectedDatabase(
      testUri,
      "prms_transaction_test",
      { ...approvedEnvironment, MONGODB_URI: applicationUri }
    )
  );
  assert.throws(
    () => assertDemoResetDatabaseTarget(
      testUri,
      applicationUri,
      { ...approvedEnvironment, MONGODB_DEMO_TEST_APPROVED: "false" }
    ),
    /APPROVED=true/
  );
  assert.throws(
    () => assertDemoResetDatabaseTarget(
      "mongodb://localhost:27017/prms_demo",
      applicationUri,
      {
        ...approvedEnvironment,
        MONGODB_DEMO_TEST_URI: "mongodb://localhost:27017/prms_demo",
      }
    ),
    /must not be prms_demo/
  );
  assert.throws(
    () => assertDemoResetDatabaseTarget(
      "mongodb://localhost:27017/prms_transaction_test",
      "mongodb://localhost:27017/prms_transaction_test",
      approvedEnvironment
    ),
    /must differ/
  );
  assert.throws(
    () => assertDemoResetConnectedDatabase(
      testUri,
      "prms_demo",
      { ...approvedEnvironment, MONGODB_URI: applicationUri }
    ),
    /unexpected database/
  );
});

test("demo login endpoint and service are unavailable when demo mode is off", async () => {
  const restore = setDemoMode("false");
  setApiRateLimitTestOverrides({
    demoResetLocked: async () => false,
    rateLimit: async () => ({
      success: true,
      limit: 20,
      remaining: 19,
      reset: Date.now() + 60_000,
    }),
  });
  try {
    const result = await loginAsDemoRole(UserRole.ADMIN);
    assert.equal(result.success, false);
    if (!result.success) assert.equal(result.message, "Demo sign-in is unavailable.");

    const response = await demoLoginRoute(
      new NextRequest("http://localhost/api/auth/demo-login", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ role: UserRole.ADMIN }),
      })
    );
    assert.equal(response.status, 404);
  } finally {
    setApiRateLimitTestOverrides(null);
    restore();
  }
});

test("demo mode rejects staff, account, service-charge, and delete operations", async () => {
  const restore = setDemoMode("true");
  try {
    const results = await Promise.all([
      createStaff({}, actor),
      updateStaff("staff-id", {}, actor),
      createStaffAccount("staff-id", {}, actor),
      updateStaffAccount("staff-id", {}, actor),
      createServiceCharge({}, actor),
      updateServiceCharge("charge-id", {}, actor),
      deletePatient("PAT-000001"),
    ]);
    assert.deepEqual(
      results.map((result) => result.success ? "SUCCESS" : result.reason),
      ["FORBIDDEN", "FORBIDDEN", "FORBIDDEN", "FORBIDDEN", "FORBIDDEN", "FORBIDDEN", "FORBIDDEN"]
    );
  } finally {
    restore();
  }
});

test("demo state-changing API requests fail closed when rate limiting is unavailable", async () => {
  const restore = setDemoMode("true");
  const guard = createApiGuard({
    getClientIp: () => "203.0.113.10",
    demoResetLocked: async () => false,
    rateLimit: async (policy) => {
      if (policy === "demoMutation") throw new RateLimitStorageUnavailableError();
      return { success: true, limit: 10, remaining: 9, reset: Date.now() + 60_000 };
    },
  });
  const previousError = console.error;
  console.error = () => undefined;
  try {
    const response = await guard(
      new NextRequest("http://localhost/api/patients", {
        method: "POST",
        headers: { origin: "http://localhost", "content-type": "application/json" },
        body: "{}",
      }),
      "protected"
    );
    assert.ok(response);
    assert.equal(response.status, 503);
    assert.deepEqual(await response.json(), {
      success: false,
      message: "Rate-limit enforcement is unavailable.",
      code: "RATE_LIMIT_STORE_UNAVAILABLE",
      data: null,
    });
  } finally {
    console.error = previousError;
    restore();
  }
});

test("demo-login surfaces distinct safe diagnostic codes without leaking secrets", async () => {
  const restore = setDemoMode("true");
  const previousError = console.error;
  const logged: unknown[][] = [];
  console.error = (...args: unknown[]) => logged.push(args);

  const demoLoginPost = (headers: Record<string, string>) =>
    new NextRequest("https://demo.example.test/api/auth/demo-login", {
      method: "POST",
      headers: {
        origin: "https://demo.example.test",
        "content-type": "application/json",
        ...headers,
      },
      body: JSON.stringify({ role: UserRole.ADMIN }),
    });

  try {
    // 1. CLIENT_IP_UNAVAILABLE: spoofed x-forwarded-for must not bypass missing Netlify IP in production
    const previousNodeEnv = process.env.NODE_ENV;
    const previousAppOrigin = process.env.APP_ORIGIN;
    const previousNetlify = process.env.NETLIFY;
    const previousDemoUri = process.env.DEMO_MONGODB_URI;
    const previousCache = global.mongooseCache;
    Reflect.set(process.env, "NODE_ENV", "production");
    process.env.APP_ORIGIN = "https://demo.example.test";
    process.env.NETLIFY = "true";

    try {
      const productionProxy = createProxy();
      const proxyDecision = await productionProxy(
        demoLoginPost({ "x-forwarded-for": "198.51.100.77" })
      );
      assert.equal(proxyDecision.status, 200);

      const missingIpResponse = await demoLoginRoute(
        demoLoginPost({ "x-forwarded-for": "198.51.100.77" })
      );
      assert.equal(missingIpResponse.status, 503);
      const missingIpText = await missingIpResponse.text();
      assert.equal(missingIpText.includes("198.51.100.77"), false);
      assert.deepEqual(JSON.parse(missingIpText), {
        success: false,
        message: "Rate-limit enforcement is unavailable.",
        code: "CLIENT_IP_UNAVAILABLE",
        data: null,
      });

      // 2. RATE_LIMIT_CONFIGURATION_ERROR: missing/misconfigured DEMO_MONGODB_URI with valid Netlify IP
      global.mongooseCache = { conn: null, promise: null };
      process.env.DEMO_MONGODB_URI = "mongodb+srv://demo-user:demo-secret@cluster.example.test/wrong_db";
      const configErrorResponse = await demoLoginRoute(
        demoLoginPost({ "x-nf-client-connection-ip": "198.51.100.24" })
      );
      assert.equal(configErrorResponse.status, 503);
      const configErrorText = await configErrorResponse.text();
      assert.equal(configErrorText.includes("demo-secret"), false);
      assert.equal(configErrorText.includes("cluster.example.test"), false);
      assert.equal(configErrorText.includes("wrong_db"), false);
      assert.equal(configErrorText.includes("198.51.100.24"), false);
      assert.deepEqual(JSON.parse(configErrorText), {
        success: false,
        message: "Rate-limit enforcement is unavailable.",
        code: "RATE_LIMIT_CONFIGURATION_ERROR",
        data: null,
      });

      // 3. RATE_LIMIT_STORE_UNAVAILABLE: storage/connection failure with raw URI in underlying error
      const storeFailureGuard = createApiGuard({
        getClientIp: () => "198.51.100.24",
        demoResetLocked: async () => {
          throw new RateLimitStorageUnavailableError(
            new Error("connect ECONNREFUSED mongodb+srv://user:pass@atlas.example.test/prms_demo")
          );
        },
      });
      const storeFailureResponse = await storeFailureGuard(
        demoLoginPost({ "x-nf-client-connection-ip": "198.51.100.24" }),
        "demoLogin"
      );
      assert.ok(storeFailureResponse);
      assert.equal(storeFailureResponse.status, 503);
      const storeFailureText = await storeFailureResponse.text();
      assert.equal(storeFailureText.includes("ECONNREFUSED"), false);
      assert.equal(storeFailureText.includes("atlas.example.test"), false);
      assert.equal(storeFailureText.includes("user:pass"), false);
      assert.deepEqual(JSON.parse(storeFailureText), {
        success: false,
        message: "Rate-limit enforcement is unavailable.",
        code: "RATE_LIMIT_STORE_UNAVAILABLE",
        data: null,
      });

      // Also verify direct RateLimitConfigurationError handling on demoLogin policy
      const directConfigGuard = createApiGuard({
        getClientIp: () => "198.51.100.24",
        demoResetLocked: async () => false,
        rateLimit: async () => {
          throw new RateLimitConfigurationError(new Error("missing URI"));
        },
      });
      const directConfigResponse = await directConfigGuard(
        demoLoginPost({ "x-nf-client-connection-ip": "198.51.100.24" }),
        "demoLogin"
      );
      assert.ok(directConfigResponse);
      assert.equal(directConfigResponse.status, 503);
      assert.deepEqual(await directConfigResponse.json(), {
        success: false,
        message: "Rate-limit enforcement is unavailable.",
        code: "RATE_LIMIT_CONFIGURATION_ERROR",
        data: null,
      });
      assert.equal(
        logged.some((entry) => JSON.stringify(entry).includes("demo-secret") || JSON.stringify(entry).includes("user:pass")),
        false
      );
    } finally {
      Reflect.set(process.env, "NODE_ENV", previousNodeEnv);
      if (previousAppOrigin === undefined) delete process.env.APP_ORIGIN;
      else process.env.APP_ORIGIN = previousAppOrigin;
      if (previousNetlify === undefined) delete process.env.NETLIFY;
      else process.env.NETLIFY = previousNetlify;
      if (previousDemoUri === undefined) delete process.env.DEMO_MONGODB_URI;
      else process.env.DEMO_MONGODB_URI = previousDemoUri;
      global.mongooseCache = previousCache;
    }
  } finally {
    console.error = previousError;
    restore();
  }
});

test("demo mutations are blocked while the shared reset lock is active", async () => {
  const restore = setDemoMode("true");
  let rateLimitCalls = 0;
  const guard = createApiGuard({
    getClientIp: () => "203.0.113.12",
    demoResetLocked: async () => true,
    rateLimit: async () => {
      rateLimitCalls += 1;
      return { success: true, limit: 60, remaining: 59, reset: Date.now() + 60_000 };
    },
  });
  try {
    const response = await guard(
      new NextRequest("http://localhost/api/patients", {
        method: "POST",
        headers: { origin: "http://localhost", "content-type": "application/json" },
        body: "{}",
      }),
      "protected"
    );
    assert.ok(response);
    assert.equal(response.status, 503);
    assert.equal((await response.json()).message, "Demo reset is in progress. Try again shortly.");
    assert.equal(rateLimitCalls, 0);
  } finally {
    restore();
  }
});

test("API guard reset checks cannot replace handler-level writer admission", async () => {
  const restore = setDemoMode("true");
  let resetLockActive = false;
  let notifyGuardChecked: (() => void) | undefined;
  let resumeGuard: (() => void) | undefined;
  const checked = new Promise<void>((resolve) => {
    notifyGuardChecked = resolve;
  });
  const continueGuard = new Promise<void>((resolve) => {
    resumeGuard = resolve;
  });
  const guard = createApiGuard({
    getClientIp: () => "203.0.113.13",
    demoResetLocked: async () => {
      const observedAtCheck = resetLockActive;
      notifyGuardChecked?.();
      await continueGuard;
      return observedAtCheck;
    },
    rateLimit: async () => ({
      success: true,
      limit: 60,
      remaining: 59,
      reset: Date.now() + 60_000,
    }),
  });

  try {
    const request = guard(
      new NextRequest("http://localhost/api/auth/logout", {
        method: "POST",
        headers: { origin: "http://localhost", "content-type": "application/json" },
        body: "{}",
      }),
      "public"
    );
    await checked;
    resetLockActive = true;
    resumeGuard?.();
    const response = await request;
    assert.equal(response, null);
    assert.equal(resetLockActive, true);
  } finally {
    resumeGuard?.();
    restore();
  }
});

test("demo role login uses the separate 20-per-15-minute IP policy", async () => {
  const restore = setDemoMode("true");
  const observedPolicies: string[] = [];
  const guard = createApiGuard({
    getClientIp: () => "203.0.113.11",
    demoResetLocked: async () => false,
    rateLimit: async (policy) => {
      observedPolicies.push(policy);
      return { success: true, limit: 20, remaining: 19, reset: Date.now() + 900_000 };
    },
  });
  try {
    const response = await guard(
      new NextRequest("http://localhost/api/auth/demo-login", {
        method: "POST",
        headers: { origin: "http://localhost", "content-type": "application/json" },
        body: JSON.stringify({ role: UserRole.ADMIN }),
      }),
      "demoLogin"
    );
    assert.equal(response, null);
    assert.ok(observedPolicies.includes("demoLogin"));
    assert.ok(!observedPolicies.includes("login"));
  } finally {
    restore();
  }
});

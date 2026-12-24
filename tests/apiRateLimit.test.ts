import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import test from "node:test";
import { globSync } from "glob";
import { NextRequest, NextResponse } from "next/server";
import type { Db, Document } from "mongodb";
import { signToken } from "../lib/jwt";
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
import { getClientIp, type RateLimitPolicy, type RateLimitResult } from "../lib/rateLimit";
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

test("all API Route Handler exports are wrapped, discovered from the route glob, and login stays independent", () => {
  const routeFiles = globSync("app/api/**/route.ts", { cwd: process.cwd(), absolute: true });
  assert.ok(routeFiles.length > 0);
  for (const routeFile of routeFiles) {
    const source = fs.readFileSync(routeFile, "utf8");
    const relative = path.relative(process.cwd(), routeFile).replaceAll(path.sep, "/");
    const exports = [...source.matchAll(/export\s+const\s+(GET|POST|PUT|PATCH|DELETE|HEAD|OPTIONS)\s*=\s*([^\n;]+)/g)];
    assert.ok(exports.length > 0, `${relative} has no explicit HTTP method exports`);
    if (relative === "app/api/auth/login/route.ts") {
      assert.equal(exports.length, 1);
      assert.equal(exports[0][1], "POST");
      assert.match(exports[0][2], /^createLoginPost\(/);
      assert.doesNotMatch(exports[0][2], /withApiRateLimit/);
      continue;
    }
    for (const [, method, expression] of exports) {
      assert.match(expression, /^withApiRateLimit\(/, `${relative} ${method} must use the shared limiter`);
    }
  }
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

import assert from "node:assert/strict";
import test from "node:test";
import { NextRequest } from "next/server";
import { createProxy } from "../proxy";
import type { TokenVerificationResult } from "../lib/jwt";
import { UserRole } from "../types";
import { RATE_LIMIT_POLICIES, type RateLimitInstances } from "../lib/rateLimit";

function proxyForTest() {
  const limiter = (policy: keyof typeof RATE_LIMIT_POLICIES) => ({ limit: async () => ({ success: true, limit: RATE_LIMIT_POLICIES[policy].limit, remaining: 1, reset: Date.now() + 60_000 }) });
  const verification: TokenVerificationResult = { valid: true, payload: { userId: "u1", email: "user@example.test", role: UserRole.ADMIN } };
  const invalidVerification: TokenVerificationResult = { valid: false, payload: null };
  return createProxy({ rateLimit: async () => ({ success: true, limit: 100, remaining: 99, reset: Date.now() + 60_000 }), getClientIp: () => "203.0.113.5", verifyToken: async (token) => token === "valid" ? verification : invalidVerification, extractTokenFromCookie: (cookie) => cookie?.includes("session=valid") ? "valid" : null });
}

test("root is public to guests and redirects verified users to dashboard", async () => {
  const proxy = proxyForTest();
  const guest = await proxy(new NextRequest("http://localhost:3000/"));
  assert.equal(guest.status, 200);
  const signedIn = await proxy(new NextRequest("http://localhost:3000/", { headers: { cookie: "session=valid" } }));
  assert.equal(signedIn.status, 307);
  assert.equal(signedIn.headers.get("location"), "http://localhost:3000/dashboard");
});

test("login, dashboard, and API protection keep existing behavior", async () => {
  const proxy = proxyForTest();
  assert.equal((await proxy(new NextRequest("http://localhost:3000/login"))).status, 200);
  const dash = await proxy(new NextRequest("http://localhost:3000/dashboard"));
  assert.equal(dash.status, 307);
  assert.equal(dash.headers.get("location"), "http://localhost:3000/login");
  const api = await proxy(new NextRequest("http://localhost:3000/api/patients"));
  assert.equal(api.status, 307);
  assert.equal(api.headers.get("location"), "http://localhost:3000/login");
  const csrf = await proxy(new NextRequest("http://localhost:3000/api/auth/login", { method: "POST", headers: { origin: "https://evil.example", host: "localhost:3000", "x-forwarded-for": "203.0.113.10" } }));
  assert.equal(csrf.status, 403);
});

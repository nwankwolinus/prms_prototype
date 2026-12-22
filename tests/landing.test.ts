import assert from "node:assert/strict";
import test from "node:test";
import { NextRequest } from "next/server";
import { createProxy } from "../proxy";
import type { TokenVerificationResult } from "../lib/jwt";
import { UserRole } from "../types";
import { LANDING_ROLES } from "../lib/landingConfig";
import { isAppointmentRoleAllowed } from "../lib/appointmentAuthorization";
import { isBillingRoleAllowed } from "../lib/billingPolicy";
import { CLINICAL_RECORD_READ_ROLES, CLINICAL_RECORD_WRITE_ROLES } from "../lib/clinicalEncounterAuthorization";
import { PATIENT_CREATE_ROLES, PATIENT_READ_ROLES } from "../lib/patientAuthorization";
import { isSprint8RoleAllowed } from "../lib/sprint8Policy";

function policyAllows(role: UserRole, check: (typeof LANDING_ROLES)[UserRole]["can"][number]["check"]): boolean {
  switch (check.policy) {
    case "appointment": return isAppointmentRoleAllowed(role, check.operation);
    case "billing": return isBillingRoleAllowed(role, check.operation);
    case "clinical-read": return CLINICAL_RECORD_READ_ROLES.some((allowed) => allowed === role);
    case "clinical-write": return CLINICAL_RECORD_WRITE_ROLES.some((allowed) => allowed === role);
    case "patient-read": return PATIENT_READ_ROLES.some((allowed) => allowed === role);
    case "patient-create": return PATIENT_CREATE_ROLES.some((allowed) => allowed === role);
    case "sprint8": return isSprint8RoleAllowed(role, check.operation);
  }
}

test("every published role permission matches its real policy", () => {
  for (const [roleKey, role] of Object.entries(LANDING_ROLES)) {
    const userRole = roleKey as UserRole;
    for (const line of role.can) {
      assert.equal(policyAllows(userRole, line.check), true, `${role.label} can: ${line.text}`);
    }
    for (const line of role.cant) {
      assert.equal(policyAllows(userRole, line.check), false, `${role.label} can’t: ${line.text}`);
    }
  }
});

function proxyForTest() {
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

import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import test from "node:test";
import { NextRequest } from "next/server";
import { ScreenshotFrame } from "../components/landing/ScreenshotFrame";
import { proxy } from "../proxy";
import { signToken } from "../lib/jwt";
import { UserRole } from "../types";
import {
  DEMO_ENTRY_URL,
  getDemoLinkAttributes,
  isScreenshotSlotVisible,
  LANDING_ROLES,
  LANDING_SCREENSHOTS,
} from "../lib/landingConfig";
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

test("root is public to guests and redirects verified users to dashboard", async () => {
  const guest = await proxy(new NextRequest("http://localhost:3000/"));
  assert.equal(guest.status, 200);
  const token = await signToken({ userId: "650000000000000000000001", email: "user@example.test", role: UserRole.ADMIN });
  const signedIn = await proxy(new NextRequest("http://localhost:3000/", { headers: { cookie: `prms_token=${token}` } }));
  assert.equal(signedIn.status, 307);
  assert.equal(signedIn.headers.get("location"), "http://localhost:3000/dashboard");
});

test("login, dashboard, and API protection keep existing behavior", async () => {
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

test("missing screenshots use labelled development placeholders and collapse in production", () => {
  assert.equal(isScreenshotSlotVisible(false, false), true);
  assert.equal(isScreenshotSlotVisible(false, true), false);
  assert.equal(isScreenshotSlotVisible(true, true), true);

  const screenshot = LANDING_SCREENSHOTS[0];
  const productionMarkup = renderToStaticMarkup(createElement(ScreenshotFrame, {
    screenshot,
    label: "Appointment conflict refused",
    exists: false,
    isProduction: true,
  }));
  const developmentMarkup = renderToStaticMarkup(createElement(ScreenshotFrame, {
    screenshot,
    label: "Appointment conflict refused",
    exists: false,
    isProduction: false,
  }));
  assert.equal(productionMarkup, "");
  assert.match(developmentMarkup, /Screenshot needed: Appointment conflict refused/);

  const landingPage = readFileSync("app/page.tsx", "utf8");
  const patientDay = readFileSync("components/landing/PatientDay.tsx", "utf8");
  const roleSwitcher = readFileSync("components/landing/RoleSwitcher.tsx", "utf8");
  const styles = readFileSync("app/globals.css", "utf8");
  assert.match(landingPage, /watch-row-no-image/);
  assert.match(patientDay, /day-layout-text-only/);
  assert.match(roleSwitcher, /role-panel-text-only/);
  assert.match(styles, /\.landing \.watch-row-no-image/);
  assert.match(styles, /\.landing \.day-layout-text-only/);
  assert.match(styles, /\.landing \.role-panel-text-only/);
});

test("demo links use the configured target and choose safe tab behavior", () => {
  assert.equal(DEMO_ENTRY_URL, process.env.NEXT_PUBLIC_DEMO_URL ?? "/login");
  assert.deepEqual(getDemoLinkAttributes("/login"), { href: "/login" });
  assert.deepEqual(getDemoLinkAttributes("https://demo.example.test"), {
    href: "https://demo.example.test",
    target: "_blank",
    rel: "noopener noreferrer",
  });

  const landingPage = readFileSync("app/page.tsx", "utf8");
  assert.equal((landingPage.match(/\{\.\.\.demoLinkAttributes\}/g) ?? []).length, 2);
  assert.doesNotMatch(landingPage, /prms-demo\.netlify\.app/);
});

test("staff sign-in links appear beside the closing CTA and in the footer", () => {
  const landingPage = readFileSync("app/page.tsx", "utf8");
  assert.equal((landingPage.match(/href="\/login"/g) ?? []).length, 2);
  assert.equal((landingPage.match(/Staff sign in/g) ?? []).length, 2);
});

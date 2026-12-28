import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";

const rootPage = readFileSync("app/page.tsx", "utf8");
const loginPage = readFileSync("app/(auth)/login/page.tsx", "utf8");
const rolePicker = readFileSync("components/forms/DemoRoleLogin.tsx", "utf8");
const styles = readFileSync("app/globals.css", "utf8");

test("demo mode redirects guests from root while regular mode keeps the landing page", () => {
  assert.match(rootPage, /if \(isDemoMode\(\)\) redirect\("\/login"\)/);
  assert.match(rootPage, /<LandingHeader \/>/);
  assert.match(rootPage, /<LandingFaq \/>/);
});

test("demo login omits staff form and links and presents the role picker", () => {
  assert.match(loginPage, /Explore PRMS as a role/);
  assert.match(loginPage, /Pick a role to sign in instantly\. Sample data only\. The demo resets regularly\./);
  assert.match(loginPage, /<DemoWarningBanner \/>/);
  assert.match(loginPage, /<DemoRoleLogin \/>/);
  assert.match(loginPage, /<LoginForm \/>/);
  assert.doesNotMatch(loginPage, /Staff sign in|href="\/"/);
  for (const label of ["Administrator", "Doctor", "Receptionist", "Pharmacist", "Laboratory Technician"]) {
    assert.match(rolePicker, new RegExp(`label: "${label}"`));
  }
  assert.ok(rolePicker.includes("`Try as ${label}`"));
  assert.match(rolePicker, /Staff, charges and read-only oversight/);
  assert.match(rolePicker, /Own appointments and encounters/);
  assert.match(rolePicker, /Registration, bookings and billing/);
  assert.match(rolePicker, /Dispensing and stock/);
  assert.match(rolePicker, /Lab requests and results/);
});

test("role picker defines responsive layout and reduced-motion behavior", () => {
  assert.match(styles, /@media \(min-width: 640px\)[\s\S]*grid-template-columns: repeat\(2, minmax\(0, 1fr\)\)/);
  assert.match(styles, /@media \(prefers-reduced-motion: reduce\)[\s\S]*\.demo-role-card, \.demo-role-arrow, \.demo-role-spinner \{ animation: none; transition: none;/);
  assert.match(styles, /transform: translateY\(-2px\)/);
  assert.match(styles, /transform: scale\(0\.98\)/);
  assert.match(styles, /animation: demo-role-enter 240ms ease-out both/);
});

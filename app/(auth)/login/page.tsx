/**
 * app/(auth)/login/page.tsx
 *
 * Login page — React Server Component.
 * Presents a modern clinical SaaS authentication experience while
 * keeping all authentication logic inside LoginForm and authService.
 */

import type { Metadata } from "next";
import LoginForm from "@/components/forms/LoginForm";
import Logo from "@/components/ui/Logo";
import DemoRoleLogin from "@/components/forms/DemoRoleLogin";
import DemoWarningBanner from "@/components/layout/DemoWarningBanner";
import { isDemoMode } from "@/lib/demoMode";

export const dynamic = "force-dynamic";

export const metadata: Metadata = {
  title: "Sign In — PRMS",
  description: "Sign in to access the Patient Record Management System.",
};

const CLINICAL_CAPABILITIES = [
  {
    title: "Role-Based Access Control",
    description:
      "Tailored clinical and administrative workflows for Administrators, Doctors, and Receptionists.",
  },
  {
    title: "Structured Patient Records",
    description:
      "Fast lookup by Patient ID or name with validated registration, profile updates, and audit timestamps.",
  },
  {
    title: "Administrative Reporting",
    description:
      "Complete patient registry reporting with secure session management.",
  },
];

export default function LoginPage() {
  const demoMode = isDemoMode();
  if (demoMode) {
    return (
      <>
        <DemoWarningBanner />
        <main className="flex min-h-[calc(100vh-3rem)] flex-col items-center justify-center bg-surface-page px-4 py-10">
          <div className="w-full max-w-2xl">
            <Logo className="mb-8 justify-center" />
            <section className="rounded-2xl border border-border-subtle bg-surface-raised p-5 shadow-sm sm:p-9">
              <h1 className="text-center text-2xl font-semibold tracking-tight text-text-primary">Explore PRMS as a role</h1>
              <p className="mx-auto mt-2 max-w-lg text-center text-sm leading-relaxed text-text-secondary">Pick a role to sign in instantly. Sample data only. The demo resets regularly.</p>
              <DemoRoleLogin />
            </section>
          </div>
        </main>
      </>
    );
  }
  return (
    <>
    <main className="grid min-h-screen bg-surface-page lg:grid-cols-12">
      {/* Left Brand & Context Panel (Desktop) */}
      <section
        aria-label="System overview"
        className="relative hidden flex-col justify-between bg-surface-subtle px-12 py-12 text-text-primary lg:col-span-5 lg:flex xl:px-16"
      >
        <div>
          <div className="flex items-center gap-3">
            <Logo />
            <div>
              <p className="text-xs text-text-muted">
                Patient Record Management System
              </p>
            </div>
          </div>

          <div className="mt-14 max-w-md">
            <span className="inline-flex items-center gap-2 rounded-full border border-border-subtle bg-surface-sage px-3 py-1 text-xs font-medium text-status-success-fg">
              <span className="h-1.5 w-1.5 rounded-full bg-status-success-fg" />
              Clinical Operations Portal
            </span>
            <h1 className="mt-4 text-3xl font-semibold tracking-tight text-text-primary">
              Reliable patient record management for modern care teams.
            </h1>
            <p className="mt-3 text-sm leading-relaxed text-text-secondary">
              Centralise patient registration, record retrieval, and
              administrative reporting in a secure, role-aware workspace.
            </p>
          </div>

          <ul className="mt-10 max-w-md space-y-5">
            {CLINICAL_CAPABILITIES.map((item) => (
              <li key={item.title} className="flex items-start gap-3.5">
                <div className="mt-0.5 flex h-6 w-6 shrink-0 items-center justify-center rounded-md bg-surface-raised text-brand">
                  <svg
                    className="h-4 w-4"
                    fill="none"
                    viewBox="0 0 24 24"
                    stroke="currentColor"
                    strokeWidth={2}
                    aria-hidden="true"
                  >
                    <path
                      strokeLinecap="round"
                      strokeLinejoin="round"
                      d="M5 13l4 4L19 7"
                    />
                  </svg>
                </div>
                <div>
                  <p className="text-sm font-medium text-text-primary">{item.title}</p>
                  <p className="mt-0.5 text-xs leading-relaxed text-text-muted">
                    {item.description}
                  </p>
                </div>
              </li>
            ))}
          </ul>
        </div>

        <div className="border-t border-border-subtle pt-6">
          <p className="text-xs text-text-muted">
            Prototype environment using synthetic patient records for evaluation
            and demonstration. No real clinical or production patient data is
            stored.
          </p>
        </div>
      </section>

      {/* Right Authentication Form Panel */}
      <section className="flex flex-col items-center justify-center px-4 py-6 sm:px-6 sm:py-8 lg:col-span-7 lg:px-12">
        <div className="animate-fade-in-up w-full max-w-md">
          {/* Mobile / Tablet Compact Brand Header */}
          <div className="mb-8 text-center lg:hidden">
            <Logo className="justify-center" />
            <h1 className="text-2xl font-semibold tracking-tight text-text-primary">
              Patient Record Management System
            </h1>
            <p className="mt-1 text-sm text-text-muted">
              Clinical Operations Portal
            </p>
          </div>

          <div className="rounded-2xl border border-border-subtle bg-surface-raised p-5 shadow-sm sm:p-10">
            <div className="mb-7">
              <h2 className="text-xl font-semibold tracking-tight text-text-primary">
                Sign in to your account
              </h2>
              <p className="mt-1.5 text-sm text-text-muted">
                Enter your authorised staff credentials to continue.
              </p>
            </div>

            <LoginForm />
          </div>

          <p className="mt-6 text-center text-xs text-text-muted">
            Protected by HttpOnly JWT session authentication. Synthetic
            prototype data only.
          </p>
        </div>
      </section>
    </main>
    </>
  );
}

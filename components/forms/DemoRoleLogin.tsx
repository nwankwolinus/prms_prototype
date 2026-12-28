"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import Alert from "@/components/ui/Alert";
import { DEFAULT_REDIRECT } from "@/utils/constants";
import { UserRole } from "@/types";

const DEMO_ROLES = [
  { role: UserRole.ADMIN, label: "Administrator", description: "Staff, charges and read-only oversight", tone: "administrator", icon: <><path d="M12 3 4.5 6v5.5c0 4.4 3.2 7.7 7.5 9.5 4.3-1.8 7.5-5.1 7.5-9.5V6L12 3Z"/><path d="m9 12 2 2 4-4"/></> },
  { role: UserRole.DOCTOR, label: "Doctor", description: "Own appointments and encounters", tone: "doctor", icon: <><path d="M8 3v5a4 4 0 0 0 8 0V3M6 3h4m4 0h4M12 12v2a5 5 0 0 0 10 0v-1"/><circle cx="22" cy="11" r="1"/></> },
  { role: UserRole.RECEPTIONIST, label: "Receptionist", description: "Registration, bookings and billing", tone: "receptionist", icon: <><path d="M4 20V7l8-4 8 4v13M2 20h20M8 20v-6h8v6"/><path d="M8 9h.01M12 9h.01M16 9h.01"/></> },
  { role: UserRole.PHARMACIST, label: "Pharmacist", description: "Dispensing and stock", tone: "pharmacist", icon: <><path d="M10 3H6a3 3 0 0 0 0 6h4M14 15h4a3 3 0 0 0 0-6h-4"/><path d="m8 15 8-8M7 7l10 10"/></> },
  { role: UserRole.LABORATORY_TECHNICIAN, label: "Laboratory Technician", description: "Lab requests and results", tone: "laboratory-technician", icon: <><path d="M9 3h6M10 3v7l-5 9a1 1 0 0 0 1 2h12a1 1 0 0 0 1-2l-5-9V3M8 15h8"/><path d="M10 12h4"/></> },
] as const;

export default function DemoRoleLogin() {
  const router = useRouter();
  const [activeRole, setActiveRole] = useState<UserRole | null>(null);
  const [error, setError] = useState("");

  async function tryRole(role: UserRole): Promise<void> {
    setActiveRole(role);
    setError("");
    try {
      const response = await fetch("/api/auth/demo-login", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ role }),
      });
      const result = await response.json();
      if (!response.ok) {
        setError(result.message ?? "Demo sign-in is unavailable.");
        return;
      }
      router.replace(DEFAULT_REDIRECT);
      router.refresh();
    } catch {
      setError("Demo sign-in is temporarily unavailable.");
    } finally {
      setActiveRole(null);
    }
  }

  return (
    <section aria-label="Try the demo by role" className="mt-7">
      {error && <div className="mb-3"><Alert variant="error">{error}</Alert></div>}
      <div className="demo-role-grid">
        {DEMO_ROLES.map(({ role, label, description, tone, icon }, index) => {
          const signingIn = activeRole === role;
          return (
            <button
              key={role}
              type="button"
              className={`demo-role-card demo-role-${tone}${index === DEMO_ROLES.length - 1 ? " demo-role-card-last" : ""}`}
              disabled={activeRole !== null}
              aria-busy={activeRole !== null}
              onClick={() => void tryRole(role)}
            >
              <span className="demo-role-icon" aria-hidden="true">
                {signingIn ? <span className="demo-role-spinner" /> : <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">{icon}</svg>}
              </span>
              <span className="demo-role-copy">
                <span className="demo-role-label">{signingIn ? "Signing in…" : `Try as ${label}`}</span>
                <span className="demo-role-description">{description}</span>
              </span>
              <svg className="demo-role-arrow" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" aria-hidden="true"><path d="M5 12h14m-6-6 6 6-6 6" /></svg>
            </button>
          );
        })}
      </div>
    </section>
  );
}

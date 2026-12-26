"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import Alert from "@/components/ui/Alert";
import Button from "@/components/ui/Button";
import { DEFAULT_REDIRECT } from "@/utils/constants";
import { UserRole } from "@/types";

const DEMO_ROLES = [
  { role: UserRole.ADMIN, label: "Administrator" },
  { role: UserRole.DOCTOR, label: "Doctor" },
  { role: UserRole.RECEPTIONIST, label: "Receptionist" },
  { role: UserRole.PHARMACIST, label: "Pharmacist" },
  { role: UserRole.LABORATORY_TECHNICIAN, label: "Laboratory Technician" },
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
    <section aria-label="Try the demo by role" className="mt-6 border-t border-border-subtle pt-5">
      <h3 className="text-body-sm font-semibold text-text-primary">Explore a role</h3>
      <p className="mt-1 text-caption text-text-secondary">No password is needed for demo access.</p>
      {error && <div className="mt-3"><Alert variant="error">{error}</Alert></div>}
      <div className="mt-3 grid grid-cols-[repeat(2,minmax(0,1fr))] gap-2">
        {DEMO_ROLES.map(({ role, label }, index) => (
          <Button
            key={role}
            type="button"
            variant="secondary"
            size="sm"
            isLoading={activeRole === role}
            disabled={activeRole !== null}
            onClick={() => void tryRole(role)}
            className={`h-auto min-h-11 min-w-0 px-3 py-2 whitespace-normal text-center leading-tight [overflow-wrap:anywhere]${index === DEMO_ROLES.length - 1 && DEMO_ROLES.length % 2 === 1 ? " col-span-2" : ""}`}
          >
            Try as {label}
          </Button>
        ))}
      </div>
    </section>
  );
}

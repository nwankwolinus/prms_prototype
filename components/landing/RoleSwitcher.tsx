"use client";

import { useState } from "react";
import { UserRole } from "@/types";
import { isScreenshotSlotVisible, LANDING_ROLES } from "@/lib/landingConfig";
import { LANDING_SCREENSHOTS } from "@/lib/landingConfig";
import { ScreenshotFrame } from "@/components/landing/ScreenshotFrame";

const roleOrder = [
  UserRole.ADMIN,
  UserRole.DOCTOR,
  UserRole.RECEPTIONIST,
  UserRole.PHARMACIST,
  UserRole.LABORATORY_TECHNICIAN,
] as const;

export function RoleSwitcher({ screenshotAvailability, isProduction = process.env.NODE_ENV === "production" }: { screenshotAvailability: Record<string, boolean>; isProduction?: boolean }) {
  const [activeRole, setActiveRole] = useState<UserRole>(UserRole.ADMIN);
  const selected = LANDING_ROLES[activeRole];
  const screenshotExists = screenshotAvailability[selected.screenshotId] ?? false;
  const showScreenshotSlot = isScreenshotSlotVisible(screenshotExists, isProduction);

  function moveFocus(current: UserRole, key: string) {
    const index = roleOrder.indexOf(current);
    const nextIndex = key === "Home" ? 0 : key === "End" ? roleOrder.length - 1
      : (index + (key === "ArrowRight" ? 1 : roleOrder.length - 1)) % roleOrder.length;
    const nextRole = roleOrder[nextIndex];
    setActiveRole(nextRole);
    document.getElementById(`landing-role-${nextRole}`)?.focus();
  }

  return (
    <section className="roles-section" aria-labelledby="roles-title">
      <div className="section-heading">
        <p className="eyebrow">Access by role</p>
        <h2 id="roles-title">A workspace shaped around the job.</h2>
      </div>
      <div className="role-tabs" role="tablist" aria-label="PRMS roles">
        {roleOrder.map((roleId) => (
          <button
            key={roleId}
            id={`landing-role-${roleId}`}
            type="button"
            role="tab"
            aria-selected={activeRole === roleId}
            aria-controls="landing-role-panel"
            tabIndex={activeRole === roleId ? 0 : -1}
            onClick={() => setActiveRole(roleId)}
            onKeyDown={(event) => {
              if (["ArrowRight", "ArrowLeft", "Home", "End"].includes(event.key)) {
                event.preventDefault();
                moveFocus(roleId, event.key);
              }
            }}
          >
            {LANDING_ROLES[roleId].label}
          </button>
        ))}
      </div>
      <div
        id="landing-role-panel"
        role="tabpanel"
        aria-labelledby={`landing-role-${activeRole}`}
        className={`role-panel${showScreenshotSlot ? "" : " role-panel-text-only"}`}
        tabIndex={0}
      >
        {showScreenshotSlot && <ScreenshotFrame screenshot={LANDING_SCREENSHOTS.find((item) => item.id === selected.screenshotId)!} exists={screenshotExists} isProduction={isProduction} label={`${selected.label} workspace`} />}
        <div className="role-copy">
          <h3>{selected.label}</h3>
          <h4>Can</h4>
          <ul>{selected.can.map((item) => <li key={item.text}>{item.text}</li>)}</ul>
          <h4>Can’t</h4>
          <ul>{selected.cant.map((item) => <li key={item.text}>{item.text}</li>)}</ul>
        </div>
      </div>
    </section>
  );
}

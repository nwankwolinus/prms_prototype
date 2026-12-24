/**
 * components/ui/LogoutButton.tsx
 *
 * Logout trigger — Client Component.
 * Calls POST /api/auth/logout and redirects to /login.
 */

"use client";

import { useState } from "react";
import { LOGIN_ROUTE } from "@/utils/constants";

interface LogoutButtonProps {
  className?: string;
  compact?: boolean;
  onLogoutStart?: () => void;
  role?: "menuitem";
}

export default function LogoutButton({
  className = "",
  compact = false,
  onLogoutStart,
  role,
}: LogoutButtonProps) {
  const [isLoggingOut, setIsLoggingOut] = useState(false);

  async function handleLogout(): Promise<void> {
    setIsLoggingOut(true);
    onLogoutStart?.();
    const controller = new AbortController();
    const timeoutId = window.setTimeout(() => controller.abort(), 3_000);

    try {
      const response = await fetch("/api/auth/logout", {
        method: "POST",
        signal: controller.signal,
      });
      if (!response.ok) throw new Error("Logout request failed.");
    } catch {
      window.alert(
        "Sign out could not be confirmed. Your session cookie may still be valid."
      );
    } finally {
      window.clearTimeout(timeoutId);
      window.location.assign(LOGIN_ROUTE);
    }
  }

  return (
    <button
      type="button"
      role={role}
      onClick={handleLogout}
      disabled={isLoggingOut}
      aria-label="Sign out"
      className={[
        "inline-flex min-h-11 min-w-11 items-center gap-2 rounded-control px-3 py-2 text-body-sm font-medium",
        "text-text-secondary hover:bg-surface-subtle hover:text-text-primary",
        "transition-colors duration-150 disabled:cursor-not-allowed disabled:bg-surface-subtle disabled:text-text-muted",
        "focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-focus-ring",
        className,
      ]
        .join(" ")
        .trim()}
    >
      <svg
        className="h-4 w-4 shrink-0"
        fill="none"
        viewBox="0 0 24 24"
        stroke="currentColor"
        strokeWidth={2}
        aria-hidden="true"
      >
        <path
          strokeLinecap="round"
          strokeLinejoin="round"
          d="M17 16l4-4m0 0l-4-4m4 4H7m6 4v1a3 3 0 01-3 3H6a3 3 0 01-3-3V7a3 3 0 013-3h4a3 3 0 013 3v1"
        />
      </svg>
      {!compact && <span>{isLoggingOut ? "Signing out…" : "Sign out"}</span>}
    </button>
  );
}

/**
 * components/ui/Alert.tsx
 *
 * Accessible notification / alert banner supporting info, success,
 * warning, and error states with matching icons and ARIA roles.
 */

import React from "react";

type AlertVariant = "info" | "success" | "warning" | "error";

interface AlertProps {
  variant?: AlertVariant;
  title?: string;
  children: React.ReactNode;
  className?: string;
}

const ALERT_STYLES: Record<AlertVariant, string> = {
  info: "bg-status-info-bg border-border-control text-status-info-fg",
  success: "bg-status-success-bg border-status-success-fg text-status-success-fg",
  warning: "bg-status-warning-bg border-status-warning-fg text-status-warning-fg",
  error: "bg-status-danger-bg border-status-danger-fg text-status-danger-fg",
};

const ICON_STYLES: Record<AlertVariant, string> = {
  info: "text-status-info-fg",
  success: "text-status-success-fg",
  warning: "text-status-warning-fg",
  error: "text-status-danger-fg",
};

const ICON_PATHS: Record<AlertVariant, string> = {
  info: "M13 16h-1v-4h-1m1-4h.01M21 12a9 9 0 11-18 0 9 9 0 0118 0z",
  success: "M9 12l2 2 4-4m6 2a9 9 0 11-18 0 9 9 0 0118 0z",
  warning:
    "M12 9v2m0 4h.01m-6.938 4h13.856c1.54 0 2.502-1.667 1.732-3L13.732 4c-.77-1.333-2.694-1.333-3.464 0L3.34 16c-.77 1.333.192 3 1.732 3z",
  error:
    "M10 14l2-2m0 0l2-2m-2 2l-2-2m2 2l2 2m7-2a9 9 0 11-18 0 9 9 0 0118 0z",
};

export default function Alert({
  variant = "info",
  title,
  children,
  className = "",
}: AlertProps) {
  const role = variant === "error" || variant === "warning" ? "alert" : "status";

  return (
    <div
      role={role}
      className={`flex items-start gap-3 rounded-container border px-4 py-3 text-body-sm ${ALERT_STYLES[variant]} ${className}`.trim()}
    >
      <svg
        className={`mt-0.5 h-5 w-5 shrink-0 ${ICON_STYLES[variant]}`}
        fill="none"
        viewBox="0 0 24 24"
        stroke="currentColor"
        strokeWidth={2}
        aria-hidden="true"
      >
        <path
          strokeLinecap="round"
          strokeLinejoin="round"
          d={ICON_PATHS[variant]}
        />
      </svg>
      <div className="min-w-0 flex-1">
        {title && <p className="font-semibold">{title}</p>}
        <div className={title ? "mt-0.5 text-sm opacity-90" : ""}>
          {children}
        </div>
      </div>
    </div>
  );
}

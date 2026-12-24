/**
 * components/ui/Badge.tsx
 *
 * Semantic status & label badge primitive.
 * Always pairs colour with readable text (and optional indicator dot)
 * so status is never communicated by colour alone.
 */

import React from "react";

type BadgeVariant = "primary" | "teal" | "success" | "warning" | "danger" | "neutral";

interface BadgeProps {
  variant?: BadgeVariant;
  dot?: boolean;
  children: React.ReactNode;
  className?: string;
}

const BADGE_STYLES: Record<BadgeVariant, string> = {
  primary: "bg-surface-subtle text-brand border-border-control",
  teal: "bg-status-success-bg text-status-success-fg border-status-success-fg",
  success: "bg-status-success-bg text-status-success-fg border-status-success-fg",
  warning: "bg-status-warning-bg text-status-warning-fg border-status-warning-fg",
  danger: "bg-status-danger-bg text-status-danger-fg border-status-danger-fg",
  neutral: "bg-status-info-bg text-status-info-fg border-border-control",
};

const DOT_STYLES: Record<BadgeVariant, string> = {
  primary: "bg-brand",
  teal: "bg-status-success-fg",
  success: "bg-status-success-fg",
  warning: "bg-status-warning-fg",
  danger: "bg-status-danger-fg",
  neutral: "bg-status-info-fg",
};

export default function Badge({
  variant = "neutral",
  dot = false,
  children,
  className = "",
}: BadgeProps) {
  return (
    <span
      className={[
        "inline-flex items-center gap-1.5 rounded-full border px-2.5 py-0.5",
        "text-caption font-medium whitespace-normal",
        BADGE_STYLES[variant],
        className,
      ]
        .join(" ")
        .trim()}
    >
      {dot && (
        <span
          className={`h-2 w-2 shrink-0 rounded-full ${DOT_STYLES[variant]}`}
          aria-hidden="true"
        />
      )}
      {children}
    </span>
  );
}

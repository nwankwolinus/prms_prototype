/**
 * components/ui/Button.tsx
 *
 * Reusable button primitive for the PRMS application.
 * Uses lookup records for variant and size styling to keep
 * Cyclomatic Complexity minimal.
 */

import React from "react";

type ButtonVariant = "primary" | "secondary" | "outline" | "ghost" | "danger";
type ButtonSize = "sm" | "md" | "lg";

interface ButtonProps extends React.ButtonHTMLAttributes<HTMLButtonElement> {
  variant?: ButtonVariant;
  size?: ButtonSize;
  isLoading?: boolean;
  fullWidth?: boolean;
  children: React.ReactNode;
}

const VARIANT_STYLES: Record<ButtonVariant, string> = {
  primary:
    "bg-action text-white hover:bg-action-hover active:bg-action-active",
  secondary:
    "border border-border-control bg-surface-raised text-text-primary hover:bg-surface-subtle active:bg-peach",
  outline:
    "border border-border-control bg-surface-raised text-text-primary hover:bg-surface-subtle active:bg-peach",
  ghost:
    "bg-transparent text-text-secondary hover:bg-surface-subtle hover:text-text-primary active:bg-peach",
  danger:
    "border border-status-danger-fg bg-surface-raised text-status-danger-fg hover:bg-status-danger-bg active:bg-peach",
};

const SIZE_STYLES: Record<ButtonSize, string> = {
  sm: "min-h-11 px-3 py-2 text-body-sm gap-1.5 rounded-control",
  md: "min-h-11 px-4 py-2 text-body gap-2 rounded-control",
  lg: "min-h-11 px-5 py-2 text-body gap-2 rounded-control",
};

const BASE_STYLES = [
  "inline-flex min-w-0 items-center justify-center font-medium leading-5 text-center",
  "whitespace-normal select-none cursor-pointer [overflow-wrap:anywhere]",
  "transition-colors duration-150 active:scale-[0.99]",
  "focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-offset-2 focus-visible:ring-focus-ring",
  "disabled:cursor-not-allowed disabled:border-border-subtle disabled:bg-surface-subtle disabled:text-text-muted disabled:active:scale-100",
].join(" ");

export default function Button({
  variant = "primary",
  size = "md",
  isLoading = false,
  fullWidth = false,
  children,
  className = "",
  disabled,
  type = "button",
  ...props
}: ButtonProps) {
  const variantClass = VARIANT_STYLES[variant];
  const sizeClass = SIZE_STYLES[size];
  const widthClass = fullWidth ? "w-full" : "";

  return (
    <button
      type={type}
      disabled={isLoading || disabled}
      aria-busy={isLoading || undefined}
      className={`${BASE_STYLES} ${sizeClass} ${variantClass} ${widthClass} ${className}`.trim()}
      {...props}
    >
      {isLoading ? (
        <span className="inline-flex items-center gap-2">
          <svg
            className="h-4 w-4 animate-spin"
            xmlns="http://www.w3.org/2000/svg"
            fill="none"
            viewBox="0 0 24 24"
            aria-hidden="true"
          >
            <circle
              className="opacity-25"
              cx="12"
              cy="12"
              r="10"
              stroke="currentColor"
              strokeWidth="4"
            />
            <path
              className="opacity-75"
              fill="currentColor"
              d="M4 12a8 8 0 018-8V0C5.373 0 0 5.373 0 12h4z"
            />
          </svg>
          <span>Processing...</span>
        </span>
      ) : (
        children
      )}
    </button>
  );
}

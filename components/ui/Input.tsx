/**
 * components/ui/Input.tsx
 *
 * Reusable text input primitive with label, required marker,
 * inline error alert, and helper text support.
 */

import React from "react";

interface InputProps extends React.InputHTMLAttributes<HTMLInputElement> {
  label?: string;
  error?: string;
  helperText?: string;
  startIcon?: React.ReactNode;
}

const BASE_INPUT_STYLES = [
  "block min-h-11 w-full rounded-control border bg-surface-raised",
  "px-3.5 text-body text-text-primary placeholder:text-text-muted",
  "transition-colors duration-150",
  "focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-focus-ring focus-visible:ring-offset-2",
  "disabled:cursor-not-allowed disabled:border-border-subtle disabled:bg-surface-subtle disabled:text-text-muted",
  "read-only:cursor-default read-only:bg-surface-subtle",
].join(" ");

const NORMAL_INPUT_STYLES =
  "border-border-control hover:border-text-primary focus:border-action";
const ERROR_INPUT_STYLES =
  "border-status-danger-fg bg-status-danger-bg focus:border-status-danger-fg";

function getDescribedBy(
  id: string,
  error?: string,
  helperText?: string
): string | undefined {
  if (error) return `${id}-error`;
  if (helperText) return `${id}-helper`;
  return undefined;
}

const Input = React.forwardRef<HTMLInputElement, InputProps>(
  (
    {
      label,
      error,
      helperText,
      startIcon,
      name,
      id,
      required,
      className = "",
      ...props
    },
    ref
  ) => {
    const inputId = id ?? name ?? "";
    const stateStyles = error ? ERROR_INPUT_STYLES : NORMAL_INPUT_STYLES;
    const iconPadding = startIcon ? "pl-10" : "";

    return (
      <div className="flex flex-col gap-1.5">
        {label && (
          <label
            htmlFor={inputId}
            className="text-body-sm font-medium text-text-primary"
          >
            {label}
            {required && (
              <span className="ml-1 text-status-danger-fg" aria-hidden="true">
                *
              </span>
            )}
          </label>
        )}

        <div className="relative">
          {startIcon && (
            <span
              className="pointer-events-none absolute inset-y-0 left-3 flex items-center text-text-secondary"
              aria-hidden="true"
            >
              {startIcon}
            </span>
          )}
          <input
            ref={ref}
            id={inputId}
            name={name}
            required={required}
            className={`${BASE_INPUT_STYLES} ${stateStyles} ${iconPadding} ${className}`.trim()}
            aria-invalid={!!error}
            aria-required={required || undefined}
            aria-describedby={getDescribedBy(inputId, error, helperText)}
            {...props}
          />
        </div>

        {error && (
          <p
            id={`${inputId}-error`}
            role="alert"
            className="flex items-center gap-1.5 text-caption font-medium text-status-danger-fg"
          >
            <svg
              className="h-3.5 w-3.5 shrink-0"
              viewBox="0 0 20 20"
              fill="currentColor"
              aria-hidden="true"
            >
              <path
                fillRule="evenodd"
                d="M18 10a8 8 0 11-16 0 8 8 0 0116 0zm-8-5a.75.75 0 01.75.75v4.5a.75.75 0 01-1.5 0v-4.5A.75.75 0 0110 5zm0 10a1 1 0 100-2 1 1 0 000 2z"
                clipRule="evenodd"
              />
            </svg>
            <span>{error}</span>
          </p>
        )}

        {helperText && !error && (
          <p id={`${inputId}-helper`} className="text-caption text-text-secondary">
            {helperText}
          </p>
        )}
      </div>
    );
  }
);

Input.displayName = "Input";
export default Input;

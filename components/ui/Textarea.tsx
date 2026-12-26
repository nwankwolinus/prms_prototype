/**
 * components/ui/Textarea.tsx
 *
 * Reusable multi-line textarea primitive matching Input and Select
 * styling, validation states, and accessibility attributes.
 */

import React from "react";

interface TextareaProps extends React.TextareaHTMLAttributes<HTMLTextAreaElement> {
  label?: string;
  error?: string;
  helperText?: string;
}

const BASE_TEXTAREA_STYLES = [
  "block min-h-11 w-full rounded-control border bg-surface-raised",
  "px-3.5 py-2.5 text-body text-text-primary placeholder:text-text-muted",
  "transition-colors duration-150",
  "focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-focus-ring focus-visible:ring-offset-2",
  "disabled:cursor-not-allowed disabled:border-border-subtle disabled:bg-surface-subtle disabled:text-text-muted read-only:bg-surface-subtle",
].join(" ");

const NORMAL_TEXTAREA_STYLES =
  "border-border-control hover:border-text-primary focus:border-action";
const ERROR_TEXTAREA_STYLES =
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

const Textarea = React.forwardRef<HTMLTextAreaElement, TextareaProps>(
  (
    {
      label,
      error,
      helperText,
      name,
      id,
      required,
      rows = 3,
      className = "",
      ...props
    },
    ref
  ) => {
    const textareaId = id ?? name ?? "";
    const stateStyles = error ? ERROR_TEXTAREA_STYLES : NORMAL_TEXTAREA_STYLES;

    return (
      <div className="flex flex-col gap-1.5">
        {label && (
          <label
            htmlFor={textareaId}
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

        <textarea
          ref={ref}
          id={textareaId}
          name={name}
          rows={rows}
          required={required}
          className={`${BASE_TEXTAREA_STYLES} ${stateStyles} ${className}`.trim()}
          aria-invalid={!!error}
          aria-required={required || undefined}
          aria-describedby={getDescribedBy(textareaId, error, helperText)}
          {...props}
        />

        {error && (
          <p
            id={`${textareaId}-error`}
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
          <p id={`${textareaId}-helper`} className="text-caption text-text-secondary">
            {helperText}
          </p>
        )}
      </div>
    );
  }
);

Textarea.displayName = "Textarea";
export default Textarea;

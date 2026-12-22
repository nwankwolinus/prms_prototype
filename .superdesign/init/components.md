# PRMS Shared UI Components

Source: `components/ui/`

## Alert

Source: `components/ui/Alert.tsx`

```tsx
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
  info: "bg-blue-50 border-blue-200 text-blue-900",
  success: "bg-green-50 border-green-200 text-green-900",
  warning: "bg-amber-50 border-amber-200 text-amber-900",
  error: "bg-red-50 border-red-200 text-red-900",
};

const ICON_STYLES: Record<AlertVariant, string> = {
  info: "text-blue-600",
  success: "text-green-600",
  warning: "text-amber-600",
  error: "text-red-600",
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
      className={`animate-fade-in-up flex items-start gap-3 rounded-lg border px-4 py-3 text-sm ${ALERT_STYLES[variant]} ${className}`.trim()}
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
```

## Badge

Source: `components/ui/Badge.tsx`

```tsx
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
  primary: "bg-blue-50 text-blue-700 border-blue-200",
  teal: "bg-teal-50 text-teal-700 border-teal-200",
  success: "bg-green-50 text-green-700 border-green-200",
  warning: "bg-amber-50 text-amber-800 border-amber-200",
  danger: "bg-red-50 text-red-700 border-red-200",
  neutral: "bg-slate-100 text-slate-700 border-slate-200",
};

const DOT_STYLES: Record<BadgeVariant, string> = {
  primary: "bg-blue-600",
  teal: "bg-teal-600",
  success: "bg-green-600",
  warning: "bg-amber-500",
  danger: "bg-red-600",
  neutral: "bg-slate-500",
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
        "text-xs font-medium whitespace-nowrap",
        BADGE_STYLES[variant],
        className,
      ]
        .join(" ")
        .trim()}
    >
      {dot && (
        <span
          className={`h-1.5 w-1.5 rounded-full ${DOT_STYLES[variant]}`}
          aria-hidden="true"
        />
      )}
      {children}
    </span>
  );
}
```

## Button

Source: `components/ui/Button.tsx`

```tsx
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
    "bg-blue-700 text-white shadow-xs hover:bg-blue-800 active:bg-blue-900 focus-visible:ring-blue-600",
  secondary:
    "bg-slate-100 text-slate-800 hover:bg-slate-200 active:bg-slate-300 focus-visible:ring-slate-500 border border-slate-200",
  outline:
    "bg-white text-slate-700 border border-slate-300 shadow-xs hover:bg-slate-50 hover:text-slate-900 active:bg-slate-100 focus-visible:ring-blue-600",
  ghost:
    "bg-transparent text-slate-600 hover:bg-slate-100 hover:text-slate-900 active:bg-slate-200 focus-visible:ring-slate-500",
  danger:
    "bg-red-600 text-white shadow-xs hover:bg-red-700 active:bg-red-800 focus-visible:ring-red-600",
};

const SIZE_STYLES: Record<ButtonSize, string> = {
  sm: "h-9 px-3 text-xs gap-1.5 rounded-md",
  md: "h-10 px-4 text-sm gap-2 rounded-lg",
  lg: "h-11 px-5 text-sm gap-2 rounded-lg",
};

const BASE_STYLES = [
  "inline-flex items-center justify-center font-medium",
  "whitespace-nowrap select-none cursor-pointer",
  "transition-all duration-150 active:scale-[0.99]",
  "focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-offset-2",
  "disabled:opacity-50 disabled:cursor-not-allowed disabled:active:scale-100",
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
```

## Card

Source: `components/ui/Card.tsx`

```tsx
/**
 * components/ui/Card.tsx
 *
 * Reusable surface container primitives for consistent elevation,
 * borders, spacing, and optional hover transitions.
 */

import React from "react";

interface CardProps extends React.HTMLAttributes<HTMLDivElement> {
  interactive?: boolean;
  children: React.ReactNode;
}

export function Card({
  interactive = false,
  className = "",
  children,
  ...props
}: CardProps) {
  const interactiveStyles = interactive
    ? "transition-all duration-150 hover:border-blue-300 hover:shadow-md"
    : "";

  return (
    <div
      className={`rounded-xl border border-slate-200 bg-white shadow-xs ${interactiveStyles} ${className}`.trim()}
      {...props}
    >
      {children}
    </div>
  );
}

export function CardHeader({
  className = "",
  children,
  ...props
}: React.HTMLAttributes<HTMLDivElement>) {
  return (
    <div
      className={`border-b border-slate-200 px-6 py-4 ${className}`.trim()}
      {...props}
    >
      {children}
    </div>
  );
}

export function CardTitle({
  className = "",
  children,
  ...props
}: React.HTMLAttributes<HTMLHeadingElement>) {
  return (
    <h2
      className={`text-base font-semibold text-slate-900 ${className}`.trim()}
      {...props}
    >
      {children}
    </h2>
  );
}

export function CardDescription({
  className = "",
  children,
  ...props
}: React.HTMLAttributes<HTMLParagraphElement>) {
  return (
    <p
      className={`mt-0.5 text-sm text-slate-500 ${className}`.trim()}
      {...props}
    >
      {children}
    </p>
  );
}

export function CardContent({
  className = "",
  children,
  ...props
}: React.HTMLAttributes<HTMLDivElement>) {
  return (
    <div className={`px-6 py-5 ${className}`.trim()} {...props}>
      {children}
    </div>
  );
}

export function CardFooter({
  className = "",
  children,
  ...props
}: React.HTMLAttributes<HTMLDivElement>) {
  return (
    <div
      className={`border-t border-slate-200 bg-slate-50/70 px-6 py-4 rounded-b-xl ${className}`.trim()}
      {...props}
    >
      {children}
    </div>
  );
}
```

## DeletePatientButton

Source: `components/ui/DeletePatientButton.tsx`

```tsx
/**
 * components/ui/DeletePatientButton.tsx
 *
 * Reusable patient-deletion trigger with accessible confirmation Modal.
 * Preserves DELETE /api/patients/[patientId] and navigation to
 * /dashboard/patients on success.
 */

"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import Button from "@/components/ui/Button";
import Modal from "@/components/ui/Modal";
import Alert from "@/components/ui/Alert";

interface DeletePatientButtonProps {
  patientId: string;
  patientName?: string;
}

export default function DeletePatientButton({
  patientId,
  patientName,
}: DeletePatientButtonProps) {
  const router = useRouter();

  const [isModalOpen, setIsModalOpen] = useState<boolean>(false);
  const [isDeleting, setIsDeleting] = useState<boolean>(false);
  const [error, setError] = useState<string>("");

  function handleOpenModal(): void {
    setError("");
    setIsModalOpen(true);
  }

  function handleCloseModal(): void {
    if (isDeleting) return;
    setError("");
    setIsModalOpen(false);
  }

  async function handleConfirmDelete(): Promise<void> {
    setError("");
    setIsDeleting(true);

    try {
      const response = await fetch(`/api/patients/${patientId}`, {
        method: "DELETE",
      });

      const data = await response.json();

      if (!response.ok) {
        setError(data.message ?? "Unable to delete patient. Please try again.");
        return;
      }

      setIsModalOpen(false);
      router.push("/dashboard/patients");
      router.refresh();
    } catch {
      setError(
        "Unable to connect. Please check your connection and try again."
      );
    } finally {
      setIsDeleting(false);
    }
  }

  return (
    <>
      <Button variant="danger" onClick={handleOpenModal}>
        Delete Patient
      </Button>

      <Modal
        isOpen={isModalOpen}
        onClose={handleCloseModal}
        title="Delete patient record?"
        description="This action permanently removes the patient record from the registry."
        maxWidth="md"
        footer={
          <>
            <Button
              variant="outline"
              onClick={handleCloseModal}
              disabled={isDeleting}
            >
              Cancel
            </Button>
            <Button
              variant="danger"
              isLoading={isDeleting}
              onClick={handleConfirmDelete}
            >
              Confirm Delete
            </Button>
          </>
        }
      >
        <div className="space-y-4">
          {error && <Alert variant="error">{error}</Alert>}

          <div className="rounded-lg border border-red-200 bg-red-50/70 p-4">
            <p className="text-sm text-red-900">
              You are about to permanently delete{" "}
              {patientName ? (
                <strong className="font-semibold">{patientName}</strong>
              ) : (
                "this patient record"
              )}{" "}
              (<span className="font-mono font-semibold">{patientId}</span>).
            </p>
            <p className="mt-1.5 text-xs text-red-700">
              This operation cannot be undone. Verify you have selected the
              correct patient identifier before proceeding.
            </p>
          </div>
        </div>
      </Modal>
    </>
  );
}
```

## Dropdown

Source: `components/ui/Dropdown.tsx`

```tsx
/**
 * components/ui/Dropdown.tsx
 *
 * Accessible dropdown menu with outside-click and Escape dismissal
 * plus smooth entrance transition.
 */

"use client";

import React, { useEffect, useRef, useState } from "react";

interface DropdownProps {
  trigger: (isOpen: boolean) => React.ReactNode;
  children: (close: () => void) => React.ReactNode;
  align?: "left" | "right";
  menuLabel?: string;
}

export default function Dropdown({
  trigger,
  children,
  align = "right",
  menuLabel = "Options menu",
}: DropdownProps) {
  const [isOpen, setIsOpen] = useState(false);
  const containerRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!isOpen) return;

    function handleClickOutside(event: MouseEvent) {
      if (
        containerRef.current &&
        !containerRef.current.contains(event.target as Node)
      ) {
        setIsOpen(false);
      }
    }

    function handleKeyDown(event: KeyboardEvent) {
      if (event.key === "Escape") {
        setIsOpen(false);
      }
    }

    document.addEventListener("mousedown", handleClickOutside);
    document.addEventListener("keydown", handleKeyDown);
    return () => {
      document.removeEventListener("mousedown", handleClickOutside);
      document.removeEventListener("keydown", handleKeyDown);
    };
  }, [isOpen]);

  const alignClass = align === "right" ? "right-0" : "left-0";

  return (
    <div ref={containerRef} className="relative inline-block text-left">
      <div
        onClick={() => setIsOpen((prev) => !prev)}
        onKeyDown={(e) => {
          if (e.key === "Enter" || e.key === " ") {
            e.preventDefault();
            setIsOpen((prev) => !prev);
          }
        }}
        role="button"
        tabIndex={0}
        aria-haspopup="menu"
        aria-expanded={isOpen}
        aria-label={menuLabel}
        className="rounded-lg focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-600 focus-visible:ring-offset-2"
      >
        {trigger(isOpen)}
      </div>

      {isOpen && (
        <div
          role="menu"
          className={`animate-dropdown-in absolute z-40 mt-2 w-60 origin-top-right rounded-xl border border-slate-200 bg-white py-1.5 shadow-lg ring-1 ring-black/5 ${alignClass}`}
        >
          {children(() => setIsOpen(false))}
        </div>
      )}
    </div>
  );
}
```

## Input

Source: `components/ui/Input.tsx`

```tsx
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
  "block w-full h-10 rounded-lg border bg-white",
  "px-3.5 text-sm text-slate-900",
  "placeholder:text-slate-400",
  "transition-colors duration-150",
  "focus:outline-none focus:ring-2 focus:ring-offset-0",
  "disabled:bg-slate-50 disabled:text-slate-500 disabled:cursor-not-allowed",
].join(" ");

const NORMAL_INPUT_STYLES =
  "border-slate-300 hover:border-slate-400 focus:border-blue-600 focus:ring-blue-600/20";
const ERROR_INPUT_STYLES =
  "border-red-500 bg-red-50/30 focus:border-red-600 focus:ring-red-600/20";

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
            className="text-sm font-medium text-slate-700"
          >
            {label}
            {required && (
              <span className="ml-1 text-red-600" aria-hidden="true">
                *
              </span>
            )}
          </label>
        )}

        <div className="relative">
          {startIcon && (
            <span
              className="pointer-events-none absolute inset-y-0 left-3 flex items-center text-slate-400"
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
            className="flex items-center gap-1.5 text-xs font-medium text-red-600"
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
          <p id={`${inputId}-helper`} className="text-xs text-slate-500">
            {helperText}
          </p>
        )}
      </div>
    );
  }
);

Input.displayName = "Input";
export default Input;
```

## LogoutButton

Source: `components/ui/LogoutButton.tsx`

```tsx
/**
 * components/ui/LogoutButton.tsx
 *
 * Logout trigger — Client Component.
 * Calls POST /api/auth/logout and redirects to /login.
 */

"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { LOGIN_ROUTE } from "@/utils/constants";

interface LogoutButtonProps {
  className?: string;
  compact?: boolean;
}

export default function LogoutButton({
  className = "",
  compact = false,
}: LogoutButtonProps) {
  const router = useRouter();
  const [isLoggingOut, setIsLoggingOut] = useState(false);

  async function handleLogout(): Promise<void> {
    setIsLoggingOut(true);
    try {
      await fetch("/api/auth/logout", { method: "POST" });
    } finally {
      router.push(LOGIN_ROUTE);
      router.refresh();
    }
  }

  return (
    <button
      type="button"
      onClick={handleLogout}
      disabled={isLoggingOut}
      aria-label="Sign out"
      className={[
        "inline-flex items-center gap-2 rounded-lg px-3 py-2 text-sm font-medium",
        "text-slate-600 hover:bg-slate-100 hover:text-slate-900",
        "transition-colors duration-150 disabled:opacity-50",
        "focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-600",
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
      {!compact && <span>{isLoggingOut ? "Signing out..." : "Sign out"}</span>}
    </button>
  );
}
```

## Modal

Source: `components/ui/Modal.tsx`

```tsx
/**
 * components/ui/Modal.tsx
 *
 * Accessible modal dialog with backdrop fade, panel scale-in,
 * Escape-to-close, focus management, and responsive sizing.
 */

"use client";

import React, { useEffect, useRef } from "react";

interface ModalProps {
  isOpen: boolean;
  onClose: () => void;
  title: string;
  description?: string;
  children: React.ReactNode;
  footer?: React.ReactNode;
  maxWidth?: "sm" | "md" | "lg";
}

const WIDTH_CLASSES: Record<"sm" | "md" | "lg", string> = {
  sm: "max-w-sm",
  md: "max-w-md",
  lg: "max-w-lg",
};

export default function Modal({
  isOpen,
  onClose,
  title,
  description,
  children,
  footer,
  maxWidth = "md",
}: ModalProps) {
  const dialogRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!isOpen) return;

    const previouslyFocused = document.activeElement as HTMLElement | null;
    dialogRef.current?.focus();

    function handleKeyDown(event: KeyboardEvent) {
      if (event.key === "Escape") {
        onClose();
      }
    }

    document.addEventListener("keydown", handleKeyDown);
    const previousOverflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";

    return () => {
      document.removeEventListener("keydown", handleKeyDown);
      document.body.style.overflow = previousOverflow;
      previouslyFocused?.focus();
    };
  }, [isOpen, onClose]);

  if (!isOpen) return null;

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby="modal-title"
      aria-describedby={description ? "modal-description" : undefined}
    >
      {/* Backdrop */}
      <div
        className="animate-backdrop-in fixed inset-0 bg-slate-900/50 backdrop-blur-[2px]"
        onClick={onClose}
        aria-hidden="true"
      />

      {/* Dialog Panel */}
      <div
        ref={dialogRef}
        tabIndex={-1}
        className={`animate-modal-in relative z-10 w-full ${WIDTH_CLASSES[maxWidth]} rounded-xl border border-slate-200 bg-white shadow-xl focus:outline-none`}
      >
        <div className="flex items-start justify-between border-b border-slate-200 px-6 py-4">
          <div>
            <h2
              id="modal-title"
              className="text-base font-semibold text-slate-900"
            >
              {title}
            </h2>
            {description && (
              <p
                id="modal-description"
                className="mt-1 text-sm text-slate-500"
              >
                {description}
              </p>
            )}
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close dialog"
            className="ml-4 rounded-lg p-1.5 text-slate-400 transition-colors hover:bg-slate-100 hover:text-slate-600 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-600"
          >
            <svg
              className="h-5 w-5"
              fill="none"
              viewBox="0 0 24 24"
              stroke="currentColor"
              strokeWidth={2}
              aria-hidden="true"
            >
              <path
                strokeLinecap="round"
                strokeLinejoin="round"
                d="M6 18L18 6M6 6l12 12"
              />
            </svg>
          </button>
        </div>

        <div className="px-6 py-5 text-sm text-slate-600">{children}</div>

        {footer && (
          <div className="flex flex-col-reverse gap-2 border-t border-slate-200 bg-slate-50 px-6 py-4 rounded-b-xl sm:flex-row sm:justify-end sm:gap-3">
            {footer}
          </div>
        )}
      </div>
    </div>
  );
}
```

## Pagination

Source: `components/ui/Pagination.tsx`

```tsx
/**
 * components/ui/Pagination.tsx
 *
 * Reusable accessible pagination controls for multi-page datasets.
 */

"use client";

import React from "react";

interface PaginationProps {
  currentPage: number;
  totalItems: number;
  pageSize: number;
  onPageChange: (page: number) => void;
}

function buildPageNumbers(currentPage: number, totalPages: number): (number | "ellipsis")[] {
  if (totalPages <= 7) {
    return Array.from({ length: totalPages }, (_, index) => index + 1);
  }

  const pages: (number | "ellipsis")[] = [1];

  if (currentPage > 3) pages.push("ellipsis");

  const start = Math.max(2, currentPage - 1);
  const end = Math.min(totalPages - 1, currentPage + 1);

  for (let p = start; p <= end; p += 1) {
    pages.push(p);
  }

  if (currentPage < totalPages - 2) pages.push("ellipsis");

  pages.push(totalPages);
  return pages;
}

export default function Pagination({
  currentPage,
  totalItems,
  pageSize,
  onPageChange,
}: PaginationProps) {
  const totalPages = Math.max(1, Math.ceil(totalItems / pageSize));
  if (totalPages <= 1) return null;

  const startItem = (currentPage - 1) * pageSize + 1;
  const endItem = Math.min(currentPage * pageSize, totalItems);
  const pages = buildPageNumbers(currentPage, totalPages);

  return (
    <nav
      aria-label="Pagination"
      className="flex flex-col items-center justify-between gap-3 border-t border-slate-200 bg-white px-4 py-3 sm:flex-row sm:px-6"
    >
      <p className="text-xs text-slate-600">
        Showing <span className="font-semibold text-slate-900">{startItem}</span>
        {"–"}
        <span className="font-semibold text-slate-900">{endItem}</span> of{" "}
        <span className="font-semibold text-slate-900">{totalItems}</span>{" "}
        records
      </p>

      <div className="flex items-center gap-1">
        <button
          type="button"
          onClick={() => onPageChange(currentPage - 1)}
          disabled={currentPage <= 1}
          aria-label="Previous page"
          className="inline-flex h-9 items-center rounded-lg border border-slate-200 bg-white px-3 text-xs font-medium text-slate-700 transition-colors hover:bg-slate-50 disabled:cursor-not-allowed disabled:opacity-50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-600"
        >
          Previous
        </button>

        <div className="hidden items-center gap-1 sm:flex">
          {pages.map((item, idx) =>
            item === "ellipsis" ? (
              <span
                key={`ellipsis-${idx}`}
                className="px-2 text-xs text-slate-400"
                aria-hidden="true"
              >
                ...
              </span>
            ) : (
              <button
                key={item}
                type="button"
                onClick={() => onPageChange(item)}
                aria-current={item === currentPage ? "page" : undefined}
                className={[
                  "inline-flex h-9 min-w-9 items-center justify-center rounded-lg px-2.5 text-xs font-medium transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-600",
                  item === currentPage
                    ? "bg-blue-700 text-white shadow-xs"
                    : "border border-slate-200 bg-white text-slate-700 hover:bg-slate-50",
                ].join(" ")}
              >
                {item}
              </button>
            )
          )}
        </div>

        <span className="px-2 text-xs font-medium text-slate-600 sm:hidden">
          Page {currentPage} of {totalPages}
        </span>

        <button
          type="button"
          onClick={() => onPageChange(currentPage + 1)}
          disabled={currentPage >= totalPages}
          aria-label="Next page"
          className="inline-flex h-9 items-center rounded-lg border border-slate-200 bg-white px-3 text-xs font-medium text-slate-700 transition-colors hover:bg-slate-50 disabled:cursor-not-allowed disabled:opacity-50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-600"
        >
          Next
        </button>
      </div>
    </nav>
  );
}
```

## SearchInput

Source: `components/ui/SearchInput.tsx`

```tsx
/**
 * components/ui/SearchInput.tsx
 *
 * Reusable prominent search field with leading search icon and
 * accessible clear action button.
 */

"use client";

import React from "react";

interface SearchInputProps
  extends Omit<React.InputHTMLAttributes<HTMLInputElement>, "type"> {
  label?: string;
  onClear?: () => void;
}

export default function SearchInput({
  label,
  value,
  onClear,
  id = "search-input",
  name = "query",
  className = "",
  ...props
}: SearchInputProps) {
  const hasValue = typeof value === "string" && value.length > 0;

  return (
    <div className="flex flex-col gap-1.5">
      {label && (
        <label htmlFor={id} className="text-sm font-medium text-slate-700">
          {label}
        </label>
      )}
      <div className="relative">
        <span
          className="pointer-events-none absolute inset-y-0 left-3.5 flex items-center text-slate-400"
          aria-hidden="true"
        >
          <svg
            className="h-4 w-4"
            fill="none"
            viewBox="0 0 24 24"
            stroke="currentColor"
            strokeWidth={2}
          >
            <path
              strokeLinecap="round"
              strokeLinejoin="round"
              d="M21 21l-4.35-4.35m0 0A7.5 7.5 0 105.64 5.64a7.5 7.5 0 0011.01 11.01z"
            />
          </svg>
        </span>

        <input
          id={id}
          name={name}
          type="text"
          value={value}
          className={[
            "block w-full h-10 rounded-lg border border-slate-300 bg-white",
            "pl-10 pr-9 text-sm text-slate-900 placeholder:text-slate-400",
            "transition-colors duration-150",
            "hover:border-slate-400 focus:border-blue-600 focus:outline-none focus:ring-2 focus:ring-blue-600/20",
            className,
          ]
            .join(" ")
            .trim()}
          {...props}
        />

        {hasValue && onClear && (
          <button
            type="button"
            onClick={onClear}
            aria-label="Clear search query"
            className="absolute inset-y-0 right-2 flex items-center rounded-md px-1.5 text-slate-400 transition-colors hover:text-slate-600 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-600"
          >
            <svg
              className="h-4 w-4"
              viewBox="0 0 20 20"
              fill="currentColor"
              aria-hidden="true"
            >
              <path d="M6.28 5.22a.75.75 0 00-1.06 1.06L8.94 10l-3.72 3.72a.75.75 0 101.06 1.06L10 11.06l3.72 3.72a.75.75 0 101.06-1.06L11.06 10l3.72-3.72a.75.75 0 00-1.06-1.06L10 8.94 6.28 5.22z" />
            </svg>
          </button>
        )}
      </div>
    </div>
  );
}
```

## Select

Source: `components/ui/Select.tsx`

```tsx
/**
 * components/ui/Select.tsx
 *
 * Reusable select dropdown primitive matching Input dimensions,
 * borders, focus rings, and validation messaging.
 */

import React from "react";

export interface SelectOption {
  value: string;
  label: string;
}

interface SelectProps extends React.SelectHTMLAttributes<HTMLSelectElement> {
  label?: string;
  error?: string;
  helperText?: string;
  options: SelectOption[];
  placeholder?: string;
}

const BASE_SELECT_STYLES = [
  "block w-full h-10 appearance-none rounded-lg border bg-white",
  "pl-3.5 pr-9 text-sm text-slate-900",
  "transition-colors duration-150",
  "focus:outline-none focus:ring-2 focus:ring-offset-0",
  "disabled:bg-slate-50 disabled:text-slate-500 disabled:cursor-not-allowed",
].join(" ");

const NORMAL_SELECT_STYLES =
  "border-slate-300 hover:border-slate-400 focus:border-blue-600 focus:ring-blue-600/20";
const ERROR_SELECT_STYLES =
  "border-red-500 bg-red-50/30 focus:border-red-600 focus:ring-red-600/20";

function getDescribedBy(
  id: string,
  error?: string,
  helperText?: string
): string | undefined {
  if (error) return `${id}-error`;
  if (helperText) return `${id}-helper`;
  return undefined;
}

const Select = React.forwardRef<HTMLSelectElement, SelectProps>(
  (
    {
      label,
      error,
      helperText,
      options,
      placeholder,
      name,
      id,
      required,
      className = "",
      ...props
    },
    ref
  ) => {
    const selectId = id ?? name ?? "";
    const stateStyles = error ? ERROR_SELECT_STYLES : NORMAL_SELECT_STYLES;

    return (
      <div className="flex flex-col gap-1.5">
        {label && (
          <label
            htmlFor={selectId}
            className="text-sm font-medium text-slate-700"
          >
            {label}
            {required && (
              <span className="ml-1 text-red-600" aria-hidden="true">
                *
              </span>
            )}
          </label>
        )}

        <div className="relative">
          <select
            ref={ref}
            id={selectId}
            name={name}
            required={required}
            className={`${BASE_SELECT_STYLES} ${stateStyles} ${className}`.trim()}
            aria-invalid={!!error}
            aria-required={required || undefined}
            aria-describedby={getDescribedBy(selectId, error, helperText)}
            {...props}
          >
            {placeholder && (
              <option value="" disabled hidden>
                {placeholder}
              </option>
            )}
            {options.map((option) => (
              <option key={option.value} value={option.value}>
                {option.label}
              </option>
            ))}
          </select>
          <span
            className="pointer-events-none absolute inset-y-0 right-3 flex items-center text-slate-400"
            aria-hidden="true"
          >
            <svg
              className="h-4 w-4"
              viewBox="0 0 20 20"
              fill="currentColor"
            >
              <path
                fillRule="evenodd"
                d="M5.23 7.21a.75.75 0 011.06.02L10 11.168l3.71-3.938a.75.75 0 111.08 1.04l-4.25 4.5a.75.75 0 01-1.08 0l-4.25-4.5a.75.75 0 01.02-1.06z"
                clipRule="evenodd"
              />
            </svg>
          </span>
        </div>

        {error && (
          <p
            id={`${selectId}-error`}
            role="alert"
            className="flex items-center gap-1.5 text-xs font-medium text-red-600"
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
          <p id={`${selectId}-helper`} className="text-xs text-slate-500">
            {helperText}
          </p>
        )}
      </div>
    );
  }
);

Select.displayName = "Select";
export default Select;
```

## Skeleton

Source: `components/ui/Skeleton.tsx`

```tsx
/**
 * components/ui/Skeleton.tsx
 *
 * Loading skeleton placeholders for tables and patient detail panels.
 */

import React from "react";

export function Skeleton({ className = "" }: { className?: string }) {
  return (
    <div
      aria-hidden="true"
      className={`animate-pulse rounded-md bg-slate-200/80 ${className}`.trim()}
    />
  );
}

export function TableSkeleton({
  rows = 5,
  columns = 5,
}: {
  rows?: number;
  columns?: number;
}) {
  return (
    <div
      className="overflow-hidden rounded-xl border border-slate-200 bg-white shadow-xs"
      role="status"
      aria-label="Loading records"
    >
      <div className="border-b border-slate-200 bg-slate-50 px-6 py-3.5">
        <div className="flex gap-6">
          {Array.from({ length: columns }).map((_, colIdx) => (
            <Skeleton key={colIdx} className="h-4 w-24" />
          ))}
        </div>
      </div>
      <div className="divide-y divide-slate-100">
        {Array.from({ length: rows }).map((_, rowIdx) => (
          <div key={rowIdx} className="flex items-center gap-6 px-6 py-4">
            {Array.from({ length: columns }).map((_, colIdx) => (
              <Skeleton
                key={colIdx}
                className={colIdx === 0 ? "h-4 w-28" : "h-4 flex-1"}
              />
            ))}
          </div>
        ))}
      </div>
      <span className="sr-only">Loading records...</span>
    </div>
  );
}

export function DetailSkeleton() {
  return (
    <div
      className="overflow-hidden rounded-xl border border-slate-200 bg-white shadow-xs"
      role="status"
      aria-label="Loading patient record"
    >
      <div className="flex items-center justify-between border-b border-slate-200 px-6 py-5">
        <div className="space-y-2">
          <Skeleton className="h-6 w-48" />
          <Skeleton className="h-4 w-28" />
        </div>
        <div className="flex gap-3">
          <Skeleton className="h-10 w-28 rounded-lg" />
          <Skeleton className="h-10 w-28 rounded-lg" />
        </div>
      </div>
      <div className="grid grid-cols-1 gap-6 px-6 py-6 sm:grid-cols-2">
        {Array.from({ length: 6 }).map((_, idx) => (
          <div key={idx} className={idx === 5 ? "space-y-2 sm:col-span-2" : "space-y-2"}>
            <Skeleton className="h-3 w-24" />
            <Skeleton className="h-5 w-44" />
          </div>
        ))}
      </div>
      <span className="sr-only">Loading patient record...</span>
    </div>
  );
}
```

## Table

Source: `components/ui/Table.tsx`

```tsx
/**
 * components/ui/Table.tsx
 *
 * Reusable clinical data table primitives and EmptyState component.
 */

import React from "react";

export function TableContainer({
  children,
  className = "",
}: {
  children: React.ReactNode;
  className?: string;
}) {
  return (
    <div
      className={`overflow-hidden rounded-xl border border-slate-200 bg-white shadow-xs ${className}`.trim()}
    >
      <div className="overflow-x-auto">{children}</div>
    </div>
  );
}

export function Table({
  children,
  className = "",
}: {
  children: React.ReactNode;
  className?: string;
}) {
  return (
    <table className={`w-full border-collapse text-left text-sm ${className}`.trim()}>
      {children}
    </table>
  );
}

export function TableHead({ children }: { children: React.ReactNode }) {
  return (
    <thead className="border-b border-slate-200 bg-slate-50/90 text-xs font-semibold uppercase tracking-wider text-slate-500">
      {children}
    </thead>
  );
}

export function TableBody({ children }: { children: React.ReactNode }) {
  return <tbody className="divide-y divide-slate-100 bg-white">{children}</tbody>;
}

export function TableRow({
  children,
  className = "",
  ...props
}: React.HTMLAttributes<HTMLTableRowElement>) {
  return (
    <tr
      className={`transition-colors duration-100 hover:bg-blue-50/40 ${className}`.trim()}
      {...props}
    >
      {children}
    </tr>
  );
}

export function TableHeaderCell({
  children,
  className = "",
}: {
  children: React.ReactNode;
  className?: string;
}) {
  return (
    <th scope="col" className={`whitespace-nowrap px-5 py-3.5 ${className}`.trim()}>
      {children}
    </th>
  );
}

export function TableCell({
  children,
  className = "",
}: {
  children: React.ReactNode;
  className?: string;
}) {
  return (
    <td className={`px-5 py-3.5 text-slate-700 ${className}`.trim()}>
      {children}
    </td>
  );
}

interface EmptyStateProps {
  title: string;
  description: string;
  action?: React.ReactNode;
  icon?: React.ReactNode;
}

export function EmptyState({
  title,
  description,
  action,
  icon,
}: EmptyStateProps) {
  return (
    <div className="animate-fade-in-up flex flex-col items-center justify-center rounded-xl border border-dashed border-slate-300 bg-white px-6 py-12 text-center">
      <div className="mb-3 flex h-12 w-12 items-center justify-center rounded-full bg-slate-100 text-slate-500">
        {icon ?? (
          <svg
            className="h-6 w-6"
            fill="none"
            viewBox="0 0 24 24"
            stroke="currentColor"
            strokeWidth={1.75}
            aria-hidden="true"
          >
            <path
              strokeLinecap="round"
              strokeLinejoin="round"
              d="M9 12h6m-6 4h6m2 5H7a2 2 0 01-2-2V5a2 2 0 012-2h5.586a1 1 0 01.707.293l5.414 5.414a1 1 0 01.293.707V19a2 2 0 01-2 2z"
            />
          </svg>
        )}
      </div>
      <h3 className="text-sm font-semibold text-slate-900">{title}</h3>
      <p className="mt-1 max-w-sm text-sm text-slate-500">{description}</p>
      {action && <div className="mt-4">{action}</div>}
    </div>
  );
}
```

## Textarea

Source: `components/ui/Textarea.tsx`

```tsx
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
  "block w-full rounded-lg border bg-white",
  "px-3.5 py-2.5 text-sm text-slate-900",
  "placeholder:text-slate-400",
  "transition-colors duration-150",
  "focus:outline-none focus:ring-2 focus:ring-offset-0",
  "disabled:bg-slate-50 disabled:text-slate-500 disabled:cursor-not-allowed",
].join(" ");

const NORMAL_TEXTAREA_STYLES =
  "border-slate-300 hover:border-slate-400 focus:border-blue-600 focus:ring-blue-600/20";
const ERROR_TEXTAREA_STYLES =
  "border-red-500 bg-red-50/30 focus:border-red-600 focus:ring-red-600/20";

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
            className="text-sm font-medium text-slate-700"
          >
            {label}
            {required && (
              <span className="ml-1 text-red-600" aria-hidden="true">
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
            className="flex items-center gap-1.5 text-xs font-medium text-red-600"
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
          <p id={`${textareaId}-helper`} className="text-xs text-slate-500">
            {helperText}
          </p>
        )}
      </div>
    );
  }
);

Textarea.displayName = "Textarea";
export default Textarea;
```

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
    ? "transition-colors duration-150 hover:border-text-secondary"
    : "";

  return (
    <div
      className={`rounded-container border border-border-subtle bg-surface-raised shadow-none ${interactiveStyles} ${className}`.trim()}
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
      className={`border-b border-border-subtle px-6 py-4 ${className}`.trim()}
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
      className={`text-title-sm font-semibold text-text-primary ${className}`.trim()}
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
      className={`mt-0.5 text-body-sm text-text-secondary ${className}`.trim()}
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
      className={`rounded-b-container border-t border-border-subtle bg-surface-subtle px-6 py-4 ${className}`.trim()}
      {...props}
    >
      {children}
    </div>
  );
}

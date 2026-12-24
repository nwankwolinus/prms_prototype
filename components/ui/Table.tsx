/**
 * components/ui/Table.tsx
 *
 * Reusable clinical data table primitives and EmptyState component.
 */

import React from "react";
export { EmptyState } from "@/components/ui/EmptyState";

export function TableContainer({
  children,
  className = "",
}: {
  children: React.ReactNode;
  className?: string;
}) {
  return (
    <div
      className={`overflow-hidden rounded-container border border-border-subtle bg-surface-raised ${className}`.trim()}
      role="region"
      aria-label="Scrollable table"
      tabIndex={0}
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
    <table className={`w-full border-collapse text-left text-body-sm ${className}`.trim()}>
      {children}
    </table>
  );
}

export function TableHead({ children }: { children: React.ReactNode }) {
  return (
    <thead className="sticky top-0 border-b border-border-control bg-surface-subtle text-caption font-semibold uppercase tracking-wider text-text-secondary">
      {children}
    </thead>
  );
}

export function TableBody({ children }: { children: React.ReactNode }) {
  return <tbody className="divide-y divide-border-subtle bg-surface-raised">{children}</tbody>;
}

export function TableRow({
  children,
  className = "",
  ...props
}: React.HTMLAttributes<HTMLTableRowElement>) {
  return (
    <tr
      className={`min-h-12 transition-colors duration-150 hover:bg-surface-subtle ${className}`.trim()}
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
    <th scope="col" className={`whitespace-nowrap px-5 py-3.5 text-left ${className}`.trim()}>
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
    <td className={`min-h-12 px-5 py-3.5 text-text-primary ${className}`.trim()}>
      {children}
    </td>
  );
}


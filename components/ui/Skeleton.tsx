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
      className={`animate-pulse rounded-control bg-border-subtle motion-reduce:animate-none ${className}`.trim()}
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
      className="overflow-hidden rounded-container border border-border-subtle bg-surface-raised"
      role="status"
      aria-label="Loading records"
    >
      <div className="border-b border-border-subtle bg-surface-subtle px-6 py-3.5">
        <div className="flex gap-6">
          {Array.from({ length: columns }).map((_, colIdx) => (
            <Skeleton key={colIdx} className="h-4 w-24" />
          ))}
        </div>
      </div>
      <div className="divide-y divide-border-subtle">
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
      className="overflow-hidden rounded-container border border-border-subtle bg-surface-raised"
      role="status"
      aria-label="Loading patient record"
    >
      <div className="flex items-center justify-between border-b border-border-subtle px-6 py-5">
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

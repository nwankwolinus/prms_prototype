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
      className="flex flex-col items-center justify-between gap-3 border-t border-border-subtle bg-surface-raised px-4 py-3 sm:flex-row sm:px-6"
    >
      <p className="text-caption text-text-secondary" aria-live="polite">
        Showing <span className="font-semibold tabular-nums text-text-primary">{startItem}</span>
        {"–"}
        <span className="font-semibold tabular-nums text-text-primary">{endItem}</span> of{" "}
        <span className="font-semibold tabular-nums text-text-primary">{totalItems}</span>{" "}
        records
      </p>

      <div className="flex items-center gap-1">
        <button
          type="button"
          onClick={() => onPageChange(currentPage - 1)}
          disabled={currentPage <= 1}
          aria-disabled={currentPage <= 1}
          aria-label="Previous page"
          className="inline-flex min-h-11 items-center rounded-control border border-border-control bg-surface-raised px-3 text-caption font-medium text-text-primary transition-colors hover:bg-surface-subtle disabled:cursor-not-allowed disabled:border-border-subtle disabled:bg-surface-subtle disabled:text-text-muted focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-focus-ring"
        >
          Previous
        </button>

        <div className="hidden items-center gap-1 sm:flex">
          {pages.map((item, idx) =>
            item === "ellipsis" ? (
              <span
                key={`ellipsis-${idx}`}
                className="px-2 text-caption text-text-secondary"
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
                  "inline-flex min-h-11 min-w-11 items-center justify-center rounded-control px-2.5 text-caption font-medium transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-focus-ring",
                  item === currentPage
                    ? "border-2 border-brand bg-surface-subtle text-text-primary"
                    : "border border-border-control bg-surface-raised text-text-primary hover:bg-surface-subtle",
                ].join(" ")}
              >
                {item}
              </button>
            )
          )}
        </div>

        <span className="px-2 text-caption font-medium text-text-secondary sm:hidden">
          Page {currentPage} of {totalPages}
        </span>

        <button
          type="button"
          onClick={() => onPageChange(currentPage + 1)}
          disabled={currentPage >= totalPages}
          aria-disabled={currentPage >= totalPages}
          aria-label="Next page"
          className="inline-flex min-h-11 items-center rounded-control border border-border-control bg-surface-raised px-3 text-caption font-medium text-text-primary transition-colors hover:bg-surface-subtle disabled:cursor-not-allowed disabled:border-border-subtle disabled:bg-surface-subtle disabled:text-text-muted focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-focus-ring"
        >
          Next
        </button>
      </div>
    </nav>
  );
}

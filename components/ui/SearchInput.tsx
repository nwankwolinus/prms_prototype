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
        <label htmlFor={id} className="text-body-sm font-medium text-text-primary">
          {label}
        </label>
      )}
      <div className="relative" role="search">
        <span
          className="pointer-events-none absolute inset-y-0 left-3.5 flex items-center text-text-secondary"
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
            "block min-h-11 w-full rounded-control border border-border-control bg-surface-raised",
            "pl-10 pr-12 text-body text-text-primary placeholder:text-text-muted",
            "transition-colors duration-150",
            "hover:border-text-primary focus:border-action focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-focus-ring focus-visible:ring-offset-2 disabled:cursor-not-allowed disabled:bg-surface-subtle disabled:text-text-muted read-only:bg-surface-subtle",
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
            className="absolute inset-y-0 right-1 flex min-h-11 min-w-11 items-center justify-center rounded-control text-text-secondary transition-colors hover:bg-surface-subtle hover:text-text-primary focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-focus-ring"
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

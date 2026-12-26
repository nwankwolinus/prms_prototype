import type { SVGProps } from "react";

interface LogoProps {
  variant?: "full" | "mark-only";
  className?: string;
}

function PulseMark(props: SVGProps<SVGSVGElement>) {
  return (
    <svg viewBox="0 0 40 40" fill="none" {...props}>
      <path
        d="M4 21h8l4-10 7 19 5-12 3 3h5"
        stroke="currentColor"
        strokeWidth="3"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
    </svg>
  );
}

export default function Logo({ variant = "full", className = "" }: LogoProps) {
  const markOnly = variant === "mark-only";

  return (
    <span
      className={`inline-flex min-w-0 items-center gap-2.5 ${className}`.trim()}
      role={markOnly ? "img" : undefined}
      aria-label={markOnly ? "PRMS" : undefined}
    >
      <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-control bg-surface-subtle text-brand">
        <PulseMark
          className="h-7 w-7"
          aria-hidden="true"
          focusable="false"
        />
      </span>
      {!markOnly && (
        <span className="font-heading text-title font-bold tracking-tight text-text-primary">
          PRMS
        </span>
      )}
    </span>
  );
}

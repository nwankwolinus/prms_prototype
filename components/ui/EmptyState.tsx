import React from "react";

interface EmptyStateProps {
  title: string;
  description: string;
  action?: React.ReactNode;
  icon?: React.ReactNode;
}

export function EmptyState({ title, description, action, icon }: EmptyStateProps) {
  return (
    <section className="flex flex-col items-center justify-center rounded-container border border-dashed border-border-control bg-surface-raised px-6 py-10 text-center" aria-label={title}>
      <div className="mb-3 flex h-12 w-12 items-center justify-center rounded-container bg-surface-sage text-sage" aria-hidden={icon ? undefined : true}>
        {icon ?? (
          <svg className="h-6 w-6" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={1.75} aria-hidden="true">
            <path strokeLinecap="round" strokeLinejoin="round" d="M9 12h6m-6 4h6m2 5H7a2 2 0 01-2-2V5a2 2 0 012-2h5.586a1 1 0 01.707.293l5.414 5.414a1 1 0 01.293.707V19a2 2 0 01-2 2z" />
          </svg>
        )}
      </div>
      <h3 className="text-title-sm font-semibold text-text-primary">{title}</h3>
      <p className="mt-1 max-w-sm text-body-sm text-text-secondary">{description}</p>
      {action && <div className="mt-4">{action}</div>}
    </section>
  );
}

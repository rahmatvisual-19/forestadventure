import React from 'react';
import { PackageOpen, AlertTriangle } from 'lucide-react';

export interface EmptyStateProps {
  title: string;
  description: string;
  variant?: 'empty' | 'error';
  action?: React.ReactNode;
}

export function EmptyState({
  title,
  description,
  variant = 'empty',
  action,
}: EmptyStateProps) {
  const Icon = variant === 'error' ? AlertTriangle : PackageOpen;
  return (
    <div
      role={variant === 'error' ? 'alert' : 'status'}
      className={`p-6 sm:p-8 rounded-[var(--comp-card-radius)] border text-center max-w-lg mx-auto space-y-3 ${
        variant === 'error'
          ? 'bg-brandred/10 border-brandred/35 text-pine dark:text-offwhite'
          : 'bg-[var(--comp-card-bg)] border-[var(--comp-card-border)] text-pine dark:text-offwhite'
      }`}
    >
      <div className="w-12 h-12 rounded-full mx-auto bg-pine/10 dark:bg-offwhite/10 flex items-center justify-center">
        <Icon
          className={`w-6 h-6 ${
            variant === 'error' ? 'text-brandred dark:text-amber' : 'text-pine dark:text-amber'
          }`}
          aria-hidden="true"
        />
      </div>
      <div className="space-y-1">
        <h2 className="font-heading font-bold uppercase text-2xl tracking-tight">{title}</h2>
        <p className="text-sm text-[var(--text-muted)] leading-relaxed">{description}</p>
      </div>
      {action && <div className="pt-1 flex justify-center">{action}</div>}
    </div>
  );
}

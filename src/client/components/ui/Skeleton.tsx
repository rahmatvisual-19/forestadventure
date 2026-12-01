import React from 'react';

export function SkeletonLine({ className = 'h-4 w-full' }: { className?: string }) {
  return (
    <div
      aria-hidden="true"
      className={`rounded bg-pine/10 dark:bg-offwhite/10 animate-pulse ${className}`}
    />
  );
}

export function SkeletonCard() {
  return (
    <div
      aria-hidden="true"
      className="rounded-[var(--comp-card-radius)] bg-[var(--comp-card-bg)] border border-[var(--comp-card-border)] overflow-hidden flex flex-col"
    >
      <div className="aspect-[4/3] w-full bg-pine/10 dark:bg-offwhite/10 animate-pulse" />
      <div className="p-4 space-y-2.5">
        <SkeletonLine className="h-3 w-1/3" />
        <SkeletonLine className="h-5 w-4/5" />
        <SkeletonLine className="h-4 w-2/3" />
        <div className="pt-2">
          <SkeletonLine className="h-11 w-full rounded-[var(--comp-btn-radius)]" />
        </div>
      </div>
    </div>
  );
}

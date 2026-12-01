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

export function PageLoader({
  label = 'Memuat data...',
  sublabel,
}: {
  label?: string;
  sublabel?: string;
}) {
  return (
    <div
      role="status"
      aria-live="polite"
      className="p-8 sm:p-12 rounded-xl bg-offwhite-card dark:bg-pine-surface border border-pine/15 dark:border-white/10 flex flex-col items-center justify-center text-center gap-3"
    >
      <div className="relative w-10 h-10" aria-hidden="true">
        <div className="absolute inset-0 rounded-full border-4 border-pine/15 dark:border-white/15" />
        <div className="absolute inset-0 rounded-full border-4 border-transparent border-t-amber animate-spin" />
      </div>
      <div className="space-y-1">
        <p className="font-heading font-bold uppercase text-xl sm:text-2xl tracking-wide text-pine dark:text-offwhite">
          {label}
        </p>
        {sublabel && (
          <p className="text-xs sm:text-sm text-pine/70 dark:text-offwhite/65">{sublabel}</p>
        )}
      </div>
    </div>
  );
}

export function SkeletonTable({
  rows = 5,
  label = 'Memuat data tabel...',
}: {
  rows?: number;
  label?: string;
}) {
  return (
    <div role="status" aria-live="polite" className="p-4 sm:p-5 space-y-3">
      <div className="flex items-center gap-2.5 pb-2 border-b border-pine/10 dark:border-white/10">
        <div
          aria-hidden="true"
          className="w-4 h-4 rounded-full border-2 border-pine/20 dark:border-white/20 border-t-amber animate-spin shrink-0"
        />
        <span className="text-xs font-bold uppercase tracking-wider text-pine/75 dark:text-offwhite/75">
          {label}
        </span>
      </div>
      <div className="space-y-2.5" aria-hidden="true">
        {Array.from({ length: rows }).map((_, idx) => (
          <div
            key={idx}
            className="grid grid-cols-12 gap-3 items-center py-2.5 px-2 rounded-lg bg-pine/[0.03] dark:bg-white/[0.03]"
          >
            <SkeletonLine className="col-span-3 h-4" />
            <SkeletonLine className="col-span-4 h-4" />
            <SkeletonLine className="col-span-3 h-4" />
            <SkeletonLine className="col-span-2 h-6 rounded-full" />
          </div>
        ))}
      </div>
    </div>
  );
}

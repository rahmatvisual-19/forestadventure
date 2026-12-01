import React from 'react';

export type BadgeVariant =
  | 'sewa'
  | 'beli'
  | 'bekas'
  | 'tersedia'
  | 'terbatas'
  | 'habis'
  | 'netral';

export interface BadgeProps {
  variant?: BadgeVariant;
  children: React.ReactNode;
  className?: string;
}

const BADGE_CLASSES: Record<BadgeVariant, string> = {
  sewa: 'bg-pine text-offwhite dark:bg-pine-light dark:text-offwhite',
  beli: 'bg-brandgreen text-white',
  bekas: 'bg-amber text-pine',
  tersedia: 'bg-brandgreen text-white',
  terbatas: 'bg-amber text-pine',
  habis: 'bg-brandred text-white',
  netral:
    'bg-offwhite-muted text-pine dark:bg-pine-surface dark:text-offwhite border border-pine/15 dark:border-offwhite/15',
};

export function Badge({ variant = 'netral', children, className = '' }: BadgeProps) {
  return (
    <span
      className={`inline-flex items-center px-2.5 py-0.5 rounded-full text-[11px] font-bold tracking-wide leading-tight ${BADGE_CLASSES[variant]} ${className}`}
    >
      {children}
    </span>
  );
}

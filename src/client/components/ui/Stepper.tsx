import React from 'react';
import { Minus, Plus } from 'lucide-react';

export interface StepperProps {
  value: number;
  min?: number;
  max?: number;
  onChange: (next: number) => void;
  label: string;
  unitLabel?: string;
  disabled?: boolean;
}

export function Stepper({
  value,
  min = 1,
  max = 99,
  onChange,
  label,
  unitLabel,
  disabled = false,
}: StepperProps) {
  const canDec = !disabled && value > min;
  const canInc = !disabled && value < max;

  return (
    <div className="inline-flex items-center gap-1.5" role="group" aria-label={label}>
      <button
        type="button"
        disabled={!canDec}
        onClick={() => onChange(Math.max(min, value - 1))}
        aria-label={`Kurangi ${label}`}
        className="w-11 h-11 rounded-[var(--radius-sm)] border border-[var(--border-strong)] bg-[var(--comp-input-bg)] text-pine dark:text-offwhite flex items-center justify-center hover:bg-pine/10 dark:hover:bg-offwhite/10 disabled:opacity-40 disabled:cursor-not-allowed transition-colors"
      >
        <Minus className="w-4 h-4" aria-hidden="true" />
      </button>
      <span
        aria-live="polite"
        className="min-w-[44px] h-11 px-2 rounded-[var(--radius-sm)] border border-[var(--border-subtle)] bg-[var(--comp-input-bg)] text-pine dark:text-offwhite text-sm font-bold tabular-nums flex items-center justify-center"
      >
        {unitLabel ? `${value} ${unitLabel}` : value}
      </span>
      <button
        type="button"
        disabled={!canInc}
        onClick={() => onChange(Math.min(max, value + 1))}
        aria-label={`Tambah ${label}`}
        className="w-11 h-11 rounded-[var(--radius-sm)] border border-[var(--border-strong)] bg-[var(--comp-input-bg)] text-pine dark:text-offwhite flex items-center justify-center hover:bg-pine/10 dark:hover:bg-offwhite/10 disabled:opacity-40 disabled:cursor-not-allowed transition-colors"
      >
        <Plus className="w-4 h-4" aria-hidden="true" />
      </button>
    </div>
  );
}

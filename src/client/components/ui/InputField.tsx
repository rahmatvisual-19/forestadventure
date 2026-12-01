import React from 'react';

export interface InputFieldProps extends React.InputHTMLAttributes<HTMLInputElement> {
  id: string;
  label: string;
  helperText?: string;
  error?: string;
}

export const InputField = React.forwardRef<HTMLInputElement, InputFieldProps>(
  ({ id, label, helperText, error, className = '', ...props }, ref) => {
    const describedBy = error ? `${id}-error` : helperText ? `${id}-helper` : undefined;
    return (
      <div className="space-y-1">
        <label
          htmlFor={id}
          className="block text-xs font-bold uppercase tracking-wide text-pine dark:text-offwhite"
        >
          {label}
          {props.required && <span className="text-brandred dark:text-amber ml-0.5">*</span>}
        </label>
        <input
          ref={ref}
          id={id}
          aria-invalid={Boolean(error)}
          aria-describedby={describedBy}
          className={`w-full min-h-[44px] px-3 py-2 rounded-[var(--radius-sm)] bg-[var(--comp-input-bg)] text-pine dark:text-offwhite border text-sm transition-colors ${
            error
              ? 'border-brandred dark:border-red-400'
              : 'border-[var(--comp-input-border)] focus:border-amber'
          } ${className}`}
          {...props}
        />
        {error ? (
          <p id={`${id}-error`} role="alert" className="text-xs font-semibold text-brandred dark:text-red-300">
            {error}
          </p>
        ) : helperText ? (
          <p id={`${id}-helper`} className="text-xs text-[var(--text-muted)]">
            {helperText}
          </p>
        ) : null}
      </div>
    );
  }
);

InputField.displayName = 'InputField';

import type { ReactNode } from 'react';
import {
  fieldErrorClassName,
  fieldHintClassName,
  labelClassName,
} from './formStyles';

interface FormFieldProps {
  id: string;
  label: string;
  required?: boolean;
  hint?: string;
  error?: string | null;
  children: ReactNode;
  className?: string;
}

export function FormField({
  id,
  label,
  required = false,
  hint,
  error,
  children,
  className = '',
}: FormFieldProps) {
  return (
    <div className={className}>
      <label htmlFor={id} className={labelClassName}>
        {label}
        {required && (
          <span aria-hidden="true" className="ml-1 text-status-danger-fg">
            *
          </span>
        )}
      </label>
      <div className="mt-1.5">{children}</div>
      {hint && !error && <p className={fieldHintClassName}>{hint}</p>}
      {error && (
        <p role="alert" className={fieldErrorClassName}>
          {error}
        </p>
      )}
    </div>
  );
}

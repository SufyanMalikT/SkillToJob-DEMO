import type { ReactNode } from 'react';
import { Card } from '../../../components/ui/Card';
import { labelClassName } from '../../../components/ui/formStyles';

interface ProfileSectionCardProps {
  id?: string;
  title: string;
  subtitle?: string;
  badge?: ReactNode;
  action?: ReactNode;
  children: ReactNode;
}

export function ProfileSectionCard({
  id,
  title,
  subtitle,
  badge,
  action,
  children,
}: ProfileSectionCardProps) {
  const headingId = id ? `${id}-heading` : undefined;

  return (
    <Card as="section" className="scroll-mt-6 p-6" aria-labelledby={headingId}>
      <div
        id={id}
        className="flex flex-wrap items-start justify-between gap-4 border-b border-line-subtle pb-4"
      >
        <div className="space-y-1">
          <div className="flex flex-wrap items-center gap-2.5">
            <h2 id={headingId} className="text-lg font-semibold text-ink-primary">
              {title}
            </h2>
            {badge}
          </div>
          {subtitle && <p className="text-sm text-ink-secondary">{subtitle}</p>}
        </div>
        {action && <div className="shrink-0">{action}</div>}
      </div>
      <div className="mt-5">{children}</div>
    </Card>
  );
}

interface ProfileFormFieldProps {
  id: string;
  label: string;
  requirement?: 'required' | 'optional';
  children: ReactNode;
  className?: string;
}

export function ProfileFormField({
  id,
  label,
  requirement,
  children,
  className = '',
}: ProfileFormFieldProps) {
  return (
    <div className={className}>
      <div className="flex items-baseline justify-between gap-2">
        <label htmlFor={id} className={labelClassName}>
          {label}
        </label>
        {requirement === 'required' && (
          <span className="text-[11px] font-medium text-status-danger-fg" aria-hidden="true">
            Required
          </span>
        )}
        {requirement === 'optional' && (
          <span className="text-[11px] text-ink-muted" aria-hidden="true">
            Optional
          </span>
        )}
      </div>
      <div className="mt-1.5">{children}</div>
    </div>
  );
}

import type { ReactNode } from 'react';

export type BadgeVariant =
  | 'neutral'
  | 'accent'
  | 'self-reported'
  | 'evidence'
  | 'verified'
  | 'planned'
  | 'danger';

interface BadgeProps {
  variant?: BadgeVariant;
  children: ReactNode;
  className?: string;
}

const variantClasses: Record<BadgeVariant, string> = {
  neutral: 'border-line-subtle bg-elevated text-ink-secondary',
  accent: 'border-accent-primary/25 bg-accent-tint text-accent-primary',
  'self-reported':
    'border-status-self-reported-border bg-status-self-reported-bg text-status-self-reported-fg',
  evidence:
    'border-status-evidence-border bg-status-evidence-bg text-status-evidence-fg',
  verified:
    'border-status-verified-border bg-status-verified-bg text-status-verified-fg',
  planned:
    'border-status-planned-border bg-status-planned-bg text-status-planned-fg',
  danger:
    'border-status-danger-border bg-status-danger-bg text-status-danger-fg',
};

export function Badge({ variant = 'neutral', children, className = '' }: BadgeProps) {
  return (
    <span
      className={`inline-flex items-center gap-1.5 rounded-md border px-2 py-0.5 text-xs font-medium ${variantClasses[variant]} ${className}`}
    >
      {children}
    </span>
  );
}

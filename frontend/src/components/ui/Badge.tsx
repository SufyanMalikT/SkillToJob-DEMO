import type { ReactNode } from 'react';

type BadgeVariant =
  | 'neutral'
  | 'accent'
  | 'self-reported'
  | 'evidence'
  | 'verified'
  | 'planned';

interface BadgeProps {
  variant?: BadgeVariant;
  children: ReactNode;
  className?: string;
}

const variantClasses: Record<BadgeVariant, string> = {
  neutral: 'border-line-subtle bg-elevated text-ink-secondary',
  accent: 'border-accent-primary/30 bg-accent-primary/10 text-accent-bright',
  'self-reported':
    'border-status-self-reported/30 bg-status-self-reported/10 text-amber-300',
  evidence: 'border-sky-400/30 bg-sky-400/10 text-sky-300',
  verified: 'border-status-verified/30 bg-status-verified/10 text-emerald-300',
  planned: 'border-slate-600/50 bg-slate-800/70 text-ink-muted',
};

export function Badge({ variant = 'neutral', children, className = '' }: BadgeProps) {
  return (
    <span
      className={`inline-flex items-center gap-1.5 rounded-full border px-2.5 py-0.5 text-xs font-medium tracking-wide ${variantClasses[variant]} ${className}`}
    >
      {children}
    </span>
  );
}

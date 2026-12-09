export type ButtonVariant = 'primary' | 'secondary' | 'ghost' | 'danger';
export type ButtonSize = 'sm' | 'md' | 'lg';

const variantStyles: Record<ButtonVariant, string> = {
  primary:
    'bg-accent-primary text-accent-contrast font-semibold hover:bg-accent-hover shadow-xs',
  secondary:
    'border border-line-subtle bg-surface text-ink-primary font-medium hover:border-line-strong hover:bg-elevated',
  ghost:
    'text-ink-secondary font-medium hover:bg-elevated hover:text-ink-primary',
  danger:
    'border border-status-danger-border bg-status-danger-bg text-status-danger-fg font-medium hover:opacity-90',
};

const sizeStyles: Record<ButtonSize, string> = {
  sm: 'px-3 py-1.5 text-xs rounded-[var(--radius-control)]',
  md: 'px-4 py-2 text-sm rounded-[var(--radius-control)]',
  lg: 'px-5 py-2.5 text-sm sm:text-base rounded-[var(--radius-control)]',
};

export function buttonClassNames({
  variant = 'primary',
  size = 'md',
  className = '',
}: {
  variant?: ButtonVariant;
  size?: ButtonSize;
  className?: string;
} = {}): string {
  return `inline-flex items-center justify-center gap-2 transition-colors duration-150 disabled:cursor-not-allowed disabled:opacity-55 ${variantStyles[variant]} ${sizeStyles[size]} ${className}`.trim();
}

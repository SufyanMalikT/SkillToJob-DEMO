import type { ButtonHTMLAttributes, ReactNode } from 'react';

type ButtonVariant = 'primary' | 'secondary' | 'ghost' | 'danger';
type ButtonSize = 'sm' | 'md' | 'lg';

interface ButtonProps extends ButtonHTMLAttributes<HTMLButtonElement> {
  variant?: ButtonVariant;
  size?: ButtonSize;
  children: ReactNode;
}

const variantStyles: Record<ButtonVariant, string> = {
  primary:
    'bg-accent-primary text-slate-950 font-semibold hover:bg-accent-bright shadow-[0_0_24px_-6px_rgba(6,182,212,0.55)]',
  secondary:
    'border border-line-subtle bg-elevated text-ink-primary font-semibold hover:border-line-strong hover:bg-surface-hover',
  ghost: 'text-ink-secondary font-medium hover:bg-elevated hover:text-ink-primary',
  danger:
    'border border-status-danger/30 bg-status-danger/10 text-rose-300 font-medium hover:bg-status-danger/20',
};

const sizeStyles: Record<ButtonSize, string> = {
  sm: 'px-3 py-1.5 text-xs rounded-lg',
  md: 'px-4 py-2.5 text-sm rounded-[var(--radius-control)]',
  lg: 'px-5 py-3 text-sm sm:text-base rounded-[var(--radius-control)]',
};

export function Button({
  variant = 'primary',
  size = 'md',
  className = '',
  type = 'button',
  children,
  ...props
}: ButtonProps) {
  return (
    <button
      type={type}
      className={`inline-flex items-center justify-center gap-2 transition-colors duration-150 disabled:cursor-not-allowed disabled:opacity-55 ${variantStyles[variant]} ${sizeStyles[size]} ${className}`}
      {...props}
    >
      {children}
    </button>
  );
}

import type { HTMLAttributes, ReactNode } from 'react';

interface CardProps extends HTMLAttributes<HTMLDivElement> {
  children: ReactNode;
  className?: string;
  interactive?: boolean;
}

export function Card({ children, className = '', interactive = false, ...props }: CardProps) {
  return (
    <div
      className={`rounded-[var(--radius-panel)] border border-line-subtle bg-surface shadow-[var(--shadow-panel)] ${
        interactive
          ? 'transition-colors duration-200 hover:border-line-strong hover:bg-elevated/80'
          : ''
      } ${className}`}
      {...props}
    >
      {children}
    </div>
  );
}

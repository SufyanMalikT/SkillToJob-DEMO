import type { HTMLAttributes, ReactNode } from 'react';

interface CardProps extends HTMLAttributes<HTMLElement> {
  children: ReactNode;
  className?: string;
  interactive?: boolean;
  as?: 'div' | 'article' | 'section';
}

export function Card({
  children,
  className = '',
  interactive = false,
  as: Component = 'div',
  ...props
}: CardProps) {
  return (
    <Component
      className={`rounded-[var(--radius-panel)] border border-line-subtle bg-surface shadow-[var(--shadow-panel)] ${
        interactive
          ? 'transition-colors duration-150 hover:border-line-strong hover:bg-elevated/60'
          : ''
      } ${className}`}
      {...props}
    >
      {children}
    </Component>
  );
}

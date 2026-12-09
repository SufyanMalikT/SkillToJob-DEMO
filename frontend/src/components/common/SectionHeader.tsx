import type { ReactNode } from 'react';

interface SectionHeaderProps {
  eyebrow: string;
  title: string;
  titleId?: string;
  description?: string;
  align?: 'left' | 'center';
  action?: ReactNode;
}

export function SectionHeader({
  eyebrow,
  title,
  titleId,
  description,
  align = 'left',
  action,
}: SectionHeaderProps) {
  const alignment = align === 'center' ? 'mx-auto max-w-2xl text-center' : 'max-w-2xl';

  return (
    <div
      className={`flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between ${
        align === 'center' ? 'justify-center' : ''
      }`}
    >
      <div className={alignment}>
        <p className="text-xs font-semibold tracking-wide text-accent-primary uppercase">
          {eyebrow}
        </p>
        <h2
          id={titleId}
          className="mt-2 text-2xl font-semibold tracking-tight text-ink-primary sm:text-3xl"
        >
          {title}
        </h2>
        {description && (
          <p className="mt-2.5 text-sm leading-relaxed text-ink-secondary sm:text-base">
            {description}
          </p>
        )}
      </div>
      {action && <div className="shrink-0">{action}</div>}
    </div>
  );
}

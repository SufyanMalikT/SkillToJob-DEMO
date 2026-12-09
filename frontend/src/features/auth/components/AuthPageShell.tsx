import type { ReactNode } from 'react';
import { Link } from 'react-router-dom';
import { BrandLogo } from '../../../components/common/BrandLogo';
import { ThemeToggle } from '../../../components/common/ThemeToggle';
import { buttonClassNames } from '../../../components/ui/buttonStyles';
import { Card } from '../../../components/ui/Card';

interface AuthPageShellProps {
  eyebrow: string;
  title: string;
  description: string;
  maxWidthClassName?: string;
  footer: ReactNode;
  children: ReactNode;
}

export function AuthPageShell({
  eyebrow,
  title,
  description,
  maxWidthClassName = 'max-w-md',
  footer,
  children,
}: AuthPageShellProps) {
  return (
    <div className="relative flex min-h-screen flex-col bg-canvas text-ink-primary">
      <div
        className="bg-network-grid pointer-events-none absolute inset-0 opacity-35"
        aria-hidden="true"
      />

      <header className="relative z-10 border-b border-line-subtle bg-surface">
        <div className="mx-auto flex h-16 max-w-6xl items-center justify-between gap-4 px-4 sm:px-6">
          <Link to="/" aria-label="Return to Global Skill-To-Job OS homepage" className="min-w-0">
            <BrandLogo />
          </Link>

          <div className="flex shrink-0 items-center gap-2">
            <ThemeToggle />
            <Link to="/" className={buttonClassNames({ variant: 'ghost', size: 'sm' })}>
              Home
            </Link>
          </div>
        </div>
      </header>

      <main className="relative z-10 flex flex-1 flex-col items-center justify-center px-4 py-10 sm:px-6 sm:py-14">
        <Card className={`w-full ${maxWidthClassName} p-6 sm:p-8`}>
          <div className="border-b border-line-subtle pb-5">
            <p className="text-xs font-semibold tracking-wide text-accent-primary uppercase">
              {eyebrow}
            </p>
            <h1 className="mt-1.5 text-2xl font-bold tracking-tight text-ink-primary">{title}</h1>
            <p className="mt-1.5 text-sm leading-relaxed text-ink-secondary">{description}</p>
          </div>

          <div className="mt-6">{children}</div>

          <div className="mt-6 border-t border-line-subtle pt-5 text-center text-sm text-ink-secondary">
            {footer}
          </div>
        </Card>
      </main>
    </div>
  );
}

import { useEffect, useId, type ReactNode } from 'react';
import { Button } from './Button';

interface DialogProps {
  open: boolean;
  onClose: () => void;
  title: string;
  eyebrow?: string;
  subtitle?: string;
  maxWidthClassName?: string;
  disableClose?: boolean;
  children: ReactNode;
}

export function Dialog({
  open,
  onClose,
  title,
  eyebrow,
  subtitle,
  maxWidthClassName = 'max-w-xl',
  disableClose = false,
  children,
}: DialogProps) {
  const titleId = useId();

  useEffect(() => {
    if (!open || disableClose) {
      return;
    }

    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        onClose();
      }
    };

    window.addEventListener('keydown', handleKeyDown);
    return () => {
      window.removeEventListener('keydown', handleKeyDown);
    };
  }, [open, disableClose, onClose]);

  if (!open) {
    return null;
  }

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4"
      onClick={(event) => {
        if (!disableClose && event.target === event.currentTarget) {
          onClose();
        }
      }}
    >
      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby={titleId}
        className={`max-h-[90vh] w-full overflow-y-auto rounded-[var(--radius-panel)] border border-line-subtle bg-surface p-6 text-ink-primary shadow-[var(--shadow-elevated)] ${maxWidthClassName}`}
      >
        <div className="flex items-start justify-between gap-4 border-b border-line-subtle pb-4">
          <div>
            {eyebrow && (
              <p className="text-xs font-semibold tracking-wide text-accent-primary uppercase">
                {eyebrow}
              </p>
            )}
            <h2 id={titleId} className="mt-0.5 text-lg font-semibold text-ink-primary">
              {title}
            </h2>
            {subtitle && <p className="mt-1 text-sm text-ink-secondary">{subtitle}</p>}
          </div>

          <Button
            variant="ghost"
            size="sm"
            disabled={disableClose}
            onClick={onClose}
            aria-label="Close dialog"
          >
            Close
          </Button>
        </div>

        <div className="mt-5">{children}</div>
      </div>
    </div>
  );
}

import type { ReactNode } from 'react';
import { Button } from './Button';
import { Card } from './Card';
import { Skeleton } from './Skeleton';

interface EmptyStateProps {
  title: string;
  description: string;
  action?: ReactNode;
  icon?: ReactNode;
  className?: string;
}

export function EmptyState({
  title,
  description,
  action,
  icon,
  className = '',
}: EmptyStateProps) {
  return (
    <Card className={`p-8 text-center ${className}`}>
      {icon && (
        <div className="mx-auto mb-3 flex h-10 w-10 items-center justify-center rounded-lg border border-line-subtle bg-elevated text-ink-secondary">
          {icon}
        </div>
      )}
      <h2 className="text-base font-semibold text-ink-primary">{title}</h2>
      <p className="mx-auto mt-1.5 max-w-lg text-sm leading-relaxed text-ink-secondary">
        {description}
      </p>
      {action && <div className="mt-5 flex flex-wrap justify-center gap-2.5">{action}</div>}
    </Card>
  );
}

interface ErrorAlertProps {
  message: string;
  detail?: string;
  onRetry?: () => void;
  retryLabel?: string;
  action?: ReactNode;
  className?: string;
}

export function ErrorAlert({
  message,
  detail,
  onRetry,
  retryLabel = 'Retry',
  action,
  className = '',
}: ErrorAlertProps) {
  return (
    <div
      role="alert"
      className={`rounded-[var(--radius-panel)] border border-status-danger-border bg-status-danger-bg p-4 ${className}`}
    >
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="space-y-0.5">
          <p className="text-sm font-medium text-status-danger-fg">{message}</p>
          {detail && <p className="text-xs text-status-danger-fg/85">{detail}</p>}
        </div>
        {(onRetry || action) && (
          <div className="flex items-center gap-2">
            {onRetry && (
              <Button variant="secondary" size="sm" onClick={onRetry}>
                {retryLabel}
              </Button>
            )}
            {action}
          </div>
        )}
      </div>
    </div>
  );
}

interface SuccessBannerProps {
  message: string;
  onDismiss?: () => void;
  className?: string;
}

export function SuccessBanner({ message, onDismiss, className = '' }: SuccessBannerProps) {
  return (
    <div
      role="status"
      className={`rounded-[var(--radius-panel)] border border-status-verified-border bg-status-verified-bg p-4 ${className}`}
    >
      <div className="flex flex-wrap items-center justify-between gap-3">
        <p className="text-sm font-medium text-status-verified-fg">{message}</p>
        {onDismiss && (
          <Button variant="ghost" size="sm" onClick={onDismiss}>
            Dismiss
          </Button>
        )}
      </div>
    </div>
  );
}

interface LoadingStateProps {
  label?: string;
  rows?: number;
  className?: string;
}

export function LoadingState({
  label = 'Loading...',
  rows = 4,
  className = '',
}: LoadingStateProps) {
  return (
    <Card className={`space-y-3 p-5 ${className}`} role="status" aria-label={label}>
      <span className="sr-only">{label}</span>
      {Array.from({ length: rows }, (_, idx) => (
        <Skeleton key={idx} className="h-11 w-full" />
      ))}
    </Card>
  );
}

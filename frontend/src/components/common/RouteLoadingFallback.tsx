interface RouteLoadingFallbackProps {
  compact?: boolean;
  label?: string;
}

export function RouteLoadingFallback({
  compact = false,
  label = 'Loading page...',
}: RouteLoadingFallbackProps) {
  if (compact) {
    return (
      <div
        role="status"
        aria-live="polite"
        className="flex min-h-[16rem] items-center justify-center px-4 py-12"
      >
        <p className="text-sm font-medium text-ink-secondary">{label}</p>
      </div>
    );
  }

  return (
    <div
      role="status"
      aria-live="polite"
      className="flex min-h-screen items-center justify-center bg-canvas px-4"
    >
      <p className="text-sm font-medium text-ink-secondary">{label}</p>
    </div>
  );
}

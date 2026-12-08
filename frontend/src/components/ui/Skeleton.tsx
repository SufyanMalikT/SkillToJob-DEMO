interface SkeletonProps {
  className?: string;
}

export function Skeleton({ className = '' }: SkeletonProps) {
  return (
    <div
      aria-hidden="true"
      className={`animate-gentle-pulse rounded-lg bg-elevated/90 ${className}`}
    />
  );
}

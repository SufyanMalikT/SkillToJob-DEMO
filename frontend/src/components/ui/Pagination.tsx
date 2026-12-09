import { Button } from './Button';

interface PaginationProps {
  page: number;
  totalPages: number;
  totalCount: number;
  itemLabel?: string;
  onPageChange: (nextPage: number) => void;
  className?: string;
}

export function Pagination({
  page,
  totalPages,
  totalCount,
  itemLabel = 'item',
  onPageChange,
  className = '',
}: PaginationProps) {
  const safeTotalPages = Math.max(1, totalPages);
  const plural = totalCount === 1 ? '' : 's';

  return (
    <nav
      aria-label="Pagination"
      className={`flex flex-wrap items-center justify-between gap-3 border-t border-line-subtle pt-4 ${className}`}
    >
      <p className="text-xs text-ink-secondary tabular-nums">
        Page <span className="font-semibold text-ink-primary">{page}</span> of{' '}
        <span className="font-semibold text-ink-primary">{safeTotalPages}</span> ({totalCount}{' '}
        {itemLabel}
        {plural})
      </p>
      <div className="flex items-center gap-2">
        <Button
          variant="secondary"
          size="sm"
          disabled={page <= 1}
          onClick={() => onPageChange(Math.max(1, page - 1))}
        >
          Previous
        </Button>
        <Button
          variant="secondary"
          size="sm"
          disabled={page >= safeTotalPages}
          onClick={() => onPageChange(Math.min(safeTotalPages, page + 1))}
        >
          Next
        </Button>
      </div>
    </nav>
  );
}

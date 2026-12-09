import type { ReactNode, TdHTMLAttributes, ThHTMLAttributes } from 'react';

interface DataTableProps {
  children: ReactNode;
  minWidthClassName?: string;
  className?: string;
}

export function DataTable({
  children,
  minWidthClassName = 'min-w-[680px]',
  className = '',
}: DataTableProps) {
  return (
    <div className={`overflow-hidden rounded-[var(--radius-panel)] border border-line-subtle bg-surface shadow-[var(--shadow-panel)] ${className}`}>
      <div className="overflow-x-auto">
        <table className={`w-full border-collapse text-left text-sm ${minWidthClassName}`}>
          {children}
        </table>
      </div>
    </div>
  );
}

export function TableHead({ children }: { children: ReactNode }) {
  return (
    <thead>
      <tr className="border-b border-line-subtle bg-subtle text-xs font-semibold text-ink-secondary">
        {children}
      </tr>
    </thead>
  );
}

interface TableHeaderCellProps extends ThHTMLAttributes<HTMLTableCellElement> {
  align?: 'left' | 'right';
}

export function TableHeaderCell({
  align = 'left',
  className = '',
  children,
  ...props
}: TableHeaderCellProps) {
  return (
    <th
      scope="col"
      className={`px-4 py-3 font-semibold ${align === 'right' ? 'text-right' : 'text-left'} ${className}`}
      {...props}
    >
      {children}
    </th>
  );
}

export function TableBody({ children }: { children: ReactNode }) {
  return <tbody className="divide-y divide-line-subtle">{children}</tbody>;
}

export function TableRow({
  children,
  className = '',
}: {
  children: ReactNode;
  className?: string;
}) {
  return (
    <tr className={`transition-colors duration-150 hover:bg-elevated/50 ${className}`}>
      {children}
    </tr>
  );
}

interface TableCellProps extends TdHTMLAttributes<HTMLTableCellElement> {
  align?: 'left' | 'right';
  numeric?: boolean;
}

export function TableCell({
  align = 'left',
  numeric = false,
  className = '',
  children,
  ...props
}: TableCellProps) {
  return (
    <td
      className={`px-4 py-3.5 align-middle ${align === 'right' ? 'text-right' : 'text-left'} ${
        numeric ? 'font-mono text-xs tabular-nums' : ''
      } ${className}`}
      {...props}
    >
      {children}
    </td>
  );
}

import type { ReactNode } from 'react';
import { Card } from '../../../components/ui/Card';

interface ProfileSectionCardProps {
  title: string;
  subtitle?: string;
  action?: ReactNode;
  children: ReactNode;
}

export function ProfileSectionCard({ title, subtitle, action, children }: ProfileSectionCardProps) {
  return (
    <Card className="p-6">
      <div className="flex flex-wrap items-start justify-between gap-4 border-b border-line-subtle pb-4">
        <div>
          <h2 className="text-lg font-semibold text-ink-primary">{title}</h2>
          {subtitle && <p className="mt-1 text-sm text-ink-secondary">{subtitle}</p>}
        </div>
        {action && <div>{action}</div>}
      </div>
      <div className="mt-5">{children}</div>
    </Card>
  );
}

import { SectionHeader } from '../../../components/common/SectionHeader';
import { Card } from '../../../components/ui/Card';
import { safeExternalHref } from '../../passport/formatters';
import type { EmployerCertification } from '../types';

interface EmployerCertificationsSectionProps {
  items: EmployerCertification[];
}

export function EmployerCertificationsSection({ items }: EmployerCertificationsSectionProps) {
  return (
    <section aria-labelledby="employer-certifications-heading" className="space-y-4">
      <SectionHeader
        eyebrow="Industry Credentials"
        title="Certifications"
        titleId="employer-certifications-heading"
        description="External certifications and credentials earned by the candidate."
      />

      {items.length === 0 ? (
        <Card className="p-6 text-center">
          <p className="text-sm text-ink-muted">No certifications recorded.</p>
        </Card>
      ) : (
        <Card className="overflow-hidden p-6">
          <ul className="divide-y divide-line-subtle">
            {items.map((item) => {
              const url = safeExternalHref(item.credential_url);
              return (
                <li key={item.id} className="py-4 first:pt-0 last:pb-0">
                  <div className="flex flex-wrap items-start justify-between gap-2">
                    <div>
                      <p className="text-base font-semibold text-ink-primary">{item.name}</p>
                      <p className="text-sm text-ink-secondary">{item.issuing_organization}</p>
                      <p className="mt-1 font-mono text-xs text-ink-muted">
                        Issued {item.issue_date}
                        {item.expiration_date ? ` · Expires ${item.expiration_date}` : ''}
                      </p>
                    </div>
                    {url && (
                      <a
                        href={url}
                        target="_blank"
                        rel="noreferrer"
                        className="inline-flex items-center rounded-[var(--radius-control)] border border-line-subtle bg-elevated px-3 py-1.5 text-xs font-medium text-accent-bright transition hover:border-line-strong hover:bg-surface-hover"
                      >
                        View Credential ↗
                      </a>
                    )}
                  </div>
                </li>
              );
            })}
          </ul>
        </Card>
      )}
    </section>
  );
}

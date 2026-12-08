import { SectionHeader } from '../../../components/common/SectionHeader';
import { Card } from '../../../components/ui/Card';
import type { EmployerWorkExperience } from '../types';

interface EmployerExperienceSectionProps {
  items: EmployerWorkExperience[];
}

export function EmployerExperienceSection({ items }: EmployerExperienceSectionProps) {
  return (
    <section aria-labelledby="employer-experience-heading" className="space-y-4">
      <SectionHeader
        eyebrow="Professional History"
        title="Work Experience"
        titleId="employer-experience-heading"
        description="Candidate professional employment history and roles."
      />

      {items.length === 0 ? (
        <Card className="p-6 text-center">
          <p className="text-sm text-ink-muted">No work experience records provided.</p>
        </Card>
      ) : (
        <Card className="overflow-hidden p-6">
          <ul className="divide-y divide-line-subtle">
            {items.map((item) => (
              <li key={item.id} className="py-4 first:pt-0 last:pb-0">
                <p className="text-base font-semibold text-ink-primary">{item.position}</p>
                <p className="text-sm font-medium text-accent-teal">{item.company}</p>
                <p className="mt-1 font-mono text-xs text-ink-muted">
                  {item.employment_type ? `${item.employment_type} · ` : ''}
                  {item.start_date} – {item.is_current ? 'Present' : item.end_date}
                </p>
                {item.description && (
                  <p className="mt-2 text-sm leading-relaxed text-ink-secondary">{item.description}</p>
                )}
              </li>
            ))}
          </ul>
        </Card>
      )}
    </section>
  );
}

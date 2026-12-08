import { SectionHeader } from '../../../components/common/SectionHeader';
import { Card } from '../../../components/ui/Card';
import type { EmployerEducation } from '../types';

interface EmployerEducationSectionProps {
  items: EmployerEducation[];
}

export function EmployerEducationSection({ items }: EmployerEducationSectionProps) {
  return (
    <section aria-labelledby="employer-education-heading" className="space-y-4">
      <SectionHeader
        eyebrow="Academic Background"
        title="Education"
        titleId="employer-education-heading"
        description="Candidate educational qualifications and academic background."
      />

      {items.length === 0 ? (
        <Card className="p-6 text-center">
          <p className="text-sm text-ink-muted">No education records provided.</p>
        </Card>
      ) : (
        <Card className="overflow-hidden p-6">
          <ul className="divide-y divide-line-subtle">
            {items.map((item) => (
              <li key={item.id} className="py-4 first:pt-0 last:pb-0">
                <p className="text-base font-semibold text-ink-primary">
                  {item.degree} {item.field_of_study ? `— ${item.field_of_study}` : ''}
                </p>
                <p className="text-sm text-ink-secondary">{item.institution}</p>
                <p className="mt-1 font-mono text-xs text-ink-muted">
                  {item.start_date} – {item.is_ongoing ? 'Present' : item.end_date}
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

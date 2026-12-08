import { SectionHeader } from '../../../components/common/SectionHeader';
import { Badge } from '../../../components/ui/Badge';
import { Card } from '../../../components/ui/Card';
import { proficiencyLabels } from '../../passport/formatters';
import type { EmployerSelfReportedSkill } from '../types';

interface EmployerSelfReportedSkillsSectionProps {
  items: EmployerSelfReportedSkill[];
}

export function EmployerSelfReportedSkillsSection({ items }: EmployerSelfReportedSkillsSectionProps) {
  return (
    <section aria-labelledby="employer-self-reported-heading" className="space-y-4">
      <SectionHeader
        eyebrow="Candidate Declarations"
        title="Self-Reported Skills"
        titleId="employer-self-reported-heading"
        description="Skills declared by the candidate that do not currently have verified assessment evidence."
      />

      {items.length === 0 ? (
        <Card className="p-6">
          <p className="text-sm text-ink-secondary">No unverified self-reported skills declared.</p>
        </Card>
      ) : (
        <Card className="overflow-hidden">
          <ul className="divide-y divide-line-subtle">
            {items.map((item) => (
              <li
                key={item.id}
                className="flex flex-col gap-2 p-5 sm:flex-row sm:items-center sm:justify-between"
              >
                <div>
                  <div className="flex flex-wrap items-center gap-2.5">
                    <h3 className="text-base font-semibold text-ink-primary">{item.skill.name}</h3>
                    <Badge variant="self-reported">Self-reported · Unverified</Badge>
                  </div>
                  <p className="mt-1 text-xs text-ink-muted">
                    <span>{item.skill.category}</span>
                    <span aria-hidden="true"> · </span>
                    <span>Proficiency: {proficiencyLabels[item.proficiency_level]}</span>
                    {item.years_of_experience !== null && (
                      <>
                        <span aria-hidden="true"> · </span>
                        <span className="font-mono tabular-nums">{item.years_of_experience} yrs</span>
                      </>
                    )}
                  </p>
                </div>
              </li>
            ))}
          </ul>
        </Card>
      )}
    </section>
  );
}

import { Link } from 'react-router-dom';
import { SectionHeader } from '../../../components/common/SectionHeader';
import { Badge } from '../../../components/ui/Badge';
import { Card } from '../../../components/ui/Card';
import { proficiencyLabels } from '../formatters';
import type { PassportSelfReportedSkill } from '../types';

interface SelfReportedSkillsSectionProps {
  items: PassportSelfReportedSkill[];
}

export function SelfReportedSkillsSection({ items }: SelfReportedSkillsSectionProps) {
  return (
    <section aria-labelledby="passport-self-reported-heading" className="space-y-4">
      <SectionHeader
        eyebrow="Candidate Declarations"
        title="Self-Reported Skills"
        titleId="passport-self-reported-heading"
        description="Skills declared on your profile that do not yet have passing assessment evidence."
        action={
          <Link
            to="/assessments"
            className="inline-flex items-center rounded-[var(--radius-control)] bg-accent-primary px-4 py-2 text-xs font-semibold whitespace-nowrap text-slate-950 transition-colors hover:bg-accent-bright"
          >
            Browse Assessments to Verify
          </Link>
        }
      />

      {items.length === 0 ? (
        <Card className="p-6">
          <p className="text-sm text-ink-secondary">
            No unverified self-reported skills are pending verification. Manage declared skills in
            your{' '}
            <Link to="/candidate/profile" className="font-medium text-accent-bright hover:underline">
              Candidate Profile
            </Link>
            .
          </p>
        </Card>
      ) : (
        <Card className="overflow-hidden">
          <ul className="divide-y divide-line-subtle">
            {items.map((item) => (
              <li
                key={item.id}
                className="flex flex-col gap-3 p-5 sm:flex-row sm:items-center sm:justify-between"
              >
                <div>
                  <div className="flex flex-wrap items-center gap-2.5">
                    <h3 className="text-base font-semibold text-ink-primary">{item.skill.name}</h3>
                    <Badge variant="self-reported">Self-reported · Unverified</Badge>
                  </div>
                  <p className="mt-1 text-xs text-ink-muted">
                    <span>{item.skill.category}</span>
                    <span aria-hidden="true"> · </span>
                    <span>Declared proficiency: {proficiencyLabels[item.proficiency_level]}</span>
                    {item.years_of_experience !== null && (
                      <>
                        <span aria-hidden="true"> · </span>
                        <span className="font-mono tabular-nums">
                          {item.years_of_experience} yrs
                        </span>
                      </>
                    )}
                  </p>
                </div>

                <Link
                  to="/assessments"
                  className="inline-flex shrink-0 items-center rounded-[var(--radius-control)] border border-line-subtle bg-elevated px-3.5 py-2 text-xs font-semibold whitespace-nowrap text-ink-primary transition-colors hover:border-line-strong hover:bg-surface-hover"
                >
                  Find Assessment
                </Link>
              </li>
            ))}
          </ul>
        </Card>
      )}
    </section>
  );
}

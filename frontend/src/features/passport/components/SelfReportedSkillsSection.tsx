import { Link } from 'react-router-dom';
import { SectionHeader } from '../../../components/common/SectionHeader';
import { Badge } from '../../../components/ui/Badge';
import { buttonClassNames } from '../../../components/ui/buttonStyles';
import { Card } from '../../../components/ui/Card';
import { proficiencyLabels } from '../formatters';
import type { PassportSelfReportedSkill } from '../types';

interface SelfReportedSkillsSectionProps {
  items: PassportSelfReportedSkill[];
}

export function SelfReportedSkillsSection({ items }: SelfReportedSkillsSectionProps) {
  return (
    <section
      id="self-reported-skills"
      aria-labelledby="passport-self-reported-heading"
      className="scroll-mt-6 space-y-4"
    >
      <SectionHeader
        eyebrow="Candidate Declarations"
        title="Self-Reported Skills"
        titleId="passport-self-reported-heading"
        description="Skills declared on your profile that do not yet have passing assessment evidence. Employers view these as unverified declarations."
        action={
          <Link
            to="/assessments"
            className={buttonClassNames({ variant: 'primary', size: 'sm' })}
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
            <Link
              to="/candidate/profile"
              className="font-medium text-accent-primary hover:underline"
            >
              Candidate Profile
            </Link>
            .
          </p>
        </Card>
      ) : (
        <Card className="overflow-hidden border-l-4 border-l-status-self-reported">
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
                  className={buttonClassNames({
                    variant: 'secondary',
                    size: 'sm',
                    className: 'shrink-0 whitespace-nowrap',
                  })}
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

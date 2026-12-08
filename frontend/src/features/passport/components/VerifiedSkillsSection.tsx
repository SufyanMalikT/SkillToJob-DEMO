import { Link } from 'react-router-dom';
import { SectionHeader } from '../../../components/common/SectionHeader';
import { Card } from '../../../components/ui/Card';
import type { PassportVerifiedSkill } from '../types';
import { VerifiedSkillCard } from './VerifiedSkillCard';

interface VerifiedSkillsSectionProps {
  items: PassportVerifiedSkill[];
}

export function VerifiedSkillsSection({ items }: VerifiedSkillsSectionProps) {
  return (
    <section aria-labelledby="passport-verified-skills-heading" className="space-y-4">
      <SectionHeader
        eyebrow="Assessment-Backed Credentials"
        title="Verified Skills"
        titleId="passport-verified-skills-heading"
        description="Skills verified by passing practical or objective assessments. Self-reported proficiency is always displayed separately from verification."
      />

      {items.length === 0 ? (
        <Card className="p-6 text-center">
          <p className="text-sm font-medium text-ink-primary">No verified skills yet</p>
          <p className="mt-1.5 text-sm text-ink-secondary">
            Pass a published practical or multiple-choice assessment to earn verified skill
            evidence.
          </p>
          <div className="mt-4">
            <Link
              to="/assessments"
              className="inline-flex items-center rounded-[var(--radius-control)] bg-accent-primary px-4 py-2 text-xs font-semibold text-slate-950 transition-colors hover:bg-accent-bright"
            >
              Browse Assessments
            </Link>
          </div>
        </Card>
      ) : (
        <div className="space-y-4">
          {items.map((item) => (
            <VerifiedSkillCard key={item.skill.id} item={item} />
          ))}
        </div>
      )}
    </section>
  );
}

import { Link } from 'react-router-dom';
import { SectionHeader } from '../../../components/common/SectionHeader';
import { buttonClassNames } from '../../../components/ui/buttonStyles';
import { EmptyState } from '../../../components/ui/StateFeedback';
import type { PassportVerifiedSkill } from '../types';
import { VerifiedSkillCard } from './VerifiedSkillCard';

interface VerifiedSkillsSectionProps {
  items: PassportVerifiedSkill[];
}

export function VerifiedSkillsSection({ items }: VerifiedSkillsSectionProps) {
  return (
    <section
      id="verified-skills"
      aria-labelledby="passport-verified-skills-heading"
      className="scroll-mt-6 space-y-4"
    >
      <SectionHeader
        eyebrow="Assessment-Backed Credentials"
        title="Verified Skills"
        titleId="passport-verified-skills-heading"
        description="Skills verified by passing practical or objective assessments. Self-reported proficiency is always displayed separately from verification."
      />

      {items.length === 0 ? (
        <EmptyState
          title="No verified skills yet"
          description="Pass a published practical or multiple-choice assessment to earn verified skill evidence."
          action={
            <Link
              to="/assessments"
              className={buttonClassNames({ variant: 'primary', size: 'sm' })}
            >
              Browse Assessments
            </Link>
          }
        />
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

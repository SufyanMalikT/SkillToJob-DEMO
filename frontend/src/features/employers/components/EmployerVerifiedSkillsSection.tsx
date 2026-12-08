import { SectionHeader } from '../../../components/common/SectionHeader';
import { Card } from '../../../components/ui/Card';
import type { EmployerVerifiedSkill } from '../types';
import { EmployerVerifiedSkillCard } from './EmployerVerifiedSkillCard';

interface EmployerVerifiedSkillsSectionProps {
  items: EmployerVerifiedSkill[];
}

export function EmployerVerifiedSkillsSection({ items }: EmployerVerifiedSkillsSectionProps) {
  return (
    <section aria-labelledby="employer-verified-skills-heading" className="space-y-4">
      <SectionHeader
        eyebrow="Assessment-Backed Credentials"
        title="Verified Skills"
        titleId="employer-verified-skills-heading"
        description="Skills verified by passing practical or objective assessments."
      />

      {items.length === 0 ? (
        <Card className="p-6 text-center">
          <p className="text-sm font-medium text-ink-primary">No verified skills yet</p>
          <p className="mt-1.5 text-sm text-ink-secondary">
            This candidate has not yet earned verified skill evidence from passing assessments.
          </p>
        </Card>
      ) : (
        <div className="space-y-4">
          {items.map((item) => (
            <EmployerVerifiedSkillCard key={item.skill.id} item={item} />
          ))}
        </div>
      )}
    </section>
  );
}

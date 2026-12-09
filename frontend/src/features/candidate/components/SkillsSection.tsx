import { useState, type FormEvent } from 'react';
import { Link, useInRouterContext } from 'react-router-dom';
import { Badge } from '../../../components/ui/Badge';
import { Button } from '../../../components/ui/Button';
import { ErrorAlert } from '../../../components/ui/StateFeedback';
import { inputClassName, selectClassName } from '../../../components/ui/formStyles';
import { AuthApiError } from '../../auth/authApi';
import { createCandidateSkill, deleteCandidateSkill } from '../candidateApi';
import type { CandidateSkill, SkillCatalogItem, SkillProficiency } from '../types';
import { ProfileFormField, ProfileSectionCard } from './ProfileSectionCard';

interface SkillsSectionProps {
  catalog: SkillCatalogItem[];
  items: CandidateSkill[];
  onChange: (items: CandidateSkill[]) => void;
}

export function SkillsSection({ catalog, items, onChange }: SkillsSectionProps) {
  const inRouter = useInRouterContext();
  const [selectedSkillId, setSelectedSkillId] = useState('');
  const [proficiency, setProficiency] = useState<SkillProficiency>('INTERMEDIATE');
  const [yearsExp, setYearsExp] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [removingId, setRemovingId] = useState<string | null>(null);

  const verifiedCount = items.filter((item) => item.is_verified).length;
  const selfReportedCount = items.length - verifiedCount;

  const handleAddCandidateSkill = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    setError(null);

    if (!selectedSkillId) {
      setError('Select a skill from the catalog.');
      return;
    }

    setIsSubmitting(true);
    try {
      const created = await createCandidateSkill({
        skill_id: selectedSkillId,
        proficiency_level: proficiency,
        years_of_experience: yearsExp.trim() === '' ? null : Number(yearsExp),
      });
      onChange([...items, created]);
      setSelectedSkillId('');
      setYearsExp('');
    } catch (err) {
      setError(err instanceof AuthApiError ? err.message : 'Unable to add skill.');
    } finally {
      setIsSubmitting(false);
    }
  };

  const handleRemove = async (id: string) => {
    setError(null);
    setRemovingId(id);
    try {
      await deleteCandidateSkill(id);
      onChange(items.filter((item) => item.id !== id));
    } catch (err) {
      setError(err instanceof AuthApiError ? err.message : 'Unable to remove skill.');
    } finally {
      setRemovingId(null);
    }
  };

  return (
    <ProfileSectionCard
      id="skills"
      title="Skills (Self-Reported)"
      subtitle="Declare canonical skills on your profile. Verification badges are granted separately when you pass practical assessments."
      badge={
        <div className="flex flex-wrap gap-1.5">
          {verifiedCount > 0 && <Badge variant="verified">{verifiedCount} Verified</Badge>}
          <Badge variant="self-reported">{selfReportedCount} Self-reported</Badge>
        </div>
      }
      action={
        inRouter ? (
          <Link
            to="/assessments"
            className="text-xs font-semibold text-accent-primary hover:underline"
          >
            Verify via assessments
          </Link>
        ) : null
      }
    >
      {error && <ErrorAlert message={error} className="mb-4" />}

      <form
        onSubmit={handleAddCandidateSkill}
        className="mb-5 grid grid-cols-1 gap-3 rounded-[var(--radius-panel)] border border-line-subtle bg-subtle/60 p-4 sm:grid-cols-4"
      >
        <ProfileFormField id="skill-select" label="Skill" requirement="required">
          <select
            id="skill-select"
            value={selectedSkillId}
            onChange={(e) => setSelectedSkillId(e.target.value)}
            className={selectClassName}
          >
            <option value="">Select skill...</option>
            {catalog.map((skill) => (
              <option key={skill.id} value={skill.id}>
                {skill.name} ({skill.category})
              </option>
            ))}
          </select>
        </ProfileFormField>

        <ProfileFormField id="skill-proficiency" label="Proficiency">
          <select
            id="skill-proficiency"
            value={proficiency}
            onChange={(e) => setProficiency(e.target.value as SkillProficiency)}
            className={selectClassName}
          >
            <option value="BEGINNER">Beginner</option>
            <option value="INTERMEDIATE">Intermediate</option>
            <option value="ADVANCED">Advanced</option>
            <option value="EXPERT">Expert</option>
          </select>
        </ProfileFormField>

        <ProfileFormField id="skill-years" label="Years (optional)">
          <input
            id="skill-years"
            type="number"
            min={0}
            max={60}
            step="0.5"
            value={yearsExp}
            onChange={(e) => setYearsExp(e.target.value)}
            className={inputClassName}
          />
        </ProfileFormField>

        <div className="flex items-end">
          <Button type="submit" disabled={isSubmitting} className="w-full">
            {isSubmitting ? 'Adding...' : 'Add skill'}
          </Button>
        </div>
      </form>

      {items.length === 0 ? (
        <div className="rounded-[var(--radius-panel)] border border-dashed border-line-subtle bg-subtle/40 px-5 py-7 text-center">
          <p className="text-sm font-medium text-ink-secondary">No skills added yet.</p>
          <p className="mt-1 text-xs text-ink-muted">
            Select a skill above to declare your proficiency and experience.
          </p>
        </div>
      ) : (
        <ul className="grid grid-cols-1 gap-3 sm:grid-cols-2">
          {items.map((item) => (
            <li
              key={item.id}
              className="flex items-center justify-between gap-3 rounded-[var(--radius-control)] border border-line-subtle bg-subtle/60 p-3.5"
            >
              <div className="min-w-0">
                <p className="text-sm font-semibold text-ink-primary">
                  {item.skill.name}{' '}
                  <span className="text-xs font-normal text-ink-muted">
                    ({item.skill.category})
                  </span>
                </p>
                <div className="mt-1.5 flex flex-wrap items-center gap-2">
                  <Badge variant="neutral">{item.proficiency_level}</Badge>
                  {item.years_of_experience !== null && (
                    <span className="font-mono text-xs text-ink-secondary tabular-nums">
                      {item.years_of_experience} yrs
                    </span>
                  )}
                  <Badge variant={item.is_verified ? 'verified' : 'self-reported'}>
                    {item.is_verified ? 'Verified' : 'Self-reported'}
                  </Badge>
                </div>
              </div>
              <Button
                variant="danger"
                size="sm"
                disabled={removingId === item.id}
                onClick={() => handleRemove(item.id)}
              >
                {removingId === item.id ? 'Removing...' : 'Remove'}
              </Button>
            </li>
          ))}
        </ul>
      )}
    </ProfileSectionCard>
  );
}

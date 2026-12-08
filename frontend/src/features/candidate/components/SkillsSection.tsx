import { useState, type FormEvent } from 'react';
import { Badge } from '../../../components/ui/Badge';
import { Button } from '../../../components/ui/Button';
import { inputClassName, selectClassName } from '../../../components/ui/formStyles';
import { AuthApiError } from '../../auth/authApi';
import {
  createCandidateSkill,
  createCatalogSkill,
  deleteCandidateSkill,
} from '../candidateApi';
import type { CandidateSkill, SkillCatalogItem, SkillProficiency } from '../types';
import { ProfileSectionCard } from './ProfileSectionCard';

interface SkillsSectionProps {
  catalog: SkillCatalogItem[];
  items: CandidateSkill[];
  onCatalogChange: (catalog: SkillCatalogItem[]) => void;
  onChange: (items: CandidateSkill[]) => void;
}

export function SkillsSection({
  catalog,
  items,
  onCatalogChange,
  onChange,
}: SkillsSectionProps) {
  const [selectedSkillId, setSelectedSkillId] = useState('');
  const [proficiency, setProficiency] = useState<SkillProficiency>('INTERMEDIATE');
  const [yearsExp, setYearsExp] = useState('');
  const [newSkillName, setNewSkillName] = useState('');
  const [newSkillCategory, setNewSkillCategory] = useState('');
  const [showNewSkillForm, setShowNewSkillForm] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [isSubmitting, setIsSubmitting] = useState(false);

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

  const handleCreateCatalogSkill = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    setError(null);

    if (!newSkillName.trim() || !newSkillCategory.trim()) {
      setError('Skill name and category are required.');
      return;
    }

    setIsSubmitting(true);
    try {
      const createdSkill = await createCatalogSkill({
        name: newSkillName.trim(),
        category: newSkillCategory.trim(),
      });
      onCatalogChange([...catalog, createdSkill]);
      setSelectedSkillId(createdSkill.id);
      setNewSkillName('');
      setNewSkillCategory('');
      setShowNewSkillForm(false);
    } catch (err) {
      setError(err instanceof AuthApiError ? err.message : 'Unable to create catalog skill.');
    } finally {
      setIsSubmitting(false);
    }
  };

  const handleRemove = async (id: string) => {
    setError(null);
    try {
      await deleteCandidateSkill(id);
      onChange(items.filter((item) => item.id !== id));
    } catch (err) {
      setError(err instanceof AuthApiError ? err.message : 'Unable to remove skill.');
    }
  };

  return (
    <ProfileSectionCard
      title="Skills (Self-Reported)"
      subtitle="Self-reported skills are tracked separately from future assessment-verified credentials."
      action={
        <Button
          variant="secondary"
          size="sm"
          onClick={() => setShowNewSkillForm((prev) => !prev)}
        >
          {showNewSkillForm ? 'Hide new skill' : 'New catalog skill'}
        </Button>
      }
    >
      {error && (
        <div
          role="alert"
          className="mb-4 rounded-lg border border-status-danger/35 bg-status-danger/10 px-3 py-2 text-sm text-rose-200"
        >
          {error}
        </div>
      )}

      {showNewSkillForm && (
        <form
          onSubmit={handleCreateCatalogSkill}
          className="mb-4 grid grid-cols-1 gap-3 rounded-xl border border-line-subtle bg-canvas/70 p-4 sm:grid-cols-3"
        >
          <div>
            <label
              htmlFor="catalog-skill-name"
              className="block text-xs font-medium text-ink-secondary"
            >
              New skill name
            </label>
            <input
              id="catalog-skill-name"
              type="text"
              value={newSkillName}
              onChange={(e) => setNewSkillName(e.target.value)}
              placeholder="e.g. TypeScript"
              className={`mt-1 ${inputClassName}`}
            />
          </div>
          <div>
            <label
              htmlFor="catalog-skill-category"
              className="block text-xs font-medium text-ink-secondary"
            >
              Category
            </label>
            <input
              id="catalog-skill-category"
              type="text"
              value={newSkillCategory}
              onChange={(e) => setNewSkillCategory(e.target.value)}
              placeholder="e.g. Frontend"
              className={`mt-1 ${inputClassName}`}
            />
          </div>
          <div className="flex items-end">
            <Button type="submit" disabled={isSubmitting} className="w-full">
              Add to catalog
            </Button>
          </div>
        </form>
      )}

      <form
        onSubmit={handleAddCandidateSkill}
        className="mb-5 grid grid-cols-1 gap-3 rounded-xl border border-line-subtle bg-canvas/70 p-4 sm:grid-cols-4"
      >
        <div>
          <label htmlFor="skill-select" className="block text-xs font-medium text-ink-secondary">
            Skill
          </label>
          <select
            id="skill-select"
            value={selectedSkillId}
            onChange={(e) => setSelectedSkillId(e.target.value)}
            className={`mt-1 ${selectClassName}`}
          >
            <option value="">Select skill...</option>
            {catalog.map((skill) => (
              <option key={skill.id} value={skill.id}>
                {skill.name} ({skill.category})
              </option>
            ))}
          </select>
        </div>

        <div>
          <label
            htmlFor="skill-proficiency"
            className="block text-xs font-medium text-ink-secondary"
          >
            Proficiency
          </label>
          <select
            id="skill-proficiency"
            value={proficiency}
            onChange={(e) => setProficiency(e.target.value as SkillProficiency)}
            className={`mt-1 ${selectClassName}`}
          >
            <option value="BEGINNER">Beginner</option>
            <option value="INTERMEDIATE">Intermediate</option>
            <option value="ADVANCED">Advanced</option>
            <option value="EXPERT">Expert</option>
          </select>
        </div>

        <div>
          <label htmlFor="skill-years" className="block text-xs font-medium text-ink-secondary">
            Years (optional)
          </label>
          <input
            id="skill-years"
            type="number"
            min={0}
            max={60}
            step="0.5"
            value={yearsExp}
            onChange={(e) => setYearsExp(e.target.value)}
            className={`mt-1 ${inputClassName}`}
          />
        </div>

        <div className="flex items-end">
          <Button type="submit" disabled={isSubmitting} className="w-full">
            Add skill
          </Button>
        </div>
      </form>

      {items.length === 0 ? (
        <div className="rounded-xl border border-dashed border-line-subtle bg-canvas/40 px-4 py-6 text-center">
          <p className="text-sm text-ink-muted">No skills added yet.</p>
        </div>
      ) : (
        <ul className="grid grid-cols-1 gap-3 sm:grid-cols-2">
          {items.map((item) => (
            <li
              key={item.id}
              className="flex items-center justify-between gap-3 rounded-xl border border-line-subtle bg-canvas/70 p-3.5"
            >
              <div>
                <p className="text-sm font-semibold text-ink-primary">
                  {item.skill.name}{' '}
                  <span className="text-xs font-normal text-ink-muted">
                    ({item.skill.category})
                  </span>
                </p>
                <div className="mt-1.5 flex flex-wrap items-center gap-2">
                  <Badge variant="neutral">{item.proficiency_level}</Badge>
                  {item.years_of_experience !== null && (
                    <span className="font-mono text-xs text-ink-secondary">
                      {item.years_of_experience} yrs
                    </span>
                  )}
                  <Badge variant={item.is_verified ? 'verified' : 'self-reported'}>
                    {item.is_verified ? 'Verified' : 'Self-reported'}
                  </Badge>
                </div>
              </div>
              <Button variant="danger" size="sm" onClick={() => handleRemove(item.id)}>
                Remove
              </Button>
            </li>
          ))}
        </ul>
      )}
    </ProfileSectionCard>
  );
}

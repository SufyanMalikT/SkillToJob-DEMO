import { useState, type FormEvent } from 'react';
import { Badge } from '../../../components/ui/Badge';
import { Button } from '../../../components/ui/Button';
import { ErrorAlert } from '../../../components/ui/StateFeedback';
import {
  inputClassName,
  selectClassName,
  textareaClassName,
} from '../../../components/ui/formStyles';
import { AuthApiError } from '../../auth/authApi';
import { createExperience, deleteExperience, updateExperience } from '../candidateApi';
import type { EmploymentType, WorkExperience } from '../types';
import { ProfileFormField, ProfileSectionCard } from './ProfileSectionCard';

interface ExperienceSectionProps {
  items: WorkExperience[];
  onChange: (items: WorkExperience[]) => void;
}

export function ExperienceSection({ items, onChange }: ExperienceSectionProps) {
  const [showForm, setShowForm] = useState(false);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [company, setCompany] = useState('');
  const [position, setPosition] = useState('');
  const [employmentType, setEmploymentType] = useState<EmploymentType>('FULL_TIME');
  const [startDate, setStartDate] = useState('');
  const [endDate, setEndDate] = useState('');
  const [isCurrent, setIsCurrent] = useState(false);
  const [description, setDescription] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [deletingId, setDeletingId] = useState<string | null>(null);

  const resetForm = () => {
    setEditingId(null);
    setCompany('');
    setPosition('');
    setEmploymentType('FULL_TIME');
    setStartDate('');
    setEndDate('');
    setIsCurrent(false);
    setDescription('');
    setError(null);
    setShowForm(false);
  };

  const openEdit = (item: WorkExperience) => {
    setEditingId(item.id);
    setCompany(item.company);
    setPosition(item.position);
    setEmploymentType(item.employment_type);
    setStartDate(item.start_date);
    setEndDate(item.end_date ?? '');
    setIsCurrent(item.is_current);
    setDescription(item.description);
    setError(null);
    setShowForm(true);
  };

  const handleSubmit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    setError(null);

    if (!company.trim() || !position.trim() || !startDate) {
      setError('Company, position, and start date are required.');
      return;
    }
    if (!isCurrent && !endDate) {
      setError('End date is required unless this is your current role.');
      return;
    }
    if (!isCurrent && endDate < startDate) {
      setError('End date cannot be earlier than start date.');
      return;
    }

    setIsSubmitting(true);
    const payload = {
      company: company.trim(),
      position: position.trim(),
      employment_type: employmentType,
      start_date: startDate,
      end_date: isCurrent ? null : endDate,
      is_current: isCurrent,
      description: description.trim(),
    };

    try {
      if (editingId) {
        const updated = await updateExperience(editingId, payload);
        onChange(items.map((item) => (item.id === editingId ? updated : item)));
      } else {
        const created = await createExperience(payload);
        onChange([created, ...items]);
      }
      resetForm();
    } catch (err) {
      setError(err instanceof AuthApiError ? err.message : 'Failed to save work experience.');
    } finally {
      setIsSubmitting(false);
    }
  };

  const handleDelete = async (id: string) => {
    setError(null);
    setDeletingId(id);
    try {
      await deleteExperience(id);
      onChange(items.filter((item) => item.id !== id));
    } catch (err) {
      setError(err instanceof AuthApiError ? err.message : 'Failed to delete work experience.');
    } finally {
      setDeletingId(null);
    }
  };

  return (
    <ProfileSectionCard
      id="experience"
      title="Work Experience"
      subtitle="Employment history, internships, and contract roles."
      badge={<Badge variant="neutral">{items.length}</Badge>}
      action={
        !showForm ? (
          <Button size="sm" onClick={() => setShowForm(true)}>
            Add experience
          </Button>
        ) : null
      }
    >
      {error && !showForm && <ErrorAlert message={error} className="mb-4" />}

      {showForm && (
        <form
          onSubmit={handleSubmit}
          noValidate
          className="mb-6 space-y-4 rounded-[var(--radius-panel)] border border-line-subtle bg-subtle/60 p-4 sm:p-5"
        >
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h3 className="text-sm font-semibold text-ink-primary">
              {editingId ? 'Edit work experience' : 'New work experience'}
            </h3>
            <span className="text-xs text-ink-muted">Required &amp; optional fields marked</span>
          </div>

          {error && <ErrorAlert message={error} />}

          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <ProfileFormField id="exp-company" label="Company" requirement="required">
              <input
                id="exp-company"
                type="text"
                required
                value={company}
                onChange={(e) => setCompany(e.target.value)}
                className={inputClassName}
              />
            </ProfileFormField>

            <ProfileFormField id="exp-position" label="Position" requirement="required">
              <input
                id="exp-position"
                type="text"
                required
                value={position}
                onChange={(e) => setPosition(e.target.value)}
                className={inputClassName}
              />
            </ProfileFormField>

            <ProfileFormField id="exp-type" label="Employment type">
              <select
                id="exp-type"
                value={employmentType}
                onChange={(e) => setEmploymentType(e.target.value as EmploymentType)}
                className={selectClassName}
              >
                <option value="FULL_TIME">Full-time</option>
                <option value="PART_TIME">Part-time</option>
                <option value="CONTRACT">Contract</option>
                <option value="INTERNSHIP">Internship</option>
                <option value="FREELANCE">Freelance</option>
              </select>
            </ProfileFormField>

            <div className="flex items-end pb-2">
              <label className="inline-flex items-center gap-2.5 text-sm font-medium text-ink-secondary">
                <input
                  type="checkbox"
                  checked={isCurrent}
                  onChange={(e) => {
                    setIsCurrent(e.target.checked);
                    if (e.target.checked) {
                      setEndDate('');
                    }
                  }}
                  className="h-4 w-4 rounded border-line-strong accent-accent-primary"
                />
                I currently work here
              </label>
            </div>

            <ProfileFormField id="exp-start" label="Start date" requirement="required">
              <input
                id="exp-start"
                type="date"
                required
                value={startDate}
                onChange={(e) => setStartDate(e.target.value)}
                className={inputClassName}
              />
            </ProfileFormField>

            {!isCurrent && (
              <ProfileFormField id="exp-end" label="End date" requirement="required">
                <input
                  id="exp-end"
                  type="date"
                  required
                  value={endDate}
                  onChange={(e) => setEndDate(e.target.value)}
                  className={inputClassName}
                />
              </ProfileFormField>
            )}
          </div>

          <ProfileFormField id="exp-desc" label="Description" requirement="optional">
            <textarea
              id="exp-desc"
              rows={2}
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              className={textareaClassName}
            />
          </ProfileFormField>

          <div className="flex flex-wrap gap-3">
            <Button type="submit" disabled={isSubmitting}>
              {isSubmitting ? 'Saving...' : editingId ? 'Update experience' : 'Save experience'}
            </Button>
            <Button variant="secondary" onClick={resetForm} disabled={isSubmitting}>
              Cancel
            </Button>
          </div>
        </form>
      )}

      {items.length === 0 ? (
        <div className="rounded-[var(--radius-panel)] border border-dashed border-line-subtle bg-subtle/40 px-5 py-7 text-center">
          <p className="text-sm font-medium text-ink-secondary">
            No work experience records added yet.
          </p>
          <p className="mt-1 text-xs text-ink-muted">
            Add engineering roles, internships, or freelance engagements to give employers context.
          </p>
        </div>
      ) : (
        <ul className="divide-y divide-line-subtle">
          {items.map((item) => (
            <li
              key={item.id}
              className="flex flex-wrap items-start justify-between gap-4 py-4 first:pt-1 last:pb-1"
            >
              <div className="space-y-1">
                <p className="text-sm font-semibold text-ink-primary">
                  {item.position} ·{' '}
                  <span className="font-normal text-ink-muted">
                    {item.employment_type.replace('_', ' ')}
                  </span>
                </p>
                <p className="text-sm text-ink-secondary">{item.company}</p>
                <p className="font-mono text-xs text-ink-muted tabular-nums">
                  {item.start_date} – {item.is_current ? 'Present' : item.end_date}
                </p>
                {item.description && (
                  <p className="pt-1 text-sm leading-relaxed text-ink-secondary">
                    {item.description}
                  </p>
                )}
              </div>
              <div className="flex gap-2">
                <Button variant="secondary" size="sm" onClick={() => openEdit(item)}>
                  Edit
                </Button>
                <Button
                  variant="danger"
                  size="sm"
                  disabled={deletingId === item.id}
                  onClick={() => handleDelete(item.id)}
                >
                  {deletingId === item.id ? 'Deleting...' : 'Delete'}
                </Button>
              </div>
            </li>
          ))}
        </ul>
      )}
    </ProfileSectionCard>
  );
}

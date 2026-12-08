import { useState, type FormEvent } from 'react';
import { Button } from '../../../components/ui/Button';
import { inputClassName, labelClassName, selectClassName } from '../../../components/ui/formStyles';
import { AuthApiError } from '../../auth/authApi';
import { createExperience, deleteExperience, updateExperience } from '../candidateApi';
import type { EmploymentType, WorkExperience } from '../types';
import { ProfileSectionCard } from './ProfileSectionCard';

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
    try {
      await deleteExperience(id);
      onChange(items.filter((item) => item.id !== id));
    } catch (err) {
      setError(err instanceof AuthApiError ? err.message : 'Failed to delete work experience.');
    }
  };

  return (
    <ProfileSectionCard
      title="Work Experience"
      subtitle="Employment history, internships, and contract roles."
      action={
        !showForm ? (
          <Button size="sm" onClick={() => setShowForm(true)}>
            Add experience
          </Button>
        ) : null
      }
    >
      {showForm && (
        <form
          onSubmit={handleSubmit}
          noValidate
          className="mb-6 space-y-4 rounded-xl border border-line-subtle bg-canvas/70 p-4"
        >
          {error && (
            <div
              role="alert"
              className="rounded-lg border border-status-danger/35 bg-status-danger/10 px-3 py-2 text-sm text-rose-200"
            >
              {error}
            </div>
          )}

          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <div>
              <label htmlFor="exp-company" className={labelClassName}>
                Company
              </label>
              <input
                id="exp-company"
                type="text"
                required
                value={company}
                onChange={(e) => setCompany(e.target.value)}
                className={`mt-1.5 ${inputClassName}`}
              />
            </div>
            <div>
              <label htmlFor="exp-position" className={labelClassName}>
                Position
              </label>
              <input
                id="exp-position"
                type="text"
                required
                value={position}
                onChange={(e) => setPosition(e.target.value)}
                className={`mt-1.5 ${inputClassName}`}
              />
            </div>
            <div>
              <label htmlFor="exp-type" className={labelClassName}>
                Employment type
              </label>
              <select
                id="exp-type"
                value={employmentType}
                onChange={(e) => setEmploymentType(e.target.value as EmploymentType)}
                className={`mt-1.5 ${selectClassName}`}
              >
                <option value="FULL_TIME">Full-time</option>
                <option value="PART_TIME">Part-time</option>
                <option value="CONTRACT">Contract</option>
                <option value="INTERNSHIP">Internship</option>
                <option value="FREELANCE">Freelance</option>
              </select>
            </div>
            <div className="flex items-end pb-2">
              <label className="inline-flex items-center gap-2 text-sm font-medium text-ink-secondary">
                <input
                  type="checkbox"
                  checked={isCurrent}
                  onChange={(e) => {
                    setIsCurrent(e.target.checked);
                    if (e.target.checked) {
                      setEndDate('');
                    }
                  }}
                  className="accent-cyan-400"
                />
                I currently work here
              </label>
            </div>
            <div>
              <label htmlFor="exp-start" className={labelClassName}>
                Start date
              </label>
              <input
                id="exp-start"
                type="date"
                required
                value={startDate}
                onChange={(e) => setStartDate(e.target.value)}
                className={`mt-1.5 ${inputClassName}`}
              />
            </div>
            {!isCurrent && (
              <div>
                <label htmlFor="exp-end" className={labelClassName}>
                  End date
                </label>
                <input
                  id="exp-end"
                  type="date"
                  required
                  value={endDate}
                  onChange={(e) => setEndDate(e.target.value)}
                  className={`mt-1.5 ${inputClassName}`}
                />
              </div>
            )}
          </div>

          <div>
            <label htmlFor="exp-desc" className={labelClassName}>
              Description
            </label>
            <textarea
              id="exp-desc"
              rows={2}
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              className={`mt-1.5 ${inputClassName}`}
            />
          </div>

          <div className="flex gap-3">
            <Button type="submit" disabled={isSubmitting}>
              {isSubmitting ? 'Saving...' : editingId ? 'Update experience' : 'Save experience'}
            </Button>
            <Button variant="secondary" onClick={resetForm}>
              Cancel
            </Button>
          </div>
        </form>
      )}

      {items.length === 0 ? (
        <div className="rounded-xl border border-dashed border-line-subtle bg-canvas/40 px-4 py-6 text-center">
          <p className="text-sm text-ink-muted">No work experience records added yet.</p>
        </div>
      ) : (
        <ul className="divide-y divide-line-subtle">
          {items.map((item) => (
            <li key={item.id} className="flex flex-wrap items-start justify-between gap-4 py-4">
              <div>
                <p className="text-sm font-semibold text-ink-primary">
                  {item.position} ·{' '}
                  <span className="font-normal text-ink-muted">
                    {item.employment_type.replace('_', ' ')}
                  </span>
                </p>
                <p className="text-sm text-ink-secondary">{item.company}</p>
                <p className="mt-1 font-mono text-xs text-ink-muted">
                  {item.start_date} – {item.is_current ? 'Present' : item.end_date}
                </p>
                {item.description && (
                  <p className="mt-1.5 text-sm text-ink-secondary">{item.description}</p>
                )}
              </div>
              <div className="flex gap-2">
                <Button variant="secondary" size="sm" onClick={() => openEdit(item)}>
                  Edit
                </Button>
                <Button variant="danger" size="sm" onClick={() => handleDelete(item.id)}>
                  Delete
                </Button>
              </div>
            </li>
          ))}
        </ul>
      )}
    </ProfileSectionCard>
  );
}

import { useState, type FormEvent } from 'react';
import { Badge } from '../../../components/ui/Badge';
import { Button } from '../../../components/ui/Button';
import { ErrorAlert } from '../../../components/ui/StateFeedback';
import { inputClassName, textareaClassName } from '../../../components/ui/formStyles';
import { AuthApiError } from '../../auth/authApi';
import { createEducation, deleteEducation, updateEducation } from '../candidateApi';
import type { Education } from '../types';
import { ProfileFormField, ProfileSectionCard } from './ProfileSectionCard';

interface EducationSectionProps {
  items: Education[];
  onChange: (items: Education[]) => void;
}

export function EducationSection({ items, onChange }: EducationSectionProps) {
  const [showForm, setShowForm] = useState(false);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [institution, setInstitution] = useState('');
  const [degree, setDegree] = useState('');
  const [fieldOfStudy, setFieldOfStudy] = useState('');
  const [startDate, setStartDate] = useState('');
  const [endDate, setEndDate] = useState('');
  const [isOngoing, setIsOngoing] = useState(false);
  const [description, setDescription] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [deletingId, setDeletingId] = useState<string | null>(null);

  const resetForm = () => {
    setEditingId(null);
    setInstitution('');
    setDegree('');
    setFieldOfStudy('');
    setStartDate('');
    setEndDate('');
    setIsOngoing(false);
    setDescription('');
    setError(null);
    setShowForm(false);
  };

  const openEdit = (item: Education) => {
    setEditingId(item.id);
    setInstitution(item.institution);
    setDegree(item.degree);
    setFieldOfStudy(item.field_of_study);
    setStartDate(item.start_date);
    setEndDate(item.end_date ?? '');
    setIsOngoing(item.is_ongoing);
    setDescription(item.description);
    setError(null);
    setShowForm(true);
  };

  const handleSubmit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    setError(null);

    if (!institution.trim() || !degree.trim() || !startDate) {
      setError('Institution, degree, and start date are required.');
      return;
    }
    if (!isOngoing && !endDate) {
      setError('End date is required unless education is ongoing.');
      return;
    }
    if (!isOngoing && endDate < startDate) {
      setError('End date cannot be earlier than start date.');
      return;
    }

    setIsSubmitting(true);
    const payload = {
      institution: institution.trim(),
      degree: degree.trim(),
      field_of_study: fieldOfStudy.trim(),
      start_date: startDate,
      end_date: isOngoing ? null : endDate,
      is_ongoing: isOngoing,
      description: description.trim(),
    };

    try {
      if (editingId) {
        const updated = await updateEducation(editingId, payload);
        onChange(items.map((item) => (item.id === editingId ? updated : item)));
      } else {
        const created = await createEducation(payload);
        onChange([created, ...items]);
      }
      resetForm();
    } catch (err) {
      setError(err instanceof AuthApiError ? err.message : 'Failed to save education record.');
    } finally {
      setIsSubmitting(false);
    }
  };

  const handleDelete = async (id: string) => {
    setError(null);
    setDeletingId(id);
    try {
      await deleteEducation(id);
      onChange(items.filter((item) => item.id !== id));
    } catch (err) {
      setError(err instanceof AuthApiError ? err.message : 'Failed to delete education record.');
    } finally {
      setDeletingId(null);
    }
  };

  return (
    <ProfileSectionCard
      id="education"
      title="Education"
      subtitle="Academic degrees, bootcamps, and ongoing studies."
      badge={<Badge variant="neutral">{items.length}</Badge>}
      action={
        !showForm ? (
          <Button size="sm" onClick={() => setShowForm(true)}>
            Add education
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
              {editingId ? 'Edit education record' : 'New education record'}
            </h3>
            <span className="text-xs text-ink-muted">Required &amp; optional fields marked</span>
          </div>

          {error && <ErrorAlert message={error} />}

          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <ProfileFormField id="edu-institution" label="Institution" requirement="required">
              <input
                id="edu-institution"
                type="text"
                required
                value={institution}
                onChange={(e) => setInstitution(e.target.value)}
                className={inputClassName}
              />
            </ProfileFormField>

            <ProfileFormField id="edu-degree" label="Degree" requirement="required">
              <input
                id="edu-degree"
                type="text"
                required
                value={degree}
                onChange={(e) => setDegree(e.target.value)}
                className={inputClassName}
              />
            </ProfileFormField>

            <ProfileFormField id="edu-field" label="Field of study" requirement="optional">
              <input
                id="edu-field"
                type="text"
                value={fieldOfStudy}
                onChange={(e) => setFieldOfStudy(e.target.value)}
                className={inputClassName}
              />
            </ProfileFormField>

            <div className="flex items-end pb-2">
              <label className="inline-flex items-center gap-2.5 text-sm font-medium text-ink-secondary">
                <input
                  type="checkbox"
                  checked={isOngoing}
                  onChange={(e) => {
                    setIsOngoing(e.target.checked);
                    if (e.target.checked) {
                      setEndDate('');
                    }
                  }}
                  className="h-4 w-4 rounded border-line-strong accent-accent-primary"
                />
                Ongoing education
              </label>
            </div>

            <ProfileFormField id="edu-start" label="Start date" requirement="required">
              <input
                id="edu-start"
                type="date"
                required
                value={startDate}
                onChange={(e) => setStartDate(e.target.value)}
                className={inputClassName}
              />
            </ProfileFormField>

            {!isOngoing && (
              <ProfileFormField id="edu-end" label="End date" requirement="required">
                <input
                  id="edu-end"
                  type="date"
                  required
                  value={endDate}
                  onChange={(e) => setEndDate(e.target.value)}
                  className={inputClassName}
                />
              </ProfileFormField>
            )}
          </div>

          <ProfileFormField id="edu-desc" label="Description" requirement="optional">
            <textarea
              id="edu-desc"
              rows={2}
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              className={textareaClassName}
            />
          </ProfileFormField>

          <div className="flex flex-wrap gap-3">
            <Button type="submit" disabled={isSubmitting}>
              {isSubmitting ? 'Saving...' : editingId ? 'Update education' : 'Save education'}
            </Button>
            <Button variant="secondary" onClick={resetForm} disabled={isSubmitting}>
              Cancel
            </Button>
          </div>
        </form>
      )}

      {items.length === 0 ? (
        <div className="rounded-[var(--radius-panel)] border border-dashed border-line-subtle bg-subtle/40 px-5 py-7 text-center">
          <p className="text-sm font-medium text-ink-secondary">No education records added yet.</p>
          <p className="mt-1 text-xs text-ink-muted">
            Add university degrees, diplomas, or technical training programs.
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
                  {item.degree}
                  {item.field_of_study ? ` — ${item.field_of_study}` : ''}
                </p>
                <p className="text-sm text-ink-secondary">{item.institution}</p>
                <p className="font-mono text-xs text-ink-muted tabular-nums">
                  {item.start_date} – {item.is_ongoing ? 'Present' : item.end_date}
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

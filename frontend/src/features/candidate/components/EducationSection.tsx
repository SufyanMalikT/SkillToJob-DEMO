import { useState, type FormEvent } from 'react';
import { Button } from '../../../components/ui/Button';
import { inputClassName, labelClassName } from '../../../components/ui/formStyles';
import { AuthApiError } from '../../auth/authApi';
import { createEducation, deleteEducation, updateEducation } from '../candidateApi';
import type { Education } from '../types';
import { ProfileSectionCard } from './ProfileSectionCard';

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
    try {
      await deleteEducation(id);
      onChange(items.filter((item) => item.id !== id));
    } catch (err) {
      setError(err instanceof AuthApiError ? err.message : 'Failed to delete education record.');
    }
  };

  return (
    <ProfileSectionCard
      title="Education"
      subtitle="Academic degrees, bootcamps, and ongoing studies."
      action={
        !showForm ? (
          <Button size="sm" onClick={() => setShowForm(true)}>
            Add education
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
              <label htmlFor="edu-institution" className={labelClassName}>
                Institution
              </label>
              <input
                id="edu-institution"
                type="text"
                required
                value={institution}
                onChange={(e) => setInstitution(e.target.value)}
                className={`mt-1.5 ${inputClassName}`}
              />
            </div>
            <div>
              <label htmlFor="edu-degree" className={labelClassName}>
                Degree
              </label>
              <input
                id="edu-degree"
                type="text"
                required
                value={degree}
                onChange={(e) => setDegree(e.target.value)}
                className={`mt-1.5 ${inputClassName}`}
              />
            </div>
            <div>
              <label htmlFor="edu-field" className={labelClassName}>
                Field of study
              </label>
              <input
                id="edu-field"
                type="text"
                value={fieldOfStudy}
                onChange={(e) => setFieldOfStudy(e.target.value)}
                className={`mt-1.5 ${inputClassName}`}
              />
            </div>
            <div className="flex items-end pb-2">
              <label className="inline-flex items-center gap-2 text-sm font-medium text-ink-secondary">
                <input
                  type="checkbox"
                  checked={isOngoing}
                  onChange={(e) => {
                    setIsOngoing(e.target.checked);
                    if (e.target.checked) {
                      setEndDate('');
                    }
                  }}
                  className="accent-cyan-400"
                />
                Ongoing education
              </label>
            </div>
            <div>
              <label htmlFor="edu-start" className={labelClassName}>
                Start date
              </label>
              <input
                id="edu-start"
                type="date"
                required
                value={startDate}
                onChange={(e) => setStartDate(e.target.value)}
                className={`mt-1.5 ${inputClassName}`}
              />
            </div>
            {!isOngoing && (
              <div>
                <label htmlFor="edu-end" className={labelClassName}>
                  End date
                </label>
                <input
                  id="edu-end"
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
            <label htmlFor="edu-desc" className={labelClassName}>
              Description
            </label>
            <textarea
              id="edu-desc"
              rows={2}
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              className={`mt-1.5 ${inputClassName}`}
            />
          </div>

          <div className="flex gap-3">
            <Button type="submit" disabled={isSubmitting}>
              {isSubmitting ? 'Saving...' : editingId ? 'Update education' : 'Save education'}
            </Button>
            <Button variant="secondary" onClick={resetForm}>
              Cancel
            </Button>
          </div>
        </form>
      )}

      {items.length === 0 ? (
        <div className="rounded-xl border border-dashed border-line-subtle bg-canvas/40 px-4 py-6 text-center">
          <p className="text-sm text-ink-muted">No education records added yet.</p>
        </div>
      ) : (
        <ul className="divide-y divide-line-subtle">
          {items.map((item) => (
            <li key={item.id} className="flex flex-wrap items-start justify-between gap-4 py-4">
              <div>
                <p className="text-sm font-semibold text-ink-primary">
                  {item.degree}
                  {item.field_of_study ? ` — ${item.field_of_study}` : ''}
                </p>
                <p className="text-sm text-ink-secondary">{item.institution}</p>
                <p className="mt-1 font-mono text-xs text-ink-muted">
                  {item.start_date} – {item.is_ongoing ? 'Present' : item.end_date}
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

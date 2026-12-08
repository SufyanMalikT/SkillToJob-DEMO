import { useState, type FormEvent } from 'react';
import { Button } from '../../../components/ui/Button';
import { inputClassName, labelClassName } from '../../../components/ui/formStyles';
import { AuthApiError } from '../../auth/authApi';
import {
  createCertification,
  deleteCertification,
  updateCertification,
} from '../candidateApi';
import type { Certification } from '../types';
import { ProfileSectionCard } from './ProfileSectionCard';

interface CertificationsSectionProps {
  items: Certification[];
  onChange: (items: Certification[]) => void;
}

export function CertificationsSection({ items, onChange }: CertificationsSectionProps) {
  const [showForm, setShowForm] = useState(false);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [name, setName] = useState('');
  const [issuingOrg, setIssuingOrg] = useState('');
  const [issueDate, setIssueDate] = useState('');
  const [expirationDate, setExpirationDate] = useState('');
  const [credentialUrl, setCredentialUrl] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [isSubmitting, setIsSubmitting] = useState(false);

  const resetForm = () => {
    setEditingId(null);
    setName('');
    setIssuingOrg('');
    setIssueDate('');
    setExpirationDate('');
    setCredentialUrl('');
    setError(null);
    setShowForm(false);
  };

  const openEdit = (item: Certification) => {
    setEditingId(item.id);
    setName(item.name);
    setIssuingOrg(item.issuing_organization);
    setIssueDate(item.issue_date);
    setExpirationDate(item.expiration_date ?? '');
    setCredentialUrl(item.credential_url);
    setError(null);
    setShowForm(true);
  };

  const handleSubmit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    setError(null);

    if (!name.trim() || !issuingOrg.trim() || !issueDate) {
      setError('Certification name, issuing organization, and issue date are required.');
      return;
    }
    if (expirationDate && expirationDate < issueDate) {
      setError('Expiration date cannot be earlier than issue date.');
      return;
    }

    setIsSubmitting(true);
    const payload = {
      name: name.trim(),
      issuing_organization: issuingOrg.trim(),
      issue_date: issueDate,
      expiration_date: expirationDate || null,
      credential_url: credentialUrl.trim(),
    };

    try {
      if (editingId) {
        const updated = await updateCertification(editingId, payload);
        onChange(items.map((item) => (item.id === editingId ? updated : item)));
      } else {
        const created = await createCertification(payload);
        onChange([created, ...items]);
      }
      resetForm();
    } catch (err) {
      setError(err instanceof AuthApiError ? err.message : 'Failed to save certification.');
    } finally {
      setIsSubmitting(false);
    }
  };

  const handleDelete = async (id: string) => {
    try {
      await deleteCertification(id);
      onChange(items.filter((item) => item.id !== id));
    } catch (err) {
      setError(err instanceof AuthApiError ? err.message : 'Failed to delete certification.');
    }
  };

  return (
    <ProfileSectionCard
      title="Certifications"
      subtitle="External certifications and credentials (unverified in M3)."
      action={
        !showForm ? (
          <Button size="sm" onClick={() => setShowForm(true)}>
            Add certification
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
              <label htmlFor="cert-name" className={labelClassName}>
                Certification name
              </label>
              <input
                id="cert-name"
                type="text"
                required
                value={name}
                onChange={(e) => setName(e.target.value)}
                className={`mt-1.5 ${inputClassName}`}
              />
            </div>
            <div>
              <label htmlFor="cert-org" className={labelClassName}>
                Issuing organization
              </label>
              <input
                id="cert-org"
                type="text"
                required
                value={issuingOrg}
                onChange={(e) => setIssuingOrg(e.target.value)}
                className={`mt-1.5 ${inputClassName}`}
              />
            </div>
            <div>
              <label htmlFor="cert-issue" className={labelClassName}>
                Issue date
              </label>
              <input
                id="cert-issue"
                type="date"
                required
                value={issueDate}
                onChange={(e) => setIssueDate(e.target.value)}
                className={`mt-1.5 ${inputClassName}`}
              />
            </div>
            <div>
              <label htmlFor="cert-exp" className={labelClassName}>
                Expiration date (optional)
              </label>
              <input
                id="cert-exp"
                type="date"
                value={expirationDate}
                onChange={(e) => setExpirationDate(e.target.value)}
                className={`mt-1.5 ${inputClassName}`}
              />
            </div>
            <div className="sm:col-span-2">
              <label htmlFor="cert-url" className={labelClassName}>
                Credential URL (optional)
              </label>
              <input
                id="cert-url"
                type="url"
                value={credentialUrl}
                onChange={(e) => setCredentialUrl(e.target.value)}
                placeholder="https://..."
                className={`mt-1.5 ${inputClassName}`}
              />
            </div>
          </div>

          <div className="flex gap-3">
            <Button type="submit" disabled={isSubmitting}>
              {isSubmitting ? 'Saving...' : editingId ? 'Update certification' : 'Save certification'}
            </Button>
            <Button variant="secondary" onClick={resetForm}>
              Cancel
            </Button>
          </div>
        </form>
      )}

      {items.length === 0 ? (
        <div className="rounded-xl border border-dashed border-line-subtle bg-canvas/40 px-4 py-6 text-center">
          <p className="text-sm text-ink-muted">No certifications added yet.</p>
        </div>
      ) : (
        <ul className="divide-y divide-line-subtle">
          {items.map((item) => (
            <li key={item.id} className="flex flex-wrap items-start justify-between gap-4 py-4">
              <div>
                <p className="text-sm font-semibold text-ink-primary">{item.name}</p>
                <p className="text-sm text-ink-secondary">{item.issuing_organization}</p>
                <p className="mt-1 font-mono text-xs text-ink-muted">
                  Issued {item.issue_date}
                  {item.expiration_date ? ` · Expires ${item.expiration_date}` : ''}
                </p>
                {item.credential_url && (
                  <p className="mt-1 truncate text-xs text-accent-bright">{item.credential_url}</p>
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

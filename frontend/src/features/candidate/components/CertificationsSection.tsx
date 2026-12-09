import { useState, type FormEvent } from 'react';
import { Badge } from '../../../components/ui/Badge';
import { Button } from '../../../components/ui/Button';
import { ErrorAlert } from '../../../components/ui/StateFeedback';
import { inputClassName } from '../../../components/ui/formStyles';
import { AuthApiError } from '../../auth/authApi';
import { safeExternalHref } from '../../passport/formatters';
import {
  createCertification,
  deleteCertification,
  updateCertification,
} from '../candidateApi';
import type { Certification } from '../types';
import { ProfileFormField, ProfileSectionCard } from './ProfileSectionCard';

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
  const [deletingId, setDeletingId] = useState<string | null>(null);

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
    setError(null);
    setDeletingId(id);
    try {
      await deleteCertification(id);
      onChange(items.filter((item) => item.id !== id));
    } catch (err) {
      setError(err instanceof AuthApiError ? err.message : 'Failed to delete certification.');
    } finally {
      setDeletingId(null);
    }
  };

  return (
    <ProfileSectionCard
      id="certifications"
      title="Certifications"
      subtitle="External credentials and licenses declared on your profile (displayed separately from SkillToJob verified skills)."
      badge={<Badge variant="neutral">{items.length}</Badge>}
      action={
        !showForm ? (
          <Button size="sm" onClick={() => setShowForm(true)}>
            Add certification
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
              {editingId ? 'Edit certification' : 'New certification'}
            </h3>
            <span className="text-xs text-ink-muted">Required &amp; optional fields marked</span>
          </div>

          {error && <ErrorAlert message={error} />}

          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <ProfileFormField id="cert-name" label="Certification name" requirement="required">
              <input
                id="cert-name"
                type="text"
                required
                value={name}
                onChange={(e) => setName(e.target.value)}
                className={inputClassName}
              />
            </ProfileFormField>

            <ProfileFormField id="cert-org" label="Issuing organization" requirement="required">
              <input
                id="cert-org"
                type="text"
                required
                value={issuingOrg}
                onChange={(e) => setIssuingOrg(e.target.value)}
                className={inputClassName}
              />
            </ProfileFormField>

            <ProfileFormField id="cert-issue" label="Issue date" requirement="required">
              <input
                id="cert-issue"
                type="date"
                required
                value={issueDate}
                onChange={(e) => setIssueDate(e.target.value)}
                className={inputClassName}
              />
            </ProfileFormField>

            <ProfileFormField id="cert-exp" label="Expiration date (optional)">
              <input
                id="cert-exp"
                type="date"
                value={expirationDate}
                onChange={(e) => setExpirationDate(e.target.value)}
                className={inputClassName}
              />
            </ProfileFormField>

            <ProfileFormField
              id="cert-url"
              label="Credential URL (optional)"
              className="sm:col-span-2"
            >
              <input
                id="cert-url"
                type="url"
                value={credentialUrl}
                onChange={(e) => setCredentialUrl(e.target.value)}
                placeholder="https://..."
                className={inputClassName}
              />
            </ProfileFormField>
          </div>

          <div className="flex flex-wrap gap-3">
            <Button type="submit" disabled={isSubmitting}>
              {isSubmitting
                ? 'Saving...'
                : editingId
                  ? 'Update certification'
                  : 'Save certification'}
            </Button>
            <Button variant="secondary" onClick={resetForm} disabled={isSubmitting}>
              Cancel
            </Button>
          </div>
        </form>
      )}

      {items.length === 0 ? (
        <div className="rounded-[var(--radius-panel)] border border-dashed border-line-subtle bg-subtle/40 px-5 py-7 text-center">
          <p className="text-sm font-medium text-ink-secondary">No certifications added yet.</p>
          <p className="mt-1 text-xs text-ink-muted">
            Record industry certifications or licenses with issue dates and verification links.
          </p>
        </div>
      ) : (
        <ul className="divide-y divide-line-subtle">
          {items.map((item) => {
            const safeUrl = safeExternalHref(item.credential_url);
            return (
              <li
                key={item.id}
                className="flex flex-wrap items-start justify-between gap-4 py-4 first:pt-1 last:pb-1"
              >
                <div className="min-w-0 space-y-1">
                  <div className="flex flex-wrap items-center gap-2">
                    <p className="text-sm font-semibold text-ink-primary">{item.name}</p>
                    <Badge variant="self-reported">External declaration</Badge>
                  </div>
                  <p className="text-sm text-ink-secondary">{item.issuing_organization}</p>
                  <p className="font-mono text-xs text-ink-muted tabular-nums">
                    Issued {item.issue_date}
                    {item.expiration_date ? ` · Expires ${item.expiration_date}` : ''}
                  </p>
                  {safeUrl ? (
                    <a
                      href={safeUrl}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="inline-block truncate text-xs font-medium text-accent-primary hover:underline"
                    >
                      {item.credential_url}
                    </a>
                  ) : item.credential_url ? (
                    <p className="truncate text-xs text-ink-muted">{item.credential_url}</p>
                  ) : null}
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
            );
          })}
        </ul>
      )}
    </ProfileSectionCard>
  );
}

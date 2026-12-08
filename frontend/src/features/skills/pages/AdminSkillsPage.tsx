import { useCallback, useEffect, useState, type FormEvent } from 'react';
import { Badge } from '../../../components/ui/Badge';
import { Button } from '../../../components/ui/Button';
import { Card } from '../../../components/ui/Card';
import { Skeleton } from '../../../components/ui/Skeleton';
import { inputClassName, labelClassName } from '../../../components/ui/formStyles';
import { ConfirmDialog } from '../../assessments/components/ConfirmDialog';
import { AuthApiError } from '../../auth/authApi';
import {
  createAdminSkill,
  deleteAdminSkill,
  listAdminSkills,
  updateAdminSkill,
} from '../adminSkillsApi';
import type { AdminSkillRecord } from '../types';

export function AdminSkillsPage() {
  const [skills, setSkills] = useState<AdminSkillRecord[]>([]);
  const [totalCount, setTotalCount] = useState(0);
  const [page, setPage] = useState(1);
  const [totalPages, setTotalPages] = useState(1);
  const [hasNext, setHasNext] = useState(false);
  const [hasPrev, setHasPrev] = useState(false);

  const [searchInput, setSearchInput] = useState('');
  const [appliedSearch, setAppliedSearch] = useState('');
  const [categoryInput, setCategoryInput] = useState('');
  const [appliedCategory, setAppliedCategory] = useState('');

  const [loading, setLoading] = useState(true);
  const [pageError, setPageError] = useState<string | null>(null);
  const [feedbackMessage, setFeedbackMessage] = useState<string | null>(null);

  // Create form
  const [newName, setNewName] = useState('');
  const [newCategory, setNewCategory] = useState('');
  const [newDescription, setNewDescription] = useState('');
  const [creating, setCreating] = useState(false);

  // Edit state
  const [editingId, setEditingId] = useState<string | null>(null);
  const [editName, setEditName] = useState('');
  const [editCategory, setEditCategory] = useState('');
  const [editDescription, setEditDescription] = useState('');
  const [savingEdit, setSavingEdit] = useState(false);

  // Delete confirmation
  const [deleteTarget, setDeleteTarget] = useState<AdminSkillRecord | null>(null);
  const [deleting, setDeleting] = useState(false);

  const loadSkills = useCallback(async () => {
    setLoading(true);
    try {
      const response = await listAdminSkills({
        search: appliedSearch,
        category: appliedCategory,
        page,
      });
      setSkills(response.results);
      setTotalCount(response.count);
      setTotalPages(response.total_pages);
      setHasNext(Boolean(response.next));
      setHasPrev(Boolean(response.previous));
      setPageError(null);
    } catch (err) {
      setPageError(err instanceof AuthApiError ? err.message : 'Unable to load skill catalog.');
    } finally {
      setLoading(false);
    }
  }, [appliedSearch, appliedCategory, page]);

  useEffect(() => {
    let active = true;

    const fetchSkills = async () => {
      try {
        const response = await listAdminSkills({
          search: appliedSearch,
          category: appliedCategory,
          page,
        });
        if (!active) return;
        setSkills(response.results);
        setTotalCount(response.count);
        setTotalPages(response.total_pages);
        setHasNext(Boolean(response.next));
        setHasPrev(Boolean(response.previous));
        setPageError(null);
      } catch (err) {
        if (!active) return;
        setPageError(err instanceof AuthApiError ? err.message : 'Unable to load skill catalog.');
      } finally {
        if (active) {
          setLoading(false);
        }
      }
    };

    void fetchSkills();
    return () => {
      active = false;
    };
  }, [appliedSearch, appliedCategory, page]);

  const handleFilterSubmit = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    setLoading(true);
    setPage(1);
    setAppliedSearch(searchInput.trim());
    setAppliedCategory(categoryInput.trim());
  };

  const handleCreateSkill = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    setPageError(null);
    setFeedbackMessage(null);

    if (!newName.trim() || !newCategory.trim()) {
      setPageError('Skill name and category are required.');
      return;
    }

    setCreating(true);
    try {
      const created = await createAdminSkill({
        name: newName.trim(),
        category: newCategory.trim(),
        description: newDescription.trim(),
      });
      setNewName('');
      setNewCategory('');
      setNewDescription('');
      setFeedbackMessage(`Added canonical skill "${created.name}".`);
      await loadSkills();
    } catch (err) {
      setPageError(err instanceof AuthApiError ? err.message : 'Unable to create skill.');
    } finally {
      setCreating(false);
    }
  };

  const handleStartEdit = (skill: AdminSkillRecord) => {
    setEditingId(skill.id);
    setEditName(skill.name);
    setEditCategory(skill.category);
    setEditDescription(skill.description);
    setPageError(null);
    setFeedbackMessage(null);
  };

  const handleSaveEdit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (!editingId) return;

    setPageError(null);
    setFeedbackMessage(null);

    if (!editName.trim() || !editCategory.trim()) {
      setPageError('Skill name and category cannot be blank.');
      return;
    }

    setSavingEdit(true);
    try {
      const updated = await updateAdminSkill(editingId, {
        name: editName.trim(),
        category: editCategory.trim(),
        description: editDescription.trim(),
      });
      setEditingId(null);
      setFeedbackMessage(`Updated canonical skill "${updated.name}".`);
      await loadSkills();
    } catch (err) {
      setPageError(err instanceof AuthApiError ? err.message : 'Unable to update skill.');
    } finally {
      setSavingEdit(false);
    }
  };

  const handleConfirmDelete = async () => {
    if (!deleteTarget) return;
    setDeleting(true);
    setPageError(null);
    setFeedbackMessage(null);
    try {
      await deleteAdminSkill(deleteTarget.id);
      const removedName = deleteTarget.name;
      setDeleteTarget(null);
      setFeedbackMessage(`Deleted canonical skill "${removedName}".`);
      await loadSkills();
    } catch (err) {
      setDeleteTarget(null);
      setPageError(err instanceof AuthApiError ? err.message : 'Unable to delete skill.');
    } finally {
      setDeleting(false);
    }
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <p className="font-mono text-xs tracking-widest text-amber-300 uppercase">
            Admin Skill Governance
          </p>
          <h1 className="mt-1 text-2xl font-bold tracking-tight text-ink-primary sm:text-3xl">
            Canonical Skill Catalog
          </h1>
          <p className="mt-1.5 text-sm text-ink-secondary">
            Manage canonical platform skills referenced by assessments, candidate profiles, and
            verified Skill Passports.
          </p>
        </div>

        <Badge variant="neutral">
          {totalCount} skill{totalCount === 1 ? '' : 's'}
        </Badge>
      </div>

      {pageError && (
        <Card className="border-status-danger/40 bg-status-danger/10 p-4" role="alert">
          <p className="text-sm font-medium text-rose-200">{pageError}</p>
        </Card>
      )}

      {feedbackMessage && (
        <Card className="border-status-verified/40 bg-status-verified/10 p-4" role="status">
          <p className="text-sm font-medium text-emerald-200">{feedbackMessage}</p>
        </Card>
      )}

      <Card className="p-6">
        <h2 className="text-base font-semibold text-ink-primary">Add Canonical Skill</h2>
        <form onSubmit={handleCreateSkill} className="mt-4 space-y-4">
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <div>
              <label htmlFor="admin-skill-name" className={labelClassName}>
                Skill Name
              </label>
              <input
                id="admin-skill-name"
                type="text"
                required
                value={newName}
                onChange={(e) => setNewName(e.target.value)}
                placeholder="e.g., GraphQL"
                className={`mt-1.5 ${inputClassName}`}
              />
            </div>

            <div>
              <label htmlFor="admin-skill-category" className={labelClassName}>
                Category
              </label>
              <input
                id="admin-skill-category"
                type="text"
                required
                value={newCategory}
                onChange={(e) => setNewCategory(e.target.value)}
                placeholder="e.g., Backend Architecture"
                className={`mt-1.5 ${inputClassName}`}
              />
            </div>
          </div>

          <div>
            <label htmlFor="admin-skill-description" className={labelClassName}>
              Description (optional)
            </label>
            <input
              id="admin-skill-description"
              type="text"
              value={newDescription}
              onChange={(e) => setNewDescription(e.target.value)}
              placeholder="Concise definition of competency scope..."
              className={`mt-1.5 ${inputClassName}`}
            />
          </div>

          <div className="flex justify-end">
            <Button type="submit" variant="primary" disabled={creating}>
              {creating ? 'Creating...' : 'Create Skill'}
            </Button>
          </div>
        </form>
      </Card>

      <Card className="p-4 sm:p-5">
        <form
          onSubmit={handleFilterSubmit}
          className="grid grid-cols-1 gap-3 sm:grid-cols-12 sm:items-end"
        >
          <div className="sm:col-span-5">
            <label htmlFor="skill-search" className={labelClassName}>
              Search Catalog
            </label>
            <input
              id="skill-search"
              type="search"
              value={searchInput}
              onChange={(e) => setSearchInput(e.target.value)}
              placeholder="Search name, category, or description..."
              className={`mt-1.5 ${inputClassName}`}
            />
          </div>

          <div className="sm:col-span-4">
            <label htmlFor="skill-category-filter" className={labelClassName}>
              Category Filter
            </label>
            <input
              id="skill-category-filter"
              type="text"
              value={categoryInput}
              onChange={(e) => setCategoryInput(e.target.value)}
              placeholder="Exact category (optional)"
              className={`mt-1.5 ${inputClassName}`}
            />
          </div>

          <div className="flex gap-2 sm:col-span-3">
            <Button type="submit" variant="secondary" className="flex-1">
              Apply
            </Button>
            {(appliedSearch || appliedCategory) && (
              <Button
                type="button"
                variant="ghost"
                onClick={() => {
                  setSearchInput('');
                  setCategoryInput('');
                  setAppliedSearch('');
                  setAppliedCategory('');
                  setPage(1);
                  setLoading(true);
                }}
              >
                Clear
              </Button>
            )}
          </div>
        </form>
      </Card>

      {loading ? (
        <div className="space-y-3">
          <Skeleton className="h-24 w-full" />
          <Skeleton className="h-24 w-full" />
        </div>
      ) : skills.length === 0 ? (
        <Card className="p-8 text-center">
          <p className="text-base font-semibold text-ink-primary">No canonical skills found</p>
          <p className="mt-1.5 text-sm text-ink-secondary">
            Adjust search filters or add a canonical skill above.
          </p>
        </Card>
      ) : (
        <div className="space-y-3">
          {skills.map((skill) => {
            const isEditing = editingId === skill.id;
            return (
              <Card key={skill.id} className="p-5">
                {isEditing ? (
                  <form onSubmit={handleSaveEdit} className="space-y-3">
                    <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                      <div>
                        <label
                          htmlFor={`edit-skill-name-${skill.id}`}
                          className={labelClassName}
                        >
                          Skill Name
                        </label>
                        <input
                          id={`edit-skill-name-${skill.id}`}
                          type="text"
                          required
                          value={editName}
                          onChange={(e) => setEditName(e.target.value)}
                          className={`mt-1 ${inputClassName}`}
                        />
                      </div>
                      <div>
                        <label
                          htmlFor={`edit-skill-category-${skill.id}`}
                          className={labelClassName}
                        >
                          Category
                        </label>
                        <input
                          id={`edit-skill-category-${skill.id}`}
                          type="text"
                          required
                          value={editCategory}
                          onChange={(e) => setEditCategory(e.target.value)}
                          className={`mt-1 ${inputClassName}`}
                        />
                      </div>
                    </div>
                    <div>
                      <label
                        htmlFor={`edit-skill-description-${skill.id}`}
                        className={labelClassName}
                      >
                        Description
                      </label>
                      <input
                        id={`edit-skill-description-${skill.id}`}
                        type="text"
                        value={editDescription}
                        onChange={(e) => setEditDescription(e.target.value)}
                        className={`mt-1 ${inputClassName}`}
                      />
                    </div>
                    <div className="flex flex-wrap justify-end gap-2">
                      <Button
                        type="button"
                        variant="secondary"
                        size="sm"
                        onClick={() => setEditingId(null)}
                      >
                        Cancel
                      </Button>
                      <Button type="submit" variant="primary" size="sm" disabled={savingEdit}>
                        {savingEdit ? 'Saving...' : 'Save Changes'}
                      </Button>
                    </div>
                  </form>
                ) : (
                  <div className="flex flex-wrap items-start justify-between gap-4">
                    <div className="min-w-0 space-y-1.5">
                      <div className="flex flex-wrap items-center gap-2">
                        <h3 className="text-base font-semibold text-ink-primary">{skill.name}</h3>
                        <Badge variant="accent">{skill.category}</Badge>
                      </div>
                      {skill.description && (
                        <p className="text-sm text-ink-secondary">{skill.description}</p>
                      )}
                      <div className="flex flex-wrap gap-2 pt-1 font-mono text-[11px] text-ink-muted">
                        <span>{skill.usage.assessment_count} assessments</span>
                        <span>&bull;</span>
                        <span>{skill.usage.candidate_skill_count} candidate profiles</span>
                        <span>&bull;</span>
                        <span>{skill.usage.evidence_count} evidence records</span>
                        <span>&bull;</span>
                        <span>{skill.usage.submission_count} submissions</span>
                      </div>
                    </div>

                    <div className="flex flex-col items-end gap-2">
                      <div className="flex items-center gap-2">
                        <Button
                          variant="secondary"
                          size="sm"
                          onClick={() => handleStartEdit(skill)}
                        >
                          Edit
                        </Button>
                        <Button
                          variant="danger"
                          size="sm"
                          disabled={!skill.usage.can_delete}
                          onClick={() => setDeleteTarget(skill)}
                        >
                          Delete
                        </Button>
                      </div>
                      {!skill.usage.can_delete && (
                        <span className="text-[11px] text-ink-muted">
                          In use ({skill.usage.total_references} reference
                          {skill.usage.total_references === 1 ? '' : 's'})
                        </span>
                      )}
                    </div>
                  </div>
                )}
              </Card>
            );
          })}

          {(hasPrev || hasNext) && (
            <div className="flex items-center justify-end gap-3 pt-2">
              <Button
                variant="secondary"
                size="sm"
                disabled={!hasPrev}
                onClick={() => {
                  setLoading(true);
                  setPage((p) => Math.max(1, p - 1));
                }}
              >
                Previous
              </Button>
              <span className="font-mono text-xs text-ink-muted">
                Page {page} of {totalPages}
              </span>
              <Button
                variant="secondary"
                size="sm"
                disabled={!hasNext}
                onClick={() => {
                  setLoading(true);
                  setPage((p) => p + 1);
                }}
              >
                Next
              </Button>
            </div>
          )}
        </div>
      )}

      <ConfirmDialog
        open={Boolean(deleteTarget)}
        title="Delete canonical skill?"
        description={
          deleteTarget
            ? `Permanently remove "${deleteTarget.name}" (${deleteTarget.category}) from the canonical catalog?`
            : ''
        }
        confirmLabel={deleting ? 'Deleting...' : 'Delete Skill'}
        cancelLabel="Cancel"
        confirmVariant="danger"
        confirmDisabled={deleting}
        onCancel={() => {
          if (!deleting) setDeleteTarget(null);
        }}
        onConfirm={() => void handleConfirmDelete()}
      />
    </div>
  );
}

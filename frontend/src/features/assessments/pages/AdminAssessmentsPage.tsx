import { useCallback, useEffect, useState, type FormEvent } from 'react';
import { Badge } from '../../../components/ui/Badge';
import { Button } from '../../../components/ui/Button';
import { Card } from '../../../components/ui/Card';
import { Skeleton } from '../../../components/ui/Skeleton';
import { inputClassName, labelClassName, selectClassName } from '../../../components/ui/formStyles';
import { AuthApiError } from '../../auth/authApi';
import { listSkillCatalog } from '../../candidate/candidateApi';
import type { SkillCatalogItem } from '../../candidate/types';
import {
  archiveAdminAssessment,
  createAdminAssessment,
  createAdminCriterion,
  createAdminTask,
  deleteAdminAssessment,
  deleteAdminCriterion,
  deleteAdminTask,
  getAdminAssessment,
  listAdminAssessments,
  publishAdminAssessment,
  updateAdminAssessment,
  updateAdminTask,
} from '../assessmentsApi';
import {
  AssessmentStatusBadge,
  DifficultyBadge,
  TaskTypeBadge,
} from '../components/AssessmentBadges';
import { ConfirmDialog } from '../components/ConfirmDialog';
import type {
  AdminAssessmentDetail,
  AdminAssessmentPayload,
  AdminAssessmentSummary,
  AdminTask,
  AssessmentDifficulty,
  AssessmentStatus,
  CameraPolicy,
  TaskOption,
  TaskType,
} from '../types';

const emptyAssessmentForm: AdminAssessmentPayload = {
  title: '',
  description: '',
  instructions: '',
  skill_ids: [],
  difficulty: 'INTERMEDIATE',
  duration_minutes: 30,
  max_attempts: 3,
  passing_score: 70,
  camera_policy: 'OPTIONAL',
};

export function AdminAssessmentsPage() {
  const [assessments, setAssessments] = useState<AdminAssessmentSummary[]>([]);
  const [skills, setSkills] = useState<SkillCatalogItem[]>([]);
  const [statusFilter, setStatusFilter] = useState<AssessmentStatus | ''>('');
  const [difficultyFilter, setDifficultyFilter] = useState<AssessmentDifficulty | ''>('');
  const [searchInput, setSearchInput] = useState('');
  const [appliedSearch, setAppliedSearch] = useState('');
  const [page, setPage] = useState(1);
  const [totalCount, setTotalCount] = useState(0);
  const [totalPages, setTotalPages] = useState<number | null>(null);
  const [hasNext, setHasNext] = useState(false);
  const [hasPrev, setHasPrev] = useState(false);
  const [loadingList, setLoadingList] = useState(true);

  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [selectedDetail, setSelectedDetail] = useState<AdminAssessmentDetail | null>(null);
  const [formState, setFormState] = useState<AdminAssessmentPayload>(emptyAssessmentForm);

  const [savingAssessment, setSavingAssessment] = useState(false);
  const [lifecycleLoading, setLifecycleLoading] = useState(false);
  const [pageError, setPageError] = useState<string | null>(null);
  const [feedbackMessage, setFeedbackMessage] = useState<string | null>(null);
  const [deleteConfirmOpen, setDeleteConfirmOpen] = useState(false);

  // Add Task form state
  const [taskTitle, setTaskTitle] = useState('');
  const [taskPrompt, setTaskPrompt] = useState('');
  const [taskType, setTaskType] = useState<TaskType>('PRACTICAL_TEXT');
  const [taskOrder, setTaskOrder] = useState(1);
  const [taskPoints, setTaskPoints] = useState(20);
  const [mcqOptions, setMcqOptions] = useState<TaskOption[]>([
    { id: 'opt-1', text: '' },
    { id: 'opt-2', text: '' },
  ]);
  const [correctOptionId, setCorrectOptionId] = useState('opt-1');
  const [addingTask, setAddingTask] = useState(false);

  // Edit Task inline state
  const [editingTaskId, setEditingTaskId] = useState<string | null>(null);
  const [editTaskTitle, setEditTaskTitle] = useState('');
  const [editTaskPrompt, setEditTaskPrompt] = useState('');
  const [editTaskType, setEditTaskType] = useState<TaskType>('PRACTICAL_TEXT');
  const [editTaskOrder, setEditTaskOrder] = useState(1);
  const [editTaskPoints, setEditTaskPoints] = useState(10);
  const [editMcqOptions, setEditMcqOptions] = useState<TaskOption[]>([
    { id: 'opt-1', text: '' },
    { id: 'opt-2', text: '' },
  ]);
  const [editCorrectOptionId, setEditCorrectOptionId] = useState('opt-1');
  const [savingTask, setSavingTask] = useState(false);

  // Inline criterion drafts per task ID
  const [criterionDrafts, setCriterionDrafts] = useState<
    Record<string, { title: string; description: string; max_points: number }>
  >({});

  const loadList = useCallback(async () => {
    setLoadingList(true);
    setPageError(null);
    try {
      const response = await listAdminAssessments({
        status: statusFilter,
        difficulty: difficultyFilter,
        search: appliedSearch,
        page,
      });
      setAssessments(response.results);
      setTotalCount(response.count);
      setTotalPages(typeof response.total_pages === 'number' ? response.total_pages : null);
      setHasNext(Boolean(response.next));
      setHasPrev(Boolean(response.previous));
    } catch (err) {
      if (err instanceof AuthApiError) {
        setPageError(err.message);
      } else {
        setPageError('Unable to load assessments.');
      }
    } finally {
      setLoadingList(false);
    }
  }, [statusFilter, difficultyFilter, appliedSearch, page]);

  const loadSelectedDetail = useCallback(async (id: string) => {
    try {
      const detail = await getAdminAssessment(id);
      setSelectedDetail(detail);
      setFormState({
        title: detail.title,
        description: detail.description,
        instructions: detail.instructions,
        skill_ids: detail.skills.map((s) => s.id),
        difficulty: detail.difficulty,
        duration_minutes: detail.duration_minutes,
        max_attempts: detail.max_attempts,
        passing_score: detail.passing_score,
        camera_policy: detail.camera_policy ?? 'OPTIONAL',
      });
      setTaskOrder(detail.tasks.length + 1);
    } catch (err) {
      if (err instanceof AuthApiError) {
        setPageError(err.message);
      } else {
        setPageError('Unable to load assessment details.');
      }
    }
  }, []);

  useEffect(() => {
    let active = true;

    const fetchList = async () => {
      try {
        const response = await listAdminAssessments({
          status: statusFilter,
          difficulty: difficultyFilter,
          search: appliedSearch,
          page,
        });
        if (active) {
          setAssessments(response.results);
          setTotalCount(response.count);
          setTotalPages(typeof response.total_pages === 'number' ? response.total_pages : null);
          setHasNext(Boolean(response.next));
          setHasPrev(Boolean(response.previous));
          setPageError(null);
        }
      } catch (err) {
        if (active) {
          if (err instanceof AuthApiError) {
            setPageError(err.message);
          } else {
            setPageError('Unable to load assessments.');
          }
        }
      } finally {
        if (active) {
          setLoadingList(false);
        }
      }
    };

    void fetchList();
    return () => {
      active = false;
    };
  }, [statusFilter, difficultyFilter, appliedSearch, page]);

  useEffect(() => {
    let active = true;
    listSkillCatalog()
      .then((items) => {
        if (active) {
          setSkills(items);
        }
      })
      .catch(() => {
        // Skill list degrades gracefully if unavailable
      });
    return () => {
      active = false;
    };
  }, []);

  const handleSelectAssessment = async (id: string) => {
    setSelectedId(id);
    setEditingTaskId(null);
    setPageError(null);
    setFeedbackMessage(null);
    await loadSelectedDetail(id);
  };

  const handleStartNew = () => {
    setSelectedId(null);
    setSelectedDetail(null);
    setEditingTaskId(null);
    setFormState(emptyAssessmentForm);
    setTaskOrder(1);
    setPageError(null);
    setFeedbackMessage(null);
  };

  const handleListSearchSubmit = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    setLoadingList(true);
    setPage(1);
    setAppliedSearch(searchInput.trim());
  };

  const handleToggleSkill = (skillId: string) => {
    setFormState((prev) => {
      const exists = prev.skill_ids.includes(skillId);
      return {
        ...prev,
        skill_ids: exists
          ? prev.skill_ids.filter((id) => id !== skillId)
          : [...prev.skill_ids, skillId],
      };
    });
  };

  const handleSaveAssessment = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    setSavingAssessment(true);
    setPageError(null);
    setFeedbackMessage(null);

    try {
      if (selectedId) {
        const updated = await updateAdminAssessment(selectedId, formState);
        setSelectedDetail(updated);
        setFeedbackMessage(`Updated "${updated.title}".`);
      } else {
        const created = await createAdminAssessment(formState);
        setSelectedId(created.id);
        await loadSelectedDetail(created.id);
        setFeedbackMessage(`Created draft assessment "${created.title}".`);
      }
      await loadList();
    } catch (err) {
      if (err instanceof AuthApiError) {
        setPageError(err.message);
      } else {
        setPageError('Unable to save assessment.');
      }
    } finally {
      setSavingAssessment(false);
    }
  };

  const handlePublish = async () => {
    if (!selectedId) {
      return;
    }
    setLifecycleLoading(true);
    setPageError(null);
    setFeedbackMessage(null);
    try {
      const published = await publishAdminAssessment(selectedId);
      setSelectedDetail(published);
      setFeedbackMessage(`Published "${published.title}". Candidates can now discover it.`);
      await loadList();
    } catch (err) {
      if (err instanceof AuthApiError) {
        setPageError(err.message);
      } else {
        setPageError('Unable to publish assessment.');
      }
    } finally {
      setLifecycleLoading(false);
    }
  };

  const handleArchive = async () => {
    if (!selectedId) {
      return;
    }
    setLifecycleLoading(true);
    setPageError(null);
    setFeedbackMessage(null);
    try {
      const archived = await archiveAdminAssessment(selectedId);
      setSelectedDetail(archived);
      setFeedbackMessage(`Archived "${archived.title}".`);
      await loadList();
    } catch (err) {
      if (err instanceof AuthApiError) {
        setPageError(err.message);
      } else {
        setPageError('Unable to archive assessment.');
      }
    } finally {
      setLifecycleLoading(false);
    }
  };

  const handleConfirmDelete = async () => {
    if (!selectedId) {
      return;
    }
    setDeleteConfirmOpen(false);
    setLifecycleLoading(true);
    setPageError(null);
    try {
      await deleteAdminAssessment(selectedId);
      handleStartNew();
      setFeedbackMessage('Assessment deleted.');
      await loadList();
    } catch (err) {
      if (err instanceof AuthApiError) {
        setPageError(err.message);
      } else {
        setPageError('Unable to delete assessment.');
      }
    } finally {
      setLifecycleLoading(false);
    }
  };

  const handleAddTask = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (!selectedId) {
      return;
    }
    setAddingTask(true);
    setPageError(null);
    setFeedbackMessage(null);

    try {
      const config =
        taskType === 'MULTIPLE_CHOICE'
          ? {
              options: mcqOptions.map((opt) => ({
                id: opt.id.trim(),
                text: opt.text.trim(),
              })),
              correct_option_id: correctOptionId,
            }
          : {};

      await createAdminTask(selectedId, {
        title: taskTitle,
        prompt: taskPrompt,
        task_type: taskType,
        order: taskOrder,
        points: taskPoints,
        config,
      });

      setTaskTitle('');
      setTaskPrompt('');
      setMcqOptions([
        { id: 'opt-1', text: '' },
        { id: 'opt-2', text: '' },
      ]);
      setCorrectOptionId('opt-1');
      await loadSelectedDetail(selectedId);
      await loadList();
      setFeedbackMessage('Added task to assessment.');
    } catch (err) {
      if (err instanceof AuthApiError) {
        setPageError(err.message);
      } else {
        setPageError('Unable to add task.');
      }
    } finally {
      setAddingTask(false);
    }
  };

  const handleStartEditTask = (task: AdminTask) => {
    setEditingTaskId(task.id);
    setEditTaskTitle(task.title);
    setEditTaskPrompt(task.prompt);
    setEditTaskType(task.task_type);
    setEditTaskOrder(task.order);
    setEditTaskPoints(task.points);
    const existingOpts =
      task.task_type === 'MULTIPLE_CHOICE' && Array.isArray(task.config?.options) && task.config.options.length >= 2
        ? task.config.options.map((opt) => ({ id: opt.id, text: opt.text }))
        : [
            { id: 'opt-1', text: '' },
            { id: 'opt-2', text: '' },
          ];
    setEditMcqOptions(existingOpts);
    setEditCorrectOptionId(task.config?.correct_option_id || existingOpts[0]?.id || 'opt-1');
    setPageError(null);
    setFeedbackMessage(null);
  };

  const handleSaveTaskEdit = async (event: FormEvent<HTMLFormElement>, taskId: string) => {
    event.preventDefault();
    if (!selectedId) {
      return;
    }
    setSavingTask(true);
    setPageError(null);
    setFeedbackMessage(null);

    try {
      const config =
        editTaskType === 'MULTIPLE_CHOICE'
          ? {
              options: editMcqOptions.map((opt) => ({
                id: opt.id.trim(),
                text: opt.text.trim(),
              })),
              correct_option_id: editCorrectOptionId,
            }
          : {};

      await updateAdminTask(selectedId, taskId, {
        title: editTaskTitle,
        prompt: editTaskPrompt,
        task_type: editTaskType,
        order: editTaskOrder,
        points: editTaskPoints,
        config,
      });

      setEditingTaskId(null);
      await loadSelectedDetail(selectedId);
      await loadList();
      setFeedbackMessage('Updated task.');
    } catch (err) {
      if (err instanceof AuthApiError) {
        setPageError(err.message);
      } else {
        setPageError('Unable to update task.');
      }
    } finally {
      setSavingTask(false);
    }
  };

  const handleDeleteTask = async (taskId: string) => {
    if (!selectedId) {
      return;
    }
    setPageError(null);
    try {
      await deleteAdminTask(selectedId, taskId);
      if (editingTaskId === taskId) {
        setEditingTaskId(null);
      }
      await loadSelectedDetail(selectedId);
      await loadList();
    } catch (err) {
      if (err instanceof AuthApiError) {
        setPageError(err.message);
      } else {
        setPageError('Unable to delete task.');
      }
    }
  };

  const handleAddCriterion = async (taskId: string, nextOrder: number) => {
    if (!selectedId) {
      return;
    }
    const draft = criterionDrafts[taskId] ?? { title: '', description: '', max_points: 10 };
    if (!draft.title.trim()) {
      setPageError('Criterion title is required.');
      return;
    }
    setPageError(null);
    try {
      await createAdminCriterion(selectedId, taskId, {
        title: draft.title.trim(),
        description: draft.description.trim(),
        max_points: draft.max_points || 5,
        order: nextOrder,
      });
      setCriterionDrafts((prev) => ({
        ...prev,
        [taskId]: { title: '', description: '', max_points: 10 },
      }));
      await loadSelectedDetail(selectedId);
    } catch (err) {
      if (err instanceof AuthApiError) {
        setPageError(err.message);
      } else {
        setPageError('Unable to add evaluation criterion.');
      }
    }
  };

  const handleDeleteCriterion = async (taskId: string, criterionId: string) => {
    if (!selectedId) {
      return;
    }
    setPageError(null);
    try {
      await deleteAdminCriterion(selectedId, taskId, criterionId);
      await loadSelectedDetail(selectedId);
    } catch (err) {
      if (err instanceof AuthApiError) {
        setPageError(err.message);
      } else {
        setPageError('Unable to delete criterion.');
      }
    }
  };

  const hasAttempts = (selectedDetail?.attempt_count ?? 0) > 0;
  const isArchived = selectedDetail?.status === 'ARCHIVED';
  const isStructureLocked = Boolean(selectedDetail && (hasAttempts || isArchived));
  const canDeleteSelected = Boolean(
    selectedDetail && selectedDetail.status === 'DRAFT' && !hasAttempts,
  );

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <p className="font-mono text-xs tracking-widest text-amber-300 uppercase">
            Admin Assessment Authoring
          </p>
          <h1 className="mt-1 text-2xl font-bold tracking-tight text-ink-primary sm:text-3xl">
            Manage Assessments
          </h1>
          <p className="mt-1.5 text-sm text-ink-secondary">
            Create structured assessments linked to skills, define tasks and rubrics, and publish
            for candidates.
          </p>
        </div>

        <Button variant="primary" onClick={handleStartNew}>
          New Assessment
        </Button>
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

      <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
        <aside className="space-y-4 lg:col-span-4">
          <Card className="space-y-3 p-4">
            <div className="flex items-center justify-between gap-2">
              <h2 className="font-mono text-xs tracking-wider text-ink-muted uppercase">
                Assessments ({totalCount})
              </h2>
              <div className="flex items-center gap-1.5">
                <select
                  aria-label="Filter assessments by status"
                  value={statusFilter}
                  onChange={(event) => {
                    setLoadingList(true);
                    setPage(1);
                    setStatusFilter(event.target.value as AssessmentStatus | '');
                  }}
                  className="rounded-lg border border-line-subtle bg-canvas px-2 py-1 text-xs text-ink-primary"
                >
                  <option value="">All Status</option>
                  <option value="DRAFT">Draft</option>
                  <option value="PUBLISHED">Published</option>
                  <option value="ARCHIVED">Archived</option>
                </select>
                <select
                  aria-label="Filter assessments by difficulty"
                  value={difficultyFilter}
                  onChange={(event) => {
                    setLoadingList(true);
                    setPage(1);
                    setDifficultyFilter(event.target.value as AssessmentDifficulty | '');
                  }}
                  className="rounded-lg border border-line-subtle bg-canvas px-2 py-1 text-xs text-ink-primary"
                >
                  <option value="">All Levels</option>
                  <option value="BEGINNER">Beginner</option>
                  <option value="INTERMEDIATE">Intermediate</option>
                  <option value="ADVANCED">Advanced</option>
                  <option value="EXPERT">Expert</option>
                </select>
              </div>
            </div>

            <form onSubmit={handleListSearchSubmit} className="flex items-center gap-2">
              <input
                type="search"
                aria-label="Search assessments"
                placeholder="Search title or description..."
                value={searchInput}
                onChange={(event) => setSearchInput(event.target.value)}
                className={inputClassName}
              />
              <Button type="submit" variant="secondary" size="sm">
                Search
              </Button>
            </form>

            <div className="space-y-2.5">
              {loadingList ? (
                <>
                  <Skeleton className="h-16 w-full" />
                  <Skeleton className="h-16 w-full" />
                </>
              ) : assessments.length === 0 ? (
                <p className="py-4 text-center text-xs text-ink-muted">
                  No assessments match this filter.
                </p>
              ) : (
                assessments.map((item) => {
                  const active = item.id === selectedId;
                  return (
                    <button
                      key={item.id}
                      type="button"
                      onClick={() => void handleSelectAssessment(item.id)}
                      className={`w-full rounded-[var(--radius-control)] border p-3.5 text-left transition-colors ${
                        active
                          ? 'border-accent-bright bg-elevated'
                          : 'border-line-subtle bg-canvas/50 hover:bg-elevated/60'
                      }`}
                    >
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <AssessmentStatusBadge status={item.status} />
                        <span className="font-mono text-[11px] text-ink-muted">
                          {item.task_count} task{item.task_count === 1 ? '' : 's'}
                        </span>
                      </div>
                      <p className="mt-2 text-sm font-semibold text-ink-primary">{item.title}</p>
                      <div className="mt-1.5 flex flex-wrap items-center gap-2">
                        <DifficultyBadge difficulty={item.difficulty} />
                        {item.camera_policy === 'REQUIRED' && (
                          <Badge variant="self-reported">Camera Required</Badge>
                        )}
                        <span className="font-mono text-[11px] text-ink-muted">
                          {item.duration_minutes}m
                        </span>
                      </div>
                    </button>
                  );
                })
              )}
            </div>

            {(hasPrev || hasNext) && (
              <div className="flex items-center justify-between gap-2 border-t border-line-subtle pt-3">
                <Button
                  variant="secondary"
                  size="sm"
                  disabled={!hasPrev}
                  onClick={() => {
                    setLoadingList(true);
                    setPage((p) => Math.max(1, p - 1));
                  }}
                >
                  Previous
                </Button>
                <span className="font-mono text-[11px] text-ink-muted">
                  {totalPages !== null ? `Page ${page} of ${totalPages}` : `Page ${page}`}
                </span>
                <Button
                  variant="secondary"
                  size="sm"
                  disabled={!hasNext}
                  onClick={() => {
                    setLoadingList(true);
                    setPage((p) => p + 1);
                  }}
                >
                  Next
                </Button>
              </div>
            )}
          </Card>
        </aside>

        <section className="space-y-6 lg:col-span-8">
          <Card className="p-6">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <h2 className="text-lg font-semibold text-ink-primary">
                {selectedDetail ? `Edit: ${selectedDetail.title}` : 'Create New Assessment'}
              </h2>
              {selectedDetail && <AssessmentStatusBadge status={selectedDetail.status} />}
            </div>

            {selectedDetail && (
              <div className="mt-4 space-y-3 border-b border-line-subtle pb-4">
                <div className="flex flex-wrap items-center gap-2.5">
                  {selectedDetail.status === 'DRAFT' && (
                    <Button
                      variant="primary"
                      size="sm"
                      disabled={lifecycleLoading || selectedDetail.tasks.length === 0}
                      onClick={() => void handlePublish()}
                    >
                      Publish Assessment
                    </Button>
                  )}
                  {selectedDetail.status !== 'ARCHIVED' && (
                    <Button
                      variant="secondary"
                      size="sm"
                      disabled={lifecycleLoading}
                      onClick={() => void handleArchive()}
                    >
                      Archive Assessment
                    </Button>
                  )}
                  <Button
                    variant="danger"
                    size="sm"
                    disabled={lifecycleLoading || !canDeleteSelected}
                    onClick={() => setDeleteConfirmOpen(true)}
                  >
                    Delete Assessment
                  </Button>
                  <Badge variant="neutral">
                    {selectedDetail.attempt_count} attempt
                    {selectedDetail.attempt_count === 1 ? '' : 's'}
                  </Badge>
                  {selectedDetail.status === 'DRAFT' && selectedDetail.tasks.length === 0 && (
                    <span className="text-xs text-amber-300">
                      Add at least one task before publishing.
                    </span>
                  )}
                </div>

                {isStructureLocked && (
                  <p
                    role="note"
                    className="rounded-[var(--radius-control)] border border-status-self-reported/40 bg-status-self-reported/10 px-3.5 py-2 text-xs text-amber-200"
                  >
                    {hasAttempts
                      ? 'Structure locked: candidate attempts already exist for this assessment. Metadata, skills, tasks, and evaluation criteria cannot be modified or deleted; archive the assessment to retire it.'
                      : 'Archived assessments are read-only and cannot be modified.'}
                  </p>
                )}
              </div>
            )}

            <form onSubmit={handleSaveAssessment} className="mt-5 space-y-4">
              <fieldset disabled={isStructureLocked} className="space-y-4">
                <div>
                  <label htmlFor="admin-assessment-title" className={labelClassName}>
                    Title
                  </label>
                  <input
                    id="admin-assessment-title"
                    type="text"
                    required
                    value={formState.title}
                    onChange={(event) =>
                      setFormState((prev) => ({ ...prev, title: event.target.value }))
                    }
                    placeholder="e.g., Backend REST API Architecture"
                    className={`mt-1.5 ${inputClassName}`}
                  />
                </div>

                <div>
                  <label htmlFor="admin-assessment-description" className={labelClassName}>
                    Description
                  </label>
                  <textarea
                    id="admin-assessment-description"
                    rows={3}
                    required
                    value={formState.description}
                    onChange={(event) =>
                      setFormState((prev) => ({ ...prev, description: event.target.value }))
                    }
                    placeholder="Concise overview shown during candidate discovery..."
                    className={`mt-1.5 ${inputClassName}`}
                  />
                </div>

                <div>
                  <label htmlFor="admin-assessment-instructions" className={labelClassName}>
                    Candidate Instructions
                  </label>
                  <textarea
                    id="admin-assessment-instructions"
                    rows={3}
                    value={formState.instructions}
                    onChange={(event) =>
                      setFormState((prev) => ({ ...prev, instructions: event.target.value }))
                    }
                    placeholder="Detailed instructions shown before starting an attempt..."
                    className={`mt-1.5 ${inputClassName}`}
                  />
                </div>

                <div className="grid grid-cols-1 gap-4 sm:grid-cols-4">
                  <div>
                    <label htmlFor="admin-assessment-difficulty" className={labelClassName}>
                      Difficulty
                    </label>
                    <select
                      id="admin-assessment-difficulty"
                      value={formState.difficulty}
                      onChange={(event) =>
                        setFormState((prev) => ({
                          ...prev,
                          difficulty: event.target.value as AssessmentDifficulty,
                        }))
                      }
                      className={`mt-1.5 ${selectClassName}`}
                    >
                      <option value="BEGINNER">Beginner</option>
                      <option value="INTERMEDIATE">Intermediate</option>
                      <option value="ADVANCED">Advanced</option>
                      <option value="EXPERT">Expert</option>
                    </select>
                  </div>

                  <div>
                    <label htmlFor="admin-assessment-duration" className={labelClassName}>
                      Duration (min)
                    </label>
                    <input
                      id="admin-assessment-duration"
                      type="number"
                      min={1}
                      max={480}
                      required
                      value={formState.duration_minutes}
                      onChange={(event) =>
                        setFormState((prev) => ({
                          ...prev,
                          duration_minutes: Number(event.target.value) || 30,
                        }))
                      }
                      className={`mt-1.5 ${inputClassName}`}
                    />
                  </div>

                  <div>
                    <label htmlFor="admin-assessment-attempts" className={labelClassName}>
                      Max Attempts
                    </label>
                    <input
                      id="admin-assessment-attempts"
                      type="number"
                      min={1}
                      max={20}
                      required
                      value={formState.max_attempts}
                      onChange={(event) =>
                        setFormState((prev) => ({
                          ...prev,
                          max_attempts: Number(event.target.value) || 1,
                        }))
                      }
                      className={`mt-1.5 ${inputClassName}`}
                    />
                  </div>

                  <div>
                    <label htmlFor="admin-assessment-passing" className={labelClassName}>
                      Passing Score (%)
                    </label>
                    <input
                      id="admin-assessment-passing"
                      type="number"
                      min={1}
                      max={100}
                      required
                      value={formState.passing_score}
                      onChange={(event) =>
                        setFormState((prev) => ({
                          ...prev,
                          passing_score: Number(event.target.value) || 70,
                        }))
                      }
                      className={`mt-1.5 ${inputClassName}`}
                    />
                  </div>
                </div>

                <div>
                  <label htmlFor="admin-assessment-camera-policy" className={labelClassName}>
                    Camera Monitoring Policy
                  </label>
                  <select
                    id="admin-assessment-camera-policy"
                    value={formState.camera_policy ?? 'OPTIONAL'}
                    onChange={(event) =>
                      setFormState((prev) => ({
                        ...prev,
                        camera_policy: event.target.value as CameraPolicy,
                      }))
                    }
                    className={`mt-1.5 ${selectClassName}`}
                  >
                    <option value="OPTIONAL">Optional — Candidate chooses whether to enable camera</option>
                    <option value="REQUIRED">Required — Candidate must enable camera before starting</option>
                  </select>
                  <p className="mt-1.5 text-xs text-ink-muted">
                    Browser-side camera face detection only counts faces locally and never uploads
                    images, video, or biometric identity data.
                  </p>
                </div>

                <div>
                  <p className={labelClassName}>Associated Skills</p>
                  {skills.length === 0 ? (
                    <p className="mt-1.5 text-xs text-ink-muted">
                      No catalog skills loaded yet. Skills can be linked once added to the catalog.
                    </p>
                  ) : (
                    <div className="mt-2 flex flex-wrap gap-2">
                      {skills.map((skill) => {
                        const checked = formState.skill_ids.includes(skill.id);
                        return (
                          <label
                            key={skill.id}
                            className={`inline-flex cursor-pointer items-center gap-2 rounded-full border px-3 py-1 text-xs transition-colors ${
                              checked
                                ? 'border-accent-bright bg-accent-primary/15 text-accent-bright'
                                : 'border-line-subtle bg-canvas/60 text-ink-secondary hover:border-line-strong'
                            }`}
                          >
                            <input
                              type="checkbox"
                              checked={checked}
                              onChange={() => handleToggleSkill(skill.id)}
                              className="accent-cyan-400"
                            />
                            <span>{skill.name}</span>
                          </label>
                        );
                      })}
                    </div>
                  )}
                </div>
              </fieldset>
              {!isStructureLocked && (
                <div className="flex justify-end pt-2">
                  <Button type="submit" variant="primary" disabled={savingAssessment}>
                    {savingAssessment
                      ? 'Saving...'
                      : selectedId
                        ? 'Save Assessment Changes'
                        : 'Create Draft Assessment'}
                  </Button>
                </div>
              )}
            </form>
          </Card>

          {selectedDetail && (
            <>
              <Card className="p-6">
                <div className="flex items-center justify-between gap-2">
                  <h2 className="text-base font-semibold text-ink-primary">
                    Configured Tasks &amp; Evaluation Criteria
                  </h2>
                  <Badge variant="neutral">{selectedDetail.tasks.length} tasks</Badge>
                </div>

                {selectedDetail.tasks.length === 0 ? (
                  <p className="mt-3 text-sm text-ink-secondary">
                    No tasks added yet. Add at least one task below before publishing.
                  </p>
                ) : (
                  <div className="mt-4 space-y-4">
                    {selectedDetail.tasks.map((task) => {
                      const criterionDraft = criterionDrafts[task.id] ?? {
                        title: '',
                        description: '',
                        max_points: 10,
                      };
                      const options = task.config?.options ?? [];
                      const answerId = task.config?.correct_option_id;

                      return (
                        <div
                          key={task.id}
                          className="rounded-[var(--radius-control)] border border-line-subtle bg-canvas/50 p-4"
                        >
                          <div className="flex flex-wrap items-start justify-between gap-3">
                            <div>
                              <div className="flex flex-wrap items-center gap-2">
                                <span className="font-mono text-xs font-semibold text-accent-bright">
                                  Task #{task.order}
                                </span>
                                <TaskTypeBadge taskType={task.task_type} />
                                <Badge variant="neutral">{task.points} pts</Badge>
                              </div>
                              <h3 className="mt-1.5 text-sm font-semibold text-ink-primary">
                                {task.title}
                              </h3>
                              <p className="mt-1 text-xs leading-relaxed text-ink-secondary">
                                {task.prompt}
                              </p>
                            </div>

                            <div className="flex items-center gap-2">
                              {!isStructureLocked && editingTaskId !== task.id && (
                                <Button
                                  variant="secondary"
                                  size="sm"
                                  onClick={() => handleStartEditTask(task)}
                                >
                                  Edit Task
                                </Button>
                              )}
                              <Button
                                variant="danger"
                                size="sm"
                                disabled={
                                  isStructureLocked ||
                                  (selectedDetail.status === 'PUBLISHED' &&
                                    selectedDetail.tasks.length <= 1)
                                }
                                onClick={() => void handleDeleteTask(task.id)}
                              >
                                Remove Task
                              </Button>
                            </div>
                          </div>

                          {editingTaskId === task.id && !isStructureLocked && (
                            <form
                              onSubmit={(event) => void handleSaveTaskEdit(event, task.id)}
                              className="mt-4 space-y-3 rounded-[var(--radius-control)] border border-accent-bright/40 bg-elevated/40 p-4"
                            >
                              <div className="grid grid-cols-1 gap-3 sm:grid-cols-12">
                                <div className="sm:col-span-6">
                                  <label
                                    htmlFor={`edit-task-title-${task.id}`}
                                    className={labelClassName}
                                  >
                                    Edit Task Title
                                  </label>
                                  <input
                                    id={`edit-task-title-${task.id}`}
                                    type="text"
                                    required
                                    value={editTaskTitle}
                                    onChange={(e) => setEditTaskTitle(e.target.value)}
                                    className={`mt-1 ${inputClassName}`}
                                  />
                                </div>
                                <div className="sm:col-span-3">
                                  <label
                                    htmlFor={`edit-task-type-${task.id}`}
                                    className={labelClassName}
                                  >
                                    Edit Task Type
                                  </label>
                                  <select
                                    id={`edit-task-type-${task.id}`}
                                    value={editTaskType}
                                    onChange={(e) => setEditTaskType(e.target.value as TaskType)}
                                    className={`mt-1 ${selectClassName}`}
                                  >
                                    <option value="PRACTICAL_TEXT">Practical Text</option>
                                    <option value="SHORT_ANSWER">Short Answer</option>
                                    <option value="MULTIPLE_CHOICE">Multiple Choice</option>
                                  </select>
                                </div>
                                <div className="sm:col-span-1">
                                  <label
                                    htmlFor={`edit-task-order-${task.id}`}
                                    className={labelClassName}
                                  >
                                    Edit Task Order
                                  </label>
                                  <input
                                    id={`edit-task-order-${task.id}`}
                                    type="number"
                                    min={1}
                                    required
                                    value={editTaskOrder}
                                    onChange={(e) => setEditTaskOrder(Number(e.target.value) || 1)}
                                    className={`mt-1 ${inputClassName}`}
                                  />
                                </div>
                                <div className="sm:col-span-2">
                                  <label
                                    htmlFor={`edit-task-points-${task.id}`}
                                    className={labelClassName}
                                  >
                                    Edit Task Points
                                  </label>
                                  <input
                                    id={`edit-task-points-${task.id}`}
                                    type="number"
                                    min={1}
                                    required
                                    value={editTaskPoints}
                                    onChange={(e) => setEditTaskPoints(Number(e.target.value) || 1)}
                                    className={`mt-1 ${inputClassName}`}
                                  />
                                </div>
                              </div>

                              <div>
                                <label
                                  htmlFor={`edit-task-prompt-${task.id}`}
                                  className={labelClassName}
                                >
                                  Edit Task Prompt
                                </label>
                                <textarea
                                  id={`edit-task-prompt-${task.id}`}
                                  rows={2}
                                  required
                                  value={editTaskPrompt}
                                  onChange={(e) => setEditTaskPrompt(e.target.value)}
                                  className={`mt-1 ${inputClassName}`}
                                />
                              </div>

                              {editTaskType === 'MULTIPLE_CHOICE' && (
                                <div className="space-y-2 rounded-[var(--radius-control)] border border-line-subtle bg-canvas/50 p-3">
                                  <p className={labelClassName}>Multiple Choice Options</p>
                                  {editMcqOptions.map((option, idx) => (
                                    <div key={option.id} className="flex items-center gap-2">
                                      <input
                                        type="radio"
                                        name={`edit-correct-option-${task.id}`}
                                        aria-label={`Mark edit option ${option.id} as correct`}
                                        checked={editCorrectOptionId === option.id}
                                        onChange={() => setEditCorrectOptionId(option.id)}
                                        className="accent-cyan-400"
                                      />
                                      <input
                                        type="text"
                                        required
                                        aria-label={`Edit Option ${idx + 1} text`}
                                        value={option.text}
                                        onChange={(event) => {
                                          const nextText = event.target.value;
                                          setEditMcqOptions((prev) =>
                                            prev.map((item, i) =>
                                              i === idx ? { ...item, text: nextText } : item,
                                            ),
                                          );
                                        }}
                                        className={inputClassName}
                                      />
                                    </div>
                                  ))}
                                </div>
                              )}

                              <div className="flex justify-end gap-2">
                                <Button
                                  type="button"
                                  variant="secondary"
                                  size="sm"
                                  onClick={() => setEditingTaskId(null)}
                                >
                                  Cancel
                                </Button>
                                <Button type="submit" variant="primary" size="sm" disabled={savingTask}>
                                  {savingTask ? 'Saving...' : 'Save Task'}
                                </Button>
                              </div>
                            </form>
                          )}

                          {task.task_type === 'MULTIPLE_CHOICE' && options.length > 0 && (
                            <ul className="mt-3 space-y-1 text-xs">
                              {options.map((opt) => (
                                <li
                                  key={opt.id}
                                  className={
                                    opt.id === answerId
                                      ? 'font-medium text-emerald-300'
                                      : 'text-ink-secondary'
                                  }
                                >
                                  {opt.id}: {opt.text}
                                  {opt.id === answerId ? ' (Correct Answer)' : ''}
                                </li>
                              ))}
                            </ul>
                          )}

                          <div className="mt-4 border-t border-line-subtle pt-3">
                            <p className="font-mono text-[11px] text-ink-muted uppercase">
                              Evaluation Criteria
                            </p>

                            {task.criteria.length > 0 && (
                              <ul className="mt-2 space-y-1.5">
                                {task.criteria.map((criterion) => (
                                  <li
                                    key={criterion.id}
                                    className="flex items-center justify-between gap-2 text-xs text-ink-secondary"
                                  >
                                    <span>
                                      <span className="font-medium text-ink-primary">
                                        {criterion.title}
                                      </span>
                                      {criterion.description ? ` — ${criterion.description}` : ''} (
                                      {criterion.max_points} pts)
                                    </span>
                                    <button
                                      type="button"
                                      disabled={isStructureLocked}
                                      onClick={() =>
                                        void handleDeleteCriterion(task.id, criterion.id)
                                      }
                                      className="text-rose-300 hover:underline disabled:cursor-not-allowed disabled:opacity-40"
                                    >
                                      Remove
                                    </button>
                                  </li>
                                ))}
                              </ul>
                            )}

                            {!isStructureLocked && (
                              <div className="mt-3 grid grid-cols-1 gap-2 sm:grid-cols-12">
                                <input
                                  type="text"
                                  aria-label={`Criterion title for ${task.title}`}
                                  placeholder="Criterion title..."
                                  value={criterionDraft.title}
                                  onChange={(event) =>
                                    setCriterionDrafts((prev) => ({
                                      ...prev,
                                      [task.id]: { ...criterionDraft, title: event.target.value },
                                    }))
                                  }
                                  className={`sm:col-span-5 ${inputClassName}`}
                                />
                                <input
                                  type="text"
                                  aria-label={`Criterion description for ${task.title}`}
                                  placeholder="Description (optional)"
                                  value={criterionDraft.description}
                                  onChange={(event) =>
                                    setCriterionDrafts((prev) => ({
                                      ...prev,
                                      [task.id]: {
                                        ...criterionDraft,
                                        description: event.target.value,
                                      },
                                    }))
                                  }
                                  className={`sm:col-span-4 ${inputClassName}`}
                                />
                                <input
                                  type="number"
                                  min={1}
                                  aria-label={`Criterion max points for ${task.title}`}
                                  value={criterionDraft.max_points}
                                  onChange={(event) =>
                                    setCriterionDrafts((prev) => ({
                                      ...prev,
                                      [task.id]: {
                                        ...criterionDraft,
                                        max_points: Number(event.target.value) || 5,
                                      },
                                    }))
                                  }
                                  className={`sm:col-span-1 ${inputClassName}`}
                                />
                                <Button
                                  variant="secondary"
                                  size="sm"
                                  className="sm:col-span-2"
                                  onClick={() =>
                                    void handleAddCriterion(task.id, task.criteria.length + 1)
                                  }
                                >
                                  Add Criterion
                                </Button>
                              </div>
                            )}
                          </div>
                        </div>
                      );
                    })}
                  </div>
                )}
              </Card>

              {!isStructureLocked && (
                <Card className="p-6">
                  <h2 className="text-base font-semibold text-ink-primary">Add Task</h2>
                  <form onSubmit={handleAddTask} className="mt-4 space-y-4">
                    <div className="grid grid-cols-1 gap-4 sm:grid-cols-12">
                      <div className="sm:col-span-6">
                        <label htmlFor="task-title" className={labelClassName}>
                          Task Title
                        </label>
                        <input
                          id="task-title"
                          type="text"
                          required
                          value={taskTitle}
                          onChange={(event) => setTaskTitle(event.target.value)}
                          placeholder="e.g., Design Idempotent Endpoint"
                          className={`mt-1.5 ${inputClassName}`}
                        />
                      </div>

                      <div className="sm:col-span-3">
                        <label htmlFor="task-type" className={labelClassName}>
                          Task Type
                        </label>
                        <select
                          id="task-type"
                          value={taskType}
                          onChange={(event) => setTaskType(event.target.value as TaskType)}
                          className={`mt-1.5 ${selectClassName}`}
                        >
                          <option value="PRACTICAL_TEXT">Practical Text</option>
                          <option value="SHORT_ANSWER">Short Answer</option>
                          <option value="MULTIPLE_CHOICE">Multiple Choice</option>
                        </select>
                      </div>

                      <div className="sm:col-span-1">
                        <label htmlFor="task-order" className={labelClassName}>
                          Order
                        </label>
                        <input
                          id="task-order"
                          type="number"
                          min={1}
                          required
                          value={taskOrder}
                          onChange={(event) => setTaskOrder(Number(event.target.value) || 1)}
                          className={`mt-1.5 ${inputClassName}`}
                        />
                      </div>

                      <div className="sm:col-span-2">
                        <label htmlFor="task-points" className={labelClassName}>
                          Points
                        </label>
                        <input
                          id="task-points"
                          type="number"
                          min={1}
                          required
                          value={taskPoints}
                          onChange={(event) => setTaskPoints(Number(event.target.value) || 10)}
                          className={`mt-1.5 ${inputClassName}`}
                        />
                      </div>
                    </div>

                    <div>
                      <label htmlFor="task-prompt" className={labelClassName}>
                        Task Prompt
                      </label>
                      <textarea
                        id="task-prompt"
                        rows={3}
                        required
                        value={taskPrompt}
                        onChange={(event) => setTaskPrompt(event.target.value)}
                        placeholder="Describe the practical scenario or question..."
                        className={`mt-1.5 ${inputClassName}`}
                      />
                    </div>

                    {taskType === 'MULTIPLE_CHOICE' && (
                      <div className="space-y-3 rounded-[var(--radius-control)] border border-line-subtle bg-canvas/50 p-4">
                        <div className="flex items-center justify-between">
                          <p className={labelClassName}>Multiple Choice Options</p>
                          <Button
                            variant="ghost"
                            size="sm"
                            onClick={() =>
                              setMcqOptions((prev) => [
                                ...prev,
                                { id: `opt-${prev.length + 1}`, text: '' },
                              ])
                            }
                          >
                            + Add Option
                          </Button>
                        </div>

                        {mcqOptions.map((option, idx) => (
                          <div key={option.id} className="flex items-center gap-3">
                            <input
                              type="radio"
                              name="correct-option"
                              aria-label={`Mark ${option.id} as correct`}
                              checked={correctOptionId === option.id}
                              onChange={() => setCorrectOptionId(option.id)}
                              className="accent-cyan-400"
                            />
                            <input
                              type="text"
                              required
                              aria-label={`Option ${idx + 1} text`}
                              value={option.text}
                              onChange={(event) => {
                                const nextText = event.target.value;
                                setMcqOptions((prev) =>
                                  prev.map((item, i) =>
                                    i === idx ? { ...item, text: nextText } : item,
                                  ),
                                );
                              }}
                              placeholder={`Option ${idx + 1} text...`}
                              className={inputClassName}
                            />
                          </div>
                        ))}
                      </div>
                    )}

                    <div className="flex justify-end">
                      <Button type="submit" variant="primary" disabled={addingTask}>
                        {addingTask ? 'Adding Task...' : 'Add Task'}
                      </Button>
                    </div>
                  </form>
                </Card>
              )}
            </>
          )}
        </section>
      </div>

      <ConfirmDialog
        open={deleteConfirmOpen}
        title="Delete assessment?"
        description="This permanently deletes the assessment, its tasks, criteria, and any recorded attempts."
        confirmLabel="Delete Assessment"
        cancelLabel="Cancel"
        confirmVariant="danger"
        onCancel={() => setDeleteConfirmOpen(false)}
        onConfirm={() => void handleConfirmDelete()}
      />
    </div>
  );
}

import { useEffect, useRef, useState, useCallback } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { Button } from '../../../components/ui/Button';
import { Card } from '../../../components/ui/Card';
import { Skeleton } from '../../../components/ui/Skeleton';
import { AuthApiError } from '../../auth/authApi';
import {
  getEmployerPipeline,
  getEmployerPipelineDetail,
  updateCandidateStage,
  getPipelineHistory,
  getRecruiterNotes,
  createRecruiterNote,
  updateRecruiterNote,
  deleteRecruiterNote,
} from '../employersApi';
import type {
  EmployerPipelineRecord,
  EmployerPipelineSearchResponse,
  EmployerPipelineAuditRecord,
  EmployerRecruiterNoteRecord,
  HiringStage,
} from '../types';

const STAGES: Array<{ id: string; label: string }> = [
  { id: '', label: 'All Stages' },
  { id: 'SHORTLISTED', label: 'Shortlisted' },
  { id: 'SCREENING', label: 'Screening' },
  { id: 'INTERVIEW', label: 'Interview' },
  { id: 'OFFER', label: 'Offer' },
  { id: 'HIRED', label: 'Hired' },
  { id: 'REJECTED', label: 'Rejected' },
];

const STAGE_LABELS: Record<HiringStage, string> = {
  SHORTLISTED: 'Shortlisted',
  SCREENING: 'Screening',
  INTERVIEW: 'Interview',
  OFFER: 'Offer',
  HIRED: 'Hired (Terminal)',
  REJECTED: 'Rejected (Terminal)',
};

const ALLOWED_STAGE_TRANSITIONS: Record<HiringStage, HiringStage[]> = {
  SHORTLISTED: ['SCREENING', 'REJECTED'],
  SCREENING: ['INTERVIEW', 'REJECTED'],
  INTERVIEW: ['OFFER', 'REJECTED'],
  OFFER: ['HIRED', 'REJECTED'],
  HIRED: [],
  REJECTED: [],
};

function getStageBadgeColor(stage: HiringStage): string {
  switch (stage) {
    case 'HIRED':
      return 'bg-emerald-500/10 text-emerald-300 border-emerald-500/30';
    case 'OFFER':
      return 'bg-sky-500/10 text-sky-300 border-sky-500/30';
    case 'INTERVIEW':
      return 'bg-indigo-500/10 text-indigo-300 border-indigo-500/30';
    case 'SCREENING':
      return 'bg-amber-500/10 text-amber-300 border-amber-500/30';
    case 'REJECTED':
      return 'bg-rose-500/10 text-rose-300 border-rose-500/30';
    case 'SHORTLISTED':
    default:
      return 'bg-surface text-ink-secondary border-line-subtle';
  }
}

export function HiringPipelinePage() {
  const [searchParams, setSearchParams] = useSearchParams();
  const pageRaw = Number(searchParams.get('page'));
  const page = Number.isInteger(pageRaw) && pageRaw >= 1 ? pageRaw : 1;
  const stageFilter = searchParams.get('stage') || '';
  const searchFilter = searchParams.get('q') || '';

  const [data, setData] = useState<EmployerPipelineSearchResponse | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [reloadTick, setReloadTick] = useState(0);

  const [searchInput, setSearchInput] = useState(searchFilter);

  // Candidate detail / management drawer state
  const [selectedCandidateId, setSelectedCandidateId] = useState<string | null>(null);
  const [selectedPipelineRecord, setSelectedPipelineRecord] = useState<EmployerPipelineRecord | null>(null);
  const [auditHistory, setAuditHistory] = useState<EmployerPipelineAuditRecord[]>([]);
  const [recruiterNotes, setRecruiterNotes] = useState<EmployerRecruiterNoteRecord[]>([]);
  const [drawerLoading, setDrawerLoading] = useState(false);
  const [drawerError, setDrawerError] = useState<string | null>(null);

  // Stage update form state
  const [targetStage, setTargetStage] = useState<HiringStage>('SHORTLISTED');
  const [decisionReason, setDecisionReason] = useState('');
  const [stageUpdating, setStageUpdating] = useState(false);
  const [stageUpdateError, setStageUpdateError] = useState<string | null>(null);

  // Note form state
  const [newNoteContent, setNewNoteContent] = useState('');
  const [noteSubmitting, setNoteSubmitting] = useState(false);
  const [noteError, setNoteError] = useState<string | null>(null);
  const [editingNoteId, setEditingNoteId] = useState<string | null>(null);
  const [editingNoteContent, setEditingNoteContent] = useState('');

  const requestIdRef = useRef(0);
  const isMountedRef = useRef(true);

  useEffect(() => {
    isMountedRef.current = true;
    return () => {
      isMountedRef.current = false;
    };
  }, []);

  // Fetch pipeline list
  useEffect(() => {
    let active = true;
    const requestId = ++requestIdRef.current;

    const fetchPipeline = async () => {
      try {
        const response = await getEmployerPipeline({
          page,
          page_size: 10,
          stage: stageFilter || undefined,
          q: searchFilter || undefined,
        });
        if (!active || requestId !== requestIdRef.current) return;

        setData(response);
        setError(null);
        setLoading(false);
      } catch (err) {
        if (!active || requestId !== requestIdRef.current) return;
        setError(
          err instanceof AuthApiError ? err.message : 'Unable to load hiring pipeline data.',
        );
        setLoading(false);
      }
    };

    void fetchPipeline();

    return () => {
      active = false;
    };
  }, [page, stageFilter, searchFilter, reloadTick]);

  // Fetch selected candidate detail, history, and notes
  const loadCandidateDetail = useCallback(async (candidateId: string) => {
    setDrawerLoading(true);
    setDrawerError(null);
    try {
      const [detailRes, historyRes, notesRes] = await Promise.all([
        getEmployerPipelineDetail(candidateId),
        getPipelineHistory(candidateId),
        getRecruiterNotes(candidateId),
      ]);
      if (!isMountedRef.current) return;

      setSelectedPipelineRecord(detailRes);
      setTargetStage(detailRes.stage);
      setDecisionReason(detailRes.decision_reason || '');
      setAuditHistory(historyRes.results);
      setRecruiterNotes(notesRes.results);
      setDrawerLoading(false);
    } catch (err) {
      if (!isMountedRef.current) return;
      setDrawerError(
        err instanceof AuthApiError ? err.message : 'Unable to load candidate pipeline details.',
      );
      setDrawerLoading(false);
    }
  }, []);

  const openCandidateDrawer = (candidateId: string) => {
    setSelectedCandidateId(candidateId);
    setStageUpdateError(null);
    setNoteError(null);
    setNewNoteContent('');
    setEditingNoteId(null);
    setEditingNoteContent('');
    void loadCandidateDetail(candidateId);
  };

  const closeCandidateDrawer = () => {
    setSelectedCandidateId(null);
    setSelectedPipelineRecord(null);
    setAuditHistory([]);
    setRecruiterNotes([]);
    setDrawerError(null);
    setStageUpdateError(null);
    setNoteError(null);
    setNewNoteContent('');
    setEditingNoteId(null);
    setEditingNoteContent('');
  };

  const handleSearchSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const nextParams = new URLSearchParams(searchParams);
    if (searchInput.trim()) {
      nextParams.set('q', searchInput.trim());
    } else {
      nextParams.delete('q');
    }
    nextParams.delete('page');
    setSearchParams(nextParams);
  };

  const handleStageFilterChange = (newStage: string) => {
    const nextParams = new URLSearchParams(searchParams);
    if (newStage) {
      nextParams.set('stage', newStage);
    } else {
      nextParams.delete('stage');
    }
    nextParams.delete('page');
    setSearchParams(nextParams);
  };

  const handleUpdateStage = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedCandidateId || stageUpdating) return;

    setStageUpdating(true);
    setStageUpdateError(null);

    try {
      const updated = await updateCandidateStage(selectedCandidateId, {
        stage: targetStage,
        decision_reason: decisionReason.trim() || undefined,
      });
      if (!isMountedRef.current) return;

      setSelectedPipelineRecord(updated);
      setStageUpdating(false);
      setReloadTick((prev) => prev + 1);
      // Refresh history & detail
      await loadCandidateDetail(selectedCandidateId);
    } catch (err) {
      if (!isMountedRef.current) return;
      setStageUpdateError(
        err instanceof AuthApiError ? err.message : 'Failed to update hiring stage.',
      );
      setStageUpdating(false);
    }
  };

  const handleCreateNote = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedCandidateId || !newNoteContent.trim() || noteSubmitting) return;

    setNoteSubmitting(true);
    setNoteError(null);
    try {
      await createRecruiterNote(selectedCandidateId, newNoteContent.trim());
      if (!isMountedRef.current) return;
      setNewNoteContent('');
      const notesRes = await getRecruiterNotes(selectedCandidateId);
      if (!isMountedRef.current) return;
      setRecruiterNotes(notesRes.results);
      setReloadTick((prev) => prev + 1);
    } catch (err) {
      if (!isMountedRef.current) return;
      setNoteError(err instanceof AuthApiError ? err.message : 'Failed to add recruiter note.');
    } finally {
      if (isMountedRef.current) {
        setNoteSubmitting(false);
      }
    }
  };

  const handleUpdateNote = async (noteId: string) => {
    if (!selectedCandidateId || !editingNoteContent.trim()) return;
    setNoteError(null);
    try {
      await updateRecruiterNote(selectedCandidateId, noteId, editingNoteContent.trim());
      if (!isMountedRef.current) return;
      setEditingNoteId(null);
      setEditingNoteContent('');
      const notesRes = await getRecruiterNotes(selectedCandidateId);
      if (!isMountedRef.current) return;
      setRecruiterNotes(notesRes.results);
    } catch (err) {
      if (!isMountedRef.current) return;
      setNoteError(err instanceof AuthApiError ? err.message : 'Failed to update recruiter note.');
    }
  };

  const handleDeleteNote = async (noteId: string) => {
    if (!selectedCandidateId) return;
    setNoteError(null);
    try {
      await deleteRecruiterNote(selectedCandidateId, noteId);
      if (!isMountedRef.current) return;
      const notesRes = await getRecruiterNotes(selectedCandidateId);
      if (!isMountedRef.current) return;
      setRecruiterNotes(notesRes.results);
      setReloadTick((prev) => prev + 1);
    } catch (err) {
      if (!isMountedRef.current) return;
      setNoteError(err instanceof AuthApiError ? err.message : 'Failed to delete recruiter note.');
    }
  };

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <p className="font-mono text-xs tracking-widest text-accent-teal uppercase">
            Employer Workspace
          </p>
          <h1 className="mt-1 text-2xl font-bold tracking-tight text-ink-primary sm:text-3xl">
            Hiring Pipeline & Recruiter Notes
          </h1>
          <p className="mt-1.5 max-w-2xl text-sm leading-relaxed text-ink-secondary">
            Manage candidates through active hiring stages, record formal hiring decisions, maintain
            private recruiter notes, and review immutable stage history audit trails.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-3">
          {data && (
            <div className="rounded-xl border border-line-subtle bg-surface px-4 py-2.5 text-right font-mono text-xs">
              <span className="block text-ink-muted">Pipeline Records</span>
              <span className="text-base font-bold text-accent-bright">{data.count}</span>
            </div>
          )}
          <Link
            to="/employer/shortlist"
            className="inline-flex items-center rounded-[var(--radius-control)] border border-line-subtle bg-elevated px-4 py-2.5 text-sm font-semibold text-ink-primary transition hover:border-line-strong hover:bg-surface-hover"
          >
            View Shortlist
          </Link>
        </div>
      </div>

      {/* Filters & Search */}
      <Card className="p-4 sm:p-5">
        <div className="flex flex-wrap items-center justify-between gap-4">
          <div className="flex flex-wrap items-center gap-2">
            {STAGES.map((s) => {
              const active = stageFilter === s.id;
              return (
                <button
                  key={s.id}
                  onClick={() => handleStageFilterChange(s.id)}
                  className={`rounded-full px-3.5 py-1.5 text-xs font-medium transition ${
                    active
                      ? 'bg-accent-primary text-slate-950 font-semibold'
                      : 'border border-line-subtle bg-surface text-ink-secondary hover:border-line-strong hover:text-ink-primary'
                  }`}
                >
                  {s.label}
                </button>
              );
            })}
          </div>

          <form onSubmit={handleSearchSubmit} className="flex items-center gap-2 w-full sm:w-auto">
            <input
              type="text"
              value={searchInput}
              onChange={(e) => setSearchInput(e.target.value)}
              placeholder="Search candidates..."
              className="rounded-[var(--radius-control)] border border-line-subtle bg-surface px-3 py-1.5 text-sm text-ink-primary placeholder:text-ink-muted focus:border-accent-primary focus:outline-none w-full sm:w-64"
            />
            <Button type="submit" variant="secondary" size="sm">
              Search
            </Button>
          </form>
        </div>
      </Card>

      {/* Error State */}
      {error && (
        <Card className="border-status-danger/40 bg-status-danger/10 p-5" role="alert">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <p className="text-sm font-medium text-rose-200">{error}</p>
            <Button
              variant="secondary"
              size="sm"
              onClick={() => {
                setLoading(true);
                setError(null);
                setReloadTick((prev) => prev + 1);
              }}
            >
              Retry
            </Button>
          </div>
        </Card>
      )}

      {/* Loading State */}
      {loading ? (
        <div className="space-y-4" role="status" aria-label="Loading hiring pipeline">
          {[0, 1, 2].map((i) => (
            <Card key={i} className="p-5 space-y-3">
              <Skeleton className="h-6 w-1/3" />
              <Skeleton className="h-4 w-1/2" />
              <div className="flex justify-between">
                <Skeleton className="h-8 w-28" />
                <Skeleton className="h-8 w-36" />
              </div>
            </Card>
          ))}
        </div>
      ) : data && data.results.length > 0 ? (
        <div className="space-y-4">
          {data.results.map((record) => {
            const candidate = record.candidate_summary;
            if (!candidate) return null;
            return (
              <Card key={record.id} className="p-5 sm:p-6 transition hover:border-line-strong">
                <div className="flex flex-wrap items-start justify-between gap-4">
                  <div className="space-y-1">
                    <div className="flex flex-wrap items-center gap-2.5">
                      <h3 className="text-lg font-semibold text-ink-primary">
                        {candidate.first_name} {candidate.last_name}
                      </h3>
                      <span
                        className={`inline-flex items-center rounded-full border px-2.5 py-0.5 text-xs font-mono uppercase tracking-wider ${getStageBadgeColor(
                          record.stage,
                        )}`}
                      >
                        {record.stage}
                      </span>
                      {record.decision && (
                        <span className="inline-flex items-center rounded-full bg-accent-teal/10 border border-accent-teal/30 px-2.5 py-0.5 text-xs font-mono uppercase text-accent-teal">
                          Decision: {record.decision}
                        </span>
                      )}
                    </div>
                    <p className="text-sm text-ink-secondary">{candidate.headline || 'Talent Candidate'}</p>
                    <p className="text-xs text-ink-muted">
                      {candidate.location || 'Location not specified'} &bull; {candidate.verified_skills_count} verified skill{candidate.verified_skills_count === 1 ? '' : 's'} &bull; {record.notes_count || 0} recruiter note{record.notes_count === 1 ? '' : 's'}
                    </p>
                    {record.decision_reason && (
                      <p className="mt-2 text-xs italic text-ink-secondary rounded-lg bg-surface p-2.5 border border-line-subtle">
                        &ldquo;{record.decision_reason}&rdquo;
                      </p>
                    )}
                  </div>

                  <div className="flex flex-wrap items-center gap-2">
                    <Link
                      to={`/employer/candidates/${candidate.id}/passport`}
                      className="inline-flex items-center rounded-[var(--radius-control)] border border-line-subtle bg-elevated px-3.5 py-2 text-xs font-semibold text-ink-primary transition hover:border-line-strong hover:bg-surface-hover"
                    >
                      View Passport
                    </Link>
                    <Button
                      variant="primary"
                      size="sm"
                      onClick={() => openCandidateDrawer(candidate.id)}
                    >
                      Manage Stage & Notes
                    </Button>
                  </div>
                </div>
              </Card>
            );
          })}

          {/* Pagination */}
          <div className="flex flex-wrap items-center justify-between gap-3 pt-4 border-t border-line-subtle">
            <p className="text-xs text-ink-muted">
              Page {data.page} of {data.total_pages} ({data.count} pipeline record
              {data.count === 1 ? '' : 's'})
            </p>
            <div className="flex items-center gap-2">
              <Button
                variant="secondary"
                size="sm"
                disabled={data.page <= 1}
                onClick={() => {
                  const next = new URLSearchParams(searchParams);
                  next.set('page', String(page - 1));
                  setSearchParams(next);
                }}
              >
                Previous
              </Button>
              <Button
                variant="secondary"
                size="sm"
                disabled={data.page >= data.total_pages}
                onClick={() => {
                  const next = new URLSearchParams(searchParams);
                  next.set('page', String(page + 1));
                  setSearchParams(next);
                }}
              >
                Next
              </Button>
            </div>
          </div>
        </div>
      ) : (
        !error && (
          <Card className="p-8 text-center">
            <h3 className="text-base font-semibold text-ink-primary">No candidates in this pipeline stage</h3>
            <p className="mt-1 text-sm text-ink-secondary">
              Add candidates from Talent Discovery to your shortlist or pipeline to begin tracking their hiring lifecycle.
            </p>
            <div className="mt-5">
              <Link
                to="/employer/talent"
                className="inline-flex items-center rounded-[var(--radius-control)] bg-accent-primary px-4 py-2 text-sm font-semibold text-slate-950 transition hover:bg-accent-bright"
              >
                Open Talent Discovery
              </Link>
            </div>
          </Card>
        )
      )}

      {/* Candidate Pipeline Management Modal / Drawer */}
      {selectedCandidateId && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/80 p-4 backdrop-blur-sm overflow-y-auto">
          <Card className="w-full max-w-3xl max-h-[90vh] overflow-y-auto p-6 space-y-6 shadow-2xl border-line-strong bg-canvas">
            <div className="flex items-center justify-between border-b border-line-subtle pb-4">
              <div>
                <p className="font-mono text-xs uppercase text-accent-teal">Hiring Lifecycle Management</p>
                <h2 className="text-xl font-bold text-ink-primary">
                  {selectedPipelineRecord?.candidate_summary
                    ? `${selectedPipelineRecord.candidate_summary.first_name} ${selectedPipelineRecord.candidate_summary.last_name}`
                    : 'Candidate Pipeline'}
                </h2>
              </div>
              <button
                onClick={closeCandidateDrawer}
                className="rounded-lg p-1.5 text-ink-muted transition hover:bg-surface hover:text-ink-primary"
              >
                ✕ Close
              </button>
            </div>

            {drawerLoading ? (
              <div className="space-y-4 py-8" role="status">
                <Skeleton className="h-8 w-1/2" />
                <Skeleton className="h-24 w-full" />
                <Skeleton className="h-32 w-full" />
              </div>
            ) : drawerError ? (
              <p className="text-sm font-medium text-rose-300">{drawerError}</p>
            ) : selectedPipelineRecord ? (
              <div className="space-y-6">
                {/* Current Stage & Decision Form */}
                <form onSubmit={handleUpdateStage} className="space-y-4 rounded-xl border border-line-subtle bg-surface p-5">
                  <h3 className="text-sm font-semibold text-ink-primary">Update Stage & Decision</h3>

                  {selectedPipelineRecord.stage === 'HIRED' || selectedPipelineRecord.stage === 'REJECTED' ? (
                    <div className="rounded-lg bg-surface-hover p-4 border border-line-strong">
                      <p className="text-xs font-semibold text-accent-teal uppercase font-mono">Terminal State Reached</p>
                      <p className="mt-1 text-sm text-ink-primary">
                        This candidate has been marked as <strong className="uppercase">{selectedPipelineRecord.stage}</strong>. Terminal decisions cannot be changed.
                      </p>
                      {selectedPipelineRecord.decision_reason && (
                        <p className="mt-2 text-xs italic text-ink-secondary">
                          Reason: &ldquo;{selectedPipelineRecord.decision_reason}&rdquo;
                        </p>
                      )}
                    </div>
                  ) : (
                    <>
                      {stageUpdateError && (
                        <p role="alert" className="text-xs font-medium text-rose-300">
                          {stageUpdateError}
                        </p>
                      )}
                      <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                        <div>
                          <label
                            htmlFor="pipeline-stage-select"
                            className="block text-xs font-medium text-ink-secondary mb-1"
                          >
                            Hiring Stage
                          </label>
                          <select
                            id="pipeline-stage-select"
                            value={targetStage}
                            onChange={(e) => setTargetStage(e.target.value as HiringStage)}
                            className="w-full rounded-[var(--radius-control)] border border-line-subtle bg-elevated px-3 py-2 text-sm text-ink-primary focus:border-accent-primary focus:outline-none"
                          >
                            <option value={selectedPipelineRecord.stage}>
                              {STAGE_LABELS[selectedPipelineRecord.stage]} (Current)
                            </option>
                            {ALLOWED_STAGE_TRANSITIONS[selectedPipelineRecord.stage].map((nextStage) => (
                              <option key={nextStage} value={nextStage}>
                                {STAGE_LABELS[nextStage]}
                              </option>
                            ))}
                          </select>
                        </div>

                        <div>
                          <label
                            htmlFor="pipeline-decision-reason"
                            className="block text-xs font-medium text-ink-secondary mb-1"
                          >
                            Decision / Reason Note
                          </label>
                          <input
                            id="pipeline-decision-reason"
                            type="text"
                            value={decisionReason}
                            onChange={(e) => setDecisionReason(e.target.value)}
                            placeholder="e.g. Strong technical assessment performance"
                            className="w-full rounded-[var(--radius-control)] border border-line-subtle bg-elevated px-3 py-2 text-sm text-ink-primary placeholder:text-ink-muted focus:border-accent-primary focus:outline-none"
                          />
                        </div>
                      </div>

                      <div className="flex justify-end pt-2">
                        <Button type="submit" variant="primary" size="sm" disabled={stageUpdating}>
                          {stageUpdating ? 'Updating...' : 'Save Stage & Decision'}
                        </Button>
                      </div>
                    </>
                  )}
                </form>

                {/* Recruiter Notes Section */}
                <div className="space-y-4 rounded-xl border border-line-subtle bg-surface p-5">
                  <h3 className="text-sm font-semibold text-ink-primary">Private Recruiter Notes</h3>
                  <p className="text-xs text-ink-muted">
                    Notes are private to your recruiting account and never visible to candidates.
                  </p>

                  {noteError && (
                    <p role="alert" className="text-xs font-medium text-rose-300">
                      {noteError}
                    </p>
                  )}

                  <form onSubmit={handleCreateNote} className="space-y-3">
                    <textarea
                      aria-label="New private recruiter note"
                      rows={2}
                      value={newNoteContent}
                      onChange={(e) => setNewNoteContent(e.target.value)}
                      placeholder="Add a private recruiter note..."
                      className="w-full rounded-[var(--radius-control)] border border-line-subtle bg-elevated p-3 text-sm text-ink-primary placeholder:text-ink-muted focus:border-accent-primary focus:outline-none"
                    />
                    <div className="flex justify-end">
                      <Button type="submit" variant="secondary" size="sm" disabled={noteSubmitting || !newNoteContent.trim()}>
                        {noteSubmitting ? 'Adding...' : 'Add Note'}
                      </Button>
                    </div>
                  </form>

                  <div className="space-y-3 pt-2">
                    {recruiterNotes.length > 0 ? (
                      recruiterNotes.map((note) => (
                        <div key={note.id} className="rounded-lg border border-line-subtle bg-elevated p-4 space-y-2">
                          {editingNoteId === note.id ? (
                            <div className="space-y-2">
                              <textarea
                                aria-label="Edit private recruiter note"
                                rows={2}
                                value={editingNoteContent}
                                onChange={(e) => setEditingNoteContent(e.target.value)}
                                className="w-full rounded-[var(--radius-control)] border border-line-subtle bg-surface p-2.5 text-sm text-ink-primary focus:border-accent-primary focus:outline-none"
                              />
                              <div className="flex items-center gap-2 justify-end">
                                <Button
                                  variant="secondary"
                                  size="sm"
                                  onClick={() => setEditingNoteId(null)}
                                >
                                  Cancel
                                </Button>
                                <Button
                                  variant="primary"
                                  size="sm"
                                  disabled={!editingNoteContent.trim()}
                                  onClick={() => void handleUpdateNote(note.id)}
                                >
                                  Save
                                </Button>
                              </div>
                            </div>
                          ) : (
                            <>
                              <p className="text-sm text-ink-primary whitespace-pre-wrap">{note.content}</p>
                              <div className="flex items-center justify-between text-xs text-ink-muted pt-1">
                                <span>{new Date(note.created_at).toLocaleString()}</span>
                                <div className="flex items-center gap-2">
                                  <button
                                    onClick={() => {
                                      setEditingNoteId(note.id);
                                      setEditingNoteContent(note.content);
                                    }}
                                    className="hover:text-accent-bright transition"
                                  >
                                    Edit
                                  </button>
                                  <span>&bull;</span>
                                  <button
                                    onClick={() => void handleDeleteNote(note.id)}
                                    className="hover:text-rose-400 transition"
                                  >
                                    Delete
                                  </button>
                                </div>
                              </div>
                            </>
                          )}
                        </div>
                      ))
                    ) : (
                      <p className="text-xs text-ink-muted italic">No private recruiter notes recorded yet.</p>
                    )}
                  </div>
                </div>

                {/* Audit History Log */}
                <div className="space-y-3 rounded-xl border border-line-subtle bg-surface p-5">
                  <h3 className="text-sm font-semibold text-ink-primary">Stage History Audit Log</h3>
                  <div className="space-y-2">
                    {auditHistory.length > 0 ? (
                      auditHistory.map((audit) => (
                        <div key={audit.id} className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-line-subtle bg-elevated px-4 py-2.5 text-xs">
                          <div className="flex items-center gap-2">
                            <span className="font-mono text-ink-muted">
                              {audit.from_stage ? `${audit.from_stage} ➔` : 'Initial:'}
                            </span>
                            <span className="font-mono font-bold text-accent-bright uppercase">
                              {audit.to_stage}
                            </span>
                            {audit.decision_reason && (
                              <span className="text-ink-secondary italic truncate max-w-xs">
                                &ldquo;{audit.decision_reason}&rdquo;
                              </span>
                            )}
                          </div>
                          <span className="font-mono text-ink-muted">
                            {new Date(audit.recorded_at).toLocaleString()}
                          </span>
                        </div>
                      ))
                    ) : (
                      <p className="text-xs text-ink-muted italic">No audit history recorded.</p>
                    )}
                  </div>
                </div>
              </div>
            ) : null}
          </Card>
        </div>
      )}
    </div>
  );
}

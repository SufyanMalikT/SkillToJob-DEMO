import { useMemo } from 'react';
import { Link } from 'react-router-dom';
import { Badge } from '../../../components/ui/Badge';
import { Button } from '../../../components/ui/Button';
import { Card } from '../../../components/ui/Card';
import { Skeleton } from '../../../components/ui/Skeleton';
import {
  formatIntegrityReviewStatusLabel,
  getIntegrityReviewStatusBadgeVariant,
} from '../integrityFormatters';
import type {
  AdminAttemptIntegrityDetailResponse,
  AdminIntegrityClientEvent,
  AdminIntegrityEventMetadata,
  IntegrityCameraPolicy,
  IntegrityReviewStatus,
  IntegritySignalEventType,
} from '../types';

export interface AttemptIntegritySectionProps {
  attemptId: string;
  data: AdminAttemptIntegrityDetailResponse | null;
  loading: boolean;
  error: string | null;
  onRetry: () => void;
  fallbackCameraPolicy?: IntegrityCameraPolicy;
  fallbackReviewStatus?: IntegrityReviewStatus | null;
  fallbackReviewRequired?: boolean;
}

function formatDateTime(iso: string): string {
  const parsed = Date.parse(iso);
  if (Number.isNaN(parsed)) {
    return iso;
  }
  return new Date(parsed).toLocaleString(undefined, {
    dateStyle: 'medium',
    timeStyle: 'medium',
  });
}

function formatDurationMs(ms: number): string {
  if (!Number.isFinite(ms) || ms < 0) {
    return `${ms} ms`;
  }
  if (ms < 1000) {
    return `${Math.round(ms)} ms`;
  }
  const totalSeconds = Math.round(ms / 1000);
  if (totalSeconds < 60) {
    return `${(ms / 1000).toFixed(1)}s`;
  }
  const minutes = Math.floor(totalSeconds / 60);
  const seconds = totalSeconds % 60;
  return `${minutes}m ${seconds}s`;
}

function formatSignalEventLabel(eventType: IntegritySignalEventType): string {
  switch (eventType) {
    case 'TAB_HIDDEN':
      return 'Browser tab hidden';
    case 'TAB_VISIBLE':
      return 'Browser tab visible';
    case 'WINDOW_BLUR':
      return 'Browser window lost focus';
    case 'WINDOW_FOCUS':
      return 'Browser window regained focus';
    case 'FACE_NOT_DETECTED':
      return 'No face detected in camera frame';
    case 'MULTIPLE_FACES_DETECTED':
      return 'Multiple faces detected in camera frame';
    case 'FACE_DETECTED':
      return 'Single face detected in camera frame';
    case 'CAMERA_PERMISSION_DENIED':
      return 'Camera permission denied';
    case 'CAMERA_DISCONNECTED':
      return 'Camera disconnected';
  }
}

function formatClientEventMetadata(
  metadata: AdminIntegrityEventMetadata | undefined,
): Array<{ label: string; value: string }> {
  if (!metadata) {
    return [];
  }
  const items: Array<{ label: string; value: string }> = [];
  if (typeof metadata.duration_ms === 'number' && Number.isFinite(metadata.duration_ms)) {
    items.push({ label: 'Duration', value: formatDurationMs(metadata.duration_ms) });
  }
  if (typeof metadata.face_count === 'number' && Number.isFinite(metadata.face_count)) {
    items.push({ label: 'Face count', value: String(metadata.face_count) });
  }
  if (typeof metadata.confidence === 'number' && Number.isFinite(metadata.confidence)) {
    items.push({ label: 'Confidence', value: `${Math.round(metadata.confidence * 100)}%` });
  }
  if (typeof metadata.detector_backend === 'string' && metadata.detector_backend.trim()) {
    items.push({ label: 'Detector backend', value: metadata.detector_backend });
  }
  if (typeof metadata.reason === 'string' && metadata.reason.trim()) {
    items.push({ label: 'Reported reason', value: metadata.reason });
  }
  return items;
}

function sortEventsChronologically(
  events: AdminIntegrityClientEvent[],
): AdminIntegrityClientEvent[] {
  return [...events].sort((a, b) => {
    const timeA = Date.parse(a.recorded_at);
    const timeB = Date.parse(b.recorded_at);
    if (!Number.isNaN(timeA) && !Number.isNaN(timeB) && timeA !== timeB) {
      return timeA - timeB;
    }
    const isoCmp = a.recorded_at.localeCompare(b.recorded_at);
    if (isoCmp !== 0) {
      return isoCmp;
    }
    return a.id.localeCompare(b.id);
  });
}

export function AttemptIntegritySection({
  attemptId,
  data,
  loading,
  error,
  onRetry,
  fallbackCameraPolicy,
  fallbackReviewStatus,
  fallbackReviewRequired,
}: AttemptIntegritySectionProps) {
  const events = data?.events;
  const sortedEvents = useMemo(
    () => (events ? sortEventsChronologically(events) : []),
    [events],
  );

  const cameraPolicy = data?.camera_policy ?? fallbackCameraPolicy ?? null;
  const reviewStatus = data ? data.review_status : (fallbackReviewStatus ?? null);
  const reviewRequired = data ? data.integrity_review_required : Boolean(fallbackReviewRequired);

  const byType = data?.event_counts.by_type;
  const tabHiddenCount = byType?.TAB_HIDDEN ?? 0;
  const tabVisibleCount = byType?.TAB_VISIBLE ?? 0;
  const windowBlurCount = byType?.WINDOW_BLUR ?? 0;
  const windowFocusCount = byType?.WINDOW_FOCUS ?? 0;
  const focusBlurTotal = windowBlurCount + windowFocusCount;
  const cameraEventsCount = data?.event_counts.by_category.CAMERA ?? 0;
  const browserEventsCount = data?.event_counts.by_category.BROWSER ?? 0;
  const totalEventsCount = data?.event_counts.total ?? 0;

  const cameraSummary = data?.camera_interruption_summary;
  const cameraIntelligence = data?.camera_intelligence_summary;
  const hasCameraInterruption = Boolean(
    cameraSummary &&
      (cameraSummary.disconnect_count > 0 ||
        cameraSummary.permission_denied_count > 0 ||
        cameraSummary.first_interrupted_at),
  );
  const hasCameraIntelligence = Boolean(
    cameraIntelligence &&
      (cameraIntelligence.face_absence.observation_count > 0 ||
        cameraIntelligence.multiple_faces.observation_count > 0 ||
        cameraIntelligence.detected_patterns.length > 0),
  );

  const showReviewWorkspaceLink = Boolean(
    data && (data.review || data.integrity_review_required || sortedEvents.length > 0),
  );

  return (
    <Card className="p-4 sm:p-5" aria-labelledby="attempt-integrity-heading">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <h3
            id="attempt-integrity-heading"
            className="font-mono text-xs tracking-wider text-ink-muted uppercase"
          >
            Assessment Integrity
          </h3>
          <p className="mt-1 text-xs text-ink-secondary">
            Client-reported monitoring observations for review context. Observations alone do not
            prove misconduct or change scores.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {cameraPolicy && (
            <Badge variant={cameraPolicy === 'REQUIRED' ? 'accent' : 'neutral'}>
              {cameraPolicy === 'REQUIRED' ? 'Camera Required' : 'Camera Optional'}
            </Badge>
          )}
          {reviewStatus ? (
            <Badge variant={getIntegrityReviewStatusBadgeVariant(reviewStatus)}>
              {formatIntegrityReviewStatusLabel(reviewStatus)}
            </Badge>
          ) : reviewRequired ? (
            <Badge variant="self-reported">Review Required</Badge>
          ) : (
            <Badge variant="neutral">No Review Required</Badge>
          )}
        </div>
      </div>

      {loading ? (
        <div
          className="mt-4 space-y-3"
          role="status"
          aria-label="Loading integrity observations"
        >
          <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
            {[0, 1, 2, 3].map((i) => (
              <Skeleton key={i} className="h-16 w-full" />
            ))}
          </div>
          <Skeleton className="h-20 w-full" />
        </div>
      ) : error ? (
        <div
          role="alert"
          className="mt-4 flex flex-wrap items-center justify-between gap-3 rounded-[var(--radius-control)] border border-status-danger/40 bg-status-danger/10 p-4"
        >
          <p className="text-xs font-medium text-rose-200">{error}</p>
          <Button variant="secondary" size="sm" onClick={onRetry}>
            Retry Integrity
          </Button>
        </div>
      ) : (
        data && (
          <div className="mt-4 space-y-4">
            {/* Summary Counts */}
            <div
              className="grid grid-cols-2 gap-3 sm:grid-cols-4"
              aria-label="Integrity observation counts"
            >
              <div className="rounded-[var(--radius-control)] border border-line-subtle bg-canvas/50 p-3">
                <span className="block font-mono text-[11px] text-ink-muted">Tab Switches</span>
                <span className="mt-1 block font-mono text-lg font-bold text-ink-primary tabular-nums">
                  {tabHiddenCount}
                </span>
                <span className="mt-0.5 block font-mono text-[11px] text-ink-muted">
                  {tabHiddenCount} hidden · {tabVisibleCount} visible
                </span>
              </div>

              <div className="rounded-[var(--radius-control)] border border-line-subtle bg-canvas/50 p-3">
                <span className="block font-mono text-[11px] text-ink-muted">
                  Focus / Blur Events
                </span>
                <span className="mt-1 block font-mono text-lg font-bold text-ink-primary tabular-nums">
                  {focusBlurTotal}
                </span>
                <span className="mt-0.5 block font-mono text-[11px] text-ink-muted">
                  {windowBlurCount} blur · {windowFocusCount} focus
                </span>
              </div>

              <div className="rounded-[var(--radius-control)] border border-line-subtle bg-canvas/50 p-3">
                <span className="block font-mono text-[11px] text-ink-muted">
                  Camera Observations
                </span>
                <span className="mt-1 block font-mono text-lg font-bold text-ink-primary tabular-nums">
                  {cameraEventsCount}
                </span>
                <span className="mt-0.5 block font-mono text-[11px] text-ink-muted">
                  {cameraPolicy === 'REQUIRED'
                    ? 'Required policy'
                    : cameraEventsCount > 0
                      ? 'Optional policy'
                      : 'None recorded'}
                </span>
              </div>

              <div className="rounded-[var(--radius-control)] border border-line-subtle bg-canvas/50 p-3">
                <span className="block font-mono text-[11px] text-ink-muted">
                  Total Observations
                </span>
                <span className="mt-1 block font-mono text-lg font-bold text-ink-primary tabular-nums">
                  {totalEventsCount}
                </span>
                <span className="mt-0.5 block font-mono text-[11px] text-ink-muted">
                  {browserEventsCount} browser · {cameraEventsCount} camera
                </span>
              </div>
            </div>

            {/* Camera Interruption Summary (when applicable) */}
            {hasCameraInterruption && cameraSummary && (
              <div className="rounded-[var(--radius-control)] border border-amber-400/30 bg-amber-500/10 p-3 text-xs">
                <p className="font-semibold text-amber-200">Camera interruption summary</p>
                <div className="mt-1.5 flex flex-wrap gap-x-4 gap-y-1 text-ink-secondary">
                  <span>
                    Disconnects:{' '}
                    <span className="font-mono font-semibold text-ink-primary tabular-nums">
                      {cameraSummary.disconnect_count}
                    </span>
                  </span>
                  <span>
                    Permission denied:{' '}
                    <span className="font-mono font-semibold text-ink-primary tabular-nums">
                      {cameraSummary.permission_denied_count}
                    </span>
                  </span>
                  {cameraSummary.first_interrupted_at && (
                    <span>
                      First interrupted:{' '}
                      <span className="font-medium text-ink-primary">
                        {formatDateTime(cameraSummary.first_interrupted_at)}
                      </span>
                    </span>
                  )}
                  {cameraSummary.latest_interrupted_at &&
                    cameraSummary.latest_interrupted_at !==
                      cameraSummary.first_interrupted_at && (
                      <span>
                        Latest:{' '}
                        <span className="font-medium text-ink-primary">
                          {formatDateTime(cameraSummary.latest_interrupted_at)}
                        </span>
                      </span>
                    )}
                </div>
              </div>
            )}

            {hasCameraIntelligence && cameraIntelligence && (
              <div className="rounded-[var(--radius-control)] border border-line-subtle bg-canvas/50 p-3 text-xs">
                <p className="font-semibold text-ink-primary">Camera pattern intelligence</p>
                <div className="mt-1.5 flex flex-wrap gap-x-4 gap-y-1 text-ink-secondary">
                  {cameraIntelligence.face_absence.observation_count > 0 && (
                    <span>
                      Face absence:{' '}
                      <span className="font-mono font-semibold text-ink-primary tabular-nums">
                        {cameraIntelligence.face_absence.observation_count} obs (
                        {cameraIntelligence.face_absence.measured_duration_ms !== null
                          ? formatDurationMs(cameraIntelligence.face_absence.measured_duration_ms)
                          : 'Unknown duration'}
                        {cameraIntelligence.face_absence.recovered ? ' · Recovered' : ''})
                      </span>
                    </span>
                  )}
                  {cameraIntelligence.multiple_faces.observation_count > 0 && (
                    <span>
                      Multiple faces:{' '}
                      <span className="font-mono font-semibold text-ink-primary tabular-nums">
                        {cameraIntelligence.multiple_faces.observation_count} obs (
                        {cameraIntelligence.multiple_faces.measured_duration_ms !== null
                          ? formatDurationMs(
                              cameraIntelligence.multiple_faces.measured_duration_ms,
                            )
                          : 'Unknown duration'}
                        {cameraIntelligence.multiple_faces.recovered ? ' · Recovered' : ''})
                      </span>
                    </span>
                  )}
                </div>
                {cameraIntelligence.trigger_reason && (
                  <p className="mt-1.5 text-ink-secondary">{cameraIntelligence.trigger_reason}</p>
                )}
              </div>
            )}

            {/* Chronological Event Timeline */}
            <div>
              <div className="flex flex-wrap items-center justify-between gap-2">
                <h4 className="font-mono text-[11px] tracking-wider text-ink-muted uppercase">
                  Event Timeline (Chronological)
                </h4>
                <span className="font-mono text-[11px] text-ink-muted tabular-nums">
                  {sortedEvents.length} event{sortedEvents.length === 1 ? '' : 's'}
                </span>
              </div>

              {sortedEvents.length === 0 ? (
                <div className="mt-2 rounded-[var(--radius-control)] border border-line-subtle bg-canvas/40 p-4 text-center">
                  <p className="text-sm font-medium text-ink-primary">
                    No integrity observations were recorded for this attempt.
                  </p>
                  <p className="mt-1 text-xs text-ink-muted">
                    No tab switches, window focus changes, or camera events were received from the
                    client during this session.
                  </p>
                </div>
              ) : (
                <ol
                  className="mt-2 max-h-72 space-y-2 overflow-y-auto pr-1"
                  aria-label="Integrity event timeline"
                >
                  {sortedEvents.map((event) => {
                    const metadataItems = formatClientEventMetadata(event.metadata);
                    return (
                      <li
                        key={event.id}
                        className="rounded-[var(--radius-control)] border border-line-subtle bg-canvas/50 p-3 text-xs"
                      >
                        <div className="flex flex-wrap items-start justify-between gap-2">
                          <div className="space-y-1">
                            <div className="flex flex-wrap items-center gap-2">
                              <span className="font-semibold text-ink-primary">
                                {formatSignalEventLabel(event.event_type)}
                              </span>
                              <span className="font-mono text-[11px] text-ink-muted">
                                {event.event_type}
                              </span>
                            </div>
                            <div className="flex flex-wrap items-center gap-1.5">
                              <Badge variant={event.category === 'CAMERA' ? 'accent' : 'evidence'}>
                                {event.category}
                              </Badge>
                              <Badge variant="neutral">{event.trust_level}</Badge>
                            </div>
                          </div>

                          <time
                            dateTime={event.recorded_at}
                            className="shrink-0 font-mono text-[11px] text-ink-secondary tabular-nums"
                          >
                            {formatDateTime(event.recorded_at)}
                          </time>
                        </div>

                        {metadataItems.length > 0 && (
                          <dl className="mt-2 flex flex-wrap gap-x-4 gap-y-1 border-t border-line-subtle pt-2 text-[11px]">
                            {metadataItems.map((item) => (
                              <div key={item.label} className="flex items-center gap-1">
                                <dt className="text-ink-muted">{item.label}:</dt>
                                <dd className="font-mono font-medium text-ink-primary">
                                  {item.value}
                                </dd>
                              </div>
                            ))}
                          </dl>
                        )}
                      </li>
                    );
                  })}
                </ol>
              )}
            </div>

            {showReviewWorkspaceLink && (
              <div className="border-t border-line-subtle pt-3">
                <Link
                  to={`/admin/integrity-reviews/${encodeURIComponent(attemptId)}`}
                  className="inline-flex items-center text-xs font-semibold text-accent-bright hover:underline"
                >
                  Open in Integrity Review Workspace &rarr;
                </Link>
              </div>
            )}
          </div>
        )
      )}
    </Card>
  );
}

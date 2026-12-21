import type { RefObject } from 'react';
import { Badge } from '../../../components/ui/Badge';
import { Button } from '../../../components/ui/Button';
import { buttonClassNames } from '../../../components/ui/buttonStyles';
import { Card } from '../../../components/ui/Card';
import type {
  CameraDiagnosticCode,
  CameraMonitorStatus,
  FacePresenceCondition,
} from '../hooks/useCameraIntegrityMonitor';
import type { ScreenMonitoringSummary } from '../hooks/useScreenIntegrityMonitor';
import {
  getCameraActionLabel,
  getCameraBadgePresentation,
} from '../integrity/cameraDiagnostics';
import type { CameraPolicy } from '../types';

interface IntegrityMonitorPanelProps {
  monitoringActive: boolean;
  cameraPolicy?: CameraPolicy;
  screenMonitor: ScreenMonitoringSummary;
  cameraStatus: CameraMonitorStatus;
  cameraDiagnosticCode?: CameraDiagnosticCode | null;
  cameraFaceCondition: FacePresenceCondition;
  cameraStatusDetail: string | null;
  cameraVideoRef: RefObject<HTMLVideoElement | null>;
  onStartCamera: () => Promise<void>;
  onStopCamera: () => void;
}

function describeFaceCondition(condition: FacePresenceCondition): string {
  if (condition === 'ONE') {
    return '1 face detected';
  }
  if (condition === 'NONE') {
    return 'No face detected';
  }
  if (condition === 'MULTIPLE') {
    return 'Multiple faces detected';
  }
  return 'Checking local feed...';
}

export function IntegrityMonitorPanel({
  monitoringActive,
  cameraPolicy = 'OPTIONAL',
  screenMonitor,
  cameraStatus,
  cameraDiagnosticCode = null,
  cameraFaceCondition,
  cameraStatusDetail,
  cameraVideoRef,
  onStartCamera,
  onStopCamera,
}: IntegrityMonitorPanelProps) {
  const isRequired = cameraPolicy === 'REQUIRED';
  const cameraBadge = getCameraBadgePresentation(cameraStatus, cameraDiagnosticCode, {
    context: 'panel',
    isRequired,
  });

  const actionLabel = getCameraActionLabel(cameraStatus, cameraDiagnosticCode);
  const newTabHref = typeof window !== 'undefined' ? window.location.href : undefined;

  return (
    <Card className="p-4" aria-label="Assessment integrity monitoring">
      <div className="flex items-center justify-between gap-2 border-b border-line-subtle pb-3">
        <h2 className="font-mono text-xs font-semibold tracking-wider text-ink-muted uppercase">
          Integrity Monitoring
        </h2>
        <Badge variant={monitoringActive ? 'accent' : 'neutral'}>
          {monitoringActive ? 'Observing' : 'Stopped'}
        </Badge>
      </div>

      <div className="mt-3 space-y-3 text-xs">
        <div className="rounded-[var(--radius-control)] border border-line-subtle bg-subtle p-3">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <span className="font-semibold text-ink-primary">Screen Monitoring</span>
            <Badge variant={screenMonitor.status === 'active' ? 'evidence' : 'neutral'}>
              {screenMonitor.status === 'active' ? 'Active' : 'Stopped'}
            </Badge>
          </div>
          <p className="mt-1.5 leading-relaxed text-ink-secondary">
            {screenMonitor.status === 'active'
              ? 'Tab visibility and window focus changes are recorded as observational events while this attempt is active.'
              : 'Screen monitoring stopped when this attempt ended.'}
          </p>
          {screenMonitor.interruptionCount > 0 && (
            <div className="mt-1.5 space-y-0.5 font-mono text-[11px] text-ink-muted tabular-nums">
              <p>
                {screenMonitor.interruptionCount} focus/visibility interruption
                {screenMonitor.interruptionCount === 1 ? '' : 's'} detected locally
              </p>
              {(screenMonitor.recordedCount !== undefined ||
                (screenMonitor.failedCount ?? 0) > 0) && (
                <p>
                  {screenMonitor.recordedCount ?? 0} recorded
                  {(screenMonitor.failedCount ?? 0) > 0
                    ? ` · ${screenMonitor.failedCount} failed to record`
                    : ''}
                </p>
              )}
            </div>
          )}
        </div>

        <div className="rounded-[var(--radius-control)] border border-line-subtle bg-subtle p-3">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <span className="font-semibold text-ink-primary">Camera Face Detection</span>
            <Badge variant={monitoringActive ? cameraBadge.variant : 'neutral'}>
              {monitoringActive ? cameraBadge.label : 'Stopped'}
            </Badge>
          </div>

          <p className="mt-1.5 leading-relaxed text-ink-secondary">
            {isRequired
              ? 'Required browser-side detection checks only whether zero, one, or multiple faces are visible. No images, video, or biometric identity data are uploaded or stored.'
              : 'Optional browser-side detection checks only whether zero, one, or multiple faces are visible. No images, video, or biometric identity data are uploaded or stored.'}
          </p>

          <video
            ref={cameraVideoRef}
            muted
            playsInline
            aria-label="Local camera face detection preview"
            className={
              monitoringActive && cameraStatus === 'active'
                ? 'mt-3 h-28 w-full rounded-[var(--radius-control)] border border-line-subtle bg-canvas object-cover'
                : 'hidden'
            }
          />

          {monitoringActive && cameraStatus === 'active' && (
            <p className="mt-2 font-mono text-[11px] font-medium text-ink-primary">
              Local status: {describeFaceCondition(cameraFaceCondition)}
            </p>
          )}

          {monitoringActive && cameraStatusDetail && (
            <p
              role={
                cameraStatus === 'denied' ||
                cameraStatus === 'disconnected' ||
                cameraStatus === 'unavailable'
                  ? 'status'
                  : undefined
              }
              className="mt-2 leading-relaxed text-ink-secondary"
            >
              {cameraStatusDetail}
            </p>
          )}

          {monitoringActive && (
            <div className="mt-3 flex flex-wrap gap-2">
              {cameraStatus === 'active' ? (
                isRequired ? (
                  <p className="font-mono text-[11px] text-ink-muted">
                    Required camera monitoring stays active until submission.
                  </p>
                ) : (
                  <Button variant="secondary" size="sm" onClick={() => onStopCamera()}>
                    Stop Camera Monitoring
                  </Button>
                )
              ) : cameraStatus === 'unavailable' &&
                !isRequired &&
                cameraDiagnosticCode === 'CAMERA_UNAVAILABLE' ? null : (
                <>
                  <Button
                    variant="secondary"
                    size="sm"
                    disabled={cameraStatus === 'requesting'}
                    onClick={() => void onStartCamera()}
                  >
                    {actionLabel}
                  </Button>
                  {cameraDiagnosticCode === 'IFRAME_POLICY_BLOCKED' && newTabHref && (
                    <a
                      href={newTabHref}
                      target="_blank"
                      rel="noopener noreferrer"
                      className={buttonClassNames({ variant: 'primary', size: 'sm' })}
                    >
                      Open in New Tab
                    </a>
                  )}
                </>
              )}
            </div>
          )}
        </div>
      </div>
    </Card>
  );
}

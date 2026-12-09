import type { BadgeVariant } from '../../../components/ui/Badge';
import type { CameraMonitorStatus } from '../hooks/useCameraIntegrityMonitor';

export type CameraDiagnosticCode =
  | 'IFRAME_POLICY_BLOCKED'
  | 'PERMISSION_DENIED'
  | 'CAMERA_UNAVAILABLE'
  | 'CAMERA_BUSY'
  | 'CAMERA_INITIALIZATION_FAILED'
  | 'DETECTOR_INITIALIZATION_FAILED';

export type CameraPermissionQueryState = PermissionState | 'unsupported' | 'unknown';

export interface CameraEnvironmentDiagnostics {
  isSecureContext: boolean | null;
  isEmbedded: boolean | null;
  cameraPolicyAllowed: boolean | null;
  permissionQueryState: CameraPermissionQueryState;
}

export interface CameraDiagnosticsInfo extends CameraEnvironmentDiagnostics {
  code: CameraDiagnosticCode;
  errorName: string | null;
  sanitizedMessage: string | null;
}

export const CAMERA_DIAGNOSTIC_MESSAGES: Record<CameraDiagnosticCode, string> = {
  IFRAME_POLICY_BLOCKED:
    'Camera access is blocked in this embedded preview. Open SkillToJob in a separate browser tab and try again.',
  PERMISSION_DENIED:
    'Camera access was denied by your browser or operating system. Check camera permissions and try again.',
  CAMERA_BUSY:
    'The camera could not be accessed. Close other applications using your camera and retry.',
  CAMERA_UNAVAILABLE: 'No compatible camera is currently available.',
  CAMERA_INITIALIZATION_FAILED: 'Camera initialization failed. Please retry.',
  DETECTOR_INITIALIZATION_FAILED:
    'The camera started, but face detection could not initialize. Check your connection and retry.',
};

interface DocumentWithPermissionsPolicy extends Document {
  permissionsPolicy?: {
    allowsFeature?: (feature: string, origin?: string) => boolean;
  };
  featurePolicy?: {
    allowsFeature?: (feature: string, origin?: string) => boolean;
  };
}

export function readIsSecureContext(): boolean | null {
  if (typeof window === 'undefined') {
    return null;
  }
  return typeof window.isSecureContext === 'boolean' ? window.isSecureContext : null;
}

export function readIsEmbedded(): boolean | null {
  if (typeof window === 'undefined') {
    return null;
  }
  try {
    return window.self !== window.top;
  } catch {
    // Cross-origin frame access restriction implies an embedded frame.
    return true;
  }
}

export function readCameraPolicyAllowed(): boolean | null {
  if (typeof document === 'undefined') {
    return null;
  }
  const doc = document as DocumentWithPermissionsPolicy;
  try {
    if (typeof doc.permissionsPolicy?.allowsFeature === 'function') {
      const allowed = doc.permissionsPolicy.allowsFeature('camera');
      return typeof allowed === 'boolean' ? allowed : null;
    }
    if (typeof doc.featurePolicy?.allowsFeature === 'function') {
      const allowed = doc.featurePolicy.allowsFeature('camera');
      return typeof allowed === 'boolean' ? allowed : null;
    }
  } catch {
    return null;
  }
  return null;
}

export async function queryCameraPermissionState(): Promise<CameraPermissionQueryState> {
  if (
    typeof navigator === 'undefined' ||
    !navigator.permissions ||
    typeof navigator.permissions.query !== 'function'
  ) {
    return 'unsupported';
  }
  try {
    const result = await navigator.permissions.query({
      name: 'camera' as PermissionName,
    });
    if (
      result &&
      (result.state === 'granted' || result.state === 'denied' || result.state === 'prompt')
    ) {
      return result.state;
    }
    return 'unknown';
  } catch {
    return 'unsupported';
  }
}

export async function probeCameraEnvironment(): Promise<CameraEnvironmentDiagnostics> {
  const isSecureContext = readIsSecureContext();
  const isEmbedded = readIsEmbedded();
  const cameraPolicyAllowed = readCameraPolicyAllowed();
  const permissionQueryState = await queryCameraPermissionState();

  return {
    isSecureContext,
    isEmbedded,
    cameraPolicyAllowed,
    permissionQueryState,
  };
}

export function extractErrorName(err: unknown): string | null {
  if (!err || typeof err !== 'object') {
    return null;
  }
  if ('name' in err && typeof err.name === 'string') {
    const trimmed = err.name.trim();
    return trimmed ? trimmed.slice(0, 80) : null;
  }
  return null;
}

export function sanitizeDiagnosticErrorMessage(err: unknown): string | null {
  let rawMessage: string | null = null;
  if (typeof err === 'string') {
    rawMessage = err;
  } else if (err && typeof err === 'object' && 'message' in err && typeof err.message === 'string') {
    rawMessage = err.message;
  }
  if (!rawMessage) {
    return null;
  }

  let sanitized = '';
  for (let i = 0; i < rawMessage.length; i += 1) {
    const code = rawMessage.charCodeAt(i);
    sanitized += code < 32 || code === 127 ? ' ' : rawMessage[i];
  }

  sanitized = sanitized
    .replace(/data:[^\s]+/gi, '[redacted-data]')
    .replace(/;base64,[a-z0-9+/=]+/gi, '[redacted-binary]')
    .replace(/https?:\/\/\S+/gi, '[redacted-url]')
    .replace(/\b[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}\b/gi, '[redacted-id]')
    .replace(/\b[0-9a-f]{16,}\b/gi, '[redacted-id]')
    .replace(/\s+/g, ' ')
    .trim();

  if (!sanitized) {
    return null;
  }
  return sanitized.length > 160 ? `${sanitized.slice(0, 157)}...` : sanitized;
}

const PERMISSION_ERROR_NAMES = new Set(['NotAllowedError', 'PermissionDeniedError']);
const BUSY_ERROR_NAMES = new Set(['NotReadableError', 'TrackStartError']);
const UNAVAILABLE_ERROR_NAMES = new Set([
  'NotFoundError',
  'DevicesNotFoundError',
  'OverconstrainedError',
  'ConstraintNotSatisfiedError',
]);

export function classifyCameraMediaError(
  err: unknown,
  env: CameraEnvironmentDiagnostics,
): CameraDiagnosticCode {
  const errorName = extractErrorName(err);
  const sanitizedMessage = sanitizeDiagnosticErrorMessage(err);

  if (errorName && PERMISSION_ERROR_NAMES.has(errorName)) {
    if (env.isEmbedded === true && env.cameraPolicyAllowed === false) {
      return 'IFRAME_POLICY_BLOCKED';
    }
    if (env.permissionQueryState === 'denied') {
      return 'PERMISSION_DENIED';
    }
    if (
      env.isEmbedded === false &&
      sanitizedMessage &&
      sanitizedMessage.toLowerCase().includes('by system')
    ) {
      return 'PERMISSION_DENIED';
    }
    // NotAllowedError alone (without confirmed iframe block or denied permission state)
    // does not prove the candidate denied permission.
    return 'CAMERA_INITIALIZATION_FAILED';
  }

  if (errorName && BUSY_ERROR_NAMES.has(errorName)) {
    return 'CAMERA_BUSY';
  }

  if (errorName && UNAVAILABLE_ERROR_NAMES.has(errorName)) {
    return 'CAMERA_UNAVAILABLE';
  }

  return 'CAMERA_INITIALIZATION_FAILED';
}

export function buildCameraDiagnosticFailure(
  code: CameraDiagnosticCode,
  env: CameraEnvironmentDiagnostics,
  err?: unknown,
): CameraDiagnosticsInfo {
  return {
    code,
    errorName: extractErrorName(err),
    sanitizedMessage: sanitizeDiagnosticErrorMessage(err),
    isSecureContext: env.isSecureContext,
    isEmbedded: env.isEmbedded,
    cameraPolicyAllowed: env.cameraPolicyAllowed,
    permissionQueryState: env.permissionQueryState,
  };
}

export function getCameraBadgePresentation(
  status: CameraMonitorStatus,
  diagnosticCode: CameraDiagnosticCode | null,
  options: {
    context: 'preflight' | 'gate' | 'panel';
    isRequired?: boolean;
  },
): { label: string; variant: BadgeVariant } {
  const { context, isRequired = false } = options;

  if (status === 'active') {
    return context === 'preflight'
      ? { label: 'Camera Ready', variant: 'verified' }
      : { label: 'Camera Active', variant: 'evidence' };
  }

  if (status === 'requesting') {
    return { label: 'Requesting Permission', variant: 'accent' };
  }

  if (status === 'disconnected') {
    return { label: 'Disconnected', variant: 'danger' };
  }

  if (status === 'off') {
    if (context === 'gate') {
      return { label: 'Camera Required', variant: 'self-reported' };
    }
    if (isRequired) {
      return { label: 'Required', variant: 'self-reported' };
    }
    return { label: 'Off (Optional)', variant: 'neutral' };
  }

  switch (diagnosticCode) {
    case 'IFRAME_POLICY_BLOCKED':
      return { label: 'Blocked in Preview', variant: 'self-reported' };
    case 'PERMISSION_DENIED':
      return { label: 'Permission Denied', variant: 'self-reported' };
    case 'CAMERA_BUSY':
      return { label: 'Camera Busy', variant: 'self-reported' };
    case 'DETECTOR_INITIALIZATION_FAILED':
      return { label: 'Detection Unavailable', variant: 'danger' };
    case 'CAMERA_INITIALIZATION_FAILED':
      return { label: 'Initialization Failed', variant: 'danger' };
    case 'CAMERA_UNAVAILABLE':
      return { label: 'Unavailable', variant: context === 'panel' ? 'neutral' : 'danger' };
    default:
      if (status === 'denied') {
        return { label: 'Permission Denied', variant: 'self-reported' };
      }
      return { label: 'Unavailable', variant: context === 'panel' ? 'neutral' : 'danger' };
  }
}

export function getCameraActionLabel(
  status: CameraMonitorStatus,
  diagnosticCode: CameraDiagnosticCode | null,
): string {
  if (status === 'requesting') {
    return 'Requesting Camera...';
  }
  if (status === 'disconnected') {
    return 'Reconnect Camera';
  }
  if (status === 'denied' || diagnosticCode === 'PERMISSION_DENIED') {
    return 'Retry Camera Permission';
  }
  if (status === 'unavailable') {
    return 'Retry Camera Check';
  }
  return 'Enable Camera Monitoring';
}

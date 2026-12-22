export interface FaceDetectionResult {
  faceCount: number;
  confidence: number | null;
  backend: 'mediapipe' | 'native';
}

export interface FaceDetectorInstance {
  backend: 'mediapipe' | 'native';
  detect: (video: HTMLVideoElement) => Promise<FaceDetectionResult>;
  close: () => void;
}

export type FaceDetectorFactory = () => Promise<FaceDetectorInstance>;

interface NativeDetectedFace {
  boundingBox?: DOMRectReadOnly;
}

interface NativeFaceDetectorConstructor {
  new (options?: { fastMode?: boolean; maxDetectedFaces?: number }): {
    detect: (image: HTMLVideoElement) => Promise<NativeDetectedFace[]>;
  };
}

const MEDIAPIPE_WASM_URL =
  'https://cdn.jsdelivr.net/npm/@mediapipe/tasks-vision@1.3.0/wasm';
const BLAZEFACE_MODEL_URL =
  'https://storage.googleapis.com/mediapipe-models/face_detector/blaze_face_short_range/float16/1/blaze_face_short_range.tflite';

function getNativeFaceDetector(): NativeFaceDetectorConstructor | null {
  if (typeof window === 'undefined') {
    return null;
  }
  const candidate = (window as unknown as { FaceDetector?: NativeFaceDetectorConstructor })
    .FaceDetector;
  return typeof candidate === 'function' ? candidate : null;
}

export function isCameraMediaSupported(): boolean {
  return (
    typeof navigator !== 'undefined' &&
    Boolean(navigator.mediaDevices) &&
    typeof navigator.mediaDevices.getUserMedia === 'function'
  );
}

const MEDIAPIPE_INIT_TIMEOUT_MS = 10_000;

function withTimeout<T>(promise: Promise<T>, timeoutMs: number, message: string): Promise<T> {
  return new Promise<T>((resolve, reject) => {
    const timerId = globalThis.setTimeout(() => {
      reject(new Error(message));
    }, timeoutMs);

    promise.then(
      (value) => {
        globalThis.clearTimeout(timerId);
        resolve(value);
      },
      (err) => {
        globalThis.clearTimeout(timerId);
        reject(err);
      },
    );
  });
}

export async function createDefaultFaceDetector(): Promise<FaceDetectorInstance> {
  try {
    const detector = await withTimeout(
      (async () => {
        const vision = await import('@mediapipe/tasks-vision');
        const filesetResolver = await vision.FilesetResolver.forVisionTasks(MEDIAPIPE_WASM_URL);
        return vision.FaceDetector.createFromOptions(filesetResolver, {
          baseOptions: {
            modelAssetPath: BLAZEFACE_MODEL_URL,
          },
          runningMode: 'VIDEO',
          minDetectionConfidence: 0.5,
        });
      })(),
      MEDIAPIPE_INIT_TIMEOUT_MS,
      'Timed out initializing MediaPipe face detector.',
    );

    return {
      backend: 'mediapipe',
      detect: async (video: HTMLVideoElement) => {
        const result = detector.detectForVideo(video, performance.now());
        const detections = Array.isArray(result.detections) ? result.detections : [];
        const topConfidence =
          detections.length > 0 && detections[0]?.categories?.[0]?.score !== undefined
            ? Number(detections[0].categories[0].score.toFixed(4))
            : null;
        return {
          faceCount: detections.length,
          confidence: topConfidence,
          backend: 'mediapipe',
        };
      },
      close: () => {
        detector.close();
      },
    };
  } catch {
    const NativeDetector = getNativeFaceDetector();
    if (!NativeDetector) {
      throw new Error(
        'Local face detection could not initialize in this browser environment.',
      );
    }

    const nativeDetector = new NativeDetector({ fastMode: true, maxDetectedFaces: 5 });
    if (typeof document !== 'undefined' && typeof document.createElement === 'function') {
      const probeCanvas = document.createElement('canvas');
      probeCanvas.width = 16;
      probeCanvas.height = 16;
      await nativeDetector.detect(probeCanvas as unknown as HTMLVideoElement);
    }

    return {
      backend: 'native',
      detect: async (video: HTMLVideoElement) => {
        const faces = await nativeDetector.detect(video);
        return {
          faceCount: Array.isArray(faces) ? faces.length : 0,
          confidence: null,
          backend: 'native',
        };
      },
      close: () => {
        // Native FaceDetector has no explicit teardown method.
      },
    };
  }
}

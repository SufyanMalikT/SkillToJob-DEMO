import { Component, Suspense, lazy, useState, type ReactNode } from 'react';
import { usePrefersReducedMotion } from '../../../hooks/usePrefersReducedMotion';
import { SkillNetworkFallback } from './SkillNetworkFallback';

const LazySkillNetworkScene = lazy(() => import('./SkillNetworkScene'));

function supportsWebGL(): boolean {
  if (typeof window === 'undefined' || typeof document === 'undefined') {
    return false;
  }
  try {
    const canvas = document.createElement('canvas');
    return Boolean(
      window.WebGLRenderingContext &&
        (canvas.getContext('webgl2') || canvas.getContext('webgl')),
    );
  } catch {
    return false;
  }
}

interface ErrorBoundaryState {
  hasError: boolean;
}

class WebGLErrorBoundary extends Component<{ children: ReactNode }, ErrorBoundaryState> {
  state: ErrorBoundaryState = { hasError: false };

  static getDerivedStateFromError(): ErrorBoundaryState {
    return { hasError: true };
  }

  render() {
    if (this.state.hasError) {
      return <SkillNetworkFallback />;
    }
    return this.props.children;
  }
}

export function SkillNetworkHeroVisual() {
  const prefersReducedMotion = usePrefersReducedMotion();
  const [isUserPaused, setIsUserPaused] = useState(false);
  const [webGLAvailable] = useState<boolean>(() => supportsWebGL());

  const isPaused = prefersReducedMotion || isUserPaused;
  const showInteractive3D = webGLAvailable && !prefersReducedMotion;

  return (
    <div className="relative h-[320px] w-full sm:h-[380px] lg:h-[440px]">
      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-4 rounded-full bg-[radial-gradient(circle,rgba(6,182,212,0.16),transparent_70%)] blur-2xl"
      />

      {showInteractive3D ? (
        <WebGLErrorBoundary>
          <Suspense fallback={<SkillNetworkFallback label="Loading 3D skill network" />}>
            <div className="relative h-full w-full overflow-hidden rounded-2xl border border-line-subtle bg-surface/60">
              <LazySkillNetworkScene isPaused={isPaused} />
              <div className="pointer-events-none absolute inset-x-4 bottom-4 flex items-center justify-between gap-2">
                <span className="rounded-full border border-line-subtle bg-canvas/80 px-3 py-1 font-mono text-[11px] text-ink-secondary">
                  Skill &amp; Evidence Network
                </span>
                <button
                  type="button"
                  onClick={() => setIsUserPaused((prev) => !prev)}
                  className="pointer-events-auto rounded-full border border-line-subtle bg-canvas/85 px-3 py-1 text-xs font-medium text-ink-secondary transition hover:border-line-strong hover:text-ink-primary"
                >
                  {isUserPaused ? 'Resume motion' : 'Pause motion'}
                </button>
              </div>
            </div>
          </Suspense>
        </WebGLErrorBoundary>
      ) : (
        <SkillNetworkFallback
          label={
            prefersReducedMotion
              ? 'Static skill network visual (reduced motion enabled)'
              : 'Static skill network visual (WebGL unavailable)'
          }
        />
      )}
    </div>
  );
}

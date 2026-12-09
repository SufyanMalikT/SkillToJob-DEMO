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
    <div className="relative h-[300px] w-full sm:h-[360px] lg:h-[400px]">
      {showInteractive3D ? (
        <WebGLErrorBoundary>
          <Suspense fallback={<SkillNetworkFallback label="Loading 3D skill network" />}>
            <div className="relative h-full w-full overflow-hidden rounded-[var(--radius-panel)] border border-line-subtle bg-surface shadow-[var(--shadow-panel)]">
              <LazySkillNetworkScene isPaused={isPaused} />
              <div className="pointer-events-none absolute inset-x-4 bottom-4 flex items-center justify-between gap-2">
                <span className="rounded-[var(--radius-control)] border border-line-subtle bg-surface/95 px-2.5 py-1 font-mono text-[11px] text-ink-secondary">
                  Skill &amp; Evidence Network
                </span>
                <button
                  type="button"
                  onClick={() => setIsUserPaused((prev) => !prev)}
                  className="pointer-events-auto rounded-[var(--radius-control)] border border-line-subtle bg-surface/95 px-3 py-1 text-xs font-medium text-ink-secondary transition-colors duration-150 hover:border-line-strong hover:bg-elevated hover:text-ink-primary"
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

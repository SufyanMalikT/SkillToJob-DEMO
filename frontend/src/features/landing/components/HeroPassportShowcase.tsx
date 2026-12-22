import { useCallback, useEffect, useRef, useState, type PointerEvent as ReactPointerEvent } from 'react';
import { usePrefersReducedMotion } from '../../../hooks/usePrefersReducedMotion';

interface IllustrativeSkill {
  name: string;
  evidence: string;
  score: number;
  barGradient: string;
}

const ILLUSTRATIVE_SKILLS: readonly IllustrativeSkill[] = [
  {
    name: 'REST API Architecture',
    evidence: 'Verified · Rubric-evaluated',
    score: 94,
    barGradient: 'from-[#6d28d9] to-[#2563eb] dark:from-[#a78bfa] dark:to-[#60a5fa]',
  },
  {
    name: 'PostgreSQL Query Tuning',
    evidence: 'Verified · Timed practical',
    score: 89,
    barGradient: 'from-[#2563eb] to-[#0d9488] dark:from-[#60a5fa] dark:to-[#2dd4bf]',
  },
  {
    name: 'Cloud Deployment Flow',
    evidence: 'Evidence-backed · Walkthrough',
    score: 82,
    barGradient: 'from-[#0d9488] to-[#0284c7] dark:from-[#2dd4bf] dark:to-[#38bdf8]',
  },
];

const RUBRIC_CRITERIA = [
  { label: 'Architecture', score: '28 / 30', pct: 93 },
  { label: 'Edge Cases', score: '24 / 25', pct: 96 },
  { label: 'Test Coverage', score: '19 / 20', pct: 95 },
] as const;

interface TiltState {
  rotateX: number;
  rotateY: number;
  glareX: number;
  glareY: number;
  active: boolean;
}

const REST_TILT: TiltState = {
  rotateX: 2.2,
  rotateY: -5.5,
  glareX: 34,
  glareY: 26,
  active: false,
};

function supportsFinePointer(): boolean {
  if (typeof window === 'undefined' || typeof window.matchMedia !== 'function') {
    return false;
  }
  return window.matchMedia('(hover: hover) and (pointer: fine)').matches;
}

function ShieldCheckIcon({ className }: { className?: string }) {
  return (
    <svg
      width="16"
      height="16"
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="2"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
      className={className}
    >
      <path d="M12 22s8-4 8-10V5l-8-3-8 3v7c0 6 8 10 8 10Z" />
      <path d="m9 12 2 2 4-4" />
    </svg>
  );
}

function CheckBadgeIcon({ className }: { className?: string }) {
  return (
    <svg
      width="14"
      height="14"
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="2.4"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
      className={className}
    >
      <path d="M20 6 9 17l-5-5" />
    </svg>
  );
}

function CompassIcon({ className }: { className?: string }) {
  return (
    <svg
      width="15"
      height="15"
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.9"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
      className={className}
    >
      <circle cx="12" cy="12" r="9" />
      <polygon points="16.24 7.76 14.12 14.12 7.76 16.24 9.88 9.88 16.24 7.76" />
    </svg>
  );
}

function VerificationMark() {
  return (
    <svg
      width="30"
      height="30"
      viewBox="0 0 32 32"
      fill="none"
      aria-hidden="true"
      className="shrink-0"
    >
      <rect
        x="1.5"
        y="1.5"
        width="29"
        height="29"
        rx="8"
        stroke="url(#hero-seal-grad)"
        strokeWidth="1.25"
        strokeOpacity="0.65"
      />
      <path
        d="M16 5.5 24.5 10.5V21.5L16 26.5 7.5 21.5V10.5L16 5.5Z"
        stroke="url(#hero-seal-grad)"
        strokeWidth="1.25"
        fill="url(#hero-seal-fill)"
      />
      <path
        d="m12.25 16.2 2.55 2.55 5.15-5.3"
        stroke="url(#hero-seal-grad)"
        strokeWidth="1.9"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
      <defs>
        <linearGradient id="hero-seal-grad" x1="4" y1="4" x2="28" y2="28" gradientUnits="userSpaceOnUse">
          <stop stopColor="#7c3aed" />
          <stop offset="0.52" stopColor="#2563eb" />
          <stop offset="1" stopColor="#0d9488" />
        </linearGradient>
        <linearGradient id="hero-seal-fill" x1="7" y1="6" x2="25" y2="26" gradientUnits="userSpaceOnUse">
          <stop stopColor="#7c3aed" stopOpacity="0.09" />
          <stop offset="1" stopColor="#0d9488" stopOpacity="0.09" />
        </linearGradient>
      </defs>
    </svg>
  );
}

export function HeroPassportShowcase() {
  const prefersReducedMotion = usePrefersReducedMotion();
  const [finePointer, setFinePointer] = useState<boolean>(() => supportsFinePointer());
  const [inView, setInView] = useState(true);
  const stageRef = useRef<HTMLDivElement>(null);
  const planeRef = useRef<HTMLDivElement>(null);
  const rafRef = useRef<number | null>(null);
  const pendingRef = useRef<TiltState | null>(null);

  useEffect(() => {
    if (typeof window === 'undefined' || typeof window.matchMedia !== 'function') {
      return;
    }
    const mq = window.matchMedia('(hover: hover) and (pointer: fine)');
    const handleChange = (event: MediaQueryListEvent) => {
      setFinePointer(event.matches);
      if (!event.matches && planeRef.current && stageRef.current) {
        stageRef.current.dataset.tilting = 'false';
        planeRef.current.style.removeProperty('--tilt-rx');
        planeRef.current.style.removeProperty('--tilt-ry');
        planeRef.current.style.removeProperty('--glare-x');
        planeRef.current.style.removeProperty('--glare-y');
      }
    };
    mq.addEventListener('change', handleChange);
    return () => {
      mq.removeEventListener('change', handleChange);
    };
  }, []);

  useEffect(() => {
    const el = stageRef.current;
    if (!el || typeof IntersectionObserver === 'undefined') {
      return;
    }
    const observer = new IntersectionObserver(
      (entries) => {
        for (const entry of entries) {
          setInView(entry.isIntersecting);
        }
      },
      { threshold: 0 },
    );
    observer.observe(el);
    return () => observer.disconnect();
  }, []);

  useEffect(() => {
    return () => {
      if (rafRef.current !== null) {
        window.cancelAnimationFrame(rafRef.current);
      }
    };
  }, []);

  const canTilt = !prefersReducedMotion && finePointer;

  const scheduleTiltUpdate = useCallback((next: TiltState) => {
    pendingRef.current = next;
    if (rafRef.current !== null) {
      return;
    }
    rafRef.current = window.requestAnimationFrame(() => {
      rafRef.current = null;
      const pending = pendingRef.current;
      const plane = planeRef.current;
      const stage = stageRef.current;
      if (!pending || !plane || !stage) {
        return;
      }
      stage.dataset.tilting = String(pending.active);
      plane.style.setProperty('--tilt-rx', `${pending.rotateX}deg`);
      plane.style.setProperty('--tilt-ry', `${pending.rotateY}deg`);
      plane.style.setProperty('--glare-x', `${pending.glareX}%`);
      plane.style.setProperty('--glare-y', `${pending.glareY}%`);
    });
  }, []);

  const handlePointerMove = useCallback(
    (event: ReactPointerEvent<HTMLDivElement>) => {
      if (!canTilt || event.pointerType !== 'mouse' || !stageRef.current) {
        return;
      }
      const rect = stageRef.current.getBoundingClientRect();
      if (rect.width <= 0 || rect.height <= 0) {
        return;
      }
      const nx = Math.max(-1, Math.min(1, ((event.clientX - rect.left) / rect.width) * 2 - 1));
      const ny = Math.max(-1, Math.min(1, ((event.clientY - rect.top) / rect.height) * 2 - 1));

      scheduleTiltUpdate({
        rotateX: Number((REST_TILT.rotateX - ny * 4.5).toFixed(2)),
        rotateY: Number((REST_TILT.rotateY + nx * 6.5).toFixed(2)),
        glareX: Number(((nx + 1) * 50).toFixed(1)),
        glareY: Number(((ny + 1) * 50).toFixed(1)),
        active: true,
      });
    },
    [canTilt, scheduleTiltUpdate],
  );

  const handlePointerLeave = useCallback(() => {
    if (!canTilt) {
      return;
    }
    scheduleTiltUpdate(REST_TILT);
  }, [canTilt, scheduleTiltUpdate]);

  return (
    <figure
      ref={stageRef}
      onPointerMove={handlePointerMove}
      onPointerLeave={handlePointerLeave}
      aria-label="Illustrative 3D preview of a verified Skill Passport credential with sample competency scores and rubric evidence"
      className="hero-3d-stage relative mx-auto w-full max-w-[36rem] py-2 sm:py-5 lg:pt-12 lg:pb-10"
      data-tilt-enabled={String(canTilt)}
      data-tilting="false"
      data-in-view={String(inView)}
    >
      {/* Zero-blur radial atmospheric lighting + orbital geometry */}
      <div
        aria-hidden="true"
        className="hero-atmosphere pointer-events-none absolute -inset-x-4 -inset-y-4 overflow-hidden sm:-inset-x-6"
      >
        <svg
          viewBox="0 0 580 450"
          fill="none"
          className="h-full w-full opacity-50"
          preserveAspectRatio="xMidYMid slice"
        >
          <ellipse
            cx="296"
            cy="228"
            rx="246"
            ry="154"
            transform="rotate(-10 296 228)"
            stroke="url(#hero-orbit-a)"
            strokeWidth="1"
            strokeDasharray="4 6"
          />
          <circle
            cx="296"
            cy="228"
            r="188"
            stroke="url(#hero-orbit-b)"
            strokeWidth="0.9"
            strokeOpacity="0.55"
          />
          <defs>
            <linearGradient id="hero-orbit-a" x1="50" y1="70" x2="530" y2="380" gradientUnits="userSpaceOnUse">
              <stop stopColor="#7c3aed" stopOpacity="0.55" />
              <stop offset="0.5" stopColor="#2563eb" stopOpacity="0.4" />
              <stop offset="1" stopColor="#0d9488" stopOpacity="0.5" />
            </linearGradient>
            <linearGradient id="hero-orbit-b" x1="120" y1="50" x2="470" y2="410" gradientUnits="userSpaceOnUse">
              <stop stopColor="#2563eb" stopOpacity="0.35" />
              <stop offset="1" stopColor="#0d9488" stopOpacity="0.3" />
            </linearGradient>
          </defs>
        </svg>
      </div>

      {/* Tilting 3D stage plane — lg:static wrapper on badges ensures diagonal corners anchor here */}
      <div
        ref={planeRef}
        className="hero-3d-plane relative mx-auto w-full sm:px-3 lg:px-0"
      >
        {/* PRIMARY Skill Passport credential card (FIRST in DOM for mobile & tablet hierarchy) */}
        <div
          className="hero-float-main relative z-10 w-full overflow-hidden rounded-2xl border p-4 sm:mx-auto sm:max-w-[27rem] sm:p-6 lg:mx-0 lg:w-full lg:max-w-full xl:w-[23.75rem]"
          style={{
            backgroundColor: 'var(--hero-surface)',
            borderColor: 'var(--hero-line)',
            boxShadow: 'var(--hero-card-shadow)',
            transform: 'translate3d(0, 0, 14px)',
          }}
        >
          {/* Specular pointer sheen overlay driven by CSS custom properties */}
          <div
            aria-hidden="true"
            className="hero-glare-layer pointer-events-none absolute inset-0 opacity-75"
          />

          {/* Subtle top spectrum hairline */}
          <div
            aria-hidden="true"
            className="absolute inset-x-0 top-0 h-[2px] bg-gradient-to-r from-[#6d28d9] via-[#2563eb] to-[#0d9488]"
          />

          {/* Credential header */}
          <div
            className="relative flex items-center justify-between gap-3 pb-3.5 sm:pb-4"
            style={{ borderBottom: '1px solid var(--hero-line)' }}
          >
            <div className="flex min-w-0 items-center gap-2.5">
              <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-gradient-to-br from-[#6d28d9] via-[#2563eb] to-[#0d9488] text-white shadow-sm">
                <ShieldCheckIcon className="h-4 w-4" />
              </span>
              <div className="min-w-0">
                <p
                  className="truncate text-xs font-semibold tracking-tight"
                  style={{ color: 'var(--hero-ink)' }}
                >
                  Skill Passport
                </p>
                <p
                  className="truncate font-mono text-[11px]"
                  style={{ color: 'var(--hero-ink-muted)' }}
                >
                  Illustrative sample
                </p>
              </div>
            </div>

            <div
              className="flex shrink-0 items-center gap-1.5 text-xs font-semibold"
              style={{ color: 'var(--hero-teal)' }}
            >
              <CheckBadgeIcon className="h-3.5 w-3.5" />
              <span>Verified</span>
            </div>
          </div>

          {/* Candidate identity placeholder */}
          <div className="relative mt-3.5 flex items-center gap-3 sm:mt-4 sm:gap-3.5">
            <div
              aria-hidden="true"
              className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-gradient-to-br from-[#6d28d9]/14 via-[#2563eb]/12 to-[#0d9488]/16 ring-1 ring-inset ring-[#6d28d9]/22 sm:h-12 sm:w-12 dark:from-[#a78bfa]/24 dark:via-[#60a5fa]/18 dark:to-[#2dd4bf]/22 dark:shadow-[inset_0_1px_0_rgba(255,255,255,0.2)] dark:ring-[#a78bfa]/38"
            >
              <span
                className="text-sm font-bold tracking-tight"
                style={{ color: 'var(--hero-ink)' }}
              >
                AR
              </span>
            </div>
            <div className="min-w-0">
              <p
                className="truncate text-[15px] font-bold tracking-tight sm:text-base"
                style={{ color: 'var(--hero-ink)' }}
              >
                Aria Rivera
              </p>
              <p
                className="truncate text-xs"
                style={{ color: 'var(--hero-ink-secondary)' }}
              >
                Backend Engineer · Sample candidate
              </p>
            </div>
          </div>

          {/* Skill competency rows */}
          <div className="relative mt-4 space-y-3 sm:mt-5 sm:space-y-3.5">
            {ILLUSTRATIVE_SKILLS.map((skill) => (
              <div
                key={skill.name}
                className="pb-2.5 last:pb-0 sm:pb-3"
                style={{ borderBottom: '1px solid var(--hero-line)' }}
              >
                <div className="flex items-baseline justify-between gap-3">
                  <div className="min-w-0">
                    <p
                      className="truncate text-[13px] font-semibold"
                      style={{ color: 'var(--hero-ink)' }}
                    >
                      {skill.name}
                    </p>
                    <p
                      className="mt-0.5 text-[11px]"
                      style={{ color: 'var(--hero-ink-muted)' }}
                    >
                      {skill.evidence}
                    </p>
                  </div>
                  <span
                    className="shrink-0 font-mono text-sm font-semibold tabular-nums"
                    style={{ color: 'var(--hero-ink)' }}
                  >
                    {skill.score}%
                  </span>
                </div>
                <div
                  className="mt-1.5 h-1.5 w-full overflow-hidden rounded-full sm:mt-2"
                  style={{ backgroundColor: 'var(--hero-surface-soft)' }}
                >
                  <div
                    className={`h-full rounded-full bg-gradient-to-r ${skill.barGradient}`}
                    style={{ width: `${skill.score}%` }}
                  />
                </div>
              </div>
            ))}
          </div>

          {/* Card authenticity footer */}
          <div
            className="relative mt-3.5 flex items-center justify-between gap-3 pt-3 sm:mt-4 sm:pt-3.5"
            style={{ borderTop: '1px solid var(--hero-line)' }}
          >
            <p
              className="text-[11px] leading-snug"
              style={{ color: 'var(--hero-ink-muted)' }}
            >
              Sample data · Practical evidence &amp; rubric score
            </p>
            <VerificationMark />
          </div>
        </div>

        {/* OFFSET rear evidence / rubric card
            - Mobile/tablet/1024px: neatly placed below main card, zero clipping
            - xl (1280px+): tucked behind the right edge with xl:pl-12 so every word is fully readable */}
        <div
          aria-hidden="true"
          className="hero-float-alt relative z-0 mt-3.5 w-full rounded-2xl border p-4 sm:mx-auto sm:max-w-[27rem] sm:p-5 lg:mt-4 lg:max-w-full xl:absolute xl:top-7 xl:right-0 xl:mt-0 xl:w-[14.5rem] xl:p-4 xl:pl-12"
          style={{
            backgroundColor: 'var(--hero-surface-soft)',
            borderColor: 'var(--hero-line-strong)',
            boxShadow: 'var(--hero-float-shadow)',
            transform: 'translate3d(0, 0, -24px)',
          }}
        >
          <div
            className="flex items-start justify-between gap-2 pb-2.5"
            style={{ borderBottom: '1px solid var(--hero-line)' }}
          >
            <div className="min-w-0">
              <p
                className="font-mono text-[11px] font-medium tracking-wide uppercase"
                style={{ color: 'var(--hero-ink-muted)' }}
              >
                Rubric Evidence
              </p>
              <p
                className="mt-0.5 text-xs font-semibold leading-snug"
                style={{ color: 'var(--hero-ink)' }}
              >
                Practical Task
              </p>
            </div>
            <span
              className="shrink-0 font-mono text-[11px] font-semibold tabular-nums"
              style={{ color: 'var(--hero-teal)' }}
            >
              71/75
            </span>
          </div>

          <div className="mt-3 space-y-2.5">
            {RUBRIC_CRITERIA.map((criterion) => (
              <div key={criterion.label}>
                <div className="flex items-baseline justify-between gap-2 text-[11px]">
                  <span
                    className="min-w-0 truncate"
                    style={{ color: 'var(--hero-ink-secondary)' }}
                  >
                    {criterion.label}
                  </span>
                  <span
                    className="shrink-0 font-mono tabular-nums"
                    style={{ color: 'var(--hero-ink)' }}
                  >
                    {criterion.score}
                  </span>
                </div>
                <div
                  className="mt-1 h-1 w-full overflow-hidden rounded-full"
                  style={{ backgroundColor: 'var(--hero-line)' }}
                >
                  <div
                    className="h-full rounded-full bg-gradient-to-r from-[#6d28d9] via-[#2563eb] to-[#0d9488] dark:from-[#a78bfa] dark:via-[#60a5fa] dark:to-[#2dd4bf]"
                    style={{ width: `${criterion.pct}%` }}
                  />
                </div>
              </div>
            ))}
          </div>

          <p
            className="mt-3 text-[11px] leading-snug"
            style={{ color: 'var(--hero-ink-muted)' }}
          >
            Automated &amp; human review
          </p>
        </div>

        {/* Floating verification callouts
            - Below lg: clean non-overlapping grid row with generous gap (no counter-phase float)
            - At lg+: lg:static wrapper lets badges anchor diagonally to .hero-3d-plane */}
        <div className="relative z-20 mt-3.5 grid grid-cols-1 gap-3 sm:mx-auto sm:max-w-[27rem] sm:grid-cols-2 lg:static lg:mx-0 lg:mt-0 lg:block lg:max-w-none">
          <div
            className="hero-float-alt flex items-center gap-2.5 rounded-xl border px-3.5 py-2.5 lg:absolute lg:-top-12 lg:-left-4 lg:z-20 lg:w-max xl:-top-12 xl:-left-6"
            style={{
              backgroundColor: 'var(--hero-surface)',
              borderColor: 'var(--hero-line-strong)',
              boxShadow: 'var(--hero-float-shadow)',
              transform: 'translate3d(0, 0, 40px)',
            }}
          >
            <span
              className="flex h-7 w-7 shrink-0 items-center justify-center rounded-lg"
              style={{
                backgroundColor: 'var(--hero-icon-violet-bg)',
                color: 'var(--hero-violet)',
              }}
            >
              <ShieldCheckIcon className="h-3.5 w-3.5" />
            </span>
            <div>
              <p
                className="text-xs font-semibold leading-tight"
                style={{ color: 'var(--hero-ink)' }}
              >
                Rubric Verified
              </p>
              <p
                className="text-[11px] leading-tight"
                style={{ color: 'var(--hero-ink-muted)' }}
              >
                Scored against task criteria
              </p>
            </div>
          </div>

          <div
            className="hero-float-main flex items-center gap-2.5 rounded-xl border px-3.5 py-2.5 lg:absolute lg:-right-2 lg:-bottom-10 lg:z-20 lg:w-max xl:right-2 xl:-bottom-8"
            style={{
              backgroundColor: 'var(--hero-surface)',
              borderColor: 'var(--hero-line-strong)',
              boxShadow: 'var(--hero-float-shadow)',
              transform: 'translate3d(0, 0, 34px)',
            }}
          >
            <span
              className="flex h-7 w-7 shrink-0 items-center justify-center rounded-lg"
              style={{
                backgroundColor: 'var(--hero-icon-teal-bg)',
                color: 'var(--hero-teal)',
              }}
            >
              <CompassIcon className="h-3.5 w-3.5" />
            </span>
            <div>
              <p
                className="text-xs font-semibold leading-tight"
                style={{ color: 'var(--hero-ink)' }}
              >
                Employer Discoverable
              </p>
              <p
                className="text-[11px] leading-tight"
                style={{ color: 'var(--hero-ink-muted)' }}
              >
                Evidence visible on shortlist
              </p>
            </div>
          </div>
        </div>
      </div>

      <figcaption className="sr-only">
        Illustrative sample of a Skill Passport showing placeholder candidate Aria Rivera with
        sample skill scores for REST API Architecture (94%), PostgreSQL Query Tuning (89%), and
        Cloud Deployment Flow (82%), backed by rubric evaluation evidence.
      </figcaption>
    </figure>
  );
}

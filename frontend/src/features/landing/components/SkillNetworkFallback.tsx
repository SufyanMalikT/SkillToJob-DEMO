interface SkillNetworkFallbackProps {
  label?: string;
}

export function SkillNetworkFallback({
  label = 'Interactive global skill and verification network',
}: SkillNetworkFallbackProps) {
  return (
    <div
      role="img"
      aria-label={label}
      className="relative flex h-full w-full items-center justify-center overflow-hidden rounded-[var(--radius-panel)] border border-line-subtle bg-surface p-6 shadow-[var(--shadow-panel)]"
    >
      <div className="bg-network-grid pointer-events-none absolute inset-0 opacity-60" aria-hidden="true" />
      <svg
        viewBox="0 0 360 360"
        className="relative h-full max-h-[300px] w-full max-w-[300px]"
        fill="none"
        aria-hidden="true"
      >
        <circle
          cx="180"
          cy="180"
          r="134"
          stroke="var(--color-line-strong)"
          strokeDasharray="4 6"
        />
        <circle cx="180" cy="180" r="98" stroke="var(--color-accent-primary)" strokeOpacity="0.3" />
        <ellipse
          cx="180"
          cy="180"
          rx="145"
          ry="56"
          transform="rotate(-22 180 180)"
          stroke="var(--color-accent-primary)"
          strokeOpacity="0.45"
          strokeWidth="1.4"
        />
        <ellipse
          cx="180"
          cy="180"
          rx="145"
          ry="56"
          transform="rotate(28 180 180)"
          stroke="var(--color-status-evidence)"
          strokeOpacity="0.38"
          strokeWidth="1.2"
        />
        <path
          d="M180 82 L255 135 L238 228 L122 228 L105 135 Z"
          stroke="var(--color-accent-primary)"
          strokeOpacity="0.45"
          strokeWidth="1.3"
        />
        <path
          d="M180 82 L180 180 M255 135 L180 180 M238 228 L180 180 M122 228 L180 180 M105 135 L180 180"
          stroke="var(--color-line-strong)"
          strokeOpacity="0.7"
          strokeWidth="1"
        />
        <circle
          cx="180"
          cy="180"
          r="16"
          fill="var(--color-surface)"
          stroke="var(--color-accent-primary)"
          strokeWidth="2"
        />
        <circle cx="180" cy="180" r="5" fill="var(--color-accent-primary)" />
        <circle cx="180" cy="82" r="6" fill="var(--color-accent-primary)" />
        <circle cx="255" cy="135" r="6" fill="var(--color-status-verified)" />
        <circle cx="238" cy="228" r="5.5" fill="var(--color-status-evidence)" />
        <circle cx="122" cy="228" r="5.5" fill="var(--color-status-verified)" />
        <circle cx="105" cy="135" r="6" fill="var(--color-accent-primary)" />
      </svg>
    </div>
  );
}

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
      className="relative flex h-full w-full items-center justify-center overflow-hidden rounded-2xl border border-line-subtle bg-surface/80 p-6"
    >
      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-0 bg-[radial-gradient(circle_at_center,rgba(6,182,212,0.18),transparent_68%)]"
      />
      <svg
        viewBox="0 0 360 360"
        className="relative h-full max-h-[320px] w-full max-w-[320px]"
        fill="none"
        aria-hidden="true"
      >
        <circle cx="180" cy="180" r="134" stroke="rgba(148,163,184,0.18)" strokeDasharray="4 6" />
        <circle cx="180" cy="180" r="98" stroke="rgba(34,211,238,0.28)" />
        <ellipse
          cx="180"
          cy="180"
          rx="145"
          ry="56"
          transform="rotate(-22 180 180)"
          stroke="rgba(20,184,166,0.45)"
          strokeWidth="1.4"
        />
        <ellipse
          cx="180"
          cy="180"
          rx="145"
          ry="56"
          transform="rotate(28 180 180)"
          stroke="rgba(56,189,248,0.35)"
          strokeWidth="1.2"
        />
        <path
          d="M180 82 L255 135 L238 228 L122 228 L105 135 Z"
          stroke="rgba(34,211,238,0.42)"
          strokeWidth="1.3"
        />
        <path
          d="M180 82 L180 180 M255 135 L180 180 M238 228 L180 180 M122 228 L180 180 M105 135 L180 180"
          stroke="rgba(148,163,184,0.25)"
          strokeWidth="1"
        />
        <circle cx="180" cy="180" r="16" fill="#0c172b" stroke="#22d3ee" strokeWidth="2" />
        <circle cx="180" cy="180" r="5" fill="#22d3ee" />
        <circle cx="180" cy="82" r="6" fill="#22d3ee" />
        <circle cx="255" cy="135" r="6" fill="#14b8a6" />
        <circle cx="238" cy="228" r="5.5" fill="#38bdf8" />
        <circle cx="122" cy="228" r="5.5" fill="#14b8a6" />
        <circle cx="105" cy="135" r="6" fill="#22d3ee" />
      </svg>
    </div>
  );
}

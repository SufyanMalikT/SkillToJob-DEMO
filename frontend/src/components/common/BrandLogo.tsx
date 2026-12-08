interface BrandLogoProps {
  compact?: boolean;
}

export function BrandLogo({ compact = false }: BrandLogoProps) {
  return (
    <span className="inline-flex items-center gap-2.5">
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
          fill="#0c172b"
          stroke="url(#brand-ring)"
          strokeWidth="1.5"
        />
        <circle cx="16" cy="16" r="7.5" stroke="#22d3ee" strokeWidth="1.5" strokeDasharray="3 2" />
        <circle cx="16" cy="8.5" r="2" fill="#22d3ee" />
        <circle cx="22.5" cy="19.5" r="2" fill="#14b8a6" />
        <circle cx="9.5" cy="19.5" r="2" fill="#38bdf8" />
        <path
          d="M16 10.5L21 18.2M16 10.5L11 18.2M11.5 19.5H20.5"
          stroke="#cbd5e1"
          strokeWidth="1.2"
          strokeLinecap="round"
        />
        <defs>
          <linearGradient id="brand-ring" x1="2" y1="2" x2="30" y2="30" gradientUnits="userSpaceOnUse">
            <stop stopColor="#22d3ee" />
            <stop offset="1" stopColor="#14b8a6" />
          </linearGradient>
        </defs>
      </svg>
      <span className="flex flex-col leading-none">
        <span className="text-sm font-bold tracking-tight text-ink-primary">
          Global Skill-To-Job OS
        </span>
        {!compact && (
          <span className="mt-0.5 font-mono text-[10px] tracking-widest text-accent-bright uppercase">
            Talent Passport
          </span>
        )}
      </span>
    </span>
  );
}

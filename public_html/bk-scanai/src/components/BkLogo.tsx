export function BkLogo({
  size = 34,
  lightText = true,
  subtitle,
}: {
  size?: number;
  lightText?: boolean;
  subtitle?: string;
}) {
  return (
    <div className="flex items-center gap-2.5 whitespace-nowrap shrink-0">
      {/* Sleek, modern geometric AI Document Scanner Emblem (No letters inside the mark) */}
      <svg
        width={size}
        height={size}
        viewBox="0 0 44 44"
        fill="none"
        xmlns="http://www.w3.org/2000/svg"
        className="shrink-0 drop-shadow-[0_2px_12px_rgba(0,163,255,0.35)]"
        aria-hidden="true"
      >
        <defs>
          <linearGradient id="aiPrismCyan" x1="0" y1="0" x2="44" y2="44" gradientUnits="userSpaceOnUse">
            <stop offset="0%" stopColor="#00F0FF" />
            <stop offset="60%" stopColor="#00A3FF" />
            <stop offset="100%" stopColor="#0066FF" />
          </linearGradient>
          <linearGradient id="aiPrismBlue" x1="44" y1="44" x2="0" y2="0" gradientUnits="userSpaceOnUse">
            <stop offset="0%" stopColor="#0052CC" />
            <stop offset="50%" stopColor="#0066FF" />
            <stop offset="100%" stopColor="#00A3FF" />
          </linearGradient>
          <linearGradient id="scanBeamGrad" x1="0" y1="22" x2="44" y2="22" gradientUnits="userSpaceOnUse">
            <stop offset="0%" stopColor="#00F0FF" stopOpacity="0.1" />
            <stop offset="50%" stopColor="#00F0FF" stopOpacity="1" />
            <stop offset="100%" stopColor="#00F0FF" stopOpacity="0.1" />
          </linearGradient>
        </defs>

        {/* Outer squircle base with glass glow */}
        <rect
          x="2"
          y="2"
          width="40"
          height="40"
          rx="12"
          fill="#06163F"
          stroke="url(#aiPrismCyan)"
          strokeWidth="1.5"
          strokeOpacity="0.6"
        />

        {/* Geometric Document Corner Bounds */}
        <path
          d="M9 15V10H14"
          stroke="#00E5FF"
          strokeWidth="2"
          strokeLinecap="round"
          strokeLinejoin="round"
          opacity="0.85"
        />
        <path
          d="M35 15V10H30"
          stroke="#00E5FF"
          strokeWidth="2"
          strokeLinecap="round"
          strokeLinejoin="round"
          opacity="0.85"
        />
        <path
          d="M9 29V34H14"
          stroke="#0066FF"
          strokeWidth="2"
          strokeLinecap="round"
          strokeLinejoin="round"
          opacity="0.85"
        />
        <path
          d="M35 29V34H30"
          stroke="#0066FF"
          strokeWidth="2"
          strokeLinecap="round"
          strokeLinejoin="round"
          opacity="0.85"
        />

        {/* Overlapping Isometric Document Pages / AI Aperture */}
        <path
          d="M14 14H26C28.2 14 30 15.8 30 18V30C30 32.2 28.2 34 26 34H14C11.8 34 10 32.2 10 30V18C10 15.8 11.8 14 14 14Z"
          fill="url(#aiPrismBlue)"
          fillOpacity="0.25"
        />
        {/* Upper Facet Ribbon */}
        <path
          d="M13 15L22 8L31 15L22 22L13 15Z"
          fill="url(#aiPrismCyan)"
          fillOpacity="0.9"
        />
        {/* Lower Left Facet */}
        <path
          d="M13 17L22 24V36L13 29V17Z"
          fill="url(#aiPrismBlue)"
          fillOpacity="0.95"
        />
        {/* Lower Right Facet */}
        <path
          d="M31 17L22 24V36L31 29V17Z"
          fill="url(#aiPrismCyan)"
          fillOpacity="0.75"
        />

        {/* Central Laser Pulse Beam */}
        <line
          x1="6"
          y1="22"
          x2="38"
          y2="22"
          stroke="url(#scanBeamGrad)"
          strokeWidth="2"
          strokeLinecap="round"
        />
        <circle cx="22" cy="22" r="2.5" fill="#FFFFFF" />
      </svg>

      <div className="min-w-0">
        <div
          className={`font-display text-xl font-black tracking-tight ${
            lightText ? 'text-white' : 'text-slate-900 dark:text-white'
          }`}
        >
          BK <span className="text-[#00A3FF]">ScanAI</span>
        </div>
        {subtitle && (
          <div className="text-[11px] font-medium text-slate-400 leading-tight">{subtitle}</div>
        )}
      </div>
    </div>
  );
}

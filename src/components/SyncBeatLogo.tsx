'use client';

interface SyncBeatLogoProps {
  size?: number;
  showWordmark?: boolean;
  isPlaying?: boolean;
  className?: string;
}

/**
 * Original geometric SyncBeat emblem representing twin synchronized acoustic
 * pulse rings locked to a shared waveform beat.
 */
export function SyncBeatLogo({
  size = 36,
  showWordmark = false,
  isPlaying = false,
  className = '',
}: SyncBeatLogoProps) {
  return (
    <div className={`inline-flex items-center gap-2.5 select-none ${className}`}>
      <div className="relative flex items-center justify-center" style={{ width: size, height: size }}>
        {isPlaying && (
          <span
            className="absolute inset-0 rounded-xl bg-cyan-400/25 animate-ring-expand pointer-events-none"
            aria-hidden="true"
          />
        )}
        <svg
          width={size}
          height={size}
          viewBox="0 0 48 48"
          fill="none"
          xmlns="http://www.w3.org/2000/svg"
          aria-label="SyncBeat logo"
        >
          <defs>
            <linearGradient id="sb-bg-grad" x1="0" y1="0" x2="48" y2="48" gradientUnits="userSpaceOnUse">
              <stop offset="0%" stopColor="#0f172a" />
              <stop offset="100%" stopColor="#1e1b4b" />
            </linearGradient>
            <linearGradient id="sb-wave-grad" x1="8" y1="24" x2="40" y2="24" gradientUnits="userSpaceOnUse">
              <stop offset="0%" stopColor="#22d3ee" />
              <stop offset="50%" stopColor="#6366f1" />
              <stop offset="100%" stopColor="#a78bfa" />
            </linearGradient>
            <linearGradient id="sb-ring-grad" x1="4" y1="4" x2="44" y2="44" gradientUnits="userSpaceOnUse">
              <stop offset="0%" stopColor="#06b6d4" stopOpacity="0.85" />
              <stop offset="100%" stopColor="#8b5cf6" stopOpacity="0.85" />
            </linearGradient>
          </defs>

          <rect x="2" y="2" width="44" height="44" rx="13" fill="url(#sb-bg-grad)" stroke="url(#sb-ring-grad)" strokeWidth="2" />

          {/* Synchronized twin phase arcs */}
          <path
            d="M11 16C14.5 11.5 19 9.5 24 9.5C29 9.5 33.5 11.5 37 16"
            stroke="url(#sb-wave-grad)"
            strokeWidth="2"
            strokeLinecap="round"
            opacity="0.45"
          />
          <path
            d="M11 32C14.5 36.5 19 38.5 24 38.5C29 38.5 33.5 36.5 37 32"
            stroke="url(#sb-wave-grad)"
            strokeWidth="2"
            strokeLinecap="round"
            opacity="0.45"
          />

          {/* Five locked equalizer pulse bars */}
          <rect x="11" y="20" width="3.5" height="8" rx="1.75" fill="#22d3ee" />
          <rect x="17" y="15" width="3.5" height="18" rx="1.75" fill="#38bdf8" />
          <rect x="22.25" y="11" width="3.5" height="26" rx="1.75" fill="url(#sb-wave-grad)" />
          <rect x="27.5" y="15" width="3.5" height="18" rx="1.75" fill="#818cf8" />
          <rect x="33.5" y="20" width="3.5" height="8" rx="1.75" fill="#a78bfa" />
        </svg>
      </div>

      {showWordmark && (
        <span className="font-semibold tracking-tight text-lg text-white">
          Sync<span className="bg-gradient-to-r from-cyan-400 to-indigo-400 bg-clip-text text-transparent">Beat</span>
        </span>
      )}
    </div>
  );
}

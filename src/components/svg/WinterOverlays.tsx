import React, { useId } from 'react';

/**
 * Universal vector snow cap & frost rim overlay placed over any of the 29 unit SVGs
 * in Winter Mode — zero icon duplication, globally unique <defs> IDs via React useId().
 */
export const PieceSnowCapOverlay: React.FC<{ className?: string; rimOnly?: boolean }> = ({
  className = 'pointer-events-none absolute inset-0 h-full w-full',
  rimOnly = false,
}) => {
  const uid = useId().replace(/[^a-zA-Z0-9_-]/g, '_');
  const snowGradId = `bb-snow-cap-${uid}`;
  const frostRimId = `bb-frost-rim-${uid}`;

  return (
    <svg
      viewBox="0 0 64 64"
      className={className}
      fill="none"
      xmlns="http://www.w3.org/2000/svg"
      aria-hidden="true"
    >
      <defs>
        <linearGradient id={snowGradId} x1="12" y1="2" x2="52" y2="20" gradientUnits="userSpaceOnUse">
          <stop offset="0%" stopColor="#ffffff" stopOpacity="0.96" />
          <stop offset="58%" stopColor="#e0f2fe" stopOpacity="0.92" />
          <stop offset="100%" stopColor="#7dd3fc" stopOpacity="0.86" />
        </linearGradient>
        <linearGradient id={frostRimId} x1="4" y1="6" x2="60" y2="58" gradientUnits="userSpaceOnUse">
          <stop offset="0%" stopColor="#e0f2fe" stopOpacity="0.72" />
          <stop offset="50%" stopColor="#38bdf8" stopOpacity="0.28" />
          <stop offset="100%" stopColor="#bae6fd" stopOpacity="0.58" />
        </linearGradient>
      </defs>

      {/* Subtle crystalline frost halo around medallion edge */}
      <circle
        cx="32"
        cy="32"
        r="29.4"
        stroke={`url(#${frostRimId})`}
        strokeWidth="1.6"
        strokeDasharray="6 3 2 3"
      />

      {!rimOnly && (
        <>
          {/* Fluffy snow drift hugging the top rim of the piece */}
          <path
            d="M12.5 14.5 C16.5 6.8, 24.5 3.6, 32 3.6 C39.5 3.6, 47.5 6.8, 51.5 14.5 C48.2 15.8, 45.2 13.6, 42.2 14.6 C39.3 15.6, 36.8 12.6, 32 13.1 C27.2 12.6, 24.7 15.6, 21.8 14.6 C18.8 13.6, 15.8 15.8, 12.5 14.5 Z"
            fill={`url(#${snowGradId})`}
            stroke="#bae6fd"
            strokeWidth="0.9"
            strokeLinejoin="round"
          />
          {/* Tiny sparkling ice crystals */}
          <g stroke="#ffffff" strokeWidth="1" strokeLinecap="round" opacity="0.9">
            <line x1="17" y1="9.5" x2="17" y2="12.5" />
            <line x1="15.5" y1="11" x2="18.5" y2="11" />
            <line x1="46.5" y1="8.8" x2="46.5" y2="11.6" />
            <line x1="45.1" y1="10.2" x2="47.9" y2="10.2" />
          </g>
        </>
      )}
    </svg>
  );
};

export type SantaHatVariant =
  | 'king'
  | 'sans'
  | 'eye_of_cthulhu'
  | 'wall_of_flesh'
  | 'sidious'
  | 'thanos'
  | 'megatron'
  | 'king_kong'
  | 'godzilla'
  | 'titan_cameraman';

const SANTA_POSITION_CLASSES: Record<SantaHatVariant, string> = {
  king: 'pointer-events-none absolute -top-[16%] left-1/2 z-10 w-[58%] -translate-x-1/2 -rotate-6 drop-shadow-[0_2px_4px_rgba(0,0,0,0.65)]',
  sans: 'pointer-events-none absolute -top-[8%] left-1/2 z-10 w-[58%] -translate-x-1/2 -rotate-6 drop-shadow-[0_2px_5px_rgba(0,0,0,0.75)]',
  sidious:
    'pointer-events-none absolute -top-[8%] left-1/2 z-10 w-[56%] -translate-x-1/2 -rotate-6 drop-shadow-[0_2px_5px_rgba(0,0,0,0.75)]',
  eye_of_cthulhu:
    'pointer-events-none absolute top-[1%] left-1/2 z-10 w-[38%] -translate-x-1/2 -rotate-6 drop-shadow-[0_3px_6px_rgba(0,0,0,0.7)]',
  thanos:
    'pointer-events-none absolute -top-[3%] left-1/2 z-10 w-[40%] -translate-x-1/2 -rotate-6 drop-shadow-[0_3px_6px_rgba(0,0,0,0.75)]',
  megatron:
    'pointer-events-none absolute -top-[4%] left-1/2 z-10 w-[40%] -translate-x-1/2 -rotate-6 drop-shadow-[0_3px_6px_rgba(0,0,0,0.75)]',
  king_kong:
    'pointer-events-none absolute -top-[3%] left-1/2 z-10 w-[42%] -translate-x-1/2 -rotate-6 drop-shadow-[0_3px_6px_rgba(0,0,0,0.75)]',
  godzilla:
    'pointer-events-none absolute -top-[4%] left-1/2 z-10 w-[40%] -translate-x-1/2 -rotate-6 drop-shadow-[0_3px_6px_rgba(0,0,0,0.75)]',
  titan_cameraman:
    'pointer-events-none absolute -top-[4%] left-1/2 z-10 w-[38%] -translate-x-1/2 -rotate-6 drop-shadow-[0_3px_6px_rgba(0,0,0,0.75)]',
  // Wall of Flesh is 8x1 at row 0 -> keep hat tucked cleanly INSIDE top row so it never clips or overlaps garland!
  wall_of_flesh:
    'pointer-events-none absolute top-[2px] left-1/2 z-10 h-[62%] w-auto -translate-x-1/2 -rotate-3 drop-shadow-[0_2px_5px_rgba(0,0,0,0.85)]',
};

/**
 * Festive vector mini Santa Hat rendered in New Year season over Kings and Bosses.
 * Uses React useId() for all <defs> gradients (zero static ID collisions).
 */
export const SantaHatOverlay: React.FC<{
  variant?: SantaHatVariant;
  className?: string;
}> = ({ variant = 'king', className }) => {
  const uid = useId().replace(/[^a-zA-Z0-9_-]/g, '_');
  const redGradId = `bb-santa-red-${uid}`;
  const furGradId = `bb-santa-fur-${uid}`;

  return (
    <svg
      viewBox="0 0 64 46"
      data-testid={`santa-hat-${variant}`}
      className={className ?? SANTA_POSITION_CLASSES[variant]}
      fill="none"
      xmlns="http://www.w3.org/2000/svg"
      aria-hidden="true"
    >
      <defs>
        <linearGradient id={redGradId} x1="12" y1="6" x2="52" y2="34" gradientUnits="userSpaceOnUse">
          <stop offset="0%" stopColor="#ef4444" />
          <stop offset="65%" stopColor="#dc2626" />
          <stop offset="100%" stopColor="#991b1b" />
        </linearGradient>
        <linearGradient id={furGradId} x1="8" y1="30" x2="56" y2="42" gradientUnits="userSpaceOnUse">
          <stop offset="0%" stopColor="#ffffff" />
          <stop offset="100%" stopColor="#dbeafe" />
        </linearGradient>
      </defs>

      {/* Red curved hat body */}
      <path
        d="M12 34 C15 17, 29 5, 45 9 C51 10.5, 55 15, 55 21 C50 18, 45 19.5, 43 24 C45 27, 48 31, 50 34 Z"
        fill={`url(#${redGradId})`}
        stroke="#7f1d1d"
        strokeWidth="1.5"
        strokeLinejoin="round"
      />
      {/* Subtle sheen highlight */}
      <path
        d="M20 26 C23 17, 31 12, 40 12.5"
        stroke="#fca5a5"
        strokeWidth="2"
        strokeLinecap="round"
        opacity="0.55"
      />
      {/* Fluffy white trim cuff */}
      <rect
        x="8"
        y="31"
        width="45"
        height="10.5"
        rx="5.25"
        fill={`url(#${furGradId})`}
        stroke="#cbd5e1"
        strokeWidth="1.2"
      />
      {/* Fluffy pom-pom */}
      <circle
        cx="55.5"
        cy="21.5"
        r="5.2"
        fill={`url(#${furGradId})`}
        stroke="#cbd5e1"
        strokeWidth="1.1"
      />
    </svg>
  );
};

const GARLAND_TILE_BULBS: ReadonlyArray<{
  x: number;
  y: number;
  color: string;
  glowKey: 'red' | 'amber' | 'cyan' | 'emerald';
  delay: string;
}> = [
  { x: 22, y: 12.5, color: '#ef4444', glowKey: 'red', delay: '0s' },
  { x: 67, y: 12.5, color: '#fbbf24', glowKey: 'amber', delay: '0.55s' },
  { x: 112, y: 12.5, color: '#22d3ee', glowKey: 'cyan', delay: '1.1s' },
  { x: 157, y: 12.5, color: '#34d399', glowKey: 'emerald', delay: '1.65s' },
];

/**
 * Slim non-interactive festive fairy-light garland rendered along header/board top edges in New Year season.
 * Uses a seamless userSpaceOnUse SVG <pattern> (180x22 px, 1:1 aspect ratio) so bulbs stay perfectly
 * round/teardrop without horizontal stretching on 360px, 1366px, 1920px, or 4K viewports!
 * Strictly pointer-events-none, zero horizontal overflow, all <defs> IDs via React useId().
 */
export const HolidayGarland: React.FC<{ className?: string; testId?: string }> = ({
  className = 'pointer-events-none w-full overflow-hidden',
  testId = 'holiday-garland',
}) => {
  const uid = useId().replace(/[^a-zA-Z0-9_-]/g, '_');
  const patternId = `bb-garland-pat-${uid}`;
  const glowIds = {
    red: `bb-garland-red-${uid}`,
    amber: `bb-garland-amber-${uid}`,
    cyan: `bb-garland-cyan-${uid}`,
    emerald: `bb-garland-emerald-${uid}`,
  };

  return (
    <div data-testid={testId} className={className} aria-hidden="true">
      <svg
        width="100%"
        height="22"
        className="block h-[22px] w-full"
        fill="none"
        xmlns="http://www.w3.org/2000/svg"
      >
        <defs>
          <radialGradient id={glowIds.red} cx="50%" cy="50%" r="50%">
            <stop offset="0%" stopColor="#ef4444" stopOpacity="0.65" />
            <stop offset="60%" stopColor="#ef4444" stopOpacity="0.22" />
            <stop offset="100%" stopColor="#ef4444" stopOpacity="0" />
          </radialGradient>
          <radialGradient id={glowIds.amber} cx="50%" cy="50%" r="50%">
            <stop offset="0%" stopColor="#fbbf24" stopOpacity="0.65" />
            <stop offset="60%" stopColor="#fbbf24" stopOpacity="0.22" />
            <stop offset="100%" stopColor="#fbbf24" stopOpacity="0" />
          </radialGradient>
          <radialGradient id={glowIds.cyan} cx="50%" cy="50%" r="50%">
            <stop offset="0%" stopColor="#22d3ee" stopOpacity="0.65" />
            <stop offset="60%" stopColor="#22d3ee" stopOpacity="0.22" />
            <stop offset="100%" stopColor="#22d3ee" stopOpacity="0" />
          </radialGradient>
          <radialGradient id={glowIds.emerald} cx="50%" cy="50%" r="50%">
            <stop offset="0%" stopColor="#34d399" stopOpacity="0.65" />
            <stop offset="60%" stopColor="#34d399" stopOpacity="0.22" />
            <stop offset="100%" stopColor="#34d399" stopOpacity="0" />
          </radialGradient>

          <pattern
            id={patternId}
            width="180"
            height="22"
            patternUnits="userSpaceOnUse"
          >
            {/* Natural draped wire connecting seamlessly at x=0 and x=180 */}
            <path
              d="M0 4 Q22.5 11.5 45 4 Q67.5 11.5 90 4 Q112.5 11.5 135 4 Q157.5 11.5 180 4"
              stroke="#1e3a2f"
              strokeWidth="1.6"
              strokeLinecap="round"
            />
            {GARLAND_TILE_BULBS.map((b, idx) => (
              <g
                key={idx}
                className="bb-garland-bulb"
                style={{ animationDelay: b.delay }}
              >
                {/* Soft circular radial glow (never clipped or stretched) */}
                <circle cx={b.x} cy={b.y} r="8.5" fill={`url(#${glowIds[b.glowKey]})`} />
                {/* Lamp socket */}
                <rect x={b.x - 1.5} y={b.y - 5.4} width="3" height="2.4" rx="0.6" fill="#475569" />
                {/* Proportion-locked teardrop/round bulb */}
                <ellipse cx={b.x} cy={b.y} rx="3.2" ry="4.2" fill={b.color} />
                {/* Crisp specular highlight */}
                <circle cx={b.x - 1} cy={b.y - 1.3} r="1.05" fill="#ffffff" fillOpacity="0.85" />
              </g>
            ))}
          </pattern>
        </defs>

        <rect x="0" y="0" width="100%" height="22" fill={`url(#${patternId})`} />
      </svg>
    </div>
  );
};

import React, { useId } from 'react';
import { Team, UnitId } from '../../engine/types';

interface AvengersIconProps {
  unitId: UnitId;
  team?: Team;
  className?: string;
}

/**
 * Hand-crafted vector SVG portraits for the 6 Avengers heroes (Wave 3 v1.5.0).
 * Every <defs> gradient/filter ID uses React useId() for zero DOM ID collisions.
 */
export const AvengersIcon: React.FC<AvengersIconProps> = ({
  unitId,
  team = 'white',
  className = 'w-full h-full',
}) => {
  const uid = useId().replace(/[^a-zA-Z0-9_-]/g, '_');
  const ringId = `av-ring-${unitId}-${uid}`;
  const bgId = `av-bg-${unitId}-${uid}`;
  const accentId = `av-acc-${unitId}-${uid}`;
  const glowId = `av-glow-${unitId}-${uid}`;

  const ringPrimary = team === 'white' ? '#38bdf8' : '#f43f5e';
  const ringSecondary = team === 'white' ? '#2563eb' : '#9f1239';

  return (
    <svg
      viewBox="0 0 64 64"
      className={className}
      fill="none"
      xmlns="http://www.w3.org/2000/svg"
      aria-hidden="true"
    >
      <defs>
        <linearGradient id={ringId} x1="0" y1="0" x2="64" y2="64" gradientUnits="userSpaceOnUse">
          <stop offset="0%" stopColor={ringPrimary} />
          <stop offset="100%" stopColor={ringSecondary} />
        </linearGradient>
        <radialGradient id={bgId} cx="50%" cy="38%" r="58%">
          <stop offset="0%" stopColor={team === 'white' ? '#172554' : '#3b0724'} />
          <stop offset="100%" stopColor={team === 'white' ? '#091124' : '#1b0714'} />
        </radialGradient>
        <linearGradient id={accentId} x1="12" y1="10" x2="52" y2="56" gradientUnits="userSpaceOnUse">
          <stop
            offset="0%"
            stopColor={
              unitId === 'av_hulk'
                ? '#4ade80'
                : unitId === 'av_ironman'
                  ? '#fde047'
                  : unitId === 'av_thor'
                    ? '#7dd3fc'
                    : unitId === 'av_strange'
                      ? '#fbbf24'
                      : '#f87171'
            }
          />
          <stop
            offset="100%"
            stopColor={
              unitId === 'av_hulk'
                ? '#15803d'
                : unitId === 'av_ironman'
                  ? '#b91c1c'
                  : unitId === 'av_thor'
                    ? '#1d4ed8'
                    : unitId === 'av_strange'
                      ? '#b45309'
                      : '#991b1b'
            }
          />
        </linearGradient>
        <radialGradient id={glowId} cx="50%" cy="50%" r="50%">
          <stop offset="0%" stopColor="#38bdf8" stopOpacity="0.95" />
          <stop offset="100%" stopColor="#0284c7" stopOpacity="0" />
        </radialGradient>
      </defs>

      <circle cx="32" cy="32" r="29" fill={`url(#${bgId})`} stroke={`url(#${ringId})`} strokeWidth="2.8" />

      {/* ANT-MAN (Pawn) — Silver/Red Pym Helmet with glowing crimson lenses & antennae */}
      {unitId === 'av_antman' && (
        <g>
          <path d="M22 16 L17 9 M42 16 L47 9" stroke="#cbd5e1" strokeWidth="2.2" strokeLinecap="round" />
          <circle cx="17" cy="9" r="1.8" fill="#ef4444" />
          <circle cx="47" cy="9" r="1.8" fill="#ef4444" />
          <path
            d="M18 32 C18 19, 25 14, 32 14 C39 14, 46 19, 46 32 L44 48 C40 53, 24 53, 20 48 Z"
            fill="#cbd5e1"
            stroke="#475569"
            strokeWidth="1.8"
          />
          <path d="M26 15 H38 L36 28 H28 Z" fill={`url(#${accentId})`} />
          <path d="M19 30 C23 26, 28 27, 30 31 C27 35, 22 35, 19 30 Z" fill="#ef4444" stroke="#7f1d1d" strokeWidth="1.2" />
          <path d="M45 30 C41 26, 36 27, 34 31 C37 35, 42 35, 45 30 Z" fill="#ef4444" stroke="#7f1d1d" strokeWidth="1.2" />
          <rect x="26" y="38" width="12" height="10" rx="3" fill="#334155" stroke="#94a3b8" strokeWidth="1.2" />
          <line x1="29" y1="41" x2="35" y2="41" stroke="#cbd5e1" strokeWidth="1.3" />
          <line x1="29" y1="45" x2="35" y2="45" stroke="#cbd5e1" strokeWidth="1.3" />
        </g>
      )}

      {/* HULK (Rook) — Heavy gamma brow, messy black hair, roaring green jaw */}
      {unitId === 'av_hulk' && (
        <g>
          <path d="M14 50 C14 38, 19 33, 32 33 C45 33, 50 38, 50 50 Z" fill="#166534" />
          <path
            d="M17 31 C17 18, 23 14, 32 14 C41 14, 47 18, 47 31 L45 45 C42 51, 22 51, 19 45 Z"
            fill={`url(#${accentId})`}
            stroke="#14532d"
            strokeWidth="1.8"
          />
          <path d="M17 25 L20 14 L26 18 L32 12 L38 18 L44 14 L47 25 C41 21, 23 21, 17 25 Z" fill="#0f172a" />
          <path d="M21 28 L30 31 M43 28 L34 31" stroke="#052e16" strokeWidth="2.6" strokeLinecap="round" />
          <rect x="22" y="31" width="6" height="3" rx="1" fill="#ecfccb" />
          <rect x="36" y="31" width="6" height="3" rx="1" fill="#ecfccb" />
          <rect x="24" y="39" width="16" height="6" rx="2" fill="#052e16" />
          <path d="M26 40 H38 M26 44 H38" stroke="#f8fafc" strokeWidth="2" strokeDasharray="2.5 1.5" />
        </g>
      )}

      {/* SPIDER-MAN (Knight) — Iconic crimson web mask with bold white-rimmed black lenses */}
      {unitId === 'av_spiderman' && (
        <g>
          <path
            d="M18 30 C18 16, 25 12, 32 12 C39 12, 46 16, 46 30 C46 43, 39 52, 32 53 C25 52, 18 43, 18 30 Z"
            fill={`url(#${accentId})`}
            stroke="#7f1d1d"
            strokeWidth="1.8"
          />
          <g stroke="#1e293b" strokeWidth="0.9" opacity="0.65">
            <line x1="32" y1="12" x2="32" y2="53" />
            <line x1="18" y1="30" x2="46" y2="30" />
            <line x1="21" y1="18" x2="43" y2="44" />
            <line x1="43" y1="18" x2="21" y2="44" />
            <ellipse cx="32" cy="31" rx="9" ry="12" />
          </g>
          <path d="M20 27 C23 24, 29 27, 30 34 C25 36, 20 33, 20 27 Z" fill="#ffffff" stroke="#0f172a" strokeWidth="2.4" />
          <path d="M44 27 C41 24, 35 27, 34 34 C39 36, 44 33, 44 27 Z" fill="#ffffff" stroke="#0f172a" strokeWidth="2.4" />
        </g>
      )}

      {/* DOCTOR STRANGE (Bishop) — High crimson cloak collar, silver temples, Eye of Agamotto */}
      {unitId === 'av_strange' && (
        <g>
          <path d="M12 50 L16 24 L25 32 L32 30 L39 32 L48 24 L52 50 Z" fill="#b91c1c" stroke="#7f1d1d" strokeWidth="1.6" />
          <ellipse cx="32" cy="29" rx="11" ry="13" fill="#fed7aa" stroke="#9a3412" strokeWidth="1.4" />
          <path d="M21 25 C21 15, 26 13, 32 13 C38 13, 43 15, 43 25 C39 20, 25 20, 21 25 Z" fill="#0f172a" />
          <path d="M21 23 L24 27 M43 23 L40 27" stroke="#e2e8f0" strokeWidth="2" strokeLinecap="round" />
          <circle cx="28" cy="28" r="1.5" fill="#0f172a" />
          <circle cx="36" cy="28" r="1.5" fill="#0f172a" />
          <path d="M28 36 Q32 39 36 36 M32 38 V41" stroke="#0f172a" strokeWidth="1.8" strokeLinecap="round" />
          {/* Eye of Agamotto + mystic mandala */}
          <circle cx="32" cy="46" r="5" fill={`url(#${accentId})`} stroke="#fef08a" strokeWidth="1.3" />
          <circle cx="32" cy="46" r="2.2" fill="#22c55e" />
        </g>
      )}

      {/* THOR (Queen) — Winged Asgardian helmet, beard, glowing lightning eyes & Mjolnir */}
      {unitId === 'av_thor' && (
        <g>
          <path d="M13 52 L17 36 L47 36 L51 52 Z" fill="#991b1b" />
          <ellipse cx="32" cy="31" rx="11" ry="12" fill="#fde68a" stroke="#92400e" strokeWidth="1.3" />
          {/* Winged Silver Helmet */}
          <path d="M20 27 C20 15, 26 12, 32 12 C38 12, 44 15, 44 27 Z" fill="#cbd5e1" stroke="#475569" strokeWidth="1.6" />
          <path d="M20 23 L10 14 L13 24 L20 27 Z" fill="#e2e8f0" stroke="#64748b" strokeWidth="1.2" />
          <path d="M44 23 L54 14 L51 24 L44 27 Z" fill="#e2e8f0" stroke="#64748b" strokeWidth="1.2" />
          <circle cx="27.5" cy="30" r="2" fill="#38bdf8" />
          <circle cx="36.5" cy="30" r="2" fill="#38bdf8" />
          <path d="M23 36 C26 43, 38 43, 41 36 C37 40, 27 40, 23 36 Z" fill="#d97706" />
          {/* Mjolnir spark */}
          <rect x="42" y="42" width="10" height="7" rx="1.5" fill="#94a3b8" stroke="#38bdf8" strokeWidth="1.2" />
          <line x1="47" y1="49" x2="47" y2="55" stroke="#78350f" strokeWidth="2.2" />
        </g>
      )}

      {/* IRON MAN (King) — Crimson & Gold Mark LXXXV Faceplate + glowing cyan eyes & Arc Reactor */}
      {unitId === 'av_ironman' && (
        <g>
          <path
            d="M19 25 C19 15, 25 11, 32 11 C39 11, 45 15, 45 25 L43 44 C39 50, 25 50, 21 44 Z"
            fill="#b91c1c"
            stroke="#7f1d1d"
            strokeWidth="1.8"
          />
          <path
            d="M23 19 H41 L40 39 L35 45 H29 L24 39 Z"
            fill="#facc15"
            stroke="#a16207"
            strokeWidth="1.4"
          />
          <path d="M26 11 L28 19 H36 L38 11" fill="#b91c1c" />
          <rect x="24.5" y="26" width="6" height="3" rx="1" fill="#38bdf8" />
          <rect x="33.5" y="26" width="6" height="3" rx="1" fill="#38bdf8" />
          <path d="M28 38 H36" stroke="#78350f" strokeWidth="1.8" strokeLinecap="round" />
          {/* Arc Reactor glow below chin */}
          <circle cx="32" cy="52" r="5" fill={`url(#${glowId})`} />
          <polygon points="32,49 35,54 29,54" fill="#e0f2fe" stroke="#38bdf8" strokeWidth="1" />
        </g>
      )}
    </svg>
  );
};

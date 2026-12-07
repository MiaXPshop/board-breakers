import React, { useId } from 'react';
import { Team, UnitId } from '../../engine/types';

interface SkibidiIconProps {
  unitId: UnitId;
  team?: Team;
  className?: string;
}

/**
 * Hand-crafted vector portraits for the Skibidi Toilets faction (Wave 4 v1.5.0).
 * Every SVG <defs> ID uses React useId() (zero static ID collisions).
 */
export const SkibidiIcon: React.FC<SkibidiIconProps> = ({
  unitId,
  team = 'white',
  className = 'w-full h-full',
}) => {
  const uid = useId().replace(/[^a-zA-Z0-9_-]/g, '_');
  const ringPrimary = team === 'white' ? '#facc15' : '#f43f5e';
  const ringSecondary = team === 'white' ? '#f97316' : '#c026d3';
  const bgInner = team === 'white' ? '#2c2208' : '#2d0c1e';
  const bgOuter = team === 'white' ? '#171104' : '#160711';

  const ringId = `sk-ring-${unitId}-${uid}`;
  const bgId = `sk-bg-${unitId}-${uid}`;
  const porcelainId = `sk-porc-${unitId}-${uid}`;

  return (
    <svg
      viewBox="0 0 64 64"
      className={className}
      fill="none"
      xmlns="http://www.w3.org/2000/svg"
      aria-hidden="true"
    >
      <defs>
        <linearGradient id={ringId} x1="0" y1="0" x2="64" y2="64">
          <stop offset="0%" stopColor={ringPrimary} />
          <stop offset="100%" stopColor={ringSecondary} />
        </linearGradient>
        <radialGradient id={bgId} cx="50%" cy="40%" r="58%">
          <stop offset="0%" stopColor={bgInner} />
          <stop offset="100%" stopColor={bgOuter} />
        </radialGradient>
        <linearGradient id={porcelainId} x1="16" y1="30" x2="48" y2="54" gradientUnits="userSpaceOnUse">
          <stop offset="0%" stopColor="#ffffff" />
          <stop offset="65%" stopColor="#e2e8f0" />
          <stop offset="100%" stopColor="#94a3b8" />
        </linearGradient>
      </defs>

      <circle cx="32" cy="32" r="29" fill={`url(#${bgId})`} stroke={`url(#${ringId})`} strokeWidth="2.8" />
      <circle cx="32" cy="32" r="25.5" stroke={ringPrimary} strokeOpacity="0.25" strokeWidth="1" />

      {unitId === 'sk_regular' && (
        <g>
          {/* Classic porcelain base & tank */}
          <rect x="20" y="29" width="24" height="10" rx="2" fill="#cbd5e1" stroke="#64748b" strokeWidth="1.2" />
          <path d="M18 37 H46 L42 51 Q32 54 22 51 Z" fill={`url(#${porcelainId})`} stroke="#64748b" strokeWidth="1.5" />
          {/* Head emerging */}
          <ellipse cx="32" cy="24" rx="9" ry="10.5" fill="#fed7aa" stroke="#9a3412" strokeWidth="1.3" />
          <path d="M23 20 Q32 13 41 20 Q38 15 26 15 Z" fill="#451a03" />
          {/* Goofy wide grin & eyes */}
          <circle cx="28.5" cy="23" r="1.8" fill="#0f172a" />
          <circle cx="35.5" cy="23" r="1.8" fill="#0f172a" />
          <path d="M26.5 28.5 Q32 32.5 37.5 28.5 Z" fill="#ffffff" stroke="#7c2d12" strokeWidth="1.1" />
        </g>
      )}

      {unitId === 'sk_armored' && (
        <g>
          {/* Steel armored cistern & bolted plates */}
          <rect x="17" y="27" width="30" height="12" rx="2" fill="#475569" stroke="#cbd5e1" strokeWidth="1.5" />
          <path d="M16 37 H48 L43 52 Q32 55 21 52 Z" fill="#334155" stroke="#94a3b8" strokeWidth="1.8" />
          <circle cx="22" cy="43" r="1.5" fill="#e2e8f0" />
          <circle cx="42" cy="43" r="1.5" fill="#e2e8f0" />
          <circle cx="32" cy="48" r="1.6" fill="#38bdf8" />
          {/* Helmeted head */}
          <ellipse cx="32" cy="24" rx="9" ry="9.5" fill="#fdba74" stroke="#475569" strokeWidth="1.3" />
          <path d="M21 23 Q22 12 32 12 Q42 12 43 23 Z" fill="#64748b" stroke="#e2e8f0" strokeWidth="1.4" />
          <rect x="25" y="22.5" width="14" height="3.2" rx="1" fill="#0f172a" />
          <circle cx="29" cy="24" r="1.1" fill="#38bdf8" />
          <circle cx="35" cy="24" r="1.1" fill="#38bdf8" />
        </g>
      )}

      {unitId === 'sk_glitch' && (
        <g>
          {/* Glitch cyan/magenta motion echo lines */}
          <line x1="10" y1="24" x2="22" y2="24" stroke="#22d3ee" strokeWidth="2" strokeLinecap="round" />
          <line x1="42" y1="20" x2="54" y2="20" stroke="#e879f9" strokeWidth="2" strokeLinecap="round" />
          <line x1="12" y1="42" x2="21" y2="42" stroke="#e879f9" strokeWidth="1.8" strokeLinecap="round" />
          {/* Sleek dark-neon base */}
          <path d="M18 37 H46 L42 51 Q32 54 22 51 Z" fill="#1e293b" stroke="#22d3ee" strokeWidth="1.8" />
          {/* Glitching head */}
          <ellipse cx="33.5" cy="24" rx="8.5" ry="9.5" fill="#22d3ee" fillOpacity="0.45" />
          <ellipse cx="30.5" cy="24" rx="8.5" ry="9.5" fill="#e879f9" fillOpacity="0.4" />
          <ellipse cx="32" cy="24" rx="8.5" ry="9.5" fill="#fed7aa" stroke="#22d3ee" strokeWidth="1.4" />
          <circle cx="28.5" cy="23" r="2" fill="#06b6d4" />
          <circle cx="35.5" cy="23" r="2" fill="#e879f9" />
          <path d="M27 28.5 L30 27 L33 29.5 L37 27.5" stroke="#0f172a" strokeWidth="1.6" strokeLinecap="round" />
        </g>
      )}

      {unitId === 'sk_scientist' && (
        <g>
          {/* Cyber claws & glowing emerald emitter */}
          <path d="M14 44 L10 34 L16 32" stroke="#94a3b8" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round" />
          <path d="M50 44 L54 34 L48 32" stroke="#94a3b8" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round" />
          <path d="M18 37 H46 L42 52 Q32 54 22 52 Z" fill={`url(#${porcelainId})`} stroke="#10b981" strokeWidth="1.6" />
          <circle cx="32" cy="44" r="3.5" fill="#10b981" />
          {/* Scientist head with wild white hair & cyber glasses */}
          <ellipse cx="32" cy="24" rx="9" ry="10" fill="#fed7aa" stroke="#475569" strokeWidth="1.2" />
          <path d="M21 20 L24 12 L29 16 L32 10 L35 16 L40 12 L43 20" stroke="#f8fafc" strokeWidth="2.6" strokeLinecap="round" strokeLinejoin="round" />
          <rect x="24" y="21" width="6.5" height="4.5" rx="1" fill="#064e3b" stroke="#34d399" strokeWidth="1.2" />
          <rect x="33.5" y="21" width="6.5" height="4.5" rx="1" fill="#064e3b" stroke="#34d399" strokeWidth="1.2" />
          <line x1="30.5" y1="23" x2="33.5" y2="23" stroke="#34d399" strokeWidth="1.2" />
        </g>
      )}

      {unitId === 'sk_saw' && (
        <g>
          {/* Twin spinning buzzsaw blades on flanks */}
          <circle cx="14" cy="38" r="7.5" fill="#cbd5e1" stroke="#f97316" strokeWidth="2" strokeDasharray="3 2" />
          <circle cx="14" cy="38" r="2.2" fill="#ef4444" />
          <circle cx="50" cy="38" r="7.5" fill="#cbd5e1" stroke="#f97316" strokeWidth="2" strokeDasharray="3 2" />
          <circle cx="50" cy="38" r="2.2" fill="#ef4444" />
          {/* Heavy reinforced toilet chassis */}
          <path d="M19 37 H45 L41 52 Q32 54 23 52 Z" fill="#334155" stroke="#fb923c" strokeWidth="1.8" />
          {/* Menacing head with sunglasses */}
          <ellipse cx="32" cy="24" rx="9" ry="10" fill="#fdba74" stroke="#9a3412" strokeWidth="1.3" />
          <rect x="24" y="20.5" width="16" height="4.8" rx="1.5" fill="#0f172a" stroke="#f97316" strokeWidth="1.1" />
          <path d="M27 29.5 Q32 27 37 29.5" stroke="#7c2d12" strokeWidth="1.8" strokeLinecap="round" />
        </g>
      )}

      {unitId === 'sk_gman' && (
        <g>
          {/* G-Man Skibidi (King): golden armored chassis + twin laser cannons + glowing yellow laser eyes! */}
          <rect x="11" y="34" width="7" height="12" rx="2" fill="#475569" stroke="#facc15" strokeWidth="1.3" />
          <rect x="46" y="34" width="7" height="12" rx="2" fill="#475569" stroke="#facc15" strokeWidth="1.3" />
          <circle cx="14.5" cy="37" r="1.8" fill="#facc15" />
          <circle cx="49.5" cy="37" r="1.8" fill="#facc15" />
          {/* Golden-trimmed boss cistern */}
          <path d="M18 36 H46 L42 53 Q32 56 22 53 Z" fill="#1e293b" stroke="#fbbf24" strokeWidth="2.1" />
          <polygon points="32,40 36,45 32,50 28,45" fill="#facc15" />
          {/* Iconic G-Man head */}
          <ellipse cx="32" cy="23" rx="9.5" ry="11" fill="#fed7aa" stroke="#b45309" strokeWidth="1.4" />
          <path d="M23 18 Q32 10 41 18 L39 14 Q32 11 25 14 Z" fill="#334155" />
          {/* Glowing yellow laser eyes */}
          <circle cx="28" cy="22" r="2.6" fill="#facc15" />
          <circle cx="36" cy="22" r="2.6" fill="#facc15" />
          <circle cx="28" cy="22" r="1.1" fill="#ffffff" />
          <circle cx="36" cy="22" r="1.1" fill="#ffffff" />
          <path d="M26.5 28.5 Q32 32 37.5 28.5" stroke="#451a03" strokeWidth="1.7" strokeLinecap="round" />
        </g>
      )}
    </svg>
  );
};

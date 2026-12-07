import React, { useId } from 'react';
import { Team, UnitId } from '../../engine/types';

interface BlackOrderIconProps {
  unitId: UnitId;
  team?: Team;
  className?: string;
}

/**
 * Custom hand-crafted SVG portraits for all 6 Black Order units
 * (Outrider, Cull Obsidian, Proxima Midnight, Supergiant, Corvus Glaive, Ebony Maw).
 * Every <defs> ID uses React useId() to guarantee zero collisions.
 */
export const BlackOrderIcon: React.FC<BlackOrderIconProps> = ({
  unitId,
  team = 'white',
  className = 'w-full h-full',
}) => {
  const uid = useId().replace(/[^a-zA-Z0-9_-]/g, '_');
  const ringId = `bo-ring-${unitId}-${uid}`;
  const bgId = `bo-bg-${unitId}-${uid}`;
  const glowId = `bo-glow-${unitId}-${uid}`;

  const ringA = team === 'white' ? '#a855f7' : '#f43f5e';
  const ringB = team === 'white' ? '#facc15' : '#7e22ce';
  const bgCore = team === 'white' ? '#231340' : '#2e0b22';

  return (
    <svg
      viewBox="0 0 64 64"
      className={className}
      fill="none"
      xmlns="http://www.w3.org/2000/svg"
      aria-hidden="true"
    >
      <defs>
        <linearGradient id={ringId} x1="4" y1="4" x2="60" y2="60" gradientUnits="userSpaceOnUse">
          <stop offset="0%" stopColor={ringA} />
          <stop offset="100%" stopColor={ringB} />
        </linearGradient>
        <radialGradient id={bgId} cx="50%" cy="40%" r="60%">
          <stop offset="0%" stopColor={bgCore} />
          <stop offset="100%" stopColor="#090514" />
        </radialGradient>
        <radialGradient id={glowId} cx="50%" cy="50%" r="50%">
          <stop offset="0%" stopColor="#e879f9" stopOpacity="0.6" />
          <stop offset="100%" stopColor="#581c87" stopOpacity="0" />
        </radialGradient>
      </defs>

      <circle cx="32" cy="32" r="29" fill={`url(#${bgId})`} stroke={`url(#${ringId})`} strokeWidth="3" />
      <circle cx="32" cy="32" r="25.5" stroke={ringA} strokeOpacity="0.25" strokeWidth="1" />

      {/* OUTRIDER (Pawn) — feral alien hound with clawed limbs & golden jagged maw */}
      {unitId === 'bo_outrider' && (
        <g>
          <path d="M16 52 L21 38 L43 38 L48 52 Q32 57 16 52 Z" fill="#1e1b2e" stroke="#6d28d9" strokeWidth="1.4" />
          {/* Feral eyeless alien head */}
          <ellipse cx="32" cy="27" rx="12" ry="13.5" fill="#2e2640" stroke="#7c3aed" strokeWidth="1.6" />
          {/* Ridge crests */}
          <path d="M24 16 L28 24 M32 14 L32 23 M40 16 L36 24" stroke="#a78bfa" strokeWidth="1.6" strokeLinecap="round" />
          {/* Glowing golden jagged fangs */}
          <path d="M22 30 Q32 39 42 30 Q32 33 22 30 Z" fill="#09090b" stroke="#f59e0b" strokeWidth="1.3" />
          <polygon points="24,31 26,35 28,31" fill="#fef08a" />
          <polygon points="30,32 32,36.5 34,32" fill="#fef08a" />
          <polygon points="36,31 38,35 40,31" fill="#fef08a" />
          {/* Claws */}
          <path d="M14 42 L19 36 M50 42 L45 36" stroke="#c4b5fd" strokeWidth="2.2" strokeLinecap="round" />
        </g>
      )}

      {/* CULL OBSIDIAN (Rook) — massive armored titan + golden chain hammer */}
      {unitId === 'bo_cull' && (
        <g>
          {/* Massive armored shoulders */}
          <path d="M11 53 L16 35 L48 35 L53 53 Q32 58 11 53 Z" fill="#334155" stroke="#d97706" strokeWidth="2" />
          {/* Golden sash & chest plate */}
          <path d="M20 36 L44 52" stroke="#f59e0b" strokeWidth="4" />
          {/* Broad brute head */}
          <rect x="21" y="15" width="22" height="22" rx="7" fill="#64748b" stroke="#1e293b" strokeWidth="1.8" />
          {/* Heavy brow & glowing orange eyes */}
          <path d="M22 22 L42 22" stroke="#1e293b" strokeWidth="3" />
          <rect x="25" y="23.5" width="4.5" height="2.4" rx="1" fill="#f97316" />
          <rect x="34.5" y="23.5" width="4.5" height="2.4" rx="1" fill="#f97316" />
          {/* Armored jaw */}
          <path d="M24 31 L40 31 L38 36 L26 36 Z" fill="#475569" stroke="#f59e0b" strokeWidth="1.2" />
          {/* Chain hammer head */}
          <rect x="47" y="15" width="8" height="11" rx="2" fill="#f59e0b" stroke="#fef08a" strokeWidth="1.2" />
          <line x1="51" y1="26" x2="49" y2="38" stroke="#94a3b8" strokeWidth="2.2" strokeDasharray="3 2" />
        </g>
      )}

      {/* PROXIMA MIDNIGHT (Knight) — horned battle helm & glowing cyan energy spear */}
      {unitId === 'bo_proxima' && (
        <g>
          {/* Glowing cyan spear */}
          <line x1="50" y1="11" x2="46" y2="49" stroke="#38bdf8" strokeWidth="2.8" strokeLinecap="round" />
          <polygon points="50,8 54,18 46,18" fill="#22d3ee" stroke="#e0f2fe" strokeWidth="1" />
          {/* Dark battle armor */}
          <path d="M16 53 L22 39 L42 39 L48 53 Q32 58 16 53 Z" fill="#1e293b" stroke="#38bdf8" strokeWidth="1.3" />
          {/* Blue-grey face */}
          <ellipse cx="32" cy="28" rx="10" ry="11.5" fill="#94a3b8" stroke="#1e293b" strokeWidth="1.5" />
          {/* Iconic swept twin-horned battle helmet */}
          <path
            d="M17 13 L23 24 L32 18 L41 24 L47 13 L43 27 C41 21 23 21 21 27 Z"
            fill="#0f172a"
            stroke="#38bdf8"
            strokeWidth="1.4"
            strokeLinejoin="round"
          />
          {/* Piercing cyan eyes */}
          <ellipse cx="28" cy="27.5" rx="2.3" ry="1.3" fill="#22d3ee" />
          <ellipse cx="36" cy="27.5" rx="2.3" ry="1.3" fill="#22d3ee" />
          <path d="M29 33.5 H35" stroke="#1e293b" strokeWidth="1.6" strokeLinecap="round" />
        </g>
      )}

      {/* SUPERGIANT (Bishop) — psychic magenta aura, pale visage & floating mental rings */}
      {unitId === 'bo_supergiant' && (
        <g>
          <circle cx="32" cy="28" r="21" fill={`url(#${glowId})`} />
          {/* Flowing dark-violet robes */}
          <path d="M16 53 L22 38 L42 38 L48 53 Q32 58 16 53 Z" fill="#3b0764" stroke="#e879f9" strokeWidth="1.3" />
          {/* Flowing dark hair */}
          <path d="M18 35 C16 14 48 14 46 35 L42 39 L22 39 Z" fill="#1e1b4b" />
          {/* Pale face */}
          <ellipse cx="32" cy="27" rx="9.5" ry="11" fill="#e2e8f0" />
          {/* Glowing psychic magenta eyes */}
          <ellipse cx="28" cy="26.5" rx="2.6" ry="1.6" fill="#ec4899" />
          <ellipse cx="36" cy="26.5" rx="2.6" ry="1.6" fill="#ec4899" />
          <circle cx="28" cy="26.5" r="0.9" fill="#ffffff" />
          <circle cx="36" cy="26.5" r="0.9" fill="#ffffff" />
          {/* Psychic halo arcs */}
          <path d="M14 23 A18 18 0 0 1 50 23" stroke="#f472b6" strokeWidth="1.5" strokeDasharray="4 3" />
          <circle cx="32" cy="18" r="2" fill="#f0abfc" />
        </g>
      )}

      {/* CORVUS GLAIVE (Queen) — hooded reaper cloak + golden Immortal Glaive */}
      {unitId === 'bo_corvus' && (
        <g>
          {/* Golden Immortal Glaive */}
          <line x1="14" y1="50" x2="50" y2="14" stroke="#facc15" strokeWidth="2.8" strokeLinecap="round" />
          <path d="M44 12 L55 9 L52 21 L46 18 Z" fill="#fde047" stroke="#b45309" strokeWidth="1.2" />
          {/* Shadowed black-gold hood & cloak */}
          <path d="M14 53 L20 35 L44 35 L50 53 Q32 58 14 53 Z" fill="#18181b" stroke="#eab308" strokeWidth="1.4" />
          <path d="M18 32 C18 13 46 13 46 32 L41 37 L23 37 Z" fill="#27272a" stroke="#ca8a04" strokeWidth="1.6" />
          {/* Gaunt pale face inside hood */}
          <ellipse cx="32" cy="27" rx="8.5" ry="9.5" fill="#cbd5e1" />
          {/* Sharp glowing amber eyes & grim grin */}
          <polygon points="25.5,25 30.5,26.5 26.5,28" fill="#facc15" />
          <polygon points="38.5,25 33.5,26.5 37.5,28" fill="#facc15" />
          <path d="M27.5 32.5 Q32 34.5 36.5 32.5" stroke="#18181b" strokeWidth="1.6" strokeLinecap="round" />
        </g>
      )}

      {/* EBONY MAW (King) — gaunt telekinetic sorcerer with levitating shards */}
      {unitId === 'bo_ebony_maw' && (
        <g>
          {/* Levitating telekinetic stone shards */}
          <polygon points="11,22 15,17 17,24" fill="#c084fc" stroke="#f3e8ff" strokeWidth="0.9" />
          <polygon points="53,22 49,17 47,24" fill="#c084fc" stroke="#f3e8ff" strokeWidth="0.9" />
          <polygon points="13,36 17,33 16,40" fill="#a855f7" />
          <polygon points="51,36 47,33 48,40" fill="#a855f7" />
          {/* Tall black-and-silver collar robe */}
          <path d="M16 53 L20 36 L32 42 L44 36 L48 53 Q32 58 16 53 Z" fill="#1e1b4b" stroke="#a855f7" strokeWidth="1.4" />
          {/* Pale gaunt alien cranium & slicked grey strands */}
          <ellipse cx="32" cy="26" rx="10.5" ry="12.5" fill="#cbd5e1" stroke="#475569" strokeWidth="1.5" />
          <path d="M22 22 C23 14 41 14 42 22" stroke="#64748b" strokeWidth="2.4" strokeLinecap="round" />
          {/* Deep shadowed telekinetic violet eyes */}
          <ellipse cx="27.5" cy="26.5" rx="2.6" ry="1.8" fill="#1e1b4b" />
          <ellipse cx="36.5" cy="26.5" rx="2.6" ry="1.8" fill="#1e1b4b" />
          <circle cx="27.5" cy="26.5" r="1.1" fill="#e879f9" />
          <circle cx="36.5" cy="26.5" r="1.1" fill="#e879f9" />
          {/* Subtle stern mouth */}
          <path d="M28.5 33 H35.5" stroke="#475569" strokeWidth="1.4" strokeLinecap="round" />
        </g>
      )}
    </svg>
  );
};

import React, { useId } from 'react';
import { Team, UnitId } from '../../engine/types';

interface MadnessIconProps {
  unitId: UnitId;
  team?: Team;
  trickyPhase?: 'clown' | 'demon';
  className?: string;
}

/**
 * Custom hand-crafted SVG portraits for all 16 Madness Combat units
 * (iconic cross-face Grunt silhouettes, bandages, goggles, halo, flames).
 * Every <defs> ID uses React `useId()` to prevent DOM collisions.
 */
export const MadnessIcon: React.FC<MadnessIconProps> = ({
  unitId,
  team = 'white',
  trickyPhase = 'clown',
  className = 'w-full h-full',
}) => {
  const uid = useId().replace(/[^a-zA-Z0-9_-]/g, '_');
  const ringId = `mc-ring-${unitId}-${uid}`;
  const bgId = `mc-bg-${unitId}-${uid}`;

  const ringA = team === 'white' ? '#60a5fa' : '#f43f5e';
  const ringB = team === 'white' ? '#e2e8f0' : '#991b1b';
  const bgFill = team === 'white' ? '#192233' : '#261116';

  return (
    <svg
      viewBox="0 0 64 64"
      className={className}
      fill="none"
      xmlns="http://www.w3.org/2000/svg"
      aria-hidden="true"
    >
      <defs>
        <linearGradient id={ringId} x1="6" y1="6" x2="58" y2="58" gradientUnits="userSpaceOnUse">
          <stop offset="0%" stopColor={ringA} />
          <stop offset="100%" stopColor={ringB} />
        </linearGradient>
        <radialGradient id={bgId} cx="50%" cy="40%" r="60%">
          <stop offset="0%" stopColor={bgFill} />
          <stop offset="100%" stopColor="#090a0f" />
        </radialGradient>
      </defs>

      <circle cx="32" cy="32" r="29" fill={`url(#${bgId})`} stroke={`url(#${ringId})`} strokeWidth="3.2" />

      {/* Iconic Madness Grunt Body Base helper (rendered inline per unit) */}
      {(unitId === 'mc_grunt' || unitId === 'mc_grunt_bat') && (
        <g>
          {/* Body */}
          <rect x="23" y="40" width="18" height="14" rx="5" fill="#9ca3af" stroke="#1f2937" strokeWidth="1.8" />
          {/* Head */}
          <ellipse cx="32" cy="27" rx="11" ry="13" fill="#cbd5e1" stroke="#1f2937" strokeWidth="2" />
          {/* Classic Madness Cross Face */}
          <line x1="32" y1="18" x2="32" y2="36" stroke="#111827" strokeWidth="2.4" strokeLinecap="round" />
          <line x1="24" y1="27" x2="40" y2="27" stroke="#111827" strokeWidth="2.4" strokeLinecap="round" />
          {/* Bat for promoted Grunt */}
          {unitId === 'mc_grunt_bat' && (
            <path d="M45 14 L52 17 L44 46 L40 44 Z" fill="#b45309" stroke="#fef08a" strokeWidth="1.2" />
          )}
        </g>
      )}

      {/* MAG AGENT TANK: Giant cracked grey head + red visor */}
      {unitId === 'mc_tank' && (
        <g>
          <rect x="17" y="40" width="30" height="14" rx="4" fill="#475569" stroke="#0f172a" strokeWidth="2" />
          <ellipse cx="32" cy="27" rx="15" ry="15" fill="#64748b" stroke="#0f172a" strokeWidth="2.2" />
          <line x1="32" y1="15" x2="32" y2="39" stroke="#0f172a" strokeWidth="2.8" />
          <line x1="20" y1="27" x2="44" y2="27" stroke="#0f172a" strokeWidth="2.8" />
          {/* Spikes & red tactical goggles */}
          <rect x="22" y="23" width="20" height="6" rx="2" fill="#dc2626" stroke="#0f172a" strokeWidth="1.5" />
          <path d="M23 14 L25 9 L28 14 M36 14 L39 9 L41 14" stroke="#cbd5e1" strokeWidth="2" />
        </g>
      )}

      {/* HANK: Black Coat + Bandages + Glowing Red Goggles */}
      {unitId === 'mc_hank' && (
        <g>
          <path d="M18 54 L22 40 L42 40 L46 54 Z" fill="#111827" stroke="#475569" strokeWidth="1.4" />
          <ellipse cx="32" cy="27" rx="11.5" ry="13.5" fill="#1f2937" stroke="#000" strokeWidth="2" />
          {/* Bandana & mask */}
          <path d="M21 30 L43 30 L41 39 L23 39 Z" fill="#111827" stroke="#64748b" strokeWidth="1.2" />
          {/* Red Goggles */}
          <circle cx="27" cy="26" r="4.2" fill="#ef4444" stroke="#0f172a" strokeWidth="1.8" />
          <circle cx="37" cy="26" r="4.2" fill="#ef4444" stroke="#0f172a" strokeWidth="1.8" />
          <circle cx="26" cy="25" r="1.2" fill="#fecaca" />
          <circle cx="36" cy="25" r="1.2" fill="#fecaca" />
          {/* Katana blade */}
          <line x1="47" y1="14" x2="53" y2="44" stroke="#e2e8f0" strokeWidth="2.6" strokeLinecap="round" />
        </g>
      )}

      {/* SANFORD: Bandana + Shades + Hook */}
      {unitId === 'mc_sanford' && (
        <g>
          <rect x="21" y="40" width="22" height="14" rx="5" fill="#64748b" stroke="#0f172a" strokeWidth="1.8" />
          <ellipse cx="32" cy="28" rx="11" ry="13" fill="#cbd5e1" stroke="#0f172a" strokeWidth="2" />
          {/* Bandana */}
          <path d="M21 22 C23 15 41 15 43 22 Z" fill="#334155" />
          {/* Shades */}
          <rect x="23" y="24" width="18" height="5.5" rx="2" fill="#0f172a" />
          <line x1="25" y1="26" x2="29" y2="26" stroke="#f8fafc" strokeWidth="1.2" />
          {/* Gritty grin */}
          <path d="M27 34 L37 34" stroke="#1e293b" strokeWidth="2" strokeLinecap="round" />
          {/* Hook */}
          <path d="M46 18 L46 36 C46 42 54 42 54 36" stroke="#f59e0b" strokeWidth="2.6" strokeLinecap="round" />
        </g>
      )}

      {/* DEIMOS: Visor + Headphones + C4 */}
      {unitId === 'mc_deimos' && (
        <g>
          <path d="M20 54 L23 40 L41 40 L44 54 Z" fill="#1e293b" stroke="#475569" strokeWidth="1.5" />
          <ellipse cx="32" cy="28" rx="11" ry="13" fill="#cbd5e1" stroke="#0f172a" strokeWidth="2" />
          {/* Tactical Visor */}
          <path d="M21 22 L43 22 L41 29 L23 29 Z" fill="#334155" stroke="#0f172a" strokeWidth="1.5" />
          <line x1="25" y1="25.5" x2="39" y2="25.5" stroke="#38bdf8" strokeWidth="2" />
          {/* Cigarette */}
          <line x1="34" y1="34" x2="43" y2="33" stroke="#f8fafc" strokeWidth="1.8" />
          <circle cx="44" cy="33" r="1.2" fill="#f97316" />
          {/* C4 */}
          <rect x="44" y="42" width="9" height="7" rx="1.5" fill="#f97316" stroke="#0f172a" strokeWidth="1.2" />
        </g>
      )}

      {/* JEBUS: Golden Halo + Red Shades + Beard + Binary Sword */}
      {unitId === 'mc_jebus' && (
        <g>
          {/* Floating Golden Halo */}
          <ellipse cx="32" cy="11" rx="11" ry="3.2" stroke="#facc15" strokeWidth="2.6" />
          <path d="M19 54 L23 40 L41 40 L45 54 Z" fill="#1e293b" />
          <ellipse cx="32" cy="28" rx="10.5" ry="12.5" fill="#d1d5db" stroke="#111827" strokeWidth="1.8" />
          {/* Beard */}
          <path d="M23 32 Q32 42 41 32 L39 39 Q32 44 25 39 Z" fill="#374151" />
          {/* Red Goggles */}
          <circle cx="28" cy="26" r="3.4" fill="#dc2626" stroke="#111827" strokeWidth="1.5" />
          <circle cx="36" cy="26" r="3.4" fill="#dc2626" stroke="#111827" strokeWidth="1.5" />
          {/* Binary Sword */}
          <line x1="48" y1="16" x2="48" y2="48" stroke="#cbd5e1" strokeWidth="2.8" strokeLinecap="round" />
          <line x1="44" y1="42" x2="52" y2="42" stroke="#facc15" strokeWidth="2.2" />
        </g>
      )}

      {/* TRICKY: Clown phase (green mask + red hair) vs Demon phase (flaming red skull!) */}
      {unitId === 'mc_tricky' && trickyPhase !== 'demon' && (
        <g>
          <rect x="22" y="41" width="20" height="13" rx="4" fill="#4b5563" />
          {/* Wild red clown hair tufts */}
          <circle cx="19" cy="24" r="6" fill="#dc2626" />
          <circle cx="45" cy="24" r="6" fill="#dc2626" />
          {/* Iron Mask + green zombie face */}
          <ellipse cx="32" cy="28" rx="11.5" ry="13" fill="#4d7c0f" stroke="#111827" strokeWidth="2" />
          <rect x="23" y="21" width="18" height="15" rx="4" fill="#cbd5e1" stroke="#334155" strokeWidth="1.6" />
          <circle cx="28" cy="26" r="2" fill="#0f172a" />
          <circle cx="36" cy="26" r="2" fill="#0f172a" />
          <line x1="27" y1="32" x2="37" y2="32" stroke="#0f172a" strokeWidth="2" />
          {/* Stop sign */}
          <polygon points="48,14 54,14 56,19 52,23 46,23 44,18" fill="#ef4444" stroke="#ffffff" strokeWidth="1.2" />
        </g>
      )}
      {unitId === 'mc_tricky' && trickyPhase === 'demon' && (
        <g>
          {/* Fiery Demon Silhouette */}
          <path d="M14 54 C14 26 20 12 32 10 C44 12 50 26 50 54 Z" fill="#dc2626" />
          <path d="M20 50 C20 28 24 18 32 16 C40 18 44 28 44 50 Z" fill="#f97316" />
          <polygon points="24,28 30,30 25,33" fill="#fef08a" />
          <polygon points="40,28 34,30 39,33" fill="#fef08a" />
          <path d="M24 39 L28 36 L32 39 L36 36 L40 39" stroke="#111827" strokeWidth="2.4" strokeLinecap="round" />
        </g>
      )}

      {/* AUDITOR: Pitch-black flaming shadow + piercing red eyes */}
      {unitId === 'mc_auditor' && (
        <g>
          <path d="M18 54 C16 32 22 14 32 10 C42 14 48 32 46 54 Z" fill="#09090b" stroke="#ef4444" strokeWidth="2.2" />
          <path d="M22 22 L18 14 L26 18 M42 22 L46 14 L38 18" stroke="#dc2626" strokeWidth="2" strokeLinecap="round" />
          <polygon points="25,27 30,29 25,31" fill="#ef4444" />
          <polygon points="39,27 34,29 39,31" fill="#ef4444" />
        </g>
      )}

      {/* SPIDER: 8 Legs + Red Eyes + Web */}
      {unitId === 'mc_spider' && (
        <g>
          {/* Legs */}
          <path d="M22 28 L12 20 M21 33 L11 33 M22 38 L13 46 M42 28 L52 20 M43 33 L53 33 M42 38 L51 46" stroke="#cbd5e1" strokeWidth="2.4" strokeLinecap="round" />
          <circle cx="32" cy="34" r="11" fill="#18181b" stroke="#94a3b8" strokeWidth="1.8" />
          <circle cx="28" cy="31" r="2" fill="#ef4444" />
          <circle cx="36" cy="31" r="2" fill="#ef4444" />
          <circle cx="32" cy="28" r="1.4" fill="#ef4444" />
        </g>
      )}

      {/* SPARK: Electric Lightning Visor + Arcs */}
      {unitId === 'mc_spark' && (
        <g>
          <ellipse cx="32" cy="30" rx="11" ry="13" fill="#1e293b" stroke="#38bdf8" strokeWidth="2" />
          <path d="M16 20 L22 26 L18 30 L24 36 M48 20 L42 26 L46 30 L40 36" stroke="#38bdf8" strokeWidth="2.2" strokeLinecap="round" />
          <polygon points="33,20 27,31 32,31 30,41 38,29 33,29" fill="#facc15" />
        </g>
      )}

      {/* PHOBOS: Purple Halo + Cyber Visor */}
      {unitId === 'mc_phobos' && (
        <g>
          <ellipse cx="32" cy="12" rx="10" ry="3" stroke="#a855f7" strokeWidth="2.4" />
          <path d="M19 54 L23 40 L41 40 L45 54 Z" fill="#312e81" />
          <ellipse cx="32" cy="29" rx="11" ry="12.5" fill="#1e1b4b" stroke="#a855f7" strokeWidth="2" />
          <rect x="23" y="25" width="18" height="6" rx="2" fill="#c084fc" />
          <circle cx="32" cy="28" r="2" fill="#ffffff" />
        </g>
      )}

      {/* GOL3M: Heavy Armored Plate Helmet */}
      {unitId === 'mc_gol3m' && (
        <g>
          <rect x="16" y="40" width="32" height="14" rx="4" fill="#57534e" stroke="#1c1917" strokeWidth="2" />
          <rect x="18" y="16" width="28" height="26" rx="6" fill="#78716c" stroke="#1c1917" strokeWidth="2.4" />
          <line x1="18" y1="27" x2="46" y2="27" stroke="#1c1917" strokeWidth="3" />
          <circle cx="26" cy="27" r="2.2" fill="#fbbf24" />
          <circle cx="38" cy="27" r="2.2" fill="#fbbf24" />
          <circle cx="22" cy="20" r="1.4" fill="#d6d3d1" />
          <circle cx="42" cy="20" r="1.4" fill="#d6d3d1" />
        </g>
      )}

      {/* A.T.P. SNIPER: Yellow Goggles + Red Laser Sight */}
      {unitId === 'mc_atp_sniper' && (
        <g>
          <rect x="21" y="41" width="22" height="13" rx="4" fill="#334155" />
          <ellipse cx="32" cy="28" rx="11" ry="13" fill="#cbd5e1" stroke="#0f172a" strokeWidth="2" />
          <rect x="22" y="23" width="20" height="7" rx="2" fill="#facc15" stroke="#0f172a" strokeWidth="1.6" />
          <circle cx="37" cy="26.5" r="2.5" fill="#ef4444" />
          <line x1="39" y1="26.5" x2="55" y2="26.5" stroke="#ef4444" strokeWidth="2" strokeDasharray="3 2" />
        </g>
      )}

      {/* BOMBER (Kamikaze): C4 Vest + Lit Fuse */}
      {unitId === 'mc_bomber' && (
        <g>
          <rect x="20" y="40" width="24" height="14" rx="4" fill="#9a3412" stroke="#f97316" strokeWidth="1.6" />
          <rect x="25" y="43" width="14" height="7" rx="1.5" fill="#ef4444" />
          <ellipse cx="32" cy="27" rx="11" ry="12.5" fill="#cbd5e1" stroke="#111827" strokeWidth="2" />
          <line x1="25" y1="24" x2="39" y2="30" stroke="#111827" strokeWidth="2.2" />
          <line x1="39" y1="24" x2="25" y2="30" stroke="#111827" strokeWidth="2.2" />
          <circle cx="47" cy="17" r="4" fill="#facc15" />
        </g>
      )}

      {/* CLOWN-MINION: Jester Nose + Colorful Hair */}
      {unitId === 'mc_clown' && (
        <g>
          <rect x="22" y="41" width="20" height="13" rx="4" fill="#ec4899" />
          <circle cx="20" cy="24" r="5" fill="#f43f5e" />
          <circle cx="44" cy="24" r="5" fill="#3b82f6" />
          <ellipse cx="32" cy="28" rx="10.5" ry="12" fill="#f8fafc" stroke="#111827" strokeWidth="2" />
          <circle cx="28" cy="26" r="1.8" fill="#111827" />
          <circle cx="36" cy="26" r="1.8" fill="#111827" />
          <circle cx="32" cy="30" r="3" fill="#ef4444" />
          <path d="M27 35 Q32 39 37 35" stroke="#111827" strokeWidth="1.8" strokeLinecap="round" />
        </g>
      )}
    </svg>
  );
};

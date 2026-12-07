import React, { useId } from 'react';
import { Team, UnitId } from '../../engine/types';

interface StarWarsIconProps {
  unitId: UnitId;
  team?: Team;
  className?: string;
}

/**
 * Custom hand-crafted SVG portraits for the 5 new Star Wars units
 * (Stormtrooper, Chewbacca, Darth Maul, Obi-Wan Kenobi, Yoda).
 * Darth Vader continues using DarthVaderArt in CharacterIcons.tsx.
 * Every <defs> ID uses React useId() to guarantee zero collisions.
 */
export const StarWarsIcon: React.FC<StarWarsIconProps> = ({
  unitId,
  team = 'white',
  className = 'w-full h-full',
}) => {
  const uid = useId().replace(/[^a-zA-Z0-9_-]/g, '_');
  const ringId = `sw-ring-${unitId}-${uid}`;
  const bgId = `sw-bg-${unitId}-${uid}`;
  const saberId = `sw-saber-${unitId}-${uid}`;

  const ringA = team === 'white' ? '#38bdf8' : '#f43f5e';
  const ringB = team === 'white' ? '#bae6fd' : '#9f1239';
  const bgCore = team === 'white' ? '#102542' : '#2a0c1b';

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
        <radialGradient id={bgId} cx="50%" cy="38%" r="60%">
          <stop offset="0%" stopColor={bgCore} />
          <stop offset="100%" stopColor="#050814" />
        </radialGradient>
        <linearGradient id={saberId} x1="0" y1="0" x2="64" y2="64" gradientUnits="userSpaceOnUse">
          <stop offset="0%" stopColor={unitId === 'sw_maul' ? '#ff2e4c' : unitId === 'sw_yoda' ? '#4ade80' : '#38bdf8'} />
          <stop offset="100%" stopColor={unitId === 'sw_maul' ? '#991b1b' : unitId === 'sw_yoda' ? '#16a34a' : '#2563eb'} />
        </linearGradient>
      </defs>

      {/* Medallion base */}
      <circle cx="32" cy="32" r="29" fill={`url(#${bgId})`} stroke={`url(#${ringId})`} strokeWidth="3" />
      <circle cx="32" cy="32" r="25.5" stroke={ringA} strokeOpacity="0.22" strokeWidth="1" />

      {/* STORMTROOPER (Pawn) — iconic white Imperial helmet + E-11 blaster */}
      {unitId === 'sw_stormtrooper' && (
        <g>
          {/* White plastoid shoulders */}
          <path d="M16 52 L22 41 L42 41 L48 52 Q32 57 16 52 Z" fill="#e2e8f0" stroke="#475569" strokeWidth="1.4" />
          <rect x="27" y="42" width="10" height="8" rx="1.5" fill="#0f172a" />
          {/* Helmet dome */}
          <path
            d="M19 31 C19 16 45 16 45 31 L46 39 C43 43 38 44 32 44 C26 44 21 43 18 39 Z"
            fill="#f8fafc"
            stroke="#64748b"
            strokeWidth="1.6"
          />
          {/* Brow black band */}
          <path d="M20 26 Q32 23.5 44 26" stroke="#0f172a" strokeWidth="2.8" strokeLinecap="round" />
          {/* Iconic angled eye lenses */}
          <path d="M21.5 28.5 L30 29.5 L28 33 L22 32 Z" fill="#020617" />
          <path d="M42.5 28.5 L34 29.5 L36 33 L42 32 Z" fill="#020617" />
          {/* Frown vent grille */}
          <path d="M25 38 Q32 34.5 39 38" stroke="#0f172a" strokeWidth="2.4" strokeLinecap="round" />
          <circle cx="22.5" cy="40" r="2" fill="#334155" />
          <circle cx="41.5" cy="40" r="2" fill="#334155" />
          {/* E-11 red blaster barrel tip */}
          <line x1="48" y1="22" x2="55" y2="16" stroke="#ef4444" strokeWidth="2.6" strokeLinecap="round" />
          <rect x="44" y="21" width="5" height="9" rx="1" transform="rotate(35 44 21)" fill="#334155" />
        </g>
      )}

      {/* CHEWBACCA (Rook) — shaggy Wookiee fur, bandolier & bowcaster */}
      {unitId === 'sw_chewbacca' && (
        <g>
          {/* Broad Wookiee torso */}
          <path d="M14 53 L19 36 L45 36 L50 53 Q32 58 14 53 Z" fill="#78350f" stroke="#451a03" strokeWidth="1.6" />
          {/* Iconic metallic bandolier sash */}
          <path d="M20 37 L44 53" stroke="#94a3b8" strokeWidth="4.2" strokeLinecap="round" />
          <rect x="24" y="39" width="3.5" height="3.5" fill="#e2e8f0" />
          <rect x="30" y="43" width="3.5" height="3.5" fill="#e2e8f0" />
          <rect x="36" y="47" width="3.5" height="3.5" fill="#e2e8f0" />
          {/* Shaggy head & mane */}
          <path
            d="M19 34 C17 17 24 12 32 12 C40 12 47 17 45 34 L43 40 L37 38 L32 41 L27 38 L21 40 Z"
            fill="#92400e"
            stroke="#451a03"
            strokeWidth="1.6"
          />
          <path d="M23 18 Q32 14 41 18" stroke="#b45309" strokeWidth="2.2" strokeLinecap="round" />
          {/* Fierce eyes & nose */}
          <circle cx="27" cy="25" r="2.2" fill="#0f172a" />
          <circle cx="37" cy="25" r="2.2" fill="#0f172a" />
          <circle cx="26.5" cy="24.4" r="0.8" fill="#fef3c7" />
          <circle cx="36.5" cy="24.4" r="0.8" fill="#fef3c7" />
          <ellipse cx="32" cy="29.5" rx="3.2" ry="2.2" fill="#1c1917" />
          {/* Roaring mouth with fangs */}
          <path d="M27 34 Q32 37 37 34" stroke="#1c1917" strokeWidth="2.2" strokeLinecap="round" />
          <polygon points="28.5,34 30,36.5 31,34" fill="#fef3c7" />
          <polygon points="33,34 34,36.5 35.5,34" fill="#fef3c7" />
          {/* Bowcaster energy tip */}
          <path d="M47 16 Q53 22 49 30" stroke="#f59e0b" strokeWidth="2.2" fill="none" />
          <line x1="45" y1="22" x2="55" y2="22" stroke="#fcd34d" strokeWidth="2.2" strokeLinecap="round" />
        </g>
      )}

      {/* DARTH MAUL (Knight) — crimson & black Zabrak horns + double crimson lightsaber */}
      {unitId === 'sw_maul' && (
        <g>
          {/* Double-bladed crimson lightsaber behind shoulders */}
          <line x1="10" y1="48" x2="54" y2="14" stroke={`url(#${saberId})`} strokeWidth="4.2" strokeLinecap="round" />
          <line x1="10" y1="48" x2="54" y2="14" stroke="#fecdd3" strokeWidth="1.4" strokeLinecap="round" />
          <line x1="28" y1="34" x2="36" y2="28" stroke="#475569" strokeWidth="4.5" strokeLinecap="round" />
          {/* Black Sith robe */}
          <path d="M16 53 L22 39 L42 39 L48 53 Q32 58 16 53 Z" fill="#0f172a" stroke="#dc2626" strokeWidth="1.2" />
          {/* Zabrak crimson head */}
          <ellipse cx="32" cy="27" rx="11.5" ry="13" fill="#dc2626" stroke="#18181b" strokeWidth="1.8" />
          {/* Crown of pale horns */}
          <polygon points="22,18 20,11 26,16" fill="#e5e7eb" />
          <polygon points="29,15 32,9 35,15" fill="#e5e7eb" />
          <polygon points="42,18 44,11 38,16" fill="#e5e7eb" />
          <polygon points="20,25 16,22 21,21" fill="#d1d5db" />
          <polygon points="44,25 48,22 43,21" fill="#d1d5db" />
          {/* Iconic black Sith facial tattoos */}
          <path d="M22 22 L32 25 L42 22 L38 29 L32 27 L26 29 Z" fill="#09090b" />
          <path d="M24 33 L32 31 L40 33 L38 38 L32 36 L26 38 Z" fill="#09090b" />
          {/* Burning yellow Sith eyes */}
          <ellipse cx="27" cy="25.5" rx="2.6" ry="1.4" fill="#facc15" />
          <ellipse cx="37" cy="25.5" rx="2.6" ry="1.4" fill="#facc15" />
          <circle cx="27" cy="25.5" r="0.8" fill="#7f1d1d" />
          <circle cx="37" cy="25.5" r="0.8" fill="#7f1d1d" />
        </g>
      )}

      {/* OBI-WAN KENOBI (Queen) — Jedi tunic, beard & glowing blue Soresu lightsaber */}
      {unitId === 'sw_obiwan' && (
        <g>
          {/* Glowing blue Jedi lightsaber */}
          <line x1="48" y1="12" x2="48" y2="40" stroke={`url(#${saberId})`} strokeWidth="4.4" strokeLinecap="round" />
          <line x1="48" y1="12" x2="48" y2="39" stroke="#e0f2fe" strokeWidth="1.6" strokeLinecap="round" />
          <rect x="46" y="39" width="4" height="8" rx="1" fill="#94a3b8" stroke="#1e293b" strokeWidth="1" />
          {/* Jedi brown cloak & cream tunic */}
          <path d="M14 53 L20 37 L44 37 L50 53 Q32 58 14 53 Z" fill="#78350f" />
          <path d="M23 38 L32 49 L41 38 Z" fill="#fef3c7" stroke="#b45309" strokeWidth="1" />
          {/* Face */}
          <rect x="23" y="16" width="18" height="20" rx="8" fill="#fed7aa" />
          {/* Auburn hair */}
          <path d="M21 24 C21 12 43 12 43 24 C40 18 35 17 32 17 C27 17 24 19 21 24 Z" fill="#9a3412" />
          {/* Iconic Jedi beard & mustache */}
          <path d="M23 29 Q24 38 32 38 Q40 38 41 29 L38 31 Q32 34 26 31 Z" fill="#9a3412" />
          {/* Calm focused blue eyes */}
          <circle cx="28" cy="25" r="1.7" fill="#0c4a6e" />
          <circle cx="36" cy="25" r="1.7" fill="#0c4a6e" />
          <path d="M25.5 22.5 L30 23.2 M38.5 22.5 L34 23.2" stroke="#7c2d12" strokeWidth="1.2" strokeLinecap="round" />
        </g>
      )}

      {/* YODA (King) — wise green Jedi Grand Master, long pointed ears & emerald saber */}
      {unitId === 'sw_yoda' && (
        <g>
          {/* Emerald green lightsaber */}
          <line x1="49" y1="16" x2="49" y2="42" stroke={`url(#${saberId})`} strokeWidth="4" strokeLinecap="round" />
          <line x1="49" y1="16" x2="49" y2="41" stroke="#dcfce7" strokeWidth="1.5" strokeLinecap="round" />
          <rect x="47.2" y="41" width="3.6" height="7" rx="1" fill="#cbd5e1" />
          {/* Wise Jedi brown robe */}
          <path d="M17 53 L22 39 L42 39 L47 53 Q32 58 17 53 Z" fill="#a16207" stroke="#713f12" strokeWidth="1.3" />
          <path d="M25 40 L32 49 L39 40 Z" fill="#fef9c3" />
          {/* Iconic long pointed ears */}
          <path d="M22 25 L8 21 L18 31 Z" fill="#4ade80" stroke="#15803d" strokeWidth="1.5" strokeLinejoin="round" />
          <path d="M42 25 L56 21 L46 31 Z" fill="#4ade80" stroke="#15803d" strokeWidth="1.5" strokeLinejoin="round" />
          {/* Green Yoda head */}
          <ellipse cx="32" cy="28" rx="11.5" ry="10.5" fill="#4ade80" stroke="#15803d" strokeWidth="1.6" />
          {/* Wisps of white hair */}
          <path d="M24 20 Q28 16 32 18 Q36 16 40 20" stroke="#e2e8f0" strokeWidth="1.8" strokeLinecap="round" />
          {/* Expressive wise eyes & serene brows */}
          <ellipse cx="27.5" cy="27.5" rx="2.7" ry="2" fill="#f8fafc" />
          <ellipse cx="36.5" cy="27.5" rx="2.7" ry="2" fill="#f8fafc" />
          <circle cx="27.5" cy="27.5" r="1.3" fill="#14532d" />
          <circle cx="36.5" cy="27.5" r="1.3" fill="#14532d" />
          <path d="M28 33.5 Q32 35.5 36 33.5" stroke="#166534" strokeWidth="1.5" strokeLinecap="round" />
        </g>
      )}
    </svg>
  );
};

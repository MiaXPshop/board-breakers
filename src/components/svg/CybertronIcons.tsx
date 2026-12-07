import React, { useId } from 'react';
import { Team, UnitId } from '../../engine/types';

interface CybertronIconProps {
  unitId: UnitId;
  team?: Team;
  className?: string;
}

/**
 * Hand-crafted vector SVG portraits for the 6 Cybertron heroes + NPC Optimus Prime (Wave 3 v1.5.0).
 * Every <defs> gradient/filter ID uses React useId() for zero DOM ID collisions.
 */
export const CybertronIcon: React.FC<CybertronIconProps> = ({
  unitId,
  team = 'white',
  className = 'w-full h-full',
}) => {
  const uid = useId().replace(/[^a-zA-Z0-9_-]/g, '_');
  const ringId = `cyb-ring-${unitId}-${uid}`;
  const bgId = `cyb-bg-${unitId}-${uid}`;
  const metalId = `cyb-metal-${unitId}-${uid}`;

  const isOptimus = unitId === 'npc_optimus_prime';
  const ringPrimary = isOptimus ? '#38bdf8' : team === 'white' ? '#38bdf8' : '#f43f5e';
  const ringSecondary = isOptimus ? '#facc15' : team === 'white' ? '#0284c7' : '#a855f7';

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
          <stop offset="0%" stopColor={isOptimus ? '#1e3a8a' : team === 'white' ? '#132444' : '#2a1036'} />
          <stop offset="100%" stopColor={isOptimus ? '#081228' : '#090d1a'} />
        </radialGradient>
        <linearGradient id={metalId} x1="14" y1="12" x2="50" y2="54" gradientUnits="userSpaceOnUse">
          <stop offset="0%" stopColor="#e2e8f0" />
          <stop offset="50%" stopColor="#94a3b8" />
          <stop offset="100%" stopColor="#334155" />
        </linearGradient>
      </defs>

      <circle cx="32" cy="32" r="29" fill={`url(#${bgId})`} stroke={`url(#${ringId})`} strokeWidth="2.8" />

      {/* VEHICON (Pawn) — Sleek dark-purple Decepticon trooper with glowing crimson visor */}
      {unitId === 'cyb_vehicon' && (
        <g>
          <path
            d="M20 22 L32 12 L44 22 L42 46 L32 52 L22 46 Z"
            fill="#3b0764"
            stroke="#a855f7"
            strokeWidth="1.8"
            strokeLinejoin="round"
          />
          <polygon points="22,26 42,26 39,32 25,32" fill="#ef4444" stroke="#fecaca" strokeWidth="0.9" />
          <path d="M27 37 H37 L35 45 H29 Z" fill={`url(#${metalId})`} />
          <line x1="32" y1="12" x2="32" y2="25" stroke="#c084fc" strokeWidth="1.8" />
        </g>
      )}

      {/* IRONHIDE (Rook) — Armored dark-red/gunmetal Autobot bruiser with brow crest & twin cannons */}
      {unitId === 'cyb_ironhide' && (
        <g>
          <rect x="10" y="34" width="8" height="14" rx="2" fill="#475569" stroke="#f97316" strokeWidth="1.2" />
          <rect x="46" y="34" width="8" height="14" rx="2" fill="#475569" stroke="#f97316" strokeWidth="1.2" />
          <path
            d="M19 20 L25 14 H39 L45 20 L44 46 L37 51 H27 L20 46 Z"
            fill="#991b1b"
            stroke="#f87171"
            strokeWidth="1.6"
          />
          <path d="M28 13 H36 L34 25 H30 Z" fill="#cbd5e1" />
          <rect x="23" y="27" width="6" height="3.2" rx="1" fill="#38bdf8" />
          <rect x="35" y="27" width="6" height="3.2" rx="1" fill="#38bdf8" />
          <path d="M24 36 H40 L38 45 H26 Z" fill={`url(#${metalId})`} />
        </g>
      )}

      {/* BUMBLEBEE (Knight) — Bright yellow-gold scout helmet with horn fins & blue optics */}
      {unitId === 'cyb_bumblebee' && (
        <g>
          <path d="M20 22 L15 12 L25 16 Z" fill="#facc15" stroke="#a16207" strokeWidth="1.2" />
          <path d="M44 22 L49 12 L39 16 Z" fill="#facc15" stroke="#a16207" strokeWidth="1.2" />
          <path
            d="M19 28 C19 17, 25 14, 32 14 C39 14, 45 17, 45 28 L42 46 L32 51 L22 46 Z"
            fill="#facc15"
            stroke="#854d0e"
            strokeWidth="1.8"
          />
          <path d="M25 27 H39 L37 43 L32 46 L27 43 Z" fill="#1e293b" />
          <circle cx="28" cy="31" r="2.4" fill="#38bdf8" />
          <circle cx="36" cy="31" r="2.4" fill="#38bdf8" />
          <rect x="29" y="38" width="6" height="3" rx="1" fill="#94a3b8" />
        </g>
      )}

      {/* STARSCREAM (Bishop) — Seeker jet-wing silhouette, black-gray helm, crimson null-ray eyes */}
      {unitId === 'cyb_starscream' && (
        <g>
          <polygon points="9,44 20,26 20,46" fill="#cbd5e1" stroke="#e11d48" strokeWidth="1.3" />
          <polygon points="55,44 44,26 44,46" fill="#cbd5e1" stroke="#e11d48" strokeWidth="1.3" />
          <path
            d="M20 20 L27 13 H37 L44 20 L42 46 L32 52 L22 46 Z"
            fill="#1e293b"
            stroke="#94a3b8"
            strokeWidth="1.6"
          />
          <polygon points="30,13 34,13 33,24 31,24" fill="#e11d48" />
          <polygon points="24,28 30,30 25,32" fill="#f43f5e" />
          <polygon points="40,28 34,30 39,32" fill="#f43f5e" />
          <path d="M26 36 H38 L36 45 L32 48 L28 45 Z" fill={`url(#${metalId})`} />
        </g>
      )}

      {/* SHOCKWAVE (Queen) — Iconic hexagonal violet head, twin ear-antennae & glowing single optic */}
      {unitId === 'cyb_shockwave' && (
        <g>
          <polygon points="15,24 21,20 21,40 15,36" fill="#6d28d9" stroke="#c084fc" strokeWidth="1.3" />
          <polygon points="49,24 43,20 43,40 49,36" fill="#6d28d9" stroke="#c084fc" strokeWidth="1.3" />
          <polygon
            points="21,16 32,11 43,16 44,44 32,52 20,44"
            fill="#5b21b6"
            stroke="#c084fc"
            strokeWidth="1.8"
          />
          <polygon points="25,25 39,25 37,39 27,39" fill="#0f172a" stroke="#7c3aed" strokeWidth="1.2" />
          {/* Single glowing yellow/red cyclops optic */}
          <circle cx="32" cy="32" r="5" fill="#fde047" stroke="#f59e0b" strokeWidth="1.5" />
          <circle cx="32" cy="32" r="2.2" fill="#ffffff" />
        </g>
      )}

      {/* SOUNDWAVE (King) — Royal blue angular helmet, crimson visor & silver faceplate */}
      {unitId === 'cyb_soundwave' && (
        <g>
          <rect x="46" y="13" width="5" height="17" rx="1.5" fill="#cbd5e1" stroke="#38bdf8" strokeWidth="1.2" />
          <path
            d="M18 22 L25 13 H39 L46 22 L44 47 L32 53 L20 47 Z"
            fill="#1d4ed8"
            stroke="#60a5fa"
            strokeWidth="1.8"
          />
          <polygon points="29,13 35,13 34,25 30,25" fill="#facc15" />
          {/* Crimson Soundwave visor */}
          <polygon points="22,26 42,26 40,32 24,32" fill="#ef4444" stroke="#fca5a5" strokeWidth="1" />
          {/* Iconic silver angular mouthplate */}
          <polygon points="23,35 41,35 39,48 32,51 25,48" fill={`url(#${metalId})`} stroke="#475569" strokeWidth="1.2" />
        </g>
      )}

      {/* NPC OPTIMUS PRIME (Autonomous Raid Ally) — Blue helm with tall antennae, silver battle mask & Matrix glow */}
      {unitId === 'npc_optimus_prime' && (
        <g>
          <rect x="16" y="13" width="4" height="22" rx="1.5" fill="#2563eb" stroke="#93c5fd" strokeWidth="1.2" />
          <rect x="44" y="13" width="4" height="22" rx="1.5" fill="#2563eb" stroke="#93c5fd" strokeWidth="1.2" />
          <path
            d="M20 20 L26 12 H38 L44 20 L43 45 L32 52 L21 45 Z"
            fill="#1d4ed8"
            stroke="#60a5fa"
            strokeWidth="1.8"
          />
          <polygon points="29,11 35,11 34,24 30,24" fill="#e2e8f0" stroke="#38bdf8" strokeWidth="0.9" />
          {/* Bright cyan Autobot optics */}
          <polygon points="23,27 30,28.5 29,31 23,30" fill="#38bdf8" />
          <polygon points="41,27 34,28.5 35,31 41,30" fill="#38bdf8" />
          {/* Iconic silver faceplate */}
          <polygon points="22,34 32,32 42,34 40,46 32,50 24,46" fill={`url(#${metalId})`} stroke="#cbd5e1" strokeWidth="1.2" />
          <line x1="32" y1="32" x2="32" y2="50" stroke="#475569" strokeWidth="1.2" />
          {/* Matrix crystal emblem at collar */}
          <circle cx="32" cy="54" r="3.6" fill="#38bdf8" stroke="#facc15" strokeWidth="1.3" />
        </g>
      )}
    </svg>
  );
};

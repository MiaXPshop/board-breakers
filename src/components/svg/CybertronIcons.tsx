import React, { useId } from 'react';
import { Team, UnitId } from '../../engine/types';

interface CybertronIconProps {
  unitId: UnitId;
  team?: Team;
  className?: string;
}

/**
 * Unified-style hand-crafted Cybertronian bust portraits for all 6 faction units + NPC Optimus Prime
 * (Polish Pass 5A v1.5.0). Full armored chest, shoulders, weapons & expressive Cybertronian helms.
 * Every <defs> gradient/clipPath ID uses React useId() for zero DOM ID collisions.
 */
export const CybertronIcon: React.FC<CybertronIconProps> = ({
  unitId,
  team = 'white',
  className = 'w-full h-full',
}) => {
  const uid = useId().replace(/[^a-zA-Z0-9_-]/g, '_');
  const ringId = `cyb-ring-${unitId}-${uid}`;
  const bgId = `cyb-bg-${unitId}-${uid}`;
  const clipId = `cyb-clip-${unitId}-${uid}`;
  const metalId = `cyb-metal-${unitId}-${uid}`;
  const goldId = `cyb-gold-${unitId}-${uid}`;

  const isOptimus = unitId === 'npc_optimus_prime';
  const ringPrimary = isOptimus ? '#38bdf8' : team === 'white' ? '#38bdf8' : '#f43f5e';
  const ringSecondary = isOptimus ? '#facc15' : team === 'white' ? '#0284c7' : '#a855f7';
  const bgCore = isOptimus ? '#1e3a8a' : team === 'white' ? '#13274a' : '#2e0f3d';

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
          <stop offset="0%" stopColor={ringPrimary} />
          <stop offset="100%" stopColor={ringSecondary} />
        </linearGradient>
        <radialGradient id={bgId} cx="50%" cy="38%" r="60%">
          <stop offset="0%" stopColor={bgCore} />
          <stop offset="100%" stopColor="#070b18" />
        </radialGradient>
        <clipPath id={clipId}>
          <circle cx="32" cy="32" r="27.2" />
        </clipPath>
        <linearGradient id={metalId} x1="14" y1="12" x2="50" y2="56" gradientUnits="userSpaceOnUse">
          <stop offset="0%" stopColor="#f1f5f9" />
          <stop offset="50%" stopColor="#94a3b8" />
          <stop offset="100%" stopColor="#334155" />
        </linearGradient>
        <linearGradient id={goldId} x1="18" y1="14" x2="46" y2="56" gradientUnits="userSpaceOnUse">
          <stop offset="0%" stopColor="#fef08a" />
          <stop offset="55%" stopColor="#f59e0b" />
          <stop offset="100%" stopColor="#b45309" />
        </linearGradient>
      </defs>

      {/* Medallion base */}
      <circle cx="32" cy="32" r="29" fill={`url(#${bgId})`} stroke={`url(#${ringId})`} strokeWidth="3" />
      <circle cx="32" cy="32" r="25.5" stroke={ringPrimary} strokeOpacity="0.24" strokeWidth="1" />

      <g clipPath={`url(#${clipId})`}>
        {/* 1. VEHICON (Pawn) — Glossy Decepticon gunmetal chassis, magenta vents & sharp crimson mono-visor */}
        {unitId === 'cyb_vehicon' && (
          <g>
            {/* Swept jet-fin pauldrons & angular chest */}
            <path
              d="M9 58 L14 37 L22 39 L32 36 L42 39 L50 37 L55 58 Z"
              fill="#1e1b4b"
              stroke="#090d16"
              strokeWidth="1.8"
              strokeLinejoin="round"
            />
            <path d="M12 37 L18 32 L24 39 M52 37 L46 32 L40 39" fill="#4c1d95" stroke="#a855f7" strokeWidth="1.2" />
            {/* Glowing magenta energon chest vents */}
            <path d="M23 43 L32 47 L41 43 L39 54 H25 Z" fill="#312e81" stroke="#c084fc" strokeWidth="1.2" />
            <line x1="26" y1="47.5" x2="38" y2="47.5" stroke="#e879f9" strokeWidth="1.8" strokeLinecap="round" />
            <line x1="28" y1="51.5" x2="36" y2="51.5" stroke="#a855f7" strokeWidth="1.5" strokeLinecap="round" />

            {/* Sleek triangular Vehicon helmet */}
            <path
              d="M21 22 L32 11 L43 22 L41 37 L32 41 L23 37 Z"
              fill="#3b0764"
              stroke="#090d16"
              strokeWidth="1.7"
              strokeLinejoin="round"
            />
            <path d="M32 11 V23" stroke="#d8b4fe" strokeWidth="1.8" />
            {/* Piercing crimson mono-visor */}
            <polygon points="22.5,24 41.5,24 38.5,29.5 25.5,29.5" fill="#ef4444" stroke="#fecaca" strokeWidth="1" />
            {/* Silver chin plate */}
            <path d="M27.5 32.5 H36.5 L34.5 38.5 H29.5 Z" fill={`url(#${metalId})`} stroke="#090d16" strokeWidth="1.1" />
          </g>
        )}

        {/* 2. BUMBLEBEE (Knight) — Yellow Camaro-hood chest with racing stripes, door wings & friendly horned helm */}
        {unitId === 'cyb_bumblebee' && (
          <g>
            {/* Dark gunmetal door-wing pauldrons rising behind */}
            <path d="M8 44 L16 25 L23 38 Z" fill="#334155" stroke="#090d16" strokeWidth="1.5" strokeLinejoin="round" />
            <path d="M56 44 L48 25 L41 38 Z" fill="#334155" stroke="#090d16" strokeWidth="1.5" strokeLinejoin="round" />
            {/* Stinger blaster barrel on right */}
            <rect x="46" y="34" width="7" height="10" rx="1.5" fill="#1e293b" stroke="#38bdf8" strokeWidth="1.1" />

            {/* Bright yellow-gold Camaro hood torso + black racing stripes */}
            <path
              d="M14 58 L18 39 Q25 36 32 36 Q39 36 46 39 L50 58 Z"
              fill="#facc15"
              stroke="#090d16"
              strokeWidth="1.8"
              strokeLinejoin="round"
            />
            <path d="M25 38 L23 58 M39 38 L41 58" stroke="#0f172a" strokeWidth="3.2" />
            <rect x="28.5" y="42" width="7" height="6" rx="1.4" fill="#1e293b" stroke="#38bdf8" strokeWidth="1" />

            {/* Rounded yellow Autobot helmet with dual horns */}
            <path
              d="M22 19 L17 12 L25 15.5 C27.5 13 36.5 13 39 15.5 L47 12 L42 19 L43 32 C41 37.5 36.5 39.5 32 39.5 C27.5 39.5 23 37.5 21 32 Z"
              fill="#facc15"
              stroke="#090d16"
              strokeWidth="1.7"
              strokeLinejoin="round"
            />
            {/* Black forehead crest & steel faceplate */}
            <path d="M29 14 H35 L33.8 22 H30.2 Z" fill="#0f172a" />
            <path d="M23.5 23 H40.5 L38.5 36 H25.5 Z" fill={`url(#${metalId})`} stroke="#090d16" strokeWidth="1.1" />
            {/* Glowing sky-blue optics */}
            <circle cx="27.8" cy="27.2" r="2.7" fill="#0f172a" />
            <circle cx="36.2" cy="27.2" r="2.7" fill="#0f172a" />
            <circle cx="27.8" cy="27.2" r="1.7" fill="#38bdf8" />
            <circle cx="36.2" cy="27.2" r="1.7" fill="#38bdf8" />
            {/* Mouth grille */}
            <rect x="29" y="32.5" width="6" height="2.4" rx="1" fill="#0f172a" />
          </g>
        )}

        {/* 3. STARSCREAM (Bishop) — Seeker cockpit chest, crimson-striped jet wings, twin null-rays & smirking helm */}
        {unitId === 'cyb_starscream' && (
          <g>
            {/* Iconic swept Seeker jet wings rising behind shoulders */}
            <path d="M6 48 L12 14 L25 37 Z" fill="#cbd5e1" stroke="#090d16" strokeWidth="1.6" strokeLinejoin="round" />
            <path d="M58 48 L52 14 L39 37 Z" fill="#cbd5e1" stroke="#090d16" strokeWidth="1.6" strokeLinejoin="round" />
            <line x1="11" y1="22" x2="21" y2="39" stroke="#dc2626" strokeWidth="2.6" />
            <line x1="53" y1="22" x2="43" y2="39" stroke="#dc2626" strokeWidth="2.6" />

            {/* Red & silver armored Seeker torso + amber jet canopy */}
            <path
              d="M15 58 L19 38 H45 L49 58 Z"
              fill="#dc2626"
              stroke="#090d16"
              strokeWidth="1.8"
              strokeLinejoin="round"
            />
            {/* Shoulder air intakes */}
            <rect x="16" y="34" width="7" height="10" rx="1.5" fill="#1d4ed8" stroke="#090d16" strokeWidth="1.3" />
            <rect x="41" y="34" width="7" height="10" rx="1.5" fill="#1d4ed8" stroke="#090d16" strokeWidth="1.3" />
            {/* Central amber cockpit canopy */}
            <path d="M27.5 39 H36.5 L35 55 H29 Z" fill={`url(#${goldId})`} stroke="#090d16" strokeWidth="1.4" />
            <line x1="32" y1="41" x2="32" y2="53" stroke="#fef08a" strokeWidth="1" strokeOpacity="0.8" />

            {/* Dark metallic Decepticon Seeker helmet */}
            <path
              d="M22 22 L25 13 H39 L42 22 L40.5 36.5 L32 39.5 L23.5 36.5 Z"
              fill="#1e293b"
              stroke="#090d16"
              strokeWidth="1.7"
              strokeLinejoin="round"
            />
            {/* Silver face with smirking mouth & fiery red optics */}
            <path d="M25.5 22 H38.5 L37.2 35.5 H26.8 Z" fill={`url(#${metalId})`} stroke="#090d16" strokeWidth="1.1" />
            <polygon points="26.5,24.5 31.2,26 30.5,28 26.8,26.8" fill="#ef4444" />
            <polygon points="37.5,24.5 32.8,26 33.5,28 37.2,26.8" fill="#ef4444" />
            <path d="M29 32.5 Q32.5 33.8 35.5 31.4" stroke="#0f172a" strokeWidth="1.5" strokeLinecap="round" />
          </g>
        )}

        {/* 4. IRONHIDE (Rook) — Heavy crimson truck-grill chest, riveted shoulder cannons & rugged Autobot crest */}
        {unitId === 'cyb_ironhide' && (
          <g>
            {/* Twin heavy forearm/shoulder thermal cannons */}
            <rect x="8" y="29" width="8.5" height="18" rx="2" fill="#334155" stroke="#090d16" strokeWidth="1.5" />
            <rect x="47.5" y="29" width="8.5" height="18" rx="2" fill="#334155" stroke="#090d16" strokeWidth="1.5" />
            <circle cx="12.2" cy="31.5" r="2.2" fill="#f97316" />
            <circle cx="51.8" cy="31.5" r="2.2" fill="#f97316" />

            {/* Massive crimson armored truck torso */}
            <path
              d="M12 58 L16 37 H48 L52 58 Z"
              fill="#991b1b"
              stroke="#090d16"
              strokeWidth="1.8"
              strokeLinejoin="round"
            />
            {/* Chrome radiator grill on chest */}
            <rect x="22" y="42" width="20" height="12" rx="2" fill={`url(#${metalId})`} stroke="#090d16" strokeWidth="1.4" />
            <line x1="25" y1="45" x2="39" y2="45" stroke="#334155" strokeWidth="1.5" />
            <line x1="25" y1="48" x2="39" y2="48" stroke="#334155" strokeWidth="1.5" />
            <line x1="25" y1="51" x2="39" y2="51" stroke="#334155" strokeWidth="1.5" />

            {/* Sturdy square Autobot helmet + forehead crest */}
            <path
              d="M21 20 L25 13 H39 L43 20 L42 36.5 L36.5 39.5 H27.5 L22 36.5 Z"
              fill="#b91c1c"
              stroke="#090d16"
              strokeWidth="1.7"
              strokeLinejoin="round"
            />
            <path d="M29 12.5 H35 L33.8 23 H30.2 Z" fill={`url(#${metalId})`} stroke="#090d16" strokeWidth="1.1" />
            {/* Steel faceplate & determined cyan optics */}
            <path d="M24.5 23.5 H39.5 L38 36 H26 Z" fill={`url(#${metalId})`} stroke="#090d16" strokeWidth="1.1" />
            <rect x="25.5" y="25.2" width="5" height="2.6" rx="0.8" fill="#38bdf8" stroke="#090d16" strokeWidth="0.8" />
            <rect x="33.5" y="25.2" width="5" height="2.6" rx="0.8" fill="#38bdf8" stroke="#090d16" strokeWidth="0.8" />
            {/* Battle scar & stoic jaw */}
            <line x1="35.5" y1="28.5" x2="38.2" y2="33" stroke="#991b1b" strokeWidth="1.3" strokeLinecap="round" />
            <line x1="28.5" y1="32.5" x2="35.5" y2="32.5" stroke="#0f172a" strokeWidth="1.6" strokeLinecap="round" />
          </g>
        )}

        {/* 5. SHOCKWAVE (Queen) — Royal-purple armored chest prism, shoulder cable/cannon & iconic yellow cyclops eye */}
        {unitId === 'cyb_shockwave' && (
          <g>
            {/* Heavy armored purple shoulders + power cable to arm cannon */}
            <path
              d="M9 58 L14 37 L22 35 H42 L50 37 L55 58 Z"
              fill="#581c87"
              stroke="#090d16"
              strokeWidth="1.8"
              strokeLinejoin="round"
            />
            {/* Power cable & orbital cannon barrel on left */}
            <path d="M12 46 Q9 34 15 26" stroke="#c084fc" strokeWidth="2.8" strokeDasharray="3 2" fill="none" />
            <rect x="47" y="34" width="9" height="16" rx="2" fill="#3b0764" stroke="#e879f9" strokeWidth="1.4" />
            <circle cx="51.5" cy="37" r="2.4" fill="#f0abfc" />

            {/* Iconic Shockwave glowing magenta geometric chest window */}
            <polygon
              points="23,41 41,41 38,54 26,54"
              fill="#a855f7"
              stroke="#090d16"
              strokeWidth="1.5"
            />
            <polygon points="27,43.5 37,43.5 35,51.5 29,51.5" fill="#f0abfc" fillOpacity="0.85" />
            <line x1="32" y1="41" x2="32" y2="54" stroke="#581c87" strokeWidth="1.4" />

            {/* Side ear-antennae */}
            <path d="M21 25 L16 17 L21 19 Z" fill="#9333ea" stroke="#090d16" strokeWidth="1.3" />
            <path d="M43 25 L48 17 L43 19 Z" fill="#9333ea" stroke="#090d16" strokeWidth="1.3" />

            {/* Hexagonal Shockwave head */}
            <polygon
              points="32,12 43,19 42,35 32,39.5 22,35 21,19"
              fill="#6b21a8"
              stroke="#090d16"
              strokeWidth="1.7"
              strokeLinejoin="round"
            />
            {/* Dark recessed face screen + radiant yellow cyclops optic */}
            <polygon points="32,16 40,21 39,33 32,36.5 25,33 24,21" fill="#090d16" />
            <circle cx="32" cy="26.5" r="5.2" fill="#facc15" stroke="#fef08a" strokeWidth="1.3" />
            <circle cx="32" cy="26.5" r="2.2" fill="#ffffff" />
          </g>
        )}

        {/* 6. SOUNDWAVE (King) — Cobalt armored bust, silver shoulder cannon, gold-framed cassette deck & crimson visor */}
        {unitId === 'cyb_soundwave' && (
          <g>
            {/* Iconic silver shoulder-mounted sonic cannon */}
            <rect x="45" y="15" width="7.5" height="19" rx="2" fill={`url(#${metalId})`} stroke="#090d16" strokeWidth="1.4" />
            <rect x="46.5" y="13" width="4.5" height="4" rx="1" fill="#38bdf8" stroke="#090d16" strokeWidth="1" />

            {/* Cobalt armored shoulders & torso */}
            <path
              d="M11 58 L15 37 H49 L53 58 Z"
              fill="#1d4ed8"
              stroke="#090d16"
              strokeWidth="1.8"
              strokeLinejoin="round"
            />
            {/* Gold-trimmed translucent cassette deck chest window (with Laserbeak inside!) */}
            <rect x="21" y="40" width="22" height="14.5" rx="2" fill="#0f172a" stroke="#facc15" strokeWidth="1.8" />
            {/* Laserbeak red/gold cassette reels */}
            <rect x="23.5" y="42.5" width="17" height="9.5" rx="1.2" fill="#7f1d1d" stroke="#ef4444" strokeWidth="0.9" />
            <circle cx="28" cy="47.2" r="2.1" fill="#f8fafc" stroke="#0f172a" strokeWidth="0.9" />
            <circle cx="36" cy="47.2" r="2.1" fill="#f8fafc" stroke="#0f172a" strokeWidth="0.9" />
            <rect x="30.5" y="45.8" width="3" height="2.8" fill="#facc15" />

            {/* Iconic angular battle-masked Soundwave helm */}
            <path
              d="M21 20 L25 13 L32 10.5 L39 13 L43 20 L41.5 36.5 L32 39.5 L22.5 36.5 Z"
              fill="#2563eb"
              stroke="#090d16"
              strokeWidth="1.7"
              strokeLinejoin="round"
            />
            {/* Crown crest */}
            <polygon points="32,10.5 35,17 32,20 29,17" fill="#facc15" stroke="#090d16" strokeWidth="1" />
            {/* Piercing red visor */}
            <polygon points="22.8,22.5 41.2,22.5 39.5,27.2 24.5,27.2" fill="#ef4444" stroke="#fecaca" strokeWidth="0.9" />
            {/* Silver angular battle faceplate */}
            <path d="M24.5 29 H39.5 L37.2 37.8 H26.8 Z" fill={`url(#${metalId})`} stroke="#090d16" strokeWidth="1.2" />
            <line x1="32" y1="29.5" x2="32" y2="37.2" stroke="#475569" strokeWidth="1.3" />
          </g>
        )}

        {/* 7. NPC OPTIMUS PRIME (Medallion Portrait for tooltips/cards) */}
        {unitId === 'npc_optimus_prime' && (
          <g>
            {/* Chrome smokestacks */}
            <rect x="11" y="18" width="4.2" height="22" rx="1.4" fill={`url(#${metalId})`} stroke="#090d16" strokeWidth="1.3" />
            <rect x="48.8" y="18" width="4.2" height="22" rx="1.4" fill={`url(#${metalId})`} stroke="#090d16" strokeWidth="1.3" />

            {/* Heroic crimson cab torso & blue shoulders */}
            <path d="M11 58 L15 37 H49 L53 58 Z" fill="#dc2626" stroke="#090d16" strokeWidth="1.8" strokeLinejoin="round" />
            <rect x="13" y="37" width="8" height="12" rx="1.5" fill="#1d4ed8" stroke="#090d16" strokeWidth="1.3" />
            <rect x="43" y="37" width="8" height="12" rx="1.5" fill="#1d4ed8" stroke="#090d16" strokeWidth="1.3" />
            {/* Dual cyan cab windows + golden Matrix glow */}
            <rect x="22" y="40.5" width="8.5" height="9" rx="1.2" fill="#38bdf8" stroke="#090d16" strokeWidth="1.2" />
            <rect x="33.5" y="40.5" width="8.5" height="9" rx="1.2" fill="#38bdf8" stroke="#090d16" strokeWidth="1.2" />
            <polygon points="32,42 35,45.5 32,49 29,45.5" fill="#facc15" stroke="#fef08a" strokeWidth="0.9" />

            {/* Royal-blue helmet + twin antennae */}
            <path d="M20 22 L19 13 L23 18 M44 22 L45 13 L41 18" fill="#1d4ed8" stroke="#090d16" strokeWidth="1.3" />
            <path
              d="M21.5 21 L25.5 13 H38.5 L42.5 21 L41 36.5 L32 39.5 L23 36.5 Z"
              fill="#1d4ed8"
              stroke="#090d16"
              strokeWidth="1.7"
              strokeLinejoin="round"
            />
            <path d="M29.5 12.5 H34.5 L33.5 22.5 H30.5 Z" fill={`url(#${metalId})`} stroke="#090d16" strokeWidth="1" />
            {/* Glowing sky-blue optics & iconic steel battle mask */}
            <rect x="24.5" y="23.5" width="5.5" height="2.8" rx="0.9" fill="#38bdf8" />
            <rect x="34" y="23.5" width="5.5" height="2.8" rx="0.9" fill="#38bdf8" />
            <polygon
              points="24.5,28.5 32,26.8 39.5,28.5 38,37.8 32,39.5 26,37.8"
              fill={`url(#${metalId})`}
              stroke="#090d16"
              strokeWidth="1.3"
              strokeLinejoin="round"
            />
            <line x1="32" y1="27.2" x2="32" y2="39" stroke="#475569" strokeWidth="1.3" />
          </g>
        )}
      </g>
    </svg>
  );
};

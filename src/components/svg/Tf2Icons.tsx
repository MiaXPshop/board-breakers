import React, { useId } from 'react';
import { Team, UnitId } from '../../engine/types';

interface Tf2IconProps {
  unitId: UnitId;
  team?: Team;
  className?: string;
}

/**
 * Custom hand-crafted SVG portraits for all 7 Team Fortress 2 Mercenaries.
 * All SVG <defs> IDs strictly use React's `useId()` to guarantee zero DOM collisions!
 */
export const Tf2Icon: React.FC<Tf2IconProps> = ({
  unitId,
  team = 'white',
  className = 'w-full h-full',
}) => {
  const uid = useId().replace(/[^a-zA-Z0-9_-]/g, '_');
  const ringId = `tf2-ring-${unitId}-${uid}`;
  const bgId = `tf2-bg-${unitId}-${uid}`;

  // BLU (White) vs RED (Black) iconic TF2 palette with high readability on light & dark tiles
  const primary = team === 'white' ? '#3b82f6' : '#ef4444';
  const secondary = team === 'white' ? '#93c5fd' : '#fca5a5';
  const badgeBg = team === 'white' ? '#13243f' : '#351218';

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
          <stop offset="0%" stopColor={secondary} />
          <stop offset="100%" stopColor={primary} />
        </linearGradient>
        <radialGradient id={bgId} cx="50%" cy="38%" r="60%">
          <stop offset="0%" stopColor={badgeBg} />
          <stop offset="100%" stopColor="#0b0f17" />
        </radialGradient>
      </defs>

      <circle cx="32" cy="32" r="29" fill={`url(#${bgId})`} stroke={`url(#${ringId})`} strokeWidth="3.2" />

      {/* SCOUT: Baseball Cap + Headset + Bat */}
      {unitId === 'tf2_scout' && (
        <g>
          {/* Bat behind */}
          <path d="M44 14 L52 10 L46 46 L42 44 Z" fill="#cbd5e1" stroke="#475569" strokeWidth="1.2" />
          {/* Head */}
          <circle cx="30" cy="34" r="11" fill="#f5cba7" />
          {/* Cap */}
          <path d="M18 30 C18 20 42 20 42 30 Z" fill={primary} />
          <path d="M16 30 L47 28 L44 32 L18 32 Z" fill="#1e293b" />
          {/* Headset mic */}
          <circle cx="20" cy="34" r="3.2" fill="#facc15" />
          <path d="M20 37 L28 40" stroke="#94a3b8" strokeWidth="1.8" strokeLinecap="round" />
          {/* Eyes & grin */}
          <circle cx="27" cy="34" r="1.5" fill="#0f172a" />
          <circle cx="34" cy="34" r="1.5" fill="#0f172a" />
          <path d="M27 39 Q31 42 35 39" stroke="#7c2d12" strokeWidth="1.6" strokeLinecap="round" />
          {/* Dogtags */}
          <path d="M22 46 L40 46 L43 54 L19 54 Z" fill={primary} />
          <rect x="29" y="47" width="4" height="5" rx="1" fill="#e2e8f0" />
        </g>
      )}

      {/* SPY: Balaclava Mask + Suit Tie + Butterfly Knife */}
      {unitId === 'tf2_spy' && (
        <g>
          {/* Suit & Tie */}
          <path d="M16 54 L22 43 L42 43 L48 54 Z" fill={primary} />
          <path d="M28 43 L36 43 L32 53 Z" fill="#f8fafc" />
          <path d="M31 44 L33 44 L32 52 Z" fill="#0f172a" />
          {/* Balaclava */}
          <ellipse cx="32" cy="29" rx="12" ry="14" fill={primary} stroke="#0f172a" strokeWidth="1.5" />
          {/* Eye cutouts */}
          <ellipse cx="27" cy="28" rx="3.4" ry="2.2" fill="#f5cba7" />
          <ellipse cx="37" cy="28" rx="3.4" ry="2.2" fill="#f5cba7" />
          <circle cx="27" cy="28" r="1.3" fill="#0f172a" />
          <circle cx="37" cy="28" r="1.3" fill="#0f172a" />
          {/* Mouth cutout + cigarette */}
          <ellipse cx="32" cy="36" rx="4.2" ry="2.2" fill="#f5cba7" />
          <line x1="34" y1="36" x2="45" y2="34" stroke="#f8fafc" strokeWidth="1.8" strokeLinecap="round" />
          <circle cx="46" cy="34" r="1.2" fill="#f97316" />
          {/* Knife glint */}
          <path d="M47 22 L53 15 L50 28 Z" fill="#e2e8f0" stroke="#94a3b8" strokeWidth="1" />
        </g>
      )}

      {/* ENGINEER: Yellow Hard Hat + Goggles + Wrench */}
      {unitId === 'tf2_engineer' && (
        <g>
          {/* Wrench */}
          <path d="M47 16 L52 21 L44 45 L40 42 Z" fill="#94a3b8" />
          <circle cx="50" cy="17" r="4" fill="#cbd5e1" stroke="#475569" strokeWidth="1.4" />
          {/* Torso */}
          <path d="M18 54 L23 44 L41 44 L46 54 Z" fill={primary} />
          {/* Head */}
          <circle cx="31" cy="34" r="11" fill="#f5cba7" />
          {/* Hard hat */}
          <path d="M18 28 C18 16 44 16 44 28 Z" fill="#facc15" stroke="#ca8a04" strokeWidth="1.5" />
          <rect x="16" y="27" width="30" height="3.5" rx="1.5" fill="#eab308" />
          {/* Goggles */}
          <circle cx="26" cy="34" r="4" fill="#0f172a" stroke="#64748b" strokeWidth="1.6" />
          <circle cx="36" cy="34" r="4" fill="#0f172a" stroke="#64748b" strokeWidth="1.6" />
          <line x1="30" y1="34" x2="32" y2="34" stroke="#64748b" strokeWidth="1.6" />
          <circle cx="25" cy="33" r="1" fill="#38bdf8" />
          <circle cx="35" cy="33" r="1" fill="#38bdf8" />
          {/* Grin */}
          <path d="M26 40 Q31 43 36 40" stroke="#7c2d12" strokeWidth="1.6" strokeLinecap="round" />
        </g>
      )}

      {/* DEMOMAN: Beanie + Eyepatch + Stickybomb */}
      {unitId === 'tf2_demoman' && (
        <g>
          <path d="M17 54 L22 43 L42 43 L47 54 Z" fill={primary} />
          {/* Head */}
          <circle cx="31" cy="33" r="11.5" fill="#7c4a2d" />
          {/* Beanie */}
          <path d="M19 27 C20 17 42 17 43 27 Z" fill="#1e293b" />
          <rect x="19" y="25" width="24" height="3.5" rx="1.5" fill="#334155" />
          {/* Eyepatch */}
          <line x1="20" y1="28" x2="42" y2="36" stroke="#0f172a" strokeWidth="2" />
          <circle cx="26" cy="32" r="3.8" fill="#0f172a" />
          {/* Right eye */}
          <circle cx="36" cy="32" r="2.2" fill="#f8fafc" />
          <circle cx="36" cy="32" r="1.1" fill="#0f172a" />
          {/* Mustache */}
          <path d="M25 38 Q31 36 37 38" stroke="#1e293b" strokeWidth="2.4" strokeLinecap="round" />
          {/* Stickybomb */}
          <circle cx="48" cy="42" r="6" fill="#1e293b" stroke={primary} strokeWidth="2" />
          <circle cx="48" cy="42" r="2" fill="#facc15" />
        </g>
      )}

      {/* SNIPER: Akubra Hat + Aviator Shades + Scope Crosshair */}
      {unitId === 'tf2_sniper' && (
        <g>
          <path d="M18 54 L23 43 L41 43 L46 54 Z" fill={primary} />
          <circle cx="32" cy="34" r="10.5" fill="#f1c29b" />
          {/* Slouch Hat */}
          <path d="M14 27 Q32 23 50 27 L46 30 Q32 27 18 30 Z" fill="#78350f" />
          <path d="M21 26 L24 17 L40 17 L43 26 Z" fill="#92400e" />
          <rect x="22" y="24" width="20" height="2.4" fill="#d97706" />
          {/* Aviator sunglasses */}
          <rect x="23" y="31" width="7.5" height="5" rx="2" fill="#f59e0b" stroke="#0f172a" strokeWidth="1.4" />
          <rect x="33.5" y="31" width="7.5" height="5" rx="2" fill="#f59e0b" stroke="#0f172a" strokeWidth="1.4" />
          <line x1="30.5" y1="33" x2="33.5" y2="33" stroke="#0f172a" strokeWidth="1.5" />
          {/* Laser crosshair icon */}
          <circle cx="49" cy="18" r="4.5" stroke="#ef4444" strokeWidth="1.5" />
          <line x1="49" y1="12" x2="49" y2="24" stroke="#ef4444" strokeWidth="1.2" />
          <line x1="43" y1="18" x2="55" y2="18" stroke="#ef4444" strokeWidth="1.2" />
        </g>
      )}

      {/* MEDIC: White Coat + Glasses + Medical Cross */}
      {unitId === 'tf2_medic' && (
        <g>
          {/* White coat */}
          <path d="M16 54 L22 42 L42 42 L48 54 Z" fill="#e2e8f0" />
          <path d="M28 42 L36 42 L32 52 Z" fill={primary} />
          {/* Head & Hair */}
          <circle cx="32" cy="31" r="10.5" fill="#f5cba7" />
          <path d="M21 28 C21 18 43 18 43 27 L41 24 L23 25 Z" fill="#334155" />
          {/* Round glasses */}
          <circle cx="27" cy="31" r="3.6" fill="#e0f2fe" fillOpacity="0.65" stroke="#0f172a" strokeWidth="1.5" />
          <circle cx="37" cy="31" r="3.6" fill="#e0f2fe" fillOpacity="0.65" stroke="#0f172a" strokeWidth="1.5" />
          <line x1="30.6" y1="31" x2="33.4" y2="31" stroke="#0f172a" strokeWidth="1.4" />
          <circle cx="27" cy="31" r="1.1" fill="#0f172a" />
          <circle cx="37" cy="31" r="1.1" fill="#0f172a" />
          {/* Medical Cross Badge */}
          <circle cx="48" cy="46" r="7" fill="#f8fafc" stroke={primary} strokeWidth="1.8" />
          <rect x="46.5" y="42" width="3" height="8" rx="0.6" fill="#ef4444" />
          <rect x="44" y="44.5" width="8" height="3" rx="0.6" fill="#ef4444" />
        </g>
      )}

      {/* HEAVY: Bald Giant + Bandolier + Minigun Barrel */}
      {unitId === 'tf2_heavy' && (
        <g>
          {/* Massive shoulders */}
          <path d="M12 54 L18 40 L46 40 L52 54 Z" fill={primary} />
          {/* Bullet bandolier */}
          <path d="M20 40 L40 54" stroke="#facc15" strokeWidth="4" strokeDasharray="3 2" />
          {/* Big square head */}
          <rect x="21" y="17" width="22" height="24" rx="9" fill="#f5cba7" />
          {/* Stern brows */}
          <line x1="24" y1="27" x2="30" y2="29" stroke="#1e293b" strokeWidth="2.2" strokeLinecap="round" />
          <line x1="40" y1="27" x2="34" y2="29" stroke="#1e293b" strokeWidth="2.2" strokeLinecap="round" />
          <circle cx="27" cy="30" r="1.5" fill="#0f172a" />
          <circle cx="37" cy="30" r="1.5" fill="#0f172a" />
          {/* Jaw & shout */}
          <rect x="27" y="34" width="10" height="4" rx="1.5" fill="#7f1d1d" />
          {/* Minigun muzzle */}
          <circle cx="49" cy="45" r="5.5" fill="#334155" stroke="#94a3b8" strokeWidth="1.6" />
          <circle cx="47.5" cy="43.5" r="1" fill="#0f172a" />
          <circle cx="50.5" cy="43.5" r="1" fill="#0f172a" />
          <circle cx="49" cy="47" r="1" fill="#0f172a" />
        </g>
      )}
    </svg>
  );
};

import React, { useId } from 'react';
import { Team, UnitId } from '../../engine/types';

interface PlanetOfApesIconProps {
  unitId: UnitId;
  team?: Team;
  className?: string;
}

/**
 * Unified-style hand-crafted bust portraits for all 6 Planet of the Apes warriors
 * (Polish Pass 5A v1.5.0). Expressive furred shoulders, tribal gear, weapons & faces.
 * Every <defs> gradient/clipPath ID uses React useId() for zero DOM ID collisions.
 */
export const PlanetOfApesIcon: React.FC<PlanetOfApesIconProps> = ({
  unitId,
  team = 'white',
  className = 'w-full h-full',
}) => {
  const uid = useId().replace(/[^a-zA-Z0-9_-]/g, '_');
  const ringId = `ape-ring-${unitId}-${uid}`;
  const bgId = `ape-bg-${unitId}-${uid}`;
  const clipId = `ape-clip-${unitId}-${uid}`;
  const goldId = `ape-gold-${unitId}-${uid}`;

  const ringPrimary = team === 'white' ? '#4ade80' : '#f43f5e';
  const ringSecondary = team === 'white' ? '#15803d' : '#9f1239';
  const bgInner = team === 'white' ? '#113322' : '#350d1c';
  const bgOuter = team === 'white' ? '#071710' : '#18060e';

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
          <stop offset="0%" stopColor={bgInner} />
          <stop offset="100%" stopColor={bgOuter} />
        </radialGradient>
        <clipPath id={clipId}>
          <circle cx="32" cy="32" r="27.2" />
        </clipPath>
        <linearGradient id={goldId} x1="16" y1="12" x2="52" y2="52" gradientUnits="userSpaceOnUse">
          <stop offset="0%" stopColor="#fef08a" />
          <stop offset="55%" stopColor="#f59e0b" />
          <stop offset="100%" stopColor="#b45309" />
        </linearGradient>
      </defs>

      {/* Medallion base */}
      <circle cx="32" cy="32" r="29" fill={`url(#${bgId})`} stroke={`url(#${ringId})`} strokeWidth="3" />
      <circle cx="32" cy="32" r="25.5" stroke={ringPrimary} strokeOpacity="0.24" strokeWidth="1" />

      <g clipPath={`url(#${clipId})`}>
        {/* 1. APE SCOUT (Pawn) — Agile chimp bust, leather bandolier & spear tip behind right shoulder */}
        {unitId === 'ape_scout' && (
          <g>
            {/* Spear shaft & sharp flint tip behind right shoulder */}
            <line x1="42" y1="54" x2="52" y2="12" stroke="#92400e" strokeWidth="2.8" strokeLinecap="round" />
            <polygon points="52,12 56,9 48,10.5 50.5,17" fill="#e2e8f0" stroke="#0f172a" strokeWidth="1" />

            {/* Dark-brown furred shoulders & chest */}
            <path
              d="M12 58 L16 40 Q23 36 32 36 Q41 36 48 40 L52 58 Z"
              fill="#3f342d"
              stroke="#0f172a"
              strokeWidth="1.8"
              strokeLinejoin="round"
            />
            {/* Leather scout bandolier strap */}
            <path d="M18 39 L44 57" stroke="#b45309" strokeWidth="4.2" strokeLinecap="round" />
            <path d="M18 39 L44 57" stroke="#fde68a" strokeWidth="1" strokeDasharray="3 3" />

            {/* Chimp ears + head */}
            <circle cx="20" cy="26" r="4.3" fill="#78716c" stroke="#1c1917" strokeWidth="1.4" />
            <circle cx="44" cy="26" r="4.3" fill="#78716c" stroke="#1c1917" strokeWidth="1.4" />
            <ellipse cx="32" cy="26.5" rx="11.5" ry="12.5" fill="#292524" stroke="#0f172a" strokeWidth="1.6" />
            {/* Expressive face mask */}
            <ellipse cx="32" cy="29.5" rx="8.8" ry="8.5" fill="#a8a29e" />
            <path d="M24 23 Q32 20 40 23" stroke="#1c1917" strokeWidth="2.6" strokeLinecap="round" />
            {/* Alert amber eyes + green war-paint streaks */}
            <circle cx="28" cy="26" r="1.8" fill="#1c1917" />
            <circle cx="36" cy="26" r="1.8" fill="#1c1917" />
            <circle cx="28.3" cy="25.5" r="0.7" fill="#fbbf24" />
            <circle cx="36.3" cy="25.5" r="0.7" fill="#fbbf24" />
            <path d="M23.5 30.2 L27 29.4 M40.5 30.2 L37 29.4" stroke="#4ade80" strokeWidth="1.8" strokeLinecap="round" />
            <path d="M28.5 34 Q32 35.6 35.5 34" stroke="#292524" strokeWidth="1.5" strokeLinecap="round" />
          </g>
        )}

        {/* 2. ROCKET (Knight) — Broad scarred chimp lieutenant, woven shoulder harness, white cheek paint & torch/club */}
        {unitId === 'ape_rocket' && (
          <g>
            {/* Flaming wooden war club behind left shoulder */}
            <line x1="16" y1="52" x2="11" y2="18" stroke="#78350f" strokeWidth="3.2" strokeLinecap="round" />
            <path d="M11 19 Q7 13 12 9 Q16 14 13 20 Z" fill="#f97316" stroke="#fde047" strokeWidth="1" />

            {/* Muscular lieutenant shoulders & chest */}
            <path
              d="M10 58 L14 38 Q23 34 32 35 Q41 34 50 38 L54 58 Z"
              fill="#292524"
              stroke="#0f172a"
              strokeWidth="1.8"
              strokeLinejoin="round"
            />
            {/* Rugged woven harness + chest scar */}
            <path d="M17 38 L32 50 L47 38" stroke="#92400e" strokeWidth="3.6" fill="none" strokeLinecap="round" />
            <path d="M27 48 L36 53" stroke="#fca5a5" strokeOpacity="0.6" strokeWidth="1.4" strokeLinecap="round" />

            {/* Ears & angular chimp head */}
            <circle cx="19.5" cy="25.5" r="4.4" fill="#78716c" stroke="#0f172a" strokeWidth="1.4" />
            <circle cx="44.5" cy="25.5" r="4.4" fill="#78716c" stroke="#0f172a" strokeWidth="1.4" />
            <ellipse cx="32" cy="26" rx="12" ry="12.8" fill="#1c1917" stroke="#0f172a" strokeWidth="1.6" />
            <ellipse cx="32" cy="29.5" rx="9" ry="8.4" fill="#8f857d" />
            {/* Fierce brow + amber eyes */}
            <path d="M23.5 22.5 L31 24.8 M40.5 22.5 L33 24.8" stroke="#0c0a09" strokeWidth="2.6" strokeLinecap="round" />
            <circle cx="28" cy="26.2" r="1.8" fill="#0c0a09" />
            <circle cx="36" cy="26.2" r="1.8" fill="#0c0a09" />
            <circle cx="28.3" cy="25.8" r="0.8" fill="#f59e0b" />
            <circle cx="36.3" cy="25.8" r="0.8" fill="#f59e0b" />
            {/* White tribal stripes on cheekbones */}
            <path d="M23 29.5 L27 28.5 M23.5 32 L27 31.2 M41 29.5 L37 28.5 M40.5 32 L37 31.2" stroke="#f8fafc" strokeWidth="1.4" strokeLinecap="round" />
            <path d="M28 34.5 Q32 32.8 36 34.5" stroke="#1c1917" strokeWidth="1.6" strokeLinecap="round" />
          </g>
        )}

        {/* 3. NOA (Bishop) — Athletic young chimp with falconer arm-guard & golden eagle Sun-Di soaring behind shoulder */}
        {unitId === 'ape_noa' && (
          <g>
            {/* Golden Eagle Sun-Di with spread wings perched/swooping behind left shoulder! */}
            <g transform="translate(15 21)">
              <path
                d="M0 4 C-6 -4 -10 -7 -12 -3 C-10 3 -5 7 1 8 L10 3 C14 -2 17 -6 14 -8 C9 -6 5 -2 0 4 Z"
                fill={`url(#${goldId})`}
                stroke="#0f172a"
                strokeWidth="1.2"
                strokeLinejoin="round"
              />
              <circle cx="3" cy="-2" r="3" fill="#fef3c7" stroke="#0f172a" strokeWidth="1.1" />
              <polygon points="5.5,-2.5 9,-1.2 5.5,0.2" fill="#f59e0b" stroke="#0f172a" strokeWidth="0.8" />
              <circle cx="3.8" cy="-2.4" r="0.8" fill="#0f172a" />
            </g>

            {/* Warm russet-brown furred shoulders + falconer leather guard */}
            <path
              d="M12 58 L16 40 Q24 36 32 36 Q40 36 48 40 L52 58 Z"
              fill="#573926"
              stroke="#0f172a"
              strokeWidth="1.8"
              strokeLinejoin="round"
            />
            {/* Braided collar & leather falconry shoulder pad */}
            <path d="M16 40 L26 42 L24 55 L13 55 Z" fill="#92400e" stroke="#facc15" strokeWidth="1.2" />
            <path d="M23 39 Q32 45 41 39" stroke="#fde047" strokeWidth="2.2" fill="none" strokeLinecap="round" />
            {/* Shock staff tip behind right shoulder */}
            <line x1="47" y1="54" x2="53" y2="16" stroke="#94a3b8" strokeWidth="2.2" strokeLinecap="round" />
            <circle cx="53" cy="16" r="2.5" fill="#38bdf8" stroke="#e0f2fe" strokeWidth="1" />

            {/* Young determined Noa head */}
            <circle cx="21" cy="26.5" r="4" fill="#a88b76" stroke="#1c1917" strokeWidth="1.3" />
            <circle cx="43" cy="26.5" r="4" fill="#a88b76" stroke="#1c1917" strokeWidth="1.3" />
            <ellipse cx="32" cy="26.5" rx="11" ry="12" fill="#452c1e" stroke="#0f172a" strokeWidth="1.6" />
            <ellipse cx="32" cy="29.5" rx="8.5" ry="8.2" fill="#c2a38a" />
            <path d="M25 23.2 Q32 20.5 39 23.2" stroke="#291a12" strokeWidth="2.3" strokeLinecap="round" />
            <circle cx="28.3" cy="26.2" r="1.8" fill="#1c1917" />
            <circle cx="35.7" cy="26.2" r="1.8" fill="#1c1917" />
            <circle cx="28.6" cy="25.7" r="0.7" fill="#fef08a" />
            <circle cx="36" cy="25.7" r="0.7" fill="#fef08a" />
            <path d="M28.5 33.8 Q32 35.8 35.5 33.8" stroke="#452c1e" strokeWidth="1.5" strokeLinecap="round" />
          </g>
        )}

        {/* 4. MORRIS (Rook) — Massive wise orangutan, copper shaggy shoulders, broad cheek flanges & tribal shawl */}
        {unitId === 'ape_morris' && (
          <g>
            {/* Massive broad burnt-orange shaggy orangutan shoulders */}
            <path
              d="M6 59 L10 37 Q20 31 32 32 Q44 31 54 37 L58 59 Z"
              fill="#9a3412"
              stroke="#0f172a"
              strokeWidth="1.9"
              strokeLinejoin="round"
            />
            {/* Shaggy copper fur streaks */}
            <path
              d="M12 42 L10 54 M17 44 L15 56 M47 44 L49 56 M52 42 L54 54"
              stroke="#ea580c"
              strokeWidth="2.4"
              strokeLinecap="round"
            />
            {/* Woven sage tribal shawl across chest */}
            <path d="M16 40 Q32 50 48 40 L45 52 Q32 58 19 52 Z" fill="#166534" stroke="#86efac" strokeWidth="1.2" />

            {/* Orangutan mane + iconic broad cheek flanges */}
            <ellipse cx="32" cy="26" rx="15" ry="14" fill="#c2410c" stroke="#0f172a" strokeWidth="1.6" />
            <ellipse cx="21" cy="27.5" rx="4.8" ry="7.8" fill="#57534e" stroke="#1c1917" strokeWidth="1.3" />
            <ellipse cx="43" cy="27.5" rx="4.8" ry="7.8" fill="#57534e" stroke="#1c1917" strokeWidth="1.3" />
            {/* Wise gentle face */}
            <ellipse cx="32" cy="28" rx="8.6" ry="9.5" fill="#8f857d" />
            <path d="M25.5 23.5 Q32 21.5 38.5 23.5" stroke="#431407" strokeWidth="2.1" strokeLinecap="round" />
            <circle cx="28.3" cy="26" r="1.7" fill="#1c1917" />
            <circle cx="35.7" cy="26" r="1.7" fill="#1c1917" />
            <circle cx="28.6" cy="25.5" r="0.7" fill="#fef08a" />
            <circle cx="36" cy="25.5" r="0.7" fill="#fef08a" />
            {/* Warm wise smile */}
            <path d="M28 33 Q32 35.5 36 33" stroke="#292524" strokeWidth="1.6" strokeLinecap="round" />
          </g>
        )}

        {/* 5. KOBA (Queen) — Scarred bonobo warrior, blind left eye, bared fangs & tactical assault rifle across chest */}
        {unitId === 'ape_koba' && (
          <g>
            {/* Lean dark charcoal bonobo shoulders */}
            <path
              d="M11 58 L15 39 Q23 36 32 36 Q41 36 49 39 L53 58 Z"
              fill="#1c1917"
              stroke="#090d16"
              strokeWidth="1.8"
              strokeLinejoin="round"
            />
            {/* Tactical black assault rifle slung diagonally across chest! */}
            <g transform="rotate(-24 32 48)">
              <rect x="11" y="45" width="42" height="5.5" rx="1.2" fill="#334155" stroke="#090d16" strokeWidth="1.3" />
              <rect x="44" y="46.2" width="12" height="2.6" rx="0.8" fill="#64748b" />
              <rect x="27" y="49.5" width="4.5" height="7" rx="1" fill="#1e293b" stroke="#090d16" strokeWidth="1" />
              <circle cx="55" cy="47.5" r="2.2" fill="#f97316" />
            </g>

            {/* Ears & gaunt scarred bonobo head */}
            <circle cx="20" cy="25.5" r="4" fill="#57534e" stroke="#090d16" strokeWidth="1.3" />
            <circle cx="44" cy="25.5" r="4" fill="#57534e" stroke="#090d16" strokeWidth="1.3" />
            <ellipse cx="32" cy="25.5" rx="11.2" ry="12.2" fill="#1c1917" stroke="#090d16" strokeWidth="1.6" />
            <ellipse cx="32" cy="28.5" rx="8.6" ry="8.4" fill="#78716c" />
            {/* Jagged pale scar slashing across blind left eye */}
            <path d="M24 19 L30.5 32.5" stroke="#fecaca" strokeWidth="2.1" strokeLinecap="round" />
            <path d="M24 19 L30.5 32.5" stroke="#ef4444" strokeWidth="0.9" strokeLinecap="round" />
            {/* Blind milky left eye vs burning crimson-amber right eye */}
            <circle cx="27.8" cy="25.5" r="2" fill="#e2e8f0" stroke="#475569" strokeWidth="0.8" />
            <circle cx="36.2" cy="25.5" r="2.1" fill="#090d16" />
            <circle cx="36.2" cy="25.5" r="1.2" fill="#ef4444" />
            <path d="M23.5 22 L31 24.4 M40.5 21.8 L33.2 24.4" stroke="#090d16" strokeWidth="2.4" strokeLinecap="round" />
            {/* Snarling bared fangs */}
            <path d="M26.5 32.2 H37.5 L36.2 35.8 H27.8 Z" fill="#090d16" stroke="#1c1917" strokeWidth="1" />
            <polygon points="28,32.4 29.4,35.2 30.8,32.4" fill="#f8fafc" />
            <polygon points="33.2,32.4 34.6,35.2 36,32.4" fill="#f8fafc" />
          </g>
        )}

        {/* 6. CAESAR (King) — Regal alpha bust, iconic white diamond chest war-paint, emerald eyes & golden alpha spear */}
        {unitId === 'ape_caesar' && (
          <g>
            {/* Alpha golden-tipped war spear upright behind right shoulder */}
            <line x1="47" y1="58" x2="50" y2="10" stroke="#78350f" strokeWidth="2.8" strokeLinecap="round" />
            <polygon points="50,9 54,16 50,14 46,16" fill={`url(#${goldId})`} stroke="#0f172a" strokeWidth="1" />

            {/* Commanding wide dark-furred alpha shoulders & torso */}
            <path
              d="M9 58 L14 38 Q22 34 32 34 Q42 34 50 38 L55 58 Z"
              fill="#1c1917"
              stroke="#090d16"
              strokeWidth="1.9"
              strokeLinejoin="round"
            />
            {/* Iconic Caesar white diamond / circle-split war-paint emblem on chest! */}
            <polygon
              points="32,39 39.5,46.5 32,54 24.5,46.5"
              stroke="#f8fafc"
              strokeWidth="2.1"
              fill="none"
            />
            <line x1="32" y1="39.5" x2="32" y2="53.5" stroke="#f8fafc" strokeWidth="1.8" />
            <line x1="25.5" y1="46.5" x2="38.5" y2="46.5" stroke="#f8fafc" strokeWidth="1.4" />
            {/* Crimson/gold royal shoulder strap */}
            <path d="M16 40 L25 56" stroke="#b91c1c" strokeWidth="3.2" strokeLinecap="round" />

            {/* Proud alpha ears & sculpted head */}
            <circle cx="19.5" cy="25" r="4.3" fill="#78716c" stroke="#090d16" strokeWidth="1.4" />
            <circle cx="44.5" cy="25" r="4.3" fill="#78716c" stroke="#090d16" strokeWidth="1.4" />
            <ellipse cx="32" cy="25" rx="12" ry="13" fill="#1c1917" stroke="#090d16" strokeWidth="1.7" />
            <ellipse cx="32" cy="28.5" rx="9.2" ry="8.6" fill="#a8a29e" />
            {/* Iconic white war-paint brow mark */}
            <path d="M29 16.5 L32 14 L35 16.5 L32 19.5 Z" fill="#f8fafc" fillOpacity="0.9" />
            {/* Heavy resolute alpha brow */}
            <path d="M23.2 22.5 Q32 20 40.8 22.5" stroke="#0c0a09" strokeWidth="2.8" strokeLinecap="round" />
            {/* Piercing intelligent emerald-green eyes */}
            <ellipse cx="27.8" cy="25.8" rx="2.3" ry="1.9" fill="#090d16" />
            <ellipse cx="36.2" cy="25.8" rx="2.3" ry="1.9" fill="#090d16" />
            <circle cx="27.8" cy="25.8" r="1.35" fill="#22c55e" />
            <circle cx="36.2" cy="25.8" r="1.35" fill="#22c55e" />
            <circle cx="28.2" cy="25.3" r="0.5" fill="#dcfce7" />
            <circle cx="36.6" cy="25.3" r="0.5" fill="#dcfce7" />
            {/* Stern resolute mouth */}
            <path d="M27.5 33.4 Q32 32.4 36.5 33.4" stroke="#1c1917" strokeWidth="1.8" strokeLinecap="round" />
          </g>
        )}
      </g>
    </svg>
  );
};

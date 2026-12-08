import React, { useId } from 'react';
import { Team, UnitId } from '../../engine/types';

interface AvengersIconProps {
  unitId: UnitId;
  team?: Team;
  className?: string;
}

/**
 * Unified-style hand-crafted bust portraits for all 6 Avengers heroes (Polish Pass 5A v1.5.0).
 * Full head + shoulders + torso + signature gear inside a crisp circular medallion.
 * Every <defs> gradient/clipPath ID uses React useId() for zero DOM ID collisions.
 */
export const AvengersIcon: React.FC<AvengersIconProps> = ({
  unitId,
  team = 'white',
  className = 'w-full h-full',
}) => {
  const uid = useId().replace(/[^a-zA-Z0-9_-]/g, '_');
  const ringId = `av-ring-${unitId}-${uid}`;
  const bgId = `av-bg-${unitId}-${uid}`;
  const clipId = `av-clip-${unitId}-${uid}`;
  const metalId = `av-metal-${unitId}-${uid}`;
  const goldId = `av-gold-${unitId}-${uid}`;
  const glowId = `av-glow-${unitId}-${uid}`;

  const ringPrimary = team === 'white' ? '#38bdf8' : '#f43f5e';
  const ringSecondary = team === 'white' ? '#1d4ed8' : '#9f1239';
  const bgCore = team === 'white' ? '#162a56' : '#3a0b24';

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
          <stop offset="100%" stopColor="#070d1d" />
        </radialGradient>
        <clipPath id={clipId}>
          <circle cx="32" cy="32" r="27.2" />
        </clipPath>
        <linearGradient id={metalId} x1="16" y1="12" x2="48" y2="54" gradientUnits="userSpaceOnUse">
          <stop offset="0%" stopColor="#f1f5f9" />
          <stop offset="50%" stopColor="#94a3b8" />
          <stop offset="100%" stopColor="#334155" />
        </linearGradient>
        <linearGradient id={goldId} x1="18" y1="14" x2="46" y2="54" gradientUnits="userSpaceOnUse">
          <stop offset="0%" stopColor="#fef08a" />
          <stop offset="50%" stopColor="#f59e0b" />
          <stop offset="100%" stopColor="#b45309" />
        </linearGradient>
        <radialGradient id={glowId} cx="50%" cy="50%" r="50%">
          <stop offset="0%" stopColor="#67e8f9" stopOpacity="0.95" />
          <stop offset="100%" stopColor="#0284c7" stopOpacity="0" />
        </radialGradient>
      </defs>

      {/* Medallion base */}
      <circle cx="32" cy="32" r="29" fill={`url(#${bgId})`} stroke={`url(#${ringId})`} strokeWidth="3" />
      <circle cx="32" cy="32" r="25.5" stroke={ringPrimary} strokeOpacity="0.24" strokeWidth="1" />

      <g clipPath={`url(#${clipId})`}>
        {/* 1. ANT-MAN (Pawn) — Pym Tech tactical suit torso, regulator core, red-visor helmet & quantum echo */}
        {unitId === 'av_antman' && (
          <g>
            {/* Quantum shrink echo rings behind shoulders */}
            <circle cx="32" cy="31" r="21" stroke="#22d3ee" strokeOpacity="0.32" strokeWidth="1.2" strokeDasharray="4 3" />
            <circle cx="32" cy="31" r="16.5" stroke="#f43f5e" strokeOpacity="0.32" strokeWidth="1.1" strokeDasharray="3 3" />

            {/* Tactical red & charcoal leather torso + shoulder pads */}
            <path
              d="M12 58 L17 41 Q24 37 32 37 Q40 37 47 41 L52 58 Z"
              fill="#991b1b"
              stroke="#0f172a"
              strokeWidth="1.8"
              strokeLinejoin="round"
            />
            <path d="M16 42 L24 44 L23 58 L13 58 Z" fill="#1e293b" stroke="#0f172a" strokeWidth="1.2" />
            <path d="M48 42 L40 44 L41 58 L51 58 Z" fill="#1e293b" stroke="#0f172a" strokeWidth="1.2" />
            {/* Silver chest harness & glowing Pym regulator */}
            <path d="M24 41 L27 56 M40 41 L37 56" stroke="#cbd5e1" strokeWidth="2.1" strokeLinecap="round" />
            <circle cx="32" cy="48.5" r="4.2" fill="#0f172a" stroke="#cbd5e1" strokeWidth="1.4" />
            <circle cx="32" cy="48.5" r="2.2" fill="#38bdf8" />
            <circle cx="32" cy="48.5" r="1" fill="#e0f2fe" />

            {/* Silver antennae */}
            <path d="M23 19 L17 11 M41 19 L47 11" stroke="#cbd5e1" strokeWidth="2.2" strokeLinecap="round" />
            <circle cx="17" cy="11" r="1.9" fill="#ef4444" stroke="#0f172a" strokeWidth="0.9" />
            <circle cx="47" cy="11" r="1.9" fill="#ef4444" stroke="#0f172a" strokeWidth="0.9" />

            {/* Pym chrome-silver helmet */}
            <path
              d="M20 29 C20 17 26 13 32 13 C38 13 44 17 44 29 L42.5 39 C39 42.5 25 42.5 21.5 39 Z"
              fill={`url(#${metalId})`}
              stroke="#0f172a"
              strokeWidth="1.7"
              strokeLinejoin="round"
            />
            {/* Forehead red tech crest */}
            <path d="M29.5 13.5 H34.5 L33.5 23 H30.5 Z" fill="#dc2626" stroke="#0f172a" strokeWidth="0.9" />
            {/* Dual glowing crimson ant-eye lenses */}
            <path d="M21.5 24.5 Q26.5 22 30.8 26.5 L29.2 31.2 Q23.8 31 21.5 27.5 Z" fill="#ef4444" stroke="#0f172a" strokeWidth="1.2" />
            <path d="M42.5 24.5 Q37.5 22 33.2 26.5 L34.8 31.2 Q40.2 31 42.5 27.5 Z" fill="#ef4444" stroke="#0f172a" strokeWidth="1.2" />
            <path d="M23.5 26.2 L28.5 27.5 M40.5 26.2 L35.5 27.5" stroke="#fecaca" strokeWidth="1.1" strokeLinecap="round" />
            {/* Breather mask & mandible vents */}
            <path d="M26 34 H38 L36.5 40 H27.5 Z" fill="#1e293b" stroke="#94a3b8" strokeWidth="1.1" />
            <line x1="29" y1="35.5" x2="29" y2="38.8" stroke="#cbd5e1" strokeWidth="1.2" />
            <line x1="32" y1="35.5" x2="32" y2="39.2" stroke="#cbd5e1" strokeWidth="1.2" />
            <line x1="35" y1="35.5" x2="35" y2="38.8" stroke="#cbd5e1" strokeWidth="1.2" />
          </g>
        )}

        {/* 2. SPIDER-MAN (Knight) — Athletic red/navy bust, black chest spider, expressive white lenses & webline */}
        {unitId === 'av_spiderman' && (
          <g>
            {/* Dynamic white web strand shooting across background */}
            <path d="M6 20 Q28 24 58 10" stroke="#e2e8f0" strokeOpacity="0.65" strokeWidth="1.8" strokeLinecap="round" />
            <path d="M10 15 L15 26 M48 11 L52 21" stroke="#cbd5e1" strokeOpacity="0.45" strokeWidth="1" />

            {/* Navy & crimson athletic shoulders + chest */}
            <path
              d="M11 58 L16 40 Q23 36 32 36 Q41 36 48 40 L53 58 Z"
              fill="#1d4ed8"
              stroke="#0f172a"
              strokeWidth="1.8"
              strokeLinejoin="round"
            />
            {/* Red chest & shoulder yoke */}
            <path
              d="M17 40 Q24 36 32 36 Q40 36 47 40 L43 58 H21 Z"
              fill="#dc2626"
              stroke="#0f172a"
              strokeWidth="1.4"
            />
            {/* Chest web lines */}
            <path d="M22 44 Q32 41 42 44 M21 51 Q32 48 43 51" stroke="#450a0a" strokeWidth="0.9" strokeOpacity="0.6" />
            {/* Iconic black chest spider emblem */}
            <ellipse cx="32" cy="48.5" rx="2.3" ry="3.4" fill="#090d16" />
            <circle cx="32" cy="44.4" r="1.4" fill="#090d16" />
            <path
              d="M30 45.5 L25.5 43 M34 45.5 L38.5 43 M29.8 47.5 L24.8 47.5 M34.2 47.5 L39.2 47.5 M30 49.5 L25.5 52.5 M34 49.5 L38.5 52.5"
              stroke="#090d16"
              strokeWidth="1.2"
              strokeLinecap="round"
            />

            {/* Spider-Man masked head */}
            <path
              d="M20 27 C20 15 25.5 11.5 32 11.5 C38.5 11.5 44 15 44 27 C44 35 38.5 40.5 32 40.5 C25.5 40.5 20 35 20 27 Z"
              fill="#ef4444"
              stroke="#0f172a"
              strokeWidth="1.8"
            />
            {/* Crisp mask web pattern */}
            <path
              d="M32 12 V40 M22 20 L42 34 M42 20 L22 34 M23 17 Q32 21 41 17 M21 33 Q32 36.5 43 33"
              stroke="#450a0a"
              strokeWidth="0.9"
              strokeOpacity="0.65"
            />
            {/* Expressive oversized comic lenses with thick dark frames */}
            <path
              d="M21.5 22.5 C25 20.5 29.8 23.8 30.8 28.5 C27 30.8 22.2 29.2 21.5 22.5 Z"
              fill="#ffffff"
              stroke="#090d16"
              strokeWidth="2.3"
              strokeLinejoin="round"
            />
            <path
              d="M42.5 22.5 C39 20.5 34.2 23.8 33.2 28.5 C37 30.8 41.8 29.2 42.5 22.5 Z"
              fill="#ffffff"
              stroke="#090d16"
              strokeWidth="2.3"
              strokeLinejoin="round"
            />
          </g>
        )}

        {/* 3. DOCTOR STRANGE (Bishop) — High crimson Cloak of Levitation, blue tunic, Eye of Agamotto & orange rune */}
        {unitId === 'av_strange' && (
          <g>
            {/* Glowing orange Eldritch runic mandala behind right shoulder */}
            <g transform="translate(50 26)">
              <circle r="10.5" fill="#f97316" fillOpacity="0.18" stroke="#fb923c" strokeWidth="1.5" />
              <circle r="6.8" stroke="#fde047" strokeWidth="1" strokeDasharray="3 2" />
              <polygon points="0,-8 7,4 -7,4" stroke="#fbbf24" strokeWidth="1" fill="none" />
              <polygon points="0,8 7,-4 -7,-4" stroke="#fbbf24" strokeWidth="1" fill="none" />
            </g>

            {/* Crimson Cloak of Levitation — high iconic asymmetric collar & shoulders */}
            <path
              d="M9 58 L14 35 L18 20 L25 32 H39 L46 20 L50 35 L55 58 Z"
              fill="#b91c1c"
              stroke="#0f172a"
              strokeWidth="1.8"
              strokeLinejoin="round"
            />
            <path d="M18 22 L23 34 M46 22 L41 34" stroke="#facc15" strokeWidth="1.5" strokeLinecap="round" />

            {/* Deep Sorcerer Supreme navy tunic + crossed sash */}
            <path
              d="M19 58 L22 39 H42 L45 58 Z"
              fill="#1e3a8a"
              stroke="#0f172a"
              strokeWidth="1.5"
            />
            <path d="M22 40 L39 57 M42 40 L25 57" stroke="#1e293b" strokeWidth="2.8" />
            {/* Eye of Agamotto glowing emerald pendant */}
            <ellipse cx="32" cy="45" rx="4.4" ry="3.2" fill={`url(#${goldId})`} stroke="#0f172a" strokeWidth="1.1" />
            <circle cx="32" cy="45" r="1.7" fill="#22c55e" />
            <circle cx="32" cy="45" r="0.7" fill="#dcfce7" />

            {/* Head, dark hair with iconic silver-white temples & sculpted goatee */}
            <path
              d="M23 27 C23 16 27 13 32 13 C37 13 41 16 41 27 C41 34.5 37 39 32 39 C27 39 23 34.5 23 27 Z"
              fill="#f1c7a4"
              stroke="#0f172a"
              strokeWidth="1.6"
            />
            {/* Hair crown + white side streaks */}
            <path
              d="M22.5 25 C21.5 14 27 10.5 32 11.5 C37 10.5 42.5 14 41.5 25 C39.5 19.5 36.5 17 32 17.5 C27.5 17 24.5 19.5 22.5 25 Z"
              fill="#1e293b"
              stroke="#0f172a"
              strokeWidth="1.3"
            />
            <path d="M22.8 22.5 Q24.2 25 23.2 27.5 M41.2 22.5 Q39.8 25 40.8 27.5" stroke="#e2e8f0" strokeWidth="1.8" strokeLinecap="round" />
            {/* Focused eyes & brows */}
            <path d="M25.5 24 L30 25 M38.5 24 L34 25" stroke="#0f172a" strokeWidth="1.5" strokeLinecap="round" />
            <circle cx="28" cy="27" r="1.3" fill="#0f172a" />
            <circle cx="36" cy="27" r="1.3" fill="#0f172a" />
            {/* Goatee & mustache */}
            <path d="M28 33 Q32 31.8 36 33" stroke="#1e293b" strokeWidth="1.6" strokeLinecap="round" />
            <path d="M29 36.5 Q32 39.5 35 36.5 L33.2 38.8 H30.8 Z" fill="#1e293b" />
          </g>
        )}

        {/* 4. HULK (Rook) — Massive hunched gamma-green trapezius & chest, roaring jaw, gamma fissures */}
        {unitId === 'av_hulk' && (
          <g>
            {/* Gamma energy aura behind massive shoulders */}
            <path d="M10 34 L16 26 M54 34 L48 26" stroke="#4ade80" strokeOpacity="0.55" strokeWidth="2.2" strokeLinecap="round" />

            {/* Colossal hunched Hulk shoulders & muscular torso filling the medallion */}
            <path
              d="M5 59 L9 36 Q16 26 24 27 L32 29 L40 27 Q48 26 55 36 L59 59 Z"
              fill="#16a34a"
              stroke="#052e16"
              strokeWidth="2"
              strokeLinejoin="round"
            />
            {/* Sculpted pectoral & collarbone shading */}
            <path d="M14 47 Q23 51 31 46 M50 47 Q41 51 33 46" stroke="#14532d" strokeWidth="2.2" strokeLinecap="round" />
            <path d="M16 38 Q22 34 28 38 M48 38 Q42 34 36 38" stroke="#4ade80" strokeOpacity="0.55" strokeWidth="1.6" strokeLinecap="round" />
            {/* Torn purple garment scrap near waist */}
            <path d="M15 58 L21 53 L28 57 L36 53 L44 57 L49 58 Z" fill="#6b21a8" stroke="#0f172a" strokeWidth="1.2" />

            {/* Thick square Hulk head */}
            <path
              d="M21 25 C21 15.5 25 13 32 13 C39 13 43 15.5 43 25 L41.5 37 C39 40.5 25 40.5 22.5 37 Z"
              fill="#22c55e"
              stroke="#052e16"
              strokeWidth="1.8"
            />
            {/* Wild jagged black hair */}
            <path
              d="M20.5 22 L22 14 L26 16.5 L29.5 11.5 L33.5 15 L37.5 12 L41 16 L43.5 22 C40 19.5 24 19.5 20.5 22 Z"
              fill="#090d16"
            />
            {/* Heavy furrowed angry brow & glowing gamma eyes */}
            <path d="M23 23.5 L30.5 26 M41 23.5 L33.5 26" stroke="#052e16" strokeWidth="2.8" strokeLinecap="round" />
            <rect x="25" y="26.2" width="4.4" height="2.2" rx="0.9" fill="#dcfce7" />
            <rect x="34.6" y="26.2" width="4.4" height="2.2" rx="0.9" fill="#dcfce7" />
            {/* Clenched roaring teeth */}
            <rect x="25.5" y="32.2" width="13" height="5.2" rx="1.6" fill="#f8fafc" stroke="#052e16" strokeWidth="1.4" />
            <path d="M25.8 34.8 H38.2 M29.5 32.4 V37.2 M34.5 32.4 V37.2" stroke="#052e16" strokeWidth="1.1" />
          </g>
        )}

        {/* 5. THOR (Queen) — Asgardian plated armor with 6 glowing discs, red cape, winged helm & lightning Mjolnir */}
        {unitId === 'av_thor' && (
          <g>
            {/* Flowing crimson cape behind shoulders */}
            <path d="M9 58 L14 36 L50 36 L55 58 Z" fill="#b91c1c" stroke="#0f172a" strokeWidth="1.6" />

            {/* Raised Mjolnir hammer with crackling cyan lightning on right side */}
            <g transform="translate(47 16) rotate(12)">
              <rect x="-1.6" y="9" width="3.2" height="14" rx="1" fill="#78350f" stroke="#0f172a" strokeWidth="1" />
              <rect x="-7" y="0" width="14" height="10" rx="2" fill={`url(#${metalId})`} stroke="#0f172a" strokeWidth="1.4" />
              <path d="M-9 -2 L-4 3 M9 -3 L5 2" stroke="#38bdf8" strokeWidth="1.8" strokeLinecap="round" />
            </g>

            {/* Asgardian dark-steel armored chest & pauldrons */}
            <path
              d="M14 58 L18 39 Q25 36 32 36 Q39 36 46 39 L50 58 Z"
              fill="#1e293b"
              stroke="#0f172a"
              strokeWidth="1.8"
            />
            {/* 6 iconic silver-blue Asgardian chest discs */}
            <circle cx="24.5" cy="43" r="2.7" fill="#cbd5e1" stroke="#38bdf8" strokeWidth="1" />
            <circle cx="39.5" cy="43" r="2.7" fill="#cbd5e1" stroke="#38bdf8" strokeWidth="1" />
            <circle cx="25.5" cy="50" r="2.5" fill="#94a3b8" stroke="#38bdf8" strokeWidth="0.9" />
            <circle cx="38.5" cy="50" r="2.5" fill="#94a3b8" stroke="#38bdf8" strokeWidth="0.9" />
            <path d="M32 38 V57" stroke="#64748b" strokeWidth="1.6" />

            {/* Golden mane & bearded face */}
            <path d="M21 28 L18 39 L24 38 M43 28 L46 39 L40 38" fill="#eab308" stroke="#0f172a" strokeWidth="1.2" />
            <path
              d="M23 25 C23 16 27 13 32 13 C37 13 41 16 41 25 C41 33.5 37 38.5 32 38.5 C27 38.5 23 33.5 23 25 Z"
              fill="#f1c7a4"
              stroke="#0f172a"
              strokeWidth="1.6"
            />
            {/* Silver winged Asgardian battle helm */}
            <path
              d="M22 24 C22 14 26.5 11.5 32 11.5 C37.5 11.5 42 14 42 24 L37 22 L32 25.5 L27 22 Z"
              fill={`url(#${metalId})`}
              stroke="#0f172a"
              strokeWidth="1.5"
              strokeLinejoin="round"
            />
            {/* Wings on helmet */}
            <path d="M22 21 L12 13 L15 22 L21 24 Z" fill="#f8fafc" stroke="#0f172a" strokeWidth="1.3" strokeLinejoin="round" />
            <path d="M42 21 L52 13 L49 22 L43 24 Z" fill="#f8fafc" stroke="#0f172a" strokeWidth="1.3" strokeLinejoin="round" />
            {/* Lightning-charged blue eyes */}
            <rect x="25.5" y="25.5" width="4.2" height="2.2" rx="1" fill="#38bdf8" />
            <rect x="34.3" y="25.5" width="4.2" height="2.2" rx="1" fill="#38bdf8" />
            {/* Golden warrior beard */}
            <path d="M24 31.5 Q32 41 40 31.5 Q36 35 32 35 Q28 35 24 31.5 Z" fill="#d97706" stroke="#0f172a" strokeWidth="1.1" />
            <path d="M28.5 31.8 Q32 30.8 35.5 31.8" stroke="#fef08a" strokeWidth="1.4" strokeLinecap="round" />
          </g>
        )}

        {/* 6. IRON MAN (King) — Sculpted crimson/gold Mark-85 armor, glowing cyan Arc Reactor & iconic gold faceplate */}
        {unitId === 'av_ironman' && (
          <g>
            {/* Glowing cyan Unibeam ambient halo behind chest */}
            <circle cx="32" cy="48" r="14" fill={`url(#${glowId})`} opacity="0.45" />

            {/* Sculpted Mark-85 crimson & gold pauldrons + chest plate */}
            <path
              d="M10 58 L15 40 Q23 36 32 36 Q41 36 49 40 L54 58 Z"
              fill="#b91c1c"
              stroke="#0f172a"
              strokeWidth="1.8"
              strokeLinejoin="round"
            />
            {/* Gold shoulder trim & collar */}
            <path d="M15 40 L23 38 L21 48 L12 49 Z" fill={`url(#${goldId})`} stroke="#0f172a" strokeWidth="1.2" />
            <path d="M49 40 L41 38 L43 48 L52 49 Z" fill={`url(#${goldId})`} stroke="#0f172a" strokeWidth="1.2" />
            {/* Glowing cyan Arc Reactor */}
            <polygon
              points="32,42 38,46 35.5,53.5 28.5,53.5 26,46"
              fill="#0f172a"
              stroke="#fbbf24"
              strokeWidth="1.4"
            />
            <polygon points="32,43.8 36,46.6 34.4,51.8 29.6,51.8 28,46.6" fill="#22d3ee" />
            <circle cx="32" cy="48" r="2.1" fill="#ffffff" />

            {/* Iconic crimson & gold Iron Man helmet */}
            <path
              d="M20.5 25 C20.5 14 26 11 32 11 C38 11 43.5 14 43.5 25 L41.5 36.5 L36 40.5 H28 L22.5 36.5 Z"
              fill="#dc2626"
              stroke="#0f172a"
              strokeWidth="1.7"
              strokeLinejoin="round"
            />
            {/* Gold faceplate */}
            <path
              d="M23.5 19.5 L27.5 15.5 L30 18.5 H34 L36.5 15.5 L40.5 19.5 L39.5 34.5 L35.2 38.5 H28.8 L24.5 34.5 Z"
              fill={`url(#${goldId})`}
              stroke="#0f172a"
              strokeWidth="1.3"
              strokeLinejoin="round"
            />
            {/* Cheek contour & jaw seam */}
            <path d="M24.5 31.5 L28 33.5 H36 L39.5 31.5" stroke="#78350f" strokeWidth="1.3" strokeLinecap="round" />
            <line x1="28.8" y1="35.8" x2="35.2" y2="35.8" stroke="#0f172a" strokeWidth="1.4" strokeLinecap="round" />
            {/* Sharp glowing cyan eye slits */}
            <polygon points="24.5,24.2 30.2,25.6 29.2,27.8 24.8,26.6" fill="#38bdf8" stroke="#0f172a" strokeWidth="0.9" />
            <polygon points="39.5,24.2 33.8,25.6 34.8,27.8 39.2,26.6" fill="#38bdf8" stroke="#0f172a" strokeWidth="0.9" />
            <line x1="25.8" y1="25.6" x2="29" y2="26.4" stroke="#ffffff" strokeWidth="0.9" />
            <line x1="38.2" y1="25.6" x2="35" y2="26.4" stroke="#ffffff" strokeWidth="0.9" />
          </g>
        )}
      </g>
    </svg>
  );
};

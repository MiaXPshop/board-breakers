import React, { useId } from 'react';
import { PieceType, Team, UnitId } from '../../engine/types';
import { AvengersIcon } from './AvengersIcons';
import { BlackOrderIcon } from './BlackOrderIcons';
import { CybertronIcon } from './CybertronIcons';
import { MadnessIcon } from './MadnessIcons';
import { PlanetOfApesIcon } from './PlanetOfApesIcons';
import { SkibidiIcon } from './SkibidiIcons';
import { StarWarsIcon } from './StarWarsIcons';
import { Tf2Icon } from './Tf2Icons';

interface CharacterIconProps {
  type: PieceType;
  unitId?: UnitId;
  trickyPhase?: 'clown' | 'demon';
  team?: Team;
  className?: string;
  showRaidCrown?: boolean;
}

/**
 * Custom hand-crafted SVG portraits for all 3 factions (Crossover, TF2 Mercenaries, Madness Combat).
 * Routes TF2/Madness `unitId`s to their dedicated SVG packs while preserving Crossover portraits.
 */
export const CharacterIcon: React.FC<CharacterIconProps> = ({
  type,
  unitId,
  trickyPhase,
  team = 'white',
  className = 'w-full h-full',
  showRaidCrown = false,
}) => {
  const reactId = useId().replace(/[^a-zA-Z0-9_-]/g, '_');

  if (unitId && unitId.startsWith('tf2_')) {
    return <Tf2Icon unitId={unitId} team={team} className={className} />;
  }
  if (unitId && unitId.startsWith('mc_')) {
    return <MadnessIcon unitId={unitId} team={team} trickyPhase={trickyPhase} className={className} />;
  }
  if (unitId && unitId.startsWith('sw_')) {
    return <StarWarsIcon unitId={unitId} team={team} className={className} />;
  }
  if (unitId && unitId.startsWith('bo_')) {
    return <BlackOrderIcon unitId={unitId} team={team} className={className} />;
  }
  if (unitId && unitId.startsWith('av_')) {
    return <AvengersIcon unitId={unitId} team={team} className={className} />;
  }
  if (unitId && (unitId.startsWith('cyb_') || unitId === 'npc_optimus_prime')) {
    return <CybertronIcon unitId={unitId} team={team} className={className} />;
  }
  if (unitId && unitId.startsWith('ape_')) {
    return <PlanetOfApesIcon unitId={unitId} team={team} className={className} />;
  }
  if (unitId && unitId.startsWith('sk_')) {
    return <SkibidiIcon unitId={unitId} team={team} className={className} />;
  }

  const ringPrimary = team === 'white' ? '#22d3ee' : '#f43f5e';
  const ringSecondary = team === 'white' ? '#38bdf8' : '#c026d3';
  const bgFill = team === 'white' ? '#0d1b33' : '#250c1e';
  const ringId = `ring-${unitId ?? type}-${team}-${reactId}`;
  const bgId = `bg-${unitId ?? type}-${team}-${reactId}`;
  const spAuraId = `sp-aura-${reactId}`;

  const resolvedUnit = unitId ?? (
    type === 'queen'
      ? 'superman'
      : type === 'king'
        ? 'myers'
        : type === 'knight'
          ? 'scorpion'
          : type === 'rook'
            ? 'steve'
            : type === 'bishop'
              ? 'jotaro'
              : 'david'
  );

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
        <radialGradient id={bgId} cx="50%" cy="40%" r="55%">
          <stop offset="0%" stopColor={team === 'white' ? '#172d52' : '#3d1330'} />
          <stop offset="100%" stopColor={bgFill} />
        </radialGradient>
        {resolvedUnit === 'jotaro' && (
          <radialGradient id={spAuraId} cx="50%" cy="45%" r="52%">
            <stop offset="0%" stopColor="#c084fc" stopOpacity="0.58" />
            <stop offset="60%" stopColor="#7e22ce" stopOpacity="0.28" />
            <stop offset="100%" stopColor="#581c87" stopOpacity="0" />
          </radialGradient>
        )}
      </defs>

      {/* Outer token medallion */}
      <circle
        cx="32"
        cy="32"
        r="29"
        fill={`url(#${bgId})`}
        stroke={`url(#${ringId})`}
        strokeWidth="2.8"
      />
      <circle
        cx="32"
        cy="32"
        r="25.5"
        stroke={ringPrimary}
        strokeOpacity="0.25"
        strokeWidth="1"
      />

      {resolvedUnit === 'superman' && <SupermanArt />}
      {resolvedUnit === 'myers' && <MichaelMyersArt showCrown={showRaidCrown} />}
      {resolvedUnit === 'scorpion' && <ScorpionArt />}
      {resolvedUnit === 'steve' && <SteveArt />}
      {resolvedUnit === 'jotaro' && <JotaroArt auraGradId={spAuraId} />}
      {resolvedUnit === 'vader' && <DarthVaderArt />}
      {resolvedUnit === 'david' && <DavidMartinezArt />}
    </svg>
  );
};

/** Супермен (Ферзь) — плащ, S-щит и пылающие красные глаза */
const SupermanArt: React.FC = () => (
  <g>
    {/* Flowing crimson cape */}
    <path d="M13 48 L18 32 L46 32 L51 48 Q32 56 13 48 Z" fill="#dc2626" />
    {/* Blue suit chest */}
    <path d="M18 46 Q32 54 46 46 L43 34 L21 34 Z" fill="#1d4ed8" stroke="#60a5fa" strokeWidth="1" />
    {/* Iconic diamond crest */}
    <polygon points="32,37 38,41 32,48 26,41" fill="#facc15" stroke="#ef4444" strokeWidth="1.5" />
    <path d="M30 40.5 H34.5 L30 43.5 H34.5" stroke="#dc2626" strokeWidth="1.6" strokeLinecap="round" />
    {/* Head & dark hair with iconic curl */}
    <rect x="23" y="15" width="18" height="19" rx="7" fill="#fbd3b6" />
    <path
      d="M21 22 C21 12 43 12 43 22 C41 17 37 16 32 16 C28 16 25 18 21 22 Z"
      fill="#0f172a"
    />
    <path d="M31 15 Q34 19 30 21" stroke="#0f172a" strokeWidth="2.2" strokeLinecap="round" />
    {/* Glowing laser heat-vision eyes */}
    <ellipse cx="27.5" cy="24.5" rx="2.7" ry="1.6" fill="#ff1e42" />
    <ellipse cx="36.5" cy="24.5" rx="2.7" ry="1.6" fill="#ff1e42" />
    <circle cx="27.5" cy="24.5" r="1" fill="#ffffff" />
    <circle cx="36.5" cy="24.5" r="1" fill="#ffffff" />
    {/* Heat vision lens flare streaks */}
    <path d="M22 24.5 H31 M33 24.5 H42" stroke="#ff3b5c" strokeWidth="1.2" strokeOpacity="0.85" />
    {/* Queen tiara accent */}
    <path d="M24 12 L27 8 L32 11 L37 8 L40 12" stroke="#facc15" strokeWidth="1.6" strokeLinejoin="round" />
  </g>
);

/** Майкл Майерс (Король) — бледная маска, тёмный воротник, лезвие и корона в рейде */
const MichaelMyersArt: React.FC<{ showCrown: boolean }> = ({ showCrown }) => (
  <g>
    {/* Dark mechanic jumpsuit collar */}
    <path d="M16 52 L22 38 L32 43 L42 38 L48 52 Q32 57 16 52 Z" fill="#1e293b" stroke="#475569" strokeWidth="1.2" />
    {/* Gleaming kitchen knife behind shoulder */}
    <path d="M46 18 L52 14 L50 37 L45 35 Z" fill="#e2e8f0" stroke="#94a3b8" strokeWidth="1" />
    <rect x="45.5" y="35" width="4" height="8" rx="1" fill="#451a03" />
    {/* Tousled dark brown hair */}
    <path d="M20 26 C18 13 45 12 44 26 L42 20 L22 20 Z" fill="#3b2417" />
    {/* Iconic pale expressionless white mask */}
    <path
      d="M22 20 C22 15 42 15 42 20 L41 34 C40 39 36 42 32 42 C28 42 24 39 23 34 Z"
      fill="#f1f5f9"
      stroke="#cbd5e1"
      strokeWidth="1.2"
    />
    {/* Deep shadowed eye sockets */}
    <ellipse cx="27.5" cy="26.5" rx="3.1" ry="2.1" fill="#020617" />
    <ellipse cx="36.5" cy="26.5" rx="3.1" ry="2.1" fill="#020617" />
    <circle cx="27.5" cy="26.5" r="0.8" fill="#f59e0b" />
    <circle cx="36.5" cy="26.5" r="0.8" fill="#f59e0b" />
    {/* Subtle nose & neutral slit mouth */}
    <path d="M32 28 L31 32 H33" stroke="#94a3b8" strokeWidth="1.2" strokeLinecap="round" />
    <path d="M28 36 H36" stroke="#64748b" strokeWidth="1.4" strokeLinecap="round" />
    {/* King Crown (extra bright in Boss Raid) */}
    <path
      d="M22 14 L25 7 L32 11 L39 7 L42 14 Z"
      fill={showCrown ? '#facc15' : '#eab308'}
      stroke="#fef08a"
      strokeWidth={showCrown ? '1.8' : '1.1'}
    />
  </g>
);

/** Скорпион (Конь) — жёлто-чёрная маска ниндзя, пылающие глаза и гарпун */
const ScorpionArt: React.FC = () => (
  <g>
    {/* Yellow & black ninja tunic */}
    <path d="M16 51 L22 37 L32 44 L42 37 L48 51 Q32 57 16 51 Z" fill="#0f172a" />
    <path d="M20 38 L32 48 L44 38 L46 46 L32 53 L18 46 Z" fill="#f59e0b" />
    {/* Kunai spear tip on right */}
    <path d="M47 28 L54 19 L52 31 Z" fill="#cbd5e1" stroke="#fbbf24" strokeWidth="1" />
    <path d="M45 34 L49 29" stroke="#f97316" strokeWidth="2" strokeDasharray="2 2" />
    {/* Black cowl hood */}
    <path d="M20 32 C20 14 44 14 44 32 L41 40 L23 40 Z" fill="#111827" stroke="#f59e0b" strokeWidth="1.3" />
    {/* Skin slit for eyes */}
    <rect x="23" y="22" width="18" height="7" rx="2" fill="#d97706" fillOpacity="0.35" />
    {/* Fierce glowing eyes */}
    <path d="M24.5 25.5 L29.5 27 L25.5 28 Z" fill="#fef08a" />
    <path d="M39.5 25.5 L34.5 27 L38.5 28 Z" fill="#fef08a" />
    {/* Iconic yellow armored face mask */}
    <path d="M22 29 L32 31 L42 29 L39 40 L32 42 L25 40 Z" fill="#eab308" stroke="#78350f" strokeWidth="1.2" />
    <path d="M26 33 H38 M27 36.5 H37" stroke="#78350f" strokeWidth="1.3" strokeLinecap="round" />
  </g>
);

/** Стив из Minecraft (Ладья) — воксельная голова + алмазная кирка */
const SteveArt: React.FC = () => (
  <g>
    {/* Cyan shirt */}
    <rect x="17" y="40" width="30" height="13" rx="2" fill="#06b6d4" stroke="#22d3ee" strokeWidth="1" />
    {/* Diamond pickaxe angled on right */}
    <path d="M44 43 L52 24" stroke="#92400e" strokeWidth="3" strokeLinecap="round" />
    <path d="M44 21 Q52 17 57 25" stroke="#38bdf8" strokeWidth="4" strokeLinecap="round" />
    {/* Blocky voxel head */}
    <rect x="20" y="16" width="24" height="24" rx="1.5" fill="#d49b72" stroke="#0f172a" strokeWidth="1.5" />
    {/* Blocky brown hair */}
    <path d="M20 16 H44 V23 H41 V20 H23 V23 H20 Z" fill="#451a03" />
    {/* Square Minecraft eyes */}
    <rect x="23.5" y="25" width="3.5" height="3" fill="#ffffff" />
    <rect x="27" y="25" width="3" height="3" fill="#4f46e5" />
    <rect x="37" y="25" width="3.5" height="3" fill="#ffffff" />
    <rect x="34" y="25" width="3" height="3" fill="#4f46e5" />
    {/* Square nose & iconic goatee */}
    <rect x="30" y="28.5" width="4" height="2.8" fill="#b07650" />
    <path d="M26 32 H38 V38 H35 V35 H29 V38 H26 Z" fill="#451a03" />
    <rect x="29" y="34" width="6" height="2.5" fill="#9a5d42" />
  </g>
);

/** Джотаро Кудзё (Слон — JoJo's Bizarre Adventure) — фуражка с золотым значком, цепь на воротнике и фиолетовая аура Star Platinum */
const JotaroArt: React.FC<{ auraGradId: string }> = ({ auraGradId }) => (
  <g>
    {/* Star Platinum spectral purple aura behind Jotaro */}
    <circle cx="32" cy="30" r="24" fill={`url(#${auraGradId})`} />
    {/* Star Platinum ghostly shoulder/fist silhouette on right */}
    <path
      d="M44 22 C50 18 55 24 53 33 L49 43 L42 38 Z"
      fill="#9333ea"
      fillOpacity="0.48"
      stroke="#d8b4fe"
      strokeWidth="1.2"
    />
    <path d="M47 26 L51 25 M46 29.5 L51 29 M46 33 L50 32.5" stroke="#e9d5ff" strokeWidth="1.2" strokeLinecap="round" />

    {/* Iconic purple menacing katakana accent on top-left */}
    <path d="M12 18 H18 V23 M12 23 H18" stroke="#c084fc" strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round" />
    <line x1="19.5" y1="16" x2="20.5" y2="18.5" stroke="#e879f9" strokeWidth="1.2" strokeLinecap="round" />
    <line x1="21.5" y1="15.5" x2="22.5" y2="18" stroke="#e879f9" strokeWidth="1.2" strokeLinecap="round" />

    {/* High-collar dark gakuran coat */}
    <path
      d="M14 52 L18 36 L24 33 L27 42 L37 42 L40 33 L46 36 L50 52 Q32 57 14 52 Z"
      fill="#111827"
      stroke="#4c1d95"
      strokeWidth="1.4"
    />
    {/* Inner shirt & high standing collar */}
    <path d="M26 40 L32 51 L38 40 Z" fill="#312e81" />
    <path d="M21 37 L24 30 L27.5 39 M43 37 L40 30 L36.5 39" fill="#0f172a" stroke="#6366f1" strokeWidth="0.9" />
    {/* Signature golden collar chain */}
    <path
      d="M22 39 Q27 44 33 41"
      stroke="#facc15"
      strokeWidth="2.4"
      strokeDasharray="2.2 1.6"
      strokeLinecap="round"
    />
    <circle cx="22.5" cy="39" r="1.4" fill="#fef08a" />
    <circle cx="33" cy="41" r="1.4" fill="#fef08a" />
    {/* Gold coat buttons */}
    <circle cx="39.5" cy="45" r="1.3" fill="#facc15" />
    <circle cx="39.5" cy="49" r="1.3" fill="#facc15" />

    {/* Chiseled JoJo jawline & face */}
    <path
      d="M23 23 H41 L39.5 34 L32 39 L24.5 34 Z"
      fill="#f3c8a4"
      stroke="#1e1b4b"
      strokeWidth="0.9"
    />
    {/* Deep shadow cast by cap brim */}
    <path d="M23 23 H41 V27.5 Q32 29 23 27.5 Z" fill="#1e1b4b" fillOpacity="0.45" />
    {/* Sharp intense eyes & brows */}
    <path d="M24.5 27.5 L30 28.8" stroke="#0f172a" strokeWidth="1.7" strokeLinecap="round" />
    <path d="M39.5 27.5 L34 28.8" stroke="#0f172a" strokeWidth="1.7" strokeLinecap="round" />
    <rect x="25.5" y="29" width="3.8" height="2" rx="0.6" fill="#0f172a" />
    <rect x="34.7" y="29" width="3.8" height="2" rx="0.6" fill="#0f172a" />
    <circle cx="27.4" cy="30" r="0.9" fill="#38bdf8" />
    <circle cx="36.6" cy="30" r="0.9" fill="#38bdf8" />
    {/* Stoic nose & mouth line */}
    <path d="M32 29.5 L31.2 33.2 H32.8" stroke="#9a6b4c" strokeWidth="1.1" strokeLinecap="round" />
    <path d="M28.5 35.5 H35.5" stroke="#5b3420" strokeWidth="1.4" strokeLinecap="round" />

    {/* Iconic torn student cap merging into dark hair at the back */}
    <path
      d="M20 22 L22 12 H40 L44 16 L47 21 L42 23 L43 27 L40 23 H22 Z"
      fill="#0f172a"
      stroke="#6d28d9"
      strokeWidth="1.1"
      strokeLinejoin="round"
    />
    {/* Cap visor brim */}
    <path d="M18 22.5 L42 21.5 L39 25 L20 25 Z" fill="#1e293b" stroke="#94a3b8" strokeWidth="0.7" />
    {/* Golden hand/crest pin & gold plate on cap */}
    <rect x="29" y="15.5" width="7" height="4.2" rx="1" fill="#facc15" stroke="#854d0e" strokeWidth="0.7" />
    <circle cx="25.5" cy="17.8" r="1.7" fill="#fbbf24" />
  </g>
);

/** Дарт Вейдер (Слон) — глянцевый шлем, решётка и алый световой меч */
const DarthVaderArt: React.FC = () => (
  <g>
    {/* Glowing red lightsaber diagonal slash behind */}
    <line x1="14" y1="49" x2="51" y2="15" stroke="#ef4444" strokeWidth="4.2" strokeLinecap="round" strokeOpacity="0.45" />
    <line x1="14" y1="49" x2="51" y2="15" stroke="#ff5c72" strokeWidth="2.2" strokeLinecap="round" />
    <line x1="14" y1="49" x2="51" y2="15" stroke="#ffffff" strokeWidth="0.9" strokeLinecap="round" />
    {/* Dark armor chest & chest box */}
    <path d="M16 52 L22 40 H42 L48 52 Q32 57 16 52 Z" fill="#090d16" stroke="#334155" strokeWidth="1.2" />
    <rect x="27" y="44" width="10" height="6" rx="1" fill="#1e293b" stroke="#64748b" strokeWidth="0.8" />
    <rect x="28.5" y="45.5" width="2.2" height="3" fill="#ef4444" />
    <rect x="32.5" y="45.5" width="2.5" height="1.2" fill="#38bdf8" />
    {/* Iconic flared helmet */}
    <path
      d="M21 26 C21 13 43 13 43 26 L48 41 L39 43 L32 45 L25 43 L16 41 Z"
      fill="#0f172a"
      stroke="#64748b"
      strokeWidth="1.4"
    />
    {/* Specular dome highlight */}
    <path d="M26 17 Q32 14 38 17" stroke="#94a3b8" strokeWidth="1.5" strokeLinecap="round" />
    {/* Menacing visor lenses */}
    <path d="M23.5 26.5 L30.5 28.5 L24.5 31 Z" fill="#1e293b" stroke="#ef4444" strokeWidth="0.9" />
    <path d="M40.5 26.5 L33.5 28.5 L39.5 31 Z" fill="#1e293b" stroke="#ef4444" strokeWidth="0.9" />
    {/* Triangular breathing grille */}
    <polygon points="32,31 37,40 27,40" fill="#1e293b" stroke="#94a3b8" strokeWidth="1" />
    <line x1="30" y1="34" x2="30" y2="39" stroke="#cbd5e1" strokeWidth="1" />
    <line x1="32" y1="33" x2="32" y2="39.5" stroke="#cbd5e1" strokeWidth="1" />
    <line x1="34" y1="34" x2="34" y2="39" stroke="#cbd5e1" strokeWidth="1" />
  </g>
);

/** Дэвид Мартинес (Пешка — Cyberpunk: Edgerunners) — жёлтая куртка и светящийся кибер-позвоночник Сандевистан */
const DavidMartinezArt: React.FC = () => (
  <g>
    {/* Glowing Sandevistan cyber-spine energy trail behind collar! */}
    <path d="M32 10 V52" stroke="#22d3ee" strokeWidth="6" strokeOpacity="0.24" strokeLinecap="round" />
    {/* Luminous cyber-spine vertebrae nodes on right/back silhouette */}
    <g>
      <rect x="46" y="18" width="5.5" height="3.2" rx="1.2" fill="#22d3ee" />
      <rect x="47" y="23" width="5.5" height="3.2" rx="1.2" fill="#84cc16" />
      <rect x="47.5" y="28" width="5.5" height="3.2" rx="1.2" fill="#facc15" />
      <rect x="47" y="33" width="5.5" height="3.2" rx="1.2" fill="#f43f8e" />
      <rect x="46" y="38" width="5.5" height="3.2" rx="1.2" fill="#22d3ee" />
      <line x1="49" y1="17" x2="49" y2="42" stroke="#ffffff" strokeWidth="1.2" strokeOpacity="0.85" />
    </g>

    {/* Iconic high-collar neon yellow Edgerunners jacket */}
    <path
      d="M14 52 L17 34 L24 31 L27 38 L37 38 L40 31 L46 35 L49 52 Q32 57 14 52 Z"
      fill="#facc15"
      stroke="#fef08a"
      strokeWidth="1.4"
    />
    {/* Jacket green/black inner shirt & Edgerunners cyber trim */}
    <path d="M26 38 L32 51 L38 38 Z" fill="#0f172a" />
    <path d="M29.5 41 H34.5 L32 46 Z" fill="#22d3ee" />
    <path d="M18 39 H23 M40 39 H45" stroke="#0f172a" strokeWidth="1.8" strokeLinecap="round" />
    {/* High glowing yellow jacket collar */}
    <path d="M21 34 L23 27 L27 34 M42 34 L40 27 L37 34" fill="#eab308" stroke="#1e293b" strokeWidth="1" />

    {/* Head */}
    <path d="M24 20 C24 15 39 15 39 20 L38 32 C37 36 34.5 37.5 31.5 37.5 C28.5 37.5 26 36 25 32 Z" fill="#f1c29b" />
    {/* Undercut spiky brown-black hair */}
    <path
      d="M22 22 L20 15 L26 16 L28 11 L33 14 L38 11 L40 17 L42 21 C38 18 28 18 22 22 Z"
      fill="#1e1b2e"
      stroke="#38bdf8"
      strokeWidth="0.6"
    />
    {/* Determined cyberpunk eyes */}
    <rect x="26.5" y="24" width="3.2" height="2" rx="0.8" fill="#0f172a" />
    <rect x="33.5" y="24" width="3.2" height="2" rx="0.8" fill="#0f172a" />
    <circle cx="28.3" cy="25" r="0.8" fill="#22d3ee" />
    <circle cx="35.3" cy="25" r="0.8" fill="#22d3ee" />
    {/* Confident smirk */}
    <path d="M29 31.5 Q32 33.2 35 31" stroke="#7c2d12" strokeWidth="1.3" strokeLinecap="round" />
  </g>
);

/** Блок обсидиана (Стив из Minecraft) */
export const ObsidianBlockIcon: React.FC<{ className?: string }> = ({
  className = 'w-full h-full',
}) => (
  <svg viewBox="0 0 64 64" className={className} fill="none" xmlns="http://www.w3.org/2000/svg">
    <rect x="8" y="8" width="48" height="48" rx="6" fill="#180d29" stroke="#a855f7" strokeWidth="2.8" />
    <rect x="14" y="14" width="14" height="14" fill="#2e1065" />
    <rect x="34" y="16" width="14" height="12" fill="#0f0720" />
    <rect x="18" y="34" width="16" height="14" fill="#0c051a" />
    <rect x="38" y="34" width="12" height="14" fill="#3b0764" />
    {/* Glowing purple obsidian veins */}
    <path d="M16 20 L26 26 L22 40" stroke="#c084fc" strokeWidth="2.2" strokeLinecap="round" />
    <path d="M44 18 L36 32 L46 46" stroke="#a855f7" strokeWidth="2.2" strokeLinecap="round" />
    <circle cx="26" cy="26" r="2.2" fill="#e9d5ff" />
    <circle cx="36" cy="32" r="2.2" fill="#d8b4fe" />
  </svg>
);

/** Слуга Ктулху (Миньон Глаза Ктулху, 15 HP) */
export const ServantIcon: React.FC<{ className?: string }> = ({
  className = 'w-full h-full',
}) => (
  <svg viewBox="0 0 64 64" className={className} fill="none" xmlns="http://www.w3.org/2000/svg">
    {/* Trailing veins / tentacles */}
    <path d="M18 22 C10 14 14 8 24 14" stroke="#dc2626" strokeWidth="3.5" strokeLinecap="round" />
    <path d="M46 22 C54 14 50 8 40 14" stroke="#dc2626" strokeWidth="3.5" strokeLinecap="round" />
    <path d="M22 46 L16 56 M32 48 L32 58 M42 46 L48 56" stroke="#ef4444" strokeWidth="2.6" strokeLinecap="round" />
    {/* Bloodshot sclera */}
    <circle cx="32" cy="32" r="18" fill="#f8fafc" stroke="#ef4444" strokeWidth="3" />
    {/* Red capillaries */}
    <path d="M17 27 L23 29 M47 26 L41 29 M20 39 L25 36 M45 38 L40 35" stroke="#dc2626" strokeWidth="1.6" />
    {/* Piercing iris & pupil */}
    <circle cx="32" cy="32" r="8.5" fill="#2563eb" stroke="#1e3a8a" strokeWidth="1.8" />
    <circle cx="32" cy="32" r="4.2" fill="#020617" />
    <circle cx="29.5" cy="29.5" r="2" fill="#ffffff" />
  </svg>
);

/** Пятно / капля крови («Правила Маднесса» — высокий контраст на всех 3 темах доски) */
export const BloodDropIcon: React.FC<{ className?: string }> = ({
  className = 'w-full h-full',
}) => {
  const reactId = useId().replace(/[^a-zA-Z0-9_-]/g, '_');
  const puddleGradId = `blood-puddle-${reactId}`;
  const dropGradId = `blood-drop-${reactId}`;

  return (
    <svg
      viewBox="0 0 64 64"
      className={className}
      fill="none"
      xmlns="http://www.w3.org/2000/svg"
      aria-hidden="true"
    >
      <defs>
        <radialGradient id={puddleGradId} cx="50%" cy="55%" r="55%">
          <stop offset="0%" stopColor="#ef4444" stopOpacity="0.95" />
          <stop offset="65%" stopColor="#b91c1c" stopOpacity="0.92" />
          <stop offset="100%" stopColor="#7f1d1d" stopOpacity="0.88" />
        </radialGradient>
        <linearGradient id={dropGradId} x1="22" y1="8" x2="44" y2="54" gradientUnits="userSpaceOnUse">
          <stop offset="0%" stopColor="#ff4d6d" />
          <stop offset="45%" stopColor="#e11d48" />
          <stop offset="100%" stopColor="#881337" />
        </linearGradient>
      </defs>

      {/* Organic crimson splatter puddle underneath */}
      <path
        d="M11 45 C8 38 14 32 22 33 C26 28 38 28 43 33 C51 32 56 38 53 45 C50 53 41 56 32 56 C22 56 14 52 11 45 Z"
        fill={`url(#${puddleGradId})`}
        stroke="#450a0a"
        strokeWidth="2.2"
      />
      {/* Micro-splatter droplets around the puddle */}
      <circle cx="11.5" cy="24.5" r="3.4" fill="#dc2626" stroke="#450a0a" strokeWidth="1.4" />
      <circle cx="52.5" cy="22" r="2.9" fill="#e11d48" stroke="#450a0a" strokeWidth="1.3" />
      <circle cx="54.5" cy="51.5" r="2.6" fill="#b91c1c" stroke="#450a0a" strokeWidth="1.2" />
      <circle cx="14" cy="54" r="2.1" fill="#dc2626" stroke="#450a0a" strokeWidth="1.1" />

      {/* Central glossy blood drop */}
      <path
        d="M32 7 C32 7 18 24.5 18 35.5 C18 43.5 24.3 49.8 32 49.8 C39.7 49.8 46 43.5 46 35.5 C46 24.5 32 7 32 7 Z"
        fill={`url(#${dropGradId})`}
        stroke="#450a0a"
        strokeWidth="2.4"
        strokeLinejoin="round"
      />
      {/* Crisp inner highlight rim for visibility on dark Neon tiles */}
      <path
        d="M32 10.5 C32 10.5 21 25.5 21 35 C21 41.3 25.9 46.5 32 46.5"
        stroke="#fda4af"
        strokeWidth="1.5"
        strokeOpacity="0.6"
        strokeLinecap="round"
      />
      {/* Glossy specular glint */}
      <ellipse cx="26.2" cy="31.5" rx="2.6" ry="5.5" transform="rotate(-14 26.2 31.5)" fill="#fff1f2" fillOpacity="0.88" />
      <circle cx="25.2" cy="39.5" r="1.5" fill="#ffe4e6" fillOpacity="0.85" />
    </svg>
  );
};

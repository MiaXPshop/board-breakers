import React, { useId, useState } from 'react';
import { UNIT_CATALOG } from '../engine/factions';
import { AvatarFrameId } from '../profile/avatarFrames';
import { PlayerAvatarConfig } from '../profile/playerProfile';
import { BossSprite } from './svg/BossIcons';
import { CharacterIcon } from './svg/CharacterIcons';

export type PlayerAvatarSize = 'xs' | 'sm' | 'md' | 'lg' | 'xl';

interface PlayerAvatarProps {
  avatar: PlayerAvatarConfig;
  frameId?: AvatarFrameId;
  showChampionCrown?: boolean;
  nickname?: string;
  size?: PlayerAvatarSize;
  className?: string;
  testId?: string;
}

const SIZE_CLASSES: Record<PlayerAvatarSize, { outer: string; pad: string }> = {
  xs: { outer: 'h-7 w-7', pad: 'p-[2px]' },
  sm: { outer: 'h-9 w-9', pad: 'p-[2.5px]' },
  md: { outer: 'h-11 w-11', pad: 'p-[3px]' },
  lg: { outer: 'h-16 w-16', pad: 'p-[3.5px]' },
  xl: { outer: 'h-22 w-22', pad: 'p-[4px]' },
};

const FRAME_RING_STYLES: Record<AvatarFrameId, string> = {
  default: 'bg-bb-border ring-1 ring-bb-accent/40',
  steel:
    'bg-gradient-to-br from-slate-300 via-slate-500 to-slate-700 ring-1 ring-slate-200/45 shadow-[0_0_10px_rgba(148,163,184,0.28)]',
  cobalt:
    'bg-gradient-to-br from-sky-300 via-blue-500 to-indigo-700 ring-1 ring-sky-300/60 shadow-[0_0_14px_rgba(59,130,246,0.45)]',
  neon_pulse:
    'bb-frame-neon-pulse bg-gradient-to-tr from-cyan-400 via-fuchsia-500 to-violet-500 ring-1 ring-cyan-300/75 shadow-[0_0_16px_rgba(34,211,238,0.5)]',
  raid_gold:
    'bb-frame-gold-shimmer bg-gradient-to-tr from-amber-300 via-yellow-400 to-orange-500 ring-1 ring-amber-200/85 shadow-[0_0_18px_rgba(251,191,36,0.55)]',
  blood_madness:
    'bb-frame-blood-pulse bg-gradient-to-br from-red-500 via-rose-700 to-stone-950 ring-1 ring-rose-400/75 shadow-[0_0_16px_rgba(239,68,68,0.55)]',
  frost_crystal:
    'bb-frame-frost-shimmer bg-gradient-to-br from-white via-sky-300 to-cyan-600 ring-1 ring-sky-200/85 shadow-[0_0_16px_rgba(125,211,252,0.55)]',
  dj_vinyl:
    'bb-frame-dj-glow bg-gradient-to-tr from-fuchsia-500 via-slate-900 to-cyan-400 ring-1 ring-fuchsia-400/75 shadow-[0_0_16px_rgba(217,70,239,0.48)]',
  grand_tactician:
    'bb-frame-prism-pulse bg-gradient-to-tr from-emerald-400 via-cyan-300 to-amber-400 ring-1 ring-emerald-200/85 shadow-[0_0_18px_rgba(52,211,153,0.52)]',
  menacing_jojo:
    'bb-frame-menacing-pulse bg-gradient-to-tr from-purple-700 via-fuchsia-500 to-amber-300 ring-1 ring-purple-300/80 shadow-[0_0_18px_rgba(168,85,247,0.58)]',
  nightmare_aura:
    'bb-frame-nightmare-pulse bg-gradient-to-br from-rose-600 via-red-800 to-black ring-1 ring-rose-400/85 shadow-[0_0_20px_rgba(225,29,72,0.62)]',
  infinity_stones:
    'bb-frame-infinity-glow bg-gradient-to-tr from-amber-500 via-yellow-400 to-amber-700 ring-1 ring-amber-200/90 shadow-[0_0_20px_rgba(250,204,21,0.55)]',
  cybertron_matrix:
    'bb-frame-neon-pulse bg-gradient-to-tr from-sky-400 via-blue-600 to-amber-400 ring-1 ring-sky-200/90 shadow-[0_0_20px_rgba(56,189,248,0.6)]',
  nightmare_crown_aura:
    'bb-frame-nightmare-pulse bg-gradient-to-tr from-rose-600 via-amber-400 to-red-900 ring-2 ring-amber-300/90 shadow-[0_0_22px_rgba(245,158,11,0.65)]',
};

/**
 * Vector ornamental accents overlaid on top of rare/legendary avatar frames.
 * Every SVG <defs> ID uses React useId() so multiple identical frames on screen never collide.
 */
const FrameOrnamentOverlay: React.FC<{ frameId: AvatarFrameId }> = ({ frameId }) => {
  const uid = useId().replace(/[^a-zA-Z0-9_-]/g, '_');

  if (frameId === 'raid_gold') {
    const goldId = `bb-frame-crown-${uid}`;
    return (
      <svg
        viewBox="0 0 64 64"
        className="pointer-events-none absolute -inset-[10%] h-[120%] w-[120%]"
        fill="none"
        aria-hidden="true"
      >
        <defs>
          <linearGradient id={goldId} x1="20" y1="0" x2="44" y2="14" gradientUnits="userSpaceOnUse">
            <stop offset="0%" stopColor="#fef08a" />
            <stop offset="55%" stopColor="#fbbf24" />
            <stop offset="100%" stopColor="#d97706" />
          </linearGradient>
        </defs>
        <path
          d="M21 12 L24 4 L32 9 L40 4 L43 12 Z"
          fill={`url(#${goldId})`}
          stroke="#78350f"
          strokeWidth="1.2"
          strokeLinejoin="round"
        />
        <circle cx="32" cy="8.5" r="1.3" fill="#ffffff" />
      </svg>
    );
  }

  if (frameId === 'frost_crystal') {
    const iceId = `bb-frame-ice-${uid}`;
    return (
      <svg
        viewBox="0 0 64 64"
        className="pointer-events-none absolute -inset-[5%] h-[110%] w-[110%]"
        fill="none"
        aria-hidden="true"
      >
        <defs>
          <linearGradient id={iceId} x1="4" y1="4" x2="60" y2="60" gradientUnits="userSpaceOnUse">
            <stop offset="0%" stopColor="#ffffff" />
            <stop offset="50%" stopColor="#7dd3fc" />
            <stop offset="100%" stopColor="#e0f2fe" />
          </linearGradient>
        </defs>
        <circle
          cx="32"
          cy="32"
          r="30.2"
          stroke={`url(#${iceId})`}
          strokeWidth="1.3"
          strokeDasharray="5 4 2 4"
        />
        <path d="M32 1 L34 5 L32 8 L30 5 Z" fill="#e0f2fe" />
        <path d="M56 32 L61 30.5 L63 32 L61 33.5 Z" fill="#bae6fd" />
        <path d="M8 32 L3 30.5 L1 32 L3 33.5 Z" fill="#bae6fd" />
      </svg>
    );
  }

  if (frameId === 'blood_madness') {
    const bloodId = `bb-frame-blood-${uid}`;
    return (
      <svg
        viewBox="0 0 64 64"
        className="pointer-events-none absolute -inset-[6%] h-[112%] w-[112%]"
        fill="none"
        aria-hidden="true"
      >
        <defs>
          <linearGradient id={bloodId} x1="8" y1="8" x2="56" y2="56" gradientUnits="userSpaceOnUse">
            <stop offset="0%" stopColor="#f87171" />
            <stop offset="55%" stopColor="#dc2626" />
            <stop offset="100%" stopColor="#7f1d1d" />
          </linearGradient>
        </defs>
        <circle
          cx="32"
          cy="32"
          r="30.2"
          stroke={`url(#${bloodId})`}
          strokeWidth="1.6"
          strokeDasharray="10 3 3 3"
        />
      </svg>
    );
  }

  if (frameId === 'dj_vinyl') {
    const djId = `bb-frame-dj-${uid}`;
    return (
      <svg
        viewBox="0 0 64 64"
        className="pointer-events-none absolute -inset-[5%] h-[110%] w-[110%]"
        fill="none"
        aria-hidden="true"
      >
        <defs>
          <linearGradient id={djId} x1="0" y1="0" x2="64" y2="64" gradientUnits="userSpaceOnUse">
            <stop offset="0%" stopColor="#e879f9" />
            <stop offset="50%" stopColor="#22d3ee" />
            <stop offset="100%" stopColor="#a855f7" />
          </linearGradient>
        </defs>
        <path
          d="M11 19 A25 25 0 0 1 53 19"
          stroke={`url(#${djId})`}
          strokeWidth="2.2"
          strokeLinecap="round"
        />
        <path
          d="M53 45 A25 25 0 0 1 11 45"
          stroke={`url(#${djId})`}
          strokeWidth="2.2"
          strokeLinecap="round"
        />
      </svg>
    );
  }

  if (frameId === 'grand_tactician') {
    const prismId = `bb-frame-prism-${uid}`;
    return (
      <svg
        viewBox="0 0 64 64"
        className="pointer-events-none absolute -inset-[7%] h-[114%] w-[114%]"
        fill="none"
        aria-hidden="true"
      >
        <defs>
          <linearGradient id={prismId} x1="4" y1="4" x2="60" y2="60" gradientUnits="userSpaceOnUse">
            <stop offset="0%" stopColor="#34d399" />
            <stop offset="50%" stopColor="#38bdf8" />
            <stop offset="100%" stopColor="#fbbf24" />
          </linearGradient>
        </defs>
        <polygon
          points="32,1 35,6 29,6"
          fill={`url(#${prismId})`}
        />
        <polygon
          points="32,63 35,58 29,58"
          fill={`url(#${prismId})`}
        />
        <polygon
          points="1,32 6,29 6,35"
          fill={`url(#${prismId})`}
        />
        <polygon
          points="63,32 58,29 58,35"
          fill={`url(#${prismId})`}
        />
      </svg>
    );
  }

  if (frameId === 'menacing_jojo') {
    const jojoId = `bb-frame-jojo-${uid}`;
    return (
      <svg
        viewBox="0 0 64 64"
        className="pointer-events-none absolute -inset-[10%] h-[120%] w-[120%]"
        fill="none"
        aria-hidden="true"
      >
        <defs>
          <linearGradient id={jojoId} x1="4" y1="4" x2="60" y2="60" gradientUnits="userSpaceOnUse">
            <stop offset="0%" stopColor="#e879f9" />
            <stop offset="55%" stopColor="#a855f7" />
            <stop offset="100%" stopColor="#facc15" />
          </linearGradient>
        </defs>
        <circle
          cx="32"
          cy="32"
          r="29.5"
          stroke={`url(#${jojoId})`}
          strokeWidth="1.6"
          strokeDasharray="8 4"
        />
        <text x="47" y="16" fill={`url(#${jojoId})`} stroke="#1e1b4b" strokeWidth="0.8" fontSize="13" fontWeight="900">
          ゴ
        </text>
        <text x="5" y="56" fill={`url(#${jojoId})`} stroke="#1e1b4b" strokeWidth="0.8" fontSize="12" fontWeight="900">
          ゴ
        </text>
      </svg>
    );
  }

  if (frameId === 'nightmare_aura') {
    const nmId = `bb-frame-nightmare-${uid}`;
    return (
      <svg
        viewBox="0 0 64 64"
        className="pointer-events-none absolute -inset-[9%] h-[118%] w-[118%]"
        fill="none"
        aria-hidden="true"
      >
        <defs>
          <linearGradient id={nmId} x1="8" y1="2" x2="56" y2="62" gradientUnits="userSpaceOnUse">
            <stop offset="0%" stopColor="#fb7185" />
            <stop offset="50%" stopColor="#dc2626" />
            <stop offset="100%" stopColor="#450a0a" />
          </linearGradient>
        </defs>
        <circle
          cx="32"
          cy="32"
          r="29.5"
          stroke={`url(#${nmId})`}
          strokeWidth="1.9"
        />
        <polygon points="32,0 35,7 29,7" fill={`url(#${nmId})`} />
        <polygon points="32,64 35,57 29,57" fill={`url(#${nmId})`} />
        <polygon points="0,32 7,29 7,35" fill={`url(#${nmId})`} />
        <polygon points="64,32 57,29 57,35" fill={`url(#${nmId})`} />
        <polygon points="9,9 15,12 12,15" fill="#f43f5e" />
        <polygon points="55,9 52,15 49,12" fill="#f43f5e" />
        <polygon points="9,55 12,49 15,52" fill="#f43f5e" />
        <polygon points="55,55 49,52 52,49" fill="#f43f5e" />
      </svg>
    );
  }

  if (frameId === 'infinity_stones') {
    const bezelId = `bb-frame-inf-bezel-${uid}`;
    return (
      <svg
        viewBox="0 0 64 64"
        className="pointer-events-none absolute -inset-[8%] h-[116%] w-[116%]"
        fill="none"
        aria-hidden="true"
      >
        <defs>
          <linearGradient id={bezelId} x1="4" y1="4" x2="60" y2="60" gradientUnits="userSpaceOnUse">
            <stop offset="0%" stopColor="#fef08a" />
            <stop offset="50%" stopColor="#d97706" />
            <stop offset="100%" stopColor="#78350f" />
          </linearGradient>
        </defs>
        <circle
          cx="32"
          cy="32"
          r="29.6"
          stroke={`url(#${bezelId})`}
          strokeWidth="2.1"
        />
        {/* 6 Infinity Stones: Mind (yellow), Power (purple), Space (blue), Reality (red), Soul (orange), Time (green) */}
        <circle cx="32" cy="2.6" r="3" fill="#facc15" stroke="#713f12" strokeWidth="1" />
        <circle cx="57.5" cy="17.2" r="2.7" fill="#a855f7" stroke="#3b0764" strokeWidth="1" />
        <circle cx="57.5" cy="46.8" r="2.7" fill="#3b82f6" stroke="#1e3a8a" strokeWidth="1" />
        <circle cx="32" cy="61.4" r="2.9" fill="#ef4444" stroke="#7f1d1d" strokeWidth="1" />
        <circle cx="6.5" cy="46.8" r="2.7" fill="#f97316" stroke="#7c2d12" strokeWidth="1" />
        <circle cx="6.5" cy="17.2" r="2.7" fill="#22c55e" stroke="#14532d" strokeWidth="1" />
      </svg>
    );
  }

  if (frameId === 'cybertron_matrix') {
    const goldId = `bb-frame-matrix-gold-${uid}`;
    const coreId = `bb-frame-matrix-core-${uid}`;
    return (
      <svg
        viewBox="0 0 64 64"
        className="pointer-events-none absolute -inset-[9%] h-[118%] w-[118%]"
        fill="none"
        aria-hidden="true"
      >
        <defs>
          <linearGradient id={goldId} x1="4" y1="6" x2="60" y2="58" gradientUnits="userSpaceOnUse">
            <stop offset="0%" stopColor="#fde047" />
            <stop offset="50%" stopColor="#f59e0b" />
            <stop offset="100%" stopColor="#38bdf8" />
          </linearGradient>
          <radialGradient id={coreId} cx="50%" cy="50%" r="50%">
            <stop offset="0%" stopColor="#ffffff" />
            <stop offset="45%" stopColor="#38bdf8" />
            <stop offset="100%" stopColor="#1d4ed8" />
          </radialGradient>
        </defs>
        <circle cx="32" cy="32" r="29.6" stroke={`url(#${goldId})`} strokeWidth="2.1" />
        <path d="M2 26 L7 23 V41 L2 38 Z" fill={`url(#${goldId})`} stroke="#78350f" strokeWidth="0.9" />
        <path d="M62 26 L57 23 V41 L62 38 Z" fill={`url(#${goldId})`} stroke="#78350f" strokeWidth="0.9" />
        <polygon points="32,0 37,5 32,9 27,5" fill={`url(#${coreId})`} stroke="#fde047" strokeWidth="1" />
        <polygon points="32,64 36,59 32,56 28,59" fill={`url(#${coreId})`} stroke="#fde047" strokeWidth="1" />
      </svg>
    );
  }

  if (frameId === 'nightmare_crown_aura') {
    const auraId = `bb-frame-nmcrown-aura-${uid}`;
    const fireId = `bb-frame-nmcrown-fire-${uid}`;
    return (
      <svg
        viewBox="0 0 64 64"
        className="pointer-events-none absolute -inset-[10%] h-[120%] w-[120%]"
        fill="none"
        aria-hidden="true"
      >
        <defs>
          <linearGradient id={auraId} x1="4" y1="4" x2="60" y2="60" gradientUnits="userSpaceOnUse">
            <stop offset="0%" stopColor="#fde047" />
            <stop offset="50%" stopColor="#f43f5e" />
            <stop offset="100%" stopColor="#991b1b" />
          </linearGradient>
          <linearGradient id={fireId} x1="32" y1="0" x2="32" y2="64" gradientUnits="userSpaceOnUse">
            <stop offset="0%" stopColor="#fef08a" />
            <stop offset="100%" stopColor="#dc2626" />
          </linearGradient>
        </defs>
        <circle cx="32" cy="32" r="29.4" stroke={`url(#${auraId})`} strokeWidth="2.3" />
        <polygon points="32,0 36,8 28,8" fill={`url(#${fireId})`} stroke="#7f1d1d" strokeWidth="0.7" />
        <polygon points="32,64 36,56 28,56" fill={`url(#${fireId})`} stroke="#7f1d1d" strokeWidth="0.7" />
        <polygon points="0,32 8,28 8,36" fill={`url(#${fireId})`} stroke="#7f1d1d" strokeWidth="0.7" />
        <polygon points="64,32 56,28 56,36" fill={`url(#${fireId})`} stroke="#7f1d1d" strokeWidth="0.7" />
        <circle cx="11" cy="11" r="2.2" fill="#fde047" />
        <circle cx="53" cy="11" r="2.2" fill="#fde047" />
        <circle cx="11" cy="53" r="2.2" fill="#f43f5e" />
        <circle cx="53" cy="53" r="2.2" fill="#f43f5e" />
      </svg>
    );
  }

  return null;
};

/**
 * 50/50 Platinum Reward: 3D-styled golden Champion Crown with ruby/sapphire/emerald gems
 * rendered cleanly over ANY avatar frame and ANY avatar (unit, boss, or uploaded photo).
 * Uses React useId() for globally unique gradient IDs and stays compact to avoid clipping.
 */
export const ChampionCrownOverlay: React.FC = () => {
  const uid = useId().replace(/[^a-zA-Z0-9_-]/g, '_');
  const goldGradId = `bb-champ-crown-gold-${uid}`;
  const bandGradId = `bb-champ-crown-band-${uid}`;

  return (
    <svg
      viewBox="0 0 64 34"
      data-testid="champion-crown-overlay"
      className="pointer-events-none absolute -top-[23%] left-1/2 z-20 w-[72%] -translate-x-1/2 drop-shadow-[0_2px_4px_rgba(0,0,0,0.75)]"
      fill="none"
      xmlns="http://www.w3.org/2000/svg"
      aria-hidden="true"
    >
      <defs>
        <linearGradient id={goldGradId} x1="8" y1="4" x2="56" y2="30" gradientUnits="userSpaceOnUse">
          <stop offset="0%" stopColor="#fef9c3" />
          <stop offset="45%" stopColor="#fbbf24" />
          <stop offset="100%" stopColor="#b45309" />
        </linearGradient>
        <linearGradient id={bandGradId} x1="10" y1="24" x2="54" y2="30" gradientUnits="userSpaceOnUse">
          <stop offset="0%" stopColor="#f59e0b" />
          <stop offset="50%" stopColor="#fef08a" />
          <stop offset="100%" stopColor="#92400e" />
        </linearGradient>
      </defs>
      {/* Back inner rim */}
      <path d="M12 26 L18 11 L32 19 L46 11 L52 26 Z" fill="#92400e" />
      {/* Front 3D faceted golden crown */}
      <path
        d="M9 27 L6 10 L20 18 L32 4 L44 18 L58 10 L55 27 Z"
        fill={`url(#${goldGradId})`}
        stroke="#78350f"
        strokeWidth="1.8"
        strokeLinejoin="round"
      />
      {/* Regal band */}
      <rect x="9" y="25" width="46" height="6" rx="3" fill={`url(#${bandGradId})`} stroke="#78350f" strokeWidth="1.5" />
      {/* Top pearls */}
      <circle cx="6.5" cy="9" r="2.6" fill="#fef08a" stroke="#92400e" strokeWidth="1" />
      <circle cx="32" cy="3.5" r="3" fill="#ffffff" stroke="#b45309" strokeWidth="1.1" />
      <circle cx="57.5" cy="9" r="2.6" fill="#fef08a" stroke="#92400e" strokeWidth="1" />
      {/* Precious gems: sapphire, center ruby, emerald */}
      <circle cx="19" cy="28" r="2.1" fill="#38bdf8" stroke="#0c4a6e" strokeWidth="0.8" />
      <polygon points="32,16 35.5,21 32,25.5 28.5,21" fill="#ef4444" stroke="#7f1d1d" strokeWidth="0.9" />
      <circle cx="32" cy="28" r="2.2" fill="#f43f5e" stroke="#7f1d1d" strokeWidth="0.8" />
      <circle cx="45" cy="28" r="2.1" fill="#22c55e" stroke="#14532d" strokeWidth="0.8" />
    </svg>
  );
};

/**
 * Unified Player Avatar component:
 * Outer decorative frame ring + circular mask rendering either any of the 29 unit SVGs,
 * any of the 3 boss SVGs, or a compressed user-uploaded photo identically across all frames.
 */
export const PlayerAvatar: React.FC<PlayerAvatarProps> = ({
  avatar,
  frameId = 'default',
  showChampionCrown = false,
  nickname = 'Игрок',
  size = 'md',
  className = '',
  testId,
}) => {
  const [photoFailed, setPhotoFailed] = useState(false);
  const { outer, pad } = SIZE_CLASSES[size];
  const frameStyle = FRAME_RING_STYLES[frameId] ?? FRAME_RING_STYLES.default;

  const renderInnerPortrait = () => {
    if (avatar.kind === 'photo' && !photoFailed) {
      return (
        <img
          src={avatar.dataUrl}
          alt={nickname}
          onError={() => setPhotoFailed(true)}
          className="h-full w-full object-cover"
          draggable={false}
        />
      );
    }

    if (avatar.kind === 'boss') {
      return (
        <div className="flex h-full w-full items-center justify-center bg-slate-950 p-[6%]">
          <BossSprite bossId={avatar.bossId} phase={1} compact />
        </div>
      );
    }

    const unitId = avatar.kind === 'unit' ? avatar.unitId : 'superman';
    const def = UNIT_CATALOG[unitId] ?? UNIT_CATALOG.superman;
    return (
      <div className="flex h-full w-full items-center justify-center bg-bb-inset">
        <CharacterIcon type={def.pieceType} unitId={def.unitId} team="white" />
      </div>
    );
  };

  return (
    <div
      data-testid={testId}
      data-frame-id={frameId}
      data-avatar-kind={avatar.kind}
      className={`relative inline-flex shrink-0 items-center justify-center rounded-full ${outer} ${pad} ${frameStyle} ${className}`}
    >
      <div className="h-full w-full overflow-hidden rounded-full bg-bb-inset ring-1 ring-black/45">
        {renderInnerPortrait()}
      </div>
      <FrameOrnamentOverlay frameId={frameId} />
      {showChampionCrown && <ChampionCrownOverlay />}
    </div>
  );
};

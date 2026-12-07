import React, { useId } from 'react';
import { BossId } from '../../engine/types';

function useSvgUid(prefix: string): string {
  const raw = useId().replace(/[^a-zA-Z0-9_-]/g, '_');
  return `${prefix}-${raw}`;
}

interface BossSpriteProps {
  bossId: BossId;
  phase?: 1 | 2;
  className?: string;
  compact?: boolean;
}

/**
 * Custom scalable SVG illustrations for all 3 Boss Raid encounters.
 * - Eye of Cthulhu (Phase 1 eyeball -> Phase 2 jagged maw!)
 * - Wall of Flesh (panoramic 8x1 eldritch wall OR compact card preview)
 * - Sans (Undertale grinning skeleton with glowing cyan left eye)
 */
export const BossSprite: React.FC<BossSpriteProps> = ({
  bossId,
  phase = 1,
  className = 'w-full h-full',
  compact = false,
}) => {
  if (bossId === 'eye_of_cthulhu') {
    return <EyeOfCthulhuSvg phase={phase} className={className} />;
  }
  if (bossId === 'wall_of_flesh') {
    return <WallOfFleshSvg className={className} compact={compact} />;
  }
  if (bossId === 'sidious') {
    return <DarthSidiousSvg phase={phase} className={className} />;
  }
  if (bossId === 'thanos') {
    return <ThanosSvg phase={phase} className={className} />;
  }
  if (bossId === 'megatron') {
    return <MegatronSvg phase={phase} className={className} />;
  }
  if (bossId === 'king_kong') {
    return <KingKongSvg phase={phase} className={className} />;
  }
  if (bossId === 'godzilla') {
    return <GodzillaSvg phase={phase} className={className} />;
  }
  if (bossId === 'titan_cameraman') {
    return <TitanCameramanSvg phase={phase} className={className} />;
  }
  return <SansSvg className={className} />;
};

const EyeOfCthulhuSvg: React.FC<{ phase: 1 | 2; className?: string }> = ({
  phase,
  className,
}) => {
  const uid = useSvgUid('eoc');
  const glowId = `${uid}-glow`;
  const scleraId = `${uid}-sclera`;

  return (
    <svg
      viewBox="0 0 128 128"
      className={className}
      fill="none"
      xmlns="http://www.w3.org/2000/svg"
      aria-label="Глаз Ктулху"
    >
      <defs>
        <radialGradient id={glowId} cx="50%" cy="50%" r="50%">
          <stop offset="0%" stopColor={phase === 2 ? '#ef4444' : '#38bdf8'} stopOpacity="0.45" />
          <stop offset="100%" stopColor="#ef4444" stopOpacity="0" />
        </radialGradient>
        <radialGradient id={scleraId} cx="42%" cy="38%" r="58%">
          <stop offset="0%" stopColor="#ffffff" />
          <stop offset="72%" stopColor="#e2e8f0" />
          <stop offset="100%" stopColor="#fca5a5" />
        </radialGradient>
      </defs>

      {/* Crimson aura */}
      <circle cx="64" cy="64" r="62" fill={`url(#${glowId})`} />

      {/* Trailing nerve tendrils */}
      <path
        d="M28 24 C12 10 22 4 42 18 M100 24 C116 10 106 4 86 18 M20 52 C6 46 8 34 24 38 M108 52 C122 46 120 34 104 38"
        stroke="#dc2626"
        strokeWidth="6"
        strokeLinecap="round"
      />
      <path
        d="M36 16 C32 4 48 4 52 16 M92 16 C96 4 80 4 76 16"
        stroke="#f87171"
        strokeWidth="4"
        strokeLinecap="round"
      />

      {/* Eyeball body */}
      <circle
        cx="64"
        cy="66"
        r="44"
        fill={`url(#${scleraId})`}
        stroke={phase === 2 ? '#ff1e42' : '#dc2626'}
        strokeWidth="4.5"
      />

      {/* Bloodshot crimson capillaries */}
      <path
        d="M24 54 Q36 56 42 62 M26 78 Q38 74 44 72 M104 54 Q92 56 86 62 M102 78 Q90 74 84 72 M54 24 Q58 34 62 40 M74 24 Q70 34 66 40"
        stroke="#ef4444"
        strokeWidth="2.8"
        strokeLinecap="round"
      />

      {phase === 1 ? (
        <g>
          {/* Phase 1: Massive piercing iris */}
          <circle cx="64" cy="68" r="22" fill="#0ea5e9" stroke="#1e3a8a" strokeWidth="3.5" />
          <circle cx="64" cy="68" r="15" fill="#2563eb" />
          <circle cx="64" cy="68" r="9.5" fill="#020617" />
          {/* Menacing specular glare */}
          <circle cx="57" cy="61" r="4.5" fill="#ffffff" />
          <circle cx="71" cy="74" r="2.2" fill="#bae6fd" />
        </g>
      ) : (
        <g>
          {/* Phase 2: Ripped-open terrifying toothed crimson maw! */}
          <ellipse cx="64" cy="70" rx="28" ry="26" fill="#450a0a" stroke="#dc2626" strokeWidth="4" />
          <ellipse cx="64" cy="70" rx="19" ry="18" fill="#1c0404" />
          {/* Inner demonic red core */}
          <circle cx="64" cy="70" r="8" fill="#ef4444" fillOpacity="0.85" />
          <circle cx="64" cy="70" r="3.5" fill="#fef08a" />
          {/* Upper razor fangs */}
          <polygon points="42,57 49,69 54,54" fill="#f8fafc" stroke="#991b1b" strokeWidth="1.2" />
          <polygon points="54,52 60,67 66,51" fill="#f8fafc" stroke="#991b1b" strokeWidth="1.2" />
          <polygon points="66,51 72,67 78,53" fill="#f8fafc" stroke="#991b1b" strokeWidth="1.2" />
          <polygon points="78,54 83,68 88,58" fill="#f8fafc" stroke="#991b1b" strokeWidth="1.2" />
          {/* Lower razor fangs */}
          <polygon points="44,83 51,72 56,87" fill="#f8fafc" stroke="#991b1b" strokeWidth="1.2" />
          <polygon points="56,88 63,74 70,88" fill="#f8fafc" stroke="#991b1b" strokeWidth="1.2" />
          <polygon points="70,87 77,73 84,83" fill="#f8fafc" stroke="#991b1b" strokeWidth="1.2" />
        </g>
      )}
    </svg>
  );
};

const WallOfFleshSvg: React.FC<{ className?: string; compact?: boolean }> = ({
  className,
  compact = false,
}) => {
  const bodyGradId = useSvgUid('wof-body');

  if (compact) {
    // Square preview for MainMenu card & Sidebar portrait
    return (
      <svg viewBox="0 0 128 128" className={className} fill="none" xmlns="http://www.w3.org/2000/svg">
        <rect x="6" y="18" width="116" height="92" rx="14" fill="#581c2c" stroke="#fb7185" strokeWidth="3.5" />
        {/* Fleshy ridges */}
        <path d="M12 40 Q32 32 52 40 T92 40 T116 40" stroke="#9f1239" strokeWidth="5" />
        <path d="M12 88 Q32 96 52 88 T92 88 T116 88" stroke="#9f1239" strokeWidth="5" />
        {/* Left & Right glowing eyes */}
        <circle cx="30" cy="64" r="16" fill="#f8fafc" stroke="#be123c" strokeWidth="3" />
        <circle cx="30" cy="64" r="7" fill="#f97316" />
        <circle cx="30" cy="64" r="3.5" fill="#020617" />
        <circle cx="98" cy="64" r="16" fill="#f8fafc" stroke="#be123c" strokeWidth="3" />
        <circle cx="98" cy="64" r="7" fill="#f97316" />
        <circle cx="98" cy="64" r="3.5" fill="#020617" />
        {/* Central jagged mouth */}
        <ellipse cx="64" cy="64" rx="18" ry="28" fill="#1e050a" stroke="#f43f5e" strokeWidth="3" />
        <polygon points="52,46 60,54 52,60" fill="#fef2f2" />
        <polygon points="76,46 68,54 76,60" fill="#fef2f2" />
        <polygon points="52,68 60,74 52,82" fill="#fef2f2" />
        <polygon points="76,68 68,74 76,82" fill="#fef2f2" />
      </svg>
    );
  }

  // Full 8x1 panoramic horizontal Wall of Flesh spanning all 8 columns of the board!
  return (
    <svg
      viewBox="0 0 640 80"
      preserveAspectRatio="none"
      className={className}
      fill="none"
      xmlns="http://www.w3.org/2000/svg"
      aria-label="Стена Плоти"
    >
      <defs>
        <linearGradient id={bodyGradId} x1="0" y1="0" x2="0" y2="80">
          <stop offset="0%" stopColor="#4c0519" />
          <stop offset="50%" stopColor="#881337" />
          <stop offset="100%" stopColor="#be123c" />
        </linearGradient>
      </defs>

      {/* Massive flesh barrier */}
      <rect x="2" y="3" width="636" height="72" rx="10" fill={`url(#${bodyGradId})`} stroke="#fb7185" strokeWidth="3" />

      {/* Organic muscle striations & tendrils hanging down */}
      <path
        d="M10 22 Q60 10 110 22 T210 22 T310 22 T410 22 T510 22 T630 22"
        stroke="#4c0519"
        strokeWidth="5"
        strokeOpacity="0.7"
      />
      <path
        d="M10 60 Q60 72 110 60 T210 60 T310 60 T410 60 T510 60 T630 60"
        stroke="#fda4af"
        strokeWidth="2.5"
        strokeOpacity="0.4"
      />

      {/* Left Eye */}
      <g transform="translate(120, 40)">
        <circle r="26" fill="#f8fafc" stroke="#9f1239" strokeWidth="4" />
        <circle r="13" fill="#f97316" />
        <circle r="6" fill="#020617" />
        <circle cx="-5" cy="-5" r="3.5" fill="#ffffff" />
      </g>

      {/* Right Eye */}
      <g transform="translate(520, 40)">
        <circle r="26" fill="#f8fafc" stroke="#9f1239" strokeWidth="4" />
        <circle r="13" fill="#f97316" />
        <circle r="6" fill="#020617" />
        <circle cx="-5" cy="-5" r="3.5" fill="#ffffff" />
      </g>

      {/* Central Roaring Maw */}
      <g transform="translate(320, 40)">
        <ellipse rx="74" ry="27" fill="#1a0308" stroke="#f43f5e" strokeWidth="3.5" />
        {/* Upper fangs */}
        <polygon points="-58,-18 -46,-2 -34,-21" fill="#fef2f2" />
        <polygon points="-32,-22 -20,-4 -8,-23" fill="#fef2f2" />
        <polygon points="-4,-23 8,-4 20,-22" fill="#fef2f2" />
        <polygon points="24,-21 36,-2 48,-18" fill="#fef2f2" />
        {/* Lower fangs */}
        <polygon points="-50,20 -38,5 -26,22" fill="#fef2f2" />
        <polygon points="-18,23 -6,7 6,23" fill="#fef2f2" />
        <polygon points="14,22 26,5 38,20" fill="#fef2f2" />
      </g>

      {/* Minor hungry eyes on edges */}
      <circle cx="42" cy="40" r="11" fill="#f8fafc" stroke="#be123c" strokeWidth="2.5" />
      <circle cx="42" cy="40" r="4.5" fill="#ef4444" />
      <circle cx="598" cy="40" r="11" fill="#f8fafc" stroke="#be123c" strokeWidth="2.5" />
      <circle cx="598" cy="40" r="4.5" fill="#ef4444" />
    </svg>
  );
};

const SansSvg: React.FC<{ className?: string }> = ({ className }) => {
  const auraId = useSvgUid('sans-aura');

  return (
    <svg
      viewBox="0 0 64 64"
      className={className}
      fill="none"
      xmlns="http://www.w3.org/2000/svg"
      aria-label="Санс"
    >
      <defs>
        <radialGradient id={auraId} cx="50%" cy="50%" r="50%">
          <stop offset="0%" stopColor="#22d3ee" stopOpacity="0.45" />
          <stop offset="100%" stopColor="#22d3ee" stopOpacity="0" />
        </radialGradient>
      </defs>

      <circle cx="32" cy="32" r="31" fill={`url(#${auraId})`} />
      {/* Blue zip hoodie & fluffy white hood collar */}
      <path d="M12 56 L17 40 L47 40 L52 56 Q32 62 12 56 Z" fill="#2563eb" stroke="#60a5fa" strokeWidth="1.6" />
      <path d="M24 41 L32 57 L40 41 Z" fill="#f8fafc" />
      <ellipse cx="32" cy="41" rx="16" ry="5" fill="#e2e8f0" stroke="#94a3b8" strokeWidth="1.2" />

      {/* Iconic wide skull */}
      <path
        d="M17 26 C17 12 47 12 47 26 C47 32 44 36 42 38 L40 42 H24 L22 38 C20 36 17 32 17 26 Z"
        fill="#f8fafc"
        stroke="#0f172a"
        strokeWidth="2.2"
      />

      {/* Dark eye sockets */}
      <ellipse cx="25.5" cy="25.5" rx="4.2" ry="4.5" fill="#020617" />
      <ellipse cx="38.5" cy="25.5" rx="4.2" ry="4.5" fill="#020617" />

      {/* Iconic glowing cyan plasma left eye! */}
      <circle cx="38.5" cy="25.5" r="2.7" fill="#22d3ee" />
      <circle cx="38.5" cy="25.5" r="1.2" fill="#ffffff" />
      <path
        d="M38.5 23 C45 20 50 16 53 12 C49 20 45 24 40 27 Z"
        fill="#22d3ee"
        fillOpacity="0.85"
      />

      {/* Tiny dark triangular nose */}
      <polygon points="32,29.5 34,33 30,33" fill="#020617" />

      {/* Classic wide skeletal grin */}
      <path d="M22 35 Q32 40 42 35" stroke="#020617" strokeWidth="2.2" strokeLinecap="round" />
      <path d="M26 36.2 V39.5 M30 37.2 V40.5 M34 37.2 V40.5 M38 36.2 V39.5" stroke="#020617" strokeWidth="1.4" />
    </svg>
  );
};

const DarthSidiousSvg: React.FC<{ phase: 1 | 2; className?: string }> = ({ phase, className }) => {
  const uid = useSvgUid('sidious');
  const auraId = `${uid}-aura`;
  const cloakId = `${uid}-cloak`;

  return (
    <svg
      viewBox="0 0 128 128"
      className={className}
      fill="none"
      xmlns="http://www.w3.org/2000/svg"
      aria-label="Дарт Сидиус"
    >
      <defs>
        <radialGradient id={auraId} cx="50%" cy="50%" r="52%">
          <stop offset="0%" stopColor={phase === 2 ? '#c084fc' : '#38bdf8'} stopOpacity="0.6" />
          <stop offset="65%" stopColor="#6d28d9" stopOpacity="0.22" />
          <stop offset="100%" stopColor="#1e1b4b" stopOpacity="0" />
        </radialGradient>
        <linearGradient id={cloakId} x1="64" y1="12" x2="64" y2="118" gradientUnits="userSpaceOnUse">
          <stop offset="0%" stopColor="#1e1b4b" />
          <stop offset="45%" stopColor="#0f172a" />
          <stop offset="100%" stopColor="#020617" />
        </linearGradient>
      </defs>

      <circle cx="64" cy="64" r="60" fill={`url(#${auraId})`} />
      <path
        d="M20 116 L28 60 C28 24 44 12 64 12 C84 12 100 24 100 60 L108 116 Q64 124 20 116 Z"
        fill={`url(#${cloakId})`}
        stroke={phase === 2 ? '#c084fc' : '#6366f1'}
        strokeWidth="3"
      />
      <path
        d="M38 66 C38 34 48 24 64 24 C80 24 90 34 90 66 Q64 78 38 66 Z"
        fill="#020617"
        stroke="#4338ca"
        strokeWidth="2"
      />
      <path d="M46 58 Q64 74 82 58 Q64 64 46 58 Z" fill="#94a3b8" fillOpacity="0.55" />
      <ellipse cx="53" cy="50" rx="5.5" ry="2.8" fill="#facc15" />
      <ellipse cx="75" cy="50" rx="5.5" ry="2.8" fill="#facc15" />
      <circle cx="53" cy="50" r="1.6" fill="#dc2626" />
      <circle cx="75" cy="50" r="1.6" fill="#dc2626" />
      <path d="M54 63 Q64 69 74 63" stroke="#e2e8f0" strokeWidth="2.2" strokeLinecap="round" />
      <polyline
        points="24,84 14,72 22,62 10,48"
        stroke="#38bdf8"
        strokeWidth={phase === 2 ? '4.5' : '3.2'}
        strokeLinecap="round"
        strokeLinejoin="round"
      />
      <polyline
        points="24,84 14,72 22,62 10,48"
        stroke="#ffffff"
        strokeWidth="1.4"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
      <polyline
        points="104,84 114,72 106,62 118,48"
        stroke="#c084fc"
        strokeWidth={phase === 2 ? '4.5' : '3.2'}
        strokeLinecap="round"
        strokeLinejoin="round"
      />
      <polyline
        points="104,84 114,72 106,62 118,48"
        stroke="#ffffff"
        strokeWidth="1.4"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
      <circle cx="64" cy="84" r="5" fill="#312e81" stroke="#a5b4fc" strokeWidth="1.6" />
    </svg>
  );
};

const ThanosSvg: React.FC<{ phase: 1 | 2; className?: string }> = ({ phase, className }) => {
  const uid = useSvgUid('thanos');
  const auraId = `${uid}-aura`;
  const goldId = `${uid}-gold`;

  return (
    <svg
      viewBox="0 0 128 128"
      className={className}
      fill="none"
      xmlns="http://www.w3.org/2000/svg"
      aria-label="Танос"
    >
      <defs>
        <radialGradient id={auraId} cx="50%" cy="50%" r="52%">
          <stop offset="0%" stopColor={phase === 2 ? '#facc15' : '#a855f7'} stopOpacity="0.55" />
          <stop offset="60%" stopColor="#7e22ce" stopOpacity="0.22" />
          <stop offset="100%" stopColor="#1e1b4b" stopOpacity="0" />
        </radialGradient>
        <linearGradient id={goldId} x1="20" y1="16" x2="108" y2="112" gradientUnits="userSpaceOnUse">
          <stop offset="0%" stopColor="#fef08a" />
          <stop offset="50%" stopColor="#eab308" />
          <stop offset="100%" stopColor="#a16207" />
        </linearGradient>
      </defs>

      <circle cx="64" cy="64" r="61" fill={`url(#${auraId})`} />
      <path
        d="M14 116 L24 72 L104 72 L114 116 Q64 124 14 116 Z"
        fill="#1e1b4b"
        stroke={`url(#${goldId})`}
        strokeWidth="3.5"
      />
      <path d="M36 74 L64 98 L92 74" stroke={`url(#${goldId})`} strokeWidth="5" fill="none" />
      <rect x="38" y="24" width="52" height="52" rx="18" fill="#7e22ce" stroke="#4c1d95" strokeWidth="2.8" />
      <path
        d="M36 44 C36 18 92 18 92 44 L86 35 L64 29 L42 35 Z"
        fill={`url(#${goldId})`}
        stroke="#713f12"
        strokeWidth="2"
      />
      <polygon points="64,14 70,34 58,34" fill={`url(#${goldId})`} stroke="#713f12" strokeWidth="1.5" />
      <rect x="47" y="45" width="11" height="4.5" rx="2" fill={phase === 2 ? '#fef08a' : '#38bdf8'} />
      <rect x="70" y="45" width="11" height="4.5" rx="2" fill={phase === 2 ? '#fef08a' : '#38bdf8'} />
      <path d="M52 60 H76" stroke="#3b0764" strokeWidth="2.6" strokeLinecap="round" />
      <path d="M54 66 V74 M60 67 V75 M64 67 V75 M68 67 V75 M74 66 V74" stroke="#4c1d95" strokeWidth="2" strokeLinecap="round" />
      <g transform="translate(80, 62)">
        <rect
          x="2"
          y="10"
          width="34"
          height="42"
          rx="10"
          fill={`url(#${goldId})`}
          stroke="#713f12"
          strokeWidth="2.2"
        />
        <circle cx="9" cy="18" r="3.4" fill="#a855f7" stroke="#ffffff" strokeWidth="0.9" />
        <circle cx="16.5" cy="17" r="3.4" fill="#3b82f6" stroke="#ffffff" strokeWidth="0.9" />
        <circle cx="24" cy="18" r="3.4" fill="#ef4444" stroke="#ffffff" strokeWidth="0.9" />
        <circle cx="30.5" cy="21" r="3.2" fill="#f97316" stroke="#ffffff" strokeWidth="0.9" />
        <circle cx="19" cy="31" r="5" fill="#facc15" stroke="#ffffff" strokeWidth="1.2" />
        <circle cx="6.5" cy="31" r="3.4" fill="#22c55e" stroke="#ffffff" strokeWidth="0.9" />
      </g>
    </svg>
  );
};

/** Reality Debris obstacle icon (Thanos Reality Stone) */
export const RealityDebrisIcon: React.FC<{ className?: string }> = ({ className = 'w-full h-full' }) => {
  const gradId = useSvgUid('reality-debris');
  return (
    <svg viewBox="0 0 64 64" className={className} fill="none" xmlns="http://www.w3.org/2000/svg" aria-hidden="true">
      <defs>
        <linearGradient id={gradId} x1="8" y1="8" x2="56" y2="56" gradientUnits="userSpaceOnUse">
          <stop offset="0%" stopColor="#f43f5e" />
          <stop offset="55%" stopColor="#7e22ce" />
          <stop offset="100%" stopColor="#1e1b4b" />
        </linearGradient>
      </defs>
      <polygon
        points="16,52 10,28 28,10 52,18 54,46 34,56"
        fill={`url(#${gradId})`}
        stroke="#fda4af"
        strokeWidth="2.5"
        strokeLinejoin="round"
      />
      <polyline points="28,10 30,32 54,46" stroke="#fecdd3" strokeWidth="1.6" strokeOpacity="0.7" />
      <polyline points="10,28 30,32 16,52" stroke="#e879f9" strokeWidth="1.6" strokeOpacity="0.65" />
    </svg>
  );
};

/** Boss #6 — Megatron (Cybertron, 2x2) with Fusion Cannon & Decepticon crest */
const MegatronSvg: React.FC<{ phase: 1 | 2; className?: string }> = ({ phase, className }) => {
  const armorId = useSvgUid('megatron-armor');
  const cannonId = useSvgUid('megatron-cannon');
  const auraId = useSvgUid('megatron-aura');

  return (
    <svg viewBox="0 0 128 128" className={className} fill="none" xmlns="http://www.w3.org/2000/svg" aria-hidden="true">
      <defs>
        <radialGradient id={auraId} cx="50%" cy="48%" r="52%">
          <stop offset="0%" stopColor={phase === 2 ? '#e879f9' : '#a855f7'} stopOpacity="0.52" />
          <stop offset="100%" stopColor="#1e1b4b" stopOpacity="0" />
        </radialGradient>
        <linearGradient id={armorId} x1="20" y1="14" x2="108" y2="114" gradientUnits="userSpaceOnUse">
          <stop offset="0%" stopColor="#f1f5f9" />
          <stop offset="50%" stopColor="#94a3b8" />
          <stop offset="100%" stopColor="#334155" />
        </linearGradient>
        <linearGradient id={cannonId} x1="86" y1="42" x2="120" y2="96" gradientUnits="userSpaceOnUse">
          <stop offset="0%" stopColor="#475569" />
          <stop offset="55%" stopColor="#1e293b" />
          <stop offset="100%" stopColor="#0f172a" />
        </linearGradient>
      </defs>

      <circle cx="64" cy="64" r="60" fill={`url(#${auraId})`} />
      {/* Massive Decepticon pauldrons */}
      <path d="M16 112 L24 68 L44 60 H84 L104 68 L112 112 Z" fill={`url(#${armorId})`} stroke="#1e293b" strokeWidth="3" />
      {/* Decepticon chest core */}
      <polygon points="52,72 76,72 70,96 64,102 58,96" fill="#581c87" stroke="#c084fc" strokeWidth="2.4" />
      <circle cx="64" cy="84" r="6" fill={phase === 2 ? '#f43f5e' : '#e879f9'} />

      {/* Bucket Helmet & metallic face */}
      <path d="M36 48 C36 22, 46 14, 64 14 C82 14, 92 22, 92 48 L88 66 H40 Z" fill={`url(#${armorId})`} stroke="#1e293b" strokeWidth="3" />
      <polygon points="44,32 84,32 80,64 64,70 48,64" fill="#cbd5e1" stroke="#475569" strokeWidth="2" />
      <path d="M46 34 L61 40 M82 34 L67 40" stroke="#1e293b" strokeWidth="3.5" strokeLinecap="round" />
      <polygon points="48,41 59,43 57,47 48,46" fill={phase === 2 ? '#fb7185' : '#ef4444'} />
      <polygon points="80,41 69,43 71,47 80,46" fill={phase === 2 ? '#fb7185' : '#ef4444'} />
      <path d="M54 57 H74" stroke="#334155" strokeWidth="2.8" strokeLinecap="round" />

      {/* Right-arm Fusion Cannon */}
      <rect x="92" y="42" width="24" height="54" rx="6" fill={`url(#${cannonId})`} stroke="#a855f7" strokeWidth="2.5" />
      <ellipse cx="104" cy="46" rx="7" ry="4" fill={phase === 2 ? '#f43f5e' : '#c084fc'} />
      <rect x="97" y="56" width="14" height="6" rx="2" fill="#e879f9" fillOpacity="0.8" />
    </svg>
  );
};

/** Boss #7 — King Kong (MonsterVerse, 2x2) with roaring ape silhouette & Phase 2 Battle Axe */
const KingKongSvg: React.FC<{ phase: 1 | 2; className?: string }> = ({ phase, className }) => {
  const furId = useSvgUid('kong-fur');
  const faceId = useSvgUid('kong-face');
  const axeId = useSvgUid('kong-axe');

  return (
    <svg viewBox="0 0 128 128" className={className} fill="none" xmlns="http://www.w3.org/2000/svg" aria-hidden="true">
      <defs>
        <linearGradient id={furId} x1="20" y1="16" x2="108" y2="118" gradientUnits="userSpaceOnUse">
          <stop offset="0%" stopColor="#78350f" />
          <stop offset="55%" stopColor="#451a03" />
          <stop offset="100%" stopColor="#1c1917" />
        </linearGradient>
        <linearGradient id={faceId} x1="36" y1="28" x2="92" y2="86" gradientUnits="userSpaceOnUse">
          <stop offset="0%" stopColor="#57534e" />
          <stop offset="100%" stopColor="#292524" />
        </linearGradient>
        <linearGradient id={axeId} x1="88" y1="18" x2="122" y2="70" gradientUnits="userSpaceOnUse">
          <stop offset="0%" stopColor="#38bdf8" />
          <stop offset="100%" stopColor="#1d4ed8" />
        </linearGradient>
      </defs>

      {/* Broad Alpha Titan shoulders */}
      <path d="M12 114 C12 72, 26 56, 64 56 C102 56, 116 72, 116 114 Z" fill={`url(#${furId})`} stroke="#0c0a09" strokeWidth="3" />
      {/* Battle scars on chest */}
      <path d="M44 82 L60 96 M50 78 L66 92" stroke="#f59e0b" strokeWidth="2.5" strokeLinecap="round" opacity="0.7" />

      {/* Head silhouette */}
      <path d="M32 54 C30 28, 44 16, 64 16 C84 16, 98 28, 96 54 L90 78 C82 88, 46 88, 38 78 Z" fill={`url(#${furId})`} stroke="#0c0a09" strokeWidth="3" />
      {/* Facial mask */}
      <ellipse cx="64" cy="56" rx="22" ry="22" fill={`url(#${faceId})`} />
      {/* Heavy brow ridge */}
      <path d="M42 42 Q64 36 86 42" stroke="#1c1917" strokeWidth="5.5" strokeLinecap="round" />
      {/* Fierce eyes */}
      <circle cx="53" cy="48" r="3.4" fill={phase === 2 ? '#38bdf8' : '#f59e0b'} />
      <circle cx="75" cy="48" r="3.4" fill={phase === 2 ? '#38bdf8' : '#f59e0b'} />
      {/* Nose & roaring fangs */}
      <path d="M58 56 Q64 53 70 56" stroke="#0c0a09" strokeWidth="3" strokeLinecap="round" />
      <path d="M48 66 Q64 60 80 66 Q76 80 64 80 Q52 80 48 66 Z" fill="#450a0a" stroke="#1c1917" strokeWidth="2" />
      <polygon points="52,66 56,66 54,73" fill="#fef3c7" />
      <polygon points="72,66 76,66 74,73" fill="#fef3c7" />
      <polygon points="56,77 60,77 58,72" fill="#fef3c7" />
      <polygon points="68,77 72,77 70,72" fill="#fef3c7" />

      {/* Phase 2 Glowing Dorsal Battle Axe */}
      {phase === 2 && (
        <g>
          <line x1="98" y1="30" x2="108" y2="112" stroke="#a8a29e" strokeWidth="5.5" strokeLinecap="round" />
          <path d="M84 26 L120 18 L116 56 L88 48 Z" fill={`url(#${axeId})`} stroke="#bae6fd" strokeWidth="2.4" strokeLinejoin="round" />
        </g>
      )}
    </svg>
  );
};

/** Boulder obstacle icon (King Kong Boulder Throw) */
export const BoulderIcon: React.FC<{ className?: string }> = ({ className = 'w-full h-full' }) => {
  const gradId = useSvgUid('kong-boulder');
  return (
    <svg viewBox="0 0 64 64" className={className} fill="none" xmlns="http://www.w3.org/2000/svg" aria-hidden="true">
      <defs>
        <linearGradient id={gradId} x1="10" y1="10" x2="54" y2="56" gradientUnits="userSpaceOnUse">
          <stop offset="0%" stopColor="#a8a29e" />
          <stop offset="55%" stopColor="#57534e" />
          <stop offset="100%" stopColor="#292524" />
        </linearGradient>
      </defs>
      <polygon
        points="14,48 10,28 24,12 46,14 55,32 48,52 26,54"
        fill={`url(#${gradId})`}
        stroke="#d6d3d1"
        strokeWidth="2.4"
        strokeLinejoin="round"
      />
      <polyline points="24,12 31,31 48,52" stroke="#1c1917" strokeWidth="2" strokeOpacity="0.65" />
      <polyline points="10,28 31,31 55,32" stroke="#e7e5e4" strokeWidth="1.4" strokeOpacity="0.45" />
    </svg>
  );
};

/** Гастер-бластер Санса для краёв доски при телеграфе лучей */
export const GasterBlasterIcon: React.FC<{
  rotationDeg?: number;
  className?: string;
}> = ({ rotationDeg = 0, className = 'w-8 h-8' }) => (
  <svg
    viewBox="0 0 48 48"
    className={className}
    style={{ transform: `rotate(${rotationDeg}deg)` }}
    fill="none"
    xmlns="http://www.w3.org/2000/svg"
    aria-hidden="true"
  >
    {/* Dragon-skull silhouette pointing DOWN (0 deg) */}
    <path
      d="M12 6 L18 14 L24 8 L30 14 L36 6 L40 22 L34 38 L29 42 L29 30 L19 30 L19 42 L14 38 L8 22 Z"
      fill="#f8fafc"
      stroke="#22d3ee"
      strokeWidth="2"
      strokeLinejoin="round"
    />
    {/* Cyan glowing eye sockets */}
    <polygon points="15,19 21,23 16,26" fill="#020617" />
    <polygon points="33,19 27,23 32,26" fill="#020617" />
    <circle cx="17.5" cy="22.5" r="1.6" fill="#22d3ee" />
    <circle cx="30.5" cy="22.5" r="1.6" fill="#22d3ee" />
    {/* Charging beam core in jaw */}
    <ellipse cx="24" cy="37" rx="4.5" ry="6" fill="#22d3ee" fillOpacity="0.85" />
    <ellipse cx="24" cy="37" rx="2" ry="3.5" fill="#ffffff" />
  </svg>
);

/**
 * Godzilla (MonsterVerse, 2×2 Boss #8) — glowing atomic dorsal plates, fierce reptilian silhouette.
 * Uses React useId() for all gradients.
 */
const GodzillaSvg: React.FC<{ phase: 1 | 2; className?: string }> = ({ phase, className }) => {
  const uid = useSvgUid('godzilla');
  const auraId = `${uid}-aura`;
  const scaleId = `${uid}-scale`;
  const spineId = `${uid}-spine`;

  const spineColor = phase === 2 ? '#fb923c' : '#38bdf8';
  const spineCore = phase === 2 ? '#fef08a' : '#e0f2fe';

  return (
    <svg viewBox="0 0 128 128" className={className} fill="none" xmlns="http://www.w3.org/2000/svg" aria-label="Годзилла">
      <defs>
        <radialGradient id={auraId} cx="50%" cy="50%" r="50%">
          <stop offset="0%" stopColor={spineColor} stopOpacity="0.5" />
          <stop offset="100%" stopColor="#0284c7" stopOpacity="0" />
        </radialGradient>
        <linearGradient id={scaleId} x1="20" y1="18" x2="108" y2="116" gradientUnits="userSpaceOnUse">
          <stop offset="0%" stopColor="#334155" />
          <stop offset="55%" stopColor="#1e293b" />
          <stop offset="100%" stopColor="#0f172a" />
        </linearGradient>
        <linearGradient id={spineId} x1="64" y1="8" x2="64" y2="70" gradientUnits="userSpaceOnUse">
          <stop offset="0%" stopColor={spineCore} />
          <stop offset="55%" stopColor={spineColor} />
          <stop offset="100%" stopColor="#0284c7" />
        </linearGradient>
      </defs>

      <circle cx="64" cy="64" r="61" fill={`url(#${auraId})`} />

      {/* Glowing Atomic Dorsal Spines */}
      <polygon points="34,50 18,24 44,38" fill={`url(#${spineId})`} stroke="#bae6fd" strokeWidth="1.6" strokeLinejoin="round" />
      <polygon points="94,50 110,24 84,38" fill={`url(#${spineId})`} stroke="#bae6fd" strokeWidth="1.6" strokeLinejoin="round" />
      <polygon points="50,36 42,10 62,30" fill={`url(#${spineId})`} stroke="#bae6fd" strokeWidth="1.8" strokeLinejoin="round" />
      <polygon points="78,36 86,10 66,30" fill={`url(#${spineId})`} stroke="#bae6fd" strokeWidth="1.8" strokeLinejoin="round" />
      <polygon points="56,30 64,6 72,30" fill={`url(#${spineId})`} stroke="#ffffff" strokeWidth="2" strokeLinejoin="round" />

      {/* Massive Neck & Kaiju Shoulders */}
      <path
        d="M24 114 L34 62 Q42 36 64 34 Q86 36 94 62 L104 114 Z"
        fill={`url(#${scaleId})`}
        stroke={spineColor}
        strokeWidth="3"
        strokeLinejoin="round"
      />
      {/* Armored Ridged Chest */}
      <path d="M44 82 Q64 76 84 82 M42 96 Q64 90 86 96 M40 108 Q64 102 88 108" stroke="#475569" strokeWidth="3.5" strokeLinecap="round" />

      {/* Kaiju Head & Brow */}
      <path
        d="M38 56 Q44 36 64 35 Q84 36 90 56 L84 78 Q64 88 44 78 Z"
        fill="#1e293b"
        stroke="#64748b"
        strokeWidth="2.4"
        strokeLinejoin="round"
      />
      {/* Fierce Atomic Glowing Eyes */}
      <polygon points="45,54 57,57 48,61" fill={spineColor} />
      <polygon points="83,54 71,57 80,61" fill={spineColor} />
      <circle cx="51" cy="57" r="2" fill="#ffffff" />
      <circle cx="77" cy="57" r="2" fill="#ffffff" />

      {/* Roaring Atomic Maw */}
      <path d="M46 69 Q64 62 82 69 Q76 85 64 86 Q52 85 46 69 Z" fill="#082f49" stroke={spineColor} strokeWidth="2.4" />
      <ellipse cx="64" cy="75" rx="11" ry="6.5" fill={spineColor} fillOpacity="0.8" />
      <ellipse cx="64" cy="75" rx="5.5" ry="3.2" fill="#ffffff" />
      {/* Sharp Kaiju Fangs */}
      <polygon points="49,69 52,76 55,69" fill="#f8fafc" />
      <polygon points="58,67 61,74 64,67" fill="#f8fafc" />
      <polygon points="64,67 67,74 70,67" fill="#f8fafc" />
      <polygon points="73,69 76,76 79,69" fill="#f8fafc" />
    </svg>
  );
};

/**
 * Titan Cameraman (Skibidi Universe, 2×2 Boss #9) — camera-lens head, glowing cyan reactor core & Titan war-hammer.
 * Uses React useId() for all gradients.
 */
const TitanCameramanSvg: React.FC<{ phase: 1 | 2; className?: string }> = ({ phase, className }) => {
  const uid = useSvgUid('tcm');
  const auraId = `${uid}-aura`;
  const coreId = `${uid}-core`;
  const armorId = `${uid}-armor`;

  const coreColor = phase === 2 ? '#38bdf8' : '#2563eb';

  return (
    <svg viewBox="0 0 128 128" className={className} fill="none" xmlns="http://www.w3.org/2000/svg" aria-label="Титан Камерамен">
      <defs>
        <radialGradient id={auraId} cx="50%" cy="50%" r="50%">
          <stop offset="0%" stopColor={coreColor} stopOpacity="0.48" />
          <stop offset="100%" stopColor="#1d4ed8" stopOpacity="0" />
        </radialGradient>
        <radialGradient id={coreId} cx="50%" cy="50%" r="50%">
          <stop offset="0%" stopColor="#ffffff" />
          <stop offset="45%" stopColor="#38bdf8" />
          <stop offset="100%" stopColor="#1d4ed8" />
        </radialGradient>
        <linearGradient id={armorId} x1="20" y1="24" x2="108" y2="116" gradientUnits="userSpaceOnUse">
          <stop offset="0%" stopColor="#475569" />
          <stop offset="55%" stopColor="#1e293b" />
          <stop offset="100%" stopColor="#0f172a" />
        </linearGradient>
      </defs>

      <circle cx="64" cy="64" r="61" fill={`url(#${auraId})`} />

      {/* Shoulder Mini-Cameras + Jetpack Wings */}
      <rect x="12" y="42" width="18" height="14" rx="3" fill="#334155" stroke="#94a3b8" strokeWidth="2" />
      <circle cx="21" cy="49" r="4.2" fill="#020617" stroke="#38bdf8" strokeWidth="1.5" />
      <rect x="98" y="42" width="18" height="14" rx="3" fill="#334155" stroke="#94a3b8" strokeWidth="2" />
      <circle cx="107" cy="49" r="4.2" fill="#020617" stroke="#38bdf8" strokeWidth="1.5" />

      {/* Titan War-Hammer silhouette on right */}
      <line x1="106" y1="20" x2="112" y2="114" stroke="#64748b" strokeWidth="5" strokeLinecap="round" />
      <rect x="94" y="14" width="24" height="14" rx="3" fill="#1e293b" stroke="#38bdf8" strokeWidth="2.2" />

      {/* Armored Coat & Shoulders */}
      <path d="M22 116 L28 60 L100 60 L106 116 Z" fill={`url(#${armorId})`} stroke="#64748b" strokeWidth="2.8" strokeLinejoin="round" />
      {/* Glowing Blue Chest Core Reactor */}
      <circle cx="64" cy="88" r="16" fill="#0f172a" stroke="#94a3b8" strokeWidth="3" />
      <circle cx="64" cy="88" r="11.5" fill={`url(#${coreId})`} />
      <path d="M56 88 H72 M64 80 V96" stroke="#020617" strokeWidth="2" strokeOpacity="0.45" />

      {/* Iconic Camera Head */}
      <rect x="38" y="16" width="52" height="40" rx="7" fill="#334155" stroke="#cbd5e1" strokeWidth="2.8" />
      <rect x="46" y="10" width="36" height="8" rx="3" fill="#475569" stroke="#94a3b8" strokeWidth="1.8" />
      {/* Massive Glowing Camera Lens */}
      <circle cx="64" cy="36" r="15" fill="#020617" stroke="#94a3b8" strokeWidth="3.2" />
      <circle cx="64" cy="36" r="9.5" fill={`url(#${coreId})`} />
      <circle cx="60" cy="32" r="3" fill="#ffffff" fillOpacity="0.85" />
    </svg>
  );
};

/**
 * Giant Playable 2×2 Optimus Prime Titan Sprite for the 50/50 Secret Titan Mode.
 * Uses React useId() for all gradients.
 */
export const OptimusTitanSprite: React.FC<{ className?: string; matrixCharged?: boolean }> = ({
  className = 'w-full h-full',
  matrixCharged = false,
}) => {
  const uid = useSvgUid('opt-titan');
  const auraId = `${uid}-aura`;
  const redId = `${uid}-red`;
  const blueId = `${uid}-blue`;
  const matrixId = `${uid}-matrix`;

  return (
    <svg viewBox="0 0 128 128" className={className} fill="none" xmlns="http://www.w3.org/2000/svg" aria-label="Титан Оптимус Прайм">
      <defs>
        <radialGradient id={auraId} cx="50%" cy="50%" r="50%">
          <stop offset="0%" stopColor={matrixCharged ? '#38bdf8' : '#f59e0b'} stopOpacity="0.5" />
          <stop offset="100%" stopColor="#1d4ed8" stopOpacity="0" />
        </radialGradient>
        <linearGradient id={redId} x1="20" y1="54" x2="108" y2="116" gradientUnits="userSpaceOnUse">
          <stop offset="0%" stopColor="#ef4444" />
          <stop offset="60%" stopColor="#dc2626" />
          <stop offset="100%" stopColor="#7f1d1d" />
        </linearGradient>
        <linearGradient id={blueId} x1="34" y1="10" x2="94" y2="60" gradientUnits="userSpaceOnUse">
          <stop offset="0%" stopColor="#3b82f6" />
          <stop offset="65%" stopColor="#1d4ed8" />
          <stop offset="100%" stopColor="#1e3a8a" />
        </linearGradient>
        <radialGradient id={matrixId} cx="50%" cy="50%" r="50%">
          <stop offset="0%" stopColor="#ffffff" />
          <stop offset="50%" stopColor="#38bdf8" />
          <stop offset="100%" stopColor="#2563eb" />
        </radialGradient>
      </defs>

      <circle cx="64" cy="64" r="61" fill={`url(#${auraId})`} />

      {/* Exhaust smokestacks + Energon Axe glow */}
      <rect x="14" y="28" width="9" height="44" rx="3" fill="#cbd5e1" stroke="#475569" strokeWidth="2" />
      <rect x="105" y="28" width="9" height="44" rx="3" fill="#cbd5e1" stroke="#475569" strokeWidth="2" />
      <path d="M108 72 L124 88 L112 108 L102 92 Z" fill="#f97316" fillOpacity="0.88" stroke="#fef08a" strokeWidth="2" />

      {/* Massive Red Autobot Chest & Windshield Windows */}
      <path d="M22 114 L26 60 L102 60 L106 114 Z" fill={`url(#${redId})`} stroke="#fca5a5" strokeWidth="2.6" strokeLinejoin="round" />
      <rect x="33" y="68" width="24" height="19" rx="3" fill="#0ea5e9" fillOpacity="0.75" stroke="#e0f2fe" strokeWidth="2" />
      <rect x="71" y="68" width="24" height="19" rx="3" fill="#0ea5e9" fillOpacity="0.75" stroke="#e0f2fe" strokeWidth="2" />

      {/* Matrix of Leadership Core in Chest */}
      <polygon points="64,72 74,84 64,96 54,84" fill="#fbbf24" stroke="#fef08a" strokeWidth="1.8" />
      <circle cx="64" cy="84" r="5.5" fill={`url(#${matrixId})`} />

      {/* Iconic Blue Optimus Helmet & Ear Antennae */}
      <polygon points="36,44 31,14 44,28" fill={`url(#${blueId})`} stroke="#93c5fd" strokeWidth="1.8" />
      <polygon points="92,44 97,14 84,28" fill={`url(#${blueId})`} stroke="#93c5fd" strokeWidth="1.8" />
      <path d="M40 24 L64 12 L88 24 L84 56 L64 62 L44 56 Z" fill={`url(#${blueId})`} stroke="#bfdbfe" strokeWidth="2.4" strokeLinejoin="round" />
      {/* Center Crest */}
      <polygon points="64,10 69,28 59,28" fill="#cbd5e1" stroke="#f8fafc" strokeWidth="1.2" />
      {/* Glowing Cyan Autobot Optics */}
      <polygon points="46,35 59,37 56,41 47,40" fill="#38bdf8" />
      <polygon points="82,35 69,37 72,41 81,40" fill="#38bdf8" />
      {/* Iconic Silver Battle Faceplate */}
      <polygon points="48,44 64,41 80,44 76,58 64,61 52,58" fill="#cbd5e1" stroke="#475569" strokeWidth="1.8" />
      <line x1="64" y1="42" x2="64" y2="60" stroke="#64748b" strokeWidth="1.6" />
    </svg>
  );
};

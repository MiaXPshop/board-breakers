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
  const skinId = `${uid}-skin`;
  const armorId = `${uid}-armor`;
  const gauntletGlowId = `${uid}-gglow`;

  return (
    <svg
      viewBox="0 0 128 128"
      className={className}
      fill="none"
      xmlns="http://www.w3.org/2000/svg"
      aria-label="Танос"
    >
      <defs>
        <radialGradient id={auraId} cx="50%" cy="48%" r="54%">
          <stop offset="0%" stopColor={phase === 2 ? '#facc15' : '#a855f7'} stopOpacity={phase === 2 ? '0.68' : '0.46'} />
          <stop offset="58%" stopColor={phase === 2 ? '#9333ea' : '#581c87'} stopOpacity="0.24" />
          <stop offset="100%" stopColor="#0f0722" stopOpacity="0" />
        </radialGradient>
        <linearGradient id={goldId} x1="16" y1="12" x2="112" y2="116" gradientUnits="userSpaceOnUse">
          <stop offset="0%" stopColor="#fef08a" />
          <stop offset="48%" stopColor="#eab308" />
          <stop offset="100%" stopColor="#92400e" />
        </linearGradient>
        <linearGradient id={skinId} x1="36" y1="20" x2="90" y2="78" gradientUnits="userSpaceOnUse">
          <stop offset="0%" stopColor="#a855f7" />
          <stop offset="52%" stopColor="#7e22ce" />
          <stop offset="100%" stopColor="#4c1d95" />
        </linearGradient>
        <linearGradient id={armorId} x1="14" y1="62" x2="114" y2="122" gradientUnits="userSpaceOnUse">
          <stop offset="0%" stopColor="#312e81" />
          <stop offset="55%" stopColor="#1e1b4b" />
          <stop offset="100%" stopColor="#09071a" />
        </linearGradient>
        <radialGradient id={gauntletGlowId} cx="50%" cy="50%" r="50%">
          <stop offset="0%" stopColor="#fef08a" stopOpacity={phase === 2 ? '0.92' : '0.58'} />
          <stop offset="55%" stopColor="#f59e0b" stopOpacity={phase === 2 ? '0.45' : '0.22'} />
          <stop offset="100%" stopColor="#a855f7" stopOpacity="0" />
        </radialGradient>
      </defs>

      <circle cx="64" cy="64" r="61" fill={`url(#${auraId})`} />

      {/* Phase 2 cosmic energy lightning & floating shattered reality shards */}
      {phase === 2 && (
        <g>
          <path d="M12 36 L26 24 L21 40 L34 32" stroke="#facc15" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round" />
          <path d="M114 30 L100 22 L106 36 L94 28" stroke="#e879f9" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round" />
          <polygon points="15,60 22,52 24,64" fill="#f43f5e" fillOpacity="0.8" stroke="#fecdd3" strokeWidth="1.2" />
          <polygon points="108,16 116,22 106,28" fill="#38bdf8" fillOpacity="0.8" stroke="#e0f2fe" strokeWidth="1.2" />
        </g>
      )}

      {/* Massive Sculpted Titan Shoulders & Uru Warlord Chestplate */}
      <path
        d="M8 118 L15 74 L30 62 H94 L110 74 L116 118 Q62 125 8 118 Z"
        fill={`url(#${armorId})`}
        stroke="#09071a"
        strokeWidth="3"
        strokeLinejoin="round"
      />
      {/* Heavy angled golden warlord pauldrons */}
      <path
        d="M9 84 L18 62 L40 66 L36 88 L14 96 Z"
        fill={`url(#${goldId})`}
        stroke="#451a03"
        strokeWidth="2.4"
        strokeLinejoin="round"
      />
      <path
        d="M115 84 L106 62 L84 66 L88 88 L110 96 Z"
        fill={`url(#${goldId})`}
        stroke="#451a03"
        strokeWidth="2.4"
        strokeLinejoin="round"
      />
      {/* Sculpted gold chest chevrons & royal gorget */}
      <path d="M32 68 L62 92 L92 68 L86 84 L62 104 L38 84 Z" fill={`url(#${goldId})`} stroke="#451a03" strokeWidth="2" strokeLinejoin="round" />
      <path d="M40 94 L62 112 L84 94" stroke={`url(#${goldId})`} strokeWidth="4.2" strokeLinecap="round" fill="none" />
      <circle cx="62" cy="86" r="5" fill={phase === 2 ? '#fef08a' : '#a855f7'} stroke="#451a03" strokeWidth="1.8" />

      {/* Thick neck & commanding Titan Head */}
      <rect x="49" y="58" width="26" height="16" rx="5" fill="#581c87" stroke="#2e1065" strokeWidth="2" />
      <path
        d="M36 42 C36 22 47 15 62 15 C77 15 88 22 88 42 L85 59 C81 71 71 75 62 75 C53 75 43 71 39 59 Z"
        fill={`url(#${skinId})`}
        stroke="#2e1065"
        strokeWidth="2.8"
        strokeLinejoin="round"
      />
      {/* Iconic Golden Crested War-Helmet framing brow & cheekbones */}
      <path
        d="M34 45 C34 19 46 11 62 11 C78 11 90 19 90 45 L83 34 L74 37 L62 29 L50 37 L41 34 Z"
        fill={`url(#${goldId})`}
        stroke="#451a03"
        strokeWidth="2.2"
        strokeLinejoin="round"
      />
      {/* Cheek armor guards */}
      <path d="M36 43 L43 44 L44 58 L38 56 Z" fill={`url(#${goldId})`} stroke="#451a03" strokeWidth="1.6" />
      <path d="M88 43 L81 44 L80 58 L86 56 Z" fill={`url(#${goldId})`} stroke="#451a03" strokeWidth="1.6" />
      {/* Center helmet finial */}
      <polygon points="62,7 68,28 62,33 56,28" fill={`url(#${goldId})`} stroke="#451a03" strokeWidth="1.8" strokeLinejoin="round" />

      {/* Heavy furrowed Titan brow & piercing glowing eyes */}
      <path d="M44 41 L58 44.5 M80 41 L66 44.5" stroke="#2e1065" strokeWidth="3.4" strokeLinecap="round" />
      <polygon points="46,45 57,46.5 55,50 47,49" fill={phase === 2 ? '#fef08a' : '#38bdf8'} stroke="#1e1b4b" strokeWidth="1" />
      <polygon points="78,45 67,46.5 69,50 77,49" fill={phase === 2 ? '#fef08a' : '#38bdf8'} stroke="#1e1b4b" strokeWidth="1" />
      {phase === 2 && (
        <>
          <circle cx="52" cy="47.5" r="1.8" fill="#ffffff" />
          <circle cx="72" cy="47.5" r="1.8" fill="#ffffff" />
        </>
      )}
      {/* Stern mouth & iconic grooved Titan chin */}
      <path d="M51 58 Q62 55.5 73 58" stroke="#2e1065" strokeWidth="2.8" strokeLinecap="round" />
      <path d="M50 63 V72 M55 64 V74 M60 64.5 V74.5 M64 64.5 V74.5 M69 64 V74 M74 63 V72" stroke="#3b0764" strokeWidth="2" strokeLinecap="round" />

      {/* Raised Articulated Golden Infinity Gauntlet in Foreground with ALL 6 Glowing Faceted Stones! */}
      <g transform="translate(76, 46)">
        <circle cx="24" cy="34" r="30" fill={`url(#${gauntletGlowId})`} />
        {/* Gauntlet cuff & forearm plating */}
        <path
          d="M8 46 L4 68 L40 68 L38 46 Z"
          fill={`url(#${goldId})`}
          stroke="#451a03"
          strokeWidth="2.4"
          strokeLinejoin="round"
        />
        {/* Articulated fingers & clenched fist */}
        <rect x="6" y="14" width="8.5" height="22" rx="4" fill={`url(#${goldId})`} stroke="#451a03" strokeWidth="2" />
        <rect x="14.5" y="10" width="9" height="25" rx="4" fill={`url(#${goldId})`} stroke="#451a03" strokeWidth="2" />
        <rect x="23.5" y="11" width="9" height="24" rx="4" fill={`url(#${goldId})`} stroke="#451a03" strokeWidth="2" />
        <rect x="32.5" y="16" width="8" height="21" rx="3.8" fill={`url(#${goldId})`} stroke="#451a03" strokeWidth="2" />
        {/* Back-of-hand armor plate */}
        <rect x="6" y="24" width="35" height="26" rx="8" fill={`url(#${goldId})`} stroke="#451a03" strokeWidth="2.3" />
        {/* Thumb wrapped on left */}
        <path d="M1 32 Q0 45 10 47 L13 38 Q7 36 8 30 Z" fill={`url(#${goldId})`} stroke="#451a03" strokeWidth="2" />
        {/* 4 Knuckle Infinity Stones (Power, Space, Reality, Soul) */}
        <ellipse cx="10.2" cy="25.5" rx="3.4" ry="4" fill="#a855f7" stroke="#ffffff" strokeWidth="1.2" />
        <ellipse cx="19" cy="24.2" rx="3.5" ry="4.2" fill="#3b82f6" stroke="#ffffff" strokeWidth="1.2" />
        <ellipse cx="28" cy="24.6" rx="3.5" ry="4.2" fill="#ef4444" stroke="#ffffff" strokeWidth="1.2" />
        <ellipse cx="36.2" cy="27.2" rx="3.2" ry="3.8" fill="#f97316" stroke="#ffffff" strokeWidth="1.2" />
        {/* Time Stone on thumb */}
        <ellipse cx="6.2" cy="39.5" rx="3.2" ry="3.8" fill="#22c55e" stroke="#ffffff" strokeWidth="1.2" />
        {/* Center Mind Stone in ornate bezel */}
        <circle cx="23.5" cy="38" r="6.2" fill="#facc15" stroke="#ffffff" strokeWidth="1.6" />
        <circle cx="23.5" cy="38" r="2.6" fill="#ffffff" />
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

/** Boss #6 — Megatron (Cybertron, 2x2) with menacing layered armor, Fusion Cannon & Dark Energon Phase 2 */
const MegatronSvg: React.FC<{ phase: 1 | 2; className?: string }> = ({ phase, className }) => {
  const armorId = useSvgUid('megatron-armor');
  const darkArmorId = useSvgUid('megatron-dark');
  const cannonId = useSvgUid('megatron-cannon');
  const auraId = useSvgUid('megatron-aura');
  const plasmaId = useSvgUid('megatron-plasma');

  return (
    <svg viewBox="0 0 128 128" className={className} fill="none" xmlns="http://www.w3.org/2000/svg" aria-label="Мегатрон">
      <defs>
        <radialGradient id={auraId} cx="50%" cy="48%" r="54%">
          <stop offset="0%" stopColor={phase === 2 ? '#e879f9' : '#9333ea'} stopOpacity={phase === 2 ? '0.68' : '0.45'} />
          <stop offset="60%" stopColor="#3b0764" stopOpacity="0.22" />
          <stop offset="100%" stopColor="#09071a" stopOpacity="0" />
        </radialGradient>
        <linearGradient id={armorId} x1="16" y1="12" x2="108" y2="118" gradientUnits="userSpaceOnUse">
          <stop offset="0%" stopColor="#f8fafc" />
          <stop offset="45%" stopColor="#94a3b8" />
          <stop offset="100%" stopColor="#334155" />
        </linearGradient>
        <linearGradient id={darkArmorId} x1="20" y1="54" x2="108" y2="120" gradientUnits="userSpaceOnUse">
          <stop offset="0%" stopColor="#475569" />
          <stop offset="55%" stopColor="#1e293b" />
          <stop offset="100%" stopColor="#090d16" />
        </linearGradient>
        <linearGradient id={cannonId} x1="80" y1="30" x2="124" y2="104" gradientUnits="userSpaceOnUse">
          <stop offset="0%" stopColor="#64748b" />
          <stop offset="45%" stopColor="#1e293b" />
          <stop offset="100%" stopColor="#020617" />
        </linearGradient>
        <radialGradient id={plasmaId} cx="50%" cy="50%" r="50%">
          <stop offset="0%" stopColor="#ffffff" />
          <stop offset="45%" stopColor={phase === 2 ? '#fb7185' : '#e879f9'} />
          <stop offset="100%" stopColor="#7e22ce" stopOpacity="0" />
        </radialGradient>
      </defs>

      <circle cx="64" cy="64" r="61" fill={`url(#${auraId})`} />

      {/* Phase 2 Dark Energon crackling EMP arcs */}
      {phase === 2 && (
        <g>
          <path d="M12 42 L24 30 L18 46 L31 38" stroke="#e879f9" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round" />
          <path d="M98 14 L112 24 L103 28 L118 38" stroke="#fb7185" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round" />
        </g>
      )}

      {/* Jagged Back Wing Pylons / Exhaust Spikes */}
      <polygon points="18,68 10,36 34,56" fill={`url(#${darkArmorId})`} stroke="#0f172a" strokeWidth="2.2" strokeLinejoin="round" />
      <polygon points="102,68 110,36 86,56" fill={`url(#${darkArmorId})`} stroke="#0f172a" strokeWidth="2.2" strokeLinejoin="round" />

      {/* Towering Armored Decepticon Shoulders & Layered Chest */}
      <path
        d="M8 118 L14 68 L34 56 H86 L104 68 L110 118 Z"
        fill={`url(#${armorId})`}
        stroke="#0f172a"
        strokeWidth="3"
        strokeLinejoin="round"
      />
      {/* Heavy spiked titanium shoulder pauldrons */}
      <path d="M6 86 L14 60 L38 66 L32 90 L12 96 Z" fill={`url(#${darkArmorId})`} stroke="#94a3b8" strokeWidth="2.2" strokeLinejoin="round" />
      <path d="M108 86 L100 60 L78 66 L84 90 L104 96 Z" fill={`url(#${darkArmorId})`} stroke="#94a3b8" strokeWidth="2.2" strokeLinejoin="round" />
      {/* Angular chest vents & armored ribs */}
      <path d="M28 74 L46 82 L44 108 L22 104 Z" fill={`url(#${darkArmorId})`} stroke="#0f172a" strokeWidth="2" />
      <path d="M92 74 L74 82 L76 108 L98 104 Z" fill={`url(#${darkArmorId})`} stroke="#0f172a" strokeWidth="2" />
      {/* Glowing Decepticon Chest Insignia & Dark Energon Core */}
      <polygon points="46,70 74,70 69,96 60,104 51,96" fill="#3b0764" stroke="#c084fc" strokeWidth="2.4" strokeLinejoin="round" />
      <polygon points="52,75 68,75 64,92 60,96 56,92" fill="#7e22ce" />
      <polygon points="60,76 66,85 60,94 54,85" fill={phase === 2 ? '#fb7185' : '#e879f9'} />
      <circle cx="60" cy="85" r="3" fill="#ffffff" />
      {phase === 2 && (
        <path d="M32 82 L44 92 M88 82 L76 92 M40 108 L54 100 M80 108 L66 100" stroke="#e879f9" strokeWidth="2.2" strokeLinecap="round" />
      )}

      {/* Iconic Bucket-Crest Cybertronian Warlord Helmet */}
      <path
        d="M32 48 L34 22 L46 12 H74 L86 22 L88 48 L82 67 H38 Z"
        fill={`url(#${armorId})`}
        stroke="#0f172a"
        strokeWidth="3"
        strokeLinejoin="round"
      />
      {/* Sharp forehead crest & brow vents */}
      <polygon points="52,11 68,11 65,30 55,30" fill={`url(#${darkArmorId})`} stroke="#cbd5e1" strokeWidth="1.6" />
      <path d="M34 30 L46 34 M86 30 L74 34" stroke="#334155" strokeWidth="2.4" />
      {/* Sneering metallic face */}
      <polygon points="41,30 79,30 76,62 60,69 44,62" fill="#cbd5e1" stroke="#334155" strokeWidth="2" strokeLinejoin="round" />
      {/* Heavy menacing brow & burning crimson optics */}
      <path d="M42 35 L58 41 M78 35 L62 41" stroke="#0f172a" strokeWidth="3.8" strokeLinecap="round" />
      <polygon points="44,41.5 56.5,43.5 54.5,48 44.5,46.5" fill={phase === 2 ? '#fb7185' : '#ef4444'} stroke="#0f172a" strokeWidth="1" />
      <polygon points="76,41.5 63.5,43.5 65.5,48 75.5,46.5" fill={phase === 2 ? '#fb7185' : '#ef4444'} stroke="#0f172a" strokeWidth="1" />
      <circle cx="51" cy="45" r="1.4" fill="#ffffff" />
      <circle cx="69" cy="45" r="1.4" fill="#ffffff" />
      {/* Cheek plates & ruthless bared-teeth grimace */}
      <path d="M44 52 L50 56 H70 L76 52" stroke="#475569" strokeWidth="2" />
      <rect x="50" y="55.5" width="20" height="6" rx="1.5" fill="#1e293b" stroke="#0f172a" strokeWidth="1.4" />
      <line x1="54" y1="56" x2="54" y2="61" stroke="#e2e8f0" strokeWidth="1.5" />
      <line x1="60" y1="56" x2="60" y2="61" stroke="#e2e8f0" strokeWidth="1.5" />
      <line x1="66" y1="56" x2="66" y2="61" stroke="#e2e8f0" strokeWidth="1.5" />

      {/* Massive Forearm-Mounted Fusion Cannon with Glowing Unstable Plasma Muzzle */}
      <g transform="translate(82, 32)">
        <circle cx="20" cy="14" r={phase === 2 ? '24' : '16'} fill={`url(#${plasmaId})`} />
        {/* Outer cannon housing & cooling fins */}
        <path
          d="M8 14 L12 4 H28 L32 14 L35 66 L29 74 H11 L5 66 Z"
          fill={`url(#${cannonId})`}
          stroke="#a855f7"
          strokeWidth="2.4"
          strokeLinejoin="round"
        />
        <line x1="7" y1="26" x2="33" y2="26" stroke="#64748b" strokeWidth="2.2" />
        <line x1="7" y1="42" x2="33" y2="42" stroke="#64748b" strokeWidth="2.2" />
        <line x1="7" y1="56" x2="33" y2="56" stroke="#64748b" strokeWidth="2.2" />
        {/* Glowing plasma charging coils */}
        <rect x="13" y="29" width="14" height="10" rx="2.5" fill={phase === 2 ? '#f43f5e' : '#c084fc'} stroke="#f5d0fe" strokeWidth="1.2" />
        <rect x="15" y="45" width="10" height="8" rx="2" fill="#a855f7" stroke="#e879f9" strokeWidth="1" />
        {/* Muzzle aperture flare */}
        <ellipse cx="20" cy="10" rx="9" ry="5" fill="#1e1b4b" stroke="#e879f9" strokeWidth="2" />
        <ellipse cx="20" cy="10" rx="5.5" ry="3" fill={phase === 2 ? '#fb7185' : '#e879f9'} />
        <ellipse cx="20" cy="10" rx="2.5" ry="1.4" fill="#ffffff" />
      </g>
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
 * Giant 2×2 Optimus Prime Titan Sprite (used for both the 2×2 Allied Boss in Megatron Raid
 * and the 50/50 Secret Titan Mode). Matches the visual scale and detail of MegatronSvg.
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
  const metalId = `${uid}-metal`;
  const matrixId = `${uid}-matrix`;
  const axeId = `${uid}-axe`;

  return (
    <svg viewBox="0 0 128 128" className={className} fill="none" xmlns="http://www.w3.org/2000/svg" aria-label="Титан Оптимус Прайм">
      <defs>
        <radialGradient id={auraId} cx="50%" cy="48%" r="54%">
          <stop offset="0%" stopColor={matrixCharged ? '#fde047' : '#38bdf8'} stopOpacity={matrixCharged ? '0.62' : '0.42'} />
          <stop offset="60%" stopColor="#1d4ed8" stopOpacity="0.2" />
          <stop offset="100%" stopColor="#081228" stopOpacity="0" />
        </radialGradient>
        <linearGradient id={redId} x1="18" y1="54" x2="110" y2="118" gradientUnits="userSpaceOnUse">
          <stop offset="0%" stopColor="#f87171" />
          <stop offset="48%" stopColor="#dc2626" />
          <stop offset="100%" stopColor="#7f1d1d" />
        </linearGradient>
        <linearGradient id={blueId} x1="30" y1="10" x2="98" y2="66" gradientUnits="userSpaceOnUse">
          <stop offset="0%" stopColor="#38bdf8" />
          <stop offset="50%" stopColor="#2563eb" />
          <stop offset="100%" stopColor="#1e3a8a" />
        </linearGradient>
        <linearGradient id={metalId} x1="14" y1="20" x2="114" y2="112" gradientUnits="userSpaceOnUse">
          <stop offset="0%" stopColor="#f8fafc" />
          <stop offset="55%" stopColor="#94a3b8" />
          <stop offset="100%" stopColor="#334155" />
        </linearGradient>
        <radialGradient id={matrixId} cx="50%" cy="50%" r="50%">
          <stop offset="0%" stopColor="#ffffff" />
          <stop offset="45%" stopColor={matrixCharged ? '#fde047' : '#38bdf8'} />
          <stop offset="100%" stopColor={matrixCharged ? '#f59e0b' : '#2563eb'} />
        </radialGradient>
        <linearGradient id={axeId} x1="94" y1="52" x2="126" y2="108" gradientUnits="userSpaceOnUse">
          <stop offset="0%" stopColor="#fef08a" />
          <stop offset="45%" stopColor="#f97316" />
          <stop offset="100%" stopColor="#dc2626" />
        </linearGradient>
      </defs>

      <circle cx="64" cy="64" r="61" fill={`url(#${auraId})`} />

      {/* Chrome Exhaust Smokestacks rising behind pauldrons */}
      <rect x="13" y="20" width="9" height="48" rx="3" fill={`url(#${metalId})`} stroke="#0f172a" strokeWidth="2.2" />
      <rect x="106" y="20" width="9" height="48" rx="3" fill={`url(#${metalId})`} stroke="#0f172a" strokeWidth="2.2" />
      <line x1="15.5" y1="24" x2="15.5" y2="64" stroke="#ffffff" strokeOpacity="0.6" strokeWidth="1.5" />
      <line x1="108.5" y1="24" x2="108.5" y2="64" stroke="#ffffff" strokeOpacity="0.6" strokeWidth="1.5" />

      {/* Left Ion Blaster silhouette */}
      <rect x="5" y="72" width="14" height="34" rx="3" fill="#1e293b" stroke="#38bdf8" strokeWidth="2" />
      <rect x="8" y="66" width="8" height="8" rx="1.5" fill="#38bdf8" />

      {/* Blazing Orange Energon Battle Axe on Right Arm */}
      <path
        d="M104 62 L125 76 C127 89 122 103 111 112 L98 94 Z"
        fill={`url(#${axeId})`}
        stroke="#fef08a"
        strokeWidth="2.4"
        strokeLinejoin="round"
      />
      <path d="M106 72 L119 82 L111 100" stroke="#ffffff" strokeOpacity="0.8" strokeWidth="2" strokeLinecap="round" fill="none" />

      {/* Massive Heroic Red Truck-Cab Chest & Articulated Blue Shoulder Pauldrons */}
      <path
        d="M14 118 L20 60 H108 L114 118 Z"
        fill={`url(#${redId})`}
        stroke="#0f172a"
        strokeWidth="3"
        strokeLinejoin="round"
      />
      {/* Heavy armored pauldrons */}
      <path d="M10 88 L16 60 L34 62 L30 92 L12 96 Z" fill={`url(#${blueId})`} stroke="#0f172a" strokeWidth="2.4" strokeLinejoin="round" />
      <path d="M118 88 L112 60 L94 62 L98 92 L116 96 Z" fill={`url(#${blueId})`} stroke="#0f172a" strokeWidth="2.4" strokeLinejoin="round" />
      {/* Silver waist grill */}
      <rect x="44" y="100" width="40" height="16" rx="2.5" fill={`url(#${metalId})`} stroke="#0f172a" strokeWidth="2" />
      <line x1="49" y1="104.5" x2="79" y2="104.5" stroke="#334155" strokeWidth="2" />
      <line x1="49" y1="109.5" x2="79" y2="109.5" stroke="#334155" strokeWidth="2" />

      {/* Gleaming Cyan Cab Windshield Plates */}
      <rect x="30" y="67" width="26" height="22" rx="3" fill="#0ea5e9" stroke="#e0f2fe" strokeWidth="2.2" />
      <rect x="72" y="67" width="26" height="22" rx="3" fill="#0ea5e9" stroke="#e0f2fe" strokeWidth="2.2" />
      <path d="M34 72 L46 72 L36 84 Z M76 72 L88 72 L78 84 Z" fill="#e0f2fe" fillOpacity="0.45" />

      {/* Glowing Golden Matrix of Leadership Chamber in Center Chest! */}
      <polygon
        points="64,66 78,80 64,95 50,80"
        fill="#f59e0b"
        stroke={matrixCharged ? '#ffffff' : '#fef08a'}
        strokeWidth={matrixCharged ? '2.6' : '2'}
        strokeLinejoin="round"
      />
      <circle cx="64" cy="80" r={matrixCharged ? '8.5' : '6.5'} fill={`url(#${matrixId})`} />
      {matrixCharged && (
        <circle cx="64" cy="80" r="14" stroke="#fde047" strokeOpacity="0.85" strokeWidth="2" strokeDasharray="5 4" />
      )}

      {/* Iconic Blue Optimus Prime Helmet, Twin Antennae & Chrome Crest */}
      <polygon points="36,46 30,11 45,27" fill={`url(#${blueId})`} stroke="#0f172a" strokeWidth="2.2" strokeLinejoin="round" />
      <polygon points="92,46 98,11 83,27" fill={`url(#${blueId})`} stroke="#0f172a" strokeWidth="2.2" strokeLinejoin="round" />
      <path
        d="M38 24 L52 12 H76 L90 24 L86 58 L64 64 L42 58 Z"
        fill={`url(#${blueId})`}
        stroke="#0f172a"
        strokeWidth="2.8"
        strokeLinejoin="round"
      />
      {/* Central metallic forehead crest */}
      <polygon points="64,9 70,29 64,33 58,29" fill={`url(#${metalId})`} stroke="#0f172a" strokeWidth="1.6" strokeLinejoin="round" />
      {/* Glowing Sky-Blue Autobot Optics */}
      <polygon points="45,34 59,36.5 56,41.5 46,40" fill="#38bdf8" stroke="#0f172a" strokeWidth="1.2" />
      <polygon points="83,34 69,36.5 72,41.5 82,40" fill="#38bdf8" stroke="#0f172a" strokeWidth="1.2" />
      <circle cx="52" cy="38" r="1.4" fill="#ffffff" />
      <circle cx="76" cy="38" r="1.4" fill="#ffffff" />
      {/* Iconic Sculpted Silver Battle Faceplate */}
      <polygon
        points="46,44 64,40.5 82,44 77,59 64,63 51,59"
        fill={`url(#${metalId})`}
        stroke="#0f172a"
        strokeWidth="2.2"
        strokeLinejoin="round"
      />
      <line x1="64" y1="41" x2="64" y2="62" stroke="#475569" strokeWidth="1.8" />
      <path d="M51 51 L60 53 M77 51 L68 53" stroke="#64748b" strokeWidth="1.4" strokeLinecap="round" />
    </svg>
  );
};

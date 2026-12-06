import React from 'react';

interface SnowflakeSpec {
  id: number;
  leftPct: number;
  sizePx: number;
  opacity: number;
  durationSec: number;
  delaySec: number;
  driftPx: number;
  glyph: boolean;
}

/**
 * 34 deterministic lightweight snowflakes (30–40 particles, pure CSS GPU translate3d,
 * zero requestAnimationFrame loop -> buttery 60 FPS even on 360px mobile screens!).
 */
const SNOWFLAKES: readonly SnowflakeSpec[] = Array.from({ length: 34 }, (_, i) => {
  const hash1 = ((i * 37 + 13) % 97) / 97;
  const hash2 = ((i * 53 + 29) % 89) / 89;
  const hash3 = ((i * 19 + 7) % 83) / 83;
  return {
    id: i,
    leftPct: Math.round((hash1 * 96 + 2) * 10) / 10,
    sizePx: Math.round((2.6 + hash2 * 4.2) * 10) / 10,
    opacity: Math.round((0.28 + hash3 * 0.48) * 100) / 100,
    durationSec: Math.round((9.5 + hash2 * 9.5) * 10) / 10,
    delaySec: Math.round(-(hash3 * 16) * 10) / 10,
    driftPx: Math.round((hash1 - 0.5) * 44),
    glyph: i % 5 === 0,
  };
});

interface WinterEffectsLayerProps {
  enabled: boolean;
}

export const WinterEffectsLayer: React.FC<WinterEffectsLayerProps> = ({ enabled }) => {
  if (!enabled) return null;

  return (
    <div
      data-testid="winter-snowfall-layer"
      aria-hidden="true"
      className="pointer-events-none fixed inset-0 z-0 overflow-hidden"
    >
      {SNOWFLAKES.map((flake) => (
        <span
          key={flake.id}
          className="bb-snowflake"
          style={
            {
              left: `${flake.leftPct}%`,
              width: flake.glyph ? undefined : `${flake.sizePx}px`,
              height: flake.glyph ? undefined : `${flake.sizePx}px`,
              fontSize: flake.glyph ? `${Math.round(flake.sizePx * 2.1)}px` : undefined,
              opacity: flake.opacity,
              animationDuration: `${flake.durationSec}s`,
              animationDelay: `${flake.delaySec}s`,
              '--bb-snow-drift': `${flake.driftPx}px`,
            } as React.CSSProperties
          }
        >
          {flake.glyph ? '❄' : ''}
        </span>
      ))}
    </div>
  );
};

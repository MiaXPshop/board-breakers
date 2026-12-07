import React, { useId, useRef } from 'react';
import { achievementsManager } from '../../stats/achievements';
import { soundEngine } from '../../audio/soundEngine';

const RAPID_CLICK_TARGET = 7;
const RAPID_CLICK_WINDOW_MS = 2800;

type RobloxTriggerListener = () => void;
const robloxTriggerListeners = new Set<RobloxTriggerListener>();

/**
 * Subscribe to the hidden Roblox Error Code 267 easter egg triggered by 7 rapid clicks
 * on any Ineffable Interactive logo placement.
 */
export function subscribeRobloxEasterEgg(listener: RobloxTriggerListener): () => void {
  robloxTriggerListeners.add(listener);
  return () => {
    robloxTriggerListeners.delete(listener);
  };
}

export function triggerRobloxEasterEgg(): void {
  achievementsManager.unlock('roblox_267');
  for (const listener of robloxTriggerListeners) {
    listener();
  }
}

export interface IneffableLogoProps {
  variant?: 'footer' | 'header' | 'compact';
  className?: string;
  testId?: string;
  onEasterEggTrigger?: () => void;
}

/**
 * Minimalist studio mark for Ineffable Interactive:
 * a crisp vertical white "I" rectangle (~1:4.2 proportion), subtle dark outline,
 * and soft down-left drop shadow. 7 rapid clicks trigger the Roblox Error Code 267 easter egg.
 */
export const IneffableLogo: React.FC<IneffableLogoProps> = ({
  variant = 'footer',
  className = '',
  testId = 'ineffable-logo',
  onEasterEggTrigger,
}) => {
  const uid = useId().replace(/:/g, '');
  const shadowFilterId = `ineffable-shadow-${uid}`;
  const sheenGradId = `ineffable-sheen-${uid}`;
  const clickTimestampsRef = useRef<number[]>([]);

  const handleClick = () => {
    soundEngine.unlockAudio();
    const now = Date.now();
    const recent = clickTimestampsRef.current.filter((ts) => now - ts <= RAPID_CLICK_WINDOW_MS);
    recent.push(now);
    clickTimestampsRef.current = recent;

    if (recent.length >= RAPID_CLICK_TARGET) {
      clickTimestampsRef.current = [];
      soundEngine.play('uiClick');
      triggerRobloxEasterEgg();
      onEasterEggTrigger?.();
    }
  };

  const isHeader = variant === 'header';
  const isCompact = variant === 'compact';

  const svgWidth = isHeader ? 20 : isCompact ? 16 : 18;
  const svgHeight = isHeader ? 34 : isCompact ? 28 : 32;

  return (
    <button
      type="button"
      onClick={handleClick}
      data-testid={testId}
      aria-label="Ineffable Interactive"
      className={`group inline-flex items-center gap-2.5 rounded-lg px-2 py-1 text-left transition-opacity hover:opacity-100 active:scale-[0.98] focus:outline-none focus-visible:ring-1 focus-visible:ring-slate-400/60 select-none ${
        isHeader ? 'opacity-95' : 'opacity-80'
      } ${className}`}
    >
      <svg
        width={svgWidth}
        height={svgHeight}
        viewBox="0 0 28 58"
        fill="none"
        xmlns="http://www.w3.org/2000/svg"
        className="shrink-0 overflow-visible"
        aria-hidden="true"
      >
        <defs>
          <filter id={shadowFilterId} x="-40%" y="-20%" width="180%" height="155%">
            <feDropShadow
              dx="-2.2"
              dy="2.8"
              stdDeviation="1.5"
              floodColor="#020617"
              floodOpacity="0.62"
            />
          </filter>
          <linearGradient id={sheenGradId} x1="0%" y1="0%" x2="100%" y2="100%">
            <stop offset="0%" stopColor="#ffffff" />
            <stop offset="72%" stopColor="#f8fafc" />
            <stop offset="100%" stopColor="#e2e8f0" />
          </linearGradient>
        </defs>
        <rect
          x="10"
          y="5"
          width="10.5"
          height="44.5"
          rx="0.9"
          fill={`url(#${sheenGradId})`}
          stroke="#0f172a"
          strokeWidth="1.35"
          filter={`url(#${shadowFilterId})`}
        />
      </svg>

      <span className="flex flex-col leading-none">
        <span
          className={`font-semibold tracking-[0.14em] uppercase text-slate-100 ${
            isHeader ? 'text-[11px] sm:text-xs' : isCompact ? 'text-[10px]' : 'text-[11px]'
          }`}
        >
          Ineffable
        </span>
        <span
          className={`font-medium tracking-[0.22em] uppercase text-slate-400 mt-0.5 ${
            isHeader ? 'text-[8.5px] sm:text-[9px]' : 'text-[8px]'
          }`}
        >
          Interactive
        </span>
      </span>
    </button>
  );
};

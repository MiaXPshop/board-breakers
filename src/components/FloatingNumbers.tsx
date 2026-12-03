import React from 'react';
import { BoardSize, FloatingColor, Pos } from '../engine/types';

export interface FloatingPopup {
  id: string;
  pos: Pos;
  text: string;
  color: FloatingColor;
}

interface FloatingNumbersProps {
  popups: FloatingPopup[];
  boardSize?: BoardSize;
  flipped?: boolean;
}

const COLOR_CLASSES: Record<FloatingColor, string> = {
  red: 'text-rose-400 drop-shadow-[0_0_10px_rgba(244,63,94,0.95)]',
  cyan: 'text-cyan-300 drop-shadow-[0_0_10px_rgba(34,211,238,0.95)]',
  amber: 'text-amber-300 drop-shadow-[0_0_10px_rgba(251,191,36,0.95)]',
  violet: 'text-fuchsia-300 drop-shadow-[0_0_10px_rgba(192,132,252,0.95)]',
  lime: 'text-lime-300 drop-shadow-[0_0_10px_rgba(163,230,53,0.95)]',
  white: 'text-white drop-shadow-[0_0_10px_rgba(255,255,255,0.9)]',
};

export const FloatingNumbers: React.FC<FloatingNumbersProps> = ({
  popups,
  boardSize = 8,
  flipped = false,
}) => {
  const stepPct = 100 / boardSize;
  return (
    <div className="pointer-events-none absolute inset-0 z-40 overflow-visible">
      {popups.map((p) => {
        const visualCol = flipped ? boardSize - 1 - p.pos.col : p.pos.col;
        const visualRow = flipped ? boardSize - 1 - p.pos.row : p.pos.row;
        const leftPct = (visualCol + 0.5) * stepPct;
        const topPct = (visualRow + 0.35) * stepPct;
        return (
          <div
            key={p.id}
            style={{ left: `${leftPct}%`, top: `${topPct}%` }}
            className={`animate-float-damage absolute whitespace-nowrap font-black tracking-wider ${
              boardSize >= 10 ? 'text-xs sm:text-sm' : 'text-sm sm:text-base md:text-lg'
            } ${COLOR_CLASSES[p.color]}`}
          >
            <span className="rounded bg-slate-950/80 px-1.5 py-0.5 ring-1 ring-white/15">
              {p.text}
            </span>
          </div>
        );
      })}
    </div>
  );
};

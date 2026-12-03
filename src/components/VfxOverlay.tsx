import React, { useId } from 'react';
import { BoardSize, Pos } from '../engine/types';

export interface ActiveBeamVfx {
  id: string;
  kind:
    | 'laser'
    | 'harpoon'
    | 'choke'
    | 'gaster'
    | 'wall_laser'
    | 'eye_dash'
    | 'shadow_step'
    | 'silent_slash';
  from: Pos;
  to: Pos;
  width?: number;
}

export interface ActiveBurstVfx {
  id: string;
  kind:
    | 'obsidian'
    | 'revive'
    | 'freeze'
    | 'sandevistan'
    | 'shadow_step'
    | 'silent_slash'
    | 'hit'
    | 'phase2';
  pos: Pos;
}

export interface ActiveAfterimageVfx {
  id: string;
  from: Pos;
  to: Pos;
}

interface VfxOverlayProps {
  beams: ActiveBeamVfx[];
  bursts: ActiveBurstVfx[];
  afterimages: ActiveAfterimageVfx[];
  boardSize?: BoardSize;
  flipped?: boolean;
}

function cellCenter(pos: Pos, boardSize: number, flipped: boolean): { x: number; y: number } {
  const visualCol = flipped ? boardSize - 1 - pos.col : pos.col;
  const visualRow = flipped ? boardSize - 1 - pos.row : pos.row;
  return {
    x: (visualCol + 0.5) * 100,
    y: (visualRow + 0.5) * 100,
  };
}

const SANDEVISTAN_COLORS = ['#22d3ee', '#34d399', '#a3e635', '#facc15', '#f43f8e'];

/**
 * Vector VFX layer positioned exactly over the NxN board (N*100 x N*100 viewBox -> 100 units per square).
 */
export const VfxOverlay: React.FC<VfxOverlayProps> = ({
  beams,
  bursts,
  afterimages,
  boardSize = 8,
  flipped = false,
}) => {
  const glowId = `vfx-glow-${useId().replace(/[^a-zA-Z0-9_-]/g, '_')}`;
  const glowFilter = `url(#${glowId})`;
  const viewDim = boardSize * 100;

  return (
    <svg
      viewBox={`0 0 ${viewDim} ${viewDim}`}
      className="pointer-events-none absolute inset-0 z-30 h-full w-full overflow-visible"
      aria-hidden="true"
    >
      <defs>
        <filter id={glowId} x="-40%" y="-40%" width="180%" height="180%">
          <feGaussianBlur stdDeviation="5" result="blur" />
          <feMerge>
            <feMergeNode in="blur" />
            <feMergeNode in="SourceGraphic" />
          </feMerge>
        </filter>
      </defs>

      {/* Cyberpunk Sandevistan rainbow neon afterimage silhouettes! */}
      {afterimages.map((trail) => {
        const a = cellCenter(trail.from, boardSize, flipped);
        const b = cellCenter(trail.to, boardSize, flipped);
        return (
          <g key={trail.id} filter={glowFilter}>
            {/* Motion speed streak */}
            <line
              x1={a.x}
              y1={a.y}
              x2={b.x}
              y2={b.y}
              stroke="#22d3ee"
              strokeWidth="12"
              strokeOpacity="0.32"
              strokeLinecap="round"
              className="animate-beam-fade"
            />
            {SANDEVISTAN_COLORS.map((color, idx) => {
              const t = idx / (SANDEVISTAN_COLORS.length - 1);
              const x = a.x + (b.x - a.x) * t;
              const y = a.y + (b.y - a.y) * t;
              return (
                <g
                  key={`${trail.id}-g-${idx}`}
                  transform={`translate(${x}, ${y})`}
                  style={{ animationDelay: `${idx * 42}ms` }}
                  className="animate-afterimage"
                >
                  {/* Stylized silhouette of David in Edgerunners jacket + spine */}
                  <circle r="30" fill={color} fillOpacity="0.22" stroke={color} strokeWidth="2.8" />
                  <path
                    d="M-16 20 L-12 -4 L0 -12 L12 -4 L16 20 Z"
                    fill={color}
                    fillOpacity="0.58"
                  />
                  <circle cx="0" cy="-14" r="9" fill={color} fillOpacity="0.72" />
                  <line
                    x1="12"
                    y1="-14"
                    x2="12"
                    y2="14"
                    stroke="#ffffff"
                    strokeWidth="3"
                    strokeDasharray="4 3"
                  />
                </g>
              );
            })}
          </g>
        );
      })}

      {/* Beams: Superman Laser, Scorpion Harpoon, Vader Choke, Wall Lasers, Eye Dash, Gaster Blasters */}
      {beams.map((beam) => {
        const a = cellCenter(beam.from, boardSize, flipped);
        const b = cellCenter(beam.to, boardSize, flipped);

        if (beam.kind === 'laser') {
          return (
            <g key={beam.id} className="animate-beam-fade" filter={glowFilter}>
              <line x1={a.x} y1={a.y} x2={b.x} y2={b.y} stroke="#ef4444" strokeWidth="22" strokeOpacity="0.45" strokeLinecap="round" />
              <line x1={a.x} y1={a.y} x2={b.x} y2={b.y} stroke="#ff2e4c" strokeWidth="10" strokeLinecap="round" />
              <line x1={a.x} y1={a.y} x2={b.x} y2={b.y} stroke="#ffffff" strokeWidth="3.5" strokeLinecap="round" />
              <circle cx={b.x} cy={b.y} r="28" fill="#ef4444" fillOpacity="0.55" />
            </g>
          );
        }

        if (beam.kind === 'harpoon') {
          return (
            <g key={beam.id} className="animate-beam-fade" filter={glowFilter}>
              <line
                x1={a.x}
                y1={a.y}
                x2={b.x}
                y2={b.y}
                stroke="#f59e0b"
                strokeWidth="9"
                strokeDasharray="14 9"
                strokeLinecap="round"
              />
              <line
                x1={a.x}
                y1={a.y}
                x2={b.x}
                y2={b.y}
                stroke="#fef08a"
                strokeWidth="3"
                strokeDasharray="14 9"
              />
              <circle cx={b.x} cy={b.y} r="18" fill="#f97316" fillOpacity="0.7" />
            </g>
          );
        }

        if (beam.kind === 'choke') {
          return (
            <g key={beam.id} className="animate-beam-fade" filter={glowFilter}>
              <line x1={a.x} y1={a.y} x2={b.x} y2={b.y} stroke="#a855f7" strokeWidth="14" strokeOpacity="0.45" strokeDasharray="10 10" />
              <line x1={a.x} y1={a.y} x2={b.x} y2={b.y} stroke="#f43f8e" strokeWidth="5" strokeLinecap="round" />
              <circle cx={b.x} cy={b.y} r="34" fill="none" stroke="#c084fc" strokeWidth="6" strokeDasharray="12 6" />
            </g>
          );
        }

        if (beam.kind === 'gaster') {
          return (
            <g key={beam.id} className="animate-beam-fade" filter={glowFilter}>
              <line x1={a.x} y1={a.y} x2={b.x} y2={b.y} stroke="#22d3ee" strokeWidth="54" strokeOpacity="0.4" strokeLinecap="square" />
              <line x1={a.x} y1={a.y} x2={b.x} y2={b.y} stroke="#38bdf8" strokeWidth="26" strokeOpacity="0.85" />
              <line x1={a.x} y1={a.y} x2={b.x} y2={b.y} stroke="#ffffff" strokeWidth="10" />
            </g>
          );
        }

        if (beam.kind === 'wall_laser') {
          return (
            <g key={beam.id} className="animate-beam-fade" filter={glowFilter}>
              <line x1={a.x} y1={a.y} x2={b.x} y2={b.y} stroke="#f97316" strokeWidth="18" strokeOpacity="0.45" strokeLinecap="round" />
              <line x1={a.x} y1={a.y} x2={b.x} y2={b.y} stroke="#ef4444" strokeWidth="8" strokeLinecap="round" />
              <line x1={a.x} y1={a.y} x2={b.x} y2={b.y} stroke="#fef08a" strokeWidth="3" strokeLinecap="round" />
              <circle cx={b.x} cy={b.y} r="26" fill="#f97316" fillOpacity="0.55" />
            </g>
          );
        }

        if (beam.kind === 'shadow_step') {
          // Dark smoky shadow blink trail + flickering mist wisps
          const mx = (a.x + b.x) / 2;
          const my = (a.y + b.y) / 2;
          return (
            <g key={beam.id} className="animate-beam-fade" filter={glowFilter}>
              <line
                x1={a.x}
                y1={a.y}
                x2={b.x}
                y2={b.y}
                stroke="#312e81"
                strokeWidth="30"
                strokeOpacity="0.45"
                strokeLinecap="round"
              />
              <line
                x1={a.x}
                y1={a.y}
                x2={b.x}
                y2={b.y}
                stroke="#8b5cf6"
                strokeWidth="9"
                strokeDasharray="16 10"
                strokeLinecap="round"
              />
              <circle cx={mx} cy={my} r="22" fill="#1e1b4b" fillOpacity="0.55" stroke="#a78bfa" strokeWidth="3" />
            </g>
          );
        }

        if (beam.kind === 'silent_slash') {
          // Razor crimson crescent slash across target tile!
          const dx = b.x - a.x;
          const dy = b.y - a.y;
          const len = Math.hypot(dx, dy) || 1;
          const px = (-dy / len) * 38;
          const py = (dx / len) * 38;
          const qx = b.x + (dx / len) * 24;
          const qy = b.y + (dy / len) * 24;
          const pathD = `M ${b.x - px} ${b.y - py} Q ${qx} ${qy} ${b.x + px} ${b.y + py}`;
          return (
            <g key={beam.id} className="animate-beam-fade" filter={glowFilter}>
              <path d={pathD} fill="none" stroke="#991b1b" strokeWidth="20" strokeOpacity="0.55" strokeLinecap="round" />
              <path d={pathD} fill="none" stroke="#ef4444" strokeWidth="9" strokeLinecap="round" />
              <path d={pathD} fill="none" stroke="#fef2f2" strokeWidth="3" strokeLinecap="round" />
            </g>
          );
        }

        // eye_dash
        return (
          <g key={beam.id} className="animate-beam-fade" filter={glowFilter}>
            <line x1={a.x} y1={a.y} x2={b.x} y2={b.y} stroke="#dc2626" strokeWidth="110" strokeOpacity="0.32" strokeLinecap="round" />
            <line x1={a.x} y1={a.y} x2={b.x} y2={b.y} stroke="#ef4444" strokeWidth="42" strokeOpacity="0.55" strokeLinecap="round" />
          </g>
        );
      })}

      {/* Impact / status ring bursts */}
      {bursts.map((burst) => {
        const c = cellCenter(burst.pos, boardSize, flipped);
        const palette: Record<ActiveBurstVfx['kind'], { stroke: string; fill: string }> = {
          obsidian: { stroke: '#c084fc', fill: '#7e22ce' },
          revive: { stroke: '#fbbf24', fill: '#f59e0b' },
          freeze: { stroke: '#38bdf8', fill: '#7c3aed' },
          sandevistan: { stroke: '#84cc16', fill: '#22d3ee' },
          shadow_step: { stroke: '#a78bfa', fill: '#1e1b4b' },
          silent_slash: { stroke: '#ff2e4c', fill: '#7f1d1d' },
          hit: { stroke: '#fb7185', fill: '#ef4444' },
          phase2: { stroke: '#ef4444', fill: '#dc2626' },
        };
        const col = palette[burst.kind];
        return (
          <g key={burst.id} transform={`translate(${c.x}, ${c.y})`} filter={glowFilter}>
            <circle
              r={burst.kind === 'phase2' ? 68 : burst.kind === 'shadow_step' ? 44 : 38}
              fill={col.fill}
              fillOpacity={burst.kind === 'shadow_step' ? 0.55 : 0.28}
              stroke={col.stroke}
              strokeWidth="6"
              strokeDasharray={burst.kind === 'shadow_step' ? '12 8' : undefined}
              className="animate-pulse-ring"
            />
            {burst.kind === 'silent_slash' && (
              <g className="animate-beam-fade">
                <line x1="-30" y1="-30" x2="30" y2="30" stroke="#ef4444" strokeWidth="7" strokeLinecap="round" />
                <line x1="-26" y1="-26" x2="26" y2="26" stroke="#ffffff" strokeWidth="2.5" strokeLinecap="round" />
              </g>
            )}
          </g>
        );
      })}
    </svg>
  );
};

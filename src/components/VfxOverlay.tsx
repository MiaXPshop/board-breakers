import React, { useId } from 'react';
import { BoardSize, Pos, VfxBeamKind, VfxBurstKind } from '../engine/types';

export interface ActiveBeamVfx {
  id: string;
  kind: VfxBeamKind;
  from: Pos;
  to: Pos;
  width?: number;
}

export type UiVfxBurstKind = VfxBurstKind | 'winter_capture';

export interface ActiveBurstVfx {
  id: string;
  kind: UiVfxBurstKind;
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
  winterMode?: boolean;
  holidayMode?: boolean;
}

function cellCenter(pos: Pos, boardSize: number, flipped: boolean): { x: number; y: number } {
  const visualCol = flipped ? boardSize - 1 - pos.col : pos.col;
  const visualRow = flipped ? boardSize - 1 - pos.row : pos.row;
  return {
    x: (visualCol + 0.5) * 100,
    y: (visualRow + 0.5) * 100,
  };
}

function buildZigzagPoints(
  a: { x: number; y: number },
  b: { x: number; y: number },
  segments = 6,
  amplitude = 18
): string {
  const dx = b.x - a.x;
  const dy = b.y - a.y;
  const len = Math.hypot(dx, dy) || 1;
  const nx = -dy / len;
  const ny = dx / len;
  const pts: string[] = [`${a.x},${a.y}`];
  for (let i = 1; i < segments; i++) {
    const t = i / segments;
    const sign = i % 2 === 0 ? -1 : 1;
    const jitter = sign * amplitude * (0.7 + ((i * 7) % 5) * 0.12);
    const px = a.x + dx * t + nx * jitter;
    const py = a.y + dy * t + ny * jitter;
    pts.push(`${px.toFixed(1)},${py.toFixed(1)}`);
  }
  pts.push(`${b.x},${b.y}`);
  return pts.join(' ');
}

const SANDEVISTAN_COLORS = ['#22d3ee', '#34d399', '#a3e635', '#facc15', '#f43f8e'];

/**
 * Vector VFX layer positioned exactly over the NxN board (N*100 x N*100 viewBox -> 100 units per square).
 * Covers all 24 VfxBeamKind + 25 VfxBurstKind effects for Crossover, TF2, Madness Combat, Neutral Corpse & 14 Random Events.
 */
export const VfxOverlay: React.FC<VfxOverlayProps> = ({
  beams,
  bursts,
  afterimages,
  boardSize = 8,
  flipped = false,
  winterMode = false,
  holidayMode = false,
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

      {/* Cyberpunk Sandevistan rainbow neon afterimage silhouettes */}
      {afterimages.map((trail) => {
        const a = cellCenter(trail.from, boardSize, flipped);
        const b = cellCenter(trail.to, boardSize, flipped);
        return (
          <g key={trail.id} filter={glowFilter}>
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

      {/* All 24 Beam / Projectile / Slash / Wave VFX */}
      {beams.map((beam) => {
        const a = cellCenter(beam.from, boardSize, flipped);
        const b = cellCenter(beam.to, boardSize, flipped);
        const dx = b.x - a.x;
        const dy = b.y - a.y;
        const len = Math.hypot(dx, dy) || 1;
        const nx = -dy / len;
        const ny = dx / len;
        const mx = (a.x + b.x) / 2;
        const my = (a.y + b.y) / 2;

        switch (beam.kind) {
          case 'laser':
            return (
              <g key={beam.id} className="animate-beam-fade" filter={glowFilter}>
                <line x1={a.x} y1={a.y} x2={b.x} y2={b.y} stroke="#ef4444" strokeWidth="22" strokeOpacity="0.45" strokeLinecap="round" />
                <line x1={a.x} y1={a.y} x2={b.x} y2={b.y} stroke="#ff2e4c" strokeWidth="10" strokeLinecap="round" />
                <line x1={a.x} y1={a.y} x2={b.x} y2={b.y} stroke="#ffffff" strokeWidth="3.5" strokeLinecap="round" />
                <circle cx={b.x} cy={b.y} r="28" fill="#ef4444" fillOpacity="0.55" />
              </g>
            );

          case 'harpoon':
            return (
              <g key={beam.id} className="animate-beam-fade" filter={glowFilter}>
                <line x1={a.x} y1={a.y} x2={b.x} y2={b.y} stroke="#f59e0b" strokeWidth="9" strokeDasharray="14 9" strokeLinecap="round" />
                <line x1={a.x} y1={a.y} x2={b.x} y2={b.y} stroke="#fef08a" strokeWidth="3" strokeDasharray="14 9" />
                <circle cx={b.x} cy={b.y} r="18" fill="#f97316" fillOpacity="0.7" />
              </g>
            );

          case 'choke':
            return (
              <g key={beam.id} className="animate-beam-fade" filter={glowFilter}>
                <line x1={a.x} y1={a.y} x2={b.x} y2={b.y} stroke="#a855f7" strokeWidth="14" strokeOpacity="0.45" strokeDasharray="10 10" />
                <line x1={a.x} y1={a.y} x2={b.x} y2={b.y} stroke="#f43f8e" strokeWidth="5" strokeLinecap="round" />
                <circle cx={b.x} cy={b.y} r="34" fill="none" stroke="#c084fc" strokeWidth="6" strokeDasharray="12 6" />
              </g>
            );

          case 'gaster':
            return (
              <g key={beam.id} className="animate-beam-fade" filter={glowFilter}>
                <line x1={a.x} y1={a.y} x2={b.x} y2={b.y} stroke="#22d3ee" strokeWidth="54" strokeOpacity="0.4" strokeLinecap="square" />
                <line x1={a.x} y1={a.y} x2={b.x} y2={b.y} stroke="#38bdf8" strokeWidth="26" strokeOpacity="0.85" />
                <line x1={a.x} y1={a.y} x2={b.x} y2={b.y} stroke="#ffffff" strokeWidth="10" />
              </g>
            );

          case 'wall_laser':
            return (
              <g key={beam.id} className="animate-beam-fade" filter={glowFilter}>
                <line x1={a.x} y1={a.y} x2={b.x} y2={b.y} stroke="#f97316" strokeWidth="18" strokeOpacity="0.45" strokeLinecap="round" />
                <line x1={a.x} y1={a.y} x2={b.x} y2={b.y} stroke="#ef4444" strokeWidth="8" strokeLinecap="round" />
                <line x1={a.x} y1={a.y} x2={b.x} y2={b.y} stroke="#fef08a" strokeWidth="3" strokeLinecap="round" />
                <circle cx={b.x} cy={b.y} r="26" fill="#f97316" fillOpacity="0.55" />
              </g>
            );

          case 'shadow_step':
            return (
              <g key={beam.id} className="animate-beam-fade" filter={glowFilter}>
                <line x1={a.x} y1={a.y} x2={b.x} y2={b.y} stroke="#312e81" strokeWidth="30" strokeOpacity="0.45" strokeLinecap="round" />
                <line x1={a.x} y1={a.y} x2={b.x} y2={b.y} stroke="#8b5cf6" strokeWidth="9" strokeDasharray="16 10" strokeLinecap="round" />
                <circle cx={mx} cy={my} r="22" fill="#1e1b4b" fillOpacity="0.55" stroke="#a78bfa" strokeWidth="3" />
              </g>
            );

          case 'silent_slash': {
            const px = nx * 38;
            const py = ny * 38;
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

          case 'frost_cone': {
            const p1x = b.x + nx * 34;
            const p1y = b.y + ny * 34;
            const p2x = b.x - nx * 34;
            const p2y = b.y - ny * 34;
            return (
              <g key={beam.id} className="animate-beam-fade" filter={glowFilter}>
                <polygon
                  points={`${a.x},${a.y} ${p1x},${p1y} ${p2x},${p2y}`}
                  fill="#38bdf8"
                  fillOpacity="0.34"
                  stroke="#bae6fd"
                  strokeWidth="4"
                  strokeLinejoin="round"
                />
                <line x1={a.x} y1={a.y} x2={b.x} y2={b.y} stroke="#e0f2fe" strokeWidth="6" strokeDasharray="10 8" strokeLinecap="round" />
                <circle cx={mx} cy={my} r="10" fill="#ffffff" fillOpacity="0.7" />
                <circle cx={b.x} cy={b.y} r="26" fill="#7dd3fc" fillOpacity="0.45" />
              </g>
            );
          }

          case 'fire_trail':
            return (
              <g key={beam.id} className="animate-beam-fade" filter={glowFilter}>
                <line x1={a.x} y1={a.y} x2={b.x} y2={b.y} stroke="#ea580c" strokeWidth="28" strokeOpacity="0.45" strokeLinecap="round" />
                <line x1={a.x} y1={a.y} x2={b.x} y2={b.y} stroke="#f97316" strokeWidth="14" strokeDasharray="18 8" strokeLinecap="round" />
                <line x1={a.x} y1={a.y} x2={b.x} y2={b.y} stroke="#fde047" strokeWidth="5" strokeLinecap="round" />
                <circle cx={mx} cy={my} r="18" fill="#fb923c" fillOpacity="0.6" />
              </g>
            );

          case 'saber_throw':
            return (
              <g key={beam.id} className="animate-beam-fade" filter={glowFilter}>
                <line x1={a.x} y1={a.y} x2={b.x} y2={b.y} stroke="#ef4444" strokeWidth="10" strokeOpacity="0.35" strokeDasharray="12 10" strokeLinecap="round" />
                <g transform={`translate(${b.x}, ${b.y})`}>
                  <g className="animate-spin-blade">
                    <line x1="-38" y1="0" x2="38" y2="0" stroke="#ef4444" strokeWidth="14" strokeOpacity="0.55" strokeLinecap="round" />
                    <line x1="-36" y1="0" x2="36" y2="0" stroke="#ffffff" strokeWidth="5" strokeLinecap="round" />
                    <rect x="-8" y="-4" width="16" height="8" rx="2" fill="#1e293b" stroke="#94a3b8" strokeWidth="2" />
                    <circle r="34" fill="none" stroke="#f87171" strokeWidth="3" strokeDasharray="14 10" strokeOpacity="0.7" />
                  </g>
                </g>
              </g>
            );

          case 'arm_cannon':
            return (
              <g key={beam.id} className="animate-beam-fade" filter={glowFilter}>
                <line x1={a.x} y1={a.y} x2={b.x} y2={b.y} stroke="#22d3ee" strokeWidth="16" strokeOpacity="0.4" strokeLinecap="round" />
                <line x1={a.x} y1={a.y} x2={b.x} y2={b.y} stroke="#facc15" strokeWidth="7" strokeLinecap="round" />
                <line x1={a.x} y1={a.y} x2={b.x} y2={b.y} stroke="#ffffff" strokeWidth="2.5" strokeLinecap="round" />
                <circle cx={a.x} cy={a.y} r="18" fill="none" stroke="#22d3ee" strokeWidth="4" />
                <circle cx={b.x} cy={b.y} r="24" fill="#facc15" fillOpacity="0.55" stroke="#22d3ee" strokeWidth="4" />
              </g>
            );

          case 'speed_dash':
            return (
              <g key={beam.id} className="animate-beam-fade" filter={glowFilter}>
                <line x1={a.x} y1={a.y} x2={b.x} y2={b.y} stroke="#38bdf8" strokeWidth="14" strokeOpacity="0.4" strokeLinecap="round" />
                <line x1={a.x + nx * 16} y1={a.y + ny * 16} x2={b.x + nx * 12} y2={b.y + ny * 12} stroke="#e0f2fe" strokeWidth="4" strokeDasharray="16 10" strokeLinecap="round" />
                <line x1={a.x - nx * 16} y1={a.y - ny * 16} x2={b.x - nx * 12} y2={b.y - ny * 12} stroke="#7dd3fc" strokeWidth="4" strokeDasharray="16 10" strokeLinecap="round" />
              </g>
            );

          case 'backstab_slash':
            return (
              <g key={beam.id} className="animate-beam-fade" filter={glowFilter}>
                <line x1={a.x} y1={a.y} x2={b.x} y2={b.y} stroke="#6366f1" strokeWidth="8" strokeOpacity="0.4" strokeDasharray="8 8" />
                <g transform={`translate(${b.x}, ${b.y})`}>
                  <line x1="-30" y1="-30" x2="30" y2="30" stroke="#e11d48" strokeWidth="10" strokeLinecap="round" />
                  <line x1="30" y1="-30" x2="-30" y2="30" stroke="#818cf8" strokeWidth="8" strokeLinecap="round" />
                  <line x1="-26" y1="-26" x2="26" y2="26" stroke="#ffffff" strokeWidth="3" strokeLinecap="round" />
                  <line x1="26" y1="-26" x2="-26" y2="26" stroke="#ffffff" strokeWidth="2.5" strokeLinecap="round" />
                </g>
              </g>
            );

          case 'turret_tracer':
            return (
              <g key={beam.id} className="animate-beam-fade" filter={glowFilter}>
                <line x1={a.x} y1={a.y} x2={b.x} y2={b.y} stroke="#f59e0b" strokeWidth="8" strokeDasharray="16 14" strokeLinecap="round" />
                <line x1={a.x} y1={a.y} x2={b.x} y2={b.y} stroke="#fef08a" strokeWidth="3" strokeDasharray="16 14" strokeLinecap="round" />
                <circle cx={a.x} cy={a.y} r="14" fill="#fbbf24" fillOpacity="0.75" />
                <circle cx={b.x} cy={b.y} r="16" fill="#f97316" fillOpacity="0.7" />
              </g>
            );

          case 'sniper_shot':
            return (
              <g key={beam.id} className="animate-beam-fade" filter={glowFilter}>
                <line x1={a.x} y1={a.y} x2={b.x} y2={b.y} stroke="#dc2626" strokeWidth="9" strokeOpacity="0.4" strokeLinecap="round" />
                <line x1={a.x} y1={a.y} x2={b.x} y2={b.y} stroke="#fef08a" strokeWidth="3.5" strokeLinecap="round" />
                <g transform={`translate(${b.x}, ${b.y})`}>
                  <circle r="24" fill="none" stroke="#ef4444" strokeWidth="4" />
                  <line x1="-30" y1="0" x2="30" y2="0" stroke="#ef4444" strokeWidth="3" />
                  <line x1="0" y1="-30" x2="0" y2="30" stroke="#ef4444" strokeWidth="3" />
                  <circle r="6" fill="#fef08a" />
                </g>
              </g>
            );

          case 'minigun_burst':
            return (
              <g key={beam.id} className="animate-beam-fade" filter={glowFilter}>
                {[-14, 0, 14].map((offset, idx) => (
                  <g key={idx}>
                    <line
                      x1={a.x + nx * offset}
                      y1={a.y + ny * offset}
                      x2={b.x + nx * offset}
                      y2={b.y + ny * offset}
                      stroke="#f59e0b"
                      strokeWidth="7"
                      strokeDasharray={idx === 1 ? '18 10' : '12 14'}
                      strokeLinecap="round"
                    />
                    <line
                      x1={a.x + nx * offset}
                      y1={a.y + ny * offset}
                      x2={b.x + nx * offset}
                      y2={b.y + ny * offset}
                      stroke="#fef9c3"
                      strokeWidth="2.5"
                      strokeDasharray={idx === 1 ? '18 10' : '12 14'}
                    />
                  </g>
                ))}
                <circle cx={a.x} cy={a.y} r="22" fill="#f97316" fillOpacity="0.65" />
                <circle cx={b.x} cy={b.y} r="24" fill="#fbbf24" fillOpacity="0.55" />
              </g>
            );

          case 'medic_beam':
            return (
              <g key={beam.id} className="animate-beam-fade" filter={glowFilter}>
                <line x1={a.x} y1={a.y} x2={b.x} y2={b.y} stroke="#10b981" strokeWidth="20" strokeOpacity="0.38" strokeLinecap="round" />
                <line x1={a.x} y1={a.y} x2={b.x} y2={b.y} stroke="#34d399" strokeWidth="9" strokeDasharray="16 8" strokeLinecap="round" />
                <line x1={a.x} y1={a.y} x2={b.x} y2={b.y} stroke="#fef08a" strokeWidth="3.5" strokeLinecap="round" />
                <circle cx={b.x} cy={b.y} r="26" fill="#34d399" fillOpacity="0.4" stroke="#a7f3d0" strokeWidth="3" />
              </g>
            );

          case 'chain_lightning': {
            const pts = buildZigzagPoints(a, b, 7, 20);
            return (
              <g key={beam.id} className="animate-lightning" filter={glowFilter}>
                <polyline points={pts} fill="none" stroke="#06b6d4" strokeWidth="18" strokeOpacity="0.45" strokeLinejoin="round" strokeLinecap="round" />
                <polyline points={pts} fill="none" stroke="#38bdf8" strokeWidth="8" strokeLinejoin="round" strokeLinecap="round" />
                <polyline points={pts} fill="none" stroke="#ffffff" strokeWidth="3" strokeLinejoin="round" strokeLinecap="round" />
                <circle cx={b.x} cy={b.y} r="22" fill="#67e8f9" fillOpacity="0.6" />
              </g>
            );
          }

          case 'dark_tether':
            return (
              <g key={beam.id} className="animate-beam-fade" filter={glowFilter}>
                <line x1={a.x} y1={a.y} x2={b.x} y2={b.y} stroke="#0f172a" strokeWidth="22" strokeOpacity="0.72" strokeLinecap="round" />
                <line x1={a.x} y1={a.y} x2={b.x} y2={b.y} stroke="#dc2626" strokeWidth="7" strokeDasharray="14 8" strokeLinecap="round" />
                <circle cx={b.x} cy={b.y} r="30" fill="#09090b" fillOpacity="0.55" stroke="#ef4444" strokeWidth="5" />
              </g>
            );

          case 'hypnosis_wave':
            return (
              <g key={beam.id} className="animate-beam-fade" filter={glowFilter}>
                <line x1={a.x} y1={a.y} x2={b.x} y2={b.y} stroke="#a855f7" strokeWidth="12" strokeOpacity="0.35" strokeDasharray="8 12" />
                {[0.3, 0.65, 1].map((t, idx) => (
                  <circle
                    key={idx}
                    cx={a.x + dx * t}
                    cy={a.y + dy * t}
                    r={14 + idx * 10}
                    fill="none"
                    stroke={idx % 2 === 0 ? '#e879f9' : '#c084fc'}
                    strokeWidth="4.5"
                    strokeDasharray="10 6"
                  />
                ))}
              </g>
            );

          case 'web_strand':
            return (
              <g key={beam.id} className="animate-beam-fade">
                <line x1={a.x} y1={a.y} x2={b.x} y2={b.y} stroke="#e2e8f0" strokeWidth="5" strokeOpacity="0.85" />
                <line x1={a.x + nx * 10} y1={a.y + ny * 10} x2={b.x - nx * 10} y2={b.y - ny * 10} stroke="#cbd5e1" strokeWidth="2.5" strokeOpacity="0.7" />
                <line x1={a.x - nx * 10} y1={a.y - ny * 10} x2={b.x + nx * 10} y2={b.y + ny * 10} stroke="#cbd5e1" strokeWidth="2.5" strokeOpacity="0.7" />
                <circle cx={b.x} cy={b.y} r="24" fill="none" stroke="#f8fafc" strokeWidth="3" strokeDasharray="6 5" />
              </g>
            );

          case 'flood_wave':
            return (
              <g key={beam.id} className="animate-beam-fade" filter={glowFilter}>
                <line x1={a.x} y1={a.y} x2={b.x} y2={b.y} stroke="#0284c7" strokeWidth="68" strokeOpacity="0.42" strokeLinecap="round" />
                <line x1={a.x} y1={a.y} x2={b.x} y2={b.y} stroke="#38bdf8" strokeWidth="28" strokeOpacity="0.65" strokeDasharray="24 14" strokeLinecap="round" />
                <line x1={a.x} y1={a.y} x2={b.x} y2={b.y} stroke="#e0f2fe" strokeWidth="8" strokeDasharray="14 18" strokeLinecap="round" />
              </g>
            );

          case 'corpse_lunge':
            return (
              <g key={beam.id} className="animate-beam-fade" filter={glowFilter}>
                <line x1={a.x} y1={a.y} x2={b.x} y2={b.y} stroke="#b45309" strokeWidth="18" strokeOpacity="0.48" strokeLinecap="round" />
                <line x1={a.x + nx * 10} y1={a.y + ny * 10} x2={b.x + nx * 8} y2={b.y + ny * 8} stroke="#fbbf24" strokeWidth="5" strokeLinecap="round" />
                <line x1={a.x - nx * 10} y1={a.y - ny * 10} x2={b.x - nx * 8} y2={b.y - ny * 8} stroke="#ef4444" strokeWidth="5" strokeLinecap="round" />
              </g>
            );

          case 'ora_rush':
            return (
              <g key={beam.id} className="animate-beam-fade" filter={glowFilter}>
                <line x1={a.x} y1={a.y} x2={b.x} y2={b.y} stroke="#7e22ce" strokeWidth="26" strokeOpacity="0.45" strokeLinecap="round" />
                <line x1={a.x + nx * 16} y1={a.y + ny * 16} x2={b.x + nx * 14} y2={b.y + ny * 14} stroke="#c084fc" strokeWidth="8" strokeDasharray="16 10" strokeLinecap="round" />
                <line x1={a.x - nx * 16} y1={a.y - ny * 16} x2={b.x - nx * 14} y2={b.y - ny * 14} stroke="#e879f9" strokeWidth="8" strokeDasharray="14 12" strokeLinecap="round" />
                <line x1={a.x} y1={a.y} x2={b.x} y2={b.y} stroke="#facc15" strokeWidth="6" strokeLinecap="round" />
                <circle cx={b.x} cy={b.y} r="32" fill="#a855f7" fillOpacity="0.45" stroke="#facc15" strokeWidth="4" />
                <polygon
                  points={`${b.x},${b.y - 24} ${b.x + 8},${b.y - 8} ${b.x + 24},${b.y} ${b.x + 8},${b.y + 8} ${b.x},${b.y + 24} ${b.x - 8},${b.y + 8} ${b.x - 24},${b.y} ${b.x - 8},${b.y - 8}`}
                  fill="#fef08a"
                  fillOpacity="0.88"
                />
              </g>
            );

          case 'blaster_bolt':
            return (
              <g key={beam.id} className="animate-beam-fade" filter={glowFilter}>
                <line x1={a.x} y1={a.y} x2={b.x} y2={b.y} stroke="#ef4444" strokeWidth="16" strokeOpacity="0.45" strokeLinecap="round" />
                <line x1={a.x} y1={a.y} x2={b.x} y2={b.y} stroke="#fca5a5" strokeWidth="6" strokeDasharray="24 14" strokeLinecap="round" />
                <circle cx={b.x} cy={b.y} r="20" fill="#ef4444" fillOpacity="0.55" />
              </g>
            );

          case 'force_push':
            return (
              <g key={beam.id} className="animate-beam-fade" filter={glowFilter}>
                <line x1={a.x} y1={a.y} x2={b.x} y2={b.y} stroke="#38bdf8" strokeWidth="36" strokeOpacity="0.32" strokeLinecap="round" />
                <line x1={a.x} y1={a.y} x2={b.x} y2={b.y} stroke="#bae6fd" strokeWidth="10" strokeDasharray="16 14" strokeLinecap="round" />
                <circle cx={b.x} cy={b.y} r="32" fill="none" stroke="#7dd3fc" strokeWidth="5" />
              </g>
            );

          case 'force_lightning': {
            const pts = buildZigzagPoints(a, b, 7, 22);
            return (
              <g key={beam.id} className="animate-beam-fade" filter={glowFilter}>
                <polyline points={pts} fill="none" stroke="#7c3aed" strokeWidth="18" strokeOpacity="0.45" strokeLinejoin="round" />
                <polyline points={pts} fill="none" stroke="#38bdf8" strokeWidth="8" strokeLinejoin="round" />
                <polyline points={pts} fill="none" stroke="#ffffff" strokeWidth="3" strokeLinejoin="round" />
              </g>
            );
          }

          case 'matrix_beam':
            return (
              <g key={beam.id} className="animate-beam-fade" filter={glowFilter}>
                <line x1={a.x} y1={a.y} x2={b.x} y2={b.y} stroke="#f59e0b" strokeWidth="42" strokeOpacity="0.45" strokeLinecap="round" />
                <line x1={a.x} y1={a.y} x2={b.x} y2={b.y} stroke="#38bdf8" strokeWidth="22" strokeLinecap="round" />
                <line x1={a.x} y1={a.y} x2={b.x} y2={b.y} stroke="#ffffff" strokeWidth="8" strokeLinecap="round" />
              </g>
            );

          case 'unibeam':
          case 'mjolnir_throw':
          case 'orbital_beam':
          case 'sonic_wave':
          case 'fusion_cannon':
          case 'atomic_breath':
          case 'core_beam': {
            const outer =
              beam.kind === 'unibeam' || beam.kind === 'atomic_breath'
                ? '#38bdf8'
                : beam.kind === 'mjolnir_throw' || beam.kind === 'core_beam'
                  ? '#2563eb'
                  : beam.kind === 'orbital_beam'
                    ? '#a855f7'
                    : beam.kind === 'sonic_wave'
                      ? '#0ea5e9'
                      : '#d946ef';
            const inner =
              beam.kind === 'fusion_cannon' ? '#f43f5e' : '#e0f2fe';
            return (
              <g key={beam.id} className="animate-beam-fade" filter={glowFilter}>
                <line x1={a.x} y1={a.y} x2={b.x} y2={b.y} stroke={outer} strokeWidth="26" strokeOpacity="0.48" strokeLinecap="round" />
                <line x1={a.x} y1={a.y} x2={b.x} y2={b.y} stroke={inner} strokeWidth="9" strokeLinecap="round" />
                <circle cx={b.x} cy={b.y} r="28" fill={outer} fillOpacity="0.45" />
              </g>
            );
          }

          case 'glaive_slash':
            return (
              <g key={beam.id} className="animate-beam-fade" filter={glowFilter}>
                <line x1={a.x} y1={a.y} x2={b.x} y2={b.y} stroke="#ca8a04" strokeWidth="18" strokeOpacity="0.45" strokeLinecap="round" />
                <line x1={a.x} y1={a.y} x2={b.x} y2={b.y} stroke="#fde047" strokeWidth="6" strokeLinecap="round" />
                <circle cx={b.x} cy={b.y} r="26" fill="#facc15" fillOpacity="0.38" />
              </g>
            );

          case 'energy_spear':
            return (
              <g key={beam.id} className="animate-beam-fade" filter={glowFilter}>
                <line x1={a.x} y1={a.y} x2={b.x} y2={b.y} stroke="#06b6d4" strokeWidth="16" strokeOpacity="0.45" strokeLinecap="round" />
                <line x1={a.x} y1={a.y} x2={b.x} y2={b.y} stroke="#e0f2fe" strokeWidth="5" strokeLinecap="round" />
                <circle cx={b.x} cy={b.y} r="22" fill="#22d3ee" fillOpacity="0.5" />
              </g>
            );

          case 'chain_pull':
            return (
              <g key={beam.id} className="animate-beam-fade" filter={glowFilter}>
                <line x1={a.x} y1={a.y} x2={b.x} y2={b.y} stroke="#d97706" strokeWidth="11" strokeDasharray="12 8" strokeLinecap="round" />
                <line x1={a.x} y1={a.y} x2={b.x} y2={b.y} stroke="#fef08a" strokeWidth="4" strokeDasharray="12 8" />
                <circle cx={b.x} cy={b.y} r="22" fill="#f59e0b" fillOpacity="0.5" />
              </g>
            );

          case 'eye_dash':
          default:
            return (
              <g key={beam.id} className="animate-beam-fade" filter={glowFilter}>
                <line x1={a.x} y1={a.y} x2={b.x} y2={b.y} stroke="#dc2626" strokeWidth="110" strokeOpacity="0.32" strokeLinecap="round" />
                <line x1={a.x} y1={a.y} x2={b.x} y2={b.y} stroke="#ef4444" strokeWidth="42" strokeOpacity="0.55" strokeLinecap="round" />
              </g>
            );
        }
      })}

      {/* All 25 Impact / Status / Zone / Event Bursts */}
      {bursts.map((burst) => {
        const c = cellCenter(burst.pos, boardSize, flipped);

        switch (burst.kind) {
          case 'winter_capture':
            return (
              <g key={burst.id} transform={`translate(${c.x}, ${c.y})`} filter={glowFilter}>
                <g className="animate-shockwave">
                  <circle r="44" fill="#38bdf8" fillOpacity="0.2" stroke="#bae6fd" strokeWidth="4" strokeDasharray="10 8" />
                  {[0, 60, 120, 180, 240, 300].map((deg) => {
                    const rad = (deg * Math.PI) / 180;
                    return (
                      <g key={deg}>
                        <line
                          x1={Math.cos(rad) * 10}
                          y1={Math.sin(rad) * 10}
                          x2={Math.cos(rad) * 44}
                          y2={Math.sin(rad) * 44}
                          stroke="#e0f2fe"
                          strokeWidth="3.5"
                          strokeLinecap="round"
                        />
                        <polygon
                          points={`${Math.cos(rad) * 36},${Math.sin(rad) * 36} ${Math.cos(rad + 0.16) * 48},${Math.sin(rad + 0.16) * 48} ${Math.cos(rad - 0.16) * 48},${Math.sin(rad - 0.16) * 48}`}
                          fill="#7dd3fc"
                          fillOpacity="0.88"
                        />
                      </g>
                    );
                  })}
                  <circle r="12" fill="#ffffff" fillOpacity="0.85" />
                </g>
              </g>
            );

          case 'explosion':
            return (
              <g key={burst.id} transform={`translate(${c.x}, ${c.y})`} filter={glowFilter}>
                <g className="animate-shockwave">
                  <circle r="64" fill="#ea580c" fillOpacity="0.35" stroke="#f97316" strokeWidth="7" />
                  <circle r="40" fill="#facc15" fillOpacity="0.58" stroke="#fef08a" strokeWidth="4" />
                  <circle r="18" fill="#ffffff" fillOpacity="0.85" />
                  {[0, 45, 90, 135, 180, 225, 270, 315].map((deg) => {
                    const rad = (deg * Math.PI) / 180;
                    return (
                      <line
                        key={deg}
                        x1={Math.cos(rad) * 26}
                        y1={Math.sin(rad) * 26}
                        x2={Math.cos(rad) * 60}
                        y2={Math.sin(rad) * 60}
                        stroke={winterMode && deg % 90 === 45 ? '#bae6fd' : '#fde047'}
                        strokeWidth="4.5"
                        strokeLinecap="round"
                      />
                    );
                  })}
                  {winterMode &&
                    [22, 112, 202, 292].map((deg) => {
                      const rad = (deg * Math.PI) / 180;
                      const sx = Math.cos(rad) * 52;
                      const sy = Math.sin(rad) * 52;
                      return (
                        <g key={`ice-${deg}`} transform={`translate(${sx}, ${sy})`}>
                          <polygon points="0,-9 6,0 0,9 -6,0" fill="#e0f2fe" stroke="#38bdf8" strokeWidth="2" />
                        </g>
                      );
                    })}
                </g>
              </g>
            );

          case 'hellfire':
            return (
              <g key={burst.id} transform={`translate(${c.x}, ${c.y})`} filter={glowFilter}>
                <g className="animate-shockwave">
                  <circle r="44" fill="#dc2626" fillOpacity="0.35" stroke="#f97316" strokeWidth="5" />
                  <path
                    d="M 0 -38 C 18 -14, 28 4, 16 26 C 8 36, -8 36, -16 26 C -28 4, -18 -14, 0 -38 Z"
                    fill="#f97316"
                    fillOpacity="0.72"
                    stroke="#fef08a"
                    strokeWidth="3"
                  />
                  <path
                    d="M 0 -18 C 10 -2, 12 10, 6 20 C 2 24, -2 24, -6 20 C -12 10, -10 -2, 0 -18 Z"
                    fill="#fef08a"
                    fillOpacity="0.88"
                  />
                </g>
              </g>
            );

          case 'disguise_smoke':
            return (
              <g key={burst.id} transform={`translate(${c.x}, ${c.y})`}>
                <g className="animate-pulse-ring">
                  <circle cx="-18" cy="-12" r="22" fill="#475569" fillOpacity="0.65" stroke="#a5b4fc" strokeWidth="3" />
                  <circle cx="18" cy="-10" r="20" fill="#334155" fillOpacity="0.65" stroke="#818cf8" strokeWidth="3" />
                  <circle cx="0" cy="14" r="24" fill="#1e293b" fillOpacity="0.7" stroke="#c7d2fe" strokeWidth="3" />
                </g>
              </g>
            );

          case 'turret_deploy':
            return (
              <g key={burst.id} transform={`translate(${c.x}, ${c.y})`} filter={glowFilter}>
                <g className="animate-shockwave">
                  <rect x="-34" y="-34" width="68" height="68" rx="10" fill="#f59e0b" fillOpacity="0.2" stroke="#fbbf24" strokeWidth="5" strokeDasharray="16 10" />
                  <circle r="18" fill="none" stroke="#fde68a" strokeWidth="5" strokeDasharray="8 6" />
                </g>
              </g>
            );

          case 'sticky_jump':
            return (
              <g key={burst.id} transform={`translate(${c.x}, ${c.y})`} filter={glowFilter}>
                <g className="animate-shockwave">
                  <circle r="48" fill="#f59e0b" fillOpacity="0.28" stroke="#f97316" strokeWidth="7" strokeDasharray="14 8" />
                  <circle r="22" fill="#fb923c" fillOpacity="0.55" stroke="#fef08a" strokeWidth="3" />
                </g>
              </g>
            );

          case 'medic_heal':
            return (
              <g key={burst.id} transform={`translate(${c.x}, ${c.y})`} filter={glowFilter}>
                <g className="animate-shockwave">
                  <circle r="42" fill="#10b981" fillOpacity="0.24" stroke="#34d399" strokeWidth="5" />
                  <rect x="-8" y="-26" width="16" height="52" rx="4" fill="#34d399" />
                  <rect x="-26" y="-8" width="52" height="16" rx="4" fill="#34d399" />
                  <rect x="-4" y="-20" width="8" height="40" rx="2" fill="#ecfdf5" />
                  <rect x="-20" y="-4" width="40" height="8" rx="2" fill="#ecfdf5" />
                </g>
              </g>
            );

          case 'holy_halo':
            return (
              <g key={burst.id} transform={`translate(${c.x}, ${c.y})`} filter={glowFilter}>
                <g className="animate-shockwave">
                  <circle r="46" fill="#fbbf24" fillOpacity="0.25" stroke="#fef08a" strokeWidth="6" />
                  <ellipse cx="0" cy="-24" rx="26" ry="9" fill="none" stroke="#fde047" strokeWidth="6" />
                  <ellipse cx="0" cy="-24" rx="24" ry="7" fill="none" stroke="#ffffff" strokeWidth="2" />
                </g>
              </g>
            );

          case 'phase_shift':
            return (
              <g key={burst.id} transform={`translate(${c.x}, ${c.y})`} filter={glowFilter}>
                <g className="animate-whirl">
                  <circle r="44" fill="#dc2626" fillOpacity="0.3" stroke="#ef4444" strokeWidth="6" strokeDasharray="16 8" />
                  <circle r="26" fill="none" stroke="#fbbf24" strokeWidth="5" strokeDasharray="10 8" />
                </g>
              </g>
            );

          case 'web_collapse':
            return (
              <g key={burst.id} transform={`translate(${c.x}, ${c.y})`}>
                <g className="animate-shockwave">
                  <circle r="46" fill="#e2e8f0" fillOpacity="0.18" stroke="#f8fafc" strokeWidth="4" strokeDasharray="8 6" />
                  <circle r="24" fill="none" stroke="#cbd5e1" strokeWidth="3" />
                  {[0, 60, 120, 180, 240, 300].map((deg) => {
                    const rad = (deg * Math.PI) / 180;
                    return (
                      <line
                        key={deg}
                        x1="0"
                        y1="0"
                        x2={Math.cos(rad) * 46}
                        y2={Math.sin(rad) * 46}
                        stroke="#f1f5f9"
                        strokeWidth="3"
                      />
                    );
                  })}
                </g>
              </g>
            );

          case 'armor_fortify':
            return (
              <g key={burst.id} transform={`translate(${c.x}, ${c.y})`} filter={glowFilter}>
                <g className="animate-shockwave">
                  <polygon
                    points="0,-42 36,-20 36,20 0,42 -36,20 -36,-20"
                    fill="#38bdf8"
                    fillOpacity="0.22"
                    stroke="#7dd3fc"
                    strokeWidth="6"
                    strokeLinejoin="round"
                  />
                  <polygon
                    points="0,-26 22,-13 22,13 0,26 -22,13 -22,-13"
                    fill="none"
                    stroke="#e0f2fe"
                    strokeWidth="3"
                  />
                </g>
              </g>
            );

          case 'clown_chaos':
            return (
              <g key={burst.id} transform={`translate(${c.x}, ${c.y})`} filter={glowFilter}>
                <g className="animate-whirl">
                  <polygon
                    points="0,-44 12,-14 44,-12 18,8 28,40 0,20 -28,40 -18,8 -44,-12 -12,-14"
                    fill="#c026d3"
                    fillOpacity="0.35"
                    stroke="#facc15"
                    strokeWidth="4.5"
                    strokeLinejoin="round"
                  />
                </g>
              </g>
            );

          case 'corpse_bite':
            return (
              <g key={burst.id} transform={`translate(${c.x}, ${c.y})`} filter={glowFilter}>
                <g className="animate-shockwave">
                  <circle r="38" fill="#78350f" fillOpacity="0.35" stroke="#f59e0b" strokeWidth="5" />
                  <line x1="-26" y1="-26" x2="22" y2="26" stroke="#ef4444" strokeWidth="7" strokeLinecap="round" />
                  <line x1="-10" y1="-30" x2="30" y2="14" stroke="#fbbf24" strokeWidth="6" strokeLinecap="round" />
                  <line x1="-30" y1="-10" x2="10" y2="30" stroke="#fef3c7" strokeWidth="5" strokeLinecap="round" />
                </g>
              </g>
            );

          case 'whirlwind':
            return (
              <g key={burst.id} transform={`translate(${c.x}, ${c.y})`} filter={glowFilter}>
                <g className="animate-whirl">
                  <circle r="68" fill="#06b6d4" fillOpacity="0.16" stroke="#38bdf8" strokeWidth="6" strokeDasharray="28 18" />
                  <circle r="44" fill="none" stroke="#bae6fd" strokeWidth="5" strokeDasharray="20 14" />
                  <circle r="22" fill="none" stroke="#ffffff" strokeWidth="4" strokeDasharray="12 10" />
                </g>
              </g>
            );

          case 'black_hole':
            return (
              <g key={burst.id} transform={`translate(${c.x}, ${c.y})`} filter={glowFilter}>
                <g className="animate-whirl">
                  <circle r="62" fill="#09090b" fillOpacity="0.65" stroke="#a855f7" strokeWidth="7" strokeDasharray="24 12" />
                  <circle r="36" fill="#020617" fillOpacity="0.9" stroke="#e879f9" strokeWidth="4" />
                  <circle r="16" fill="#000000" />
                </g>
              </g>
            );

          case 'confetti':
            if (winterMode) {
              // Winter Holiday Firework: glowing snowflakes + golden/cyan festive lights
              const sparkColors = holidayMode
                ? ['#ef4444', '#fbbf24', '#38bdf8', '#34d399', '#e0f2fe', '#f43f8e']
                : ['#bae6fd', '#38bdf8', '#facc15', '#ffffff', '#7dd3fc', '#fde68a'];
              return (
                <g key={burst.id} transform={`translate(${c.x}, ${c.y})`} filter={glowFilter}>
                  <g className="animate-shockwave">
                    <circle r="50" fill="#38bdf8" fillOpacity="0.18" stroke="#bae6fd" strokeWidth="4" strokeDasharray="10 8" />
                    {sparkColors.map((col, idx) => {
                      const rad = (idx * 60 * Math.PI) / 180;
                      const px = Math.cos(rad) * 38;
                      const py = Math.sin(rad) * 38;
                      return (
                        <g key={idx}>
                          <line x1="0" y1="0" x2={px} y2={py} stroke={col} strokeWidth="3" strokeDasharray="6 6" />
                          <circle cx={px} cy={py} r="7" fill={col} />
                          <circle cx={px} cy={py} r="3" fill="#ffffff" />
                        </g>
                      );
                    })}
                    {/* Center snowflake */}
                    <line x1="0" y1="-20" x2="0" y2="20" stroke="#ffffff" strokeWidth="3.5" strokeLinecap="round" />
                    <line x1="-17" y1="-10" x2="17" y2="10" stroke="#ffffff" strokeWidth="3.5" strokeLinecap="round" />
                    <line x1="17" y1="-10" x2="-17" y2="10" stroke="#ffffff" strokeWidth="3.5" strokeLinecap="round" />
                  </g>
                </g>
              );
            }
            return (
              <g key={burst.id} transform={`translate(${c.x}, ${c.y})`} filter={glowFilter}>
                <g className="animate-shockwave">
                  <circle r="46" fill="#facc15" fillOpacity="0.2" stroke="#fbbf24" strokeWidth="5" strokeDasharray="10 10" />
                  <rect x="-32" y="-26" width="12" height="12" rx="2" fill="#f43f8e" transform="rotate(25 -26 -20)" />
                  <rect x="20" y="-30" width="12" height="12" rx="2" fill="#22d3ee" transform="rotate(-20 26 -24)" />
                  <rect x="22" y="18" width="12" height="12" rx="2" fill="#a3e635" transform="rotate(35 28 24)" />
                  <rect x="-30" y="20" width="12" height="12" rx="2" fill="#facc15" transform="rotate(-30 -24 26)" />
                  <circle cx="0" cy="-36" r="6" fill="#c084fc" />
                  <circle cx="0" cy="36" r="6" fill="#34d399" />
                </g>
              </g>
            );

          case 'fog_shroud':
            if (winterMode) {
              // Winter Blizzard burst
              return (
                <g key={burst.id} transform={`translate(${c.x}, ${c.y})`} filter={glowFilter}>
                  <g className="animate-whirl">
                    <circle cx="-26" cy="-12" r="38" fill="#bae6fd" fillOpacity="0.34" stroke="#e0f2fe" strokeWidth="3.5" strokeDasharray="14 10" />
                    <circle cx="28" cy="-8" r="36" fill="#7dd3fc" fillOpacity="0.3" stroke="#ffffff" strokeWidth="3.5" strokeDasharray="12 10" />
                    <circle cx="0" cy="18" r="42" fill="#38bdf8" fillOpacity="0.26" stroke="#bae6fd" strokeWidth="3.5" strokeDasharray="16 10" />
                    <line x1="-42" y1="-22" x2="42" y2="22" stroke="#ffffff" strokeWidth="3.5" strokeDasharray="10 8" strokeLinecap="round" />
                    <line x1="-42" y1="22" x2="42" y2="-22" stroke="#e0f2fe" strokeWidth="3.5" strokeDasharray="10 8" strokeLinecap="round" />
                  </g>
                </g>
              );
            }
            return (
              <g key={burst.id} transform={`translate(${c.x}, ${c.y})`}>
                <g className="animate-pulse-ring">
                  <circle cx="-30" cy="-14" r="40" fill="#334155" fillOpacity="0.52" stroke="#818cf8" strokeWidth="3" />
                  <circle cx="30" cy="-10" r="38" fill="#1e293b" fillOpacity="0.52" stroke="#6366f1" strokeWidth="3" />
                  <circle cx="0" cy="20" r="44" fill="#0f172a" fillOpacity="0.55" stroke="#94a3b8" strokeWidth="3" />
                </g>
              </g>
            );

          case 'portal_warp':
            return (
              <g key={burst.id} transform={`translate(${c.x}, ${c.y})`} filter={glowFilter}>
                <g className="animate-whirl">
                  <circle r="42" fill="#581c87" fillOpacity="0.35" stroke="#c084fc" strokeWidth="6" strokeDasharray="16 10" />
                  <circle r="24" fill="#7e22ce" fillOpacity="0.45" stroke="#22d3ee" strokeWidth="4" strokeDasharray="10 8" />
                </g>
              </g>
            );

          case 'time_stop':
            return (
              <g key={burst.id} transform={`translate(${c.x}, ${c.y})`} filter={glowFilter}>
                <g className="animate-shockwave">
                  <circle r="66" fill="#3b0764" fillOpacity="0.34" stroke="#e879f9" strokeWidth="6" strokeDasharray="14 8" />
                  <circle r="44" fill="#0f172a" fillOpacity="0.45" stroke="#22d3ee" strokeWidth="4" />
                  <circle r="24" fill="none" stroke="#facc15" strokeWidth="3.5" />
                  {/* Clock hands frozen in stopped time */}
                  <line x1="0" y1="0" x2="0" y2="-28" stroke="#fef08a" strokeWidth="4.5" strokeLinecap="round" />
                  <line x1="0" y1="0" x2="20" y2="10" stroke="#e0f2fe" strokeWidth="3.5" strokeLinecap="round" />
                  <circle r="5" fill="#ffffff" />
                </g>
              </g>
            );

          case 'menacing':
            return (
              <g key={burst.id} transform={`translate(${c.x}, ${c.y})`} filter={glowFilter}>
                <g className="animate-beam-fade">
                  <circle r="44" fill="#7e22ce" fillOpacity="0.2" stroke="#c084fc" strokeWidth="3" strokeDasharray="8 8" />
                  <text x="-34" y="-14" fill="#e879f9" stroke="#3b0764" strokeWidth="1.5" fontSize="22" fontWeight="900">
                    ゴ
                  </text>
                  <text x="14" y="-22" fill="#c084fc" stroke="#3b0764" strokeWidth="1.5" fontSize="26" fontWeight="900">
                    ゴ
                  </text>
                  <text x="16" y="28" fill="#a855f7" stroke="#3b0764" strokeWidth="1.5" fontSize="20" fontWeight="900">
                    ゴ
                  </text>
                </g>
              </g>
            );

          case 'cat_mutation':
            return (
              <g key={burst.id} transform={`translate(${c.x}, ${c.y})`} filter={glowFilter}>
                <g className="animate-shockwave">
                  <circle r="46" fill="#84cc16" fillOpacity="0.22" stroke="#a3e635" strokeWidth="5" strokeDasharray="10 8" />
                  <circle r="26" fill="none" stroke="#f472b6" strokeWidth="4" />
                  {/* Cat ear silhouette burst */}
                  <polygon points="-18,-10 -24,-30 -6,-18" fill="#a3e635" />
                  <polygon points="18,-10 24,-30 6,-18" fill="#a3e635" />
                  <circle cx="-8" cy="2" r="4" fill="#f472b6" />
                  <circle cx="8" cy="2" r="4" fill="#f472b6" />
                </g>
              </g>
            );

          case 'freeze':
            return (
              <g key={burst.id} transform={`translate(${c.x}, ${c.y})`} filter={glowFilter}>
                <g className="animate-shockwave">
                  <polygon
                    points="0,-42 36,-21 36,21 0,42 -36,21 -36,-21"
                    fill="#38bdf8"
                    fillOpacity="0.3"
                    stroke="#bae6fd"
                    strokeWidth="5"
                  />
                  <line x1="0" y1="-34" x2="0" y2="34" stroke="#ffffff" strokeWidth="4" />
                  <line x1="-29" y1="-17" x2="29" y2="17" stroke="#ffffff" strokeWidth="4" />
                  <line x1="29" y1="-17" x2="-29" y2="17" stroke="#ffffff" strokeWidth="4" />
                </g>
              </g>
            );

          case 'infinity_snap':
            return (
              <g key={burst.id} transform={`translate(${c.x}, ${c.y})`} filter={glowFilter}>
                <g className="animate-shockwave">
                  <circle r="76" fill="#facc15" fillOpacity="0.3" stroke="#facc15" strokeWidth="6" />
                  <circle r="48" fill="#a855f7" fillOpacity="0.35" stroke="#ffffff" strokeWidth="4" strokeDasharray="10 8" />
                  {['#a855f7', '#3b82f6', '#ef4444', '#f97316', '#22c55e', '#facc15'].map((col, idx) => {
                    const rad = (idx * 60 * Math.PI) / 180;
                    return (
                      <circle
                        key={col}
                        cx={Math.cos(rad) * 44}
                        cy={Math.sin(rad) * 44}
                        r="8"
                        fill={col}
                        stroke="#ffffff"
                        strokeWidth="2"
                      />
                    );
                  })}
                </g>
              </g>
            );

          case 'reality_warp':
            return (
              <g key={burst.id} transform={`translate(${c.x}, ${c.y})`} filter={glowFilter}>
                <g className="animate-shockwave">
                  <polygon points="0,-46 42,-12 26,42 -26,42 -42,-12" fill="#e11d48" fillOpacity="0.32" stroke="#fb7185" strokeWidth="5" />
                  <circle r="18" fill="#7e22ce" fillOpacity="0.55" />
                </g>
              </g>
            );

          case 'jedi_guard':
            return (
              <g key={burst.id} transform={`translate(${c.x}, ${c.y})`} filter={glowFilter}>
                <g className="animate-shockwave">
                  <circle r="46" fill="#38bdf8" fillOpacity="0.22" stroke="#7dd3fc" strokeWidth="5" />
                  <circle r="30" fill="none" stroke="#e0f2fe" strokeWidth="3" strokeDasharray="8 6" />
                </g>
              </g>
            );

          case 'matrix_burst':
          case 'gamma_smash':
          case 'boulder_break':
          case 'emp_pulse':
          case 'cyber_shield':
          case 'sonic_pulse':
          case 'thermonuclear':
          case 'lens_flash':
          case 'saw_whirl':
          case 'war_cry': {
            const ringColor =
              burst.kind === 'matrix_burst'
                ? '#facc15'
                : burst.kind === 'gamma_smash' || burst.kind === 'war_cry'
                  ? '#4ade80'
                  : burst.kind === 'boulder_break' || burst.kind === 'saw_whirl'
                    ? '#f97316'
                    : burst.kind === 'emp_pulse' || burst.kind === 'cyber_shield'
                      ? '#c084fc'
                      : '#38bdf8';
            return (
              <g key={burst.id} transform={`translate(${c.x}, ${c.y})`} filter={glowFilter}>
                <g className="animate-shockwave">
                  <circle r="52" fill={ringColor} fillOpacity="0.26" stroke={ringColor} strokeWidth="6" />
                  <circle r="28" fill="none" stroke="#ffffff" strokeWidth="3" strokeDasharray="10 6" />
                </g>
              </g>
            );
          }

          default: {
            const palette: Record<
              'obsidian' | 'revive' | 'sandevistan' | 'shadow_step' | 'silent_slash' | 'hit' | 'phase2',
              { stroke: string; fill: string }
            > = {
              obsidian: { stroke: '#c084fc', fill: '#7e22ce' },
              revive: { stroke: '#fbbf24', fill: '#f59e0b' },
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
                {winterMode && burst.kind === 'hit' && (
                  <g className="animate-shockwave">
                    {[0, 72, 144, 216, 288].map((deg) => {
                      const rad = (deg * Math.PI) / 180;
                      const px = Math.cos(rad) * 34;
                      const py = Math.sin(rad) * 34;
                      return (
                        <polygon
                          key={`shard-${deg}`}
                          points={`${px},${py - 7} ${px + 5},${py} ${px},${py + 7} ${px - 5},${py}`}
                          fill="#e0f2fe"
                          stroke="#38bdf8"
                          strokeWidth="1.8"
                        />
                      );
                    })}
                  </g>
                )}
              </g>
            );
          }
        }
      })}
    </svg>
  );
};

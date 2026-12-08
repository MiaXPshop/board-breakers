import React, { useEffect, useMemo, useRef } from 'react';
import {
  chebyshevDist,
  getBoardSize,
  getFileLabels,
  getMinionAt,
  getNeutralAt,
  getObstacleAt,
  getPieceAt,
  getRankLabels,
  getZonesAt,
  isBossAt,
  posKey,
  samePos,
} from '../engine/board';
import { getAbilityCooldown, getActiveAbilities } from '../engine/characters';
import { isKingUnit } from '../engine/factions';
import {
  GameState,
  LastMoveInfo,
  MoveOption,
  Piece,
  Pos,
  TelegraphZone,
} from '../engine/types';
import {
  Crown,
  EyeOff,
  Flame,
  Gift,
  Heart,
  Shield,
  ShieldAlert,
  Skull,
  Snowflake,
  Sparkles,
  Zap,
} from 'lucide-react';
import {
  BossSprite,
  BoulderIcon,
  GasterBlasterIcon,
  OptimusTitanSprite,
  RealityDebrisIcon,
} from './svg/BossIcons';
import {
  BloodDropIcon,
  CharacterIcon,
  ObsidianBlockIcon,
  ServantIcon,
} from './svg/CharacterIcons';
import {
  HolidayGarland,
  PieceSnowCapOverlay,
  SantaHatOverlay,
} from './svg/WinterOverlays';
import { FloatingNumbers, FloatingPopup } from './FloatingNumbers';
import { HoveredEntity } from './PieceTooltip';
import {
  ActiveAfterimageVfx,
  ActiveBeamVfx,
  ActiveBurstVfx,
  VfxOverlay,
} from './VfxOverlay';

export interface ActiveLungeAnim {
  pieceId: string;
  dxTiles: number;
  dyTiles: number;
}

interface ChessBoardProps {
  state: GameState;
  selectedPiece: Piece | null;
  selectedCorpseId?: string | null;
  legalMoves: MoveOption[];
  abilityMode: boolean;
  abilityTargets: Pos[];
  lastMove: LastMoveInfo | null;
  lungeAnim: ActiveLungeAnim | null;
  bossHitFlash: boolean;
  sansDodgeAnim: boolean;
  boardShake: boolean;
  beams: ActiveBeamVfx[];
  bursts: ActiveBurstVfx[];
  afterimages: ActiveAfterimageVfx[];
  popups: FloatingPopup[];
  flipped?: boolean;
  viewerTeam?: 'white' | 'black';
  winterMode?: boolean;
  holidayMode?: boolean;
  onCellClick: (pos: Pos) => void;
  onHoverEntity: (entity: HoveredEntity | null) => void;
}

export const ChessBoard: React.FC<ChessBoardProps> = ({
  state,
  selectedPiece,
  selectedCorpseId = null,
  legalMoves,
  abilityMode,
  abilityTargets,
  lastMove,
  lungeAnim,
  bossHitFlash,
  sansDodgeAnim,
  boardShake,
  beams,
  bursts,
  afterimages,
  popups,
  flipped = false,
  viewerTeam,
  winterMode = false,
  holidayMode = false,
  onCellClick,
  onHoverEntity,
}) => {
  const boardSize = getBoardSize(state);
  const cellPct = 100 / boardSize;
  const isBossMode = state.mode === 'boss_raid';
  const isDense = boardSize >= 10;
  const effectiveViewer = viewerTeam ?? state.activeTeam;
  const isCellVisibleInFog = (pos: Pos): boolean => {
    if (!state.fogTurns || state.fogTurns <= 0) return true;
    return state.pieces.some(
      (p) => p.team === effectiveViewer && chebyshevDist(p.pos, pos) <= 2
    );
  };

  // Suppress CSS glide transition for 1 frame whenever board orientation flips or boardSize changes
  const prevFlipRef = useRef(flipped);
  const prevSizeRef = useRef(boardSize);
  const skipGlide = prevFlipRef.current !== flipped || prevSizeRef.current !== boardSize;
  useEffect(() => {
    prevFlipRef.current = flipped;
    prevSizeRef.current = boardSize;
  }, [flipped, boardSize]);

  const legalMoveMap = useMemo(() => {
    const map = new Map<string, MoveOption>();
    for (const m of legalMoves) map.set(posKey(m.to), m);
    return map;
  }, [legalMoves]);

  const abilityTargetSet = useMemo(() => {
    const set = new Set<string>();
    for (const t of abilityTargets) set.add(posKey(t));
    return set;
  }, [abilityTargets]);

  const telegraphMap = useMemo(() => {
    const map = new Map<string, TelegraphZone[]>();
    if (!state.boss) return map;
    for (const zone of state.boss.telegraphs) {
      for (const cell of zone.cells) {
        const key = posKey(cell);
        const list = map.get(key) ?? [];
        list.push(zone);
        map.set(key, list);
      }
    }
    return map;
  }, [state.boss]);

  const gasterEdgeCannons = useMemo(() => {
    if (!state.boss || state.boss.id !== 'sans') return [];
    return state.boss.telegraphs.filter(
      (t) => t.kind === 'gaster_beam' && t.lineIndex !== undefined && t.axis
    );
  }, [state.boss]);

  const rows = useMemo(
    () =>
      flipped
        ? Array.from({ length: boardSize }, (_, i) => boardSize - 1 - i)
        : Array.from({ length: boardSize }, (_, i) => i),
    [flipped, boardSize]
  );
  const cols = useMemo(
    () =>
      flipped
        ? Array.from({ length: boardSize }, (_, i) => boardSize - 1 - i)
        : Array.from({ length: boardSize }, (_, i) => i),
    [flipped, boardSize]
  );
  const displayRanks = useMemo(() => {
    const base = getRankLabels(boardSize);
    return flipped ? [...base].reverse() : base;
  }, [flipped, boardSize]);
  const displayFiles = useMemo(() => {
    const base = getFileLabels(boardSize);
    return flipped ? [...base].reverse() : base;
  }, [flipped, boardSize]);

  const visualCoords = (pos: Pos) => ({
    visualRow: flipped ? boardSize - 1 - pos.row : pos.row,
    visualCol: flipped ? boardSize - 1 - pos.col : pos.col,
  });

  const gridStyle: React.CSSProperties = {
    gridTemplateColumns: `repeat(${boardSize}, minmax(0, 1fr))`,
    gridTemplateRows: `repeat(${boardSize}, minmax(0, 1fr))`,
  };

  return (
    <div className="touch-game-surface relative mx-auto w-full max-w-[660px] select-none pl-4 pb-4 sm:pl-6 sm:pb-6">
      {/* Left Rank Rail */}
      <div
        data-testid="rank-rail"
        className="pointer-events-none absolute top-0 bottom-4 left-0 flex w-4 flex-col justify-around py-0.5 text-center sm:bottom-6 sm:w-6 sm:py-1"
        aria-hidden="true"
      >
        {displayRanks.map((rank) => (
          <span
            key={rank}
            className={`bb-coord-label font-extrabold tracking-wide ${
              isDense ? 'text-[8.5px] sm:text-[10px]' : 'text-[10px] sm:text-xs'
            }`}
          >
            {rank}
          </span>
        ))}
      </div>

      {/* Bottom File Rail */}
      <div
        data-testid="file-rail"
        className="pointer-events-none absolute right-0 bottom-0 left-4 flex h-4 items-center justify-around px-0.5 sm:left-6 sm:h-6 sm:px-1"
        aria-hidden="true"
      >
        {displayFiles.map((file) => (
          <span
            key={file}
            className={`bb-coord-label font-extrabold tracking-wide ${
              isDense ? 'text-[8.5px] sm:text-[10px]' : 'text-[10px] sm:text-xs'
            }`}
          >
            {file}
          </span>
        ))}
      </div>

      {/* Inner Board Container */}
      <div className="relative w-full">
        {/* New Year Holiday Garland draped delicately along the top board rim (zero overlap on row 0 or Sans cannons) */}
        {holidayMode && (
          <HolidayGarland
            testId="board-holiday-garland"
            className="pointer-events-none absolute -top-2 inset-x-2 z-25 overflow-hidden"
          />
        )}

        {/* Sans Gaster Blaster edge indicators (Boss Raid 8x8) */}
        {gasterEdgeCannons.map((zone) => {
          if (zone.axis === 'col' && zone.lineIndex !== undefined) {
            return (
              <div
                key={`gb-col-${zone.id}`}
                data-testid={`gaster-col-${zone.lineIndex}`}
                style={{ left: `${(zone.lineIndex + 0.5) * cellPct}%` }}
                className="pointer-events-none absolute -top-5 z-30 -translate-x-1/2 animate-bounce sm:-top-9"
                title="Гастер-бластер готов к выстрелу по колонке!"
              >
                <GasterBlasterIcon
                  rotationDeg={0}
                  className="h-5 w-5 drop-shadow-[0_0_8px_#22d3ee] sm:h-9 sm:w-9 sm:drop-shadow-[0_0_10px_#22d3ee]"
                />
              </div>
            );
          }
          if (zone.axis === 'row' && zone.lineIndex !== undefined) {
            return (
              <div
                key={`gb-row-${zone.id}`}
                data-testid={`gaster-row-${zone.lineIndex}`}
                style={{ top: `${(zone.lineIndex + 0.5) * cellPct}%` }}
                className="pointer-events-none absolute -left-5 z-30 -translate-y-1/2 animate-pulse sm:-left-14"
                title="Гастер-бластер готов к выстрелу по ряду!"
              >
                <GasterBlasterIcon
                  rotationDeg={-90}
                  className="h-5 w-5 drop-shadow-[0_0_8px_#22d3ee] sm:h-9 sm:w-9 sm:drop-shadow-[0_0_10px_#22d3ee]"
                />
              </div>
            );
          }
          return null;
        })}

        {/* Outer Board Frame */}
        <div
          className={`bb-board-frame relative aspect-square w-full overflow-hidden rounded-2xl border-2 ${
            boardShake ? 'animate-board-shake' : ''
          }`}
        >
          {/* Layer 1 (z-0): Interactive NxN Tile Grid, Persistent Last-Move Highlight & Board Zones */}
          <div style={gridStyle} className="grid h-full w-full">
            {rows.map((row) =>
              cols.map((col) => {
                const pos: Pos = { row, col };
                const key = posKey(pos);
                const isDark = (row + col) % 2 === 1;

                const piece = getPieceAt(state, pos);
                const obstacle = getObstacleAt(state, pos);
                const minion = getMinionAt(state, pos);
                const neutral = getNeutralAt(state, pos);
                const zones = getZonesAt(state, pos);
                const bossHere = isBossMode && isBossAt(state.boss, pos);

                const isSelected = Boolean(selectedPiece && samePos(selectedPiece.pos, pos));
                const moveOpt = !abilityMode ? legalMoveMap.get(key) : undefined;
                const isAbilityTarget = abilityMode && abilityTargetSet.has(key);
                const telegraphs = telegraphMap.get(key) ?? [];
                const hasAdvanceTelegraph = telegraphs.some((t) => t.kind === 'wall_advance');
                const hasDangerTelegraph = telegraphs.length > 0;

                const isLastMoveFrom = Boolean(lastMove && samePos(lastMove.from, pos));
                const isLastMoveTo = Boolean(lastMove && samePos(lastMove.to, pos));

                const handleEnter = () => {
                  if (piece) onHoverEntity({ kind: 'piece', piece, isBossMode });
                  else if (minion) onHoverEntity({ kind: 'minion', minion });
                  else if (obstacle) onHoverEntity({ kind: 'obstacle', obstacle });
                  else if (bossHere && state.boss) onHoverEntity({ kind: 'boss', boss: state.boss });
                  else if (lavaZone) onHoverEntity({ kind: 'lava', turnsRemaining: lavaZone.turnsRemaining });
                  else if (electrifiedZone)
                    onHoverEntity({ kind: 'electrified', turnsRemaining: electrifiedZone.turnsRemaining });
                  else if (empZone)
                    onHoverEntity({ kind: 'emp', turnsRemaining: empZone.turnsRemaining });
                  else onHoverEntity(null);
                };

                const hasFireTelegraph = zones.some((z) => z.kind === 'fire_telegraph');
                const hasSniperSight = zones.some((z) => z.kind === 'sniper_sight');
                const lavaZone = zones.find((z) => z.kind === 'scorched_lava');
                const hasScorchedLava = Boolean(lavaZone);
                const electrifiedZone = zones.find((z) => z.kind === 'electrified_tile');
                const hasElectrified = Boolean(electrifiedZone);
                const empZone = zones.find((z) => z.kind === 'emp_zone');
                const hasEmpZone = Boolean(empZone);
                const radZone = zones.find((z) => z.kind === 'radiation_zone');
                const hasRadZone = Boolean(radZone);
                const burnZone = zones.find((z) => z.kind === 'core_burn_zone');
                const hasBurnZone = Boolean(burnZone);
                const bloodZones = zones.filter((z) => z.kind === 'blood');
                const bloodZone =
                  bloodZones.length > 0
                    ? bloodZones.reduce((best, cur) =>
                        cur.turnsRemaining > best.turnsRemaining ? cur : best
                      )
                    : undefined;
                const hasBlood = Boolean(bloodZone);
                const isBloodOccupied = Boolean(
                  bloodZone && (piece || obstacle || minion || neutral || bossHere)
                );
                const hasHellfire = zones.some((z) => z.kind === 'hellfire' || z.kind === 'fire_active');
                const hasWeb = zones.some((z) => z.kind === 'web');
                const hasPortal = zones.some((z) => z.kind === 'portal');
                const hasMine = zones.some((z) => z.kind === 'mine');
                const hasGift = zones.some((z) => z.kind === 'gift');
                const hasBlackHole = zones.some((z) => z.kind === 'black_hole');
                const hasTurretCrate = zones.some((z) => z.kind === 'turret_crate');
                const overwatchZone = zones.find((z) => z.kind === 'overwatch_sector');
                const strangePortalZone = zones.find((z) => z.kind === 'strange_portal');
                const spiderWebZone = zones.find((z) => z.kind === 'spider_web');
                const shatteredGroundZone = zones.find((z) => z.kind === 'shattered_ground');
                const airstrikeZone = zones.find((z) => z.kind === 'airstrike_telegraph');
                const logicMineZone = zones.find((z) => z.kind === 'logic_mine');
                const laserbeakZone = zones.find((z) => z.kind === 'laserbeak_drone');
                const glitchHoloZone = zones.find((z) => z.kind === 'glitch_hologram');
                const acidPoolZone = zones.find((z) => z.kind === 'acid_pool');
                const sawBleedZone = zones.find((z) => z.kind === 'saw_bleed_strip');

                return (
                  <button
                    key={key}
                    type="button"
                    data-testid={`cell-${row}-${col}`}
                    data-last-move={isLastMoveFrom ? 'from' : isLastMoveTo ? 'to' : undefined}
                    data-blood-cell={bloodZone ? (isBloodOccupied ? 'occupied' : 'empty') : undefined}
                    onClick={() => onCellClick(pos)}
                    onMouseEnter={handleEnter}
                    onMouseLeave={() => onHoverEntity(null)}
                    className={`group relative flex h-full w-full items-center justify-center border transition-colors duration-150 focus:outline-none ${
                      isDark ? 'bb-tile-dark' : 'bb-tile-light'
                    } ${
                      isAbilityTarget
                        ? 'cursor-crosshair'
                        : moveOpt || piece || bossHere || minion || neutral
                          ? 'cursor-pointer'
                          : 'cursor-default'
                    }`}
                  >
                    {/* Persistent Last Move Highlight (distinct from/to tints readable on light & dark tiles) */}
                    {(isLastMoveFrom || isLastMoveTo) && (
                      <div
                        className="pointer-events-none absolute inset-0 z-[2]"
                        style={{
                          backgroundColor: isLastMoveTo
                            ? 'var(--bb-last-move-to)'
                            : 'var(--bb-last-move-from)',
                          boxShadow: isLastMoveTo
                            ? 'inset 0 0 0 2px rgba(255,255,255,0.35)'
                            : 'inset 0 0 0 1px rgba(255,255,255,0.2)',
                        }}
                      />
                    )}

                    {/* Selected Square Highlight */}
                    {isSelected && (
                      <div
                        className="pointer-events-none absolute inset-0 z-[3]"
                        style={{
                          backgroundColor: 'var(--bb-selected-bg)',
                          boxShadow: 'inset 0 0 0 2px var(--bb-selected-ring)',
                        }}
                      />
                    )}

                    {/* Board Zone Overlays (Blood, Web, Hellfire, Mine, Portal, Gift, Black Hole, Sniper Sight) */}
                    {hasBlood && bloodZone && (
                      <div
                        className="pointer-events-none absolute inset-0 z-[3] flex items-center justify-center"
                        style={{
                          background: isBloodOccupied
                            ? 'radial-gradient(circle at center, rgba(225,29,72,0.52) 0%, rgba(153,27,27,0.36) 72%, rgba(127,29,29,0.28) 100%)'
                            : 'radial-gradient(circle at center, rgba(220,38,38,0.56) 0%, rgba(153,27,27,0.38) 68%, rgba(127,29,29,0.22) 100%)',
                          boxShadow: isBloodOccupied
                            ? 'inset 0 0 0 2px rgba(244,63,94,0.92), inset 0 0 12px rgba(225,29,72,0.55)'
                            : 'inset 0 0 0 2px rgba(244,63,94,0.82), inset 0 0 10px rgba(185,28,28,0.45)',
                        }}
                      >
                        {!isBloodOccupied && (
                          <>
                            <BloodDropIcon
                              className={`${
                                isDense ? 'h-[60%] w-[60%]' : 'h-[66%] w-[66%]'
                              } drop-shadow-[0_2px_5px_rgba(0,0,0,0.85)]`}
                            />
                            <span
                              className={`absolute right-0.5 bottom-0.5 rounded bg-rose-950/95 font-black leading-none text-rose-100 ring-1 ring-rose-400/90 shadow-[0_1px_4px_rgba(0,0,0,0.8)] ${
                                isDense ? 'px-0.5 py-0 text-[6.5px]' : 'px-1 py-0.5 text-[8.5px]'
                              }`}
                            >
                              {bloodZone.turnsRemaining}х
                            </span>
                          </>
                        )}
                      </div>
                    )}
                    {hasWeb && (
                      <div className="pointer-events-none absolute inset-0 z-[4] border border-dashed border-slate-200/75 bg-slate-200/20" />
                    )}
                    {hasHellfire && (
                      <div className="pointer-events-none absolute inset-0 z-[4] flex items-center justify-center bg-orange-600/35">
                        <Flame className="h-3.5 w-3.5 text-orange-200 opacity-85" />
                      </div>
                    )}
                    {hasFireTelegraph && (
                      <div className="pointer-events-none absolute inset-0 z-[4] telegraph-hazard" />
                    )}
                    {hasSniperSight && (
                      <div className="pointer-events-none absolute inset-0 z-[4] bg-rose-500/25 ring-1 ring-inset ring-rose-400/70" />
                    )}
                    {hasPortal && (
                      <div className="pointer-events-none absolute inset-1 z-[4] flex items-center justify-center rounded-full border-2 border-violet-400 bg-violet-600/30">
                        <Sparkles className="h-3 w-3 text-violet-200" />
                      </div>
                    )}
                    {hasMine && (
                      <div className="pointer-events-none absolute bottom-0.5 left-0.5 z-[4] rounded bg-rose-950/90 px-0.5 text-[8px] font-black text-rose-300 ring-1 ring-rose-500/60">
                        💣
                      </div>
                    )}
                    {hasGift && (
                      <div className="pointer-events-none absolute inset-1 z-[4] flex items-center justify-center rounded-lg bg-amber-500/25 ring-1 ring-amber-300">
                        <Gift className="h-3.5 w-3.5 text-amber-200" />
                      </div>
                    )}
                    {hasBlackHole && (
                      <div className="pointer-events-none absolute inset-1 z-[4] rounded-full bg-slate-950/85 ring-2 ring-purple-400" />
                    )}
                    {hasTurretCrate && (
                      <div className="pointer-events-none absolute inset-1 z-[4] flex items-center justify-center rounded bg-amber-900/50 ring-1 ring-amber-400/70 text-[9px] font-black text-amber-200">
                        ⚙
                      </div>
                    )}
                    {hasScorchedLava && lavaZone && (
                      <div
                        data-testid={`lava-cell-${row}-${col}`}
                        title={`Выжженная лава (${lavaZone.turnsRemaining}х): непроходимая клетка`}
                        className="pointer-events-none absolute inset-0.5 z-[6] flex flex-col items-center justify-center rounded-md border border-orange-400/80 bg-gradient-to-br from-orange-600/75 via-red-700/80 to-amber-900/85 shadow-[inset_0_0_12px_rgba(251,146,60,0.85)]"
                      >
                        <span className="text-[11px] leading-none drop-shadow-[0_1px_3px_rgba(0,0,0,0.8)]">
                          🌋
                        </span>
                        <span className="mt-0.5 rounded bg-slate-950/85 px-1 text-[7.5px] font-black text-orange-200">
                          ЛАВА
                        </span>
                      </div>
                    )}
                    {hasElectrified && electrifiedZone && (
                      <div
                        data-testid={`electrified-cell-${row}-${col}`}
                        title={`Наэлектризованная клетка Сидиуса (${electrifiedZone.turnsRemaining}х): -10 HP при заходе`}
                        className="pointer-events-none absolute inset-0.5 z-[6] flex flex-col items-center justify-center rounded-md border border-cyan-400/80 bg-gradient-to-br from-sky-600/55 via-violet-700/60 to-indigo-950/75 shadow-[inset_0_0_12px_rgba(56,189,248,0.8)]"
                      >
                        <span className="text-[11px] leading-none drop-shadow-[0_1px_3px_rgba(0,0,0,0.85)]">
                          ⚡
                        </span>
                        <span className="mt-0.5 rounded bg-slate-950/85 px-1 text-[7.5px] font-black text-cyan-200">
                          ТОК
                        </span>
                      </div>
                    )}
                    {hasEmpZone && empZone && (
                      <div
                        data-testid={`emp-cell-${row}-${col}`}
                        title={`ЭМИ-зона Мегатрона (${empZone.turnsRemaining}х): +1 к КД активных способностей при заходе`}
                        className="pointer-events-none absolute inset-0.5 z-[6] flex flex-col items-center justify-center rounded-md border border-fuchsia-400/85 bg-gradient-to-br from-purple-700/60 via-fuchsia-800/60 to-slate-950/75 shadow-[inset_0_0_12px_rgba(217,70,239,0.75)]"
                      >
                        <span className="text-[11px] leading-none drop-shadow-[0_1px_3px_rgba(0,0,0,0.85)]">
                          ⚡
                        </span>
                        <span className="mt-0.5 rounded bg-slate-950/85 px-1 text-[7.5px] font-black text-fuchsia-200">
                          ЭМИ
                        </span>
                      </div>
                    )}
                    {hasRadZone && radZone && (
                      <div
                        data-testid={`radiation-cell-${row}-${col}`}
                        title={`Радиоактивный след Годзиллы (${radZone.turnsRemaining}х): урон радиацией при заходе/стоянии`}
                        className="pointer-events-none absolute inset-0.5 z-[6] flex flex-col items-center justify-center rounded-md border border-sky-300/85 bg-gradient-to-br from-cyan-500/55 via-sky-700/60 to-slate-950/75 shadow-[inset_0_0_12px_rgba(56,189,248,0.85)]"
                      >
                        <span className="text-[11px] leading-none drop-shadow-[0_1px_3px_rgba(0,0,0,0.85)]">
                          ☢
                        </span>
                        <span className="mt-0.5 rounded bg-slate-950/85 px-1 text-[7.5px] font-black text-cyan-200">
                          РАД
                        </span>
                      </div>
                    )}
                    {hasBurnZone && burnZone && (
                      <div
                        data-testid={`burn-cell-${row}-${col}`}
                        title={`Выжженная линия Титана Камерамена (${burnZone.turnsRemaining}х): -8 HP и +1 КД при заходе`}
                        className="pointer-events-none absolute inset-0.5 z-[6] flex flex-col items-center justify-center rounded-md border border-blue-400/85 bg-gradient-to-br from-blue-600/60 via-cyan-700/55 to-slate-950/75 shadow-[inset_0_0_12px_rgba(59,130,246,0.85)]"
                      >
                        <span className="text-[11px] leading-none drop-shadow-[0_1px_3px_rgba(0,0,0,0.85)]">
                          ⚡
                        </span>
                        <span className="mt-0.5 rounded bg-slate-950/85 px-1 text-[7.5px] font-black text-sky-100">
                          ОЖОГ
                        </span>
                      </div>
                    )}
                    {/* Polish Pass 5A: 10 Signature Interactive Faction Zones */}
                    {overwatchZone && (
                      <div
                        data-testid={`overwatch-cell-${row}-${col}`}
                        title={`Сектор перехвата Штурмовика (${overwatchZone.turnsRemaining}х): автовыстрел в первого вошедшего врага`}
                        className="pointer-events-none absolute inset-0.5 z-[5] flex items-center justify-center rounded border-2 border-dashed border-rose-400/85 bg-rose-600/20 shadow-[inset_0_0_10px_rgba(244,63,94,0.45)]"
                      >
                        <span className="rounded bg-slate-950/85 px-1 text-[7px] font-black text-rose-200">
                          🎯 ОВЕРВОТЧ
                        </span>
                      </div>
                    )}
                    {strangePortalZone && (
                      <div
                        data-testid={`strange-portal-cell-${row}-${col}`}
                        title={`Оранжевый рунический портал Стрэнджа (${strangePortalZone.turnsRemaining}х)`}
                        className="pointer-events-none absolute inset-0.5 z-[6] flex items-center justify-center"
                      >
                        <div className="flex h-[84%] w-[84%] items-center justify-center rounded-full border-2 border-dashed border-orange-400 bg-orange-500/20 shadow-[0_0_12px_rgba(249,115,22,0.75),inset_0_0_8px_rgba(251,191,36,0.55)] animate-spin [animation-duration:6s]">
                          <div className="h-[58%] w-[58%] rounded-full border border-amber-300/90" />
                        </div>
                      </div>
                    )}
                    {spiderWebZone && (
                      <div
                        data-testid={`spider-web-cell-${row}-${col}`}
                        title={`Липкая паутина Человека-паука (${spiderWebZone.turnsRemaining}х): обездвиживает вступившего врага на 1 ход`}
                        className="pointer-events-none absolute inset-0 z-[5] flex items-center justify-center bg-slate-100/15"
                      >
                        <svg viewBox="0 0 40 40" className="h-[88%] w-[88%] opacity-90" fill="none" aria-hidden="true">
                          <line x1="2" y1="2" x2="38" y2="38" stroke="#f8fafc" strokeWidth="1.2" />
                          <line x1="38" y1="2" x2="2" y2="38" stroke="#f8fafc" strokeWidth="1.2" />
                          <line x1="20" y1="1" x2="20" y2="39" stroke="#e2e8f0" strokeWidth="1.1" />
                          <line x1="1" y1="20" x2="39" y2="20" stroke="#e2e8f0" strokeWidth="1.1" />
                          <polygon points="20,6 30,10 34,20 30,30 20,34 10,30 6,20 10,10" stroke="#ffffff" strokeWidth="1.2" />
                          <polygon points="20,13 25,15 27,20 25,25 20,27 15,25 13,20 15,15" stroke="#cbd5e1" strokeWidth="1.1" />
                        </svg>
                      </div>
                    )}
                    {shatteredGroundZone && (
                      <div
                        data-testid={`shattered-cell-${row}-${col}`}
                        title={`Расколотая земля Халка (${shatteredGroundZone.turnsRemaining}х): урон/замедление врагов`}
                        className="pointer-events-none absolute inset-0.5 z-[5] flex items-center justify-center rounded border border-emerald-400/75 bg-emerald-950/45 shadow-[inset_0_0_10px_rgba(74,222,128,0.5)]"
                      >
                        <svg viewBox="0 0 40 40" className="h-[85%] w-[85%]" fill="none" aria-hidden="true">
                          <path d="M4 24 L15 17 L21 25 L36 14 M15 17 L11 6 M21 25 L29 36" stroke="#4ade80" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" />
                        </svg>
                      </div>
                    )}
                    {airstrikeZone && (
                      <div
                        data-testid={`airstrike-cell-${row}-${col}`}
                        title={`Ковровая бомбардировка Старскрима: взрыв в начале следующего хода (${airstrikeZone.damage ?? 34} ур.)!`}
                        className="pointer-events-none absolute inset-0.5 z-[7] flex flex-col items-center justify-center rounded-md border-2 border-amber-400 bg-amber-500/25 shadow-[inset_0_0_14px_rgba(251,191,36,0.75)] animate-pulse"
                      >
                        <span className="text-[11px] leading-none">✈️</span>
                        <span className="mt-0.5 rounded bg-slate-950/90 px-1 text-[7px] font-black text-amber-300">
                          УДАР
                        </span>
                      </div>
                    )}
                    {logicMineZone && (
                      <div
                        data-testid={`logic-mine-cell-${row}-${col}`}
                        title={`Логическая мина Шоквейва (${logicMineZone.turnsRemaining}х): блокирует способности вошедшего врага на 2 хода`}
                        className="pointer-events-none absolute inset-1 z-[6] flex items-center justify-center rounded-lg border-2 border-purple-400 bg-purple-950/60 shadow-[0_0_10px_rgba(168,85,247,0.7)]"
                      >
                        <span className="text-[9px] font-black text-fuchsia-200">⬡ БЛОК</span>
                      </div>
                    )}
                    {laserbeakZone && (
                      <div
                        data-testid={`laserbeak-cell-${row}-${col}`}
                        title={`Автономный дрон Лазербик (${laserbeakZone.turnsRemaining}х): атакует врагов и чинит союзников в конце хода`}
                        className="pointer-events-none absolute inset-1 z-[16] flex flex-col items-center justify-center rounded-full border-2 border-rose-400 bg-slate-950/85 shadow-[0_0_12px_rgba(244,63,94,0.8)] animate-bounce [animation-duration:2.2s]"
                      >
                        <span className="text-[10px] leading-none">🦅</span>
                        <span className="text-[6.5px] font-black text-amber-300">ДРОН {laserbeakZone.turnsRemaining}х</span>
                      </div>
                    )}
                    {glitchHoloZone && (
                      <div
                        data-testid={`glitch-holo-cell-${row}-${col}`}
                        title={`Глитч-голограмма (${glitchHoloZone.turnsRemaining}х): приманка, впитывает удар и взрывается!`}
                        className="pointer-events-none absolute inset-1 z-[15] flex flex-col items-center justify-center rounded-full border-2 border-dashed border-cyan-300 bg-fuchsia-600/30 shadow-[-2px_0_0_rgba(34,211,238,0.85),2px_0_0_rgba(244,63,94,0.85)] animate-pulse"
                      >
                        <span className="text-[8px] font-black text-white">ГЛИТЧ</span>
                        <span className="text-[6.5px] font-bold text-cyan-200">ПРИМАНКА</span>
                      </div>
                    )}
                    {acidPoolZone && (
                      <div
                        data-testid={`acid-pool-cell-${row}-${col}`}
                        title={`Кислотная лужа Учёного (${acidPoolZone.turnsRemaining}х): разъедает броню и наносит урон`}
                        className="pointer-events-none absolute inset-0.5 z-[5] flex flex-col items-center justify-center rounded-md border border-lime-400/80 bg-lime-600/35 shadow-[inset_0_0_10px_rgba(132,204,22,0.75)]"
                      >
                        <span className="text-[10px] leading-none">🧪</span>
                        <span className="rounded bg-slate-950/85 px-1 text-[6.5px] font-black text-lime-200">КИСЛОТА</span>
                      </div>
                    )}
                    {sawBleedZone && (
                      <div
                        data-testid={`saw-bleed-cell-${row}-${col}`}
                        title={`Полоса искр Скибиди-Пилы (${sawBleedZone.turnsRemaining}х): кровотечение и срыв щитов`}
                        className="pointer-events-none absolute inset-0.5 z-[5] flex flex-col items-center justify-center rounded-md border border-orange-400/80 bg-orange-600/30 shadow-[inset_0_0_10px_rgba(249,115,22,0.65)]"
                      >
                        <span className="text-[10px] leading-none">⚙️</span>
                        <span className="rounded bg-slate-950/85 px-1 text-[6.5px] font-black text-orange-200">ИСКРЫ</span>
                      </div>
                    )}

                    {/* Fog of War dark shroud (transforms into Winter Blizzard when Winter Mode is active) */}
                    {state.fogTurns > 0 && !isCellVisibleInFog(pos) && (
                      <div
                        data-testid={winterMode ? 'blizzard-shroud-cell' : 'fog-shroud-cell'}
                        className={`pointer-events-none absolute inset-0 z-[18] flex items-center justify-center backdrop-blur-[1px] ${
                          winterMode ? 'bb-blizzard-shroud' : 'bg-slate-950/75'
                        }`}
                      >
                        {winterMode && (
                          <Snowflake className="h-3.5 w-3.5 text-sky-100/55 animate-pulse" />
                        )}
                      </div>
                    )}

                    {/* Boss red danger telegraph layer */}
                    {hasDangerTelegraph && (
                      <div
                        className={`pointer-events-none absolute inset-0 z-[5] ${
                          hasAdvanceTelegraph ? 'telegraph-advance' : 'telegraph-hazard'
                        }`}
                      >
                        <span className="absolute right-0.5 top-0.5 text-[10px] font-black text-rose-200 drop-shadow-[0_0_4px_#000]">
                          !
                        </span>
                      </div>
                    )}

                    {/* Legal normal move indicator */}
                    {moveOpt && !moveOpt.isAttack && (
                      <div
                        className={`pointer-events-none z-10 rounded-full bg-emerald-400/90 shadow-[0_0_10px_rgba(16,185,129,0.75)] transition-transform group-hover:scale-125 ${
                          isDense ? 'h-2.5 w-2.5' : 'h-3.5 w-3.5'
                        }`}
                      />
                    )}

                    {/* Static Obsidian Block / Turret */}
                    {obstacle && (
                      <div className="relative z-15 h-[84%] w-[84%] drop-shadow-[0_2px_6px_rgba(0,0,0,0.55)]">
                        {obstacle.kind === 'turret' ? (
                          <div
                            className={`flex h-full w-full items-center justify-center rounded-lg border-2 ${
                              obstacle.owner === 'white'
                                ? 'border-blue-400 bg-slate-800 text-blue-300'
                                : obstacle.owner === 'black'
                                  ? 'border-rose-400 bg-slate-900 text-rose-300'
                                  : 'border-amber-400 bg-slate-900 text-amber-300'
                            }`}
                          >
                            <span className="text-xs font-black">Т</span>
                          </div>
                        ) : obstacle.kind === 'reality_debris' ? (
                          <RealityDebrisIcon />
                        ) : obstacle.kind === 'boulder' ? (
                          <BoulderIcon />
                        ) : (
                          <ObsidianBlockIcon />
                        )}
                        <span className="absolute -right-0.5 -bottom-0.5 rounded bg-slate-950/95 px-1 text-[8px] font-black text-purple-200 ring-1 ring-purple-400/60">
                          {obstacle.turnsRemaining}х
                        </span>
                      </div>
                    )}
                  </button>
                );
              })
            )}
          </div>

          {/* Layer 2 (z-15): Multi-tile Boss Sprite Overlay (Boss Raid 2x2 / 8x1 / 1x1 — untouched!) */}
          {isBossMode && state.boss && (
            <div
              style={{
                left: `${state.boss.pos.col * cellPct}%`,
                top: `${state.boss.pos.row * cellPct}%`,
                width: `${state.boss.width * cellPct}%`,
                height: `${state.boss.height * cellPct}%`,
              }}
              className={`pointer-events-none absolute z-15 flex items-center justify-center p-1 transition-all duration-300 ease-out ${
                bossHitFlash ? 'animate-boss-hit' : ''
              } ${sansDodgeAnim && state.boss.id === 'sans' ? 'animate-sans-dodge' : ''}`}
            >
              <BossSprite
                bossId={state.boss.id}
                phase={state.boss.phase}
                className="h-full w-full drop-shadow-[0_0_18px_rgba(239,68,68,0.65)]"
              />
              {holidayMode && <SantaHatOverlay variant={state.boss.id} />}
              {state.boss.id === 'sans' && (
                <div className="absolute -bottom-1 left-1/2 -translate-x-1/2 whitespace-nowrap rounded bg-slate-950/90 px-1.5 py-0.5 text-[9px] font-black text-cyan-300 ring-1 ring-cyan-400/60">
                  Уворот: {state.boss.dodgeCharges}
                </div>
              )}
              {state.boss.id === 'eye_of_cthulhu' && state.boss.phase === 2 && (
                <div className="absolute -top-1 left-1/2 -translate-x-1/2 whitespace-nowrap rounded bg-rose-600 px-1.5 py-0.5 text-[9px] font-black tracking-wider text-white shadow-[0_0_12px_#ef4444]">
                  ФАЗА 2
                </div>
              )}
              {state.boss.id === 'thanos' && state.boss.snapState === 'charging' && (
                <div
                  data-testid="board-thanos-snap-badge"
                  className="absolute -bottom-1 left-1/2 -translate-x-1/2 whitespace-nowrap rounded bg-amber-500 px-1.5 py-0.5 text-[9px] font-black text-slate-950 shadow-[0_0_12px_#facc15] ring-1 ring-white/80"
                >
                  🫰 ЩЕЛЧОК {state.boss.snapDamageTaken ?? 0}/{state.boss.snapDamageRequired ?? 45} ({state.boss.snapTurnsLeft}х)
                </div>
              )}
              {state.boss.id === 'megatron' && (state.boss.cyberShieldTurns ?? 0) > 0 && (
                <div
                  data-testid="board-megatron-shield-badge"
                  className="absolute -bottom-1 left-1/2 -translate-x-1/2 whitespace-nowrap rounded bg-purple-600 px-1.5 py-0.5 text-[9px] font-black text-white shadow-[0_0_12px_#a855f7] ring-1 ring-fuchsia-300/85"
                >
                  🛡️ КИБЕР-ЩИТ ({state.boss.cyberShieldTurns}х)
                </div>
              )}
              {state.boss.id === 'godzilla' && state.boss.alphaScalesActive && (
                <div
                  data-testid="board-godzilla-scales-badge"
                  className="absolute -bottom-1 left-1/2 -translate-x-1/2 whitespace-nowrap rounded bg-sky-600 px-1.5 py-0.5 text-[9px] font-black text-white shadow-[0_0_12px_#38bdf8] ring-1 ring-cyan-200/85"
                >
                  🛡️ ЧЕШУЯ АЛЬФЫ (-25%)
                </div>
              )}
              {state.boss.stunnedTurns && state.boss.stunnedTurns > 0 && (
                <div className="absolute -top-1 left-1/2 -translate-x-1/2 whitespace-nowrap rounded bg-emerald-500 px-1.5 py-0.5 text-[9px] font-black text-slate-950 shadow">
                  💫 ОГЛУШЁН
                </div>
              )}
              {(state.boss.eagleMarkTurns ?? 0) > 0 && (
                <div
                  data-testid="board-boss-eagle-mark"
                  className="absolute left-1 top-1 whitespace-nowrap rounded bg-amber-400/95 px-1 py-0.5 text-[8.5px] font-black text-slate-950 shadow-[0_0_10px_#fbbf24] ring-1 ring-white/80"
                >
                  🦅 +35% ({state.boss.eagleMarkTurns}х)
                </div>
              )}
              {(state.boss.glaiveCurseTurns ?? 0) > 0 && (
                <div
                  data-testid="board-boss-glaive-curse"
                  className="absolute right-1 top-1 whitespace-nowrap rounded bg-purple-600/95 px-1 py-0.5 text-[8.5px] font-black text-amber-200 shadow-[0_0_10px_#a855f7] ring-1 ring-amber-300/80"
                >
                  ⚔️ +30% ({state.boss.glaiveCurseTurns}х)
                </div>
              )}
            </div>
          )}

          {/* Layer 2B (z-16): Multi-tile 2×2 Allied Titan Overlay (Autonomous 2×2 NPC Optimus Prime in Megatron Raid!) */}
          {isBossMode &&
            state.pieces
              .filter((p) => (p.width ?? 1) > 1 || (p.height ?? 1) > 1)
              .map((titan) => {
                const w = Math.max(1, titan.width ?? 1);
                const h = Math.max(1, titan.height ?? 1);
                const leftCol = flipped ? boardSize - (titan.pos.col + w) : titan.pos.col;
                const topRow = flipped ? boardSize - (titan.pos.row + h) : titan.pos.row;
                const hpPct = Math.max(0, Math.min(100, (titan.hp / titan.maxHp) * 100));
                const charge = titan.matrixCharge ?? 0;
                return (
                  <div
                    key={`titan-${titan.id}`}
                    data-testid={`allied-titan-2x2-${titan.id}`}
                    data-row={titan.pos.row}
                    data-col={titan.pos.col}
                    style={{
                      left: `${leftCol * cellPct}%`,
                      top: `${topRow * cellPct}%`,
                      width: `${w * cellPct}%`,
                      height: `${h * cellPct}%`,
                    }}
                    className="pointer-events-none absolute z-[16] p-1 transition-all duration-300 ease-out"
                  >
                    <div className="relative flex h-full w-full flex-col items-center justify-center rounded-xl border-2 border-sky-400/90 bg-gradient-to-b from-sky-950/60 via-blue-950/50 to-slate-950/75 shadow-[0_0_24px_rgba(56,189,248,0.5),inset_0_0_14px_rgba(250,204,21,0.22)] ring-1 ring-amber-300/75">
                      <OptimusTitanSprite
                        matrixCharged={charge >= 2}
                        className="h-[88%] w-[88%] drop-shadow-[0_4px_12px_rgba(56,189,248,0.6)]"
                      />
                      {/* Top Allied Titan Badge */}
                      <div
                        data-testid={`player-ally-badge-${titan.id}`}
                        className="absolute -top-1.5 left-1/2 -translate-x-1/2 whitespace-nowrap rounded-full bg-gradient-to-r from-sky-600 via-blue-600 to-amber-500 px-2 py-0.5 text-[8px] font-black uppercase tracking-wider text-white ring-1 ring-amber-200/90 shadow-[0_0_10px_rgba(56,189,248,0.7)]"
                      >
                        ОПТИМУС 2×2
                      </div>
                      {/* Bottom HP Bar + Matrix Charge Pips */}
                      <div className="absolute bottom-1 left-1.5 right-1.5 space-y-0.5 rounded-md bg-slate-950/90 px-1.5 py-0.5 ring-1 ring-sky-400/55">
                        <div className="flex items-center justify-between text-[7.5px] font-black leading-none">
                          <span className="text-emerald-300">
                            {titan.hp}/{titan.maxHp}
                          </span>
                          <span
                            data-testid={`player-ally-matrix-${titan.id}`}
                            className="text-amber-300"
                          >
                            ⚡{charge}/3
                          </span>
                        </div>
                        <div className="h-1.5 w-full overflow-hidden rounded-full bg-slate-800">
                          <div
                            className={`h-full transition-all duration-300 ${
                              hpPct > 50
                                ? 'bg-gradient-to-r from-sky-400 to-emerald-400'
                                : hpPct > 25
                                  ? 'bg-amber-400'
                                  : 'bg-rose-500'
                            }`}
                            style={{ width: `${hpPct}%` }}
                          />
                        </div>
                      </div>
                    </div>
                  </div>
                );
              })}

          {/* Layer 3 (z-20): GPU-Composited Piece, Minion & Neutral Entity Animation Layer (Chessground pattern) */}
          <div
            data-testid="piece-anim-layer"
            className="pointer-events-none absolute inset-0 z-20 overflow-hidden"
          >
            {/* Boss Raid Minions */}
            {state.minions.map((minion) => {
              const { visualRow, visualCol } = visualCoords(minion.pos);
              return (
                <div
                  key={minion.id}
                  style={{
                    width: `${cellPct}%`,
                    height: `${cellPct}%`,
                    transform: `translate3d(${visualCol * 100}%, ${visualRow * 100}%, 0)`,
                  }}
                  className={`absolute top-0 left-0 flex items-center justify-center ${
                    skipGlide ? 'bb-piece-no-glide' : 'bb-piece-glide'
                  }`}
                >
                  <div className="relative flex h-[86%] w-[86%] flex-col items-center justify-center">
                    <ServantIcon className="h-full w-full drop-shadow-[0_2px_8px_rgba(239,68,68,0.65)]" />
                    {minion.frozenTurns > 0 && (
                      <div className="absolute inset-0 flex items-center justify-center rounded-full bg-sky-400/30 ring-2 ring-sky-300">
                        <Snowflake className="h-4 w-4 text-sky-100" />
                      </div>
                    )}
                    <div className="absolute -bottom-0.5 left-1 right-1 h-1.5 overflow-hidden rounded-full bg-slate-950/90 ring-1 ring-rose-500/50">
                      <div
                        className="h-full bg-rose-500 transition-all"
                        style={{ width: `${(minion.hp / minion.maxHp) * 100}%` }}
                      />
                    </div>
                  </div>
                </div>
              );
            })}

            {/* Neutral Entities (Madness Corpse / Event Chickens) */}
            {(state.neutrals ?? []).map((neutral) => {
              const { visualRow, visualCol } = visualCoords(neutral.pos);
              const isCorpseSelected = selectedCorpseId === neutral.id;
              return (
                <div
                  key={neutral.id}
                  data-testid={`neutral-${neutral.id}`}
                  data-neutral-kind={neutral.kind}
                  data-row={neutral.pos.row}
                  data-col={neutral.pos.col}
                  style={{
                    width: `${cellPct}%`,
                    height: `${cellPct}%`,
                    transform: `translate3d(${visualCol * 100}%, ${visualRow * 100}%, 0)`,
                  }}
                  className={`absolute top-0 left-0 flex items-center justify-center ${
                    skipGlide ? 'bb-piece-no-glide' : 'bb-piece-glide'
                  }`}
                >
                  <div
                    className={`relative flex h-[82%] w-[82%] items-center justify-center rounded-full border-2 shadow-md transition ${
                      isCorpseSelected
                        ? 'scale-105 border-amber-300 bg-amber-950/95 text-amber-200 ring-2 ring-amber-400/80 shadow-[0_0_16px_rgba(251,191,36,0.75)]'
                        : neutral.kind === 'corpse'
                          ? 'border-amber-500/80 bg-stone-900/95 text-amber-300'
                          : 'border-yellow-300/90 bg-amber-950/90 text-yellow-200'
                    }`}
                  >
                    {neutral.kind === 'corpse' ? (
                      <Skull className={isDense ? 'h-3.5 w-3.5' : 'h-5 w-5'} />
                    ) : (
                      <span className={isDense ? 'text-[10px]' : 'text-sm'}>🐔</span>
                    )}
                    {neutral.kind === 'corpse' && neutral.tamedThisTurn && (
                      <span
                        title="Труп под приказом в этом раунде"
                        className="absolute -top-0.5 -left-0.5 flex h-3.5 w-3.5 items-center justify-center rounded-full bg-emerald-500 text-[8px] font-black text-slate-950 shadow"
                      >
                        ✓
                      </span>
                    )}
                    <span className="absolute -right-0.5 -bottom-0.5 rounded bg-slate-950/95 px-0.5 text-[7.5px] font-black text-amber-200">
                      {neutral.turnsRemaining}х
                    </span>
                  </div>
                </div>
              );
            })}

            {/* Playable Pieces (1×1 units; 2×2 allied titans render in Layer 2B above) */}
            {state.pieces
              .filter((piece) => (piece.width ?? 1) === 1 && (piece.height ?? 1) === 1)
              .map((piece) => {
              if (
                state.fogTurns > 0 &&
                piece.team !== effectiveViewer &&
                !isCellVisibleInFog(piece.pos)
              ) {
                return null;
              }
              const { visualRow, visualCol } = visualCoords(piece.pos);
              const isSelected = Boolean(selectedPiece && selectedPiece.id === piece.id);
              const isKingInCheck = Boolean(
                piece.type === 'king' && state.inCheckTeam === piece.team
              );
              const isLunging = Boolean(lungeAnim && lungeAnim.pieceId === piece.id);
              const isTeleportPop = Boolean(
                lastMove?.kind === 'teleport' && lastMove.pieceId === piece.id
              );
              const lungeSign = flipped ? -1 : 1;
              const lungePx = isDense ? 32 : 54;
              const lungeStyle =
                isLunging && lungeAnim
                  ? ({
                      '--lunge-x': `${lungeAnim.dxTiles * lungePx * lungeSign}px`,
                      '--lunge-y': `${lungeAnim.dyTiles * lungePx * lungeSign}px`,
                    } as React.CSSProperties)
                  : undefined;

              const activeCds = getActiveAbilities(piece)
                .map((a) => getAbilityCooldown(piece, a.id))
                .filter((v) => v > 0);

              return (
                <div
                  key={piece.id}
                  data-testid={`piece-${piece.id}`}
                  style={{
                    width: `${cellPct}%`,
                    height: `${cellPct}%`,
                    transform: `translate3d(${visualCol * 100}%, ${visualRow * 100}%, 0)`,
                  }}
                  className={`absolute top-0 left-0 flex items-center justify-center ${
                    skipGlide ? 'bb-piece-no-glide' : 'bb-piece-glide'
                  } ${isLunging ? 'z-30' : ''}`}
                >
                  <div
                    style={lungeStyle}
                    className={`relative flex h-[88%] w-[88%] items-center justify-center rounded-full transition-transform duration-150 ${
                      isLunging ? 'animate-piece-lunge' : ''
                    } ${isTeleportPop ? 'animate-teleport-pop' : ''} ${
                      piece.sandevistanActive
                        ? 'sandevistan-active-ring scale-105'
                        : piece.furyActive || (piece.extraMovesLeft ?? 0) > 0
                          ? piece.extraMoveSource === 'event_holiday'
                            ? 'ring-2 ring-amber-400 shadow-[0_0_12px_rgba(251,191,36,0.7)] scale-105'
                            : 'ring-2 ring-rose-500 shadow-[0_0_12px_rgba(244,63,94,0.7)] scale-105'
                          : isSelected
                            ? 'scale-105'
                            : ''
                    } ${
                      isBossMode && !piece.isBossAlly && piece.hasActedThisTurn && !piece.sandevistanActive
                        ? 'opacity-65 saturate-50'
                        : ''
                    } ${piece.disguisedTurns && piece.disguisedTurns > 0 ? 'opacity-75 ring-2 ring-indigo-400' : ''} ${
                      (piece.quantumRealmTurns ?? 0) > 0
                        ? 'scale-50 opacity-75 ring-2 ring-cyan-300 shadow-[0_0_16px_rgba(34,211,238,0.9)]'
                        : ''
                    } ${
                      (piece.forceReflectTurns ?? 0) > 0
                        ? 'ring-2 ring-sky-300 shadow-[0_0_14px_rgba(56,189,248,0.85)]'
                        : ''
                    } ${
                      (piece.kobaCounterTurns ?? 0) > 0
                        ? 'ring-2 ring-orange-400 shadow-[0_0_12px_rgba(249,115,22,0.8)]'
                        : ''
                    } ${
                      (piece.packOnslaughtTurns ?? 0) > 0
                        ? 'ring-2 ring-amber-300 shadow-[0_0_12px_rgba(250,204,21,0.75)]'
                        : ''
                    }`}
                  >
                    <CharacterIcon
                      type={piece.type}
                      unitId={piece.unitId}
                      team={piece.team}
                      trickyPhase={piece.trickyPhase}
                      showRaidCrown={isBossMode && isKingUnit(piece)}
                      className="h-full w-full drop-shadow-[0_3px_6px_rgba(0,0,0,0.6)]"
                    />

                    {/* Universal Winter Snow Cap / Frost Rim & New Year Santa Hat on Kings */}
                    {holidayMode && isKingUnit(piece) ? (
                      <>
                        <PieceSnowCapOverlay rimOnly />
                        <SantaHatOverlay variant="king" />
                      </>
                    ) : (
                      winterMode && <PieceSnowCapOverlay />
                    )}

                    {/* Golden Crown Marker on Player King in Boss Raid (never on Boss Allies!) */}
                    {isBossMode && isKingUnit(piece) && (
                      <div
                        className={`absolute -top-2 left-1/2 -translate-x-1/2 rounded-full bg-amber-400 text-slate-950 shadow-[0_0_10px_#fbbf24] ${
                          isDense ? 'px-0.5 py-0' : 'px-1 py-0.5'
                        }`}
                      >
                        <Crown className={`${isDense ? 'h-2.5 w-2.5' : 'h-3 w-3'} fill-slate-950`} />
                      </div>
                    )}

                    {/* Canonical Boss Ally marker in Boss Raid */}
                    {isBossMode && piece.isBossAlly && (
                      <div
                        data-testid={`boss-ally-badge-${piece.id}`}
                        className="absolute -top-1.5 left-1/2 -translate-x-1/2 whitespace-nowrap rounded bg-rose-700/95 px-1 py-0 text-[7px] font-black uppercase tracking-wider text-white ring-1 ring-rose-300/70"
                      >
                        БОСС
                      </div>
                    )}

                    {/* Autonomous Player NPC Ally badge (Optimus Prime in Megatron Raid) */}
                    {isBossMode && piece.isPlayerAlly && (
                      <>
                        <div
                          data-testid={`player-ally-badge-${piece.id}`}
                          className="absolute -top-1.5 left-1/2 -translate-x-1/2 whitespace-nowrap rounded bg-gradient-to-r from-sky-600 to-blue-700 px-1 py-0 text-[7px] font-black uppercase tracking-wider text-amber-200 ring-1 ring-amber-300/85 shadow-[0_0_8px_rgba(56,189,248,0.6)]"
                        >
                          СОЮЗНИК
                        </div>
                        <div
                          data-testid={`player-ally-matrix-${piece.id}`}
                          className="absolute -right-1 top-1/2 -translate-y-1/2 rounded bg-slate-950/95 px-1 py-0 text-[7.5px] font-black text-amber-300 ring-1 ring-sky-400/70"
                        >
                          ⚡{piece.matrixCharge ?? 0}/3
                        </div>
                      </>
                    )}

                    {/* CHECK badge */}
                    {isKingInCheck && (
                      <div
                        className={`absolute -top-2 left-1/2 -translate-x-1/2 animate-bounce whitespace-nowrap rounded bg-rose-600 font-black tracking-wider text-white shadow-[0_0_8px_#ef4444] ${
                          isDense ? 'px-0.5 py-0 text-[6.5px]' : 'px-1 py-0.5 text-[8px]'
                        }`}
                      >
                        ШАХ!
                      </div>
                    )}

                    {/* King Passive Shield (Myers / Jebus / Yoda / Ebony Maw — never on Boss Allies!) */}
                    {isKingUnit(piece) && !piece.passiveUsed && !isDense && (
                      <div className="absolute -right-0.5 -top-0.5 flex h-4 w-4 items-center justify-center rounded-full bg-amber-500 text-slate-950 shadow">
                        <ShieldAlert className="h-2.5 w-2.5" />
                      </div>
                    )}

                    {/* Sandevistan Active Counter (David ONLY) */}
                    {piece.sandevistanActive && (
                      <div
                        className={`absolute -left-1 -top-1 flex items-center gap-0.5 rounded-full bg-lime-400 font-black text-slate-950 shadow ${
                          isDense ? 'px-0.5 py-0 text-[7px]' : 'px-1 py-0.5 text-[9px]'
                        }`}
                      >
                        <Zap className={`${isDense ? 'h-2 w-2' : 'h-2.5 w-2.5'} fill-slate-950`} />
                        {piece.sandevistanMovesLeft || 2}
                      </div>
                    )}

                    {/* Holiday / Madness Rage ×2 Counter (distinct visual, NEVER Sandevistan!) */}
                    {!piece.sandevistanActive &&
                      (piece.furyActive || (piece.extraMovesLeft ?? 0) > 0) && (
                        <div
                          className={`absolute -left-1 -top-1 flex items-center gap-0.5 rounded-full font-black shadow ${
                            piece.extraMoveSource === 'event_holiday'
                              ? 'bg-amber-400 text-slate-950'
                              : 'bg-rose-500 text-white'
                          } ${isDense ? 'px-0.5 py-0 text-[7px]' : 'px-1 py-0.5 text-[8.5px]'}`}
                        >
                          <span>{piece.extraMoveSource === 'event_holiday' ? '🎉' : '🔥'}</span>
                          <span>{piece.extraMovesLeft && piece.extraMovesLeft > 0 ? piece.extraMovesLeft : 2}</span>
                        </div>
                      )}

                    {/* Disguise / Invulnerable / Armor micro-indicators */}
                    {piece.invulnerableTurns && piece.invulnerableTurns > 0 && (
                      <div className="absolute -left-0.5 -bottom-0.5 flex h-3.5 w-3.5 items-center justify-center rounded-full bg-amber-400 text-slate-950">
                        <Shield className="h-2.5 w-2.5" />
                      </div>
                    )}
                    {piece.disguisedTurns && piece.disguisedTurns > 0 && (
                      <div className="absolute -left-0.5 -bottom-0.5 flex h-3.5 w-3.5 items-center justify-center rounded-full bg-indigo-500 text-white">
                        <EyeOff className="h-2.5 w-2.5" />
                      </div>
                    )}
                    {typeof piece.armorStacks === 'number' && piece.armorStacks > 0 && (
                      <span
                        className={`absolute -left-0.5 -bottom-0.5 rounded-full bg-slate-900 font-black text-amber-300 ring-1 ring-amber-400 ${
                          isDense ? 'px-0.5 text-[6.5px]' : 'px-1 text-[8px]'
                        }`}
                      >
                        🛡{piece.armorStacks}
                      </span>
                    )}
                    {(piece.catMutationTurns ?? 0) > 0 && (
                      <span
                        data-testid={`cat-mutation-${piece.id}`}
                        className={`absolute -left-0.5 -top-0.5 rounded-full bg-lime-950/95 font-black text-lime-300 ring-1 ring-lime-400 ${
                          isDense ? 'px-0.5 text-[6.5px]' : 'px-1 text-[8px]'
                        }`}
                      >
                        🐱{piece.catShieldActive ? '🛡' : ''}
                      </span>
                    )}
                    {(piece.karmaDamage ?? 0) > 0 && (
                      <span
                        data-testid={`karma-${piece.id}`}
                        title={`Карма (KR): -${piece.karmaDamage} HP в начале следующего хода`}
                        className={`absolute -left-0.5 -bottom-0.5 rounded bg-fuchsia-950/95 font-mono font-black tracking-tighter text-fuchsia-200 ring-1 ring-fuchsia-400 shadow-[0_0_8px_rgba(217,70,239,0.75)] ${
                          isDense ? 'px-0.5 text-[6.5px]' : 'px-1 text-[8px]'
                        }`}
                      >
                        KR
                      </span>
                    )}
                    {(piece.eagleMarkTurns ?? 0) > 0 && (
                      <span
                        title="Метка орла: +35% урона от всех союзников"
                        className="absolute -right-0.5 -bottom-0.5 rounded bg-amber-400 px-0.5 text-[7px] font-black text-slate-950 shadow"
                      >
                        🦅
                      </span>
                    )}
                    {(piece.glaiveCurseTurns ?? 0) > 0 && (
                      <span
                        title="Проклятие глефы: +30% входящего урона"
                        className="absolute -left-0.5 -top-0.5 rounded bg-purple-700 px-0.5 text-[7px] font-black text-amber-200 ring-1 ring-amber-300"
                      >
                        ⚔️
                      </span>
                    )}
                    {(piece.forceReflectTurns ?? 0) > 0 && (
                      <span
                        title="Отражение Силы: отражает 1-й дальний удар во врага"
                        className="absolute -right-0.5 -bottom-0.5 rounded bg-sky-500 px-0.5 text-[7px] font-black text-slate-950 ring-1 ring-white"
                      >
                        🛡⚡
                      </span>
                    )}

                    {/* Cooldown micro-badge (compact on 10x10 / 12x12) */}
                    {activeCds.length > 0 && (
                      <span
                        className={`absolute -top-0.5 flex items-center justify-center rounded-full bg-slate-950/95 font-black text-amber-300 ring-1 ring-amber-400/70 ${
                          piece.type === 'king' ? '-left-0.5' : '-right-0.5'
                        } ${
                          isDense
                            ? 'h-3 min-w-3 px-0.5 text-[6.5px]'
                            : 'h-4 min-w-4 px-1 text-[8.5px]'
                        }`}
                      >
                        {activeCds.join('·')}
                      </span>
                    )}

                    {/* Frozen / Stunned Overlay */}
                    {(piece.frozenTurns > 0 || (piece.stunnedTurns ?? 0) > 0) && (
                      <div className="absolute inset-0 flex items-center justify-center rounded-full bg-sky-400/35 ring-2 ring-sky-300 backdrop-blur-[1px]">
                        <Snowflake className={isDense ? 'h-3 w-3 text-white' : 'h-5 w-5 text-white'} />
                      </div>
                    )}

                    {/* "2 Lives" Mode Indicator (compact pips on 10x10/12x12) */}
                    {!isBossMode && piece.maxLives && piece.maxLives > 1 && (
                      <div
                        data-testid={`lives-${piece.id}`}
                        className={`absolute -bottom-0.5 left-1/2 flex -translate-x-1/2 items-center gap-0.5 rounded-full bg-slate-950/90 ring-1 ring-rose-400/60 ${
                          isDense ? 'px-0.5 py-0' : 'px-1 py-0.5'
                        }`}
                      >
                        {Array.from({ length: piece.maxLives }).map((_, i) => (
                          <Heart
                            key={i}
                            className={`${isDense ? 'h-2 w-2' : 'h-2.5 w-2.5'} ${
                              i < (piece.lives ?? 0)
                                ? 'fill-rose-500 text-rose-400'
                                : 'text-slate-600'
                            }`}
                          />
                        ))}
                      </div>
                    )}

                    {/* HP Bar in Boss Raid (crimson for Boss Allies, emerald->rose for Player Squad) */}
                    {isBossMode && (
                      <div className="absolute -bottom-0.5 left-0.5 right-0.5 h-1.5 overflow-hidden rounded-full bg-slate-950/95 ring-1 ring-white/25">
                        <div
                          className={`h-full transition-all duration-300 ${
                            piece.isBossAlly
                              ? 'bg-gradient-to-r from-rose-600 to-fuchsia-500'
                              : piece.hp / piece.maxHp > 0.5
                                ? 'bg-emerald-400'
                                : piece.hp / piece.maxHp > 0.25
                                  ? 'bg-amber-400'
                                  : 'bg-rose-500'
                          }`}
                          style={{ width: `${Math.max(0, (piece.hp / piece.maxHp) * 100)}%` }}
                        />
                      </div>
                    )}
                  </div>
                </div>
              );
            })}
          </div>

          {/* Layer 4 (z-25): Occupied Blood Corner Badges, Legal Attack Rings & Ability Target Reticles (always visible ABOVE pieces & bosses!) */}
          <div className="pointer-events-none absolute inset-0 z-25">
            {(() => {
              // Deduplicate blood zones by cell (keep highest turnsRemaining) so stacked kills never render duplicate badges
              const bloodByCell = new Map<string, (typeof state.zones)[number]>();
              for (const z of state.zones ?? []) {
                if (z.kind !== 'blood') continue;
                const k = posKey(z.pos);
                const prev = bloodByCell.get(k);
                if (!prev || z.turnsRemaining > prev.turnsRemaining) {
                  bloodByCell.set(k, z);
                }
              }
              return Array.from(bloodByCell.values()).map((z) => {
                if (state.fogTurns > 0 && !isCellVisibleInFog(z.pos)) {
                  return null;
                }
                const hasPiece = Boolean(getPieceAt(state, z.pos));
                const hasMinionOrBoss = Boolean(
                  getMinionAt(state, z.pos) || (isBossMode && isBossAt(state.boss, z.pos))
                );
                const hasNeutralOrObstacle = Boolean(
                  getNeutralAt(state, z.pos) || getObstacleAt(state, z.pos)
                );
                if (!hasPiece && !hasMinionOrBoss && !hasNeutralOrObstacle) {
                  return null;
                }
                const { visualRow, visualCol } = visualCoords(z.pos);
                // Pieces leave bottom-right 100% free; Obstacles & Neutrals put their own turn badge at bottom-right -> use top-left for them!
                const cornerClass =
                  !hasPiece && !hasMinionOrBoss && hasNeutralOrObstacle
                    ? 'top-0.5 left-0.5'
                    : 'right-0.5 bottom-0.5';

                return (
                  <div
                    key={`blood-occ-${posKey(z.pos)}`}
                    style={{
                      left: `${visualCol * cellPct}%`,
                      top: `${visualRow * cellPct}%`,
                      width: `${cellPct}%`,
                      height: `${cellPct}%`,
                    }}
                    className="absolute"
                  >
                    <div
                      data-testid="blood-corner-badge"
                      data-blood-pos={`${z.pos.row}-${z.pos.col}`}
                      title={`Пятно крови («Правила Маднесса»): ещё ${z.turnsRemaining} ход(а) — шаг сюда даёт «Ярость»`}
                      className={`absolute ${cornerClass} flex items-center gap-0.5 rounded-full bg-rose-950/95 font-black leading-none text-rose-100 ring-1 ring-rose-400 shadow-[0_1px_5px_rgba(0,0,0,0.9)] ${
                        isDense
                          ? 'p-0.5'
                          : 'px-0.5 py-0.5 text-[7px] sm:px-1 sm:py-0.5 sm:text-[8px]'
                      }`}
                    >
                      <BloodDropIcon
                        className={isDense ? 'h-2 w-2 sm:h-2.5 sm:w-2.5' : 'h-2.5 w-2.5 sm:h-3 sm:w-3'}
                      />
                      {!isDense && <span>{z.turnsRemaining}х</span>}
                    </div>
                  </div>
                );
              });
            })()}

            {!abilityMode &&
              legalMoves
                .filter((m) => m.isAttack)
                .map((m) => {
                  const { visualRow, visualCol } = visualCoords(m.to);
                  return (
                    <div
                      key={`atk-${posKey(m.to)}`}
                      style={{
                        left: `${visualCol * cellPct}%`,
                        top: `${visualRow * cellPct}%`,
                        width: `${cellPct}%`,
                        height: `${cellPct}%`,
                      }}
                      className="absolute p-0.5 sm:p-1"
                    >
                      <div className="h-full w-full rounded-lg border-2 border-emerald-400 shadow-[0_0_12px_rgba(52,211,153,0.7),inset_0_0_8px_rgba(52,211,153,0.35)]" />
                    </div>
                  );
                })}

            {abilityMode &&
              abilityTargets.map((t) => {
                const { visualRow, visualCol } = visualCoords(t);
                const isCorpseMode = Boolean(selectedCorpseId);
                const isCorpseAttackTarget =
                  isCorpseMode &&
                  Boolean(
                    getPieceAt(state, t) ||
                      getObstacleAt(state, t)?.kind === 'turret'
                  );

                return (
                  <div
                    key={`ab-${posKey(t)}`}
                    data-corpse-target={
                      isCorpseMode ? (isCorpseAttackTarget ? 'attack' : 'move') : undefined
                    }
                    style={{
                      left: `${visualCol * cellPct}%`,
                      top: `${visualRow * cellPct}%`,
                      width: `${cellPct}%`,
                      height: `${cellPct}%`,
                    }}
                    className="absolute p-0.5 sm:p-1"
                  >
                    {isCorpseMode ? (
                      isCorpseAttackTarget ? (
                        <div className="flex h-full w-full items-center justify-center rounded-lg border-2 border-rose-400 bg-rose-500/35 shadow-[0_0_14px_rgba(244,63,94,0.7),inset_0_0_10px_rgba(244,63,94,0.4)]">
                          <Skull
                            className={`text-rose-100 drop-shadow-[0_0_6px_#f43f5e] ${
                              isDense ? 'h-3 w-3' : 'h-4 w-4'
                            }`}
                          />
                        </div>
                      ) : (
                        <div className="flex h-full w-full items-center justify-center rounded-lg border-2 border-emerald-400 bg-emerald-500/25 shadow-[0_0_10px_rgba(16,185,129,0.5)]">
                          <div
                            className={`rounded-full bg-emerald-300 shadow-[0_0_8px_#34d399] ${
                              isDense ? 'h-2.5 w-2.5' : 'h-3.5 w-3.5'
                            }`}
                          />
                        </div>
                      )
                    ) : (
                      <div className="flex h-full w-full items-center justify-center rounded-lg border-2 border-dashed border-amber-300 bg-amber-400/20">
                        <div
                          className={`rounded-full bg-amber-300 shadow-[0_0_8px_#fbbf24] ${
                            isDense ? 'h-2 w-2' : 'h-3 w-3'
                          }`}
                        />
                      </div>
                    )}
                  </div>
                );
              })}
          </div>

          {/* Layer 5 (z-30): Vector Beams, Bursts & Sandevistan Afterimages */}
          <VfxOverlay
            beams={beams}
            bursts={bursts}
            afterimages={afterimages}
            boardSize={boardSize}
            flipped={flipped}
            winterMode={winterMode}
            holidayMode={holidayMode}
          />

          {/* Layer 6 (z-40): Floating Damage & Status Numbers */}
          <FloatingNumbers popups={popups} boardSize={boardSize} flipped={flipped} />
        </div>
      </div>
    </div>
  );
};

import React, { useMemo } from 'react';
import {
  BOARD_SIZE,
  FILE_LABELS,
  RANK_LABELS,
  getMinionAt,
  getObstacleAt,
  getPieceAt,
  isBossAt,
  posKey,
  samePos,
} from '../engine/board';
import { getAbilityCooldown, getActiveAbilities } from '../engine/characters';
import { GameState, MoveOption, Piece, Pos, TelegraphZone } from '../engine/types';
import { Crown, ShieldAlert, Snowflake, Zap } from 'lucide-react';
import { BossSprite, GasterBlasterIcon } from './svg/BossIcons';
import { CharacterIcon, ObsidianBlockIcon, ServantIcon } from './svg/CharacterIcons';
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
  legalMoves: MoveOption[];
  abilityMode: boolean;
  abilityTargets: Pos[];
  lastMove: { from: Pos; to: Pos } | null;
  lungeAnim: ActiveLungeAnim | null;
  bossHitFlash: boolean;
  sansDodgeAnim: boolean;
  boardShake: boolean;
  beams: ActiveBeamVfx[];
  bursts: ActiveBurstVfx[];
  afterimages: ActiveAfterimageVfx[];
  popups: FloatingPopup[];
  flipped?: boolean;
  onCellClick: (pos: Pos) => void;
  onHoverEntity: (entity: HoveredEntity | null) => void;
}

export const ChessBoard: React.FC<ChessBoardProps> = ({
  state,
  selectedPiece,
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
  onCellClick,
  onHoverEntity,
}) => {
  const isBossMode = state.mode === 'boss_raid';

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
        ? Array.from({ length: BOARD_SIZE }, (_, i) => BOARD_SIZE - 1 - i)
        : Array.from({ length: BOARD_SIZE }, (_, i) => i),
    [flipped]
  );
  const cols = useMemo(
    () =>
      flipped
        ? Array.from({ length: BOARD_SIZE }, (_, i) => BOARD_SIZE - 1 - i)
        : Array.from({ length: BOARD_SIZE }, (_, i) => i),
    [flipped]
  );
  const displayRanks = useMemo(
    () => (flipped ? [...RANK_LABELS].reverse() : [...RANK_LABELS]),
    [flipped]
  );
  const displayFiles = useMemo(
    () => (flipped ? [...FILE_LABELS].reverse() : [...FILE_LABELS]),
    [flipped]
  );

  return (
    <div className="touch-game-surface relative mx-auto w-full max-w-[660px] select-none pl-4 pb-4 sm:pl-6 sm:pb-6">
      {/* High-contrast Left Rank Rail (8–1 or 1–8 when flipped) */}
      <div
        data-testid="rank-rail"
        className="pointer-events-none absolute top-0 bottom-4 left-0 flex w-4 flex-col justify-around py-0.5 text-center sm:bottom-6 sm:w-6 sm:py-1"
        aria-hidden="true"
      >
        {displayRanks.map((rank) => (
          <span
            key={rank}
            className="text-[10px] font-extrabold tracking-wide text-cyan-200/95 drop-shadow-[0_0_6px_rgba(34,211,238,0.45)] sm:text-xs"
          >
            {rank}
          </span>
        ))}
      </div>

      {/* High-contrast Bottom File Rail (a–h or h–a when flipped) */}
      <div
        data-testid="file-rail"
        className="pointer-events-none absolute right-0 bottom-0 left-4 flex h-4 items-center justify-around px-0.5 sm:left-6 sm:h-6 sm:px-1"
        aria-hidden="true"
      >
        {displayFiles.map((file) => (
          <span
            key={file}
            className="text-[10px] font-extrabold tracking-wide text-cyan-200/95 drop-shadow-[0_0_6px_rgba(34,211,238,0.45)] sm:text-xs"
          >
            {file}
          </span>
        ))}
      </div>

      {/* Inner Board Container (anchored cleanly inside the coordinate rails) */}
      <div className="relative w-full">
        {/* Sans Gaster Blaster edge indicators (compact & unclipped at 360px, full size on sm+) */}
        {gasterEdgeCannons.map((zone) => {
          if (zone.axis === 'col' && zone.lineIndex !== undefined) {
            return (
              <div
                key={`gb-col-${zone.id}`}
                data-testid={`gaster-col-${zone.lineIndex}`}
                style={{ left: `${(zone.lineIndex + 0.5) * 12.5}%` }}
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
                style={{ top: `${(zone.lineIndex + 0.5) * 12.5}%` }}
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

        {/* Outer neon arcade board frame */}
        <div
          className={`relative aspect-square w-full overflow-hidden rounded-2xl border-2 border-cyan-500/45 bg-obsidian-950 shadow-[0_0_45px_rgba(34,211,238,0.18),inset_0_0_25px_rgba(15,23,42,0.9)] ${
            boardShake ? 'animate-board-shake' : ''
          }`}
        >
        {/* 8x8 Grid */}
        <div className="grid h-full w-full grid-cols-8 grid-rows-8">
          {rows.map((row) =>
            cols.map((col) => {
              const pos: Pos = { row, col };
              const key = posKey(pos);
              const isDark = (row + col) % 2 === 1;

              const piece = getPieceAt(state, pos);
              const obstacle = getObstacleAt(state, pos);
              const minion = getMinionAt(state, pos);
              const bossHere = isBossMode && isBossAt(state.boss, pos);

              const isSelected = Boolean(selectedPiece && samePos(selectedPiece.pos, pos));
              const moveOpt = !abilityMode ? legalMoveMap.get(key) : undefined;
              const isAbilityTarget = abilityMode && abilityTargetSet.has(key);
              const telegraphs = telegraphMap.get(key) ?? [];
              const hasAdvanceTelegraph = telegraphs.some((t) => t.kind === 'wall_advance');
              const hasDangerTelegraph = telegraphs.length > 0;
              const isLastMoveTile = Boolean(
                lastMove && (samePos(lastMove.from, pos) || samePos(lastMove.to, pos))
              );
              const isKingInCheck = Boolean(
                piece && piece.type === 'king' && state.inCheckTeam === piece.team
              );

              const handleEnter = () => {
                if (piece) onHoverEntity({ kind: 'piece', piece, isBossMode });
                else if (minion) onHoverEntity({ kind: 'minion', minion });
                else if (obstacle) onHoverEntity({ kind: 'obstacle', obstacle });
                else if (bossHere && state.boss) onHoverEntity({ kind: 'boss', boss: state.boss });
                else onHoverEntity(null);
              };

              // Compute bounce lunge offset in pixels if this piece is lunging
              const isLunging = Boolean(piece && lungeAnim && lungeAnim.pieceId === piece.id);
              const lungeSign = flipped ? -1 : 1;
              const lungeStyle =
                isLunging && lungeAnim
                  ? ({
                      '--lunge-x': `${lungeAnim.dxTiles * 54 * lungeSign}px`,
                      '--lunge-y': `${lungeAnim.dyTiles * 54 * lungeSign}px`,
                    } as React.CSSProperties)
                  : undefined;

              return (
                <button
                  key={key}
                  type="button"
                  data-testid={`cell-${row}-${col}`}
                  onClick={() => onCellClick(pos)}
                  onMouseEnter={handleEnter}
                  onMouseLeave={() => onHoverEntity(null)}
                  className={`group relative flex h-full w-full items-center justify-center border border-slate-800/35 transition-colors duration-150 focus:outline-none ${
                    isDark ? 'bg-[#10172d]' : 'bg-[#192445]'
                  } ${isLastMoveTile ? 'ring-1 ring-inset ring-cyan-400/35' : ''} ${
                    isSelected
                      ? 'bg-cyan-500/25 ring-2 ring-inset ring-cyan-300 shadow-[inset_0_0_18px_rgba(34,211,238,0.5)]'
                      : ''
                  } ${
                    isAbilityTarget
                      ? 'cursor-crosshair bg-fuchsia-500/25 ring-2 ring-inset ring-amber-400 shadow-[inset_0_0_20px_rgba(245,158,11,0.55)] hover:bg-amber-400/35'
                      : moveOpt
                        ? 'cursor-pointer hover:bg-emerald-400/20'
                        : piece || bossHere || minion
                          ? 'cursor-pointer'
                          : 'cursor-default'
                  }`}
                >
                  {/* Boss red danger telegraph layer (below pieces/sprites, above base tile) */}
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
                    <div className="pointer-events-none z-10 h-3.5 w-3.5 rounded-full bg-emerald-400/85 shadow-[0_0_12px_#34d399] transition-transform group-hover:scale-125" />
                  )}

                  {/* Legal attack target ring (also visible over multi-tile boss cells!) */}
                  {moveOpt && moveOpt.isAttack && (
                    <div className="pointer-events-none absolute inset-1 z-25 rounded-lg border-2 border-emerald-300 shadow-[0_0_14px_#34d399,inset_0_0_10px_rgba(52,211,153,0.4)]" />
                  )}

                  {/* Distinct Ability target reticle overlay */}
                  {isAbilityTarget && (
                    <div className="pointer-events-none absolute inset-1 z-25 flex items-center justify-center rounded-lg border-2 border-dashed border-amber-300 bg-fuchsia-500/20">
                      <div className="h-3 w-3 rounded-full bg-amber-300 shadow-[0_0_10px_#fbbf24]" />
                    </div>
                  )}

                  {/* Obsidian Block */}
                  {obstacle && (
                    <div className="relative z-15 h-[84%] w-[84%] drop-shadow-[0_0_10px_rgba(168,85,247,0.75)]">
                      <ObsidianBlockIcon />
                      <span className="absolute -right-0.5 -bottom-0.5 rounded bg-purple-950/95 px-1 text-[9px] font-black text-purple-200 ring-1 ring-purple-400/60">
                        {obstacle.turnsRemaining}х
                      </span>
                    </div>
                  )}

                  {/* Servant of Cthulhu Minion */}
                  {minion && (
                    <div className="relative z-15 flex h-[86%] w-[86%] flex-col items-center justify-center">
                      <ServantIcon className="h-full w-full drop-shadow-[0_0_10px_rgba(239,68,68,0.75)]" />
                      {minion.frozenTurns > 0 && (
                        <div className="pointer-events-none absolute inset-0 flex items-center justify-center rounded-full bg-sky-400/30 ring-2 ring-sky-300">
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
                  )}

                  {/* Hero / Chess Piece */}
                  {piece && (
                    <div
                      style={lungeStyle}
                      className={`relative z-20 flex h-[88%] w-[88%] items-center justify-center rounded-full transition-transform duration-150 ${
                        isLunging ? 'animate-piece-lunge z-30' : ''
                      } ${
                        piece.sandevistanActive
                          ? 'sandevistan-active-ring scale-105'
                          : isSelected
                            ? 'scale-105'
                            : 'group-hover:scale-105'
                      } ${
                        isBossMode && piece.hasActedThisTurn && !piece.sandevistanActive
                          ? 'opacity-65 saturate-50'
                          : ''
                      }`}
                    >
                      <CharacterIcon
                        type={piece.type}
                        team={piece.team}
                        showRaidCrown={isBossMode && piece.type === 'king'}
                        className="h-full w-full drop-shadow-[0_4px_10px_rgba(0,0,0,0.75)]"
                      />

                      {/* Prominent Golden Crown Marker on Michael Myers in Boss Raid ("Защищай Короля!") */}
                      {isBossMode && piece.type === 'king' && (
                        <div
                          className="pointer-events-none absolute -top-2 left-1/2 -translate-x-1/2 rounded-full bg-amber-400 px-1 py-0.5 text-slate-950 shadow-[0_0_12px_#fbbf24]"
                          title="Король — защищай его!"
                        >
                          <Crown className="h-3 w-3 fill-slate-950" />
                        </div>
                      )}

                      {/* CHECK ("ШАХ!") warning badge in Crossover Chess */}
                      {isKingInCheck && (
                        <div className="pointer-events-none absolute -top-2 left-1/2 -translate-x-1/2 animate-bounce whitespace-nowrap rounded bg-rose-600 px-1 py-0.5 text-[8px] font-black tracking-wider text-white shadow-[0_0_10px_#ef4444]">
                          ШАХ!
                        </div>
                      )}

                      {/* Michael Myers passive shield icon (when intact) */}
                      {piece.type === 'king' && !piece.passiveUsed && (
                        <div
                          className="pointer-events-none absolute -right-0.5 -top-0.5 flex h-4 w-4 items-center justify-center rounded-full bg-amber-500 text-slate-950 shadow-[0_0_8px_#f59e0b]"
                          title="Неубиваемый: активен"
                        >
                          <ShieldAlert className="h-2.5 w-2.5" />
                        </div>
                      )}

                      {/* Sandevistan Active Counter Badge */}
                      {piece.sandevistanActive && (
                        <div className="pointer-events-none absolute -left-1 -top-1 flex items-center gap-0.5 rounded-full bg-lime-400 px-1 py-0.5 text-[9px] font-black text-slate-950 shadow-[0_0_10px_#84cc16]">
                          <Zap className="h-2.5 w-2.5 fill-slate-950" />
                          {piece.sandevistanMovesLeft}
                        </div>
                      )}

                      {/* Compact Cooldown badge: placed on top-left for King (avoids Crown + Passive shield!) and top-right for other heroes */}
                      {(() => {
                        const activeCds = getActiveAbilities(piece.type)
                          .map((a) => getAbilityCooldown(piece, a.id))
                          .filter((v) => v > 0);
                        if (activeCds.length === 0) return null;
                        const label = activeCds.join('·');
                        const isKingPiece = piece.type === 'king';
                        return (
                          <span
                            className={`pointer-events-none absolute -top-0.5 flex h-4 min-w-4 items-center justify-center rounded-full bg-slate-950/95 px-1 font-black text-amber-300 ring-1 ring-amber-400/70 ${
                              isKingPiece ? '-left-0.5 text-[8px]' : '-right-0.5 text-[9px]'
                            }`}
                            title="Перезарядка способностей (ходы)"
                          >
                            {label}
                          </span>
                        );
                      })()}

                      {/* Frozen ice overlay (Darth Vader Force Choke) */}
                      {piece.frozenTurns > 0 && (
                        <div className="pointer-events-none absolute inset-0 flex items-center justify-center rounded-full bg-sky-400/35 ring-2 ring-sky-300 backdrop-blur-[1px]">
                          <Snowflake className="h-5 w-5 text-white drop-shadow-[0_0_6px_#38bdf8]" />
                        </div>
                      )}

                      {/* HP Bar in Boss Raid */}
                      {isBossMode && (
                        <div className="pointer-events-none absolute -bottom-0.5 left-0.5 right-0.5 h-1.5 overflow-hidden rounded-full bg-slate-950/95 ring-1 ring-white/25">
                          <div
                            className={`h-full transition-all duration-300 ${
                              piece.hp / piece.maxHp > 0.5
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
                  )}
                </button>
              );
            })
          )}
        </div>

        {/* Multi-tile / Boss Sprite Overlay (pointer-events-none so clicking any tile in the hitbox still routes cleanly!) */}
        {isBossMode && state.boss && (
          <div
            style={{
              left: `${state.boss.pos.col * 12.5}%`,
              top: `${state.boss.pos.row * 12.5}%`,
              width: `${state.boss.width * 12.5}%`,
              height: `${state.boss.height * 12.5}%`,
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
            {/* Compact badge on Boss sprite */}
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
          </div>
        )}

        {/* Vector Beams, Bursts & Sandevistan Rainbow Afterimages */}
        <VfxOverlay beams={beams} bursts={bursts} afterimages={afterimages} flipped={flipped} />

        {/* Floating Damage & Status Numbers */}
        <FloatingNumbers popups={popups} flipped={flipped} />
        </div>
      </div>
    </div>
  );
};

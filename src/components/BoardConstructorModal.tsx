import React, { useEffect, useMemo, useState } from 'react';
import { soundEngine } from '../audio/soundEngine';
import { getFileLabels, getRankLabels, samePos } from '../engine/board';
import {
  FACTION_CATALOG,
  FACTION_ORDER,
  UNIT_CATALOG,
  createConstructorPresets,
  isKingUnit,
} from '../engine/factions';
import { MODIFIER_TOOLTIPS, formatActiveCooldownBadge } from '../engine/statusMeta';
import { InfoTooltip } from './InfoTooltip';
import {
  BoardSize,
  CustomBoardSetup,
  FactionId,
  MatchModifiers,
  Pos,
  Team,
  UnitId,
} from '../engine/types';
import { hapticFeedback, useBackHandler } from '../platform/device';
import {
  AlertTriangle,
  Bot,
  CheckCircle2,
  Eraser,
  Grid3X3,
  Skull,
  Sparkles,
  Trash2,
  Users,
  Wifi,
  X,
} from 'lucide-react';
import { CharacterIcon } from './svg/CharacterIcons';

interface BoardConstructorModalProps {
  open: boolean;
  initialModifiers: MatchModifiers;
  onClose: () => void;
  onLaunchMatch: (
    mode: 'chess_ai' | 'chess_pvp' | 'chess_online',
    setup: CustomBoardSetup,
    modifiers: MatchModifiers
  ) => void;
}

const BOARD_SIZES: readonly BoardSize[] = [6, 8, 10, 12];

type PaletteTab = FactionId | 'special' | 'neutrals';

type BrushSelection =
  | { kind: 'unit'; unitId: UnitId }
  | { kind: 'neutral'; neutralKind: 'corpse' | 'chicken' }
  | { kind: 'eraser' };

export const BoardConstructorModal: React.FC<BoardConstructorModalProps> = ({
  open,
  initialModifiers,
  onClose,
  onLaunchMatch,
}) => {
  const presets = useMemo(() => createConstructorPresets(), []);
  const [boardSize, setBoardSize] = useState<BoardSize>(8);
  const [pieces, setPieces] = useState<CustomBoardSetup['pieces']>(() => presets.classic.setup.pieces);
  const [neutrals, setNeutrals] = useState<NonNullable<CustomBoardSetup['neutrals']>>([]);
  const [paintTeam, setPaintTeam] = useState<Team>('white');
  const [paletteTab, setPaletteTab] = useState<PaletteTab>('crossover');
  const [brush, setBrush] = useState<BrushSelection>({ kind: 'unit', unitId: 'superman' });
  const [modifiers, setModifiers] = useState<MatchModifiers>(initialModifiers);

  useEffect(() => {
    if (open) {
      setModifiers(initialModifiers);
    }
  }, [open, initialModifiers]);

  useBackHandler(open, onClose, 35);

  const hasWhiteKing = useMemo(
    () => pieces.some((p) => p.team === 'white' && isKingUnit({ type: UNIT_CATALOG[p.unitId].pieceType, unitId: p.unitId })),
    [pieces]
  );
  const hasBlackKing = useMemo(
    () => pieces.some((p) => p.team === 'black' && isKingUnit({ type: UNIT_CATALOG[p.unitId].pieceType, unitId: p.unitId })),
    [pieces]
  );
  const isValidSetup = hasWhiteKing && hasBlackKing;

  const allSpecialUnits = useMemo<UnitId[]>(() => {
    const seen = new Set<UnitId>();
    const out: UnitId[] = [];
    for (const fid of FACTION_ORDER) {
      for (const uid of FACTION_CATALOG[fid].specialUnits) {
        if (!seen.has(uid)) {
          seen.add(uid);
          out.push(uid);
        }
      }
    }
    return out;
  }, []);

  if (!open) return null;

  const paletteUnits: UnitId[] =
    paletteTab === 'neutrals'
      ? []
      : paletteTab === 'special'
        ? allSpecialUnits
        : FACTION_CATALOG[paletteTab].rosterOrder;

  const handleSizeChange = (nextSize: BoardSize) => {
    soundEngine.play('uiClick');
    hapticFeedback('tap');
    setBoardSize(nextSize);
    setPieces((prev) => prev.filter((p) => p.pos.row < nextSize && p.pos.col < nextSize));
    setNeutrals((prev) => prev.filter((n) => n.pos.row < nextSize && n.pos.col < nextSize));
  };

  const applyPreset = (
    key: 'classic' | 'tf2_vs_madness' | 'cosmic_clash' | 'battle_for_cybertron' | 'total_chaos'
  ) => {
    soundEngine.play('uiClick');
    hapticFeedback('tap');
    const p = presets[key].setup;
    setBoardSize(p.boardSize);
    setPieces(p.pieces.map((item) => ({ ...item, pos: { ...item.pos } })));
    setNeutrals((p.neutrals ?? []).map((n) => ({ ...n, pos: { ...n.pos } })));
  };

  const handleClear = () => {
    soundEngine.play('uiClick');
    hapticFeedback('tap');
    setPieces([]);
    setNeutrals([]);
  };

  const handleCellClick = (pos: Pos) => {
    hapticFeedback('tap');
    if (brush.kind === 'eraser') {
      setPieces((prev) => prev.filter((p) => !samePos(p.pos, pos)));
      setNeutrals((prev) => prev.filter((n) => !samePos(n.pos, pos)));
      return;
    }

    if (brush.kind === 'neutral') {
      setPieces((prev) => prev.filter((p) => !samePos(p.pos, pos)));
      setNeutrals((prev) => [
        ...prev.filter((n) => !samePos(n.pos, pos)),
        { kind: brush.neutralKind, pos },
      ]);
      return;
    }

    // Placing a unit: clicking same unit & team toggles it off; otherwise replaces cell
    const existing = pieces.find((p) => samePos(p.pos, pos));
    if (existing && existing.team === paintTeam && existing.unitId === brush.unitId) {
      setPieces((prev) => prev.filter((p) => !samePos(p.pos, pos)));
      return;
    }
    setNeutrals((prev) => prev.filter((n) => !samePos(n.pos, pos)));
    setPieces((prev) => [
      ...prev.filter((p) => !samePos(p.pos, pos)),
      { team: paintTeam, unitId: brush.unitId, pos },
    ]);
  };

  const handleLaunch = (mode: 'chess_ai' | 'chess_pvp' | 'chess_online') => {
    if (!isValidSetup) return;
    soundEngine.play('uiClick');
    hapticFeedback('ability');
    onLaunchMatch(
      mode,
      {
        boardSize,
        pieces,
        neutrals,
      },
      modifiers
    );
  };

  const files = getFileLabels(boardSize);
  const ranks = getRankLabels(boardSize);

  return (
    <div
      data-testid="constructor-modal"
      role="dialog"
      aria-modal="true"
      aria-label="Открытый конструктор доски"
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/80 p-2 backdrop-blur-sm sm:p-4"
    >
      <div className="arcade-scroll max-h-[calc(100dvh-1rem)] w-full max-w-5xl overflow-y-auto rounded-3xl border border-bb-border bg-bb-card p-3.5 shadow-2xl sm:p-5">
        {/* Header */}
        <div className="flex items-center justify-between gap-2 border-b border-bb-border pb-3">
          <div className="flex items-center gap-2.5">
            <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-bb-accent/15 text-bb-accent ring-1 ring-bb-accent/40">
              <Grid3X3 className="h-5 w-5" />
            </div>
            <div>
              <h2 className="text-base font-black text-bb-text sm:text-lg">
                Открытый конструктор доски
              </h2>
              <p className="text-[11px] text-bb-muted">
                Размеры 6×6 – 12×12 • Все фракции и спецбойцы Madness • Пресеты и модификаторы
              </p>
            </div>
          </div>

          <button
            type="button"
            data-testid="constructor-close-btn"
            aria-label="Закрыть конструктор"
            onClick={onClose}
            className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl border border-bb-border bg-bb-inset text-bb-muted transition hover:border-bb-accent hover:text-bb-text cursor-pointer"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        {/* Size + Presets Bar */}
        <div className="mt-3 flex flex-wrap items-center justify-between gap-2">
          <div className="flex flex-wrap items-center gap-1.5">
            <span className="text-[11px] font-bold text-bb-muted">Поле:</span>
            <InfoTooltip
              testId="help-constructor-size"
              title="Размер поля (6×6 – 12×12)"
              ariaLabel="Подробнее о размерах поля"
              content="Можно выбрать 6×6 для быстрых дуэлей, классические 8×8 или просторные 10×10 / 12×12 для массовых сражений. При уменьшении размера фигуры за границей автоматически убираются."
            />
            {BOARD_SIZES.map((sz) => (
              <button
                key={sz}
                type="button"
                data-testid={`constructor-size-${sz}`}
                onClick={() => handleSizeChange(sz)}
                className={`min-h-[34px] rounded-lg border px-2.5 py-1 text-xs font-black transition cursor-pointer ${
                  boardSize === sz
                    ? 'border-bb-accent bg-bb-accent text-white'
                    : 'border-bb-border bg-bb-inset text-bb-muted hover:text-bb-text'
                }`}
              >
                {sz}×{sz}
              </button>
            ))}
          </div>

          <div className="flex flex-wrap items-center gap-1.5">
            <InfoTooltip
              testId="help-constructor-presets"
              title="Готовые пресеты"
              ariaLabel="Подробнее о пресетах"
              content="«Классика» — 8×8 Кроссовер vs Кроссовер. «TF2 vs Madness» — 8×8 столкновение наёмников и Невады. «Космос» — 8×8 Звёздные войны vs Чёрный Орден. «Полный хаос» — 10×10 со всеми спецбойцами и Нейтральным Трупом в центре."
            />
            <button
              type="button"
              data-testid="preset-classic"
              onClick={() => applyPreset('classic')}
              className="min-h-[34px] rounded-lg border border-bb-border bg-bb-inset px-2.5 py-1 text-[11px] font-bold text-bb-text transition hover:border-bb-accent cursor-pointer"
            >
              Классика
            </button>
            <button
              type="button"
              data-testid="preset-tf2-madness"
              onClick={() => applyPreset('tf2_vs_madness')}
              className="min-h-[34px] rounded-lg border border-bb-border bg-bb-inset px-2.5 py-1 text-[11px] font-bold text-bb-text transition hover:border-bb-accent cursor-pointer"
            >
              TF2 vs Madness
            </button>
            <button
              type="button"
              data-testid="preset-cosmic"
              onClick={() => applyPreset('cosmic_clash')}
              className="min-h-[34px] rounded-lg border border-bb-border bg-bb-inset px-2.5 py-1 text-[11px] font-bold text-bb-text transition hover:border-bb-accent cursor-pointer"
            >
              Космос
            </button>
            <button
              type="button"
              data-testid="preset-cybertron"
              onClick={() => applyPreset('battle_for_cybertron')}
              className="min-h-[34px] rounded-lg border border-bb-border bg-bb-inset px-2.5 py-1 text-[11px] font-bold text-bb-text transition hover:border-bb-accent cursor-pointer"
            >
              Битва за Кибертрон
            </button>
            <button
              type="button"
              data-testid="preset-chaos"
              onClick={() => applyPreset('total_chaos')}
              className="min-h-[34px] rounded-lg border border-bb-border bg-bb-inset px-2.5 py-1 text-[11px] font-bold text-bb-text transition hover:border-bb-accent cursor-pointer"
            >
              Полный хаос
            </button>
            <button
              type="button"
              data-testid="constructor-clear"
              onClick={handleClear}
              className="inline-flex min-h-[34px] items-center gap-1 rounded-lg border border-rose-500/40 bg-rose-950/30 px-2.5 py-1 text-[11px] font-bold text-rose-300 transition hover:border-rose-400 cursor-pointer"
            >
              <Trash2 className="h-3.5 w-3.5" />
              Очистить
            </button>
          </div>
        </div>

        {/* Main 2-column Workspace (stacks cleanly on 360px) */}
        <div className="mt-3 grid gap-3 lg:grid-cols-[minmax(0,1fr)_340px]">
          {/* Interactive NxN Editor Board */}
          <div className="flex flex-col items-center">
            <div className="relative w-full max-w-[440px] pl-4 pb-4">
              <div className="pointer-events-none absolute top-0 bottom-4 left-0 flex w-4 flex-col justify-around text-center">
                {ranks.map((r) => (
                  <span key={r} className="bb-coord-label text-[9px] font-bold">
                    {r}
                  </span>
                ))}
              </div>
              <div className="pointer-events-none absolute right-0 bottom-0 left-4 flex h-4 items-center justify-around">
                {files.map((f) => (
                  <span key={f} className="bb-coord-label text-[9px] font-bold">
                    {f}
                  </span>
                ))}
              </div>

              <div
                data-testid="constructor-grid"
                style={{
                  gridTemplateColumns: `repeat(${boardSize}, minmax(0, 1fr))`,
                  gridTemplateRows: `repeat(${boardSize}, minmax(0, 1fr))`,
                }}
                className="bb-board-frame grid aspect-square w-full overflow-hidden rounded-xl border-2"
              >
                {Array.from({ length: boardSize }).map((_, row) =>
                  Array.from({ length: boardSize }).map((__, col) => {
                    const pos = { row, col };
                    const isDark = (row + col) % 2 === 1;
                    const p = pieces.find((item) => samePos(item.pos, pos));
                    const n = neutrals.find((item) => samePos(item.pos, pos));
                    return (
                      <button
                        key={`${row}-${col}`}
                        type="button"
                        data-testid={`editor-cell-${row}-${col}`}
                        onClick={() => handleCellClick(pos)}
                        className={`relative flex h-full w-full items-center justify-center border transition hover:brightness-110 cursor-pointer ${
                          isDark ? 'bb-tile-dark' : 'bb-tile-light'
                        }`}
                      >
                        {p && (
                          <div className="h-[88%] w-[88%]">
                            <CharacterIcon
                              type={UNIT_CATALOG[p.unitId].pieceType}
                              unitId={p.unitId}
                              team={p.team}
                            />
                          </div>
                        )}
                        {n && (
                          <div className="flex h-[80%] w-[80%] items-center justify-center rounded-full bg-stone-900/90 text-amber-300 ring-1 ring-amber-400">
                            {n.kind === 'corpse' ? <Skull className="h-3.5 w-3.5" /> : <span className="text-xs">🐔</span>}
                          </div>
                        )}
                      </button>
                    );
                  })
                )}
              </div>
            </div>

            {/* King Validation Strip */}
            <div className="mt-2 flex w-full max-w-[440px] flex-wrap items-center justify-between gap-2 rounded-xl border border-bb-border bg-bb-inset px-3 py-2 text-[11px]">
              <span className={hasWhiteKing ? 'inline-flex items-center gap-1 font-bold text-emerald-400' : 'inline-flex items-center gap-1 font-bold text-rose-400'}>
                {hasWhiteKing ? <CheckCircle2 className="h-3.5 w-3.5" /> : <AlertTriangle className="h-3.5 w-3.5" />}
                Король Белых
              </span>
              <span className={hasBlackKing ? 'inline-flex items-center gap-1 font-bold text-emerald-400' : 'inline-flex items-center gap-1 font-bold text-rose-400'}>
                {hasBlackKing ? <CheckCircle2 className="h-3.5 w-3.5" /> : <AlertTriangle className="h-3.5 w-3.5" />}
                Король Чёрных
              </span>
              <span className="font-mono text-bb-muted">Фигур: {pieces.length}</span>
            </div>
          </div>

          {/* Right Palette & Modifiers Panel */}
          <div className="flex flex-col gap-3">
            {/* Team + Eraser Row */}
            <div className="rounded-2xl border border-bb-border bg-bb-inset p-2.5">
              <div className="grid grid-cols-3 gap-1.5">
                <button
                  type="button"
                  onClick={() => {
                    setPaintTeam('white');
                    if (brush.kind === 'eraser') setBrush({ kind: 'unit', unitId: 'superman' });
                  }}
                  className={`min-h-[36px] rounded-xl text-xs font-black transition cursor-pointer ${
                    paintTeam === 'white' && brush.kind === 'unit'
                      ? 'bg-bb-accent text-white'
                      : 'border border-bb-border bg-bb-card text-bb-muted'
                  }`}
                >
                  Белые
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setPaintTeam('black');
                    if (brush.kind === 'eraser') setBrush({ kind: 'unit', unitId: 'superman' });
                  }}
                  className={`min-h-[36px] rounded-xl text-xs font-black transition cursor-pointer ${
                    paintTeam === 'black' && brush.kind === 'unit'
                      ? 'bg-rose-600 text-white'
                      : 'border border-bb-border bg-bb-card text-bb-muted'
                  }`}
                >
                  Чёрные
                </button>
                <button
                  type="button"
                  onClick={() => setBrush({ kind: 'eraser' })}
                  className={`inline-flex min-h-[36px] items-center justify-center gap-1 rounded-xl text-xs font-black transition cursor-pointer ${
                    brush.kind === 'eraser'
                      ? 'bg-amber-500 text-slate-950'
                      : 'border border-bb-border bg-bb-card text-bb-muted'
                  }`}
                >
                  <Eraser className="h-3.5 w-3.5" />
                  Ластик
                </button>
              </div>

              {/* Palette Faction Tabs (dynamically scales up to 9 factions + Specials + Neutrals) */}
              <div className="mt-2.5 flex flex-wrap gap-1">
                {FACTION_ORDER.map((fid) => (
                  <button
                    key={fid}
                    type="button"
                    data-testid={`constructor-tab-${fid}`}
                    onClick={() => setPaletteTab(fid)}
                    className={`rounded-lg px-2 py-1 text-[10.5px] font-bold transition cursor-pointer ${
                      paletteTab === fid
                        ? 'bg-bb-accent text-white'
                        : 'bg-bb-card text-bb-muted hover:text-bb-text'
                    }`}
                  >
                    {FACTION_CATALOG[fid].shortName}
                  </button>
                ))}
                <button
                  type="button"
                  data-testid="constructor-tab-special"
                  onClick={() => setPaletteTab('special')}
                  className={`rounded-lg px-2 py-1 text-[10.5px] font-bold transition cursor-pointer ${
                    paletteTab === 'special'
                      ? 'bg-rose-600 text-white'
                      : 'bg-bb-card text-bb-muted hover:text-bb-text'
                  }`}
                >
                  Спецбойцы ({allSpecialUnits.length})
                </button>
                <button
                  type="button"
                  data-testid="constructor-tab-neutrals"
                  onClick={() => setPaletteTab('neutrals')}
                  className={`rounded-lg px-2 py-1 text-[10.5px] font-bold transition cursor-pointer ${
                    paletteTab === 'neutrals'
                      ? 'bg-amber-500 text-slate-950'
                      : 'bg-bb-card text-bb-muted hover:text-bb-text'
                  }`}
                >
                  Нейтралы
                </button>
              </div>

              {/* Unit Picker Grid */}
              <div className="arcade-scroll mt-2.5 grid max-h-[210px] grid-cols-3 gap-1.5 overflow-y-auto pr-0.5">
                {paletteTab === 'neutrals' ? (
                  <>
                    <button
                      type="button"
                      onClick={() => setBrush({ kind: 'neutral', neutralKind: 'corpse' })}
                      className={`flex flex-col items-center rounded-xl border p-2 text-center transition cursor-pointer ${
                        brush.kind === 'neutral' && brush.neutralKind === 'corpse'
                          ? 'border-bb-accent bg-bb-accent/15'
                          : 'border-bb-border bg-bb-card'
                      }`}
                    >
                      <Skull className="h-7 w-7 text-amber-300" />
                      <span className="mt-1 text-[10px] font-bold text-bb-text">Труп</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => setBrush({ kind: 'neutral', neutralKind: 'chicken' })}
                      className={`flex flex-col items-center rounded-xl border p-2 text-center transition cursor-pointer ${
                        brush.kind === 'neutral' && brush.neutralKind === 'chicken'
                          ? 'border-bb-accent bg-bb-accent/15'
                          : 'border-bb-border bg-bb-card'
                      }`}
                    >
                      <span className="text-2xl">🐔</span>
                      <span className="mt-1 text-[10px] font-bold text-bb-text">Курица</span>
                    </button>
                  </>
                ) : (
                  paletteUnits.map((uid) => {
                    const def = UNIT_CATALOG[uid];
                    const selected = brush.kind === 'unit' && brush.unitId === uid;
                    return (
                      <button
                        key={uid}
                        type="button"
                        onClick={() => setBrush({ kind: 'unit', unitId: uid })}
                        className={`flex flex-col items-center rounded-xl border p-1.5 text-center transition cursor-pointer ${
                          selected
                            ? 'border-bb-accent bg-bb-accent/15'
                            : 'border-bb-border bg-bb-card hover:border-bb-accent/60'
                        }`}
                      >
                        <div className="h-9 w-9">
                          <CharacterIcon type={def.pieceType} unitId={uid} team={paintTeam} />
                        </div>
                        <span className="mt-1 line-clamp-1 text-[10px] font-bold text-bb-text">
                          {def.name}
                        </span>
                        <span className="text-[8.5px] text-bb-muted">{def.chessRoleRu}</span>
                      </button>
                    );
                  })
                )}
              </div>

              {/* Selected Brush Details Preview (passive first, distinct ПАССИВ / КД badges) */}
              {brush.kind === 'unit' && (() => {
                const selectedDef = UNIT_CATALOG[brush.unitId];
                return (
                  <div className="mt-2.5 rounded-xl border border-bb-border bg-bb-card p-2 text-[10.5px]">
                    <div className="flex items-center justify-between gap-1.5">
                      <span className="font-black text-bb-text">{selectedDef.name}</span>
                      <span className="rounded bg-bb-inset px-1.5 py-0.5 text-[9.5px] font-bold text-bb-accent">
                        {selectedDef.chessRoleRu}
                      </span>
                    </div>
                    {selectedDef.movementNote && (
                      <p className="mt-1 leading-snug text-bb-muted">{selectedDef.movementNote}</p>
                    )}
                    <div className="mt-1.5 flex flex-wrap gap-1">
                      {selectedDef.abilities.map((ab) => {
                        const isPassive = ab.type === 'passive';
                        return (
                          <span
                            key={ab.id}
                            className={`inline-flex items-center gap-1 rounded-md px-1.5 py-0.5 text-[9.5px] font-bold ${
                              isPassive
                                ? 'bg-amber-500/15 text-amber-300 ring-1 ring-amber-400/35'
                                : 'bg-bb-accent/15 text-bb-accent ring-1 ring-bb-accent/35'
                            }`}
                          >
                            <span>{ab.name}</span>
                            <span className="opacity-80">
                              • {isPassive ? 'ПАССИВ' : formatActiveCooldownBadge(ab.cooldown)}
                            </span>
                          </span>
                        );
                      })}
                    </div>
                  </div>
                );
              })()}
            </div>

            {/* Modifiers inside Constructor */}
            <div className="rounded-2xl border border-bb-border bg-bb-inset p-2.5 space-y-2">
              <div className="flex items-center justify-between gap-1.5 text-[11px] font-black uppercase tracking-wider text-bb-muted">
                <span className="inline-flex items-center gap-1.5">
                  <Sparkles className="h-3.5 w-3.5 text-bb-accent" />
                  Модификаторы матча
                </span>
                <InfoTooltip
                  testId="help-constructor-modifiers"
                  title="Модификаторы"
                  ariaLabel="Подробнее о модификаторах в Конструкторе"
                  content={`${MODIFIER_TOOLTIPS.randomEvents} ${MODIFIER_TOOLTIPS.twoLives} ${MODIFIER_TOOLTIPS.madnessRules} ${MODIFIER_TOOLTIPS.corpsesEnabled}`}
                />
              </div>

              <div className="flex items-center justify-between gap-2 text-xs">
                <span className="font-semibold text-bb-text">События (15)</span>
                <div className="flex gap-1">
                  {(
                    [
                      ['off', 'Выкл'],
                      ['every_3', '3х'],
                      ['every_2', '2х'],
                    ] as const
                  ).map(([val, lbl]) => (
                    <button
                      key={val}
                      type="button"
                      onClick={() => setModifiers((m) => ({ ...m, randomEvents: val }))}
                      className={`rounded-lg px-2 py-1 text-[10.5px] font-bold transition cursor-pointer ${
                        modifiers.randomEvents === val
                          ? 'bg-bb-accent text-white'
                          : 'border border-bb-border bg-bb-card text-bb-muted'
                      }`}
                    >
                      {lbl}
                    </button>
                  ))}
                </div>
              </div>

              <div className="grid grid-cols-2 gap-1.5">
                <button
                  type="button"
                  onClick={() => setModifiers((m) => ({ ...m, twoLives: !m.twoLives }))}
                  className={`min-h-[34px] rounded-xl border px-2 py-1 text-[11px] font-bold transition cursor-pointer ${
                    modifiers.twoLives
                      ? 'border-bb-accent bg-bb-accent/20 text-bb-text'
                      : 'border-bb-border bg-bb-card text-bb-muted'
                  }`}
                >
                  ♥ 2 жизни: {modifiers.twoLives ? 'ВКЛ' : 'ВЫКЛ'}
                </button>
                <button
                  type="button"
                  onClick={() =>
                    setModifiers((m) => ({
                      ...m,
                      madnessRules: !m.madnessRules,
                      corpsesEnabled: !m.madnessRules ? true : m.corpsesEnabled,
                    }))
                  }
                  className={`min-h-[34px] rounded-xl border px-2 py-1 text-[11px] font-bold transition cursor-pointer ${
                    modifiers.madnessRules
                      ? 'border-rose-500 bg-rose-500/20 text-rose-200'
                      : 'border-bb-border bg-bb-card text-bb-muted'
                  }`}
                >
                  🩸 Маднесс: {modifiers.madnessRules ? 'ВКЛ' : 'ВЫКЛ'}
                </button>
                <button
                  type="button"
                  data-testid="constructor-mod-corpses"
                  aria-pressed={Boolean(modifiers.corpsesEnabled)}
                  onClick={() =>
                    setModifiers((m) => ({ ...m, corpsesEnabled: !m.corpsesEnabled }))
                  }
                  className={`col-span-2 min-h-[34px] rounded-xl border px-2 py-1 text-[11px] font-bold transition cursor-pointer ${
                    modifiers.corpsesEnabled
                      ? 'border-amber-400 bg-amber-500/20 text-amber-200'
                      : 'border-bb-border bg-bb-card text-bb-muted'
                  }`}
                >
                  💀 Трупы: {modifiers.corpsesEnabled ? 'ВКЛ' : 'ВЫКЛ'}
                </button>
              </div>
            </div>

            {/* Launch Buttons */}
            <div className="space-y-1.5">
              <div className="flex items-center justify-between text-[10.5px] font-bold text-bb-muted">
                <span>Запуск своей расстановки</span>
                <InfoTooltip
                  testId="help-constructor-launch"
                  title="Проверка Королей и запуск"
                  ariaLabel="Подробнее о запуске из Конструктора"
                  content="Для старта на доске должен стоять хотя бы 1 Король Белых и 1 Король Чёрных (Майкл Майерс, Пулемётчик или Джебус). Расстановку можно сразу запустить против ИИ, локально 2P или отправить другу по коду в P2P!"
                />
              </div>
              <div className="grid grid-cols-3 gap-1.5">
              <button
                type="button"
                data-testid="constructor-play-ai"
                disabled={!isValidSetup}
                onClick={() => handleLaunch('chess_ai')}
                className="bb-btn-primary inline-flex min-h-[42px] items-center justify-center gap-1 rounded-xl px-2 py-2 text-[11px] font-black transition disabled:cursor-not-allowed disabled:opacity-40 cursor-pointer"
              >
                <Bot className="h-3.5 w-3.5 shrink-0" />
                Против ИИ
              </button>
              <button
                type="button"
                data-testid="constructor-play-pvp"
                disabled={!isValidSetup}
                onClick={() => handleLaunch('chess_pvp')}
                className="inline-flex min-h-[42px] items-center justify-center gap-1 rounded-xl border border-bb-border bg-bb-elevated px-2 py-2 text-[11px] font-black text-bb-text transition hover:border-bb-accent disabled:cursor-not-allowed disabled:opacity-40 cursor-pointer"
              >
                <Users className="h-3.5 w-3.5 shrink-0" />
                2 игрока
              </button>
              <button
                type="button"
                data-testid="constructor-play-p2p"
                disabled={!isValidSetup}
                onClick={() => handleLaunch('chess_online')}
                className="inline-flex min-h-[42px] items-center justify-center gap-1 rounded-xl border border-emerald-500/50 bg-emerald-600/20 px-2 py-2 text-[11px] font-black text-emerald-300 transition hover:bg-emerald-600/30 disabled:cursor-not-allowed disabled:opacity-40 cursor-pointer"
              >
                <Wifi className="h-3.5 w-3.5 shrink-0" />
                P2P
              </button>
              </div>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};

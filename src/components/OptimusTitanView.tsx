import React, { useMemo, useState } from 'react';
import { soundEngine } from '../audio/soundEngine';
import { BOSS_CATALOG, BOSS_ORDER } from '../engine/characters';
import { FACTION_CATALOG, FACTION_ORDER } from '../engine/factions';
import {
  OptimusTitanState,
  TITAN_ABILITIES,
  TITAN_BOARD_SIZE,
  TitanAbilityId,
  TitanScenario,
  createOptimusTitanState,
  endOptimusTitanTurn,
  getTitanAbilityZoneCells,
  getTitanMoveTargets,
  moveOptimusTitan,
  useOptimusTitanAbility,
} from '../engine/optimusTitan';
import { BossDifficulty, BossId, FactionId, Pos } from '../engine/types';
import { hapticFeedback, useBackHandler } from '../platform/device';
import {
  ArrowLeft,
  Flame,
  Gamepad2,
  RotateCcw,
  Shield,
  Skull,
  Sparkles,
  Swords,
  Zap,
} from 'lucide-react';
import { BossSprite, OptimusTitanSprite } from './svg/BossIcons';
import { CharacterIcon } from './svg/CharacterIcons';

interface OptimusTitanViewProps {
  onBackToMenu: () => void;
}

/** Synthesizes a playful retro Roblox-style "Oof" thud via Web Audio (no external MP3 required). */
function playRobloxOofThud(): void {
  if (typeof window === 'undefined') return;
  const settings = soundEngine.getSettings();
  if (settings.sfxMuted || settings.sfxVolume <= 0) return;
  try {
    const AudioCtx =
      window.AudioContext ||
      (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
    if (!AudioCtx) return;
    const ctx = new AudioCtx();
    const now = ctx.currentTime;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = 'sawtooth';
    osc.frequency.setValueAtTime(240, now);
    osc.frequency.exponentialRampToValueAtTime(92, now + 0.16);
    gain.gain.setValueAtTime(Math.min(0.35, settings.sfxVolume * 0.3), now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.18);
    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.start(now);
    osc.stop(now + 0.19);
    osc.onended = () => {
      void ctx.close().catch(() => {});
    };
  } catch {
    // Silent fallback in headless environments
  }
}

export const OptimusTitanView: React.FC<OptimusTitanViewProps> = ({ onBackToMenu }) => {
  const [phase, setPhase] = useState<'setup' | 'battle'>('setup');
  const [modeTab, setModeTab] = useState<'army' | 'boss'>('army');
  const [selectedFaction, setSelectedFaction] = useState<FactionId>('skibidi_toilets');
  const [selectedBoss, setSelectedBoss] = useState<BossId>('megatron');
  const [bossDiff, setBossDiff] = useState<BossDifficulty>('nightmare');

  const [state, setState] = useState<OptimusTitanState>(() =>
    createOptimusTitanState({ kind: 'army', faction: 'skibidi_toilets' })
  );
  const [selectedAbility, setSelectedAbility] = useState<TitanAbilityId | null>(null);
  const [hoverCell, setHoverCell] = useState<Pos | null>(null);
  const [robloxCam, setRobloxCam] = useState<boolean>(false);
  const [overrideDismissed, setOverrideDismissed] = useState<boolean>(false);

  useBackHandler(true, () => {
    if (phase === 'battle') {
      setPhase('setup');
      return;
    }
    onBackToMenu();
  }, 29);

  const moveTargets = useMemo(() => {
    if (selectedAbility || state.winner) return [];
    return getTitanMoveTargets(state);
  }, [state, selectedAbility]);

  const previewCells = useMemo(() => {
    if (!selectedAbility || !hoverCell || state.winner) return [];
    return getTitanAbilityZoneCells(state, selectedAbility, hoverCell);
  }, [state, selectedAbility, hoverCell]);

  const startScenario = (scenario: TitanScenario) => {
    hapticFeedback('ability');
    soundEngine.play('bossRoar');
    setState(createOptimusTitanState(scenario, Date.now() & 0xfffffff));
    setSelectedAbility(null);
    setHoverCell(null);
    setOverrideDismissed(false);
    setPhase('battle');
  };

  const handleBoardClick = (row: number, col: number) => {
    if (state.winner) return;
    const cell = { row, col };

    if (selectedAbility) {
      const prevKills = state.totalKills;
      const next = useOptimusTitanAbility(state, selectedAbility, cell);
      if (next !== state) {
        hapticFeedback('heavy');
        if (robloxCam && next.totalKills > prevKills) {
          playRobloxOofThud();
        } else {
          soundEngine.play(selectedAbility === 'titan_ion_cannon' ? 'laser' : 'explosion');
        }
        setState(next);
        setSelectedAbility(null);
        setHoverCell(null);
      }
      return;
    }

    // Clicking a valid move target (or matching top-left corner) moves Optimus 2x2
    const directMove = moveTargets.find((t) => t.row === row && t.col === col);
    const nearbyMove =
      directMove ??
      moveTargets.find(
        (t) =>
          (t.row === row - 1 && t.col === col) ||
          (t.row === row && t.col === col - 1) ||
          (t.row === row - 1 && t.col === col - 1)
      );
    if (nearbyMove) {
      const prevKills = state.totalKills;
      const next = moveOptimusTitan(state, nearbyMove);
      hapticFeedback('hit');
      if (robloxCam && next.totalKills > prevKills) {
        playRobloxOofThud();
      } else {
        soundEngine.play('move');
      }
      setState(next);
    }
  };

  const handleEndTurn = () => {
    hapticFeedback('tap');
    setSelectedAbility(null);
    setState((prev) => endOptimusTitanTurn(prev));
  };

  const handleRestart = () => {
    startScenario(state.scenario);
  };

  const hpPct = Math.max(0, Math.min(100, Math.round((state.titan.hp / state.titan.maxHp) * 100)));

  return (
    <div
      data-testid="optimus-titan-view"
      className={`safe-app-shell relative z-10 mx-auto flex min-h-dvh w-full max-w-6xl flex-col sm:px-6 ${
        robloxCam ? 'ring-2 ring-inset ring-amber-400/40' : ''
      }`}
    >
      {/* Top Bar */}
      <header className="flex flex-wrap items-center justify-between gap-2 pb-3">
        <div className="flex items-center gap-2 min-w-0">
          <button
            type="button"
            data-testid="titan-back-btn"
            onClick={() => {
              hapticFeedback('tap');
              if (phase === 'battle') {
                setPhase('setup');
              } else {
                onBackToMenu();
              }
            }}
            className="inline-flex min-h-[38px] items-center gap-1.5 rounded-xl border border-bb-border bg-bb-card px-3 py-1.5 text-xs font-bold text-bb-text transition hover:border-bb-accent cursor-pointer"
          >
            <ArrowLeft className="h-4 w-4" />
            <span>{phase === 'battle' ? 'Сценарии' : 'Меню'}</span>
          </button>

          <div className="min-w-0">
            <div className="flex items-center gap-1.5">
              <span className="rounded-md bg-amber-500/20 px-1.5 py-0.5 text-[9.5px] font-black uppercase text-amber-300 ring-1 ring-amber-400/40">
                50/50 СЕКРЕТ
              </span>
              <h1 className="truncate text-sm font-black text-bb-text sm:text-base">
                Оптимус Прайм — Режим Титана
              </h1>
            </div>
            <p className="text-[10.5px] text-bb-muted">
              Локальный изолированный режим • 500 HP • 3 ОД • Без влияния на PvP и статистику
            </p>
          </div>
        </div>

        {/* Playful Roblox Baseplate / Oof Easter Egg Toggle */}
        <div className="flex items-center gap-1.5">
          <button
            type="button"
            data-testid="titan-roblox-toggle"
            onClick={() => {
              hapticFeedback('tap');
              const nextVal = !robloxCam;
              setRobloxCam(nextVal);
              if (nextVal) playRobloxOofThud();
            }}
            className={`inline-flex min-h-[36px] items-center gap-1.5 rounded-xl border px-2.5 py-1 text-[11px] font-black transition cursor-pointer ${
              robloxCam
                ? 'border-amber-400 bg-amber-500/25 text-amber-200 shadow-[0_0_12px_rgba(251,191,36,0.35)]'
                : 'border-bb-border bg-bb-card text-bb-muted hover:text-bb-text'
            }`}
          >
            <Gamepad2 className="h-3.5 w-3.5 shrink-0" />
            <span>{robloxCam ? 'ROBLOX CAM: ON' : 'ROBLOX CAM'}</span>
          </button>

          {phase === 'battle' && (
            <button
              type="button"
              data-testid="titan-restart-btn"
              onClick={handleRestart}
              className="inline-flex min-h-[36px] items-center gap-1 rounded-xl border border-bb-border bg-bb-card px-2.5 py-1 text-[11px] font-bold text-bb-text transition hover:border-bb-accent cursor-pointer"
            >
              <RotateCcw className="h-3.5 w-3.5" />
              <span>Заново</span>
            </button>
          )}
        </div>
      </header>

      {/* Setup Scenario Picker */}
      {phase === 'setup' ? (
        <section
          data-testid="titan-setup-panel"
          className="mx-auto mt-2 w-full max-w-4xl space-y-4 rounded-3xl border border-sky-400/40 bg-bb-card p-4 shadow-2xl sm:p-6"
        >
          <div className="flex flex-col items-center gap-4 rounded-2xl border border-bb-border bg-bb-inset p-4 sm:flex-row">
            <div className="h-24 w-24 shrink-0 rounded-2xl border border-sky-400/50 bg-slate-950 p-2 shadow-[0_0_24px_rgba(56,189,248,0.25)]">
              <OptimusTitanSprite matrixCharged />
            </div>
            <div className="min-w-0 flex-1 text-center sm:text-left">
              <h2 className="text-lg font-black text-bb-text sm:text-xl">
                Управляемый Титан Оптимус Прайм (2×2)
              </h2>
              <p className="mt-1 text-xs leading-relaxed text-bb-muted">
                <strong className="text-sky-300">500 HP</strong> + регенерация +20 HP/ход + Щит Лидера (-35% урона) +{' '}
                <strong className="text-amber-300">3 ОД за ход</strong>. Выберите, кого сокрушить:
                полную армию любой из 9 фракций или любого из 9 боссов (включая «Кошмар»)!
              </p>
              <div className="mt-2 flex flex-wrap justify-center gap-1.5 sm:justify-start">
                {Object.values(TITAN_ABILITIES).map((ab) => (
                  <span
                    key={ab.id}
                    className="rounded-lg border border-bb-border bg-bb-card px-2 py-0.5 text-[10px] font-bold text-bb-text"
                  >
                    ⚡ {ab.name} ({ab.apCost} ОД)
                  </span>
                ))}
              </div>
            </div>
          </div>

          {/* Scenario Type Tabs */}
          <div className="grid grid-cols-2 gap-2 rounded-2xl border border-bb-border bg-bb-inset p-1.5">
            <button
              type="button"
              data-testid="titan-tab-army"
              onClick={() => {
                hapticFeedback('tap');
                setModeTab('army');
              }}
              className={`inline-flex min-h-[38px] items-center justify-center gap-1.5 rounded-xl text-xs font-black transition cursor-pointer ${
                modeTab === 'army' ? 'bg-bb-accent text-white shadow' : 'text-bb-muted hover:text-bb-text'
              }`}
            >
              <Swords className="h-4 w-4" />
              <span>Против армии (9 фракций)</span>
            </button>
            <button
              type="button"
              data-testid="titan-tab-boss"
              onClick={() => {
                hapticFeedback('tap');
                setModeTab('boss');
              }}
              className={`inline-flex min-h-[38px] items-center justify-center gap-1.5 rounded-xl text-xs font-black transition cursor-pointer ${
                modeTab === 'boss' ? 'bg-rose-600 text-white shadow' : 'text-bb-muted hover:text-bb-text'
              }`}
            >
              <Skull className="h-4 w-4" />
              <span>Против Босса (9 боссов)</span>
            </button>
          </div>

          {modeTab === 'army' ? (
            <div className="space-y-3">
              <div className="grid grid-cols-3 gap-2">
                {FACTION_ORDER.map((fid) => {
                  const meta = FACTION_CATALOG[fid];
                  const active = selectedFaction === fid;
                  return (
                    <button
                      key={fid}
                      type="button"
                      data-testid={`titan-pick-faction-${fid}`}
                      onClick={() => {
                        hapticFeedback('tap');
                        setSelectedFaction(fid);
                      }}
                      className={`flex flex-col items-center gap-1.5 rounded-2xl border p-2.5 text-center transition cursor-pointer ${
                        active
                          ? 'border-bb-accent bg-bb-accent/15 ring-1 ring-bb-accent/60'
                          : 'border-bb-border bg-bb-inset hover:border-bb-accent/50'
                      }`}
                    >
                      <div className="h-11 w-11">
                        <CharacterIcon type="king" unitId={meta.baseUnits.king} team="black" />
                      </div>
                      <span className="text-[11px] font-black text-bb-text">{meta.shortName}</span>
                    </button>
                  );
                })}
              </div>

              <button
                type="button"
                data-testid="titan-start-army-btn"
                onClick={() => startScenario({ kind: 'army', faction: selectedFaction })}
                className="w-full min-h-[44px] rounded-2xl bg-gradient-to-r from-sky-500 via-blue-600 to-indigo-600 px-4 py-2.5 text-sm font-black uppercase tracking-wider text-white shadow-lg transition hover:brightness-110 cursor-pointer"
              >
                В бой: Оптимус Прайм vs «{FACTION_CATALOG[selectedFaction].name}»
              </button>
            </div>
          ) : (
            <div className="space-y-3">
              <div className="flex items-center justify-between gap-2 rounded-xl border border-bb-border bg-bb-inset px-3 py-2">
                <span className="text-xs font-bold text-bb-muted">Сложность Босса:</span>
                <div className="grid grid-cols-2 gap-1.5">
                  <button
                    type="button"
                    onClick={() => setBossDiff('normal')}
                    className={`rounded-lg px-3 py-1 text-xs font-black cursor-pointer ${
                      bossDiff === 'normal' ? 'bg-bb-accent text-white' : 'bg-bb-card text-bb-muted'
                    }`}
                  >
                    Обычный
                  </button>
                  <button
                    type="button"
                    onClick={() => setBossDiff('nightmare')}
                    className={`inline-flex items-center gap-1 rounded-lg px-3 py-1 text-xs font-black cursor-pointer ${
                      bossDiff === 'nightmare' ? 'bg-rose-600 text-white' : 'bg-bb-card text-rose-300'
                    }`}
                  >
                    <Flame className="h-3.5 w-3.5" />
                    Кошмар
                  </button>
                </div>
              </div>

              <div className="grid grid-cols-3 gap-2">
                {BOSS_ORDER.map((bid) => {
                  const b = BOSS_CATALOG[bid];
                  const active = selectedBoss === bid;
                  return (
                    <button
                      key={bid}
                      type="button"
                      data-testid={`titan-pick-boss-${bid}`}
                      onClick={() => {
                        hapticFeedback('tap');
                        setSelectedBoss(bid);
                      }}
                      className={`flex flex-col items-center gap-1.5 rounded-2xl border p-2 text-center transition cursor-pointer ${
                        active
                          ? 'border-rose-500 bg-rose-950/35 ring-1 ring-rose-400/60'
                          : 'border-bb-border bg-bb-inset hover:border-rose-400/50'
                      }`}
                    >
                      <div className="h-12 w-12">
                        <BossSprite bossId={bid} phase={1} compact />
                      </div>
                      <span className="line-clamp-1 text-[10.5px] font-black text-bb-text">
                        {b.name}
                      </span>
                    </button>
                  );
                })}
              </div>

              <button
                type="button"
                data-testid="titan-start-boss-btn"
                onClick={() =>
                  startScenario({ kind: 'boss', bossId: selectedBoss, difficulty: bossDiff })
                }
                className="w-full min-h-[44px] rounded-2xl bg-gradient-to-r from-rose-600 to-orange-500 px-4 py-2.5 text-sm font-black uppercase tracking-wider text-white shadow-lg transition hover:brightness-110 cursor-pointer"
              >
                Битва Титанов: Оптимус vs {BOSS_CATALOG[selectedBoss].name}
              </button>
            </div>
          )}
        </section>
      ) : (
        /* Active Titan Battle Arena */
        <div className="grid flex-1 gap-4 lg:grid-cols-[minmax(0,1fr)_320px] items-start">
          {/* Board Column */}
          <div className="flex flex-col items-center gap-2.5">
            {/* Roblox Error 267 Override Easter Egg Banner (triggers on 10+ kills in one turn!) */}
            {state.robloxOverrideTriggered && !overrideDismissed && (
              <div
                data-testid="titan-roblox-override"
                className="flex w-full max-w-[540px] items-center justify-between gap-2 rounded-2xl border border-[#72767b] bg-[#2d3033] px-3.5 py-2 text-xs text-[#f2f4f5] shadow-xl"
              >
                <div className="min-w-0">
                  <div className="font-mono text-[11px] font-black text-amber-300">
                    ERROR CODE 267 — OVERRIDDEN BY MATRIX OF LEADERSHIP!
                  </div>
                  <div className="text-[11px] text-slate-300">
                    Сервер попытался кикнуть за разгром 10+ фигур за ход, но Титан Оптимус сильнее!
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => setOverrideDismissed(true)}
                  className="shrink-0 rounded-lg bg-white px-2.5 py-1 text-[10.5px] font-black text-slate-900 cursor-pointer"
                >
                  OOF!
                </button>
              </div>
            )}

            {/* 8x8 Tactical Arena */}
            <div
              data-testid="titan-board"
              className={`relative aspect-square w-full max-w-[540px] overflow-hidden rounded-2xl border-2 shadow-2xl ${
                robloxCam
                  ? 'border-amber-400 bg-[#4b5563]'
                  : 'border-sky-400/50 bg-slate-950'
              }`}
            >
              <div className="grid h-full w-full grid-cols-8 grid-rows-8">
                {Array.from({ length: TITAN_BOARD_SIZE * TITAN_BOARD_SIZE }, (_, idx) => {
                  const r = Math.floor(idx / TITAN_BOARD_SIZE);
                  const c = idx % TITAN_BOARD_SIZE;
                  const dark = (r + c) % 2 === 1;
                  const isMove = moveTargets.some((m) => m.row === r && m.col === c);
                  const isPreview = previewCells.some((p) => p.row === r && p.col === c);
                  const isTele = state.telegraphs.some((tg) =>
                    tg.cells.some((tc) => tc.row === r && tc.col === c)
                  );
                  const isLastFx = state.lastEffectCells.some((p) => p.row === r && p.col === c);
                  const enemy = state.enemies.find((e) => e.pos.row === r && e.pos.col === c);

                  return (
                    <button
                      key={`${r}-${c}`}
                      type="button"
                      data-testid={`titan-cell-${r}-${c}`}
                      onMouseEnter={() => setHoverCell({ row: r, col: c })}
                      onClick={() => handleBoardClick(r, c)}
                      className={`relative flex items-center justify-center border border-white/5 transition ${
                        robloxCam
                          ? dark
                            ? 'bg-[#6b7280]'
                            : 'bg-[#9ca3af]'
                          : dark
                            ? 'bg-slate-900'
                            : 'bg-slate-800/80'
                      } ${isPreview ? 'ring-2 ring-inset ring-amber-300 bg-amber-500/35' : ''} ${
                        isTele ? 'bg-rose-600/35 ring-1 ring-inset ring-rose-400/80' : ''
                      } ${isLastFx ? 'animate-pulse bg-sky-400/25' : ''} cursor-pointer`}
                    >
                      {robloxCam && (
                        <span className="pointer-events-none absolute inset-2 rounded-full border border-black/15 opacity-40" />
                      )}
                      {isMove && !selectedAbility && (
                        <span className="pointer-events-none h-2.5 w-2.5 rounded-full bg-sky-400/80 shadow-[0_0_8px_#38bdf8]" />
                      )}
                      {enemy && (
                        <div className="relative h-[86%] w-[86%]">
                          <CharacterIcon type={enemy.pieceType} unitId={enemy.unitId} team="black" />
                        </div>
                      )}
                    </button>
                  );
                })}
              </div>

              {/* Giant 2×2 Optimus Prime Overlay */}
              <div
                data-testid="titan-optimus-sprite"
                className="pointer-events-none absolute z-20 p-1 transition-all duration-200"
                style={{
                  left: `${(state.titan.pos.col / TITAN_BOARD_SIZE) * 100}%`,
                  top: `${(state.titan.pos.row / TITAN_BOARD_SIZE) * 100}%`,
                  width: `${(2 / TITAN_BOARD_SIZE) * 100}%`,
                  height: `${(2 / TITAN_BOARD_SIZE) * 100}%`,
                }}
              >
                <div className="relative h-full w-full rounded-2xl border-2 border-sky-300 bg-sky-950/65 p-1 shadow-[0_0_24px_rgba(56,189,248,0.55)]">
                  <OptimusTitanSprite matrixCharged={state.titan.cooldowns.titan_leadership_matrix === 0} />
                  <span className="absolute right-1 bottom-1 rounded bg-slate-950/90 px-1 font-mono text-[9px] font-black text-sky-300">
                    {state.titan.hp} HP
                  </span>
                </div>
              </div>

              {/* Boss Overlay (in Boss scenario) */}
              {state.boss && state.boss.hp > 0 && (
                <div
                  data-testid="titan-boss-sprite"
                  className="pointer-events-none absolute z-10 p-1 transition-all duration-200"
                  style={{
                    left: `${(state.boss.pos.col / TITAN_BOARD_SIZE) * 100}%`,
                    top: `${(state.boss.pos.row / TITAN_BOARD_SIZE) * 100}%`,
                    width: `${(state.boss.width / TITAN_BOARD_SIZE) * 100}%`,
                    height: `${(state.boss.height / TITAN_BOARD_SIZE) * 100}%`,
                  }}
                >
                  <div className="relative flex h-full w-full items-center justify-center rounded-2xl border-2 border-rose-500/80 bg-rose-950/50 p-1">
                    <BossSprite bossId={state.boss.id} phase={state.boss.phase} />
                    <span className="absolute right-1 bottom-1 rounded bg-slate-950/90 px-1 font-mono text-[9px] font-black text-rose-300">
                      {state.boss.id === 'sans'
                        ? `Увор: ${state.boss.dodgeCharges}`
                        : `${state.boss.hp}/${state.boss.maxHp}`}
                    </span>
                  </div>
                </div>
              )}

              {/* Victory / Defeat Overlay */}
              {state.winner && (
                <div
                  data-testid="titan-gameover-banner"
                  className="absolute inset-0 z-30 flex flex-col items-center justify-center gap-3 bg-slate-950/85 p-6 text-center backdrop-blur-sm"
                >
                  <Sparkles className="h-10 w-10 text-amber-300" />
                  <h2 className="text-2xl font-black text-white">
                    {state.winner === 'titan' ? 'АБСОЛЮТНАЯ ПОБЕДА ТИТАНА!' : 'ПОРАЖЕНИЕ'}
                  </h2>
                  <p className="max-w-sm text-xs leading-relaxed text-slate-300">
                    {state.winReason}
                  </p>
                  <div className="flex flex-wrap justify-center gap-2 text-[11px] font-mono text-sky-300">
                    <span>Ходов: {state.turn}</span>
                    <span>•</span>
                    <span>Уничтожено: {state.totalKills}</span>
                    <span>•</span>
                    <span>Урон: {state.totalDamageDealt}</span>
                  </div>
                  <div className="mt-2 flex flex-wrap justify-center gap-2">
                    <button
                      type="button"
                      onClick={handleRestart}
                      className="rounded-xl bg-sky-500 px-4 py-2 text-xs font-black text-slate-950 hover:bg-sky-400 cursor-pointer"
                    >
                      Сыграть ещё
                    </button>
                    <button
                      type="button"
                      onClick={() => setPhase('setup')}
                      className="rounded-xl border border-slate-600 bg-slate-900 px-4 py-2 text-xs font-bold text-white hover:border-sky-400 cursor-pointer"
                    >
                      Другой сценарий
                    </button>
                  </div>
                </div>
              )}
            </div>
          </div>

          {/* Right HUD & Abilities Panel */}
          <aside className="space-y-3 rounded-2xl border border-bb-border bg-bb-card p-3.5">
            {/* Optimus HP & AP */}
            <div className="space-y-2 rounded-xl border border-sky-400/35 bg-bb-inset p-3">
              <div className="flex items-center justify-between text-xs font-black">
                <span className="inline-flex items-center gap-1.5 text-sky-300">
                  <Shield className="h-4 w-4" />
                  Оптимус Прайм (2×2)
                </span>
                <span data-testid="titan-hp-text" className="font-mono text-bb-text">
                  {state.titan.hp}/{state.titan.maxHp}
                </span>
              </div>
              <div className="h-2 w-full overflow-hidden rounded-full bg-slate-800">
                <div
                  className="h-full rounded-full bg-gradient-to-r from-sky-400 to-blue-500 transition-all"
                  style={{ width: `${hpPct}%` }}
                />
              </div>
              <div className="flex items-center justify-between text-[11px]">
                <span className="font-bold text-bb-muted">Очки действий (ОД):</span>
                <span
                  data-testid="titan-ap-text"
                  className="inline-flex items-center gap-1 rounded-full bg-amber-500/20 px-2 py-0.5 font-mono font-black text-amber-300"
                >
                  <Zap className="h-3 w-3" />
                  {state.titan.ap} / {state.titan.maxAp}
                </span>
              </div>
            </div>

            {/* 3 Titan Abilities */}
            <div className="space-y-2">
              <div className="text-[10.5px] font-black uppercase tracking-wider text-bb-muted">
                Способности Титана (выберите и кликните по полю)
              </div>
              {(Object.keys(TITAN_ABILITIES) as TitanAbilityId[]).map((abId) => {
                const ab = TITAN_ABILITIES[abId];
                const cd = state.titan.cooldowns[abId] ?? 0;
                const canUse = !state.winner && state.titan.ap >= ab.apCost && cd === 0;
                const active = selectedAbility === abId;
                return (
                  <button
                    key={abId}
                    type="button"
                    data-testid={`titan-ability-${abId}`}
                    disabled={!canUse}
                    onClick={() => {
                      hapticFeedback('tap');
                      setSelectedAbility(active ? null : abId);
                    }}
                    className={`w-full rounded-xl border p-2.5 text-left transition ${
                      active
                        ? 'border-amber-400 bg-amber-500/20 ring-1 ring-amber-300 cursor-pointer'
                        : canUse
                          ? 'border-bb-border bg-bb-inset hover:border-sky-400 cursor-pointer'
                          : 'border-bb-border/50 bg-bb-inset/50 opacity-55 cursor-not-allowed'
                    }`}
                  >
                    <div className="flex items-center justify-between gap-1 text-xs font-black text-bb-text">
                      <span>{ab.name}</span>
                      <span className="rounded bg-bb-card px-1.5 py-0.5 font-mono text-[10px] text-amber-300">
                        {cd > 0 ? `КД ${cd}х` : `${ab.apCost} ОД`}
                      </span>
                    </div>
                    <p className="mt-1 text-[10.5px] leading-snug text-bb-muted">{ab.shortDesc}</p>
                  </button>
                );
              })}

              <button
                type="button"
                data-testid="titan-end-turn-btn"
                disabled={Boolean(state.winner)}
                onClick={handleEndTurn}
                className="w-full min-h-[38px] rounded-xl border border-bb-border bg-bb-elevated px-3 py-1.5 text-xs font-black text-bb-text transition hover:border-bb-accent disabled:opacity-50 cursor-pointer"
              >
                Завершить ход (Ход #{state.turn})
              </button>
            </div>

            {/* Compact Combat Log */}
            <div className="max-h-40 space-y-1 overflow-y-auto rounded-xl border border-bb-border bg-bb-inset p-2 text-[10.5px]">
              {state.log.slice(0, 8).map((entry) => (
                <div
                  key={entry.id}
                  className={
                    entry.tone === 'victory'
                      ? 'font-bold text-emerald-300'
                      : entry.tone === 'epic'
                        ? 'font-bold text-amber-300'
                        : entry.tone === 'enemy'
                          ? 'text-rose-300'
                          : 'text-bb-muted'
                  }
                >
                  [{entry.turn}] {entry.text}
                </div>
              ))}
            </div>
          </aside>
        </div>
      )}
    </div>
  );
};

import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { soundEngine } from '../audio/soundEngine';
import { BOSS_CATALOG, BOSS_ORDER } from '../engine/characters';
import { FACTION_CATALOG, FACTION_ORDER } from '../engine/factions';
import {
  OptimusTitanState,
  TITAN_ABILITIES,
  TITAN_BOARD_SIZE,
  TITAN_SNAP_INTERRUPT_THRESHOLD,
  TitanAbilityId,
  TitanHazardKind,
  TitanScenario,
  TitanVisualEvent,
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
  AlertTriangle,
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
import { FloatingNumbers, FloatingPopup } from './FloatingNumbers';
import { BossSprite, OptimusTitanSprite } from './svg/BossIcons';
import { CharacterIcon } from './svg/CharacterIcons';
import { ThemeControl } from './ThemeControl';
import { ActiveBeamVfx, ActiveBurstVfx, VfxOverlay } from './VfxOverlay';

interface OptimusTitanViewProps {
  onBackToMenu: () => void;
}

const FILES = ['a', 'b', 'c', 'd', 'e', 'f', 'g', 'h'] as const;
const RANKS = ['8', '7', '6', '5', '4', '3', '2', '1'] as const;

const HAZARD_STYLES: Record<TitanHazardKind, { bg: string; label: string; icon: string }> = {
  lava: { bg: 'bg-orange-600/45 ring-1 ring-inset ring-orange-400/80', label: 'Лава', icon: '🔥' },
  electric: { bg: 'bg-cyan-500/35 ring-1 ring-inset ring-cyan-300/80', label: 'Ток', icon: '⚡' },
  emp: { bg: 'bg-fuchsia-600/35 ring-1 ring-inset ring-fuchsia-400/80', label: 'ЭМИ', icon: '🌀' },
  radiation: { bg: 'bg-sky-500/40 ring-1 ring-inset ring-sky-300/85', label: 'Радиация', icon: '☢' },
  scorch: { bg: 'bg-amber-600/40 ring-1 ring-inset ring-amber-400/80', label: 'Ожог', icon: '☄' },
};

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

  // Live VFX & Feedback overlays (matching main ChessBoard standard!)
  const [beams, setBeams] = useState<ActiveBeamVfx[]>([]);
  const [bursts, setBursts] = useState<ActiveBurstVfx[]>([]);
  const [popups, setPopups] = useState<FloatingPopup[]>([]);
  const [boardShake, setBoardShake] = useState<'none' | 'medium' | 'heavy'>('none');
  const [hitFlash, setHitFlash] = useState<{ titan: boolean; boss: boolean }>({
    titan: false,
    boss: false,
  });
  const fxSeqRef = useRef(0);
  const fxTimersRef = useRef<number[]>([]);

  const clearFxTimers = useCallback(() => {
    for (const id of fxTimersRef.current) {
      window.clearTimeout(id);
    }
    fxTimersRef.current = [];
  }, []);

  useEffect(() => clearFxTimers, [clearFxTimers]);

  const scheduleFx = useCallback((fn: () => void, ms: number) => {
    const id = window.setTimeout(() => {
      fxTimersRef.current = fxTimersRef.current.filter((t) => t !== id);
      fn();
    }, ms);
    fxTimersRef.current.push(id);
  }, []);

  const dispatchVisualEvents = useCallback(
    (events: TitanVisualEvent[], killedMore: boolean, isRoblox: boolean) => {
      if (isRoblox && killedMore) {
        playRobloxOofThud();
      }
      let soundCount = 0;
      for (const ev of events) {
        if (ev.type === 'beam') {
          const id = `tbeam-${++fxSeqRef.current}`;
          setBeams((prev) => [...prev, { id, kind: ev.kind, from: ev.from, to: ev.to, width: ev.width }]);
          scheduleFx(() => {
            setBeams((prev) => prev.filter((b) => b.id !== id));
          }, 560);
        } else if (ev.type === 'burst') {
          const id = `tburst-${++fxSeqRef.current}`;
          setBursts((prev) => [...prev, { id, kind: ev.kind, pos: ev.pos }]);
          scheduleFx(() => {
            setBursts((prev) => prev.filter((b) => b.id !== id));
          }, 620);
        } else if (ev.type === 'float') {
          const id = `tfloat-${++fxSeqRef.current}`;
          setPopups((prev) => [...prev, { id, pos: ev.pos, text: ev.text, color: ev.color }]);
          scheduleFx(() => {
            setPopups((prev) => prev.filter((p) => p.id !== id));
          }, 980);
        } else if (ev.type === 'shake') {
          setBoardShake(ev.intensity);
          scheduleFx(() => setBoardShake('none'), ev.intensity === 'heavy' ? 420 : 280);
        } else if (ev.type === 'flash') {
          setHitFlash((prev) => ({ ...prev, [ev.target]: true }));
          scheduleFx(() => {
            setHitFlash((prev) => ({ ...prev, [ev.target]: false }));
          }, 260);
        } else if (ev.type === 'sound' && soundCount < 3) {
          // Stagger multiple SFX slightly so boss counterattacks read cleanly
          const delay = soundCount * 110;
          soundCount += 1;
          if (!(isRoblox && killedMore && delay === 0)) {
            scheduleFx(() => {
              soundEngine.play(ev.sfx, {
                cue: ev.cue,
                bossId: ev.bossId,
                unitId: ev.unitId,
              });
            }, delay);
          }
        }
      }
    },
    [scheduleFx]
  );

  useBackHandler(
    true,
    () => {
      if (phase === 'battle') {
        setPhase('setup');
        return;
      }
      onBackToMenu();
    },
    29
  );

  const moveTargets = useMemo(() => {
    if (selectedAbility || state.winner) return [];
    return getTitanMoveTargets(state);
  }, [state, selectedAbility]);

  const previewCells = useMemo(() => {
    if (!selectedAbility || state.winner) return [];
    const anchor =
      hoverCell ??
      (state.boss
        ? { row: state.boss.pos.row, col: state.boss.pos.col }
        : { row: Math.max(0, state.titan.pos.row - 1), col: state.titan.pos.col });
    return getTitanAbilityZoneCells(state, selectedAbility, anchor);
  }, [state, selectedAbility, hoverCell]);

  const startScenario = (scenario: TitanScenario) => {
    clearFxTimers();
    setBeams([]);
    setBursts([]);
    setPopups([]);
    setBoardShake('none');
    setHitFlash({ titan: false, boss: false });
    hapticFeedback('ability');
    soundEngine.play('bossRoar', {
      cue: scenario.kind === 'boss' ? undefined : 'optimus_matrix',
      bossId: scenario.kind === 'boss' ? scenario.bossId : undefined,
    });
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
        dispatchVisualEvents(next.lastEvents, next.totalKills > prevKills, robloxCam);
        setState(next);
        setSelectedAbility(null);
        setHoverCell(null);
      }
      return;
    }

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
      hapticFeedback(next.totalKills > prevKills ? 'heavy' : 'hit');
      dispatchVisualEvents(next.lastEvents, next.totalKills > prevKills, robloxCam);
      setState(next);
    }
  };

  const handleEndTurn = () => {
    hapticFeedback('tap');
    setSelectedAbility(null);
    const next = endOptimusTitanTurn(state);
    dispatchVisualEvents(next.lastEvents, false, robloxCam);
    setState(next);
  };

  const handleRestart = () => {
    startScenario(state.scenario);
  };

  const hpPct = Math.max(0, Math.min(100, Math.round((state.titan.hp / state.titan.maxHp) * 100)));
  const bossHpPct = state.boss
    ? Math.max(0, Math.min(100, Math.round((state.boss.hp / Math.max(1, state.boss.maxHp)) * 100)))
    : 0;
  const activeTelegraphLabel = state.telegraphs[0]?.label ?? null;

  return (
    <div
      data-testid="optimus-titan-view"
      className={`safe-app-shell relative z-10 mx-auto flex min-h-dvh w-full max-w-6xl flex-col sm:px-6 ${
        robloxCam ? 'ring-2 ring-inset ring-amber-400/40' : ''
      }`}
    >
      {/* Top Bar */}
      <header className="flex flex-wrap items-center justify-between gap-2 pb-3">
        <div className="flex min-w-0 items-center gap-2">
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
            className="inline-flex min-h-[38px] shrink-0 items-center gap-1.5 rounded-xl border border-bb-border bg-bb-card px-2.5 py-1.5 text-xs font-bold text-bb-text transition hover:border-bb-accent sm:px-3 cursor-pointer"
          >
            <ArrowLeft className="h-4 w-4" />
            <span>{phase === 'battle' ? 'Сценарии' : 'Меню'}</span>
          </button>

          <div className="min-w-0">
            <div className="flex items-center gap-1.5">
              <span className="shrink-0 rounded-md bg-amber-500/20 px-1.5 py-0.5 text-[9.5px] font-black uppercase text-amber-300 ring-1 ring-amber-400/40">
                ТИТАН 2×2
              </span>
              <h1 className="truncate text-sm font-black text-bb-text sm:text-base">
                Оптимус Прайм
              </h1>
            </div>
            <p className="truncate text-[10.5px] text-bb-muted">
              500 HP • 3 ОД • Локальный режим без влияния на PvP
            </p>
          </div>
        </div>

        {/* Theme + Roblox Easter Egg + Restart */}
        <div className="flex shrink-0 items-center gap-1.5">
          <ThemeControl />
          <button
            type="button"
            data-testid="titan-roblox-toggle"
            onClick={() => {
              hapticFeedback('tap');
              const nextVal = !robloxCam;
              setRobloxCam(nextVal);
              if (nextVal) playRobloxOofThud();
            }}
            className={`inline-flex min-h-[36px] items-center gap-1 rounded-xl border px-2 py-1 text-[10.5px] font-black transition sm:px-2.5 sm:text-[11px] cursor-pointer ${
              robloxCam
                ? 'border-amber-400 bg-amber-500/25 text-amber-200 shadow-[0_0_12px_rgba(251,191,36,0.35)]'
                : 'border-bb-border bg-bb-card text-bb-muted hover:text-bb-text'
            }`}
          >
            <Gamepad2 className="h-3.5 w-3.5 shrink-0" />
            <span>{robloxCam ? 'ROBLOX: ON' : 'ROBLOX'}</span>
          </button>

          {phase === 'battle' && (
            <button
              type="button"
              data-testid="titan-restart-btn"
              onClick={handleRestart}
              aria-label="Начать заново"
              className="inline-flex min-h-[36px] items-center gap-1 rounded-xl border border-bb-border bg-bb-card px-2 py-1 text-[11px] font-bold text-bb-text transition hover:border-bb-accent sm:px-2.5 cursor-pointer"
            >
              <RotateCcw className="h-3.5 w-3.5" />
              <span className="hidden sm:inline">Заново</span>
            </button>
          )}
        </div>
      </header>

      {/* Setup Scenario Picker */}
      {phase === 'setup' ? (
        <section
          data-testid="titan-setup-panel"
          className="mx-auto mt-1 w-full max-w-4xl space-y-4 rounded-3xl border border-sky-400/40 bg-bb-card p-3.5 shadow-2xl sm:p-6"
        >
          <div className="flex flex-col items-center gap-4 rounded-2xl border border-bb-border bg-bb-inset p-3.5 sm:flex-row sm:p-4">
            <div className="h-24 w-24 shrink-0 rounded-2xl border border-sky-400/50 bg-slate-950 p-2 shadow-[0_0_24px_rgba(56,189,248,0.25)]">
              <OptimusTitanSprite matrixCharged />
            </div>
            <div className="min-w-0 flex-1 text-center sm:text-left">
              <h2 className="text-base font-black text-bb-text sm:text-xl">
                Управляемый Титан Оптимус Прайм (2×2)
              </h2>
              <p className="mt-1 text-xs leading-relaxed text-bb-muted">
                <strong className="text-sky-300">500 HP</strong> + регенерация +20 HP/ход + Щит Лидера (-35% урона) +{' '}
                <strong className="text-amber-300">3 ОД за ход</strong>. Выберите противника: тактическую армию любой из
                9 фракций или полноформатную битву гигантов с любым из 9 боссов!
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
              className={`inline-flex min-h-[38px] items-center justify-center gap-1.5 rounded-xl px-2 text-[11px] font-black transition sm:text-xs cursor-pointer ${
                modeTab === 'army' ? 'bg-bb-accent text-white shadow' : 'text-bb-muted hover:text-bb-text'
              }`}
            >
              <Swords className="h-4 w-4 shrink-0" />
              <span className="truncate">Против армии (9)</span>
            </button>
            <button
              type="button"
              data-testid="titan-tab-boss"
              onClick={() => {
                hapticFeedback('tap');
                setModeTab('boss');
              }}
              className={`inline-flex min-h-[38px] items-center justify-center gap-1.5 rounded-xl px-2 text-[11px] font-black transition sm:text-xs cursor-pointer ${
                modeTab === 'boss' ? 'bg-rose-600 text-white shadow' : 'text-bb-muted hover:text-bb-text'
              }`}
            >
              <Skull className="h-4 w-4 shrink-0" />
              <span className="truncate">Против Босса (9)</span>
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
                      className={`flex min-w-0 flex-col items-center gap-1.5 rounded-2xl border p-2 text-center transition sm:p-2.5 cursor-pointer ${
                        active
                          ? 'border-bb-accent bg-bb-accent/15 ring-1 ring-bb-accent/60'
                          : 'border-bb-border bg-bb-inset hover:border-bb-accent/50'
                      }`}
                    >
                      <div className="h-11 w-11">
                        <CharacterIcon type="king" unitId={meta.baseUnits.king} team="black" />
                      </div>
                      <span className="w-full truncate text-[10.5px] font-black text-bb-text sm:text-[11px]">
                        {meta.shortName}
                      </span>
                    </button>
                  );
                })}
              </div>

              <button
                type="button"
                data-testid="titan-start-army-btn"
                onClick={() => startScenario({ kind: 'army', faction: selectedFaction })}
                className="min-h-[44px] w-full rounded-2xl bg-gradient-to-r from-sky-500 via-blue-600 to-indigo-600 px-4 py-2.5 text-xs font-black uppercase tracking-wider text-white shadow-lg transition hover:brightness-110 sm:text-sm cursor-pointer"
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
                    className={`rounded-lg px-2.5 py-1 text-xs font-black cursor-pointer ${
                      bossDiff === 'normal' ? 'bg-bb-accent text-white' : 'bg-bb-card text-bb-muted'
                    }`}
                  >
                    Обычный
                  </button>
                  <button
                    type="button"
                    onClick={() => setBossDiff('nightmare')}
                    className={`inline-flex items-center gap-1 rounded-lg px-2.5 py-1 text-xs font-black cursor-pointer ${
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
                      className={`flex min-w-0 flex-col items-center gap-1.5 rounded-2xl border p-2 text-center transition cursor-pointer ${
                        active
                          ? 'border-rose-500 bg-rose-950/35 ring-1 ring-rose-400/60'
                          : 'border-bb-border bg-bb-inset hover:border-rose-400/50'
                      }`}
                    >
                      <div className="h-12 w-12">
                        <BossSprite bossId={bid} phase={1} compact />
                      </div>
                      <span className="line-clamp-1 w-full text-[10.5px] font-black text-bb-text">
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
                className="min-h-[44px] w-full rounded-2xl bg-gradient-to-r from-rose-600 to-orange-500 px-4 py-2.5 text-xs font-black uppercase tracking-wider text-white shadow-lg transition hover:brightness-110 sm:text-sm cursor-pointer"
              >
                Битва Титанов: Оптимус vs {BOSS_CATALOG[selectedBoss].name}
              </button>
            </div>
          )}
        </section>
      ) : (
        /* Active Titan Battle Arena */
        <div className="grid flex-1 items-start gap-4 lg:grid-cols-[minmax(0,1fr)_330px]">
          {/* Board Column */}
          <div className="flex min-w-0 flex-col items-center gap-2.5">
            {/* Boss Status Strip (Boss scenario) */}
            {state.boss && (
              <div
                data-testid="titan-boss-hud"
                className="w-full max-w-[560px] rounded-2xl border border-rose-500/45 bg-bb-card p-2.5 shadow-lg"
              >
                <div className="flex items-center justify-between gap-2">
                  <div className="flex min-w-0 items-center gap-2">
                    <div className="h-9 w-9 shrink-0 rounded-xl border border-rose-400/40 bg-bb-inset p-1">
                      <BossSprite bossId={state.boss.id} phase={state.boss.phase} compact />
                    </div>
                    <div className="min-w-0">
                      <div className="flex flex-wrap items-center gap-1.5">
                        <span className="truncate text-xs font-black text-bb-text">
                          {state.boss.name}
                        </span>
                        <span className="rounded bg-rose-500/20 px-1.5 py-0.5 text-[9.5px] font-black text-rose-300">
                          ФАЗА {state.boss.phase}
                        </span>
                        {(state.boss.cyberShieldTurns ?? 0) > 0 && (
                          <span className="rounded bg-purple-500/25 px-1.5 py-0.5 text-[9.5px] font-bold text-purple-200">
                            Кибер-щит
                          </span>
                        )}
                        {(state.boss.stunnedTurns ?? 0) > 0 && (
                          <span className="rounded bg-cyan-500/25 px-1.5 py-0.5 text-[9.5px] font-bold text-cyan-200">
                            Оглушён
                          </span>
                        )}
                      </div>
                      {activeTelegraphLabel && (
                        <div className="mt-0.5 flex items-center gap-1 text-[10.5px] font-bold text-rose-300">
                          <AlertTriangle className="h-3 w-3 shrink-0" />
                          <span className="truncate">{activeTelegraphLabel}</span>
                        </div>
                      )}
                    </div>
                  </div>
                  <div className="shrink-0 text-right font-mono text-xs font-black text-rose-300">
                    {state.boss.id === 'sans'
                      ? `Увор: ${state.boss.dodgeCharges}/${state.boss.maxDodgeCharges}`
                      : `${state.boss.hp}/${state.boss.maxHp}`}
                  </div>
                </div>
                {state.boss.id !== 'sans' && (
                  <div className="mt-2 h-2 w-full overflow-hidden rounded-full bg-bb-inset">
                    <div
                      className="h-full rounded-full bg-gradient-to-r from-rose-500 via-pink-500 to-amber-400 transition-all duration-300"
                      style={{ width: `${bossHpPct}%` }}
                    />
                  </div>
                )}
                {state.boss.id === 'thanos' && (state.boss.snapTurnsLeft ?? 0) > 0 && (
                  <div
                    data-testid="titan-thanos-snap-bar"
                    className="mt-2 flex items-center justify-between gap-2 rounded-xl border border-amber-400/50 bg-amber-950/40 px-2.5 py-1 text-[10.5px] font-black text-amber-200"
                  >
                    <span>⚠️ ЩЕЛЧОК ({state.boss.snapTurnsLeft}х): сорвите уроном!</span>
                    <span className="font-mono">
                      {state.boss.snapDamageTaken ?? 0}/{TITAN_SNAP_INTERRUPT_THRESHOLD}
                    </span>
                  </div>
                )}
              </div>
            )}

            {/* Roblox Error 267 Override Easter Egg Banner */}
            {state.robloxOverrideTriggered && !overrideDismissed && (
              <div
                data-testid="titan-roblox-override"
                className="flex w-full max-w-[560px] items-center justify-between gap-2 rounded-2xl border border-[#72767b] bg-[#2d3033] px-3.5 py-2 text-xs text-[#f2f4f5] shadow-xl"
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

            {/* 8x8 Tactical Arena with ChessBoard theme tiles, coordinates & VFX */}
            <div className="w-full max-w-[560px]">
              <div className="relative pl-4 pb-4">
                {/* Rank Coordinates */}
                <div className="pointer-events-none absolute top-0 bottom-4 left-0 flex w-4 flex-col justify-around text-center">
                  {RANKS.map((rk) => (
                    <span key={rk} className="bb-coord-label font-mono text-[10px] font-bold">
                      {rk}
                    </span>
                  ))}
                </div>
                {/* File Coordinates */}
                <div className="pointer-events-none absolute right-0 bottom-0 left-4 flex h-4 items-center justify-around">
                  {FILES.map((fl) => (
                    <span key={fl} className="bb-coord-label font-mono text-[10px] font-bold">
                      {fl}
                    </span>
                  ))}
                </div>

                <div
                  data-testid="titan-board"
                  className={`relative aspect-square w-full overflow-hidden rounded-2xl border-2 shadow-2xl ${
                    robloxCam
                      ? 'border-amber-400 bg-[#4b5563]'
                      : 'bb-board-frame'
                  } ${
                    boardShake === 'heavy'
                      ? 'animate-board-shake'
                      : boardShake === 'medium'
                        ? 'animate-board-shake'
                        : ''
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
                      const hazard = state.hazards.find((h) => h.pos.row === r && h.pos.col === c);
                      const obstacle = state.obstacles.find((o) => o.pos.row === r && o.pos.col === c);
                      const enemy = state.enemies.find((e) => e.pos.row === r && e.pos.col === c);

                      const previewClass =
                        selectedAbility === 'titan_ion_cannon'
                          ? 'ring-2 ring-inset ring-cyan-300 bg-cyan-400/35'
                          : selectedAbility === 'titan_leadership_matrix'
                            ? 'ring-2 ring-inset ring-amber-300 bg-amber-400/35'
                            : 'ring-2 ring-inset ring-orange-300 bg-orange-500/35';

                      return (
                        <button
                          key={`${r}-${c}`}
                          type="button"
                          data-testid={`titan-cell-${r}-${c}`}
                          onMouseEnter={() => setHoverCell({ row: r, col: c })}
                          onClick={() => handleBoardClick(r, c)}
                          className={`relative flex items-center justify-center transition-colors cursor-pointer ${
                            robloxCam
                              ? dark
                                ? 'bg-[#6b7280] border border-black/15'
                                : 'bg-[#9ca3af] border border-black/15'
                              : dark
                                ? 'bb-tile-dark'
                                : 'bb-tile-light'
                          }`}
                        >
                          {robloxCam && (
                            <span className="pointer-events-none absolute inset-2 rounded-full border border-black/20 opacity-45" />
                          )}

                          {/* Hazard Zone Layer */}
                          {hazard && (
                            <span
                              title={HAZARD_STYLES[hazard.kind].label}
                              className={`pointer-events-none absolute inset-0 flex items-end justify-start p-0.5 text-[10px] ${HAZARD_STYLES[hazard.kind].bg}`}
                            >
                              {HAZARD_STYLES[hazard.kind].icon}
                            </span>
                          )}

                          {/* Boss Red Striped Telegraph */}
                          {isTele && (
                            <span
                              className="pointer-events-none absolute inset-0 ring-1 ring-inset ring-rose-400/90"
                              style={{
                                backgroundImage:
                                  'repeating-linear-gradient(135deg, rgba(244,63,94,0.34) 0px, rgba(244,63,94,0.34) 6px, rgba(159,18,57,0.18) 6px, rgba(159,18,57,0.18) 12px)',
                              }}
                            >
                              <span className="absolute top-0.5 right-0.5 flex h-3.5 w-3.5 items-center justify-center rounded-full bg-rose-600/90 text-[8px] font-black text-white">
                                !
                              </span>
                            </span>
                          )}

                          {/* Ability Zone Preview */}
                          {isPreview && (
                            <span className={`pointer-events-none absolute inset-0 z-10 ${previewClass}`} />
                          )}

                          {/* Valid 2×2 Stride Marker */}
                          {isMove && !selectedAbility && (
                            <span className="pointer-events-none z-10 h-2.5 w-2.5 rounded-full bg-sky-400/90 ring-2 ring-white/50 shadow-[0_0_8px_#38bdf8]" />
                          )}

                          {/* Obstacle (Kong Boulder / Thanos Debris) */}
                          {obstacle && (
                            <span
                              title={obstacle.kind === 'boulder' ? 'Каменный валун (+25 ур. Конгу при разрушении!)' : 'Обломки'}
                              className="pointer-events-none z-10 flex h-[74%] w-[74%] items-center justify-center rounded-xl border-2 border-amber-400/60 bg-stone-700/90 text-sm shadow-md"
                            >
                              {obstacle.kind === 'boulder' ? '🪨' : '🧱'}
                            </span>
                          )}

                          {/* Enemy Army Unit or Canonical Boss Ally */}
                          {enemy && (
                            <div className="relative z-10 h-[88%] w-[88%]">
                              <CharacterIcon type={enemy.pieceType} unitId={enemy.unitId} team="black" />
                              {enemy.isBossMinion && (
                                <span className="pointer-events-none absolute -top-0.5 left-1/2 -translate-x-1/2 rounded bg-rose-600 px-1 text-[7px] font-black uppercase text-white">
                                  БОСС
                                </span>
                              )}
                            </div>
                          )}
                        </button>
                      );
                    })}
                  </div>

                  {/* Giant 2×2 Optimus Prime Overlay */}
                  <div
                    data-testid="titan-optimus-sprite"
                    className="pointer-events-none absolute z-20 p-1 transition-all duration-200 ease-out"
                    style={{
                      left: `${(state.titan.pos.col / TITAN_BOARD_SIZE) * 100}%`,
                      top: `${(state.titan.pos.row / TITAN_BOARD_SIZE) * 100}%`,
                      width: `${(2 / TITAN_BOARD_SIZE) * 100}%`,
                      height: `${(2 / TITAN_BOARD_SIZE) * 100}%`,
                    }}
                  >
                    <div
                      className={`relative h-full w-full rounded-2xl border-2 p-1 shadow-[0_0_24px_rgba(56,189,248,0.6)] transition-transform ${
                        hitFlash.titan
                          ? 'border-rose-400 bg-rose-600/45 scale-[0.97]'
                          : 'border-sky-300 bg-gradient-to-b from-sky-950/75 via-blue-950/70 to-amber-950/45'
                      }`}
                    >
                      <span className="absolute -top-2 left-1/2 -translate-x-1/2 whitespace-nowrap rounded-full border border-amber-300/80 bg-gradient-to-r from-sky-600 to-blue-700 px-1.5 py-0.5 text-[7.5px] font-black uppercase tracking-wider text-white shadow">
                        ОПТИМУС 2×2
                      </span>
                      <OptimusTitanSprite matrixCharged={state.titan.cooldowns.titan_leadership_matrix === 0} />
                      <div className="absolute right-1 bottom-1 left-1 rounded-md bg-slate-950/90 px-1 py-0.5">
                        <div className="flex items-center justify-between font-mono text-[8px] font-black text-sky-200">
                          <span>{state.titan.hp}/{state.titan.maxHp}</span>
                          <span className="text-amber-300">⚡{state.titan.ap} ОД</span>
                        </div>
                        <div className="mt-0.5 h-1 w-full overflow-hidden rounded-full bg-slate-800">
                          <div
                            className="h-full rounded-full bg-gradient-to-r from-sky-400 to-emerald-400 transition-all"
                            style={{ width: `${hpPct}%` }}
                          />
                        </div>
                      </div>
                    </div>
                  </div>

                  {/* Boss Overlay (in Boss scenario) */}
                  {state.boss && state.boss.hp > 0 && (
                    <div
                      data-testid="titan-boss-sprite"
                      className="pointer-events-none absolute z-10 p-1 transition-all duration-200 ease-out"
                      style={{
                        left: `${(state.boss.pos.col / TITAN_BOARD_SIZE) * 100}%`,
                        top: `${(state.boss.pos.row / TITAN_BOARD_SIZE) * 100}%`,
                        width: `${(state.boss.width / TITAN_BOARD_SIZE) * 100}%`,
                        height: `${(state.boss.height / TITAN_BOARD_SIZE) * 100}%`,
                      }}
                    >
                      <div
                        className={`relative flex h-full w-full items-center justify-center rounded-2xl border-2 p-1 shadow-[0_0_22px_rgba(244,63,94,0.4)] transition-transform ${
                          hitFlash.boss
                            ? 'border-amber-300 bg-amber-400/45 scale-[0.96]'
                            : 'border-rose-500/85 bg-rose-950/55'
                        }`}
                      >
                        <BossSprite bossId={state.boss.id} phase={state.boss.phase} />
                        <span className="absolute right-1 bottom-1 rounded bg-slate-950/90 px-1 font-mono text-[8.5px] font-black text-rose-300">
                          {state.boss.id === 'sans'
                            ? `Увор: ${state.boss.dodgeCharges}`
                            : `${state.boss.hp}/${state.boss.maxHp}`}
                        </span>
                      </div>
                    </div>
                  )}

                  {/* Full Live VFX Overlay & Floating Damage Numbers */}
                  <VfxOverlay beams={beams} bursts={bursts} afterimages={[]} boardSize={8} />
                  <FloatingNumbers popups={popups} boardSize={8} />

                  {/* Victory / Defeat Overlay */}
                  {state.winner && (
                    <div
                      data-testid="titan-gameover-banner"
                      className="absolute inset-0 z-30 flex flex-col items-center justify-center gap-3 bg-slate-950/85 p-5 text-center backdrop-blur-sm"
                    >
                      <Sparkles className="h-10 w-10 text-amber-300" />
                      <h2 className="text-xl font-black text-white sm:text-2xl">
                        {state.winner === 'titan' ? 'АБСОЛЮТНАЯ ПОБЕДА ТИТАНА!' : 'ПОРАЖЕНИЕ'}
                      </h2>
                      <p className="max-w-sm text-xs leading-relaxed text-slate-300">
                        {state.winReason}
                      </p>
                      <div className="flex flex-wrap justify-center gap-2 font-mono text-[11px] text-sky-300">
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
            </div>
          </div>

          {/* Right HUD & Abilities Panel */}
          <aside className="min-w-0 space-y-3 rounded-2xl border border-bb-border bg-bb-card p-3.5">
            {/* Optimus HP & AP */}
            <div className="space-y-2 rounded-xl border border-sky-400/35 bg-bb-inset p-3">
              <div className="flex items-center justify-between gap-2 text-xs font-black">
                <span className="inline-flex min-w-0 items-center gap-1.5 text-sky-300">
                  <Shield className="h-4 w-4 shrink-0" />
                  <span className="truncate">Оптимус Прайм (2×2)</span>
                </span>
                <span data-testid="titan-hp-text" className="shrink-0 font-mono text-bb-text">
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
              {state.scenario.kind === 'army' && (
                <div className="flex items-center justify-between text-[10.5px] text-bb-muted">
                  <span>Врагов осталось:</span>
                  <span className="font-mono font-black text-rose-300">{state.enemies.length}</span>
                </div>
              )}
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
                      <span className="truncate">{ab.name}</span>
                      <span className="shrink-0 rounded bg-bb-card px-1.5 py-0.5 font-mono text-[10px] text-amber-300">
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
                className="min-h-[38px] w-full rounded-xl border border-bb-border bg-bb-elevated px-3 py-1.5 text-xs font-black text-bb-text transition hover:border-bb-accent disabled:opacity-50 cursor-pointer"
              >
                Завершить ход (Ход #{state.turn})
              </button>
            </div>

            {/* Compact Combat Log */}
            <div className="arcade-scroll max-h-40 space-y-1 overflow-y-auto rounded-xl border border-bb-border bg-bb-inset p-2 text-[10.5px]">
              {state.log.slice(0, 10).map((entry) => (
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

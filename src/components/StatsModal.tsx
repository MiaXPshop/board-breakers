import React, { useEffect, useMemo, useState } from 'react';
import { BOSS_CATALOG } from '../engine/characters';
import { UNIT_CATALOG } from '../engine/factions';
import { AbilityId, BossId } from '../engine/types';
import { hapticFeedback, useBackHandler } from '../platform/device';
import {
  APP_VERSION,
  PlayerStats,
  formatPlayTime,
  formatStatDate,
  getFavoriteAbility,
  getWinRatePercent,
  playerStats,
} from '../stats/playerStats';
import {
  BarChart3,
  Bot,
  Calendar,
  Clock,
  Flame,
  RotateCcw,
  Shield,
  Skull,
  Sparkles,
  Swords,
  Trash2,
  Trophy,
  Users,
  Wifi,
  X,
} from 'lucide-react';
import { BossSprite } from './svg/BossIcons';
import { InfoTooltip } from './InfoTooltip';

interface StatsModalProps {
  open: boolean;
  onClose: () => void;
}

const BOSS_ORDER: readonly BossId[] = ['eye_of_cthulhu', 'wall_of_flesh', 'sans'];

function buildAbilityNameMap(): Record<AbilityId, string> {
  const map = {} as Record<AbilityId, string>;
  for (const def of Object.values(UNIT_CATALOG)) {
    for (const ab of def.abilities) {
      map[ab.id] = ab.name;
    }
  }
  return map;
}

export const StatsModal: React.FC<StatsModalProps> = ({ open, onClose }) => {
  const [stats, setStats] = useState<PlayerStats>(() => playerStats.getStats());
  const [livePlaySeconds, setLivePlaySeconds] = useState<number>(() =>
    playerStats.getLivePlayTimeSeconds()
  );
  const [confirmReset, setConfirmReset] = useState(false);

  const abilityNames = useMemo(() => buildAbilityNameMap(), []);

  useBackHandler(open, onClose, 30);

  useEffect(() => {
    if (!open) {
      setConfirmReset(false);
      return;
    }

    setStats(playerStats.getStats());
    setLivePlaySeconds(playerStats.getLivePlayTimeSeconds());

    const unsub = playerStats.subscribe((next) => {
      setStats(next);
      setLivePlaySeconds(playerStats.getLivePlayTimeSeconds());
    });

    const tick = window.setInterval(() => {
      setLivePlaySeconds(playerStats.getLivePlayTimeSeconds());
    }, 1000);

    return () => {
      unsub();
      window.clearInterval(tick);
    };
  }, [open]);

  if (!open) return null;

  const winRate = getWinRatePercent(stats);
  const favoriteAbility = getFavoriteAbility(stats);

  const handleConfirmReset = () => {
    hapticFeedback('heavy');
    playerStats.resetStats();
    setConfirmReset(false);
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/85 p-3 backdrop-blur-md sm:p-4"
      onClick={(e) => {
        if (e.target === e.currentTarget) {
          hapticFeedback('tap');
          onClose();
        }
      }}
    >
      <div
        data-testid="stats-modal"
        role="dialog"
        aria-modal="true"
        aria-label="Статистика игрока"
        className="arcade-scroll max-h-[calc(100dvh-1.5rem)] w-full max-w-2xl overflow-y-auto rounded-3xl border border-cyan-500/45 bg-obsidian-900 p-4 shadow-[0_0_60px_rgba(34,211,238,0.2)] sm:p-6"
      >
        {/* Header */}
        <div className="flex items-center justify-between gap-2 border-b border-slate-800 pb-3">
          <div className="flex min-w-0 items-center gap-2.5">
            <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-fuchsia-500/15 text-fuchsia-300 ring-1 ring-fuchsia-400/40">
              <BarChart3 className="h-5 w-5" />
            </div>
            <div className="min-w-0">
              <div className="flex flex-wrap items-center gap-2">
                <h2 className="text-base font-black tracking-wide text-white sm:text-lg">
                  Статистика
                </h2>
                <span
                  data-testid="stats-version-badge"
                  className="rounded-full border border-cyan-400/40 bg-cyan-500/15 px-2 py-0.5 font-mono text-[10px] font-bold text-cyan-200"
                >
                  v{APP_VERSION}
                </span>
              </div>
              <p className="text-[11px] text-slate-400">
                Локальный прогресс, время в игре и рекорды босс-файтов
              </p>
            </div>
          </div>

          <button
            type="button"
            data-testid="stats-close-btn"
            aria-label="Закрыть статистику"
            onClick={() => {
              hapticFeedback('tap');
              onClose();
            }}
            className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl border border-slate-700 bg-slate-900 text-slate-300 transition hover:border-cyan-400/60 hover:text-white cursor-pointer"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        {/* 1. Time & Launches */}
        <section className="mt-4 grid grid-cols-2 gap-2.5 sm:grid-cols-4">
          <div className="rounded-2xl border border-cyan-500/30 bg-slate-950/85 p-3">
            <div className="flex items-center gap-1.5 text-[10px] font-bold uppercase tracking-wider text-cyan-300">
              <Clock className="h-3.5 w-3.5 shrink-0" />
              Время в игре
            </div>
            <div
              data-testid="stats-playtime"
              className="mt-1.5 text-sm font-black text-white sm:text-base"
            >
              {formatPlayTime(livePlaySeconds)}
            </div>
          </div>

          <div className="rounded-2xl border border-slate-800 bg-slate-950/85 p-3">
            <div className="flex items-center gap-1.5 text-[10px] font-bold uppercase tracking-wider text-slate-400">
              <RotateCcw className="h-3.5 w-3.5 shrink-0 text-fuchsia-400" />
              Запусков
            </div>
            <div
              data-testid="stats-launch-count"
              className="mt-1.5 font-mono text-sm font-black text-white sm:text-base"
            >
              {stats.launchCount}
            </div>
          </div>

          <div className="rounded-2xl border border-slate-800 bg-slate-950/85 p-3">
            <div className="flex items-center gap-1.5 text-[10px] font-bold uppercase tracking-wider text-slate-400">
              <Calendar className="h-3.5 w-3.5 shrink-0 text-emerald-400" />
              Первый запуск
            </div>
            <div className="mt-1.5 text-[11px] font-bold text-slate-200 sm:text-xs">
              {formatStatDate(stats.firstLaunchAt)}
            </div>
          </div>

          <div className="rounded-2xl border border-slate-800 bg-slate-950/85 p-3">
            <div className="flex items-center gap-1.5 text-[10px] font-bold uppercase tracking-wider text-slate-400">
              <Calendar className="h-3.5 w-3.5 shrink-0 text-amber-400" />
              Последний запуск
            </div>
            <div className="mt-1.5 text-[11px] font-bold text-slate-200 sm:text-xs">
              {formatStatDate(stats.lastLaunchAt)}
            </div>
          </div>
        </section>

        {/* 2. Overall Matches, Winrate & Streaks */}
        <section className="mt-4">
          <h3 className="mb-2 text-[11px] font-black uppercase tracking-widest text-slate-400">
            Партии и серии побед
          </h3>
          <div className="grid grid-cols-2 gap-2.5 sm:grid-cols-4">
            <div className="rounded-2xl border border-slate-800 bg-slate-950/80 p-3 text-center">
              <div className="text-xl font-black text-white">{stats.totalGames}</div>
              <div className="text-[10px] font-bold uppercase text-slate-400">Партий всего</div>
              <div className="mt-0.5 text-[10px] text-slate-400">
                <span className="text-emerald-300">{stats.wins}В</span> •{' '}
                <span className="text-rose-300">{stats.losses}П</span>
              </div>
            </div>

            <div className="rounded-2xl border border-slate-800 bg-slate-950/80 p-3 text-center">
              <div className="text-xl font-black text-cyan-300">
                {winRate !== null ? `${winRate}%` : '—'}
              </div>
              <div className="flex items-center justify-center gap-1 text-[10px] font-bold uppercase text-slate-400">
                <span>Винрейт</span>
                <InfoTooltip
                  testId="help-stats-winrate"
                  title="Как считается винрейт"
                  ariaLabel="Подробнее о расчёте винрейта"
                  content="Учитываются партии против ИИ, Онлайн P2P и Босс-рейды. Локальные партии «2 Игрока (PvP)» на одном экране ведутся отдельно и не искажают ваш личный винрейт."
                />
              </div>
              <div className="mt-0.5 text-[10px] text-slate-500">ИИ / P2P / Боссы</div>
            </div>

            <div className="rounded-2xl border border-slate-800 bg-slate-950/80 p-3 text-center">
              <div className="inline-flex items-center justify-center gap-1 text-xl font-black text-amber-300">
                <Flame className="h-4 w-4 text-orange-400" />
                {stats.currentWinStreak}
              </div>
              <div className="text-[10px] font-bold uppercase text-slate-400">Текущая серия</div>
            </div>

            <div className="rounded-2xl border border-slate-800 bg-slate-950/80 p-3 text-center">
              <div className="inline-flex items-center justify-center gap-1 text-xl font-black text-emerald-300">
                <Trophy className="h-4 w-4 text-amber-300" />
                {stats.bestWinStreak}
              </div>
              <div className="text-[10px] font-bold uppercase text-slate-400">Лучшая серия</div>
            </div>
          </div>

          {/* Mode Breakdown */}
          <div className="mt-2.5 grid grid-cols-2 gap-2 sm:grid-cols-4">
            <div className="rounded-xl border border-cyan-500/25 bg-cyan-950/20 px-3 py-2">
              <div className="flex items-center gap-1.5 text-[10px] font-bold text-cyan-300">
                <Bot className="h-3.5 w-3.5" /> Против ИИ
              </div>
              <div className="mt-1 text-xs font-bold text-white">
                {stats.modes.ai.games}{' '}
                <span className="font-normal text-slate-400">
                  ({stats.modes.ai.wins}В / {stats.modes.ai.losses}П)
                </span>
              </div>
            </div>

            <div className="rounded-xl border border-rose-500/25 bg-rose-950/20 px-3 py-2">
              <div className="flex items-center gap-1.5 text-[10px] font-bold text-rose-300">
                <Skull className="h-3.5 w-3.5" /> Босс-рейд
              </div>
              <div className="mt-1 text-xs font-bold text-white">
                {stats.modes.bossRaid.games}{' '}
                <span className="font-normal text-slate-400">
                  ({stats.modes.bossRaid.wins}В / {stats.modes.bossRaid.losses}П)
                </span>
              </div>
            </div>

            <div className="rounded-xl border border-emerald-500/25 bg-emerald-950/20 px-3 py-2">
              <div className="flex items-center gap-1.5 text-[10px] font-bold text-emerald-300">
                <Wifi className="h-3.5 w-3.5" /> Онлайн P2P
              </div>
              <div className="mt-1 text-xs font-bold text-white">
                {stats.modes.onlineP2p.games}{' '}
                <span className="font-normal text-slate-400">
                  ({stats.modes.onlineP2p.wins}В / {stats.modes.onlineP2p.losses}П)
                </span>
              </div>
            </div>

            <div className="rounded-xl border border-fuchsia-500/25 bg-fuchsia-950/20 px-3 py-2">
              <div className="flex items-center gap-1.5 text-[10px] font-bold text-fuchsia-300">
                <Users className="h-3.5 w-3.5" /> 2 игрока (PvP)
              </div>
              <div className="mt-1 text-xs font-bold text-white">
                {stats.modes.localPvp.games}{' '}
                <span className="font-normal text-slate-400">
                  ({stats.modes.localPvp.whiteWins}Б / {stats.modes.localPvp.blackWins}Ч)
                </span>
              </div>
            </div>
          </div>
        </section>

        {/* 3. Boss Raid Records */}
        <section className="mt-4">
          <h3 className="mb-2 text-[11px] font-black uppercase tracking-widest text-slate-400">
            Рекорды босс-файтов
          </h3>
          <div className="grid gap-2.5 sm:grid-cols-3">
            {BOSS_ORDER.map((bossId) => {
              const bossMeta = BOSS_CATALOG[bossId];
              const b = stats.bosses[bossId];
              return (
                <div
                  key={bossId}
                  data-testid={`stats-boss-${bossId}`}
                  className="flex items-center gap-2.5 rounded-2xl border border-rose-500/30 bg-slate-950/85 p-3"
                >
                  <div className="h-11 w-11 shrink-0 rounded-xl border border-slate-700 bg-obsidian-950 p-1">
                    <BossSprite bossId={bossId} phase={1} compact />
                  </div>
                  <div className="min-w-0 flex-1">
                    <div className="truncate text-xs font-black text-white">{bossMeta.name}</div>
                    <div className="mt-0.5 flex items-center gap-2 text-[11px] font-semibold">
                      <span className="text-emerald-300">Побед: {b.wins}</span>
                      <span className="text-rose-300">Пораж: {b.losses}</span>
                    </div>
                    <div className="mt-0.5 text-[10px] text-amber-300">
                      Рекорд: {b.bestTurns !== null ? `${b.bestTurns} ход.` : '—'}
                    </div>
                  </div>
                </div>
              );
            })}
          </div>
        </section>

        {/* 4. Combat Metrics */}
        <section className="mt-4">
          <h3 className="mb-2 text-[11px] font-black uppercase tracking-widest text-slate-400">
            Боевые показатели
          </h3>
          <div className="grid grid-cols-2 gap-2.5 sm:grid-cols-4">
            <div className="rounded-xl border border-slate-800 bg-slate-950/80 p-2.5">
              <div className="flex items-center gap-1 text-[10px] font-bold text-slate-400">
                <Swords className="h-3.5 w-3.5 text-rose-400" /> Сбито фигур
              </div>
              <div className="mt-1 text-base font-black text-white">{stats.piecesCaptured}</div>
            </div>

            <div className="rounded-xl border border-slate-800 bg-slate-950/80 p-2.5">
              <div className="flex items-center gap-1 text-[10px] font-bold text-slate-400">
                <Sparkles className="h-3.5 w-3.5 text-amber-400" /> Способностей
              </div>
              <div className="mt-1 text-base font-black text-white">{stats.abilitiesUsed}</div>
            </div>

            <div className="rounded-xl border border-slate-800 bg-slate-950/80 p-2.5">
              <div className="flex items-center gap-1 text-[10px] font-bold text-slate-400">
                <Trophy className="h-3.5 w-3.5 text-cyan-400" /> Любимая абилка
              </div>
              <div className="mt-1 truncate text-xs font-black text-cyan-200">
                {favoriteAbility
                  ? `${abilityNames[favoriteAbility.id] ?? favoriteAbility.id} (${favoriteAbility.count})`
                  : '—'}
              </div>
            </div>

            <div className="rounded-xl border border-slate-800 bg-slate-950/80 p-2.5">
              <div className="flex items-center gap-1 text-[10px] font-bold text-slate-400">
                <Shield className="h-3.5 w-3.5 text-amber-300" /> Неубиваемый
              </div>
              <div className="mt-1 text-base font-black text-amber-300">{stats.undyingSaves}</div>
            </div>
          </div>
        </section>

        {/* 5. Footer: 2-step Reset Confirmation */}
        <footer className="mt-5 flex flex-wrap items-center justify-between gap-2 border-t border-slate-800 pt-3.5">
          <span className="font-mono text-[11px] text-slate-500">
            Board Breakers v{APP_VERSION}
          </span>

          {confirmReset ? (
            <div className="flex flex-wrap items-center gap-2 rounded-xl border border-rose-500/55 bg-rose-950/45 px-3 py-1.5">
              <span className="text-xs font-bold text-rose-200">Сбросить всю статистику?</span>
              <button
                type="button"
                data-testid="stats-reset-confirm"
                onClick={handleConfirmReset}
                className="min-h-[34px] rounded-lg bg-rose-500 px-3 py-1 text-xs font-black text-white transition hover:bg-rose-400 cursor-pointer"
              >
                Да, сбросить
              </button>
              <button
                type="button"
                data-testid="stats-reset-cancel"
                onClick={() => {
                  hapticFeedback('tap');
                  setConfirmReset(false);
                }}
                className="min-h-[34px] rounded-lg bg-slate-800 px-3 py-1 text-xs font-bold text-slate-200 transition hover:bg-slate-700 cursor-pointer"
              >
                Отмена
              </button>
            </div>
          ) : (
            <button
              type="button"
              data-testid="stats-reset-btn"
              onClick={() => {
                hapticFeedback('tap');
                setConfirmReset(true);
              }}
              className="inline-flex min-h-[38px] items-center gap-1.5 rounded-xl border border-rose-500/40 bg-rose-950/30 px-3 py-1.5 text-xs font-bold text-rose-200 transition hover:border-rose-400 hover:bg-rose-950/60 cursor-pointer"
            >
              <Trash2 className="h-3.5 w-3.5" />
              Сбросить статистику
            </button>
          )}
        </footer>
      </div>
    </div>
  );
};

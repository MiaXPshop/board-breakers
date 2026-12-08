import React, { useEffect, useMemo, useState } from 'react';
import { BOSS_CATALOG, BOSS_ORDER } from '../engine/characters';
import { UNIT_CATALOG } from '../engine/factions';
import { AbilityId } from '../engine/types';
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
  Award,
  BarChart3,
  Bot,
  Calendar,
  CheckCircle2,
  Clock,
  Flame,
  Lock,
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
import { AVATAR_FRAME_MAP } from '../profile/avatarFrames';
import {
  ACHIEVEMENT_CATALOG,
  AchievementFilterTab,
  AchievementId,
  PLATINUM_ACHIEVEMENTS_TARGET,
  achievementsManager,
  getAchievementProgress,
  matchesAchievementFilter,
} from '../stats/achievements';
import { AchievementIcon } from './AchievementIcon';
import { BossSprite } from './svg/BossIcons';
import { InfoTooltip } from './InfoTooltip';

interface StatsModalProps {
  open: boolean;
  initialTab?: 'stats' | 'achievements';
  onOpenProfile?: () => void;
  onClose: () => void;
}

function buildAbilityNameMap(): Record<AbilityId, string> {
  const map = {} as Record<AbilityId, string>;
  for (const def of Object.values(UNIT_CATALOG)) {
    for (const ab of def.abilities) {
      map[ab.id] = ab.name;
    }
  }
  return map;
}

export const StatsModal: React.FC<StatsModalProps> = ({
  open,
  initialTab = 'stats',
  onOpenProfile,
  onClose,
}) => {
  const [activeTab, setActiveTab] = useState<'stats' | 'achievements'>(initialTab);
  const [stats, setStats] = useState<PlayerStats>(() => playerStats.getStats());
  const [livePlaySeconds, setLivePlaySeconds] = useState<number>(() =>
    playerStats.getLivePlayTimeSeconds()
  );
  const [confirmReset, setConfirmReset] = useState(false);
  const [achFilter, setAchFilter] = useState<AchievementFilterTab>('all');
  const [, setAchTick] = useState(0);
  // Keep newly unlocked IDs highlighted with «НОВОЕ» while viewing the Achievements tab;
  // clear them via `markAchievementsSeen()` ONLY on leaving the tab or closing the modal!
  const [sessionNewIds, setSessionNewIds] = useState<AchievementId[]>([]);
  const viewedAchievementsRef = React.useRef(false);

  const abilityNames = useMemo(() => buildAbilityNameMap(), []);

  const flushSeenAchievements = React.useCallback(() => {
    if (viewedAchievementsRef.current) {
      viewedAchievementsRef.current = false;
      achievementsManager.markAchievementsSeen();
      setSessionNewIds([]);
    }
  }, []);

  const handleClose = React.useCallback(() => {
    flushSeenAchievements();
    onClose();
  }, [flushSeenAchievements, onClose]);

  useBackHandler(open, handleClose, 30);

  useEffect(() => {
    if (!open) {
      flushSeenAchievements();
      setConfirmReset(false);
      return;
    }

    setActiveTab(initialTab);
    setStats(playerStats.getStats());
    setLivePlaySeconds(playerStats.getLivePlayTimeSeconds());
    if (initialTab === 'achievements') {
      viewedAchievementsRef.current = true;
      setSessionNewIds(achievementsManager.getUnseenIds());
    } else {
      viewedAchievementsRef.current = false;
      setSessionNewIds(achievementsManager.getUnseenIds());
    }

    const unsub = playerStats.subscribe((next) => {
      setStats(next);
      setLivePlaySeconds(playerStats.getLivePlayTimeSeconds());
    });
    const unsubAch = achievementsManager.subscribe(() => {
      setAchTick((n) => n + 1);
      const latestUnseen = achievementsManager.getUnseenIds();
      if (latestUnseen.length > 0) {
        setSessionNewIds((prev) => Array.from(new Set([...prev, ...latestUnseen])));
      }
    });

    const tick = window.setInterval(() => {
      setLivePlaySeconds(playerStats.getLivePlayTimeSeconds());
    }, 1000);

    return () => {
      flushSeenAchievements();
      unsub();
      unsubAch();
      window.clearInterval(tick);
    };
  }, [open, initialTab, flushSeenAchievements]);

  if (!open) return null;

  const mainUnlockedCount = achievementsManager.getMainUnlockedCount();
  const unlockedCount = achievementsManager.getUnlockedCount();
  const totalAchievements = ACHIEVEMENT_CATALOG.length;
  const platinumUnlocked = achievementsManager.isPlatinumUnlocked();
  const unseenCount = achievementsManager.getUnseenCount();
  const progressPercent = Math.min(
    100,
    Math.round((mainUnlockedCount / PLATINUM_ACHIEVEMENTS_TARGET) * 100)
  );
  const newIdSet = new Set<AchievementId>([...sessionNewIds, ...achievementsManager.getUnseenIds()]);
  const filteredAchievements = ACHIEVEMENT_CATALOG.filter((ach) =>
    matchesAchievementFilter(ach, achFilter)
  ).sort((a, b) => {
    const aNew = newIdSet.has(a.id) ? 1 : 0;
    const bNew = newIdSet.has(b.id) ? 1 : 0;
    return bNew - aNew;
  });

  const handleSelectTab = (tab: 'stats' | 'achievements') => {
    hapticFeedback('tap');
    if (activeTab === 'achievements' && tab !== 'achievements') {
      flushSeenAchievements();
    }
    setActiveTab(tab);
    if (tab === 'achievements') {
      viewedAchievementsRef.current = true;
      setSessionNewIds(achievementsManager.getUnseenIds());
    }
  };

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
          handleClose();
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
              handleClose();
            }}
            className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl border border-slate-700 bg-slate-900 text-slate-300 transition hover:border-cyan-400/60 hover:text-white cursor-pointer"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        {/* Tabs: Статистика | Достижения */}
        <div className="mt-3.5 grid grid-cols-2 gap-1.5 rounded-2xl border border-slate-800 bg-slate-950/90 p-1">
          <button
            type="button"
            data-testid="stats-tab-overview"
            onClick={() => handleSelectTab('stats')}
            className={`inline-flex min-h-[38px] items-center justify-center gap-1.5 rounded-xl px-2.5 py-1.5 text-xs font-black transition cursor-pointer ${
              activeTab === 'stats'
                ? 'bg-cyan-500/20 text-cyan-200 ring-1 ring-cyan-400/50'
                : 'text-slate-400 hover:text-slate-200'
            }`}
          >
            <BarChart3 className="h-3.5 w-3.5 shrink-0" />
            <span>Статистика</span>
          </button>
          <button
            type="button"
            data-testid="stats-tab-achievements"
            onClick={() => handleSelectTab('achievements')}
            className={`relative inline-flex min-h-[38px] items-center justify-center gap-1.5 rounded-xl px-2.5 py-1.5 text-xs font-black transition cursor-pointer ${
              activeTab === 'achievements'
                ? 'bg-amber-500/20 text-amber-200 ring-1 ring-amber-400/55'
                : 'text-slate-400 hover:text-slate-200'
            }`}
          >
            <Award className="h-3.5 w-3.5 shrink-0" />
            <span>
              Достижения {platinumUnlocked ? `${unlockedCount}/${totalAchievements}` : `${mainUnlockedCount}/${PLATINUM_ACHIEVEMENTS_TARGET}`}
            </span>
            {unseenCount > 0 && activeTab !== 'achievements' && (
              <span
                data-testid="achievements-unseen-badge"
                className="rounded-full bg-amber-400 px-1.5 py-0.5 font-mono text-[9.5px] font-black text-slate-950"
              >
                +{unseenCount}
              </span>
            )}
          </button>
        </div>

        {activeTab === 'achievements' ? (
          <section data-testid="achievements-panel" className="mt-4 space-y-3">
            {/* Spoiler-free Achievements Progress Bar (reveals Platinum banner ONLY once 51st is unlocked!) */}
            <div
              data-testid="achievements-progress-summary"
              className={`rounded-2xl border p-3 ${
                platinumUnlocked
                  ? 'border-amber-300/70 bg-gradient-to-r from-amber-950/45 via-slate-950/90 to-amber-950/45 shadow-[0_0_20px_rgba(251,191,36,0.18)]'
                  : 'border-amber-400/35 bg-slate-950/85'
              }`}
            >
              <div className="flex flex-wrap items-center justify-between gap-1 text-xs font-black">
                <span className="inline-flex items-center gap-1.5 text-amber-200">
                  <Trophy className="h-4 w-4 shrink-0 text-amber-400" />
                  <span>
                    {platinumUnlocked
                      ? `${unlockedCount} / ${totalAchievements} • Платина получена!`
                      : `Достижения: ${mainUnlockedCount} / ${PLATINUM_ACHIEVEMENTS_TARGET}`}
                  </span>
                </span>
                <span className="font-mono text-cyan-300">
                  {platinumUnlocked ? '100%' : `${progressPercent}%`}
                </span>
              </div>
              <div className="mt-2 h-2 w-full overflow-hidden rounded-full bg-slate-800">
                <div
                  className="h-full rounded-full bg-gradient-to-r from-amber-400 via-cyan-400 to-emerald-400 transition-all duration-300"
                  style={{ width: `${platinumUnlocked ? 100 : progressPercent}%` }}
                />
              </div>
              <div className="mt-1.5 flex flex-wrap items-center justify-between gap-1 text-[10px] text-slate-400">
                <span data-testid="achievements-all-available-label">
                  {platinumUnlocked
                    ? 'Все достижения и тайные награды открыты!'
                    : 'Открывайте достижения в разных режимах игры'}
                </span>
                {platinumUnlocked && (
                  <span
                    data-testid="achievements-platinum-badge"
                    className="inline-flex items-center gap-1 rounded-full border border-amber-300/70 bg-gradient-to-r from-amber-500/30 via-yellow-400/30 to-amber-500/30 px-2 py-0.5 text-[10px] font-black text-amber-200 shadow-[0_0_12px_rgba(251,191,36,0.35)]"
                  >
                    ПЛАТИНА 51/51
                  </span>
                )}
              </div>
            </div>

            {/* Compact Filter Tabs (zero overflow on 360px) */}
            <div
              data-testid="achievements-filter-bar"
              className="grid grid-cols-5 gap-1 rounded-xl border border-slate-800 bg-slate-950/90 p-1"
            >
              {(
                [
                  ['all', 'Все'],
                  ['progress', 'Прогресс'],
                  ['hardcore', 'Хардкор'],
                  ['special', 'Особые'],
                  ['secret', '???'],
                ] as const
              ).map(([fid, lbl]) => (
                <button
                  key={fid}
                  type="button"
                  data-testid={`ach-filter-${fid}`}
                  onClick={() => {
                    hapticFeedback('tap');
                    setAchFilter(fid);
                  }}
                  className={`min-h-[30px] rounded-lg px-1 py-1 text-[10.5px] font-black transition cursor-pointer ${
                    achFilter === fid
                      ? 'bg-amber-500/25 text-amber-200 ring-1 ring-amber-400/60'
                      : 'text-slate-400 hover:text-slate-200'
                  }`}
                >
                  {lbl}
                </button>
              ))}
            </div>

            {/* Achievements List */}
            <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
              {filteredAchievements.map((ach) => {
                const unlocked = achievementsManager.isUnlocked(ach.id);
                const isNew = unlocked && newIdSet.has(ach.id);
                const unlockedAt = achievementsManager.getUnlockedAt(ach.id);
                const hiddenSecret = Boolean(ach.secret && !unlocked);
                const completelyHidden = Boolean(ach.hideHintCompletely && !unlocked);
                const prog = getAchievementProgress(ach.id, stats, livePlaySeconds);
                const rewardFrame = ach.rewardFrameId ? AVATAR_FRAME_MAP[ach.rewardFrameId] : null;
                const progPct =
                  prog && prog.target > 0
                    ? Math.min(100, Math.round((prog.current / prog.target) * 100))
                    : 0;

                return (
                  <div
                    key={ach.id}
                    data-testid={`achievement-card-${ach.id}`}
                    data-unlocked={unlocked ? 'true' : 'false'}
                    data-new={isNew ? 'true' : 'false'}
                    className={`flex flex-col justify-between gap-2 rounded-2xl border p-3 transition ${
                      isNew
                        ? 'border-amber-300 bg-gradient-to-br from-amber-950/40 via-slate-950/95 to-slate-950/95 ring-1 ring-amber-300/60 shadow-[0_0_22px_rgba(251,191,36,0.22)]'
                        : unlocked
                          ? 'border-amber-400/50 bg-slate-950/90 shadow-[0_0_16px_rgba(251,191,36,0.08)]'
                          : 'border-slate-800 bg-slate-950/55 opacity-85'
                    }`}
                  >
                    <div className="flex items-start gap-2.5">
                      <div
                        className={`flex h-10 w-10 shrink-0 items-center justify-center rounded-xl border ${
                          isNew
                            ? 'border-amber-300 bg-amber-500/25 text-amber-200'
                            : unlocked
                              ? 'border-amber-400/60 bg-amber-500/15 text-amber-300'
                              : 'border-slate-800 bg-slate-900 text-slate-500'
                        }`}
                      >
                        {hiddenSecret ? (
                          <Lock className="h-4 w-4" />
                        ) : (
                          <AchievementIcon icon={ach.icon} className="h-5 w-5" />
                        )}
                      </div>
                      <div className="min-w-0 flex-1">
                        <div className="flex items-center justify-between gap-1">
                          <div className="flex min-w-0 items-center gap-1.5">
                            <h4 className="truncate text-xs font-black text-white">
                              {completelyHidden
                                ? '???'
                                : hiddenSecret
                                  ? '??? (Секретное)'
                                  : ach.title}
                            </h4>
                            {isNew && (
                              <span
                                data-testid={`achievement-new-badge-${ach.id}`}
                                className="shrink-0 rounded-full bg-gradient-to-r from-amber-400 to-yellow-300 px-1.5 py-0.5 text-[8.5px] font-black uppercase tracking-wider text-slate-950 shadow-[0_0_8px_rgba(251,191,36,0.55)]"
                              >
                                НОВОЕ
                              </span>
                            )}
                          </div>
                          {unlocked ? (
                            <CheckCircle2 className="h-4 w-4 shrink-0 text-emerald-400" />
                          ) : (
                            <Lock className="h-3.5 w-3.5 shrink-0 text-slate-500" />
                          )}
                        </div>
                        <p className={`mt-0.5 text-[11px] leading-snug ${hiddenSecret ? 'italic text-slate-400/90' : 'text-slate-400'}`}>
                          {completelyHidden
                            ? '???'
                            : hiddenSecret
                              ? (ach.secretHint ?? '???')
                              : ach.description}
                        </p>
                      </div>
                    </div>

                    {/* Progress bar for cumulative achievements */}
                    {prog && !unlocked && (
                      <div className="space-y-1">
                        <div className="flex justify-between text-[10px] font-mono text-slate-400">
                          <span>Прогресс</span>
                          <span>
                            {ach.id === 'hour_played'
                              ? `${formatPlayTime(prog.current)} / 1 ч`
                              : `${prog.current} / ${prog.target}`}
                          </span>
                        </div>
                        <div className="h-1.5 w-full overflow-hidden rounded-full bg-slate-800">
                          <div
                            className="h-full rounded-full bg-cyan-400 transition-all"
                            style={{ width: `${progPct}%` }}
                          />
                        </div>
                      </div>
                    )}

                    {/* Reward Frame / Mode Badge & Unlock Date */}
                    <div className="flex flex-wrap items-center justify-between gap-1.5 pt-0.5 text-[10px]">
                      {rewardFrame ? (
                        <button
                          type="button"
                          disabled={!unlocked || !onOpenProfile}
                          onClick={() => {
                            if (unlocked && onOpenProfile) {
                              hapticFeedback('tap');
                              handleClose();
                              onOpenProfile();
                            }
                          }}
                          className={`inline-flex items-center gap-1 rounded-md px-1.5 py-0.5 font-bold transition ${
                            unlocked
                              ? 'bg-cyan-500/20 text-cyan-200 ring-1 ring-cyan-400/40 hover:bg-cyan-500/30 cursor-pointer'
                              : 'bg-slate-800/80 text-slate-400 cursor-default'
                          }`}
                        >
                          <Sparkles className="h-3 w-3 shrink-0" />
                          <span>Рамка: {rewardFrame.name}</span>
                        </button>
                      ) : ach.rewardModeLabel && unlocked ? (
                        <span
                          data-testid={`achievement-reward-mode-${ach.id}`}
                          className="inline-flex items-center gap-1 rounded-md bg-emerald-500/20 px-1.5 py-0.5 font-bold text-emerald-200 ring-1 ring-emerald-400/40"
                        >
                          <Sparkles className="h-3 w-3 shrink-0" />
                          <span>{ach.rewardModeLabel}</span>
                        </span>
                      ) : (
                        <span className="text-slate-500">
                          {ach.secret
                            ? 'Секретная'
                            : ach.category === 'hardcore'
                              ? 'Хардкор'
                              : ach.category === 'mastery'
                                ? 'Мастерство'
                                : ach.category === 'special'
                                  ? 'Особое'
                                  : 'Прогресс'}
                        </span>
                      )}

                      {unlockedAt && (
                        <span className="font-mono text-[9.5px] text-emerald-300/80">
                          {formatStatDate(unlockedAt)}
                        </span>
                      )}
                    </div>
                  </div>
                );
              })}
            </div>
          </section>
        ) : (
          <>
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
                    {(b.nightmareWins > 0 || b.nightmareLosses > 0) && (
                      <div className="mt-0.5 text-[10px] font-bold text-rose-300">
                        Кошмар: {b.nightmareWins}В / {b.nightmareLosses}П
                        {b.nightmareBestTurns !== null ? ` • ${b.nightmareBestTurns}х` : ''}
                      </div>
                    )}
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
          </>
        )}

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

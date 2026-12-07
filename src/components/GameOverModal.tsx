import React, { useMemo, useState } from 'react';
import { FACTION_CATALOG, UNIT_CATALOG } from '../engine/factions';
import { AbilityId, GameState, Team, TeamMatchStats } from '../engine/types';
import { hapticFeedback } from '../platform/device';
import { PeerProfileSummary } from '../profile/playerProfile';
import {
  ArrowLeftRight,
  BarChart3,
  Bug,
  Check,
  Clock,
  Download,
  Home,
  Loader2,
  RotateCcw,
  Skull,
  Sparkles,
  Trophy,
  UserPlus,
  X,
} from 'lucide-react';
import { PlayerAvatar } from './PlayerAvatar';

export interface OnlineRematchProps {
  localTeam: Team;
  peerConnected: boolean;
  rematchStatus: 'idle' | 'offered_by_me' | 'offered_by_peer' | 'declined';
  peerOfferSwapColors: boolean;
  localProfile?: PeerProfileSummary;
  peerProfile?: PeerProfileSummary | null;
  isPeerFriend?: boolean;
  isPeerBlocked?: boolean;
  onAddPeerAsFriend?: () => void;
  onOfferRematch: (swapColors: boolean) => void;
  onAcceptRematch: () => void;
  onDeclineRematch: () => void;
}

interface GameOverModalProps {
  state: GameState;
  online?: OnlineRematchProps | null;
  hasRecordedClip?: boolean;
  recordedClipSizeLabel?: string | null;
  onDownloadRecording?: () => void;
  onOpenBugReport?: () => void;
  onRematch: () => void;
  onBackToMenu: () => void;
}

function buildAbilityNameLookup(): Record<string, string> {
  const map: Record<string, string> = {};
  for (const unit of Object.values(UNIT_CATALOG)) {
    for (const ab of unit.abilities) {
      map[ab.id] = ab.name;
    }
  }
  return map;
}

export function formatMatchDuration(startedAt: number, endedAt: number | null, fallbackNow = Date.now()): string {
  const end = endedAt ?? fallbackNow;
  const elapsedMs = Math.max(0, end - startedAt);
  const totalSec = Math.floor(elapsedMs / 1000);
  const mins = Math.floor(totalSec / 60);
  const secs = totalSec % 60;
  return `${mins}:${secs.toString().padStart(2, '0')}`;
}

export function getTopTeamAbility(
  stats: TeamMatchStats | undefined,
  nameLookup: Record<string, string>
): string {
  if (!stats?.abilityCounts) return '—';
  let bestId: AbilityId | null = null;
  let bestCount = 0;
  for (const [id, count] of Object.entries(stats.abilityCounts)) {
    if (typeof count === 'number' && count > bestCount) {
      bestCount = count;
      bestId = id as AbilityId;
    }
  }
  if (!bestId) return '—';
  return `${nameLookup[bestId] ?? bestId} (${bestCount})`;
}

export const GameOverModal: React.FC<GameOverModalProps> = ({
  state,
  online = null,
  hasRecordedClip = false,
  recordedClipSizeLabel = null,
  onDownloadRecording,
  onOpenBugReport,
  onRematch,
  onBackToMenu,
}) => {
  const [swapColors, setSwapColors] = useState(true);
  const [activeTab, setActiveTab] = useState<'summary' | 'report'>('summary');
  const abilityNames = useMemo(() => buildAbilityNameLookup(), []);

  if (!state.winner) return null;

  const isOnline = state.mode === 'chess_online' && Boolean(online);
  const isBossMode = state.mode === 'boss_raid';

  const isPlayerVictory = isOnline && online
    ? state.winner === online.localTeam
    : isBossMode
      ? state.winner === 'white'
      : state.mode === 'chess_ai'
        ? state.winner === 'white'
        : true;

  const title =
    state.mode === 'chess_pvp'
      ? state.winner === 'white'
        ? 'ПОБЕДА БЕЛЫХ!'
        : 'ПОБЕДА ЧЁРНЫХ!'
      : isPlayerVictory
        ? 'ПОБЕДА!'
        : 'ПОРАЖЕНИЕ';

  const ms = state.matchStats;
  const whiteStats = ms?.byTeam?.white;
  const blackStats = ms?.byTeam?.black;
  const durationLabel = ms ? formatMatchDuration(ms.startedAt, ms.endedAt) : '0:00';
  const whiteFactionName = FACTION_CATALOG[state.factions.white]?.shortName ?? 'Кроссовер';
  const blackFactionName = FACTION_CATALOG[state.factions.black]?.shortName ?? 'Кроссовер';

  const whiteProfile = isOnline && online
    ? online.localTeam === 'white'
      ? online.localProfile
      : online.peerProfile
    : null;
  const blackProfile = isOnline && online
    ? online.localTeam === 'black'
      ? online.localProfile
      : online.peerProfile
    : null;

  const modifierBadges: string[] = [];
  if (state.boardSize !== 8) modifierBadges.push(`${state.boardSize}×${state.boardSize}`);
  if (state.modifiers.twoLives) modifierBadges.push('♥ 2 жизни');
  if (state.modifiers.madnessRules) modifierBadges.push('🩸 Маднесс');
  if (state.modifiers.corpsesEnabled) {
    modifierBadges.push('💀 Трупы');
  } else if (
    state.factions.white === 'madness' ||
    state.factions.black === 'madness' ||
    state.modifiers.madnessRules
  ) {
    modifierBadges.push('💀 Без трупов');
  }
  if (state.modifiers.randomEvents !== 'off') {
    modifierBadges.push(
      `⚡ События (${state.modifiers.randomEvents === 'every_2' ? '2х' : '3х'})`
    );
  }

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/80 p-2.5 backdrop-blur-sm sm:p-4">
      <div
        data-testid="game-over-modal"
        role="dialog"
        aria-modal="true"
        aria-label={title}
        className={`arcade-scroll max-h-[calc(100dvh-1.25rem)] w-full max-w-lg overflow-y-auto rounded-3xl border-2 bg-obsidian-900 p-4 text-center shadow-2xl sm:p-6 ${
          isPlayerVictory
            ? 'border-emerald-400/70 shadow-[0_0_50px_rgba(16,185,129,0.28)]'
            : 'border-rose-500/70 shadow-[0_0_50px_rgba(244,63,94,0.3)]'
        }`}
      >
        <div
          className={`mx-auto flex h-14 w-14 items-center justify-center rounded-2xl sm:h-16 sm:w-16 ${
            isPlayerVictory
              ? 'bg-emerald-500/20 text-emerald-300 ring-2 ring-emerald-400/50'
              : 'bg-rose-500/20 text-rose-400 ring-2 ring-rose-500/50'
          }`}
        >
          {isPlayerVictory ? <Trophy className="h-8 w-8 sm:h-9 sm:w-9" /> : <Skull className="h-8 w-8 sm:h-9 sm:w-9" />}
        </div>

        <h2
          className={`mt-3 text-2xl font-black tracking-wide sm:text-3xl ${
            isPlayerVictory ? 'text-emerald-300' : 'text-rose-400'
          }`}
        >
          {title}
        </h2>
        {isBossMode && state.bossDifficulty === 'nightmare' && (
          <div className="mt-1.5 flex justify-center">
            <span
              data-testid="gameover-nightmare-badge"
              className="inline-flex items-center gap-1 rounded-full bg-red-700 px-2.5 py-0.5 text-[10.5px] font-black uppercase tracking-wider text-white shadow-[0_0_14px_rgba(220,38,38,0.55)] ring-1 ring-rose-300/60"
            >
              🔥 СЛОЖНОСТЬ: КОШМАР
            </span>
          </div>
        )}
        <p className="mt-1.5 text-xs text-slate-300 sm:text-sm">{state.winReason}</p>

        {/* Online Players VS Strip + 1-click Add Friend */}
        {isOnline && online && (whiteProfile || blackProfile) && (
          <div
            data-testid="gameover-p2p-players"
            className="mt-3 flex flex-wrap items-center justify-between gap-2 rounded-2xl border border-slate-800 bg-slate-950/85 px-3 py-2"
          >
            <div className="flex min-w-0 items-center gap-2">
              {whiteProfile && (
                <PlayerAvatar
                  avatar={whiteProfile.avatar}
                  frameId={whiteProfile.frameId}
                  showChampionCrown={Boolean(whiteProfile.showChampionCrown)}
                  nickname={whiteProfile.nickname}
                  size="sm"
                />
              )}
              <div className="min-w-0 text-left">
                <div className="truncate text-xs font-black text-cyan-200">
                  {whiteProfile?.nickname ?? 'Белые'}
                </div>
                <div className="text-[9.5px] text-slate-400">Белые</div>
              </div>
            </div>

            <span className="text-[10px] font-black text-slate-500">VS</span>

            <div className="flex min-w-0 items-center gap-2">
              <div className="min-w-0 text-right">
                <div className="truncate text-xs font-black text-rose-200">
                  {blackProfile?.nickname ?? 'Чёрные'}
                </div>
                <div className="text-[9.5px] text-slate-400">Чёрные</div>
              </div>
              {blackProfile && (
                <PlayerAvatar
                  avatar={blackProfile.avatar}
                  frameId={blackProfile.frameId}
                  showChampionCrown={Boolean(blackProfile.showChampionCrown)}
                  nickname={blackProfile.nickname}
                  size="sm"
                />
              )}
            </div>

            {online.peerProfile &&
              !online.isPeerBlocked &&
              online.onAddPeerAsFriend && (
                <div className="w-full border-t border-slate-800/80 pt-2 text-center">
                  {online.isPeerFriend ? (
                    <span className="inline-flex items-center gap-1 text-[11px] font-bold text-emerald-300">
                      <Check className="h-3.5 w-3.5" />
                      {online.peerProfile.nickname} уже в друзьях
                    </span>
                  ) : (
                    <button
                      type="button"
                      data-testid="gameover-add-friend-btn"
                      onClick={() => {
                        hapticFeedback('tap');
                        online.onAddPeerAsFriend?.();
                      }}
                      className="inline-flex min-h-[32px] items-center gap-1.5 rounded-xl border border-emerald-400/45 bg-emerald-500/15 px-3 py-1 text-[11px] font-black text-emerald-200 transition hover:bg-emerald-500/25 cursor-pointer"
                    >
                      <UserPlus className="h-3.5 w-3.5" />
                      Добавить «{online.peerProfile.nickname}» в друзья
                    </button>
                  )}
                </div>
              )}
          </div>
        )}

        {/* Compact Switcher: Итоги | Отчёт партии (zero horizontal overflow on 360px!) */}
        <div className="mt-4 grid grid-cols-2 gap-1.5 rounded-2xl border border-slate-800 bg-slate-950/90 p-1">
          <button
            type="button"
            data-testid="gameover-tab-summary"
            onClick={() => {
              hapticFeedback('tap');
              setActiveTab('summary');
            }}
            className={`inline-flex min-h-[34px] items-center justify-center gap-1.5 rounded-xl px-2 py-1 text-xs font-black transition cursor-pointer ${
              activeTab === 'summary'
                ? 'bg-cyan-500/25 text-cyan-200 ring-1 ring-cyan-400/50'
                : 'text-slate-400 hover:text-slate-200'
            }`}
          >
            <Sparkles className="h-3.5 w-3.5" />
            Итоги
          </button>
          <button
            type="button"
            data-testid="gameover-tab-report"
            onClick={() => {
              hapticFeedback('tap');
              setActiveTab('report');
            }}
            className={`inline-flex min-h-[34px] items-center justify-center gap-1.5 rounded-xl px-2 py-1 text-xs font-black transition cursor-pointer ${
              activeTab === 'report'
                ? 'bg-amber-500/25 text-amber-200 ring-1 ring-amber-400/50'
                : 'text-slate-400 hover:text-slate-200'
            }`}
          >
            <BarChart3 className="h-3.5 w-3.5" />
            Отчёт партии
          </button>
        </div>

        {/* Tab 1: Quick Summary */}
        {activeTab === 'summary' && (
          <div className="mt-4 grid grid-cols-4 gap-1.5 rounded-2xl border border-slate-800 bg-slate-950/80 p-2.5 text-center sm:gap-2 sm:p-3">
            <div>
              <div className="text-base font-black text-cyan-300 sm:text-lg">{state.stats.turns}</div>
              <div className="text-[9.5px] uppercase text-slate-400">Ходов</div>
            </div>
            <div>
              <div className="inline-flex items-center gap-0.5 text-base font-black text-emerald-300 sm:text-lg">
                <Clock className="h-3.5 w-3.5" />
                {durationLabel}
              </div>
              <div className="text-[9.5px] uppercase text-slate-400">Время</div>
            </div>
            <div>
              <div className="text-base font-black text-amber-300 sm:text-lg">
                {state.stats.abilitiesUsed}
              </div>
              <div className="text-[9.5px] uppercase text-slate-400">Абилок</div>
            </div>
            <div>
              <div className="text-base font-black text-rose-300 sm:text-lg">
                {isBossMode ? state.stats.damageDealt : state.stats.enemiesDefeated}
              </div>
              <div className="text-[9.5px] uppercase text-slate-400">
                {isBossMode ? 'Урона' : 'Сбито'}
              </div>
            </div>
          </div>
        )}

        {/* Tab 2: Detailed Match Report (synced across Host & Guest via GameState.matchStats) */}
        {activeTab === 'report' && (
          <div
            data-testid="match-report-panel"
            className="mt-4 space-y-2.5 rounded-2xl border border-slate-800 bg-slate-950/85 p-3 text-left text-[11px]"
          >
            {/* Meta pills: duration, turns, factions, modifiers */}
            <div className="flex flex-wrap items-center gap-1.5 text-[10px] font-bold">
              <span className="rounded-md bg-slate-800 px-2 py-0.5 text-cyan-200">
                ⏱ {durationLabel} • {state.stats.turns} ход.
              </span>
              {!isBossMode ? (
                <span className="rounded-md bg-slate-800 px-2 py-0.5 text-slate-200">
                  {whiteFactionName} vs {blackFactionName}
                </span>
              ) : (
                <>
                  <span className="rounded-md bg-rose-950/70 px-2 py-0.5 text-rose-200 ring-1 ring-rose-500/35">
                    Босс: {state.boss?.name}
                  </span>
                  {state.bossDifficulty === 'nightmare' && (
                    <span className="rounded-md bg-red-700 px-2 py-0.5 text-white ring-1 ring-rose-300/60">
                      КОШМАР
                    </span>
                  )}
                </>
              )}
              {modifierBadges.map((b) => (
                <span
                  key={b}
                  className="rounded-md bg-amber-500/15 px-1.5 py-0.5 text-amber-200 ring-1 ring-amber-400/30"
                >
                  {b}
                </span>
              ))}
            </div>

            {isBossMode ? (
              <div className="grid grid-cols-2 gap-1.5 text-center">
                <div className="rounded-xl border border-slate-800 bg-slate-900/80 p-2">
                  <div className="text-sm font-black text-rose-300">{state.stats.damageDealt}</div>
                  <div className="text-[10px] text-slate-400">Урона нанесено</div>
                </div>
                <div className="rounded-xl border border-slate-800 bg-slate-900/80 p-2">
                  <div className="text-sm font-black text-emerald-300">
                    {state.pieces.filter((p) => !p.isBossAlly).length} / 7
                  </div>
                  <div className="text-[10px] text-slate-400">Выживших героев</div>
                </div>
                <div className="rounded-xl border border-slate-800 bg-slate-900/80 p-2">
                  <div className="text-sm font-black text-amber-300">
                    {whiteStats?.abilitiesUsed ?? state.stats.abilitiesUsed}
                  </div>
                  <div className="text-[10px] text-slate-400">Способностей</div>
                </div>
                <div className="rounded-xl border border-slate-800 bg-slate-900/80 p-2">
                  <div className="text-sm font-black text-cyan-300">
                    {whiteStats?.kingSaves ?? 0}
                  </div>
                  <div className="text-[10px] text-slate-400">Спасений Короля</div>
                </div>
                <div className="col-span-2 rounded-xl border border-slate-800 bg-slate-900/80 px-2.5 py-1.5 text-left">
                  <span className="text-slate-400">Частая способность: </span>
                  <strong className="text-amber-300">
                    {getTopTeamAbility(whiteStats, abilityNames)}
                  </strong>
                </div>
              </div>
            ) : (
              /* Comparative Table: White vs Black (ideal for Online P2P & Local 2P PvP!) */
              <div className="overflow-hidden rounded-xl border border-slate-800">
                <div className="grid grid-cols-[1.25fr_1fr_1fr] bg-slate-900/95 px-2.5 py-1.5 text-[10px] font-black uppercase tracking-wider">
                  <span className="text-slate-400">Показатель</span>
                  <span className="truncate text-center text-cyan-300">
                    {whiteProfile ? whiteProfile.nickname : 'Белые'}
                    {isOnline && online?.localTeam === 'white' ? ' (Вы)' : ''}
                  </span>
                  <span className="truncate text-center text-rose-300">
                    {blackProfile ? blackProfile.nickname : 'Чёрные'}
                    {isOnline && online?.localTeam === 'black' ? ' (Вы)' : ''}
                  </span>
                </div>
                <div className="divide-y divide-slate-800/90 bg-slate-950/75 text-[11px]">
                  <div className="grid grid-cols-[1.25fr_1fr_1fr] items-center px-2.5 py-1.5">
                    <span className="text-slate-300">Сбито фигур</span>
                    <span className="text-center font-mono font-bold text-white">
                      {whiteStats?.captures ?? 0}
                    </span>
                    <span className="text-center font-mono font-bold text-white">
                      {blackStats?.captures ?? 0}
                    </span>
                  </div>
                  <div className="grid grid-cols-[1.25fr_1fr_1fr] items-center px-2.5 py-1.5">
                    <span className="text-slate-300">Способностей</span>
                    <span className="text-center font-mono font-bold text-amber-200">
                      {whiteStats?.abilitiesUsed ?? 0}
                    </span>
                    <span className="text-center font-mono font-bold text-amber-200">
                      {blackStats?.abilitiesUsed ?? 0}
                    </span>
                  </div>
                  <div className="grid grid-cols-[1.25fr_1fr_1fr] items-center gap-1 px-2.5 py-1.5">
                    <span className="text-slate-300">Частая абилка</span>
                    <span className="truncate text-center text-[10px] font-semibold text-cyan-200">
                      {getTopTeamAbility(whiteStats, abilityNames)}
                    </span>
                    <span className="truncate text-center text-[10px] font-semibold text-rose-200">
                      {getTopTeamAbility(blackStats, abilityNames)}
                    </span>
                  </div>
                  {state.modifiers.twoLives && (
                    <div className="grid grid-cols-[1.25fr_1fr_1fr] items-center px-2.5 py-1.5">
                      <span className="text-slate-300">Потеряно жизней</span>
                      <span className="text-center font-mono font-bold text-rose-300">
                        {whiteStats?.livesLost ?? 0}
                      </span>
                      <span className="text-center font-mono font-bold text-rose-300">
                        {blackStats?.livesLost ?? 0}
                      </span>
                    </div>
                  )}
                  <div className="grid grid-cols-[1.25fr_1fr_1fr] items-center px-2.5 py-1.5">
                    <span className="text-slate-300">Ярость / Спасения</span>
                    <span className="text-center font-mono font-bold text-slate-200">
                      {whiteStats?.furyTriggers ?? 0} / {whiteStats?.kingSaves ?? 0}
                    </span>
                    <span className="text-center font-mono font-bold text-slate-200">
                      {blackStats?.furyTriggers ?? 0} / {blackStats?.kingSaves ?? 0}
                    </span>
                  </div>
                  {state.modifiers.randomEvents !== 'off' && (
                    <div className="flex items-center justify-between px-2.5 py-1.5 text-[10.5px]">
                      <span className="text-slate-400">Сработало случайных событий</span>
                      <span className="font-mono font-black text-amber-300">
                        {ms?.randomEventsTriggered ?? 0}
                      </span>
                    </div>
                  )}
                </div>
              </div>
            )}
          </div>
        )}

        {/* Online Synchronous Rematch UI */}
        {isOnline && online ? (
          <div className="mt-4 space-y-2.5">
            {!online.peerConnected ? (
              <div className="rounded-xl border border-rose-500/40 bg-rose-950/35 px-3 py-2 text-xs text-rose-200">
                Соперник отключился — реванш недоступен.
              </div>
            ) : online.rematchStatus === 'offered_by_peer' ? (
              <div className="rounded-2xl border border-cyan-400/50 bg-cyan-950/40 p-3.5">
                <p className="text-xs font-bold text-cyan-200">
                  Соперник предлагает реванш (
                  {online.peerOfferSwapColors ? 'со сменой цветов' : 'теми же цветами'})!
                </p>
                <div className="mt-3 flex gap-2">
                  <button
                    type="button"
                    onClick={() => {
                      hapticFeedback('tap');
                      online.onAcceptRematch();
                    }}
                    className="flex min-h-[44px] flex-1 items-center justify-center gap-1.5 rounded-xl bg-emerald-500 px-3 py-2.5 text-xs font-black uppercase tracking-wider text-slate-950 transition hover:brightness-110 cursor-pointer"
                  >
                    <Check className="h-4 w-4" />
                    Принять
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      hapticFeedback('tap');
                      online.onDeclineRematch();
                    }}
                    className="flex min-h-[44px] flex-1 items-center justify-center gap-1.5 rounded-xl border border-rose-500/50 bg-rose-950/60 px-3 py-2.5 text-xs font-black uppercase tracking-wider text-rose-200 transition hover:bg-rose-900/70 cursor-pointer"
                  >
                    <X className="h-4 w-4" />
                    Отклонить
                  </button>
                </div>
              </div>
            ) : online.rematchStatus === 'offered_by_me' ? (
              <div className="flex items-center justify-center gap-2 rounded-xl border border-amber-400/45 bg-amber-950/35 px-3 py-2.5 text-xs font-bold text-amber-200">
                <Loader2 className="h-4 w-4 animate-spin text-amber-300" />
                Ожидаем ответ соперника на реванш...
              </div>
            ) : (
              <>
                {online.rematchStatus === 'declined' && (
                  <div className="rounded-xl border border-slate-700 bg-slate-950/75 px-3 py-2 text-xs text-slate-300">
                    Соперник отклонил предложение реванша.
                  </div>
                )}

                <label className="flex items-center justify-center gap-2 rounded-xl border border-slate-800 bg-slate-950/75 px-3 py-2 text-xs font-semibold text-slate-200 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={swapColors}
                    onChange={(e) => setSwapColors(e.target.checked)}
                    className="h-4 w-4 rounded accent-cyan-400"
                  />
                  <ArrowLeftRight className="h-3.5 w-3.5 text-cyan-300" />
                  Поменяться цветами в реванше
                </label>

                <button
                  type="button"
                  onClick={() => {
                    hapticFeedback('tap');
                    online.onOfferRematch(swapColors);
                  }}
                  className="flex min-h-[44px] w-full items-center justify-center gap-2 rounded-xl bg-gradient-to-r from-cyan-500 to-blue-600 px-4 py-3 text-xs font-black uppercase tracking-wider text-white shadow-lg transition hover:brightness-110 cursor-pointer"
                >
                  <RotateCcw className="h-4 w-4" />
                  Предложить реванш
                </button>
              </>
            )}

            <button
              type="button"
              onClick={() => {
                hapticFeedback('tap');
                onBackToMenu();
              }}
              className="flex min-h-[44px] w-full items-center justify-center gap-2 rounded-xl border border-slate-700 bg-slate-800/80 px-4 py-3 text-xs font-black uppercase tracking-wider text-slate-200 transition hover:bg-slate-700 cursor-pointer"
            >
              <Home className="h-4 w-4" />
              В меню
            </button>
          </div>
        ) : (
          <div className="mt-5 flex gap-2.5">
            <button
              type="button"
              onClick={() => {
                hapticFeedback('tap');
                onRematch();
              }}
              className="flex min-h-[44px] flex-1 items-center justify-center gap-2 rounded-xl bg-gradient-to-r from-cyan-500 to-blue-600 px-4 py-3 text-xs font-black uppercase tracking-wider text-white shadow-lg transition hover:brightness-110 cursor-pointer"
            >
              <RotateCcw className="h-4 w-4" />
              Реванш
            </button>
            <button
              type="button"
              onClick={() => {
                hapticFeedback('tap');
                onBackToMenu();
              }}
              className="flex min-h-[44px] flex-1 items-center justify-center gap-2 rounded-xl border border-slate-700 bg-slate-800/80 px-4 py-3 text-xs font-black uppercase tracking-wider text-slate-200 transition hover:bg-slate-700 cursor-pointer"
            >
              <Home className="h-4 w-4" />
              В меню
            </button>
          </div>
        )}

        {/* Secondary Utility Row: Download Recording & Bug Report */}
        {(hasRecordedClip || onOpenBugReport) && (
          <div className="mt-3 flex flex-wrap items-center justify-center gap-2 border-t border-slate-800 pt-3">
            {hasRecordedClip && onDownloadRecording && (
              <button
                type="button"
                data-testid="gameover-download-rec-btn"
                onClick={() => {
                  hapticFeedback('tap');
                  onDownloadRecording();
                }}
                className="inline-flex min-h-[36px] items-center gap-1.5 rounded-xl border border-emerald-500/40 bg-emerald-950/35 px-3 py-1.5 text-[11px] font-bold text-emerald-200 transition hover:border-emerald-400 cursor-pointer"
              >
                <Download className="h-3.5 w-3.5" />
                <span>Скачать запись{recordedClipSizeLabel ? ` (${recordedClipSizeLabel})` : ''}</span>
              </button>
            )}
            {onOpenBugReport && (
              <button
                type="button"
                data-testid="gameover-bug-report-btn"
                onClick={() => {
                  hapticFeedback('tap');
                  onOpenBugReport();
                }}
                className="inline-flex min-h-[36px] items-center gap-1.5 rounded-xl border border-rose-500/40 bg-rose-950/30 px-3 py-1.5 text-[11px] font-bold text-rose-200 transition hover:border-rose-400 cursor-pointer"
              >
                <Bug className="h-3.5 w-3.5" />
                <span>Сообщить о баге</span>
              </button>
            )}
          </div>
        )}
      </div>
    </div>
  );
};

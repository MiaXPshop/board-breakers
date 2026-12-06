import React, { useState } from 'react';
import { BOSS_CATALOG } from '../engine/characters';
import { FACTION_CATALOG, FACTION_ORDER, UNIT_CATALOG } from '../engine/factions';
import { MODIFIER_TOOLTIPS, formatActiveCooldownBadge } from '../engine/statusMeta';
import { BossId, FactionId, MatchModifiers, UnitId } from '../engine/types';
import { hapticFeedback } from '../platform/device';
import { APP_VERSION } from '../stats/playerStats';
import {
  BarChart3,
  BookOpen,
  Bot,
  Briefcase,
  Bug,
  Cpu,
  Flame,
  Grid3X3,
  Pencil,
  ShieldAlert,
  Skull,
  Sparkles,
  Swords,
  Users,
  Wifi,
} from 'lucide-react';
import { PeerProfileSummary } from '../profile/playerProfile';
import { AudioControl } from './AudioControl';
import { InfoTooltip } from './InfoTooltip';
import { PlayerAvatar } from './PlayerAvatar';
import { ThemeControl } from './ThemeControl';
import { WinterToggleButton } from './WinterToggleButton';
import { HolidayGarland } from './svg/WinterOverlays';
import { BossSprite } from './svg/BossIcons';
import { CharacterIcon } from './svg/CharacterIcons';
import { useWinterMode } from '../theme/winterSettings';

interface MainMenuProps {
  whiteFaction: FactionId;
  blackFaction: FactionId;
  bossFaction: FactionId;
  modifiers: MatchModifiers;
  playerProfile: PeerProfileSummary;
  friendsCount: number;
  unseenAchievementsCount: number;
  onChangeWhiteFaction: (faction: FactionId) => void;
  onChangeBlackFaction: (faction: FactionId) => void;
  onChangeBossFaction: (faction: FactionId) => void;
  onChangeModifiers: React.Dispatch<React.SetStateAction<MatchModifiers>>;
  onStartChess: (vsAi: boolean) => void;
  onOpenOnlineLobby: () => void;
  onOpenConstructor: () => void;
  onStartBoss: (bossId: BossId) => void;
  onOpenProfile: () => void;
  onOpenFriends: () => void;
  onOpenProductivity: () => void;
  onOpenStats: () => void;
  onOpenHowToPlay: () => void;
  onOpenBugReport: () => void;
}

const BOSS_ORDER: BossId[] = ['eye_of_cthulhu', 'wall_of_flesh', 'sans'];

export const MainMenu: React.FC<MainMenuProps> = ({
  whiteFaction,
  blackFaction,
  bossFaction,
  modifiers,
  playerProfile,
  friendsCount,
  unseenAchievementsCount,
  onChangeWhiteFaction,
  onChangeBlackFaction,
  onChangeBossFaction,
  onChangeModifiers,
  onStartChess,
  onOpenOnlineLobby,
  onOpenConstructor,
  onStartBoss,
  onOpenProfile,
  onOpenFriends,
  onOpenProductivity,
  onOpenStats,
  onOpenHowToPlay,
  onOpenBugReport,
}) => {
  const [rosterFaction, setRosterFaction] = useState<FactionId>('crossover');
  const { newYearDecor } = useWinterMode();
  const bossKingName = UNIT_CATALOG[FACTION_CATALOG[bossFaction].baseUnits.king].name;
  const rosterMeta = FACTION_CATALOG[rosterFaction];
  const baseRosterUnits: UnitId[] = rosterMeta.rosterOrder;
  const extraSpecialUnits: UnitId[] = rosterMeta.specialUnits.filter(
    (u) => !rosterMeta.rosterOrder.includes(u)
  );

  return (
    <div className="safe-app-shell relative z-10 mx-auto flex w-full max-w-6xl flex-col sm:px-6 lg:px-8">
      {/* Top Bar */}
      <header className="relative flex items-center justify-between gap-1.5 sm:gap-2">
        <div
          data-testid="menu-version-badge"
          className="inline-flex min-w-0 items-center gap-1.5 rounded-full border border-bb-border bg-bb-card px-2.5 py-1 text-[11px] font-bold tracking-wider text-bb-accent sm:gap-2 sm:px-3 sm:text-xs"
        >
          <Cpu className="h-3.5 w-3.5 shrink-0" />
          <span className="hidden sm:inline text-bb-muted">MULTIVERSE TACTICAL ARCADE</span>
          <span className="hidden text-bb-border sm:inline">•</span>
          <span className="font-mono text-bb-text">v{APP_VERSION}</span>
        </div>

        <div className="flex shrink-0 items-center gap-1 sm:gap-2">
          <WinterToggleButton />
          <ThemeControl />
          <button
            type="button"
            data-testid="open-stats-btn"
            onClick={() => {
              hapticFeedback('tap');
              onOpenStats();
            }}
            className="relative inline-flex min-h-[36px] items-center gap-1 rounded-xl border border-bb-border bg-bb-card px-2 py-1.5 text-xs font-bold text-bb-text transition hover:border-bb-accent sm:min-h-[38px] sm:gap-1.5 sm:px-3 cursor-pointer"
          >
            <BarChart3 className="h-4 w-4 shrink-0 text-bb-accent" />
            <span className="hidden min-[400px]:inline">Статистика</span>
            <span className="min-[400px]:hidden">Стат.</span>
            {unseenAchievementsCount > 0 && (
              <span
                data-testid="menu-achievements-badge"
                className="flex h-4 min-w-[16px] items-center justify-center rounded-full bg-amber-400 px-1 font-mono text-[9.5px] font-black text-slate-950"
              >
                {unseenAchievementsCount}
              </span>
            )}
          </button>

          <AudioControl />
        </div>
      </header>
      {newYearDecor && <HolidayGarland testId="menu-holiday-garland" className="pointer-events-none mt-1 w-full overflow-hidden" />}

      {/* Hero Title */}
      <section className="mt-4 text-center sm:mt-6">
        <h1 className="bb-hero-title text-3xl font-black tracking-tight sm:text-6xl">
          BOARD BREAKERS
        </h1>
        <p className="mx-auto mt-2.5 max-w-2xl text-xs leading-relaxed text-bb-muted sm:mt-3 sm:text-base">
          Кроссоверные шахматы с фракциями, активными способностями, модификаторами, конструктором
          доски и напряжёнными пошаговыми босс-файтами.
        </p>
        <div className="mt-3 flex flex-wrap items-center justify-center gap-2">
          <button
            type="button"
            data-testid="open-how-to-play-btn"
            onClick={() => {
              hapticFeedback('tap');
              onOpenHowToPlay();
            }}
            className="inline-flex min-h-[36px] items-center gap-1.5 rounded-full border border-bb-accent/45 bg-bb-card px-3.5 py-1.5 text-xs font-bold text-bb-text transition hover:border-bb-accent hover:bg-bb-elevated active:scale-[0.98] cursor-pointer"
          >
            <BookOpen className="h-3.5 w-3.5 text-bb-accent" />
            <span>Как играть • Справочник</span>
          </button>

          <button
            type="button"
            data-testid="open-bug-report-menu-btn"
            onClick={() => {
              hapticFeedback('tap');
              onOpenBugReport();
            }}
            className="inline-flex min-h-[36px] items-center gap-1.5 rounded-full border border-rose-500/40 bg-bb-card px-3.5 py-1.5 text-xs font-bold text-rose-300 transition hover:border-rose-400 hover:bg-bb-elevated active:scale-[0.98] cursor-pointer"
          >
            <Bug className="h-3.5 w-3.5 text-rose-400" />
            <span>Сообщить о баге</span>
          </button>

          <button
            type="button"
            data-testid="open-productivity-btn"
            onClick={() => {
              hapticFeedback('tap');
              onOpenProductivity();
            }}
            className="inline-flex min-h-[36px] items-center gap-1.5 rounded-full border border-bb-border bg-bb-card px-3.5 py-1.5 text-xs font-semibold text-bb-muted transition hover:border-bb-text/50 hover:text-bb-text active:scale-[0.98] cursor-pointer"
          >
            <Briefcase className="h-3.5 w-3.5" />
            <span>Продуктивность</span>
          </button>
        </div>

        {/* Compact Player Profile & Friends Bar (zero overflow on 360px) */}
        <div className="mx-auto mt-3.5 flex max-w-xl flex-wrap items-center justify-center gap-2">
          <button
            type="button"
            data-testid="open-profile-btn"
            onClick={() => {
              hapticFeedback('tap');
              onOpenProfile();
            }}
            className="inline-flex min-h-[44px] max-w-full items-center gap-2.5 rounded-2xl border border-bb-border bg-bb-card px-3 py-1.5 text-left transition hover:border-bb-accent cursor-pointer"
          >
            <PlayerAvatar
              avatar={playerProfile.avatar}
              frameId={playerProfile.frameId}
              nickname={playerProfile.nickname}
              size="sm"
              testId="menu-profile-avatar"
            />
            <div className="min-w-0">
              <div
                data-testid="menu-profile-nickname"
                className="max-w-[130px] truncate text-xs font-black text-bb-text sm:max-w-[180px]"
              >
                {playerProfile.nickname}
              </div>
              <div className="font-mono text-[10px] font-bold text-bb-muted">
                {playerProfile.profileId}
              </div>
            </div>
            <Pencil className="h-3.5 w-3.5 shrink-0 text-bb-muted" />
          </button>

          <button
            type="button"
            data-testid="open-friends-btn"
            onClick={() => {
              hapticFeedback('tap');
              onOpenFriends();
            }}
            className="inline-flex min-h-[44px] items-center gap-1.5 rounded-2xl border border-emerald-500/40 bg-bb-card px-3.5 py-1.5 text-xs font-black text-emerald-300 transition hover:border-emerald-400 hover:bg-bb-elevated cursor-pointer"
          >
            <Users className="h-4 w-4 shrink-0" />
            <span>Друзья ({friendsCount})</span>
          </button>
        </div>
      </section>

      {/* Mode 1: Crossover & Faction Chess */}
      <section className="mt-6 sm:mt-8">
        <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <Swords className="h-5 w-5 text-bb-accent" />
            <h2 className="text-base font-black tracking-wide text-bb-text uppercase sm:text-lg">
              1. Тактические шахматы
            </h2>
          </div>
          <span className="text-[11px] font-semibold text-bb-muted">
            Выберите фракции и модификаторы перед боем
          </span>
        </div>

        {/* Compact Faction & Modifiers Configuration Bar */}
        <div
          data-testid="match-config-bar"
          className="mb-3.5 rounded-2xl border border-bb-border bg-bb-card p-3 sm:p-3.5"
        >
          <div className="grid gap-3 lg:grid-cols-2">
            {/* Factions */}
            <div className="grid gap-2 sm:grid-cols-2">
              <div className="rounded-xl border border-bb-border bg-bb-inset p-2">
                <div className="mb-1.5 flex items-center justify-between gap-1 text-[10px] font-black uppercase tracking-wider text-bb-muted">
                  <span>Белые (Игрок / Хост)</span>
                  <InfoTooltip
                    testId="help-factions-white"
                    title="Выбор фракции"
                    ariaLabel="Подробнее о фракциях"
                    content={MODIFIER_TOOLTIPS.factions}
                  />
                </div>
                <div className="grid grid-cols-3 gap-1">
                  {FACTION_ORDER.map((fid) => (
                    <button
                      key={`w-${fid}`}
                      type="button"
                      data-testid={`white-faction-${fid}`}
                      onClick={() => {
                        hapticFeedback('tap');
                        onChangeWhiteFaction(fid);
                      }}
                      className={`min-h-[32px] rounded-lg px-1.5 py-1 text-[11px] font-bold transition cursor-pointer ${
                        whiteFaction === fid
                          ? 'bg-bb-accent text-white'
                          : 'bg-bb-card text-bb-muted hover:text-bb-text'
                      }`}
                    >
                      {FACTION_CATALOG[fid].shortName}
                    </button>
                  ))}
                </div>
              </div>

              <div className="rounded-xl border border-bb-border bg-bb-inset p-2">
                <div className="mb-1.5 flex items-center justify-between gap-1 text-[10px] font-black uppercase tracking-wider text-bb-muted">
                  <span>Чёрные (ИИ / Соперник)</span>
                  <InfoTooltip
                    testId="help-factions-black"
                    title="Фракция соперника"
                    ariaLabel="Подробнее о фракции соперника"
                    content={MODIFIER_TOOLTIPS.factions}
                  />
                </div>
                <div className="grid grid-cols-3 gap-1">
                  {FACTION_ORDER.map((fid) => (
                    <button
                      key={`b-${fid}`}
                      type="button"
                      data-testid={`black-faction-${fid}`}
                      onClick={() => {
                        hapticFeedback('tap');
                        onChangeBlackFaction(fid);
                      }}
                      className={`min-h-[32px] rounded-lg px-1.5 py-1 text-[11px] font-bold transition cursor-pointer ${
                        blackFaction === fid
                          ? 'bg-rose-600 text-white'
                          : 'bg-bb-card text-bb-muted hover:text-bb-text'
                      }`}
                    >
                      {FACTION_CATALOG[fid].shortName}
                    </button>
                  ))}
                </div>
              </div>
            </div>

            {/* Match Modifiers */}
            <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-bb-border bg-bb-inset p-2">
              <div className="flex items-center gap-1.5">
                <span className="text-[10.5px] font-black uppercase tracking-wider text-bb-muted">
                  События:
                </span>
                <InfoTooltip
                  testId="help-events"
                  title="Случайные события (14)"
                  ariaLabel="Подробнее о 14 случайных событиях"
                  content={MODIFIER_TOOLTIPS.randomEvents}
                />
                {(
                  [
                    ['off', 'Выкл'],
                    ['every_3', '3х'],
                    ['every_2', '2х'],
                  ] as const
                ).map(([freq, lbl]) => (
                  <button
                    key={freq}
                    type="button"
                    data-testid={`mod-events-${freq}`}
                    onClick={() => {
                      hapticFeedback('tap');
                      onChangeModifiers((prev) => ({ ...prev, randomEvents: freq }));
                    }}
                    className={`min-h-[30px] rounded-lg px-2 py-0.5 text-[11px] font-bold transition cursor-pointer ${
                      modifiers.randomEvents === freq
                        ? 'bg-bb-accent text-white'
                        : 'bg-bb-card text-bb-muted hover:text-bb-text'
                    }`}
                  >
                    {lbl}
                  </button>
                ))}
              </div>

              <div className="flex flex-wrap items-center gap-2">
                <div className="inline-flex items-center gap-1">
                  <button
                    type="button"
                    data-testid="mod-two-lives"
                    onClick={() => {
                      hapticFeedback('tap');
                      onChangeModifiers((prev) => ({ ...prev, twoLives: !prev.twoLives }));
                    }}
                    className={`min-h-[30px] rounded-lg border px-2.5 py-0.5 text-[11px] font-bold transition cursor-pointer ${
                      modifiers.twoLives
                        ? 'border-bb-accent bg-bb-accent/20 text-bb-text'
                        : 'border-bb-border bg-bb-card text-bb-muted hover:text-bb-text'
                    }`}
                  >
                    ♥ 2 жизни
                  </button>
                  <InfoTooltip
                    testId="help-two-lives"
                    title="Модификатор «♥ 2 жизни»"
                    ariaLabel="Подробнее о режиме 2 жизни"
                    content={MODIFIER_TOOLTIPS.twoLives}
                  />
                </div>

                <div className="inline-flex items-center gap-1">
                  <button
                    type="button"
                    data-testid="mod-madness-rules"
                    onClick={() => {
                      hapticFeedback('tap');
                      onChangeModifiers((prev) => ({ ...prev, madnessRules: !prev.madnessRules }));
                    }}
                    className={`min-h-[30px] rounded-lg border px-2.5 py-0.5 text-[11px] font-bold transition cursor-pointer ${
                      modifiers.madnessRules
                        ? 'border-rose-500 bg-rose-500/20 text-rose-200'
                        : 'border-bb-border bg-bb-card text-bb-muted hover:text-bb-text'
                    }`}
                  >
                    🩸 Маднесс
                  </button>
                  <InfoTooltip
                    testId="help-madness-rules"
                    title="Модификатор «🩸 Правила Маднесса»"
                    ariaLabel="Подробнее о Правилах Маднесса"
                    content={MODIFIER_TOOLTIPS.madnessRules}
                  />
                </div>

                <div className="inline-flex items-center gap-1">
                  <button
                    type="button"
                    data-testid="mod-corpses-enabled"
                    aria-pressed={Boolean(modifiers.corpsesEnabled)}
                    onClick={() => {
                      hapticFeedback('tap');
                      onChangeModifiers((prev) => ({
                        ...prev,
                        corpsesEnabled: !prev.corpsesEnabled,
                      }));
                    }}
                    className={`min-h-[30px] rounded-lg border px-2.5 py-0.5 text-[11px] font-bold transition cursor-pointer ${
                      modifiers.corpsesEnabled
                        ? 'border-amber-400 bg-amber-500/20 text-amber-200'
                        : 'border-bb-border bg-bb-card text-bb-muted hover:text-bb-text'
                    }`}
                  >
                    💀 Трупы: {modifiers.corpsesEnabled ? 'Вкл' : 'Выкл'}
                  </button>
                  <InfoTooltip
                    testId="help-corpses-enabled"
                    title="Нейтральные Трупы"
                    ariaLabel="Подробнее о Нейтральных Трупах"
                    content={MODIFIER_TOOLTIPS.corpsesEnabled}
                  />
                </div>
              </div>
            </div>
          </div>
        </div>

        {/* 4 Play Mode Cards */}
        <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
          <button
            type="button"
            onClick={() => onStartChess(true)}
            className="bb-mode-card group relative flex flex-col justify-between overflow-hidden rounded-2xl border p-4 text-left transition active:scale-[0.99] hover:-translate-y-0.5 cursor-pointer"
          >
            <div className="flex items-start justify-between gap-2">
              <div>
                <span className="inline-flex items-center gap-1 rounded-full bg-bb-accent/15 px-2.5 py-0.5 text-[10.5px] font-bold text-bb-accent">
                  <Bot className="h-3.5 w-3.5" /> Одиночная игра
                </span>
                <h3 className="mt-2 text-lg font-black text-bb-text group-hover:text-bb-accent">
                  Игрок против ИИ
                </h3>
                <p className="mt-1 text-xs leading-relaxed text-bb-muted">
                  Доска 8×8 с выбранными фракциями ({FACTION_CATALOG[whiteFaction].shortName} vs{' '}
                  {FACTION_CATALOG[blackFaction].shortName}) и активными способностями.
                </p>
              </div>
              <div className="h-12 w-12 shrink-0">
                <CharacterIcon
                  type="queen"
                  unitId={FACTION_CATALOG[whiteFaction].baseUnits.queen}
                  team="white"
                />
              </div>
            </div>
            <div className="mt-3.5 flex items-center justify-between text-xs font-bold text-bb-accent">
              <span>Уничтожьте Короля</span>
              <span className="transition-transform group-hover:translate-x-1">Играть →</span>
            </div>
          </button>

          <button
            type="button"
            onClick={() => onStartChess(false)}
            className="bb-mode-card group relative flex flex-col justify-between overflow-hidden rounded-2xl border p-4 text-left transition active:scale-[0.99] hover:-translate-y-0.5 cursor-pointer"
          >
            <div className="flex items-start justify-between gap-2">
              <div>
                <span className="inline-flex items-center gap-1 rounded-full bg-bb-inset px-2.5 py-0.5 text-[10.5px] font-bold text-bb-text ring-1 ring-bb-border">
                  <Users className="h-3.5 w-3.5 text-bb-accent" /> На одном экране
                </span>
                <h3 className="mt-2 text-lg font-black text-bb-text group-hover:text-bb-accent">
                  2 Игрока (PvP)
                </h3>
                <p className="mt-1 text-xs leading-relaxed text-bb-muted">
                  Локальная дуэль Белых против Чёрных с любыми фракциями и модификаторами.
                </p>
              </div>
              <div className="h-12 w-12 shrink-0">
                <CharacterIcon
                  type="knight"
                  unitId={FACTION_CATALOG[blackFaction].baseUnits.knight}
                  team="black"
                />
              </div>
            </div>
            <div className="mt-3.5 flex items-center justify-between text-xs font-bold text-bb-accent">
              <span>Локальные ходы</span>
              <span className="transition-transform group-hover:translate-x-1">Играть →</span>
            </div>
          </button>

          <button
            type="button"
            data-testid="open-online-p2p"
            onClick={onOpenOnlineLobby}
            className="bb-mode-card group relative flex flex-col justify-between overflow-hidden rounded-2xl border p-4 text-left transition active:scale-[0.99] hover:-translate-y-0.5 cursor-pointer"
          >
            <div className="flex items-start justify-between gap-2">
              <div>
                <span className="inline-flex items-center gap-1 rounded-full bg-emerald-500/15 px-2.5 py-0.5 text-[10.5px] font-bold text-emerald-400">
                  <Wifi className="h-3.5 w-3.5" /> WebRTC P2P v4
                </span>
                <h3 className="mt-2 text-lg font-black text-bb-text group-hover:text-bb-accent">
                  Онлайн по коду
                </h3>
                <p className="mt-1 text-xs leading-relaxed text-bb-muted">
                  Дуэль с другом по коду без сервера: проверка версий, общий PRNG и реванш.
                </p>
              </div>
              <div className="h-12 w-12 shrink-0">
                <CharacterIcon type="knight" team="white" />
              </div>
            </div>
            <div className="mt-3.5 flex items-center justify-between text-xs font-bold text-emerald-400">
              <span>Создать / войти</span>
              <span className="transition-transform group-hover:translate-x-1">Лобби →</span>
            </div>
          </button>

          <button
            type="button"
            data-testid="open-constructor-btn"
            onClick={() => {
              hapticFeedback('tap');
              onOpenConstructor();
            }}
            className="bb-mode-card group relative flex flex-col justify-between overflow-hidden rounded-2xl border p-4 text-left transition active:scale-[0.99] hover:-translate-y-0.5 cursor-pointer"
          >
            <div className="flex items-start justify-between gap-2">
              <div>
                <span className="inline-flex items-center gap-1 rounded-full bg-amber-500/15 px-2.5 py-0.5 text-[10.5px] font-bold text-amber-400">
                  <Grid3X3 className="h-3.5 w-3.5" /> 6×6 – 12×12
                </span>
                <h3 className="mt-2 text-lg font-black text-bb-text group-hover:text-bb-accent">
                  Конструктор
                </h3>
                <p className="mt-1 text-xs leading-relaxed text-bb-muted">
                  Своя расстановка из всех фракций и 9 спецбойцов Madness, пресеты и P2P.
                </p>
              </div>
              <div className="h-12 w-12 shrink-0">
                <CharacterIcon type="queen" unitId="mc_tricky" team="black" />
              </div>
            </div>
            <div className="mt-3.5 flex items-center justify-between text-xs font-bold text-amber-400">
              <span>Редактор доски</span>
              <span className="transition-transform group-hover:translate-x-1">Открыть →</span>
            </div>
          </button>
        </div>
      </section>

      {/* Mode 2: Boss Raid (Crossover preserved + balanced TF2 & Madness squads!) */}
      <section className="mt-8">
        <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <Skull className="h-5 w-5 text-rose-400" />
            <h2 className="text-lg font-black tracking-wide text-bb-text uppercase">
              2. Босс-файт (Выбор босса)
            </h2>
          </div>
          <span className="inline-flex items-center gap-1.5 rounded-full border border-amber-400/40 bg-amber-500/10 px-3 py-0.5 text-[11px] font-bold text-amber-200">
            <ShieldAlert className="h-3.5 w-3.5 shrink-0" />
            <span>Отряд 7 героев • 2 ОД • Король: {bossKingName}</span>
          </span>
        </div>

        {/* Compact Boss Raid Faction Selector (fits 360px with 0 overflow) */}
        <div
          data-testid="boss-faction-selector"
          className="mb-3.5 flex flex-wrap items-center justify-between gap-2 rounded-2xl border border-bb-border bg-bb-card p-2.5 sm:px-3.5"
        >
          <div className="min-w-0">
            <div className="text-[10.5px] font-black uppercase tracking-wider text-bb-muted">
              Фракция отряда для Босс-рейда
            </div>
            <div className="text-[11px] text-bb-muted">
              <strong className="text-bb-text">{FACTION_CATALOG[bossFaction].name}</strong> —{' '}
              {bossFaction === 'crossover'
                ? 'классический баланс Кроссовера'
                : bossFaction === 'tf2'
                  ? 'турель, Убер-хил/урон, Миниган и Подрыв'
                  : 'броня Танка, C4, Гарпун и воскрешение Джебуса'}
            </div>
          </div>

          <div className="grid w-full grid-cols-3 gap-1 rounded-xl border border-bb-border bg-bb-inset p-1 sm:w-auto sm:min-w-[280px]">
            {FACTION_ORDER.map((fid) => (
              <button
                key={`boss-${fid}`}
                type="button"
                data-testid={`boss-faction-${fid}`}
                onClick={() => {
                  hapticFeedback('tap');
                  onChangeBossFaction(fid);
                }}
                className={`min-h-[34px] rounded-lg px-2 py-1 text-[11px] font-black transition cursor-pointer ${
                  bossFaction === fid
                    ? 'bg-rose-600 text-white shadow-sm'
                    : 'text-bb-muted hover:text-bb-text'
                }`}
              >
                {FACTION_CATALOG[fid].shortName}
              </button>
            ))}
          </div>
        </div>

        <div className="grid gap-4 md:grid-cols-3">
          {BOSS_ORDER.map((bossId) => {
            const boss = BOSS_CATALOG[bossId];
            return (
              <button
                key={bossId}
                type="button"
                onClick={() => onStartBoss(bossId)}
                className="bb-mode-card group flex flex-col justify-between rounded-2xl border p-4 text-left transition hover:-translate-y-1 cursor-pointer"
              >
                <div>
                  <div className="flex items-center gap-3">
                    <div className="h-16 w-16 shrink-0 rounded-xl border border-bb-border bg-bb-inset p-1.5 shadow-inner">
                      <BossSprite bossId={bossId} phase={1} compact />
                    </div>
                    <div>
                      <span className="text-[10px] font-bold uppercase tracking-wider text-rose-400">
                        {boss.universe} • {boss.difficulty}
                      </span>
                      <h3 className="text-lg font-black text-bb-text group-hover:text-rose-300">
                        {boss.name}
                      </h3>
                      <div className="mt-0.5 flex flex-wrap gap-1.5 text-[10px] font-bold">
                        <span className="rounded bg-bb-inset px-1.5 py-0.5 text-bb-text">
                          {boss.sizeLabel}
                        </span>
                        <span className="rounded bg-rose-500/20 px-1.5 py-0.5 text-rose-300">
                          {boss.hpLabel}
                        </span>
                      </div>
                    </div>
                  </div>

                  <p className="mt-3 text-xs leading-relaxed text-bb-muted">{boss.summary}</p>
                  <ul className="mt-2.5 space-y-1 text-[11px] text-bb-muted">
                    {boss.mechanics.map((m, idx) => (
                      <li key={idx} className="flex items-start gap-1.5">
                        <Flame className="mt-0.5 h-3 w-3 shrink-0 text-rose-400" />
                        <span>{m}</span>
                      </li>
                    ))}
                  </ul>
                </div>

                <div className="mt-4 flex items-center justify-between border-t border-bb-border pt-3 text-xs font-black text-rose-400">
                  <span>В БОЙ ПРОТИВ БОССА</span>
                  <span className="transition-transform group-hover:translate-x-1">Начать →</span>
                </div>
              </button>
            );
          })}
        </div>
      </section>

      {/* Faction Roster Showcase — Spacious cards, ZERO text truncation */}
      <section data-testid="faction-roster-section" className="mt-8 pb-6">
        <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
          <div>
            <div className="flex items-center gap-2">
              <Sparkles className="h-4 w-4 text-bb-accent" />
              <h2 className="text-sm font-black uppercase tracking-widest text-bb-text">
                Отряды фракций
              </h2>
            </div>
            <p className="mt-0.5 text-[11px] text-bb-muted">{rosterMeta.description}</p>
          </div>

          <div className="flex gap-1 rounded-xl border border-bb-border bg-bb-card p-1">
            {FACTION_ORDER.map((fid) => (
              <button
                key={fid}
                type="button"
                data-testid={`roster-tab-${fid}`}
                onClick={() => {
                  hapticFeedback('tap');
                  setRosterFaction(fid);
                }}
                className={`rounded-lg px-2.5 py-1 text-[11px] font-bold transition cursor-pointer ${
                  rosterFaction === fid
                    ? 'bg-bb-accent text-white'
                    : 'text-bb-muted hover:text-bb-text'
                }`}
              >
                {FACTION_CATALOG[fid].name}
              </button>
            ))}
          </div>
        </div>

        {(() => {
          const renderUnitCard = (uid: UnitId) => {
            const def = UNIT_CATALOG[uid];
            return (
              <div
                key={uid}
                data-testid={`roster-card-${uid}`}
                className="flex flex-col rounded-2xl border border-bb-border bg-bb-card p-3.5 text-left"
              >
                {/* Header: portrait + title + role */}
                <div className="flex items-center gap-3">
                  <div className="h-12 w-12 shrink-0">
                    <CharacterIcon
                      type={def.pieceType}
                      unitId={uid}
                      team="white"
                      showRaidCrown={Boolean(def.isKingRole)}
                    />
                  </div>
                  <div className="min-w-0 flex-1">
                    <div className="flex flex-wrap items-center gap-1.5">
                      <span className="text-sm font-black text-bb-text">{def.name}</span>
                      <span className="rounded-md bg-bb-inset px-1.5 py-0.5 text-[10px] font-bold text-bb-accent ring-1 ring-bb-border">
                        {def.chessRoleRu}
                      </span>
                      {def.isSpecial && (
                        <span className="rounded-md bg-rose-500/15 px-1.5 py-0.5 text-[9.5px] font-bold text-rose-300 ring-1 ring-rose-400/35">
                          Спецбоец
                        </span>
                      )}
                    </div>
                    <div className="mt-0.5 text-[10.5px] text-bb-muted">{def.universe}</div>
                  </div>
                </div>

                {/* Special movement rule (if different from classic chess) */}
                {def.movementNote && (
                  <div className="mt-2.5 rounded-xl border border-bb-border/80 bg-bb-inset px-2.5 py-1.5 text-[11px] leading-snug text-bb-muted">
                    <span className="font-bold text-bb-text">Ход: </span>
                    {def.movementNote}
                  </div>
                )}

                {/* Full abilities list (passive ALWAYS first, zero truncation) */}
                <div className="mt-2.5 space-y-2">
                  {def.abilities.map((ab) => {
                    const isPassive = ab.type === 'passive';
                    return (
                      <div
                        key={ab.id}
                        className={`rounded-xl border px-2.5 py-2 ${
                          isPassive
                            ? 'border-amber-500/30 bg-amber-950/15'
                            : 'border-bb-border/80 bg-bb-inset'
                        }`}
                      >
                        <div className="flex flex-wrap items-center justify-between gap-1.5">
                          <span
                            className={`text-[11.5px] font-black ${
                              isPassive ? 'text-amber-300' : 'text-bb-text'
                            }`}
                          >
                            {ab.name}
                          </span>
                          <span
                            className={`rounded-full px-2 py-0.5 text-[9.5px] font-black tracking-wide uppercase ${
                              isPassive
                                ? 'bg-amber-500/20 text-amber-300 ring-1 ring-amber-400/40'
                                : 'bg-bb-accent/15 text-bb-accent ring-1 ring-bb-accent/40'
                            }`}
                          >
                            {isPassive ? 'ПАССИВ' : formatActiveCooldownBadge(ab.cooldown)}
                          </span>
                        </div>
                        <p className="mt-1 text-[11px] leading-relaxed text-bb-muted">
                          {ab.shortDesc}
                        </p>
                      </div>
                    );
                  })}
                </div>
              </div>
            );
          };

          return (
            <div className="space-y-4">
              <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-3">
                {baseRosterUnits.map(renderUnitCard)}
              </div>

              {extraSpecialUnits.length > 0 && (
                <div>
                  <div className="mb-2.5 flex items-center gap-2 text-xs font-black uppercase tracking-wider text-rose-300">
                    <Flame className="h-3.5 w-3.5" />
                    <span>Спецбойцы для Конструктора ({extraSpecialUnits.length})</span>
                  </div>
                  <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-3">
                    {extraSpecialUnits.map(renderUnitCard)}
                  </div>
                </div>
              )}
            </div>
          );
        })()}
      </section>
    </div>
  );
};

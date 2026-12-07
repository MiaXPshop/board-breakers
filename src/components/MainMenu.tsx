import React, { useState } from 'react';
import { BOSS_CATALOG, BOSS_ORDER, getBossPreviewInfo } from '../engine/characters';
import { FACTION_CATALOG, UNIT_CATALOG } from '../engine/factions';
import { MODIFIER_TOOLTIPS, formatActiveCooldownBadge } from '../engine/statusMeta';
import { BossDifficulty, BossId, FactionId, MatchModifiers, UnitId } from '../engine/types';
import { hapticFeedback } from '../platform/device';
import { APP_VERSION, playerStats } from '../stats/playerStats';
import { achievementsManager, PLATINUM_ACHIEVEMENTS_TARGET } from '../stats/achievements';
import {
  BarChart3,
  BookOpen,
  Bot,
  Briefcase,
  Bug,
  CloudRain,
  Cpu,
  Flame,
  Grid3X3,
  Lock,
  Pencil,
  ShieldAlert,
  Skull,
  Sparkles,
  Swords,
  Trophy,
  Users,
  Wifi,
} from 'lucide-react';
import { PeerProfileSummary } from '../profile/playerProfile';
import { AudioControl } from './AudioControl';
import { FactionSelector } from './FactionSelector';
import { InfoTooltip } from './InfoTooltip';
import { PlayerAvatar } from './PlayerAvatar';
import { ThemeControl } from './ThemeControl';
import { WinterToggleButton } from './WinterToggleButton';
import { HolidayGarland } from './svg/WinterOverlays';
import { BossSprite, OptimusTitanSprite } from './svg/BossIcons';
import { CharacterIcon } from './svg/CharacterIcons';
import { ClassicStauntonIcon } from './svg/ClassicStauntonIcons';
import { IneffableLogo } from './svg/IneffableLogo';
import { useWinterMode } from '../theme/winterSettings';

interface MainMenuProps {
  whiteFaction: FactionId;
  blackFaction: FactionId;
  bossFaction: FactionId;
  bossDifficulty: BossDifficulty;
  modifiers: MatchModifiers;
  playerProfile: PeerProfileSummary;
  friendsCount: number;
  unseenAchievementsCount: number;
  classicChessUnlocked: boolean;
  optimusTitanUnlocked: boolean;
  onChangeWhiteFaction: (faction: FactionId) => void;
  onChangeBlackFaction: (faction: FactionId) => void;
  onChangeBossFaction: (faction: FactionId) => void;
  onChangeBossDifficulty: (difficulty: BossDifficulty) => void;
  onChangeModifiers: React.Dispatch<React.SetStateAction<MatchModifiers>>;
  onStartChess: (vsAi: boolean) => void;
  onOpenOnlineLobby: () => void;
  onOpenConstructor: () => void;
  onStartBoss: (bossId: BossId) => void;
  onOpenClassicChess: () => void;
  onOpenOptimusTitan: () => void;
  onOpenChangelog: () => void;
  onOpenProfile: () => void;
  onOpenFriends: () => void;
  onOpenProductivity: () => void;
  onOpenStats: () => void;
  onOpenHowToPlay: () => void;
  onOpenBugReport: () => void;
}

const BOSS_FACTION_SUMMARIES: Record<FactionId, string> = {
  crossover: 'классический баланс Кроссовера (+ Джотаро)',
  tf2: 'турель, Убер-хил/урон, Миниган и Подрыв',
  madness: 'броня Танка, C4, Гарпун и воскрешение Джебуса',
  star_wars: 'Сила Вейдера/Йоды, Соресу Оби-Вана и двуручный Мол',
  black_order: 'телекинез Эбони Мо, бессмертие Корвуса и танковый Кулл',
  avengers: 'порталы Стрэнджа, молнии Тора, Халк и Нано-броня',
  cybertron: 'срыв телеграфов Старскрима, пробитие Шоквейва и Лазербик',
  planet_of_apes: 'сплочённость Цезаря, ярость Кобы, опека Мориса и орёл Ноа',
  skibidi_toilets: 'лазеры G-Man, вихрь Скибиди-Пилы, глитч-телепорт и хил Учёного',
};

export const MainMenu: React.FC<MainMenuProps> = ({
  whiteFaction,
  blackFaction,
  bossFaction,
  bossDifficulty,
  modifiers,
  playerProfile,
  friendsCount,
  unseenAchievementsCount,
  classicChessUnlocked,
  optimusTitanUnlocked,
  onChangeWhiteFaction,
  onChangeBlackFaction,
  onChangeBossFaction,
  onChangeBossDifficulty,
  onChangeModifiers,
  onStartChess,
  onOpenOnlineLobby,
  onOpenConstructor,
  onStartBoss,
  onOpenClassicChess,
  onOpenOptimusTitan,
  onOpenChangelog,
  onOpenProfile,
  onOpenFriends,
  onOpenProductivity,
  onOpenStats,
  onOpenHowToPlay,
  onOpenBugReport,
}) => {
  const [rosterFaction, setRosterFaction] = useState<FactionId>('crossover');
  const [selectedBossId, setSelectedBossId] = useState<BossId>('eye_of_cthulhu');
  const { newYearDecor } = useWinterMode();
  const bossKingName = UNIT_CATALOG[FACTION_CATALOG[bossFaction].baseUnits.king].name;
  const rosterMeta = FACTION_CATALOG[rosterFaction];
  const baseRosterUnits: UnitId[] = rosterMeta.rosterOrder;
  const extraSpecialUnits: UnitId[] = rosterMeta.specialUnits.filter(
    (u) => !rosterMeta.rosterOrder.includes(u)
  );
  const allStats = playerStats.getStats();
  const unlockedAchCount = achievementsManager.getUnlockedIds().length;
  const selectedBoss = getBossPreviewInfo(selectedBossId, bossDifficulty);
  const selectedBossStats = allStats.bosses[selectedBossId];
  const isNightmare = bossDifficulty === 'nightmare';

  return (
    <div className="safe-app-shell relative z-10 mx-auto flex w-full max-w-6xl flex-col sm:px-6 lg:px-8">
      {/* Top Bar */}
      <header className="relative flex items-center justify-between gap-1.5 sm:gap-2">
        <button
          type="button"
          data-testid="menu-version-badge"
          onClick={() => {
            hapticFeedback('tap');
            onOpenChangelog();
          }}
          title="Открыть чейнджлог v1.5.0"
          className="inline-flex min-w-0 items-center gap-1.5 rounded-full border border-bb-border bg-bb-card px-2.5 py-1 text-[11px] font-bold tracking-wider text-bb-accent transition hover:border-bb-accent hover:bg-bb-elevated sm:gap-2 sm:px-3 sm:text-xs cursor-pointer"
        >
          <Cpu className="h-3.5 w-3.5 shrink-0" />
          <span className="hidden sm:inline text-bb-muted">MULTIVERSE TACTICAL ARCADE</span>
          <span className="hidden text-bb-border sm:inline">•</span>
          <span className="font-mono text-bb-text">v{APP_VERSION}</span>
          <CloudRain className="h-3 w-3 shrink-0 text-sky-400" />
        </button>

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
            className="inline-flex min-h-[44px] max-w-full items-center gap-2.5 rounded-2xl border border-bb-border bg-bb-card px-3 pt-2 pb-1.5 text-left transition hover:border-bb-accent cursor-pointer"
          >
            <PlayerAvatar
              avatar={playerProfile.avatar}
              frameId={playerProfile.frameId}
              showChampionCrown={Boolean(playerProfile.showChampionCrown)}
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
                <FactionSelector
                  value={whiteFaction}
                  onChange={onChangeWhiteFaction}
                  variant="grid"
                  tone="accent"
                  testIdPrefix="white-faction"
                />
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
                <FactionSelector
                  value={blackFaction}
                  onChange={onChangeBlackFaction}
                  variant="grid"
                  tone="rose"
                  testIdPrefix="black-faction"
                />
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
                  title="Случайные события (15)"
                  ariaLabel="Подробнее о 15 случайных событиях"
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
                  <Wifi className="h-3.5 w-3.5" /> WebRTC P2P v5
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

        {/* Compact Boss Raid Faction + Difficulty Controls (scalable 9x9, 0 overflow on 360px) */}
        <div
          data-testid="boss-faction-selector"
          className="mb-3.5 grid gap-2.5 rounded-2xl border border-bb-border bg-bb-card p-2.5 sm:px-3.5 lg:grid-cols-[minmax(0,1fr)_auto]"
        >
          <div className="flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
            <div className="min-w-0">
              <div className="text-[10.5px] font-black uppercase tracking-wider text-bb-muted">
                Фракция отряда для Босс-рейда
              </div>
              <div className="text-[11px] text-bb-muted">
                <strong className="text-bb-text">{FACTION_CATALOG[bossFaction].name}</strong> —{' '}
                {BOSS_FACTION_SUMMARIES[bossFaction]}
              </div>
            </div>

            <div className="w-full rounded-xl border border-bb-border bg-bb-inset p-1 sm:w-auto sm:min-w-[260px]">
              <FactionSelector
                value={bossFaction}
                onChange={onChangeBossFaction}
                variant="grid"
                tone="rose"
                testIdPrefix="boss-faction"
              />
            </div>
          </div>

          {/* Boss Difficulty Toggle: Обычный | Кошмар */}
          <div
            data-testid="boss-difficulty-toggle"
            className="flex items-center justify-between gap-2 rounded-xl border border-bb-border bg-bb-inset p-1.5 lg:justify-start"
          >
            <span className="pl-1.5 text-[10px] font-black uppercase tracking-wider text-bb-muted">
              Сложность:
            </span>
            <div className="grid grid-cols-2 gap-1">
              <button
                type="button"
                data-testid="boss-difficulty-normal"
                onClick={() => {
                  hapticFeedback('tap');
                  onChangeBossDifficulty('normal');
                }}
                className={`min-h-[32px] rounded-lg px-2.5 py-1 text-[11px] font-black transition cursor-pointer ${
                  !isNightmare
                    ? 'bg-bb-accent text-white shadow-sm'
                    : 'bg-bb-card text-bb-muted hover:text-bb-text'
                }`}
              >
                Обычный
              </button>
              <button
                type="button"
                data-testid="boss-difficulty-nightmare"
                onClick={() => {
                  hapticFeedback('tap');
                  onChangeBossDifficulty('nightmare');
                }}
                className={`inline-flex min-h-[32px] items-center justify-center gap-1 rounded-lg px-2.5 py-1 text-[11px] font-black transition cursor-pointer ${
                  isNightmare
                    ? 'bg-gradient-to-r from-rose-600 to-red-700 text-white shadow-[0_0_12px_rgba(225,29,72,0.5)] ring-1 ring-rose-400/60'
                    : 'bg-bb-card text-rose-300/80 hover:text-rose-200'
                }`}
              >
                <Flame className="h-3.5 w-3.5 shrink-0" />
                <span>Кошмар</span>
              </button>
            </div>
          </div>
        </div>

        {/* Scalable Master-Detail Boss Grid (ready for 3 -> 9 bosses, 0 overflow on 360px) */}
        <div className="grid gap-3 lg:grid-cols-[minmax(0,330px)_minmax(0,1fr)]">
          {/* Left: Compact 3-col Portrait Grid */}
          <div
            data-testid="boss-selector-grid"
            className="grid grid-cols-3 gap-2 content-start"
          >
            {BOSS_ORDER.map((bossId) => {
              const boss = BOSS_CATALOG[bossId];
              const bStats = allStats.bosses[bossId];
              const isSelected = selectedBossId === bossId;
              const beatenNormal = (bStats?.wins ?? 0) > 0;
              const beatenNightmare = (bStats?.nightmareWins ?? 0) > 0;
              return (
                <button
                  key={bossId}
                  type="button"
                  data-testid={`boss-tile-${bossId}`}
                  onClick={() => {
                    hapticFeedback('tap');
                    setSelectedBossId(bossId);
                  }}
                  className={`relative flex flex-col items-center rounded-2xl border p-2 text-center transition cursor-pointer ${
                    isSelected
                      ? isNightmare
                        ? 'border-rose-500 bg-rose-950/35 ring-1 ring-rose-400/60 shadow-[0_0_18px_rgba(225,29,72,0.22)]'
                        : 'border-bb-accent bg-bb-elevated ring-1 ring-bb-accent/50'
                      : 'border-bb-border bg-bb-card hover:border-rose-400/50'
                  }`}
                >
                  {(beatenNormal || beatenNightmare) && (
                    <div className="absolute top-1.5 right-1.5 flex items-center gap-0.5">
                      {beatenNormal && (
                        <span
                          title="Побеждён на Обычном"
                          className="h-2 w-2 rounded-full bg-emerald-400"
                        />
                      )}
                      {beatenNightmare && (
                        <span
                          title="Побеждён на Кошмаре"
                          className="h-2 w-2 rounded-full bg-rose-500 shadow-[0_0_6px_#f43f5e]"
                        />
                      )}
                    </div>
                  )}
                  <div className="h-14 w-14 rounded-xl border border-bb-border bg-bb-inset p-1">
                    <BossSprite bossId={bossId} phase={1} compact />
                  </div>
                  <span className="mt-1.5 line-clamp-2 text-[10.5px] font-black leading-tight text-bb-text">
                    {boss.name}
                  </span>
                  <span className="mt-0.5 text-[9px] font-semibold text-bb-muted truncate max-w-full">
                    {boss.universe}
                  </span>
                </button>
              );
            })}
          </div>

          {/* Right: Selected Boss Briefing Card */}
          <div
            data-testid="boss-briefing-card"
            className={`flex flex-col justify-between rounded-2xl border p-4 transition ${
              isNightmare
                ? 'border-rose-500/60 bg-gradient-to-br from-rose-950/35 via-bb-card to-bb-card shadow-[0_0_24px_rgba(225,29,72,0.16)]'
                : 'border-bb-border bg-bb-card'
            }`}
          >
            <div>
              <div className="flex flex-wrap items-start justify-between gap-3">
                <div className="flex items-center gap-3 min-w-0">
                  <div className="h-16 w-16 shrink-0 rounded-xl border border-bb-border bg-bb-inset p-1.5 shadow-inner">
                    <BossSprite bossId={selectedBossId} phase={1} compact />
                  </div>
                  <div className="min-w-0">
                    <div className="flex flex-wrap items-center gap-1.5">
                      <span className="text-[10px] font-bold uppercase tracking-wider text-rose-400">
                        {selectedBoss.universe}
                      </span>
                      {isNightmare ? (
                        <span
                          data-testid="boss-briefing-nightmare-badge"
                          className="rounded-full bg-rose-600 px-2 py-0.5 text-[9.5px] font-black uppercase tracking-wider text-white shadow-[0_0_10px_rgba(225,29,72,0.5)]"
                        >
                          КОШМАР
                        </span>
                      ) : (
                        <span className="rounded-full bg-bb-inset px-2 py-0.5 text-[9.5px] font-bold text-bb-muted ring-1 ring-bb-border">
                          {selectedBoss.difficulty}
                        </span>
                      )}
                    </div>
                    <h3 className="mt-0.5 text-lg font-black text-bb-text sm:text-xl">
                      {selectedBoss.name}
                    </h3>
                    <div className="mt-1 flex flex-wrap gap-1.5 text-[10px] font-bold">
                      <span className="rounded bg-bb-inset px-1.5 py-0.5 text-bb-text">
                        {selectedBoss.sizeLabel}
                      </span>
                      <span
                        data-testid="boss-briefing-hp-badge"
                        className="rounded bg-rose-500/20 px-1.5 py-0.5 text-rose-300"
                      >
                        {selectedBoss.hpLabel}
                      </span>
                      {selectedBoss.phaseRuleBadge && (
                        <span
                          data-testid="boss-briefing-phase-badge"
                          className={
                            isNightmare
                              ? 'rounded bg-red-600/25 px-1.5 py-0.5 text-red-200 ring-1 ring-red-500/40'
                              : 'rounded bg-bb-inset px-1.5 py-0.5 text-bb-muted ring-1 ring-bb-border'
                          }
                        >
                          {selectedBoss.phaseRuleBadge}
                        </span>
                      )}
                    </div>
                  </div>
                </div>

                {/* Personal Boss Record Pill */}
                <div className="rounded-xl border border-bb-border bg-bb-inset px-2.5 py-1.5 text-right text-[10px]">
                  <div className="font-bold text-bb-muted">Личный счёт</div>
                  <div className="font-mono font-black text-emerald-300">
                    Обычн: {selectedBossStats?.wins ?? 0}W
                    {selectedBossStats?.bestTurns ? ` (${selectedBossStats.bestTurns}х)` : ''}
                  </div>
                  <div className="font-mono font-black text-rose-300">
                    Кошмар: {selectedBossStats?.nightmareWins ?? 0}W
                    {selectedBossStats?.nightmareBestTurns
                      ? ` (${selectedBossStats.nightmareBestTurns}х)`
                      : ''}
                  </div>
                </div>
              </div>

              <p className="mt-3 text-xs leading-relaxed text-bb-muted">{selectedBoss.summary}</p>
              <ul className="mt-2.5 grid gap-1.5 text-[11px] text-bb-muted sm:grid-cols-2">
                {selectedBoss.mechanics.map((m, idx) => (
                  <li key={idx} className="flex items-start gap-1.5">
                    <Flame className="mt-0.5 h-3 w-3 shrink-0 text-rose-400" />
                    <span>{m}</span>
                  </li>
                ))}
              </ul>
            </div>

            <div className="mt-4 flex flex-wrap items-center justify-between gap-2 border-t border-bb-border pt-3">
              <div className="text-[11px] text-bb-muted">
                Отряд: <strong className="text-bb-text">{FACTION_CATALOG[bossFaction].shortName}</strong> •{' '}
                <strong className={isNightmare ? 'text-rose-300' : 'text-bb-text'}>
                  {isNightmare ? 'Кошмар' : 'Обычный'}
                </strong>
              </div>
              <button
                type="button"
                data-testid="start-boss-btn"
                onClick={() => onStartBoss(selectedBossId)}
                className={`inline-flex min-h-[40px] items-center justify-center gap-2 rounded-xl px-4 py-2 text-xs font-black uppercase tracking-wider text-white transition active:scale-[0.98] cursor-pointer ${
                  isNightmare
                    ? 'bg-gradient-to-r from-rose-600 to-red-700 shadow-[0_0_18px_rgba(225,29,72,0.4)] hover:brightness-110'
                    : 'bg-gradient-to-r from-rose-500 to-orange-500 shadow-md hover:brightness-110'
                }`}
              >
                <Skull className="h-4 w-4" />
                <span>В бой: {selectedBoss.name}</span>
              </button>
            </div>
          </div>
        </div>
      </section>

      {/* Secret Modes Section (Hidden until at least 1 secret mode is unlocked) */}
      {(classicChessUnlocked || optimusTitanUnlocked) && (
        <section
          data-testid="secret-modes-section"
          className="mt-8 rounded-2xl border border-amber-400/35 bg-gradient-to-br from-amber-950/20 via-bb-card to-bb-card p-3.5 sm:p-4"
        >
          <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-2">
              <Trophy className="h-5 w-5 shrink-0 text-amber-300" />
              <h2 className="text-sm font-black tracking-wide text-amber-200 uppercase sm:text-base">
                Секретные режимы
              </h2>
            </div>
            <span className="inline-flex items-center gap-1 rounded-full border border-amber-400/30 bg-amber-500/10 px-2.5 py-0.5 text-[10.5px] font-bold text-amber-200">
              {optimusTitanUnlocked
                ? `👑 Платина ${PLATINUM_ACHIEVEMENTS_TARGET}/${PLATINUM_ACHIEVEMENTS_TARGET}`
                : `Путь к Титану: ${unlockedAchCount} / ${PLATINUM_ACHIEVEMENTS_TARGET}`}
            </span>
          </div>

          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            {classicChessUnlocked ? (
              <button
                type="button"
                data-testid="open-classic-chess-btn"
                onClick={() => {
                  hapticFeedback('tap');
                  onOpenClassicChess();
                }}
                className="group flex min-w-0 items-center justify-between gap-2.5 rounded-2xl border border-stone-500/45 bg-stone-900/80 p-3 text-left transition hover:border-amber-300/70 hover:bg-stone-900 sm:p-3.5 cursor-pointer"
              >
                <div className="flex min-w-0 items-center gap-2.5 sm:gap-3">
                  <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl border border-stone-600 bg-stone-800 p-1.5 sm:h-12 sm:w-12">
                    <ClassicStauntonIcon kind="king" color="white" className="h-full w-full" />
                  </div>
                  <div className="min-w-0">
                    <div className="flex flex-wrap items-center gap-1.5">
                      <span className="text-xs font-black text-stone-100 group-hover:text-amber-200 sm:text-sm">
                        Обычные шахматы
                      </span>
                      <span className="rounded bg-stone-700 px-1.5 py-0.5 text-[9px] font-bold uppercase text-stone-200">
                        ФИДЕ 8×8
                      </span>
                    </div>
                    <p className="mt-0.5 text-[10.5px] leading-snug text-stone-400 sm:text-[11px]">
                      Никаких абилок и неона. Только классические правила, ИИ / 2 игрока и деревянный стук фигур.
                    </p>
                  </div>
                </div>
                <span className="shrink-0 text-[11px] font-black text-amber-300 transition-transform group-hover:translate-x-0.5 sm:text-xs">
                  Играть →
                </span>
              </button>
            ) : (
              <div className="flex min-w-0 items-center gap-3 rounded-2xl border border-dashed border-bb-border bg-bb-inset/60 p-3 opacity-80 sm:p-3.5">
                <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl border border-bb-border bg-bb-card text-stone-400">
                  <Lock className="h-5 w-5" />
                </div>
                <div className="min-w-0">
                  <div className="text-xs font-black text-bb-text">Обычные шахматы</div>
                  <p className="mt-0.5 text-[10.5px] leading-snug text-bb-muted">
                    Откройте достижение «Старая школа» (победа 8×8 без способностей).
                  </p>
                </div>
              </div>
            )}

            {optimusTitanUnlocked ? (
              <button
                type="button"
                data-testid="open-optimus-titan-btn"
                onClick={() => {
                  hapticFeedback('ability');
                  onOpenOptimusTitan();
                }}
                className="group flex min-w-0 items-center justify-between gap-2.5 rounded-2xl border border-sky-400/60 bg-gradient-to-br from-sky-950/75 via-blue-950/70 to-amber-950/40 p-3 text-left shadow-[0_0_20px_rgba(56,189,248,0.18)] transition hover:border-amber-300/80 sm:p-3.5 cursor-pointer"
              >
                <div className="flex min-w-0 items-center gap-2.5 sm:gap-3">
                  <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl border border-sky-400/55 bg-slate-950 p-1 sm:h-12 sm:w-12">
                    <OptimusTitanSprite matrixCharged />
                  </div>
                  <div className="min-w-0">
                    <div className="flex flex-wrap items-center gap-1.5">
                      <span className="text-xs font-black text-white group-hover:text-amber-200 sm:text-sm">
                        Оптимус Прайм
                      </span>
                      <span className="rounded bg-amber-500/25 px-1.5 py-0.5 text-[9px] font-black uppercase text-amber-200 ring-1 ring-amber-400/40">
                        ТИТАН 2×2
                      </span>
                    </div>
                    <p className="mt-0.5 text-[10.5px] leading-snug text-sky-200/85 sm:text-[11px]">
                      500 HP • 3 ОД • Энерго-топор, Ионная пушка и Матрица Лидерства против всех 9 фракций и 9 боссов!
                    </p>
                  </div>
                </div>
                <span className="shrink-0 text-[11px] font-black text-sky-300 transition-transform group-hover:translate-x-0.5 sm:text-xs">
                  Играть →
                </span>
              </button>
            ) : (
              <div
                data-testid="locked-optimus-titan-card"
                className="flex min-w-0 items-center gap-3 rounded-2xl border border-dashed border-bb-border bg-bb-inset/60 p-3 opacity-80 sm:p-3.5"
              >
                <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl border border-bb-border bg-bb-card text-amber-300/70 sm:h-12 sm:w-12">
                  <Lock className="h-5 w-5" />
                </div>
                <div className="min-w-0">
                  <div className="text-xs font-black text-bb-text">
                    Оптимус Прайм (Режим Титана)
                  </div>
                  <p className="mt-0.5 text-[10.5px] leading-snug text-bb-muted">
                    Соберите все {PLATINUM_ACHIEVEMENTS_TARGET} достижений ({unlockedAchCount}/{PLATINUM_ACHIEVEMENTS_TARGET}), чтобы пробудить Титана и Корону чемпиона!
                  </p>
                </div>
              </div>
            )}
          </div>
        </section>
      )}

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

          <FactionSelector
            value={rosterFaction}
            onChange={setRosterFaction}
            variant="tabs"
            tone="accent"
            testIdPrefix="roster-tab"
            fullNames
          />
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

      {/* Studio Footer with Ineffable Interactive Logo */}
      <footer className="mt-4 flex flex-col items-center justify-center gap-1.5 border-t border-bb-border/70 py-5 text-center">
        <IneffableLogo variant="footer" testId="ineffable-logo-menu" />
        <p className="text-[10.5px] text-bb-muted">
          Board Breakers v{APP_VERSION} • Multiverse Tactical Arcade
        </p>
      </footer>
    </div>
  );
};

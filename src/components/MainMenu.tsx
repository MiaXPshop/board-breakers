import React, { useState } from 'react';
import { BOSS_CATALOG } from '../engine/characters';
import { FACTION_CATALOG, FACTION_ORDER, UNIT_CATALOG } from '../engine/factions';
import { BossId, FactionId, MatchModifiers } from '../engine/types';
import { hapticFeedback } from '../platform/device';
import { APP_VERSION } from '../stats/playerStats';
import {
  BarChart3,
  Bot,
  Cpu,
  Flame,
  Grid3X3,
  ShieldAlert,
  Skull,
  Sparkles,
  Swords,
  Users,
  Wifi,
} from 'lucide-react';
import { AudioControl } from './AudioControl';
import { ThemeControl } from './ThemeControl';
import { BossSprite } from './svg/BossIcons';
import { CharacterIcon } from './svg/CharacterIcons';

interface MainMenuProps {
  whiteFaction: FactionId;
  blackFaction: FactionId;
  modifiers: MatchModifiers;
  onChangeWhiteFaction: (faction: FactionId) => void;
  onChangeBlackFaction: (faction: FactionId) => void;
  onChangeModifiers: React.Dispatch<React.SetStateAction<MatchModifiers>>;
  onStartChess: (vsAi: boolean) => void;
  onOpenOnlineLobby: () => void;
  onOpenConstructor: () => void;
  onStartBoss: (bossId: BossId) => void;
  onOpenStats: () => void;
}

const BOSS_ORDER: BossId[] = ['eye_of_cthulhu', 'wall_of_flesh', 'sans'];

export const MainMenu: React.FC<MainMenuProps> = ({
  whiteFaction,
  blackFaction,
  modifiers,
  onChangeWhiteFaction,
  onChangeBlackFaction,
  onChangeModifiers,
  onStartChess,
  onOpenOnlineLobby,
  onOpenConstructor,
  onStartBoss,
  onOpenStats,
}) => {
  const [rosterFaction, setRosterFaction] = useState<FactionId>('crossover');
  const rosterMeta = FACTION_CATALOG[rosterFaction];
  const rosterUnits = [...rosterMeta.rosterOrder, ...rosterMeta.specialUnits.filter((u) => !rosterMeta.rosterOrder.includes(u))];

  return (
    <div className="safe-app-shell mx-auto flex w-full max-w-6xl flex-col sm:px-6 lg:px-8">
      {/* Top Bar */}
      <header className="flex items-center justify-between gap-1.5 sm:gap-2">
        <div
          data-testid="menu-version-badge"
          className="inline-flex min-w-0 items-center gap-1.5 rounded-full border border-bb-border bg-bb-card px-2.5 py-1 text-[11px] font-bold tracking-wider text-bb-accent sm:gap-2 sm:px-3 sm:text-xs"
        >
          <Cpu className="h-3.5 w-3.5 shrink-0" />
          <span className="hidden sm:inline text-bb-muted">MULTIVERSE TACTICAL ARCADE</span>
          <span className="hidden text-bb-border sm:inline">•</span>
          <span className="font-mono text-bb-text">v{APP_VERSION}</span>
        </div>

        <div className="flex shrink-0 items-center gap-1.5 sm:gap-2">
          <ThemeControl />
          <button
            type="button"
            data-testid="open-stats-btn"
            onClick={() => {
              hapticFeedback('tap');
              onOpenStats();
            }}
            className="inline-flex min-h-[38px] items-center gap-1.5 rounded-xl border border-bb-border bg-bb-card px-2.5 py-1.5 text-xs font-bold text-bb-text transition hover:border-bb-accent sm:px-3 cursor-pointer"
          >
            <BarChart3 className="h-4 w-4 shrink-0 text-bb-accent" />
            <span className="hidden min-[380px]:inline">Статистика</span>
            <span className="min-[380px]:hidden">Стат.</span>
          </button>

          <AudioControl />
        </div>
      </header>

      {/* Hero Title */}
      <section className="mt-4 text-center sm:mt-6">
        <h1 className="bb-hero-title text-3xl font-black tracking-tight sm:text-6xl">
          BOARD BREAKERS
        </h1>
        <p className="mx-auto mt-2.5 max-w-2xl text-xs leading-relaxed text-bb-muted sm:mt-3 sm:text-base">
          Кроссоверные шахматы с фракциями, активными способностями, модификаторами, конструктором
          доски и напряжёнными пошаговыми босс-файтами.
        </p>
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
                <div className="mb-1.5 text-[10px] font-black uppercase tracking-wider text-bb-muted">
                  Белые (Игрок / Хост)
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
                <div className="mb-1.5 text-[10px] font-black uppercase tracking-wider text-bb-muted">
                  Чёрные (ИИ / Соперник)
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

              <div className="flex flex-wrap items-center gap-1.5">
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
                  <Wifi className="h-3.5 w-3.5" /> WebRTC P2P v2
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

      {/* Mode 2: Boss Raid (100% preserved) */}
      <section className="mt-8">
        <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <Skull className="h-5 w-5 text-rose-400" />
            <h2 className="text-lg font-black tracking-wide text-bb-text uppercase">
              2. Босс-файт (Выбор босса)
            </h2>
          </div>
          <span className="inline-flex items-center gap-1.5 rounded-full border border-amber-400/40 bg-amber-500/10 px-3 py-0.5 text-[11px] font-bold text-amber-200">
            <ShieldAlert className="h-3.5 w-3.5" />
            Отряд из 7 героев • 2 ОД за раунд • Защищай Короля!
          </span>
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

      {/* Faction Roster Showcase */}
      <section className="mt-8 pb-6">
        <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <Sparkles className="h-4 w-4 text-bb-accent" />
            <h2 className="text-sm font-black uppercase tracking-widest text-bb-text">
              Отряды фракций
            </h2>
          </div>

          <div className="flex gap-1 rounded-xl border border-bb-border bg-bb-card p-1">
            {FACTION_ORDER.map((fid) => (
              <button
                key={fid}
                type="button"
                onClick={() => setRosterFaction(fid)}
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

        <div className="grid grid-cols-2 gap-2.5 sm:grid-cols-3 lg:grid-cols-6">
          {rosterUnits.map((uid) => {
            const def = UNIT_CATALOG[uid];
            return (
              <div
                key={uid}
                className="flex flex-col items-center rounded-xl border border-bb-border bg-bb-card p-3 text-center"
              >
                <div className="h-12 w-12">
                  <CharacterIcon
                    type={def.pieceType}
                    unitId={uid}
                    team="white"
                    showRaidCrown={Boolean(def.isKingRole)}
                  />
                </div>
                <div className="mt-2 text-xs font-black text-bb-text">{def.name}</div>
                <div className="text-[10px] font-semibold text-bb-accent">{def.chessRoleRu}</div>
                <div className="mt-1.5 flex flex-wrap justify-center gap-1">
                  {def.abilities.map((ab) => (
                    <span
                      key={ab.id}
                      className="rounded bg-bb-inset px-1.5 py-0.5 text-[9px] font-bold text-amber-300"
                    >
                      {ab.name}
                    </span>
                  ))}
                </div>
                {def.abilities[0] && (
                  <p className="mt-1 line-clamp-2 text-[10px] leading-snug text-bb-muted">
                    {def.abilities[0].shortDesc}
                  </p>
                )}
              </div>
            );
          })}
        </div>
      </section>
    </div>
  );
};

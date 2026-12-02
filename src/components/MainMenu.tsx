import React from 'react';
import { BOSS_CATALOG, CHARACTER_CATALOG } from '../engine/characters';
import { BossId, PieceType } from '../engine/types';
import { hapticFeedback } from '../platform/device';
import { APP_VERSION } from '../stats/playerStats';
import {
  BarChart3,
  Bot,
  Cpu,
  Flame,
  ShieldAlert,
  Skull,
  Sparkles,
  Swords,
  Users,
  Wifi,
} from 'lucide-react';
import { AudioControl } from './AudioControl';
import { BossSprite } from './svg/BossIcons';
import { CharacterIcon } from './svg/CharacterIcons';

interface MainMenuProps {
  onStartChess: (vsAi: boolean) => void;
  onOpenOnlineLobby: () => void;
  onStartBoss: (bossId: BossId) => void;
  onOpenStats: () => void;
}

const ROSTER_ORDER: PieceType[] = ['queen', 'king', 'knight', 'rook', 'bishop', 'pawn'];
const BOSS_ORDER: BossId[] = ['eye_of_cthulhu', 'wall_of_flesh', 'sans'];

export const MainMenu: React.FC<MainMenuProps> = ({
  onStartChess,
  onOpenOnlineLobby,
  onStartBoss,
  onOpenStats,
}) => {
  return (
    <div className="safe-app-shell mx-auto flex w-full max-w-6xl flex-col sm:px-6 lg:px-8">
      {/* Top Bar */}
      <header className="flex items-center justify-between gap-2">
        <div
          data-testid="menu-version-badge"
          className="inline-flex min-w-0 items-center gap-1.5 rounded-full border border-cyan-500/35 bg-cyan-500/10 px-2.5 py-1 text-[11px] font-bold tracking-wider text-cyan-300 sm:gap-2 sm:px-3 sm:text-xs"
        >
          <Cpu className="h-3.5 w-3.5 shrink-0" />
          <span className="hidden sm:inline">MULTIVERSE TACTICAL ARCADE</span>
          <span className="hidden text-cyan-500/60 sm:inline">•</span>
          <span className="font-mono text-cyan-200">v{APP_VERSION}</span>
        </div>

        <div className="flex shrink-0 items-center gap-1.5 sm:gap-2">
          <button
            type="button"
            data-testid="open-stats-btn"
            onClick={() => {
              hapticFeedback('tap');
              onOpenStats();
            }}
            className="inline-flex min-h-[38px] items-center gap-1.5 rounded-xl border border-slate-700 bg-obsidian-900/90 px-2.5 py-1.5 text-xs font-bold text-slate-200 transition hover:border-cyan-400/60 hover:text-cyan-200 sm:px-3 cursor-pointer"
          >
            <BarChart3 className="h-4 w-4 shrink-0 text-fuchsia-400" />
            <span>Статистика</span>
          </button>

          <AudioControl />
        </div>
      </header>

      {/* Hero Title */}
      <section className="mt-4 text-center sm:mt-6">
        <h1 className="bg-gradient-to-r from-cyan-300 via-white to-fuchsia-400 bg-clip-text text-3xl font-black tracking-tight text-transparent sm:text-6xl drop-shadow-[0_0_28px_rgba(34,211,238,0.3)]">
          BOARD BREAKERS
        </h1>
        <p className="mx-auto mt-2.5 max-w-2xl text-xs leading-relaxed text-slate-300 sm:mt-3 sm:text-base">
          Кроссоверные шахматы с активными способностями героев мультивселенной и напряжённые пошаговые
          босс-файты с фазами и красными телеграфами атак.
        </p>
      </section>

      {/* Mode 1: Crossover Chess */}
      <section className="mt-6 sm:mt-8">
        <div className="mb-3 flex items-center gap-2">
          <Swords className="h-5 w-5 text-cyan-400" />
          <h2 className="text-base font-black tracking-wide text-white uppercase sm:text-lg">
            1. Кроссовер-шахматы
          </h2>
        </div>

        <div className="grid gap-3 sm:gap-4 md:grid-cols-3">
          <button
            type="button"
            onClick={() => onStartChess(true)}
            className="group relative flex flex-col justify-between overflow-hidden rounded-2xl border border-cyan-500/40 bg-gradient-to-br from-cyan-950/40 via-obsidian-900 to-obsidian-950 p-4 text-left transition active:scale-[0.99] hover:-translate-y-0.5 hover:border-cyan-400 hover:shadow-[0_0_32px_rgba(34,211,238,0.22)] sm:p-5 cursor-pointer"
          >
            <div className="flex items-start justify-between gap-3">
              <div>
                <span className="inline-flex items-center gap-1.5 rounded-full bg-cyan-500/20 px-2.5 py-0.5 text-[11px] font-bold text-cyan-300">
                  <Bot className="h-3.5 w-3.5" /> Одиночная игра
                </span>
                <h3 className="mt-2 text-xl font-black text-white group-hover:text-cyan-200">
                  Игрок против ИИ
                </h3>
                <p className="mt-1 text-xs leading-relaxed text-slate-300">
                  Классическая доска 8×8, но каждая фигура — герой со способностью. Умный ИИ тоже использует лазер, удушье, гарпун и обсидиан!
                </p>
              </div>
              <div className="h-14 w-14 shrink-0">
                <CharacterIcon type="queen" team="white" />
              </div>
            </div>
            <div className="mt-4 flex items-center justify-between text-xs font-bold text-cyan-300">
              <span>Уничтожьте вражеского Короля</span>
              <span className="transition-transform group-hover:translate-x-1">Играть →</span>
            </div>
          </button>

          <button
            type="button"
            onClick={() => onStartChess(false)}
            className="group relative flex flex-col justify-between overflow-hidden rounded-2xl border border-fuchsia-500/40 bg-gradient-to-br from-fuchsia-950/35 via-obsidian-900 to-obsidian-950 p-4 text-left transition active:scale-[0.99] hover:-translate-y-0.5 hover:border-fuchsia-400 hover:shadow-[0_0_32px_rgba(244,63,142,0.22)] sm:p-5 cursor-pointer"
          >
            <div className="flex items-start justify-between gap-3">
              <div>
                <span className="inline-flex items-center gap-1.5 rounded-full bg-fuchsia-500/20 px-2.5 py-0.5 text-[11px] font-bold text-fuchsia-300">
                  <Users className="h-3.5 w-3.5" /> На одном экране
                </span>
                <h3 className="mt-2 text-xl font-black text-white group-hover:text-fuchsia-200">
                  2 Игрока (PvP)
                </h3>
                <p className="mt-1 text-xs leading-relaxed text-slate-300">
                  Локальная дуэль Белых (Неон-Циан) против Чёрных (Неон-Алые). Комбинируйте Сандевистан, гарпун и ловушки из обсидиана!
                </p>
              </div>
              <div className="h-14 w-14 shrink-0">
                <CharacterIcon type="pawn" team="black" />
              </div>
            </div>
            <div className="mt-4 flex items-center justify-between text-xs font-bold text-fuchsia-300">
              <span>Поочерёдные ходы локально</span>
              <span className="transition-transform group-hover:translate-x-1">Играть →</span>
            </div>
          </button>

          <button
            type="button"
            data-testid="open-online-p2p"
            onClick={onOpenOnlineLobby}
            className="group relative flex flex-col justify-between overflow-hidden rounded-2xl border border-emerald-400/40 bg-gradient-to-br from-emerald-950/35 via-obsidian-900 to-obsidian-950 p-4 text-left transition active:scale-[0.99] hover:-translate-y-0.5 hover:border-emerald-400 hover:shadow-[0_0_32px_rgba(16,185,129,0.22)] sm:p-5 cursor-pointer"
          >
            <div className="flex items-start justify-between gap-3">
              <div>
                <span className="inline-flex items-center gap-1.5 rounded-full bg-emerald-500/20 px-2.5 py-0.5 text-[11px] font-bold text-emerald-300">
                  <Wifi className="h-3.5 w-3.5" /> WebRTC P2P
                </span>
                <h3 className="mt-2 text-xl font-black text-white group-hover:text-emerald-200">
                  Онлайн по коду (P2P)
                </h3>
                <p className="mt-1 text-xs leading-relaxed text-slate-300">
                  Дуэль с другом по короткому коду или ссылке без сервера. Автопереворот доски, синхронные VFX и реванш со сменой цветов!
                </p>
              </div>
              <div className="h-14 w-14 shrink-0">
                <CharacterIcon type="knight" team="white" />
              </div>
            </div>
            <div className="mt-4 flex items-center justify-between text-xs font-bold text-emerald-300">
              <span>Создать или войти по коду</span>
              <span className="transition-transform group-hover:translate-x-1">Лобби →</span>
            </div>
          </button>
        </div>
      </section>

      {/* Mode 2: Boss Raid */}
      <section className="mt-8">
        <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <Skull className="h-5 w-5 text-rose-400" />
            <h2 className="text-lg font-black tracking-wide text-white uppercase">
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
                className="group flex flex-col justify-between rounded-2xl border border-rose-500/35 bg-gradient-to-b from-obsidian-900 to-obsidian-950 p-4 text-left transition hover:-translate-y-1 hover:border-rose-400 hover:shadow-[0_0_32px_rgba(239,68,68,0.24)] cursor-pointer"
              >
                <div>
                  <div className="flex items-center gap-3">
                    <div className="h-16 w-16 shrink-0 rounded-xl border border-slate-700/80 bg-slate-950 p-1.5 shadow-inner">
                      <BossSprite bossId={bossId} phase={1} compact />
                    </div>
                    <div>
                      <span className="text-[10px] font-bold uppercase tracking-wider text-rose-400">
                        {boss.universe} • {boss.difficulty}
                      </span>
                      <h3 className="text-lg font-black text-white group-hover:text-rose-200">
                        {boss.name}
                      </h3>
                      <div className="mt-0.5 flex flex-wrap gap-1.5 text-[10px] font-bold">
                        <span className="rounded bg-slate-800 px-1.5 py-0.5 text-slate-200">
                          {boss.sizeLabel}
                        </span>
                        <span className="rounded bg-rose-500/20 px-1.5 py-0.5 text-rose-300">
                          {boss.hpLabel}
                        </span>
                      </div>
                    </div>
                  </div>

                  <p className="mt-3 text-xs leading-relaxed text-slate-300">{boss.summary}</p>
                  <ul className="mt-2.5 space-y-1 text-[11px] text-slate-400">
                    {boss.mechanics.map((m, idx) => (
                      <li key={idx} className="flex items-start gap-1.5">
                        <Flame className="mt-0.5 h-3 w-3 shrink-0 text-rose-400" />
                        <span>{m}</span>
                      </li>
                    ))}
                  </ul>
                </div>

                <div className="mt-4 flex items-center justify-between border-t border-slate-800/80 pt-3 text-xs font-black text-rose-300">
                  <span>В БОЙ ПРОТИВ БОССА</span>
                  <span className="transition-transform group-hover:translate-x-1">Начать →</span>
                </div>
              </button>
            );
          })}
        </div>
      </section>

      {/* Hero Roster Showcase */}
      <section className="mt-8 pb-6">
        <div className="mb-3 flex items-center gap-2">
          <Sparkles className="h-4 w-4 text-amber-400" />
          <h2 className="text-sm font-black uppercase tracking-widest text-slate-300">
            Отряд кроссовер-героев
          </h2>
        </div>

        <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-6">
          {ROSTER_ORDER.map((type) => {
            const def = CHARACTER_CATALOG[type];
            const primary = def.abilities[0];
            return (
              <div
                key={type}
                className="flex flex-col items-center rounded-xl border border-slate-800/90 bg-obsidian-900/75 p-3 text-center"
              >
                <div className="h-12 w-12">
                  <CharacterIcon type={type} team="white" showRaidCrown={type === 'king'} />
                </div>
                <div className="mt-2 text-xs font-black text-white">{def.name}</div>
                <div className="text-[10px] font-semibold text-cyan-300">{def.chessRoleRu}</div>
                <div className="mt-1.5 flex flex-wrap justify-center gap-1">
                  {def.abilities.map((ab) => (
                    <span
                      key={ab.id}
                      className="rounded bg-slate-950/90 px-1.5 py-0.5 text-[9.5px] font-bold text-amber-300"
                    >
                      {ab.name}
                    </span>
                  ))}
                </div>
                <p className="mt-1 text-[10px] leading-snug text-slate-400">
                  {def.abilities.length > 1
                    ? 'Пассивка «Неубиваемый» + телепорт на 2 клетки и удар клинком без перемещения.'
                    : primary.shortDesc}
                </p>
              </div>
            );
          })}
        </div>
      </section>
    </div>
  );
};

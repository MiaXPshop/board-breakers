import React, { useState } from 'react';
import { GameState, Team } from '../engine/types';
import { hapticFeedback } from '../platform/device';
import {
  ArrowLeftRight,
  Check,
  Home,
  Loader2,
  RotateCcw,
  Skull,
  Trophy,
  X,
} from 'lucide-react';

export interface OnlineRematchProps {
  localTeam: Team;
  peerConnected: boolean;
  rematchStatus: 'idle' | 'offered_by_me' | 'offered_by_peer' | 'declined';
  peerOfferSwapColors: boolean;
  onOfferRematch: (swapColors: boolean) => void;
  onAcceptRematch: () => void;
  onDeclineRematch: () => void;
}

interface GameOverModalProps {
  state: GameState;
  online?: OnlineRematchProps | null;
  onRematch: () => void;
  onBackToMenu: () => void;
}

export const GameOverModal: React.FC<GameOverModalProps> = ({
  state,
  online = null,
  onRematch,
  onBackToMenu,
}) => {
  const [swapColors, setSwapColors] = useState(true);

  if (!state.winner) return null;

  const isOnline = state.mode === 'chess_online' && Boolean(online);

  const isPlayerVictory = isOnline && online
    ? state.winner === online.localTeam
    : state.mode === 'boss_raid'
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

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/80 p-3 backdrop-blur-sm sm:p-4">
      <div
        className={`arcade-scroll max-h-[calc(100dvh-1.5rem)] w-full max-w-md overflow-y-auto rounded-3xl border-2 bg-obsidian-900 p-5 text-center shadow-2xl sm:p-6 ${
          isPlayerVictory
            ? 'border-emerald-400/70 shadow-[0_0_50px_rgba(16,185,129,0.28)]'
            : 'border-rose-500/70 shadow-[0_0_50px_rgba(244,63,94,0.3)]'
        }`}
      >
        <div
          className={`mx-auto flex h-16 w-16 items-center justify-center rounded-2xl ${
            isPlayerVictory
              ? 'bg-emerald-500/20 text-emerald-300 ring-2 ring-emerald-400/50'
              : 'bg-rose-500/20 text-rose-400 ring-2 ring-rose-500/50'
          }`}
        >
          {isPlayerVictory ? <Trophy className="h-9 w-9" /> : <Skull className="h-9 w-9" />}
        </div>

        <h2
          className={`mt-4 text-3xl font-black tracking-wide ${
            isPlayerVictory ? 'text-emerald-300' : 'text-rose-400'
          }`}
        >
          {title}
        </h2>
        <p className="mt-2 text-sm text-slate-300">{state.winReason}</p>

        {/* Battle summary stats */}
        <div className="mt-5 grid grid-cols-3 gap-2 rounded-2xl border border-slate-800 bg-slate-950/80 p-3 text-center">
          <div>
            <div className="text-lg font-black text-cyan-300">{state.stats.turns}</div>
            <div className="text-[10px] uppercase text-slate-400">Ходов</div>
          </div>
          <div>
            <div className="text-lg font-black text-amber-300">{state.stats.abilitiesUsed}</div>
            <div className="text-[10px] uppercase text-slate-400">Способностей</div>
          </div>
          <div>
            <div className="text-lg font-black text-rose-300">
              {state.mode === 'boss_raid' ? state.stats.damageDealt : state.stats.enemiesDefeated}
            </div>
            <div className="text-[10px] uppercase text-slate-400">
              {state.mode === 'boss_raid' ? 'Урона боссу' : 'Сбито фигур'}
            </div>
          </div>
        </div>

        {/* Online Synchronous Rematch UI */}
        {isOnline && online ? (
          <div className="mt-5 space-y-3">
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
          <div className="mt-6 flex gap-3">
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
      </div>
    </div>
  );
};

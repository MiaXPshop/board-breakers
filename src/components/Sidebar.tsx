import React, { useState } from 'react';
import { getAbilityAvailability } from '../engine/abilities';
import {
  getAbilityCooldown,
  getActiveAbilities,
  getPieceDef,
} from '../engine/characters';
import { hasAnyLegalAction } from '../engine/gameReducer';
import { AbilityId, GameState, Piece, Team } from '../engine/types';
import { P2PConnectionStatus } from '../network/p2p';
import { PeerRole } from '../network/protocol';
import { shareOrCopy } from '../platform/device';
import {
  AlertTriangle,
  Check,
  ChevronDown,
  ChevronUp,
  Copy,
  Crown,
  HelpCircle,
  Loader2,
  Shield,
  SkipForward,
  Sparkles,
  Swords,
  Wifi,
  WifiOff,
  Zap,
} from 'lucide-react';
import { BossSprite } from './svg/BossIcons';
import { CharacterIcon } from './svg/CharacterIcons';

export interface OnlineHudInfo {
  role: PeerRole;
  localTeam: Team;
  roomCode: string;
  status: P2PConnectionStatus;
  isMyTurn: boolean;
  isActionPending: boolean;
}

interface SidebarProps {
  state: GameState;
  selectedPiece: Piece | null;
  activeAbilityId: AbilityId | null;
  aiThinking: boolean;
  onlineInfo?: OnlineHudInfo | null;
  onSelectAbility: (abilityId: AbilityId) => void;
  onEndTurn: () => void;
}

const LOG_TONE_CLASSES: Record<GameState['log'][number]['tone'], string> = {
  info: 'border-slate-700/70 text-slate-300',
  ability: 'border-fuchsia-500/50 text-fuchsia-200 bg-fuchsia-950/20',
  damage: 'border-amber-500/50 text-amber-200 bg-amber-950/20',
  boss: 'border-rose-500/60 text-rose-200 bg-rose-950/25',
  warning: 'border-orange-500/70 text-orange-200 bg-orange-950/30',
  victory: 'border-emerald-400/70 text-emerald-200 bg-emerald-950/30 font-semibold',
  defeat: 'border-red-500/80 text-red-200 bg-red-950/35 font-semibold',
};

export const Sidebar: React.FC<SidebarProps> = ({
  state,
  selectedPiece,
  activeAbilityId,
  aiThinking,
  onlineInfo = null,
  onSelectAbility,
  onEndTurn,
}) => {
  const [guideOpen, setGuideOpen] = useState(false);
  const [copiedCode, setCopiedCode] = useState(false);
  const isBossMode = state.mode === 'boss_raid';
  const isOnlineMode = state.mode === 'chess_online' && Boolean(onlineInfo);
  const kingInRaid = isBossMode
    ? state.pieces.find((p) => p.type === 'king')
    : undefined;

  const selectedDef = selectedPiece ? getPieceDef(selectedPiece) : null;
  const activeAbilitiesForPiece = selectedPiece ? getActiveAbilities(selectedPiece) : [];

  const onlineInputLocked = Boolean(
    onlineInfo && (!onlineInfo.isMyTurn || onlineInfo.isActionPending || onlineInfo.status !== 'connected')
  );

  const noLegalActions = !isBossMode && !state.winner && !hasAnyLegalAction(state, state.activeTeam);

  const canEndTurn =
    !state.winner &&
    !aiThinking &&
    !onlineInputLocked &&
    (isBossMode || Boolean(state.lockedPieceId) || noLegalActions);

  const handleCopyRoomCode = async () => {
    if (!onlineInfo?.roomCode) return;
    const res = await shareOrCopy({ text: onlineInfo.roomCode }, { preferNativeShare: false });
    if (res === 'copied') {
      setCopiedCode(true);
      window.setTimeout(() => setCopiedCode(false), 1800);
    }
  };

  return (
    <aside className="hidden w-full shrink-0 flex-col gap-3 lg:flex lg:w-[370px] xl:w-[395px]">
      {/* Turn / Action Points Banner */}
      <div className="rounded-2xl border border-slate-800 bg-obsidian-900/90 p-3.5 shadow-lg">
        <div className="flex items-center justify-between gap-2">
          <div>
            <div className="text-[11px] font-bold uppercase tracking-widest text-slate-400">
              Ход {state.turnNumber} •{' '}
              {state.mode === 'chess_ai'
                ? 'Кроссовер vs ИИ'
                : state.mode === 'chess_online'
                  ? 'Онлайн P2P'
                  : state.mode === 'chess_pvp'
                    ? 'Кроссовер (2 игрока)'
                    : 'Босс-файт'}
            </div>
            <div className="mt-0.5 flex items-center gap-2 text-base font-black text-white">
              {isBossMode ? (
                <>
                  <span className="text-cyan-300">Ход отряда</span>
                  <span className="rounded-full bg-cyan-500/20 px-2.5 py-0.5 text-xs font-black text-cyan-200 ring-1 ring-cyan-400/50">
                    ОД: {state.actionPoints}/{state.maxActionPoints}
                  </span>
                </>
              ) : isOnlineMode && onlineInfo ? (
                <>
                  <span
                    className={`h-3 w-3 rounded-full ${
                      onlineInfo.isMyTurn
                        ? 'bg-emerald-400 shadow-[0_0_10px_#34d399]'
                        : 'bg-amber-400 shadow-[0_0_8px_#fbbf24]'
                    }`}
                  />
                  <span className={onlineInfo.isMyTurn ? 'text-emerald-300' : 'text-amber-200'}>
                    {onlineInfo.isActionPending
                      ? 'Отправка хода...'
                      : onlineInfo.isMyTurn
                        ? 'Ваш ход'
                        : 'Ход соперника'}
                  </span>
                </>
              ) : (
                <>
                  <span
                    className={`h-3 w-3 rounded-full ${
                      state.activeTeam === 'white'
                        ? 'bg-cyan-400 shadow-[0_0_10px_#22d3ee]'
                        : 'bg-rose-500 shadow-[0_0_10px_#f43f5e]'
                    }`}
                  />
                  <span>
                    {aiThinking
                      ? 'ИИ обдумывает ход...'
                      : state.activeTeam === 'white'
                        ? 'Ход Белых (Циан)'
                        : 'Ход Чёрных (Алые)'}
                  </span>
                </>
              )}
            </div>
          </div>

          {canEndTurn && (
            <button
              type="button"
              onClick={onEndTurn}
              className="inline-flex items-center gap-1.5 rounded-xl border border-cyan-400/40 bg-cyan-500/15 px-3 py-2 text-xs font-bold text-cyan-200 transition hover:bg-cyan-500/30 active:scale-95 cursor-pointer"
            >
              <SkipForward className="h-3.5 w-3.5" />
              {noLegalActions ? 'Пропустить ход' : 'Завершить ход'}
            </button>
          )}
        </div>

        {/* Online P2P connection status & room code strip */}
        {isOnlineMode && onlineInfo && (
          <div className="mt-2.5 flex flex-wrap items-center justify-between gap-2 rounded-xl border border-slate-700/80 bg-slate-950/80 px-3 py-2 text-[11px]">
            <div className="flex items-center gap-2">
              {onlineInfo.status === 'connected' ? (
                <span className="inline-flex items-center gap-1 font-bold text-emerald-300">
                  <Wifi className="h-3.5 w-3.5" /> P2P Подключено
                </span>
              ) : (
                <span className="inline-flex items-center gap-1 font-bold text-rose-400">
                  <WifiOff className="h-3.5 w-3.5" /> Отключено
                </span>
              )}
              <span className="text-slate-600">•</span>
              <span className="font-semibold text-slate-300">
                Вы:{' '}
                <strong
                  className={
                    onlineInfo.localTeam === 'white' ? 'text-cyan-300' : 'text-rose-300'
                  }
                >
                  {onlineInfo.localTeam === 'white' ? 'Белые' : 'Чёрные'}
                </strong>{' '}
                ({onlineInfo.role === 'host' ? 'Хост' : 'Гость'})
              </span>
            </div>

            <button
              type="button"
              onClick={handleCopyRoomCode}
              title="Скопировать код комнаты"
              className="inline-flex items-center gap-1 rounded-lg border border-slate-700 bg-slate-900 px-2 py-0.5 font-mono text-[11px] font-bold text-cyan-200 transition hover:border-cyan-400/60 cursor-pointer"
            >
              {copiedCode ? (
                <Check className="h-3 w-3 text-emerald-300" />
              ) : (
                <Copy className="h-3 w-3 text-slate-400" />
              )}
              {onlineInfo.roomCode}
            </button>
          </div>
        )}

        {isOnlineMode && onlineInfo?.isActionPending && (
          <div className="mt-2 flex items-center gap-2 rounded-xl border border-cyan-500/40 bg-cyan-950/40 px-3 py-1.5 text-[11px] font-semibold text-cyan-200">
            <Loader2 className="h-3.5 w-3.5 animate-spin text-cyan-300" />
            Ожидаем подтверждение хода от Хоста...
          </div>
        )}

        {/* Active v1.2.0 Match Modifiers & Random Event Countdown */}
        {!isBossMode &&
          (state.modifiers.twoLives ||
            state.modifiers.madnessRules ||
            state.modifiers.randomEvents !== 'off' ||
            state.fogTurns > 0 ||
            state.boardSize !== 8) && (
            <div
              data-testid="sidebar-modifiers-strip"
              className="mt-2.5 flex flex-wrap items-center gap-1.5 text-[10px] font-bold"
            >
              {state.boardSize !== 8 && (
                <span className="rounded-md bg-slate-800/90 px-2 py-0.5 text-slate-200 ring-1 ring-slate-700">
                  {state.boardSize}×{state.boardSize}
                </span>
              )}
              {state.modifiers.twoLives && (
                <span className="rounded-md bg-rose-500/15 px-2 py-0.5 text-rose-200 ring-1 ring-rose-400/35">
                  ♥ 2 жизни
                </span>
              )}
              {state.modifiers.madnessRules && (
                <span className="rounded-md bg-red-500/15 px-2 py-0.5 text-red-200 ring-1 ring-red-400/35">
                  🩸 Маднесс
                </span>
              )}
              {state.modifiers.randomEvents !== 'off' && (
                <span className="rounded-md bg-amber-500/15 px-2 py-0.5 text-amber-200 ring-1 ring-amber-400/35">
                  ⚡ Событие: {Math.max(1, state.turnsUntilNextEvent)}х
                </span>
              )}
              {state.fogTurns > 0 && (
                <span className="rounded-md bg-indigo-500/20 px-2 py-0.5 text-indigo-200 ring-1 ring-indigo-400/40">
                  🌫 Туман ({state.fogTurns}х)
                </span>
              )}
            </div>
          )}

        {/* Sandevistan active status pill */}
        {state.lockedPieceId && (
          <div className="mt-2.5 flex items-center gap-2 rounded-xl border border-lime-400/50 bg-lime-500/15 px-3 py-1.5 text-xs font-bold text-lime-200">
            <Zap className="h-4 w-4 text-lime-300" />
            <span>
              САНДЕВИСТАН АКТИВЕН! Совершите ускоренные действия Дэвидом Мартинесом.
            </span>
          </div>
        )}

        {/* CHECK warning in Crossover Chess */}
        {!isBossMode && state.inCheckTeam && !state.winner && (
          <div className="mt-2.5 flex items-center gap-2 rounded-xl border border-rose-500/60 bg-rose-500/20 px-3 py-1.5 text-xs font-black text-rose-200">
            <AlertTriangle className="h-4 w-4 text-rose-400" />
            <span>
              ШАХ! Король ({state.inCheckTeam === 'white' ? 'Белых' : 'Чёрных'}) под боем!
            </span>
          </div>
        )}

        {/* "Защищай Короля!" HUD strip in Boss Raid */}
        {isBossMode && kingInRaid && (
          <div className="mt-2.5 flex items-center justify-between gap-2 rounded-xl border border-amber-400/45 bg-amber-500/10 px-3 py-2">
            <div className="flex items-center gap-2">
              <Crown className="h-4 w-4 shrink-0 fill-amber-400 text-amber-300" />
              <div>
                <div className="text-xs font-black text-amber-200">Защищай Короля!</div>
                <div className="text-[11px] text-amber-100/80">
                  Майкл Майерс: {kingInRaid.hp}/{kingInRaid.maxHp} HP •{' '}
                  {kingInRaid.passiveUsed ? 'Неубиваемый потрачен' : 'Неубиваемый готов'}
                </div>
              </div>
            </div>
            <div className="h-2 w-16 overflow-hidden rounded-full bg-slate-950 ring-1 ring-amber-400/40">
              <div
                className="h-full bg-amber-400 transition-all"
                style={{ width: `${(kingInRaid.hp / kingInRaid.maxHp) * 100}%` }}
              />
            </div>
          </div>
        )}
      </div>

      {/* Boss Status & Intent Panel (Boss Raid only) */}
      {isBossMode && state.boss && (
        <div className="rounded-2xl border border-rose-500/45 bg-gradient-to-br from-rose-950/45 via-obsidian-900 to-obsidian-950 p-3.5 shadow-[0_0_25px_rgba(244,63,94,0.12)]">
          <div className="flex items-center gap-3">
            <div className="h-14 w-14 shrink-0 overflow-hidden rounded-xl border border-rose-500/50 bg-slate-950/90 p-1">
              <BossSprite bossId={state.boss.id} phase={state.boss.phase} compact />
            </div>
            <div className="min-w-0 flex-1">
              <div className="flex items-center justify-between gap-2">
                <h2 className="truncate text-base font-black text-white">{state.boss.name}</h2>
                <span
                  className={`rounded-full px-2 py-0.5 text-[10px] font-black uppercase tracking-wider ${
                    state.boss.phase === 2
                      ? 'bg-rose-600 text-white shadow-[0_0_12px_#ef4444]'
                      : 'bg-slate-800 text-rose-300 ring-1 ring-rose-500/40'
                  }`}
                >
                  Фаза {state.boss.phase}
                </span>
              </div>
              <div className="text-[11px] text-slate-400">{state.boss.subtitle}</div>

              {/* Boss HP Bar or Sans Dodge Pips */}
              {state.boss.id === 'sans' ? (
                <div className="mt-2">
                  <div className="mb-1 flex items-center justify-between text-[11px] font-bold">
                    <span className="text-cyan-300">Заряды Уворота</span>
                    <span className="text-white">
                      {state.boss.dodgeCharges} / {state.boss.maxDodgeCharges} • 1 HP
                    </span>
                  </div>
                  <div className="flex gap-1.5">
                    {Array.from({ length: state.boss.maxDodgeCharges }).map((_, i) => (
                      <div
                        key={i}
                        className={`h-2.5 flex-1 rounded-full transition-all ${
                          i < state.boss!.dodgeCharges
                            ? 'bg-cyan-400 shadow-[0_0_8px_#22d3ee]'
                            : 'bg-slate-800 ring-1 ring-slate-700'
                        }`}
                      />
                    ))}
                  </div>
                </div>
              ) : (
                <div className="mt-2">
                  <div className="mb-1 flex items-center justify-between text-[11px] font-bold">
                    <span className="text-rose-300">HP Босса</span>
                    <span className="text-white">
                      {state.boss.hp} / {state.boss.maxHp}
                    </span>
                  </div>
                  <div className="relative h-3 w-full overflow-hidden rounded-full bg-slate-950 ring-1 ring-rose-500/40">
                    <div
                      className={`h-full transition-all duration-300 ${
                        state.boss.phase === 2
                          ? 'bg-gradient-to-r from-red-600 to-orange-500'
                          : 'bg-gradient-to-r from-rose-600 to-pink-500'
                      }`}
                      style={{ width: `${(state.boss.hp / state.boss.maxHp) * 100}%` }}
                    />
                    {/* 50% Phase 2 threshold tick for Eye of Cthulhu */}
                    {state.boss.id === 'eye_of_cthulhu' && (
                      <div
                        className="absolute top-0 bottom-0 left-1/2 w-0.5 bg-amber-300/90"
                        title="Порог 2-й фазы (50% HP)"
                      />
                    )}
                  </div>
                </div>
              )}
            </div>
          </div>

          {/* Wall of Flesh advance counter */}
          {state.boss.id === 'wall_of_flesh' && (
            <div className="mt-2.5 flex items-center justify-between rounded-lg bg-orange-950/40 px-2.5 py-1.5 text-xs ring-1 ring-orange-500/40">
              <span className="text-orange-200">Ряд Стены: {state.boss.pos.row + 1} / 8</span>
              <span className="font-black text-orange-300">
                {state.boss.turnsUntilAdvance <= 1
                  ? 'СДВИГ ВНИЗ В ЭТОТ ХОД!'
                  : `Сдвиг через: ${state.boss.turnsUntilAdvance} хода`}
              </span>
            </div>
          )}

          {/* Next Boss Action Preview */}
          <div className="mt-2.5 rounded-xl border border-rose-500/35 bg-slate-950/75 px-3 py-2">
            <div className="flex items-center gap-1.5 text-[10px] font-black uppercase tracking-wider text-rose-400">
              <AlertTriangle className="h-3.5 w-3.5" />
              Следующее действие босса
            </div>
            <p className="mt-0.5 text-xs leading-snug text-rose-100">{state.boss.nextIntentText}</p>
          </div>
        </div>
      )}

      {/* Selected Piece Inspector + All Abilities */}
      <div className="rounded-2xl border border-slate-800 bg-obsidian-900/90 p-3.5 shadow-lg">
        {selectedPiece && selectedDef ? (
          <div>
            <div className="flex items-center gap-3">
              <div className="relative h-14 w-14 shrink-0">
                <CharacterIcon
                  type={selectedPiece.type}
                  unitId={selectedPiece.unitId}
                  trickyPhase={selectedPiece.trickyPhase}
                  team={selectedPiece.team}
                  showRaidCrown={isBossMode && selectedPiece.type === 'king'}
                />
                {isBossMode && selectedPiece.type === 'king' && (
                  <div className="absolute -top-1.5 -right-1 rounded-full bg-amber-400 p-0.5 text-slate-950 shadow-[0_0_10px_#fbbf24]">
                    <Crown className="h-3.5 w-3.5 fill-slate-950" />
                  </div>
                )}
              </div>
              <div className="min-w-0 flex-1">
                <div className="flex flex-wrap items-center gap-1.5">
                  <h3 className="text-base font-black text-white">{selectedDef.name}</h3>
                  <span className="rounded bg-slate-800 px-1.5 py-0.5 text-[11px] font-bold text-cyan-300">
                    {selectedDef.chessRoleRu}
                  </span>
                  {isBossMode && selectedPiece.type === 'king' && (
                    <span className="rounded bg-amber-500/20 px-1.5 py-0.5 text-[10px] font-black text-amber-300 ring-1 ring-amber-400/40">
                      КОРОЛЬ
                    </span>
                  )}
                </div>
                <div className="text-[11px] text-slate-400">{selectedDef.universe}</div>

                {isBossMode && (
                  <div className="mt-1 flex items-center gap-3 text-xs font-bold">
                    <span className="inline-flex items-center gap-1 text-emerald-300">
                      <Shield className="h-3.5 w-3.5" /> {selectedPiece.hp}/{selectedPiece.maxHp} HP
                    </span>
                    <span className="inline-flex items-center gap-1 text-rose-300">
                      <Swords className="h-3.5 w-3.5" /> {selectedPiece.attack} АТК
                    </span>
                  </div>
                )}
              </div>
            </div>

            {/* Abilities list (supports passive + multiple independent active abilities!) */}
            <div className="mt-3 space-y-2.5">
              {selectedDef.abilities.map((ab) => {
                const cd = getAbilityCooldown(selectedPiece, ab.id);
                const avail = getAbilityAvailability(state, selectedPiece, ab.id);
                const isTargetingThis = activeAbilityId === ab.id;
                const activeSlotIdx = activeAbilitiesForPiece.findIndex((a) => a.id === ab.id);
                const hotkey = activeSlotIdx === 0 ? 'Q' : activeSlotIdx === 1 ? 'E' : null;

                const readyGradient =
                  ab.id === 'sandevistan'
                    ? 'bg-gradient-to-r from-lime-400 via-cyan-400 to-amber-300 text-slate-950 shadow-[0_0_18px_rgba(34,211,238,0.4)] hover:brightness-110 active:scale-[0.98]'
                    : ab.id === 'shadow_step'
                      ? 'bg-gradient-to-r from-indigo-600 via-violet-600 to-purple-500 text-white shadow-[0_0_18px_rgba(139,92,246,0.4)] hover:brightness-110 active:scale-[0.98]'
                      : ab.id === 'silent_slash'
                        ? 'bg-gradient-to-r from-rose-600 to-red-500 text-white shadow-[0_0_18px_rgba(239,68,68,0.4)] hover:brightness-110 active:scale-[0.98]'
                        : 'bg-gradient-to-r from-fuchsia-600 to-amber-500 text-white shadow-[0_0_18px_rgba(217,70,239,0.4)] hover:brightness-110 active:scale-[0.98]';

                return (
                  <div
                    key={ab.id}
                    className={`rounded-xl border p-2.5 transition-colors ${
                      isTargetingThis
                        ? 'border-amber-400/70 bg-amber-950/25'
                        : 'border-slate-700/80 bg-slate-950/75'
                    }`}
                  >
                    <div className="flex items-center justify-between gap-2">
                      <div className="flex items-center gap-1.5 text-xs font-black text-amber-300">
                        {ab.id === 'sandevistan' ? (
                          <Zap className="h-3.5 w-3.5 text-lime-300" />
                        ) : (
                          <Sparkles className="h-3.5 w-3.5" />
                        )}
                        {ab.name}
                      </div>
                      <span
                        className={`rounded-full px-2 py-0.5 text-[10px] font-bold ${
                          ab.type === 'passive'
                            ? selectedPiece.passiveUsed
                              ? 'bg-slate-800 text-slate-400'
                              : 'bg-amber-500/20 text-amber-300'
                            : cd > 0
                              ? 'bg-rose-500/20 text-rose-300'
                              : 'bg-emerald-500/20 text-emerald-300'
                        }`}
                      >
                        {ab.type === 'passive'
                          ? selectedPiece.passiveUsed
                            ? 'Потрачена'
                            : 'Пассивка'
                          : cd > 0
                            ? `КД: ${cd} ход.`
                            : `Готова (КД ${ab.cooldown})`}
                      </span>
                    </div>
                    <p className="mt-1 text-[11px] leading-relaxed text-slate-300">
                      {isBossMode ? ab.bossDesc : ab.chessDesc}
                    </p>

                    {ab.type === 'active' && (
                      <>
                        <button
                          type="button"
                          data-testid={`ability-btn-${ab.id}`}
                          disabled={onlineInputLocked || (!avail.canUse && !isTargetingThis)}
                          onClick={() => onSelectAbility(ab.id)}
                          className={`mt-2.5 flex w-full items-center justify-center gap-2 rounded-xl px-3 py-2 text-xs font-black uppercase tracking-wider transition cursor-pointer ${
                            isTargetingThis && !onlineInputLocked
                              ? 'border border-amber-400 bg-amber-500/25 text-amber-200 shadow-[0_0_16px_rgba(251,191,36,0.35)] hover:bg-amber-500/35'
                              : avail.canUse && !onlineInputLocked
                                ? readyGradient
                                : 'cursor-not-allowed border border-slate-700/80 bg-slate-900/90 text-slate-300/65'
                          }`}
                        >
                          {ab.id === 'sandevistan' ? (
                            <Zap className="h-4 w-4" />
                          ) : (
                            <Sparkles className="h-4 w-4" />
                          )}
                          {isTargetingThis
                            ? 'Отменить выбор цели (Esc)'
                            : ab.id === 'sandevistan'
                              ? `Активировать Сандевистан${hotkey ? ` (${hotkey})` : ''}`
                              : `${ab.name}${hotkey ? ` (${hotkey})` : ''}`}
                        </button>

                        {!avail.canUse && avail.reason && (
                          <div className="mt-1 text-center text-[10px] text-slate-400">
                            {avail.reason}
                          </div>
                        )}
                      </>
                    )}
                  </div>
                );
              })}
            </div>
          </div>
        ) : (
          <div className="flex flex-col items-center justify-center py-5 text-center">
            <Sparkles className="h-6 w-6 text-cyan-400/60" />
            <p className="mt-2 text-xs font-semibold text-slate-300">Выберите фигуру на доске</p>
            <p className="mt-0.5 text-[11px] text-slate-500">
              Кликните по союзной фигуре, чтобы увидеть доступные ходы и активировать её уникальную способность.
            </p>
          </div>
        )}
      </div>

      {/* Combat Event Log */}
      <div className="rounded-2xl border border-slate-800 bg-obsidian-900/90 p-3.5 shadow-lg">
        <div className="mb-2 flex items-center justify-between">
          <h3 className="text-xs font-black uppercase tracking-widest text-slate-400">
            Лог боя
          </h3>
          <span className="text-[10px] text-slate-500">Последние события</span>
        </div>
        <div className="arcade-scroll flex max-h-40 flex-col gap-1.5 overflow-y-auto pr-1">
          {state.log.map((entry) => (
            <div
              key={entry.id}
              className={`rounded-lg border-l-2 px-2.5 py-1.5 text-[11px] leading-snug ${LOG_TONE_CLASSES[entry.tone]}`}
            >
              <span className="mr-1.5 font-mono text-[10px] text-slate-500">[{entry.turn}]</span>
              {entry.text}
            </div>
          ))}
        </div>
      </div>

      {/* Built-in "Как играть" Quick Guide */}
      <div className="rounded-2xl border border-cyan-500/25 bg-obsidian-900/85 shadow-lg">
        <button
          type="button"
          onClick={() => setGuideOpen((v) => !v)}
          className="flex w-full items-center justify-between px-3.5 py-2.5 text-left cursor-pointer"
        >
          <span className="flex items-center gap-2 text-xs font-black uppercase tracking-wider text-cyan-300">
            <HelpCircle className="h-4 w-4" />
            Как играть
          </span>
          {guideOpen ? (
            <ChevronUp className="h-4 w-4 text-slate-400" />
          ) : (
            <ChevronDown className="h-4 w-4 text-slate-400" />
          )}
        </button>

        {guideOpen && (
          <div className="border-t border-slate-800 px-3.5 py-3 text-[11px] leading-relaxed text-slate-300 space-y-2">
            <div>
              <strong className="text-cyan-300">Цвета подсветки:</strong>{' '}
              <span className="text-emerald-300">изумрудные</span> — обычные ходы и атаки;{' '}
              <span className="text-amber-300">фиолетово-янтарные</span> — цели способности;{' '}
              <span className="text-rose-400">красные полосы</span> — телеграф атаки босса в следующий ход.
            </div>
            {isBossMode ? (
              <ul className="list-disc pl-4 space-y-1">
                <li>
                  У отряда <strong>2 ОД за раунд</strong> (макс. 1 действие на героя, кроме{' '}
                  <strong className="text-lime-300">Сандевистана Дэвида</strong> — он даёт 2 действия подряд, 2-е бесплатно!).
                </li>
                <li>
                  При ходе на клетку босса герой наносит удар и <strong>отскакивает обратно</strong> на исходную клетку.
                </li>
                <li>
                  <strong className="text-amber-300">Защищай Короля (Майкла Майерса)!</strong> Его гибель (или приход Стены Плоти на 8-й ряд) = поражение. Используйте его <strong>Шаг из тени (Q)</strong> для выхода из телеграфов и <strong>Тихий удар (E)</strong> для 24 урона + 10 хила!
                </li>
                <li>
                  Ставьте <strong>Блок обсидиана Стива</strong>, чтобы остановить рывок Глаза Ктулху или перекрыть лазер.
                </li>
              </ul>
            ) : (
              <ul className="list-disc pl-4 space-y-1">
                <li>
                  Классические ходы фигур + <strong>уникальные способности</strong> с независимыми КД (горячие клавиши <code>Q</code> / <code>E</code>, отмена — <code>Esc</code>).
                </li>
                <li>
                  Победа наступает при <strong>уничтожении вражеского Короля</strong>: Майкл Майерс 1 раз переживает смертельный удар, умеет уходить от шаха <strong>Шагом из тени (Q)</strong> и бить рядом <strong>Тихим ударом (E)</strong> без перемещения!
                </li>
                <li>
                  <strong>Дэвид Мартинес</strong> под Сандевистаном делает 2 хода/взятия подряд за один ход.
                </li>
              </ul>
            )}
          </div>
        )}
      </div>
    </aside>
  );
};

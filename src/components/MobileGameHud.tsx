import React, { useState } from 'react';
import { getAbilityAvailability } from '../engine/abilities';
import {
  getAbilityCooldown,
  getActiveAbilities,
  getPieceDef,
} from '../engine/characters';
import { hasAnyLegalAction } from '../engine/gameReducer';
import { isKingUnit } from '../engine/factions';
import {
  MODIFIER_TOOLTIPS,
  formatActiveCooldownBadge,
  getExtraActionBannerInfo,
  getPassiveBadgeStatus,
  getPieceStatusChips,
} from '../engine/statusMeta';
import { AbilityId, GameState, NeutralEntity, Piece } from '../engine/types';
import {
  canNativeShare,
  hapticFeedback,
  isNativeApp,
  shareOrCopy,
  useBackHandler,
} from '../platform/device';
import { buildRoomInviteUrl } from '../network/protocol';
import {
  AlertTriangle,
  Bug,
  Check,
  Copy,
  Crown,
  Download,
  HelpCircle,
  Loader2,
  ScrollText,
  Share2,
  Shield,
  ShieldAlert,
  SkipForward,
  Skull,
  Snowflake,
  Sparkles,
  Swords,
  Wifi,
  WifiOff,
  X,
  Zap,
} from 'lucide-react';
import { HoveredEntity } from './PieceTooltip';
import { HowToPlayGuide } from './HowToPlayGuide';
import { InfoTooltip } from './InfoTooltip';
import { PlayerAvatar } from './PlayerAvatar';
import { OnlineHudInfo } from './Sidebar';
import { BossSprite, BoulderIcon, OptimusTitanSprite, RealityDebrisIcon } from './svg/BossIcons';
import { CharacterIcon, ObsidianBlockIcon, ServantIcon } from './svg/CharacterIcons';

const LOG_TONE_CLASSES: Record<GameState['log'][number]['tone'], string> = {
  info: 'border-slate-700/70 text-slate-300',
  ability: 'border-fuchsia-500/50 text-fuchsia-200 bg-fuchsia-950/20',
  damage: 'border-amber-500/50 text-amber-200 bg-amber-950/20',
  boss: 'border-rose-500/60 text-rose-200 bg-rose-950/25',
  warning: 'border-orange-500/70 text-orange-200 bg-orange-950/30',
  victory: 'border-emerald-400/70 text-emerald-200 bg-emerald-950/30 font-semibold',
  defeat: 'border-red-500/80 text-red-200 bg-red-950/35 font-semibold',
};

/* -------------------------------------------------------------------------- */
/* 1. Compact Mobile Boss Strip (above the board on < lg in Boss Raid)        */
/* -------------------------------------------------------------------------- */

interface MobileBossStripProps {
  state: GameState;
}

export const MobileBossStrip: React.FC<MobileBossStripProps> = ({ state }) => {
  if (state.mode !== 'boss_raid' || !state.boss) return null;
  const boss = state.boss;
  const king = state.pieces.find((p) => isKingUnit(p));

  return (
    <div
      data-testid="mobile-boss-strip"
      className="w-full max-w-[660px] rounded-2xl border border-rose-500/45 bg-obsidian-900 bg-gradient-to-r from-rose-950/45 via-obsidian-900 to-obsidian-950 px-2.5 py-2 shadow-[0_0_20px_rgba(244,63,94,0.14)] lg:hidden"
    >
      <div className="flex items-center gap-2.5">
        <div className="h-10 w-10 shrink-0 overflow-hidden rounded-xl border border-rose-500/50 bg-slate-950 p-0.5">
          <BossSprite bossId={boss.id} phase={boss.phase} compact />
        </div>

        <div className="min-w-0 flex-1">
          <div className="flex items-center justify-between gap-1.5">
            <span className="truncate text-xs font-black text-white">{boss.name}</span>
            <div className="flex shrink-0 items-center gap-1">
              {state.bossDifficulty === 'nightmare' && (
                <span
                  data-testid="mobile-nightmare-badge"
                  className="rounded-full bg-red-700 px-1.5 py-0.5 text-[9px] font-black uppercase tracking-wider text-white shadow-[0_0_8px_rgba(220,38,38,0.6)] ring-1 ring-rose-300/60"
                >
                  КОШМАР
                </span>
              )}
              {boss.id === 'wall_of_flesh' && (
                <span className="rounded bg-orange-500/20 px-1.5 py-0.5 text-[9.5px] font-black text-orange-300 ring-1 ring-orange-400/40">
                  Ряд {boss.pos.row + 1}/8 •{' '}
                  {boss.turnsUntilAdvance <= 1 ? 'СДВИГ!' : `${boss.turnsUntilAdvance}х`}
                </span>
              )}
              <span
                className={`rounded-full px-1.5 py-0.5 text-[9.5px] font-black uppercase ${
                  boss.phase === 2
                    ? 'bg-rose-600 text-white shadow-[0_0_8px_#ef4444]'
                    : 'bg-slate-800 text-rose-300 ring-1 ring-rose-500/40'
                }`}
              >
                Ф.{boss.phase}
              </span>
            </div>
          </div>

          {/* HP bar or Sans Dodge Pips */}
          {boss.id === 'sans' ? (
            <div className="mt-1 flex items-center gap-2">
              <div className="flex flex-1 gap-1">
                {Array.from({ length: boss.maxDodgeCharges }).map((_, i) => (
                  <div
                    key={i}
                    className={`h-2 flex-1 rounded-full ${
                      i < boss.dodgeCharges
                        ? 'bg-cyan-400 shadow-[0_0_6px_#22d3ee]'
                        : 'bg-slate-800 ring-1 ring-slate-700'
                    }`}
                  />
                ))}
              </div>
              <span className="shrink-0 font-mono text-[10px] font-bold text-cyan-200">
                {boss.dodgeCharges}/{boss.maxDodgeCharges} • 1 HP
              </span>
            </div>
          ) : (
            <div className="mt-1 flex items-center gap-2">
              <div className="relative h-2 flex-1 overflow-hidden rounded-full bg-slate-950 ring-1 ring-rose-500/40">
                <div
                  className={`h-full transition-all duration-300 ${
                    boss.phase === 2
                      ? 'bg-gradient-to-r from-red-600 to-orange-500'
                      : 'bg-gradient-to-r from-rose-600 to-pink-500'
                  }`}
                  style={{ width: `${(boss.hp / boss.maxHp) * 100}%` }}
                />
                <div
                  className="absolute top-0 bottom-0 w-0.5 bg-amber-300/90"
                  style={{ left: state.bossDifficulty === 'nightmare' ? '60%' : '50%' }}
                />
              </div>
              <span className="shrink-0 font-mono text-[10px] font-bold text-rose-200">
                {boss.hp}/{boss.maxHp}
              </span>
            </div>
          )}
        </div>
      </div>

      {/* Bottom micro-row: Next Boss Intent + King (Myers) HP & Passive */}
      <div className="mt-1.5 flex flex-wrap items-center justify-between gap-x-2 gap-y-1 border-t border-rose-500/20 pt-1.5 text-[10px]">
        <div className="flex min-w-0 flex-1 items-center gap-1 text-rose-200">
          <AlertTriangle className="h-3 w-3 shrink-0 text-rose-400" />
          <span className="truncate">{boss.nextIntentText}</span>
        </div>

        {king && (() => {
          const kingDef = getPieceDef(king);
          const hasPassiveShield =
            king.unitId === 'tf2_heavy' ? Boolean(king.heavySpunUp) : !king.passiveUsed;
          const shieldLabel =
            king.unitId === 'tf2_heavy'
              ? 'Раскрутка активна (-25% урона)'
              : king.unitId === 'mc_jebus'
                ? 'Спасение активно'
                : king.unitId === 'sw_yoda'
                  ? 'Мудрость Силы активна'
                  : king.unitId === 'bo_ebony_maw'
                    ? 'ТК-барьер активен'
                    : 'Неубиваемый активен';
          return (
            <div
              data-testid="mobile-king-mini"
              title={`Король: ${kingDef.name}`}
              className="flex shrink-0 items-center gap-1 rounded-full bg-amber-500/15 px-2 py-0.5 font-bold text-amber-200 ring-1 ring-amber-400/35"
            >
              <Crown className="h-3 w-3 fill-amber-400 text-amber-300" />
              <span className="font-mono">
                {king.hp}/{king.maxHp}
              </span>
              {hasPassiveShield && (
                <ShieldAlert className="h-3 w-3 text-amber-300" aria-label={shieldLabel} />
              )}
            </div>
          );
        })()}
      </div>

      {boss.id === 'thanos' && boss.snapState === 'charging' && (
        <div
          data-testid="mobile-thanos-snap-bar"
          className="mt-1.5 flex items-center gap-2 rounded-lg border border-amber-400/55 bg-amber-950/45 px-2 py-1 text-[10px] font-black text-amber-200"
        >
          <span>🫰 ЩЕЛЧОК ({boss.snapTurnsLeft}х):</span>
          <div className="h-1.5 flex-1 overflow-hidden rounded-full bg-slate-950">
            <div
              className="h-full bg-gradient-to-r from-amber-400 to-fuchsia-400"
              style={{
                width: `${Math.min(100, ((boss.snapDamageTaken ?? 0) / Math.max(1, boss.snapDamageRequired ?? 45)) * 100)}%`,
              }}
            />
          </div>
          <span className="font-mono text-white">
            {boss.snapDamageTaken ?? 0}/{boss.snapDamageRequired ?? 45}
          </span>
        </div>
      )}
      {boss.id === 'megatron' && (
        <div
          data-testid="mobile-npc-optimus"
          className="mt-1.5 flex flex-wrap items-center justify-between gap-1.5 rounded-lg border border-sky-400/55 bg-gradient-to-r from-sky-950/60 to-blue-950/50 px-2 py-1 text-[10px]"
        >
          {(() => {
            const opt = state.pieces.find((p) => p.isPlayerAlly);
            const charge = opt?.matrixCharge ?? 0;
            return opt ? (
              <div className="flex items-center gap-1.5">
                <OptimusTitanSprite matrixCharged={charge >= 2} className="h-5 w-5 shrink-0" />
                <span className="font-black text-amber-200">
                  Оптимус 2×2: <span className="text-emerald-300">{opt.hp}/{opt.maxHp}</span> • ⚡{charge}/3
                </span>
              </div>
            ) : (
              <span className="text-slate-400">🤖 Оптимус 2×2 пал</span>
            );
          })()}
          {(boss.cyberShieldTurns ?? 0) > 0 && (
            <span className="rounded bg-purple-600/80 px-1.5 py-0.5 font-black text-white">
              🛡️ Щит {boss.cyberShieldTurns}х
            </span>
          )}
        </div>
      )}
      {boss.id === 'godzilla' && boss.alphaScalesActive && (
        <div
          data-testid="mobile-godzilla-scales"
          className="mt-1.5 flex items-center justify-between rounded-lg border border-sky-400/45 bg-sky-950/40 px-2 py-1 text-[10px] font-bold text-sky-200"
        >
          <span>🛡️ Чешуя Альфы (-25% непробивного)</span>
          <span className="font-mono text-cyan-300">ЗАРЯД</span>
        </div>
      )}
    </div>
  );
};

/* -------------------------------------------------------------------------- */
/* 2. Mobile Bottom Slot: Inspect Card OR Selected Hero Action Dock           */
/*    (Swaps in the exact same slot so the board NEVER shifts vertically!)    */
/* -------------------------------------------------------------------------- */

interface MobileBottomSlotProps {
  state: GameState;
  selectedPiece: Piece | null;
  selectedCorpse?: NeutralEntity | null;
  inspectedEntity: HoveredEntity | null;
  activeAbilityId: AbilityId | null;
  aiThinking: boolean;
  isTouch: boolean;
  onlineInfo?: OnlineHudInfo | null;
  onSelectAbility: (abilityId: AbilityId) => void;
  onCancelCorpse?: () => void;
  onEndTurn: () => void;
  onCloseInspect: () => void;
}

export const MobileBottomSlot: React.FC<MobileBottomSlotProps> = ({
  state,
  selectedPiece,
  selectedCorpse = null,
  inspectedEntity,
  activeAbilityId,
  aiThinking,
  isTouch,
  onlineInfo = null,
  onSelectAbility,
  onCancelCorpse,
  onEndTurn,
  onCloseInspect,
}) => {
  const isBossMode = state.mode === 'boss_raid';
  const onlineInputLocked = Boolean(
    onlineInfo &&
      (!onlineInfo.isMyTurn || onlineInfo.isActionPending || onlineInfo.status !== 'connected')
  );
  const noLegalActions = !isBossMode && !state.winner && !hasAnyLegalAction(state, state.activeTeam);

  const canEndTurn =
    !state.winner &&
    !aiThinking &&
    !onlineInputLocked &&
    (isBossMode || Boolean(state.lockedPieceId) || noLegalActions);

  // Swapped in-place when user taps enemy/boss/minion/obsidian on touch/mobile
  if (inspectedEntity) {
    return (
      <div
        data-testid="mobile-inspect-card"
        className="w-full max-w-[660px] rounded-2xl border border-cyan-500/45 bg-obsidian-900 p-3 shadow-[0_0_24px_rgba(34,211,238,0.14)] lg:hidden"
      >
        <div className="flex items-start justify-between gap-2">
          <div className="min-w-0 flex-1">
            {inspectedEntity.kind === 'piece' && (() => {
              const { piece } = inspectedEntity;
              const def = getPieceDef(piece);
              return (
                <div className="space-y-1.5">
                  <div className="flex items-center gap-2">
                    <div className="h-9 w-9 shrink-0">
                      <CharacterIcon
                        type={piece.type}
                        unitId={piece.unitId}
                        trickyPhase={piece.trickyPhase}
                        team={piece.team}
                        showRaidCrown={isBossMode && isKingUnit(piece)}
                      />
                    </div>
                    <div className="min-w-0">
                      <div className="flex flex-wrap items-center gap-1.5">
                        <span className="text-sm font-black text-white">{def.name}</span>
                        <span className="rounded bg-slate-800 px-1.5 py-0.5 text-[10px] font-bold text-cyan-300">
                          {def.chessRoleRu}
                        </span>
                        <span
                          className={`rounded px-1.5 py-0.5 text-[9.5px] font-bold ${
                            piece.isBossAlly
                              ? 'bg-red-700/80 text-white'
                              : piece.isPlayerAlly
                                ? 'bg-sky-600/80 text-amber-200 ring-1 ring-amber-300/60'
                                : piece.team === 'white'
                                  ? 'bg-cyan-500/20 text-cyan-200'
                                  : 'bg-rose-500/20 text-rose-200'
                          }`}
                        >
                          {piece.isBossAlly
                            ? 'Союзник босса'
                            : piece.isPlayerAlly
                              ? 'СОЮЗНИК NPC'
                              : piece.team === 'white'
                                ? 'Белые'
                                : 'Чёрные'}
                        </span>
                      </div>
                      <div className="mt-0.5 flex flex-wrap items-center gap-2 text-[11px]">
                        {isBossMode && (
                          <>
                            <span className="inline-flex items-center gap-0.5 font-bold text-emerald-300">
                              <Shield className="h-3 w-3" /> {piece.hp}/{piece.maxHp}
                            </span>
                            <span className="inline-flex items-center gap-0.5 font-bold text-rose-300">
                              <Swords className="h-3 w-3" /> {piece.attack}
                            </span>
                            {piece.isPlayerAlly && (
                              <span className="inline-flex items-center gap-0.5 font-bold text-amber-300">
                                ⚡ Матрица: {piece.matrixCharge ?? 0}/3
                              </span>
                            )}
                          </>
                        )}
                        {piece.frozenTurns > 0 && (
                          <span className="inline-flex items-center gap-0.5 text-sky-300">
                            <Snowflake className="h-3 w-3" /> Заморожен
                          </span>
                        )}
                      </div>
                    </div>
                  </div>
                  <div className="space-y-1 border-t border-slate-800 pt-1.5">
                    {def.movementNote && (
                      <div className="text-[10.5px] leading-snug text-slate-300">
                        <strong className="text-cyan-300">Ход:</strong> {def.movementNote}
                      </div>
                    )}
                    {(() => {
                      const chips = getPieceStatusChips(piece);
                      if (chips.length === 0) return null;
                      return (
                        <div className="flex flex-wrap gap-1 pb-0.5">
                          {chips.map((c) => (
                            <InfoTooltip
                              key={c.id}
                              title={`${c.icon} ${c.label}`}
                              ariaLabel={`Статус: ${c.label}`}
                              content={c.description}
                              className="rounded-md border-slate-700 bg-slate-950 px-1.5 py-0.5 text-[9.5px] font-bold text-slate-200"
                            >
                              <span>{c.icon}</span>
                              <span>{c.label}</span>
                            </InfoTooltip>
                          ))}
                        </div>
                      );
                    })()}
                    {def.abilities.map((ab) => {
                      const isPassive = ab.type === 'passive';
                      const cd = getAbilityCooldown(piece, ab.id);
                      const statusLabel = isPassive
                        ? getPassiveBadgeStatus(piece, ab).label
                        : cd > 0
                          ? `КД ${cd}`
                          : `Готова • ${formatActiveCooldownBadge(ab.cooldown)}`;
                      return (
                        <div key={ab.id} className="text-[11px] leading-snug text-slate-300">
                          <span
                            className={`mr-1 inline-block rounded px-1 py-0.5 text-[9px] font-black uppercase ${
                              isPassive
                                ? 'bg-amber-500/20 text-amber-300'
                                : 'bg-cyan-500/20 text-cyan-200'
                            }`}
                          >
                            {statusLabel}
                          </span>
                          <strong className={isPassive ? 'text-amber-300' : 'text-white'}>
                            {ab.name}:
                          </strong>{' '}
                          {isBossMode ? ab.bossDesc : ab.chessDesc}
                        </div>
                      );
                    })}
                  </div>
                </div>
              );
            })()}

            {inspectedEntity.kind === 'boss' && (
              <div className="space-y-1.5">
                <div className="flex items-center gap-2">
                  <div className="h-10 w-10 shrink-0 rounded-lg border border-rose-500/40 bg-slate-950 p-0.5">
                    <BossSprite
                      bossId={inspectedEntity.boss.id}
                      phase={inspectedEntity.boss.phase}
                      compact
                    />
                  </div>
                  <div className="min-w-0">
                    <div className="text-sm font-black text-rose-300">
                      {inspectedEntity.boss.name}
                    </div>
                    <div className="text-[11px] font-semibold text-slate-300">
                      {inspectedEntity.boss.id === 'sans'
                        ? `1 HP • Увороты: ${inspectedEntity.boss.dodgeCharges}/${inspectedEntity.boss.maxDodgeCharges}`
                        : `${inspectedEntity.boss.hp}/${inspectedEntity.boss.maxHp} HP • Фаза ${inspectedEntity.boss.phase}`}
                    </div>
                  </div>
                </div>
                <p className="border-t border-slate-800 pt-1.5 text-[11px] leading-snug text-rose-100">
                  {inspectedEntity.boss.nextIntentText}
                </p>
              </div>
            )}

            {inspectedEntity.kind === 'minion' && (
              <div className="space-y-1">
                <div className="flex items-center gap-2">
                  <div className="h-9 w-9 shrink-0">
                    <ServantIcon className="h-full w-full" />
                  </div>
                  <div>
                    <div className="text-sm font-black text-rose-300">
                      {inspectedEntity.minion.name}
                    </div>
                    <div className="flex items-center gap-2 text-[11px] font-bold">
                      <span className="text-emerald-300">
                        {inspectedEntity.minion.hp}/{inspectedEntity.minion.maxHp} HP
                      </span>
                      <span className="text-rose-400">{inspectedEntity.minion.attack} АТК</span>
                      {inspectedEntity.minion.frozenTurns > 0 && (
                        <span className="text-sky-300">Заморожен</span>
                      )}
                    </div>
                  </div>
                </div>
                <p className="text-[11px] text-slate-300">
                  Двигается на 1 клетку к ближайшему герою и атакует вплотную.
                </p>
              </div>
            )}

            {inspectedEntity.kind === 'lava' && (
              <div className="space-y-1">
                <div className="flex items-center gap-2">
                  <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg border border-orange-400/70 bg-orange-950/80 text-lg">
                    🌋
                  </div>
                  <div>
                    <div className="text-sm font-black text-orange-300">
                      Выжженная лава (Стена Плоти)
                    </div>
                    <div className="text-[11px] font-semibold text-orange-200">
                      Осталось ходов: {inspectedEntity.turnsRemaining}
                    </div>
                  </div>
                </div>
                <p className="text-[11px] text-slate-300">
                  Непроходимая клетка после лазерного залпа Стены Плоти в режиме «Кошмар».
                </p>
              </div>
            )}

            {inspectedEntity.kind === 'electrified' && (
              <div className="space-y-1">
                <div className="flex items-center gap-2">
                  <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg border border-sky-400/70 bg-sky-950/80 text-lg">
                    ⚡
                  </div>
                  <div>
                    <div className="text-sm font-black text-sky-300">
                      Электризованная клетка (Сидиус)
                    </div>
                    <div className="text-[11px] font-semibold text-sky-200">
                      Осталось ходов: {inspectedEntity.turnsRemaining}
                    </div>
                  </div>
                </div>
                <p className="text-[11px] text-slate-300">
                  Проходимая опасная клетка (Кошмар): герой, наступивший на неё, получает -10 HP, после чего заряд разряжается.
                </p>
              </div>
            )}

            {inspectedEntity.kind === 'emp' && (
              <div className="space-y-1.5">
                <div className="flex items-center gap-2">
                  <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg border border-fuchsia-400/70 bg-purple-950/80 text-lg">
                    ⚡
                  </div>
                  <div>
                    <div className="text-sm font-black text-fuchsia-300">
                      ЭМИ-зона (Мегатрон)
                    </div>
                    <div className="text-[11px] font-semibold text-fuchsia-200">
                      Осталось ходов: {inspectedEntity.turnsRemaining}
                    </div>
                  </div>
                </div>
                <p className="text-[11px] text-slate-300">
                  Проходимая зона («Кошмар»): при заходе добавляет +1 к КД активных способностей фигуры и разряжается.
                </p>
              </div>
            )}

            {inspectedEntity.kind === 'obstacle' && (() => {
              const obs = inspectedEntity.obstacle;
              const isDebris = obs.kind === 'reality_debris';
              const isBoulder = obs.kind === 'boulder';
              const isTurret = obs.kind === 'turret';
              return (
                <div className="space-y-1">
                  <div className="flex items-center gap-2">
                    <div className="h-9 w-9 shrink-0">
                      {isDebris ? (
                        <RealityDebrisIcon />
                      ) : isBoulder ? (
                        <BoulderIcon />
                      ) : (
                        <ObsidianBlockIcon />
                      )}
                    </div>
                    <div>
                      <div
                        className={`text-sm font-black ${
                          isDebris
                            ? 'text-rose-300'
                            : isBoulder
                              ? 'text-stone-300'
                              : isTurret
                                ? 'text-amber-300'
                                : 'text-purple-300'
                        }`}
                      >
                        {isDebris
                          ? 'Обломки Реальности (Танос)'
                          : isBoulder
                            ? 'Каменный валун (Кинг Конг)'
                            : isTurret
                              ? 'Турель Инженера'
                              : 'Блок обсидиана (Стив)'}
                      </div>
                      <div className="text-[11px] font-semibold text-purple-200">
                        {isTurret
                          ? 'Авто-турель Инженера'
                          : `Осталось ходов: ${obs.turnsRemaining}`}
                      </div>
                    </div>
                  </div>
                  <p className="text-[11px] text-slate-300">
                    {isDebris
                      ? 'Временный барьер Камня Реальности: блокирует проход и линии огня.'
                      : isTurret
                        ? 'Автоматически обстреливает ближайшего врага в конце хода.'
                        : 'Непроходимая преграда: блокирует движение, лучи, миньонов и останавливает рывок Глаза Ктулху.'}
                  </p>
                </div>
              );
            })()}
          </div>

          <button
            type="button"
            data-testid="mobile-inspect-close"
            aria-label="Закрыть осмотр"
            onClick={() => {
              hapticFeedback('tap');
              onCloseInspect();
            }}
            className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl border border-slate-700 bg-slate-900 text-slate-300 transition active:scale-95 hover:border-cyan-400 hover:text-white cursor-pointer"
          >
            <X className="h-4 w-4" />
          </button>
        </div>
      </div>
    );
  }

  // Normal Mobile Action Dock (Selected Hero + Thumb-Friendly 44px+ Abilities)
  const selectedDef = selectedPiece ? getPieceDef(selectedPiece) : null;
  const activeAbilities = selectedPiece ? getActiveAbilities(selectedPiece) : [];
  const passiveAbility = selectedDef?.abilities.find((a) => a.type === 'passive') ?? null;
  const passiveBadge =
    selectedPiece && passiveAbility ? getPassiveBadgeStatus(selectedPiece, passiveAbility) : null;
  const selectedStatusChips = selectedPiece ? getPieceStatusChips(selectedPiece) : [];
  const extraActionBanner = getExtraActionBannerInfo(state);

  return (
    <div
      data-testid="mobile-action-dock"
      className="w-full max-w-[660px] rounded-2xl border border-slate-800 bg-obsidian-900 p-2.5 shadow-lg lg:hidden"
    >
      {/* Online P2P Compact Players Strip (< lg) */}
      {state.mode === 'chess_online' &&
        onlineInfo &&
        (onlineInfo.localProfile || onlineInfo.peerProfile) && (
          <div
            data-testid="mobile-p2p-profiles"
            className="mb-2 flex items-center justify-between gap-2 rounded-xl border border-slate-800 bg-slate-950/90 px-2.5 py-1.5 text-[10.5px]"
          >
            {onlineInfo.localProfile && (
              <div className="flex min-w-0 items-center gap-1.5">
                <PlayerAvatar
                  avatar={onlineInfo.localProfile.avatar}
                  frameId={onlineInfo.localProfile.frameId}
                  showChampionCrown={Boolean(onlineInfo.localProfile.showChampionCrown)}
                  nickname={onlineInfo.localProfile.nickname}
                  size="xs"
                />
                <span className="truncate font-bold text-cyan-200">
                  {onlineInfo.localProfile.nickname}
                </span>
              </div>
            )}
            <span className="shrink-0 text-[9.5px] font-black text-slate-500">VS</span>
            {onlineInfo.peerProfile ? (
              <div className="flex min-w-0 items-center justify-end gap-1.5">
                <span className="truncate font-bold text-rose-200">
                  {onlineInfo.peerProfile.nickname}
                </span>
                <PlayerAvatar
                  avatar={onlineInfo.peerProfile.avatar}
                  frameId={onlineInfo.peerProfile.frameId}
                  showChampionCrown={Boolean(onlineInfo.peerProfile.showChampionCrown)}
                  nickname={onlineInfo.peerProfile.nickname}
                  size="xs"
                />
              </div>
            ) : (
              <span className="text-slate-500">Соперник</span>
            )}
          </div>
        )}

      {/* Active Match Modifiers & Event Countdown */}
      {!isBossMode &&
        (state.modifiers.twoLives ||
          state.modifiers.madnessRules ||
          state.modifiers.corpsesEnabled ||
          state.modifiers.randomEvents !== 'off' ||
          state.fogTurns > 0 ||
          state.boardSize !== 8) && (
          <div className="mb-2 flex flex-wrap items-center gap-1 text-[9.5px] font-bold">
            {state.boardSize !== 8 && (
              <span className="rounded bg-slate-800 px-1.5 py-0.5 text-slate-200">
                {state.boardSize}×{state.boardSize}
              </span>
            )}
            {state.modifiers.twoLives && (
              <span className="rounded bg-rose-500/15 px-1.5 py-0.5 text-rose-200 ring-1 ring-rose-400/30">
                ♥ 2 жизни
              </span>
            )}
            {state.modifiers.madnessRules && (
              <span className="rounded bg-red-500/15 px-1.5 py-0.5 text-red-200 ring-1 ring-red-400/30">
                🩸 Маднесс
              </span>
            )}
            {state.modifiers.corpsesEnabled ? (
              <span className="rounded bg-amber-500/15 px-1.5 py-0.5 text-amber-200 ring-1 ring-amber-400/30">
                💀 Трупы
              </span>
            ) : (
              (state.factions.white === 'madness' ||
                state.factions.black === 'madness' ||
                state.modifiers.madnessRules) && (
                <span className="rounded bg-slate-800 px-1.5 py-0.5 text-slate-400">
                  💀 Без трупов
                </span>
              )
            )}
            {state.modifiers.randomEvents !== 'off' && (
              <span className="rounded bg-amber-500/15 px-1.5 py-0.5 text-amber-200 ring-1 ring-amber-400/30">
                ⚡ {Math.max(1, state.turnsUntilNextEvent)}х
              </span>
            )}
            {state.fogTurns > 0 && (
              <span className="rounded bg-indigo-500/20 px-1.5 py-0.5 text-indigo-200 ring-1 ring-indigo-400/35">
                🌫 {state.fogTurns}х
              </span>
            )}
            <InfoTooltip
              testId="help-mobile-modifiers"
              title="Активные модификаторы"
              ariaLabel="Подробнее о модификаторах"
              content="♥ 2 жизни — 1-й удар отбрасывает атакующего и снимает жизнь. 🩸 Маднесс — пятна крови, Ярость (×2 ход за 3+ потери) и Труп. ⚡ — ходов до события. 🌫 — Туман войны."
            />
          </div>
        )}

      {/* Honest Extra-Action Banner (Sandevistan vs Double Turn vs Holiday vs Madness Rage) */}
      {extraActionBanner && (
        <div
          data-testid={`mobile-extra-action-banner-${extraActionBanner.source}`}
          className={`mb-2 rounded-xl border px-2.5 py-1.5 text-[11px] ${
            extraActionBanner.tone === 'lime'
              ? 'border-lime-400/50 bg-lime-500/15 text-lime-200'
              : extraActionBanner.tone === 'amber'
                ? 'border-amber-400/50 bg-amber-500/15 text-amber-200'
                : extraActionBanner.tone === 'rose'
                  ? 'border-rose-500/55 bg-rose-500/15 text-rose-200'
                  : 'border-cyan-400/50 bg-cyan-500/15 text-cyan-200'
          }`}
        >
          <div className="font-black leading-snug">{extraActionBanner.title}</div>
          <div className="mt-0.5 text-[10px] opacity-90">{extraActionBanner.subtitle}</div>
        </div>
      )}
      {!isBossMode && state.inCheckTeam && !state.winner && (
        <div className="mb-2 flex items-center gap-1.5 rounded-xl border border-rose-500/60 bg-rose-500/20 px-2.5 py-1.5 text-[11px] font-black text-rose-200">
          <AlertTriangle className="h-3.5 w-3.5 shrink-0 text-rose-400" />
          <span>
            ШАХ! Король ({state.inCheckTeam === 'white' ? 'Белых' : 'Чёрных'}) под боем!
          </span>
        </div>
      )}
      {onlineInfo?.isActionPending && (
        <div className="mb-2 flex items-center gap-1.5 rounded-xl border border-cyan-500/40 bg-cyan-950/40 px-2.5 py-1.5 text-[11px] font-semibold text-cyan-200">
          <Loader2 className="h-3.5 w-3.5 shrink-0 animate-spin text-cyan-300" />
          <span>Ожидаем подтверждение хода от Хоста...</span>
        </div>
      )}

      {selectedCorpse ? (
        <div data-testid="corpse-command-card" className="space-y-2">
          <div className="flex items-center justify-between gap-2">
            <div className="flex min-w-0 items-center gap-2">
              <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full border-2 border-amber-400 bg-amber-950/85 text-amber-200 shadow-[0_0_10px_rgba(251,191,36,0.45)]">
                <Skull className="h-4 w-4" />
              </div>
              <div className="min-w-0">
                <div className="flex items-center gap-1.5">
                  <span className="truncate text-xs font-black text-amber-200">
                    Приказ Трупу ({selectedCorpse.turnsRemaining}х)
                  </span>
                </div>
                <div className="text-[10px] text-slate-400">
                  100% управление • Не бьёт Королей • Макс. 2 на доске
                </div>
              </div>
            </div>
            {onCancelCorpse && (
              <button
                type="button"
                data-testid="cancel-corpse-btn"
                onClick={() => {
                  hapticFeedback('tap');
                  onCancelCorpse();
                }}
                className="inline-flex min-h-[38px] shrink-0 items-center gap-1 rounded-xl border border-amber-400/50 bg-amber-500/15 px-2.5 py-1.5 text-[11px] font-black text-amber-200 transition active:scale-95 cursor-pointer"
              >
                <X className="h-3.5 w-3.5" />
                <span>Отмена</span>
              </button>
            )}
          </div>
          <div className="flex flex-wrap gap-x-3 gap-y-1 rounded-xl border border-slate-800 bg-slate-950/80 px-2.5 py-1.5 text-[10.5px]">
            <span className="inline-flex items-center gap-1 font-bold text-emerald-300">
              <span className="h-2 w-2 rounded-full bg-emerald-400" />
              Зелёная = шаг (остаётся)
            </span>
            <span className="inline-flex items-center gap-1 font-bold text-rose-300">
              <span className="h-2 w-2 rounded-full bg-rose-400" />
              Красная = 1× атака (рассыпается)
            </span>
          </div>
        </div>
      ) : selectedPiece && selectedDef ? (
        <div className="space-y-2">
          {/* Selected Hero compact header + End Turn button */}
          <div className="flex items-center justify-between gap-2">
            <div className="flex min-w-0 items-center gap-2">
              <div className="relative h-9 w-9 shrink-0">
                <CharacterIcon
                  type={selectedPiece.type}
                  unitId={selectedPiece.unitId}
                  trickyPhase={selectedPiece.trickyPhase}
                  team={selectedPiece.team}
                  showRaidCrown={isBossMode && selectedPiece.type === 'king'}
                />
              </div>
              <div className="min-w-0">
                <div className="flex flex-wrap items-center gap-1.5">
                  <span className="truncate text-xs font-black text-white">
                    {selectedDef.name}
                  </span>
                  <span className="rounded bg-slate-800 px-1.5 py-0.5 text-[10px] font-bold text-cyan-300">
                    {selectedDef.chessRoleRu}
                  </span>
                  {passiveAbility && passiveBadge && (
                    <span
                      className={`rounded-full px-1.5 py-0.5 text-[9px] font-black uppercase ${
                        passiveBadge.isDepleted
                          ? 'bg-slate-800 text-slate-400'
                          : passiveBadge.isOnCooldown
                            ? 'bg-rose-500/20 text-rose-300'
                            : 'bg-amber-500/20 text-amber-300 ring-1 ring-amber-400/35'
                      }`}
                    >
                      ПАССИВ: {passiveAbility.name}
                    </span>
                  )}
                </div>
                {isBossMode && (
                  <div className="mt-0.5 flex items-center gap-2.5 text-[11px] font-bold">
                    <span className="inline-flex items-center gap-0.5 text-emerald-300">
                      <Shield className="h-3 w-3" /> {selectedPiece.hp}/{selectedPiece.maxHp}
                    </span>
                    <span className="inline-flex items-center gap-0.5 text-rose-300">
                      <Swords className="h-3 w-3" /> {selectedPiece.attack} АТК
                    </span>
                  </div>
                )}
              </div>
            </div>

            {canEndTurn && (
              <div className="flex shrink-0 items-center gap-1">
                <button
                  type="button"
                  data-testid="mobile-end-turn-btn"
                  onClick={() => {
                    hapticFeedback('tap');
                    onEndTurn();
                  }}
                  className="inline-flex min-h-[44px] shrink-0 items-center gap-1 rounded-xl border border-cyan-400/45 bg-cyan-500/15 px-3 py-2 text-[11px] font-black text-cyan-200 transition active:scale-95 cursor-pointer"
                >
                  <SkipForward className="h-3.5 w-3.5" />
                  <span>{noLegalActions ? 'Пропустить' : 'Завершить'}</span>
                </button>
                {noLegalActions && (
                  <InfoTooltip
                    testId="help-mobile-softlock-skip"
                    title="Пропуск хода"
                    ariaLabel="Почему можно пропустить ход"
                    content={MODIFIER_TOOLTIPS.softlockSkip}
                  />
                )}
              </div>
            )}
          </div>

          {selectedStatusChips.length > 0 && (
            <div className="flex flex-wrap gap-1">
              {selectedStatusChips.map((chip) => (
                <InfoTooltip
                  key={chip.id}
                  title={`${chip.icon} ${chip.label}`}
                  ariaLabel={`Статус: ${chip.label}`}
                  content={chip.description}
                  className="rounded-md border-slate-700 bg-slate-950 px-1.5 py-0.5 text-[9.5px] font-bold text-slate-200"
                >
                  <span>{chip.icon}</span>
                  <span>{chip.label}</span>
                </InfoTooltip>
              ))}
            </div>
          )}

          {/* Active Abilities — large thumb-friendly >= 44px buttons (2-col grid for Myers!) */}
          <div
            className={`grid gap-2 ${activeAbilities.length > 1 ? 'grid-cols-2' : 'grid-cols-1'}`}
          >
            {activeAbilities.map((ab, slotIdx) => {
              const cd = getAbilityCooldown(selectedPiece, ab.id);
              const avail = getAbilityAvailability(state, selectedPiece, ab.id);
              const isTargetingThis = activeAbilityId === ab.id;
              const hotkey = !isTouch ? (slotIdx === 0 ? ' (Q)' : slotIdx === 1 ? ' (E)' : '') : '';

              const readyGradient =
                ab.id === 'sandevistan'
                  ? 'bg-gradient-to-r from-lime-400 via-cyan-400 to-amber-300 text-slate-950 shadow-[0_0_16px_rgba(34,211,238,0.35)]'
                  : ab.id === 'ora_rush' || ab.id === 'star_platinum_the_world'
                    ? 'bg-gradient-to-r from-violet-600 via-fuchsia-600 to-amber-400 text-white shadow-[0_0_16px_rgba(168,85,247,0.45)]'
                    : ab.id === 'shadow_step'
                      ? 'bg-gradient-to-r from-indigo-600 via-violet-600 to-purple-500 text-white shadow-[0_0_16px_rgba(139,92,246,0.35)]'
                      : ab.id === 'silent_slash'
                        ? 'bg-gradient-to-r from-rose-600 to-red-500 text-white shadow-[0_0_16px_rgba(239,68,68,0.35)]'
                        : 'bg-gradient-to-r from-fuchsia-600 to-amber-500 text-white shadow-[0_0_16px_rgba(217,70,239,0.35)]';

              return (
                <button
                  key={ab.id}
                  type="button"
                  data-testid={`mobile-ability-btn-${ab.id}`}
                  disabled={onlineInputLocked || (!avail.canUse && !isTargetingThis)}
                  onClick={() => onSelectAbility(ab.id)}
                  className={`flex min-h-[44px] w-full flex-col items-center justify-center rounded-xl px-2.5 py-2 text-center transition active:scale-[0.98] cursor-pointer ${
                    isTargetingThis && !onlineInputLocked
                      ? 'border border-amber-400 bg-amber-500/25 text-amber-100 shadow-[0_0_14px_rgba(251,191,36,0.35)]'
                      : avail.canUse && !onlineInputLocked
                        ? readyGradient
                        : 'cursor-not-allowed border border-slate-700/80 bg-slate-900/90 text-slate-400'
                  }`}
                >
                  <span className="inline-flex items-center gap-1 text-[11px] font-black uppercase leading-tight tracking-wide">
                    {ab.id === 'sandevistan' ? (
                      <Zap className="h-3.5 w-3.5 shrink-0" />
                    ) : (
                      <Sparkles className="h-3.5 w-3.5 shrink-0" />
                    )}
                    <span className="truncate">
                      {isTargetingThis ? 'Отменить цель' : `${ab.name}${hotkey}`}
                    </span>
                  </span>
                  <span
                    className={`mt-0.5 text-[9.5px] font-bold leading-none ${
                      isTargetingThis
                        ? 'text-amber-200'
                        : avail.canUse && !onlineInputLocked
                          ? ab.id === 'sandevistan'
                            ? 'text-slate-900/80'
                            : 'text-white/85'
                          : 'text-slate-500'
                    }`}
                  >
                    {isTargetingThis
                      ? 'Тапните по подсвеченной клетке'
                      : cd > 0
                        ? `КД: ${cd} ход.`
                        : !avail.canUse && avail.reason
                          ? avail.reason
                          : `Готова • КД ${ab.cooldown}`}
                  </span>
                </button>
              );
            })}
          </div>

          {/* Concise 1-line description for currently targeted or primary ability */}
          {(() => {
            const focusedAb =
              activeAbilities.find((a) => a.id === activeAbilityId) ?? activeAbilities[0];
            if (!focusedAb) return null;
            return (
              <p className="text-[11px] leading-snug text-slate-400">
                <strong className="text-amber-300/90">{focusedAb.name}:</strong>{' '}
                {isBossMode ? focusedAb.bossDesc : focusedAb.chessDesc}
              </p>
            );
          })()}
        </div>
      ) : (
        <div className="flex items-center justify-between gap-2.5">
          <div className="flex min-w-0 items-center gap-2 text-xs text-slate-300">
            <Sparkles className="h-4 w-4 shrink-0 text-cyan-400/75" />
            <span className="leading-snug">
              {isTouch
                ? 'Нажмите на свою фигуру для хода или на врага/босса для осмотра.'
                : 'Выберите фигуру на доске для хода или способности.'}
            </span>
          </div>

          {canEndTurn && (
            <button
              type="button"
              data-testid="mobile-end-turn-btn"
              onClick={() => {
                hapticFeedback('tap');
                onEndTurn();
              }}
              className="inline-flex min-h-[44px] shrink-0 items-center gap-1 rounded-xl border border-cyan-400/45 bg-cyan-500/15 px-3 py-2 text-[11px] font-black text-cyan-200 transition active:scale-95 cursor-pointer"
            >
              <SkipForward className="h-3.5 w-3.5" />
              <span>{noLegalActions ? 'Пропустить' : 'Завершить'}</span>
            </button>
          )}
        </div>
      )}
    </div>
  );
};

/* -------------------------------------------------------------------------- */
/* 3. Collapsible Mobile Bottom Sheet for Combat Log & How-To-Play Guide      */
/* -------------------------------------------------------------------------- */

interface MobileUtilityBarProps {
  state: GameState;
  isTouch: boolean;
  onlineInfo?: OnlineHudInfo | null;
  hasRecordedClip?: boolean;
  onDownloadRecording?: () => void;
  onOpenBugReport?: () => void;
}

export const MobileUtilityBar: React.FC<MobileUtilityBarProps> = ({
  state,
  isTouch,
  onlineInfo = null,
  hasRecordedClip = false,
  onDownloadRecording,
  onOpenBugReport,
}) => {
  const [drawerTab, setDrawerTab] = useState<'log' | 'guide' | null>(null);
  const [shareFeedback, setShareFeedback] = useState<string | null>(null);
  const isBossMode = state.mode === 'boss_raid';

  useBackHandler(drawerTab !== null, () => setDrawerTab(null), 40);

  const handleShareRoom = async () => {
    if (!onlineInfo?.roomCode || typeof window === 'undefined') return;
    const url = buildRoomInviteUrl(
      window.location.origin,
      window.location.pathname,
      onlineInfo.roomCode,
      { isNative: isNativeApp() }
    );
    const res = await shareOrCopy(
      {
        title: 'Board Breakers — Онлайн P2P',
        text: `Заходи в партию Board Breakers! Код комнаты: ${onlineInfo.roomCode}`,
        url,
      },
      { preferNativeShare: (isTouch || isNativeApp()) && canNativeShare() }
    );
    if (res === 'shared' || res === 'copied') {
      hapticFeedback('tap');
      setShareFeedback(res === 'shared' ? 'Отправлено!' : 'Скопировано!');
      window.setTimeout(() => setShareFeedback(null), 1800);
    }
  };

  return (
    <>
      {/* Compact bottom tab triggers (< lg) */}
      <div className="flex w-full max-w-[660px] items-center gap-2 lg:hidden">
        <button
          type="button"
          data-testid="mobile-log-btn"
          onClick={() => {
            hapticFeedback('tap');
            setDrawerTab('log');
          }}
          className="inline-flex min-h-[44px] flex-1 items-center justify-center gap-1.5 rounded-xl border border-slate-800 bg-obsidian-900 px-3 py-2 text-xs font-bold text-slate-200 transition active:scale-[0.98] hover:border-cyan-500/50 cursor-pointer"
        >
          <ScrollText className="h-4 w-4 text-cyan-400" />
          <span>Лог боя</span>
          <span className="rounded-full bg-slate-800 px-1.5 py-0.5 font-mono text-[10px] text-slate-300">
            {state.log.length}
          </span>
        </button>

        <button
          type="button"
          data-testid="mobile-guide-btn"
          onClick={() => {
            hapticFeedback('tap');
            setDrawerTab('guide');
          }}
          className="inline-flex min-h-[44px] flex-1 items-center justify-center gap-1.5 rounded-xl border border-slate-800 bg-obsidian-900 px-3 py-2 text-xs font-bold text-slate-200 transition active:scale-[0.98] hover:border-cyan-500/50 cursor-pointer"
        >
          <HelpCircle className="h-4 w-4 text-amber-400" />
          <span>Как играть</span>
        </button>

        {hasRecordedClip && onDownloadRecording && (
          <button
            type="button"
            data-testid="mobile-download-rec-btn"
            aria-label="Скачать видеозапись"
            title="Скачать видеозапись"
            onClick={() => {
              hapticFeedback('tap');
              onDownloadRecording();
            }}
            className="inline-flex min-h-[44px] shrink-0 items-center justify-center rounded-xl border border-emerald-500/40 bg-obsidian-900 bg-gradient-to-br from-emerald-950/45 to-emerald-950/30 px-2.5 py-2 text-emerald-300 transition active:scale-95 cursor-pointer"
          >
            <Download className="h-4 w-4" />
          </button>
        )}

        {onOpenBugReport && (
          <button
            type="button"
            data-testid="mobile-bug-report-btn"
            aria-label="Сообщить о баге"
            title="Сообщить о баге"
            onClick={() => {
              hapticFeedback('tap');
              onOpenBugReport();
            }}
            className="inline-flex min-h-[44px] shrink-0 items-center justify-center rounded-xl border border-rose-500/40 bg-obsidian-900 bg-gradient-to-br from-rose-950/45 to-rose-950/30 px-2.5 py-2 text-rose-300 transition active:scale-95 cursor-pointer"
          >
            <Bug className="h-4 w-4" />
          </button>
        )}

        {state.mode === 'chess_online' && onlineInfo && (
          <button
            type="button"
            onClick={handleShareRoom}
            className="inline-flex min-h-[44px] shrink-0 items-center gap-1.5 rounded-xl border border-emerald-500/40 bg-obsidian-900 bg-gradient-to-br from-emerald-950/45 to-emerald-950/35 px-2.5 py-2 font-mono text-[11px] font-bold text-emerald-200 transition active:scale-95 cursor-pointer"
            title="Поделиться кодом комнаты"
          >
            {onlineInfo.status === 'connected' ? (
              <Wifi className="h-3.5 w-3.5 text-emerald-400" />
            ) : (
              <WifiOff className="h-3.5 w-3.5 text-rose-400" />
            )}
            <span>{shareFeedback ?? onlineInfo.roomCode}</span>
            {shareFeedback ? (
              <Check className="h-3.5 w-3.5 text-emerald-300" />
            ) : isTouch && canNativeShare() ? (
              <Share2 className="h-3 w-3" />
            ) : (
              <Copy className="h-3 w-3" />
            )}
          </button>
        )}
      </div>

      {/* Bottom Sheet Drawer Overlay */}
      {drawerTab && (
        <div className="fixed inset-0 z-40 flex items-end justify-center lg:hidden">
          <div
            className="fixed inset-0 bg-slate-950/70 backdrop-blur-[2px]"
            onClick={() => setDrawerTab(null)}
            aria-hidden="true"
          />
          <div
            data-testid="mobile-bottom-sheet"
            role="dialog"
            aria-label={drawerTab === 'log' ? 'Лог боя' : 'Как играть'}
            className="safe-sheet-pb relative z-10 flex max-h-[68dvh] w-full max-w-lg flex-col rounded-t-3xl border-t border-x border-cyan-500/40 bg-obsidian-900 px-4 pt-3 shadow-[0_-16px_50px_rgba(0,0,0,0.8)]"
          >
            {/* Drag handle visual */}
            <div className="mx-auto mb-2.5 h-1 w-10 rounded-full bg-slate-700" />

            {/* Sheet Tabs + Close Button */}
            <div className="flex items-center justify-between gap-2 border-b border-slate-800 pb-2.5">
              <div className="grid flex-1 grid-cols-2 gap-1.5 rounded-xl border border-slate-800 bg-slate-950 p-1">
                <button
                  type="button"
                  onClick={() => setDrawerTab('log')}
                  className={`min-h-[36px] rounded-lg px-2 py-1 text-xs font-black uppercase transition cursor-pointer ${
                    drawerTab === 'log'
                      ? 'bg-cyan-500/25 text-cyan-200 ring-1 ring-cyan-400/50'
                      : 'text-slate-400'
                  }`}
                >
                  Лог боя ({state.log.length})
                </button>
                <button
                  type="button"
                  onClick={() => setDrawerTab('guide')}
                  className={`min-h-[36px] rounded-lg px-2 py-1 text-xs font-black uppercase transition cursor-pointer ${
                    drawerTab === 'guide'
                      ? 'bg-amber-500/25 text-amber-200 ring-1 ring-amber-400/50'
                      : 'text-slate-400'
                  }`}
                >
                  Как играть
                </button>
              </div>

              <button
                type="button"
                data-testid="mobile-sheet-close"
                aria-label="Закрыть панель"
                onClick={() => setDrawerTab(null)}
                className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl border border-slate-700 bg-slate-900 text-slate-300 cursor-pointer"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            {/* Sheet Body */}
            <div className="arcade-scroll mt-3 flex-1 overflow-y-auto pr-1">
              {drawerTab === 'log' ? (
                <div className="flex flex-col gap-1.5 pb-2">
                  {state.log.map((entry) => (
                    <div
                      key={entry.id}
                      className={`rounded-lg border-l-2 px-2.5 py-1.5 text-xs leading-snug ${LOG_TONE_CLASSES[entry.tone]}`}
                    >
                      <span className="mr-1.5 font-mono text-[10px] text-slate-500">
                        [{entry.turn}]
                      </span>
                      {entry.text}
                    </div>
                  ))}
                </div>
              ) : (
                <div className="pb-2">
                  <HowToPlayGuide compact initialTab={isBossMode ? 'boss' : 'basics'} />
                </div>
              )}
            </div>
          </div>
        </div>
      )}
    </>
  );
};

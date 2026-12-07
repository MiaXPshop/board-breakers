import React from 'react';
import { getAbilityCooldown, getPieceDef } from '../engine/characters';
import {
  formatActiveCooldownBadge,
  getPassiveBadgeStatus,
  getPieceStatusChips,
} from '../engine/statusMeta';
import { BossState, Minion, Obstacle, Piece } from '../engine/types';
import { useIsTouchDevice } from '../platform/device';
import { Crown, Shield, Sparkles, Swords } from 'lucide-react';

export type HoveredEntity =
  | { kind: 'piece'; piece: Piece; isBossMode: boolean }
  | { kind: 'boss'; boss: BossState }
  | { kind: 'minion'; minion: Minion }
  | { kind: 'obstacle'; obstacle: Obstacle }
  | { kind: 'lava'; turnsRemaining: number }
  | { kind: 'electrified'; turnsRemaining: number }
  | { kind: 'emp'; turnsRemaining: number };

interface PieceTooltipProps {
  entity: HoveredEntity | null;
}

const CHIP_TONE_CLASSES: Record<string, string> = {
  lime: 'bg-lime-500/20 text-lime-300 ring-1 ring-lime-400/40',
  amber: 'bg-amber-500/20 text-amber-200 ring-1 ring-amber-400/40',
  rose: 'bg-rose-500/20 text-rose-200 ring-1 ring-rose-400/40',
  sky: 'bg-sky-500/20 text-sky-200 ring-1 ring-sky-400/40',
  violet: 'bg-violet-500/20 text-violet-200 ring-1 ring-violet-400/40',
  emerald: 'bg-emerald-500/20 text-emerald-200 ring-1 ring-emerald-400/40',
  slate: 'bg-slate-700/60 text-slate-200 ring-1 ring-slate-500/40',
};

/**
 * Clean fixed-position tactical inspector tooltip strip right beneath the board
 * so hovering any unit NEVER clips offscreen or blocks clicks on adjacent squares.
 */
export const PieceTooltip: React.FC<PieceTooltipProps> = ({ entity }) => {
  const isTouch = useIsTouchDevice();

  if (!entity) {
    return (
      <div className="flex min-h-[62px] items-center justify-between rounded-xl border border-slate-800/80 bg-obsidian-950 px-3.5 py-2 text-xs text-slate-400">
        <span>
          {isTouch
            ? 'Нажмите на любую фигуру, обсидиан или босса, чтобы увидеть подробности и способности.'
            : 'Наведите на любую фигуру, обсидиан или босса, чтобы увидеть подробности и способности.'}
        </span>
        {!isTouch && (
          <span className="hidden text-slate-500 sm:inline">
            Клавиши: Q / E — способности • Esc — отмена
          </span>
        )}
      </div>
    );
  }

  if (entity.kind === 'piece') {
    const { piece, isBossMode } = entity;
    const def = getPieceDef(piece);
    const statusChips = getPieceStatusChips(piece);
    const isMulti = def.abilities.length > 1;

    return (
      <div className="flex min-h-[62px] flex-col justify-center gap-1.5 rounded-xl border border-cyan-500/35 bg-obsidian-900 px-3.5 py-2 shadow-[0_0_20px_rgba(34,211,238,0.12)]">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex flex-wrap items-center gap-1.5">
            <span className="font-bold text-white">{def.name}</span>
            <span className="rounded bg-slate-800 px-1.5 py-0.5 text-[11px] font-medium text-cyan-300">
              {def.chessRoleRu}
            </span>
            {isBossMode && piece.type === 'king' && !piece.isBossAlly && !piece.isPlayerAlly && (
              <span className="inline-flex items-center gap-1 rounded bg-amber-500/20 px-1.5 py-0.5 text-[11px] font-bold text-amber-300 ring-1 ring-amber-400/40">
                <Crown className="h-3 w-3" /> Король
              </span>
            )}
            {isBossMode && piece.isBossAlly && (
              <span className="inline-flex items-center gap-1 rounded bg-rose-500/25 px-1.5 py-0.5 text-[11px] font-bold text-rose-200 ring-1 ring-rose-400/50">
                Союзник босса
              </span>
            )}
            {isBossMode && piece.isPlayerAlly && (
              <>
                <span className="inline-flex items-center gap-1 rounded bg-sky-600/30 px-1.5 py-0.5 text-[11px] font-bold text-amber-200 ring-1 ring-amber-300/60">
                  СОЮЗНИК NPC (авто-ИИ)
                </span>
                <span className="inline-flex items-center gap-1 rounded bg-amber-500/20 px-1.5 py-0.5 text-[11px] font-bold text-amber-200 ring-1 ring-amber-400/50">
                  ⚡ Матрица: {piece.matrixCharge ?? 0}/3
                </span>
              </>
            )}
            {isBossMode && (
              <span className="inline-flex items-center gap-1 text-xs text-emerald-300">
                <Shield className="h-3.5 w-3.5" /> {piece.hp}/{piece.maxHp} HP
              </span>
            )}
            {isBossMode && (
              <span className="inline-flex items-center gap-1 text-xs text-rose-300">
                <Swords className="h-3.5 w-3.5" /> {piece.attack} АТК
              </span>
            )}
            {statusChips.map((chip) => (
              <span
                key={chip.id}
                title={chip.description}
                className={`inline-flex items-center gap-1 rounded px-1.5 py-0.5 text-[10.5px] font-bold ${
                  CHIP_TONE_CLASSES[chip.tone] ?? CHIP_TONE_CLASSES.slate
                }`}
              >
                <span>{chip.icon}</span>
                <span>{chip.label}</span>
              </span>
            ))}
          </div>

          {!isMulti && def.abilities[0] && (() => {
            const ab = def.abilities[0];
            const isPassive = ab.type === 'passive';
            const cd = getAbilityCooldown(piece, ab.id);
            const badgeText = isPassive
              ? getPassiveBadgeStatus(piece, ab).label
              : cd > 0
                ? `КД: ${cd}`
                : `Готова • ${formatActiveCooldownBadge(ab.cooldown)}`;
            return (
              <div className="flex flex-wrap items-center gap-1.5 text-xs text-slate-300">
                <Sparkles
                  className={`h-3.5 w-3.5 shrink-0 ${
                    isPassive ? 'text-amber-400' : 'text-cyan-400'
                  }`}
                />
                <span
                  className={`rounded px-1.5 py-0.5 text-[9.5px] font-black uppercase ${
                    isPassive
                      ? 'bg-amber-500/20 text-amber-300'
                      : 'bg-cyan-500/20 text-cyan-200'
                  }`}
                >
                  {badgeText}
                </span>
                <span>
                  <strong className={isPassive ? 'text-amber-300' : 'text-white'}>
                    {ab.name}:
                  </strong>{' '}
                  {ab.shortDesc}
                </span>
              </div>
            );
          })()}
        </div>

        {/* Multi-ability summary strip (passive ALWAYS first, distinct ПАССИВ / КД badges) */}
        {isMulti && (
          <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-[11px] text-slate-300">
            {def.abilities.map((ab) => {
              const isPassive = ab.type === 'passive';
              const cd = getAbilityCooldown(piece, ab.id);
              const statusText = isPassive
                ? getPassiveBadgeStatus(piece, ab).label
                : cd > 0
                  ? `КД: ${cd}`
                  : `Готова (${formatActiveCooldownBadge(ab.cooldown)})`;
              return (
                <span key={ab.id} className="inline-flex items-center gap-1">
                  <span
                    className={`rounded px-1 py-0.5 text-[9px] font-black uppercase ${
                      isPassive
                        ? 'bg-amber-500/20 text-amber-300'
                        : cd > 0
                          ? 'bg-rose-500/20 text-rose-300'
                          : 'bg-emerald-500/20 text-emerald-300'
                    }`}
                  >
                    {statusText}
                  </span>
                  <strong className={isPassive ? 'text-amber-200' : 'text-white'}>{ab.name}</strong>
                </span>
              );
            })}
          </div>
        )}
      </div>
    );
  }

  if (entity.kind === 'boss') {
    const { boss } = entity;
    return (
      <div className="flex min-h-[62px] flex-wrap items-center justify-between gap-2 rounded-xl border border-rose-500/45 bg-obsidian-900 bg-gradient-to-r from-rose-950/55 to-rose-950/35 px-3.5 py-2 shadow-[0_0_20px_rgba(244,63,94,0.18)]">
        <div className="flex items-center gap-2">
          <span className="font-black text-rose-300">{boss.name}</span>
          <span className="rounded bg-rose-900/60 px-1.5 py-0.5 text-[11px] font-semibold text-rose-200">
            {boss.subtitle}
          </span>
          <span className="text-xs font-bold text-white">
            {boss.id === 'sans'
              ? `1 HP • Увороты: ${boss.dodgeCharges}/${boss.maxDodgeCharges}`
              : `${boss.hp}/${boss.maxHp} HP • Фаза ${boss.phase}`}
          </span>
        </div>
        <span className="text-xs text-rose-200">{boss.nextIntentText}</span>
      </div>
    );
  }

  if (entity.kind === 'minion') {
    const { minion } = entity;
    return (
      <div className="flex min-h-[62px] flex-wrap items-center justify-between gap-2 rounded-xl border border-red-500/35 bg-obsidian-900 px-3.5 py-2 text-xs">
        <div className="flex items-center gap-2">
          <span className="font-bold text-rose-300">{minion.name}</span>
          <span className="text-emerald-300">
            {minion.hp}/{minion.maxHp} HP
          </span>
          <span className="text-rose-400">{minion.attack} АТК</span>
          {minion.frozenTurns > 0 && (
            <span className="rounded bg-sky-500/20 px-1.5 py-0.5 text-sky-300">Заморожен</span>
          )}
        </div>
        <span className="text-slate-300">Двигается на 1 клетку к ближайшему герою и атакует вплотную.</span>
      </div>
    );
  }

  if (entity.kind === 'lava') {
    return (
      <div className="flex min-h-[62px] flex-wrap items-center justify-between gap-2 rounded-xl border border-orange-500/50 bg-obsidian-900 px-3.5 py-2 text-xs">
        <div className="flex items-center gap-2">
          <span className="font-bold text-orange-300">🌋 Выжженная лава (Стена Плоти)</span>
          <span className="rounded bg-orange-950/80 px-1.5 py-0.5 text-orange-200 ring-1 ring-orange-400/40">
            Осталось ходов: {entity.turnsRemaining}
          </span>
        </div>
        <span className="text-slate-300">
          Непроходимая клетка после лазерного залпа Стены Плоти в режиме «Кошмар».
        </span>
      </div>
    );
  }

  if (entity.kind === 'electrified') {
    return (
      <div className="flex min-h-[62px] flex-wrap items-center justify-between gap-2 rounded-xl border border-cyan-500/50 bg-obsidian-900 px-3.5 py-2 text-xs">
        <div className="flex items-center gap-2">
          <span className="font-bold text-cyan-300">⚡ Наэлектризованная клетка (Дарт Сидиус)</span>
          <span className="rounded bg-cyan-950/80 px-1.5 py-0.5 text-cyan-200 ring-1 ring-cyan-400/40">
            Осталось ходов: {entity.turnsRemaining}
          </span>
        </div>
        <span className="text-slate-300">
          Шторм Силы («Кошмар»): клетка проходима, но при заходе бьёт током на -10 HP и разряжается.
        </span>
      </div>
    );
  }

  if (entity.kind === 'emp') {
    return (
      <div className="flex min-h-[62px] flex-wrap items-center justify-between gap-2 rounded-xl border border-fuchsia-400/55 bg-obsidian-900 px-3.5 py-2 text-xs">
        <div className="flex items-center gap-2">
          <span className="font-bold text-fuchsia-300">⚡ ЭМИ-зона (Мегатрон)</span>
          <span className="rounded bg-fuchsia-950/80 px-1.5 py-0.5 text-fuchsia-200 ring-1 ring-fuchsia-400/40">
            Осталось ходов: {entity.turnsRemaining}
          </span>
        </div>
        <span className="text-slate-300">
          Перегрузка термоядра («Кошмар»): клетка проходима, но при заходе добавляет +1 к КД активных способностей фигуры.
        </span>
      </div>
    );
  }

  const isTurret = entity.obstacle.kind === 'turret';
  const isDebris = entity.obstacle.kind === 'reality_debris';
  const isBoulder = entity.obstacle.kind === 'boulder';
  return (
    <div className="flex min-h-[62px] flex-wrap items-center justify-between gap-2 rounded-xl border border-purple-500/40 bg-obsidian-900 px-3.5 py-2 text-xs">
      <div className="flex items-center gap-2">
        <span
          className={`font-bold ${
            isTurret ? 'text-amber-300' : isDebris ? 'text-rose-300' : isBoulder ? 'text-stone-300' : 'text-purple-300'
          }`}
        >
          {isTurret
            ? 'Авто-турель (Инженер / Ящик)'
            : isDebris
              ? 'Обломок реальности (Танос)'
              : isBoulder
                ? 'Каменный валун (Кинг Конг)'
                : 'Блок обсидиана (Стив)'}
        </span>
        <span className="rounded bg-purple-900/60 px-1.5 py-0.5 text-purple-200">
          Осталось ходов: {entity.obstacle.turnsRemaining}
        </span>
      </div>
      <span className="text-slate-300">
        {isTurret
          ? 'В конце хода владельца автоматически стреляет по врагу на расстоянии 1 по прямой. Враг может её разрушить взятием.'
          : isDebris
            ? 'Временная преграда Камня Реальности Таноса: блокирует проход, но разрушается пробивными способностями.'
            : isBoulder
              ? 'Каменная глыба Кинг Конга: разрушается пробивными атаками (на «Кошмаре» рядом с Конгом наносит ему +18 HP осколками!).'
              : 'Непроходимая преграда: блокирует движение, лучи, миньонов и останавливает рывок Глаза Ктулху.'}
      </span>
    </div>
  );
};

import React from 'react';
import { CHARACTER_CATALOG, getAbilityCooldown } from '../engine/characters';
import { BossState, Minion, Obstacle, Piece } from '../engine/types';
import { useIsTouchDevice } from '../platform/device';
import { Crown, Shield, Snowflake, Sparkles, Swords, Zap } from 'lucide-react';

export type HoveredEntity =
  | { kind: 'piece'; piece: Piece; isBossMode: boolean }
  | { kind: 'boss'; boss: BossState }
  | { kind: 'minion'; minion: Minion }
  | { kind: 'obstacle'; obstacle: Obstacle };

interface PieceTooltipProps {
  entity: HoveredEntity | null;
}

/**
 * Clean fixed-position tactical inspector tooltip strip right beneath the board
 * so hovering any unit NEVER clips offscreen or blocks clicks on adjacent squares.
 */
export const PieceTooltip: React.FC<PieceTooltipProps> = ({ entity }) => {
  const isTouch = useIsTouchDevice();

  if (!entity) {
    return (
      <div className="flex min-h-[62px] items-center justify-between rounded-xl border border-slate-800/80 bg-slate-950/75 px-3.5 py-2 text-xs text-slate-400">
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
    const def = CHARACTER_CATALOG[piece.type];
    const isMulti = def.abilities.length > 1;
    return (
      <div className="flex min-h-[62px] flex-col justify-center gap-1.5 rounded-xl border border-cyan-500/35 bg-slate-900/95 px-3.5 py-2 shadow-[0_0_20px_rgba(34,211,238,0.12)]">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex flex-wrap items-center gap-2">
            <span className="font-bold text-white">{def.name}</span>
            <span className="rounded bg-slate-800 px-1.5 py-0.5 text-[11px] font-medium text-cyan-300">
              {def.chessRoleRu}
            </span>
            {isBossMode && piece.type === 'king' && (
              <span className="inline-flex items-center gap-1 rounded bg-amber-500/20 px-1.5 py-0.5 text-[11px] font-bold text-amber-300 ring-1 ring-amber-400/40">
                <Crown className="h-3 w-3" /> Король
              </span>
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
            {piece.frozenTurns > 0 && (
              <span className="inline-flex items-center gap-1 rounded bg-sky-500/20 px-1.5 py-0.5 text-[11px] font-semibold text-sky-300">
                <Snowflake className="h-3 w-3" /> Заморожен
              </span>
            )}
            {piece.sandevistanActive && (
              <span className="inline-flex items-center gap-1 rounded bg-lime-500/20 px-1.5 py-0.5 text-[11px] font-bold text-lime-300">
                <Zap className="h-3 w-3" /> Сандевистан ({piece.sandevistanMovesLeft} ход.)
              </span>
            )}
          </div>

          {!isMulti && def.abilities[0] && (
            <div className="flex items-center gap-1.5 text-xs text-slate-300">
              <Sparkles className="h-3.5 w-3.5 shrink-0 text-amber-400" />
              <span>
                <strong className="text-amber-300">{def.abilities[0].name}</strong>
                {(() => {
                  const ab = def.abilities[0];
                  const cd = getAbilityCooldown(piece, ab.id);
                  return ab.type === 'active'
                    ? cd > 0
                      ? ` (КД: ${cd})`
                      : ' (Готова)'
                    : piece.passiveUsed
                      ? ' (Потрачена)'
                      : ' (Активна)';
                })()}
                : {def.abilities[0].shortDesc}
              </span>
            </div>
          )}
        </div>

        {/* Multi-ability summary strip (e.g. Michael Myers with 3 abilities!) */}
        {isMulti && (
          <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-[11px] text-slate-300">
            {def.abilities.map((ab) => {
              const cd = getAbilityCooldown(piece, ab.id);
              const statusText =
                ab.type === 'passive'
                  ? piece.passiveUsed
                    ? 'Потрачена'
                    : 'Активна'
                  : cd > 0
                    ? `КД: ${cd}`
                    : 'Готова';
              return (
                <span key={ab.id} className="inline-flex items-center gap-1">
                  <Sparkles className="h-3 w-3 shrink-0 text-amber-400" />
                  <strong className="text-amber-300">{ab.name}</strong>
                  <span className="text-slate-400">({statusText})</span>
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
      <div className="flex min-h-[62px] flex-wrap items-center justify-between gap-2 rounded-xl border border-rose-500/45 bg-rose-950/35 px-3.5 py-2 shadow-[0_0_20px_rgba(244,63,94,0.18)]">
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
      <div className="flex min-h-[62px] flex-wrap items-center justify-between gap-2 rounded-xl border border-red-500/35 bg-slate-900/95 px-3.5 py-2 text-xs">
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

  return (
    <div className="flex min-h-[62px] flex-wrap items-center justify-between gap-2 rounded-xl border border-purple-500/40 bg-slate-900/95 px-3.5 py-2 text-xs">
      <div className="flex items-center gap-2">
        <span className="font-bold text-purple-300">Блок обсидиана (Стив)</span>
        <span className="rounded bg-purple-900/60 px-1.5 py-0.5 text-purple-200">
          Осталось ходов: {entity.obstacle.turnsRemaining}
        </span>
      </div>
      <span className="text-slate-300">
        Непроходимая преграда: блокирует движение, лучи, миньонов и останавливает рывок Глаза Ктулху.
      </span>
    </div>
  );
};

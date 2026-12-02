import {
  ALL_EIGHT_DIRS,
  BOARD_SIZE,
  addLog,
  chebyshevDist,
  formatCoord,
  getMinionAt,
  getObstacleAt,
  getPieceAt,
  inBounds,
  isBossAt,
  isCellFree,
  nextUid,
  samePos,
} from './board';
import {
  AbilityDefinition,
  CHARACTER_CATALOG,
  getAbilityCooldown,
  getAbilityDef,
  getPrimaryActiveAbility,
} from './characters';
import { damageBoss, damageMinion, eliminateChessPiece } from './combat';
import { getLegalMoves } from './moves';
import { AbilityId, GameEvent, GameState, Piece, Pos } from './types';

export interface AbilityAvailability {
  abilityId: AbilityId;
  canUse: boolean;
  reason?: string;
  targets: Pos[];
  isSelfCast: boolean;
}

/**
 * Returns whether the piece can activate the specified ability right now, and all valid target cells.
 */
export function getAbilityAvailability(
  state: GameState,
  piece: Piece,
  abilityId?: AbilityId
): AbilityAvailability {
  const resolvedDef: AbilityDefinition | undefined = abilityId
    ? getAbilityDef(piece.type, abilityId)
    : getPrimaryActiveAbility(piece.type) ?? CHARACTER_CATALOG[piece.type].abilities[0];

  if (!resolvedDef) {
    return {
      abilityId: abilityId ?? 'undying',
      canUse: false,
      reason: 'Эта способность не принадлежит выбранной фигуре',
      targets: [],
      isSelfCast: false,
    };
  }

  if (resolvedDef.type === 'passive') {
    return {
      abilityId: resolvedDef.id,
      canUse: false,
      reason: piece.passiveUsed
        ? 'Пассивка уже использована в этом бою'
        : 'Пассивная способность — срабатывает автоматически',
      targets: [],
      isSelfCast: false,
    };
  }

  const isSelfCast = Boolean(resolvedDef.selfCast);

  if (state.winner) {
    return { abilityId: resolvedDef.id, canUse: false, reason: 'Бой уже завершён', targets: [], isSelfCast };
  }
  if (piece.team !== state.activeTeam) {
    return { abilityId: resolvedDef.id, canUse: false, reason: 'Сейчас ход другой стороны', targets: [], isSelfCast };
  }
  if (piece.frozenTurns > 0) {
    return { abilityId: resolvedDef.id, canUse: false, reason: 'Фигура заморожена Силой!', targets: [], isSelfCast };
  }
  if (state.lockedPieceId && state.lockedPieceId !== piece.id) {
    return {
      abilityId: resolvedDef.id,
      canUse: false,
      reason: 'Завершите серию Сандевистана Дэвида',
      targets: [],
      isSelfCast,
    };
  }
  if (piece.sandevistanActive) {
    return {
      abilityId: resolvedDef.id,
      canUse: false,
      reason: 'Сандевистан уже активен!',
      targets: [],
      isSelfCast: true,
    };
  }
  if (state.mode === 'boss_raid') {
    if (piece.hasActedThisTurn) {
      return {
        abilityId: resolvedDef.id,
        canUse: false,
        reason: 'Герой уже действовал в этом раунде',
        targets: [],
        isSelfCast,
      };
    }
    if (state.actionPoints <= 0) {
      return {
        abilityId: resolvedDef.id,
        canUse: false,
        reason: 'Закончились очки действий (ОД)',
        targets: [],
        isSelfCast,
      };
    }
  }

  const cd = getAbilityCooldown(piece, resolvedDef.id);
  if (cd > 0) {
    return {
      abilityId: resolvedDef.id,
      canUse: false,
      reason: `Перезарядка: ещё ${cd} ход(а)`,
      targets: [],
      isSelfCast,
    };
  }

  // Self-cast: David Martinez Sandevistan
  if (resolvedDef.id === 'sandevistan') {
    const legal = getLegalMoves(state, piece);
    if (legal.length === 0) {
      return {
        abilityId: resolvedDef.id,
        canUse: false,
        reason: 'Нет доступных ходов для ускорения',
        targets: [],
        isSelfCast: true,
      };
    }
    return {
      abilityId: resolvedDef.id,
      canUse: true,
      targets: [{ ...piece.pos }],
      isSelfCast: true,
    };
  }

  const targets = computeAbilityTargets(state, piece, resolvedDef);
  if (targets.length === 0) {
    return {
      abilityId: resolvedDef.id,
      canUse: false,
      reason: 'Нет подходящих целей в радиусе действия',
      targets: [],
      isSelfCast: false,
    };
  }

  return {
    abilityId: resolvedDef.id,
    canUse: true,
    targets,
    isSelfCast: false,
  };
}

/**
 * Computes valid target squares for targeted active abilities.
 */
export function computeAbilityTargets(
  state: GameState,
  piece: Piece,
  abilityDef: AbilityDefinition
): Pos[] {
  const isBossMode = state.mode === 'boss_raid';
  const targets: Pos[] = [];

  switch (abilityDef.id) {
    case 'heat_vision': {
      // Superman: straight line (8 directions) up to range 3, blocked by first obstacle/ally
      for (const dir of ALL_EIGHT_DIRS) {
        for (let step = 1; step <= abilityDef.range; step++) {
          const p = { row: piece.pos.row + dir.row * step, col: piece.pos.col + dir.col * step };
          if (!inBounds(p)) break;
          if (getObstacleAt(state, p)) break;

          if (isBossMode && (isBossAt(state.boss, p) || getMinionAt(state, p))) {
            targets.push(p);
            break;
          }

          const occ = getPieceAt(state, p);
          if (occ) {
            if (occ.team !== piece.team) {
              targets.push(p);
            }
            break;
          }
        }
      }
      break;
    }

    case 'shadow_step': {
      // Michael Myers: teleport to ANY free cell within Chebyshev radius <= 2, ignoring pieces & obsidian
      for (let r = 0; r < BOARD_SIZE; r++) {
        for (let c = 0; c < BOARD_SIZE; c++) {
          const p = { row: r, col: c };
          if (samePos(p, piece.pos)) continue;
          if (chebyshevDist(piece.pos, p) <= abilityDef.range && isCellFree(state, p)) {
            targets.push(p);
          }
        }
      }
      break;
    }

    case 'silent_slash': {
      // Michael Myers: strike any adjacent enemy (Chebyshev <= 1) WITHOUT moving onto its tile
      for (const dir of ALL_EIGHT_DIRS) {
        const p = { row: piece.pos.row + dir.row, col: piece.pos.col + dir.col };
        if (!inBounds(p)) continue;

        if (isBossMode) {
          if (isBossAt(state.boss, p) || getMinionAt(state, p)) {
            targets.push(p);
          }
        } else {
          const occ = getPieceAt(state, p);
          if (occ && occ.team !== piece.team) {
            targets.push(p);
          }
        }
      }
      break;
    }

    case 'get_over_here': {
      // Scorpion: straight line (8 directions) up to range 3.
      // - In Crossover Chess: DO NOT highlight adjacent enemies (step === 1) so ability isn't wasted!
      // - In Boss Raid: step === 1 IS valid against Boss/Minion for 18 point-blank damage.
      for (const dir of ALL_EIGHT_DIRS) {
        for (let step = 1; step <= abilityDef.range; step++) {
          const p = { row: piece.pos.row + dir.row * step, col: piece.pos.col + dir.col * step };
          if (!inBounds(p)) break;
          if (getObstacleAt(state, p)) break;

          if (isBossMode) {
            if (isBossAt(state.boss, p) || getMinionAt(state, p)) {
              targets.push(p);
              break;
            }
            const ally = getPieceAt(state, p);
            if (ally) break;
          } else {
            const occ = getPieceAt(state, p);
            if (occ) {
              if (occ.team !== piece.team && step >= 2) {
                targets.push(p);
              }
              break;
            }
          }
        }
      }
      break;
    }

    case 'obsidian_block': {
      // Steve: any free square within Chebyshev radius 2
      for (let r = 0; r < BOARD_SIZE; r++) {
        for (let c = 0; c < BOARD_SIZE; c++) {
          const p = { row: r, col: c };
          if (samePos(p, piece.pos)) continue;
          if (chebyshevDist(piece.pos, p) <= abilityDef.range && isCellFree(state, p)) {
            targets.push(p);
          }
        }
      }
      break;
    }

    case 'force_choke': {
      // Darth Vader: any enemy piece (Chess) or Boss/Minion cell (Boss Raid) within Chebyshev radius 3
      for (let r = 0; r < BOARD_SIZE; r++) {
        for (let c = 0; c < BOARD_SIZE; c++) {
          const p = { row: r, col: c };
          if (samePos(p, piece.pos)) continue;
          if (chebyshevDist(piece.pos, p) > abilityDef.range) continue;

          if (isBossMode) {
            if (isBossAt(state.boss, p) || getMinionAt(state, p)) {
              targets.push(p);
            }
          } else {
            const occ = getPieceAt(state, p);
            if (occ && occ.team !== piece.team) {
              targets.push(p);
            }
          }
        }
      }
      break;
    }

    default:
      break;
  }

  return targets;
}

/**
 * Executes a validated active ability on the cloned state, pushing VFX/SFX/damage events.
 * Returns `{ consumedTurnAction }` (false for David's Sandevistan activation since it grants 2 actions!).
 */
export function executeAbilityOnState(
  state: GameState,
  piece: Piece,
  abilityId: AbilityId,
  targetPos: Pos | undefined,
  events: GameEvent[]
): { ok: boolean; consumedTurnAction: boolean } {
  const abilityDef = getAbilityDef(piece.type, abilityId);
  if (!abilityDef || abilityDef.type !== 'active') {
    return { ok: false, consumedTurnAction: false };
  }

  const availability = getAbilityAvailability(state, piece, abilityId);
  if (!availability.canUse) {
    return { ok: false, consumedTurnAction: false };
  }

  // Self-cast: David Martinez Sandevistan
  if (abilityDef.id === 'sandevistan') {
    piece.cooldowns[abilityDef.id] = abilityDef.cooldown;
    piece.sandevistanActive = true;
    piece.sandevistanMovesLeft = 2;
    state.lockedPieceId = piece.id;
    state.stats.abilitiesUsed += 1;

    events.push(
      { type: 'vfx_burst', kind: 'sandevistan', pos: { ...piece.pos } },
      { type: 'floating_text', pos: { ...piece.pos }, text: 'САНДЕВИСТАН!', color: 'lime' },
      { type: 'sound', sfx: 'sandevistan' }
    );
    addLog(
      state,
      'Дэвид Мартинес активирует Сандевистан! Доступно 2 действия подряд с неоновым ускорением.',
      'ability'
    );
    return { ok: true, consumedTurnAction: false };
  }

  if (!targetPos || !availability.targets.some((t) => samePos(t, targetPos))) {
    return { ok: false, consumedTurnAction: false };
  }

  piece.cooldowns[abilityDef.id] = abilityDef.cooldown;
  state.stats.abilitiesUsed += 1;
  const isBossMode = state.mode === 'boss_raid';

  switch (abilityDef.id) {
    case 'heat_vision': {
      events.push(
        { type: 'vfx_beam', kind: 'laser', from: { ...piece.pos }, to: { ...targetPos } },
        { type: 'sound', sfx: 'laser' }
      );

      if (isBossMode) {
        const minion = getMinionAt(state, targetPos);
        if (minion) {
          damageMinion(state, minion, abilityDef.bossDamage, 'Лазер Супермена', events);
        } else if (isBossAt(state.boss, targetPos)) {
          damageBoss(state, abilityDef.bossDamage, targetPos, 'Лазер Супермена', events);
        }
      } else {
        const victim = getPieceAt(state, targetPos);
        if (victim) {
          events.push({
            type: 'floating_text',
            pos: { ...targetPos },
            text: 'ЛАЗЕР!',
            color: 'red',
          });
          eliminateChessPiece(state, victim, piece, events, 'Лазер из глаз');
        }
      }
      return { ok: true, consumedTurnAction: true };
    }

    case 'shadow_step': {
      const from = { ...piece.pos };
      piece.pos = { ...targetPos };
      piece.hasMoved = true;

      events.push(
        { type: 'vfx_burst', kind: 'shadow_step', pos: from },
        { type: 'vfx_beam', kind: 'shadow_step', from, to: { ...targetPos } },
        { type: 'vfx_burst', kind: 'shadow_step', pos: { ...targetPos } },
        { type: 'move', pieceId: piece.id, from, to: { ...targetPos } },
        { type: 'floating_text', pos: { ...targetPos }, text: 'ШАГ ИЗ ТЕНИ', color: 'violet' },
        { type: 'sound', sfx: 'shadowStep' }
      );
      addLog(
        state,
        `Майкл Майерс телепортировался «Шагом из тени»: ${formatCoord(from)} → ${formatCoord(targetPos)}!`,
        'ability'
      );
      return { ok: true, consumedTurnAction: true };
    }

    case 'silent_slash': {
      events.push(
        { type: 'vfx_beam', kind: 'silent_slash', from: { ...piece.pos }, to: { ...targetPos } },
        { type: 'vfx_burst', kind: 'silent_slash', pos: { ...targetPos } },
        { type: 'sound', sfx: 'silentSlash' }
      );

      if (isBossMode) {
        const minion = getMinionAt(state, targetPos);
        if (minion) {
          damageMinion(state, minion, abilityDef.bossDamage, 'Тихий удар Майерса', events);
        } else if (isBossAt(state.boss, targetPos)) {
          damageBoss(state, abilityDef.bossDamage, targetPos, 'Тихий удар Майерса', events);
        }

        // Heal Michael Myers by +10 HP (capped at maxHp)
        const healCap = abilityDef.raidHeal ?? 10;
        const healed = Math.min(healCap, piece.maxHp - piece.hp);
        if (healed > 0) {
          piece.hp += healed;
          events.push({
            type: 'floating_text',
            pos: { ...piece.pos },
            text: `+${healed} HP`,
            color: 'lime',
          });
          addLog(
            state,
            `Тихий удар восстановил Майклу Майерсу +${healed} HP (${piece.hp}/${piece.maxHp} HP).`,
            'ability'
          );
        }
      } else {
        const victim = getPieceAt(state, targetPos);
        if (victim) {
          events.push({
            type: 'floating_text',
            pos: { ...targetPos },
            text: 'ТИХИЙ УДАР!',
            color: 'red',
          });
          eliminateChessPiece(state, victim, piece, events, 'Тихий удар');
        }
      }
      return { ok: true, consumedTurnAction: true };
    }

    case 'get_over_here': {
      const dr = Math.sign(targetPos.row - piece.pos.row);
      const dc = Math.sign(targetPos.col - piece.pos.col);
      const dist = chebyshevDist(piece.pos, targetPos);
      const pullDest: Pos = { row: piece.pos.row + dr, col: piece.pos.col + dc };

      events.push(
        { type: 'vfx_beam', kind: 'harpoon', from: { ...piece.pos }, to: { ...targetPos } },
        { type: 'floating_text', pos: { ...targetPos }, text: 'GET OVER HERE!', color: 'amber' },
        { type: 'sound', sfx: 'harpoon' }
      );

      if (isBossMode) {
        const minion = getMinionAt(state, targetPos);
        if (minion) {
          const killed = damageMinion(
            state,
            minion,
            abilityDef.bossDamage,
            'Гарпун Скорпиона',
            events
          );
          if (!killed && dist >= 2 && isCellFree(state, pullDest)) {
            minion.pos = pullDest;
            addLog(
              state,
              `Скорпион притянул ${minion.name} на клетку ${formatCoord(pullDest)}!`,
              'ability'
            );
          }
        } else if (isBossAt(state.boss, targetPos)) {
          const strikeLabel =
            dist === 1 ? 'Гарпун Скорпиона (в упор)' : 'Гарпун Скорпиона';
          damageBoss(state, abilityDef.bossDamage, targetPos, strikeLabel, events);
        }
      } else {
        const victim = getPieceAt(state, targetPos);
        if (victim && dist >= 2 && isCellFree(state, pullDest)) {
          const fromStr = formatCoord(victim.pos);
          victim.pos = pullDest;
          victim.hasMoved = true;
          addLog(
            state,
            `Скорпион притянул ${CHARACTER_CATALOG[victim.type].name} с ${fromStr} на ${formatCoord(pullDest)}!`,
            'ability'
          );
        }
      }
      return { ok: true, consumedTurnAction: true };
    }

    case 'obsidian_block': {
      state.obstacles.push({
        id: nextUid(state, 'obs'),
        pos: { ...targetPos },
        owner: piece.team,
        turnsRemaining: 2,
      });

      events.push(
        { type: 'vfx_burst', kind: 'obsidian', pos: { ...targetPos } },
        { type: 'floating_text', pos: { ...targetPos }, text: 'ОБСИДИАН', color: 'violet' },
        { type: 'sound', sfx: 'obsidian' }
      );
      addLog(
        state,
        `Стив установил Блок обсидиана на ${formatCoord(targetPos)} (на 2 хода).`,
        'ability'
      );
      return { ok: true, consumedTurnAction: true };
    }

    case 'force_choke': {
      events.push(
        { type: 'vfx_beam', kind: 'choke', from: { ...piece.pos }, to: { ...targetPos } },
        { type: 'vfx_burst', kind: 'freeze', pos: { ...targetPos } },
        { type: 'sound', sfx: 'choke' }
      );

      if (isBossMode) {
        const minion = getMinionAt(state, targetPos);
        if (minion) {
          const killed = damageMinion(
            state,
            minion,
            abilityDef.bossDamage,
            'Удушье Силой Вейдера',
            events
          );
          if (!killed) {
            minion.frozenTurns = 1;
            events.push({
              type: 'floating_text',
              pos: { ...targetPos },
              text: 'ЗАМОРОЖЕН!',
              color: 'violet',
            });
          }
        } else if (isBossAt(state.boss, targetPos)) {
          damageBoss(state, abilityDef.bossDamage, targetPos, 'Удушье Силой Вейдера', events);
          if (state.boss && !state.winner) {
            disruptOneTelegraphCell(state, events);
          }
        }
      } else {
        const victim = getPieceAt(state, targetPos);
        if (victim) {
          victim.frozenTurns = 1;
          events.push({
            type: 'floating_text',
            pos: { ...targetPos },
            text: 'ЗАМОРОЖЕН!',
            color: 'violet',
          });
          addLog(
            state,
            `Дарт Вейдер заморозил ${CHARACTER_CATALOG[victim.type].name} на ${formatCoord(targetPos)} на 1 ход!`,
            'ability'
          );
        }
      }
      return { ok: true, consumedTurnAction: true };
    }

    default:
      return { ok: false, consumedTurnAction: false };
  }
}

function disruptOneTelegraphCell(state: GameState, events: GameEvent[]): void {
  const boss = state.boss;
  if (!boss) return;

  const disruptable = boss.telegraphs.filter(
    (t) => t.kind !== 'wall_advance' && t.cells.length > 0
  );
  if (disruptable.length === 0) return;

  for (const t of disruptable) {
    const heroCellIdx = t.cells.findIndex((c) => Boolean(getPieceAt(state, c)));
    if (heroCellIdx !== -1) {
      const removed = t.cells.splice(heroCellIdx, 1)[0];
      events.push({
        type: 'floating_text',
        pos: removed,
        text: 'СРЫВ АТАКИ!',
        color: 'cyan',
      });
      addLog(
        state,
        `Сила Вейдера нейтрализовала опасный телеграф на клетке ${formatCoord(removed)}!`,
        'ability'
      );
      boss.telegraphs = boss.telegraphs.filter((z) => z.cells.length > 0);
      return;
    }
  }

  const first = disruptable[0];
  const removed = first.cells.shift();
  if (removed) {
    events.push({
      type: 'floating_text',
      pos: removed,
      text: 'СРЫВ АТАКИ!',
      color: 'cyan',
    });
  }
  boss.telegraphs = boss.telegraphs.filter((z) => z.cells.length > 0);
}

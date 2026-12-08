import {
  ALL_EIGHT_DIRS,
  addLog,
  chebyshevDist,
  formatCoord,
  getBoardSize,
  getBossAllyAt,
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
  getAbilityCooldown,
  getAbilityDef,
  getPieceDef,
  getPrimaryActiveAbility,
} from './characters';
import {
  damageBoss,
  damageBossAlly,
  damageMinion,
  destroyObstacleWithShrapnel,
  eliminateChessPiece,
  isImmuneToKnockback,
  tryBlockControlWithKrypton,
} from './combat';
import {
  avengersAbilityExecutor,
  avengersAbilityTargetProvider,
} from './factions/avengersLogic';
import {
  blackOrderAbilityExecutor,
  blackOrderAbilityTargetProvider,
} from './factions/blackOrderLogic';
import {
  cybertronAbilityExecutor,
  cybertronAbilityTargetProvider,
} from './factions/cybertronLogic';
import {
  madnessAbilityExecutor,
  madnessAbilityTargetProvider,
} from './factions/madnessLogic';
import {
  planetOfApesAbilityExecutor,
  planetOfApesAbilityTargetProvider,
} from './factions/planetOfApesLogic';
import {
  skibidiAbilityExecutor,
  skibidiAbilityTargetProvider,
} from './factions/skibidiLogic';
import {
  starWarsAbilityExecutor,
  starWarsAbilityTargetProvider,
} from './factions/starWarsLogic';
import { tf2AbilityExecutor, tf2AbilityTargetProvider } from './factions/tf2Logic';
import { getLegalMoves } from './moves';
import { AbilityId, GameEvent, GameState, Piece, Pos } from './types';

export interface AbilityAvailability {
  abilityId: AbilityId;
  canUse: boolean;
  reason?: string;
  targets: Pos[];
  isSelfCast: boolean;
  twoStepTarget?: boolean;
}

const factionTargetProviders = [
  tf2AbilityTargetProvider,
  madnessAbilityTargetProvider,
  starWarsAbilityTargetProvider,
  blackOrderAbilityTargetProvider,
  avengersAbilityTargetProvider,
  cybertronAbilityTargetProvider,
  planetOfApesAbilityTargetProvider,
  skibidiAbilityTargetProvider,
];
const factionExecutors = [
  tf2AbilityExecutor,
  madnessAbilityExecutor,
  starWarsAbilityExecutor,
  blackOrderAbilityExecutor,
  avengersAbilityExecutor,
  cybertronAbilityExecutor,
  planetOfApesAbilityExecutor,
  skibidiAbilityExecutor,
];

/**
 * Returns whether the piece can activate the specified ability right now, and all valid target cells.
 */
export function getAbilityAvailability(
  state: GameState,
  piece: Piece,
  abilityId?: AbilityId
): AbilityAvailability {
  const def = getPieceDef(piece);
  const resolvedDef: AbilityDefinition | undefined = abilityId
    ? getAbilityDef(piece, abilityId)
    : getPrimaryActiveAbility(piece) ?? def.abilities[0];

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
    const cdText =
      resolvedDef.id === 'kryptonian_resilience' && (piece.kryptonPassiveCd ?? 0) > 0
        ? `Перезарядка: ещё ${piece.kryptonPassiveCd} ход(а)`
        : resolvedDef.id === 'sith_armor' && (piece.sithArmorCd ?? 0) > 0
          ? `Перезарядка: ещё ${piece.sithArmorCd} ход(а)`
          : resolvedDef.id === 'menacing_aura' && (piece.menacingShieldCd ?? 0) > 0
            ? `Перезарядка щита: ещё ${piece.menacingShieldCd} ход(а)`
            : resolvedDef.id === 'sw_imperial_drill' && (piece.imperialDrillCd ?? 0) > 0
              ? `Перезарядка прикрытия: ещё ${piece.imperialDrillCd} ход(а)`
              : resolvedDef.id === 'sw_soresu_master' && (piece.soresuCd ?? 0) > 0
                ? `Перезарядка Соресу: ещё ${piece.soresuCd} ход(а)`
                : resolvedDef.id === 'bo_immortal_glaive' && piece.glaiveReviveUsed
                  ? 'Спасение глефой уже потрачено в этом бою'
                  : resolvedDef.id === 'av_spider_sense' && (piece.spiderSenseCd ?? 0) > 0
                    ? `Перезарядка Паучьего чутья: ещё ${piece.spiderSenseCd} ход(а)`
                    : resolvedDef.id === 'av_cloak_levitation' && (piece.mysticShieldCd ?? 0) > 0
                      ? `Перезарядка щита: ещё ${piece.mysticShieldCd} ход(а)`
                      : resolvedDef.id === 'cyb_drone_formation' && (piece.vehiconShieldCd ?? 0) > 0
                        ? `Перезарядка строя: ещё ${piece.vehiconShieldCd} ход(а)`
                        : resolvedDef.id === 'cyb_nimble_scout' && (piece.beeDodgeCd ?? 0) > 0
                          ? `Перезарядка уклонения: ещё ${piece.beeDodgeCd} ход(а)`
                          : resolvedDef.id === 'ape_pack_stealth' && (piece.apeStealthCd ?? 0) > 0
                            ? `Перезарядка маскировки: ещё ${piece.apeStealthCd} ход(а)`
                            : resolvedDef.id === 'sk_hyperspeed' && (piece.glitchDodgeCd ?? 0) > 0
                              ? `Перезарядка гиперскорости: ещё ${piece.glitchDodgeCd} ход(а)`
                              : piece.passiveUsed &&
                                  (resolvedDef.id === 'undying' ||
                                    resolvedDef.id === 'mc_salvation' ||
                                    resolvedDef.id === 'sw_force_wisdom' ||
                                    resolvedDef.id === 'bo_tk_barrier' ||
                                    resolvedDef.id === 'av_nano_armor' ||
                                    resolvedDef.id === 'cyb_acoustic_barrier' ||
                                    resolvedDef.id === 'ape_together_strong' ||
                                    resolvedDef.id === 'sk_titan_resilience')
                                ? 'Пассивка уже использована в этом бою'
                                : 'Пассивная способность — срабатывает автоматически';
    return {
      abilityId: resolvedDef.id,
      canUse: false,
      reason: cdText,
      targets: [],
      isSelfCast: false,
    };
  }

  const isSelfCast = Boolean(resolvedDef.selfCast);

  if (state.winner) {
    return { abilityId: resolvedDef.id, canUse: false, reason: 'Бой уже завершён', targets: [], isSelfCast };
  }
  if (piece.isPlayerAlly) {
    return {
      abilityId: resolvedDef.id,
      canUse: false,
      reason: 'Автономный союзник действует самостоятельно в конце хода',
      targets: [],
      isSelfCast,
    };
  }
  if (piece.team !== state.activeTeam) {
    return { abilityId: resolvedDef.id, canUse: false, reason: 'Сейчас ход другой стороны', targets: [], isSelfCast };
  }
  if (piece.frozenTurns > 0 || (piece.stunnedTurns ?? 0) > 0) {
    return { abilityId: resolvedDef.id, canUse: false, reason: 'Фигура обездвижена!', targets: [], isSelfCast };
  }
  if ((piece.reloadTurns ?? 0) > 0) {
    return { abilityId: resolvedDef.id, canUse: false, reason: 'Перезарядка снайпера (1 ход)', targets: [], isSelfCast };
  }
  if (piece.webbedStage === 1) {
    return { abilityId: resolvedDef.id, canUse: false, reason: 'Фигура застряла в паутине!', targets: [], isSelfCast };
  }
  if (state.lockedPieceId && state.lockedPieceId !== piece.id) {
    return {
      abilityId: resolvedDef.id,
      canUse: false,
      reason: 'Завершите серию ускоренных действий',
      targets: [],
      isSelfCast,
    };
  }
  if (piece.sandevistanActive) {
    return {
      abilityId: resolvedDef.id,
      canUse: false,
      reason: 'Серия ускорения уже активна!',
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

  // Self-cast: Steve TNT Blast (valid if any enemy, enemy obstacle/turret, boss, or minion within radius 1)
  if (resolvedDef.id === 'tnt_blast') {
    const hasBlastTarget = computeTntAffectedCells(state, piece).length > 0;
    if (!hasBlastTarget) {
      return {
        abilityId: resolvedDef.id,
        canUse: false,
        reason: 'Рядом нет врагов или препятствий для подрыва ТНТ',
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

  // Check registered faction ability target providers (TF2 / Madness)
  for (const provider of factionTargetProviders) {
    const res = provider(state, piece, resolvedDef);
    if (res.handled) {
      const targets = res.targets ?? [];
      const canUse = res.canUse ?? (isSelfCast ? true : targets.length > 0);
      return {
        abilityId: resolvedDef.id,
        canUse,
        reason: canUse ? undefined : (res.reason ?? 'Нет подходящих целей в радиусе действия'),
        targets,
        isSelfCast,
        twoStepTarget: resolvedDef.twoStepTarget,
      };
    }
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
    twoStepTarget: resolvedDef.twoStepTarget,
  };
}

function computeTntAffectedCells(state: GameState, piece: Piece): Pos[] {
  const boardSize = getBoardSize(state);
  const isBossMode = state.mode === 'boss_raid';
  const hitCells: Pos[] = [];

  for (const dir of ALL_EIGHT_DIRS) {
    const p = { row: piece.pos.row + dir.row, col: piece.pos.col + dir.col };
    if (!inBounds(p, boardSize)) continue;

    if (getObstacleAt(state, p)) {
      hitCells.push(p);
      continue;
    }
    if (isBossMode && (isBossAt(state.boss, p) || getMinionAt(state, p) || getBossAllyAt(state, p))) {
      hitCells.push(p);
      continue;
    }
    const occ = getPieceAt(state, p);
    if (occ && occ.team !== piece.team) {
      hitCells.push(p);
    }
  }
  return hitCells;
}

/**
 * Computes valid target squares for targeted Crossover active abilities.
 */
export function computeAbilityTargets(
  state: GameState,
  piece: Piece,
  abilityDef: AbilityDefinition
): Pos[] {
  const isBossMode = state.mode === 'boss_raid';
  const boardSize = getBoardSize(state);
  const targets: Pos[] = [];

  switch (abilityDef.id) {
    case 'heat_vision':
    case 'saber_throw':
    case 'arm_cannon': {
      // Straight line (8 directions) up to abilityDef.range, blocked by first obstacle/ally
      for (const dir of ALL_EIGHT_DIRS) {
        for (let step = 1; step <= abilityDef.range; step++) {
          const p = { row: piece.pos.row + dir.row * step, col: piece.pos.col + dir.col * step };
          if (!inBounds(p, boardSize)) break;
          if (getObstacleAt(state, p)) break;

          if (isBossMode && (isBossAt(state.boss, p) || getMinionAt(state, p) || getBossAllyAt(state, p))) {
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

    case 'frost_breath': {
      // Superman Frost Breath: any enemy (or boss/minion) within Chebyshev radius 2
      for (let r = 0; r < boardSize; r++) {
        for (let c = 0; c < boardSize; c++) {
          const p = { row: r, col: c };
          if (samePos(p, piece.pos)) continue;
          if (chebyshevDist(piece.pos, p) > abilityDef.range) continue;

          if (isBossMode) {
            if (isBossAt(state.boss, p) || getMinionAt(state, p) || getBossAllyAt(state, p)) {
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

    case 'shadow_step': {
      // Michael Myers: teleport to ANY free cell within Chebyshev radius <= 2, ignoring pieces & obsidian
      for (let r = 0; r < boardSize; r++) {
        for (let c = 0; c < boardSize; c++) {
          const p = { row: r, col: c };
          if (samePos(p, piece.pos)) continue;
          if (chebyshevDist(piece.pos, p) <= abilityDef.range && isCellFree(state, p)) {
            targets.push(p);
          }
        }
      }
      break;
    }

    case 'fire_teleport': {
      // Scorpion Fire Teleport: any free cell within Chebyshev radius 3 that is ADJACENT to an enemy/boss/minion
      for (let r = 0; r < boardSize; r++) {
        for (let c = 0; c < boardSize; c++) {
          const p = { row: r, col: c };
          if (samePos(p, piece.pos)) continue;
          if (chebyshevDist(piece.pos, p) > abilityDef.range) continue;
          if (!isCellFree(state, p)) continue;

          const nearHostile = ALL_EIGHT_DIRS.some((d) => {
            const adj = { row: p.row + d.row, col: p.col + d.col };
            if (!inBounds(adj, boardSize)) return false;
            if (isBossMode) {
              return (
                isBossAt(state.boss, adj) ||
                Boolean(getMinionAt(state, adj)) ||
                Boolean(getBossAllyAt(state, adj))
              );
            }
            const occ = getPieceAt(state, adj);
            return Boolean(occ && occ.team !== piece.team);
          });

          if (nearHostile) {
            targets.push(p);
          }
        }
      }
      break;
    }

    case 'silent_slash': {
      for (const dir of ALL_EIGHT_DIRS) {
        const p = { row: piece.pos.row + dir.row, col: piece.pos.col + dir.col };
        if (!inBounds(p, boardSize)) continue;

        if (isBossMode) {
          if (isBossAt(state.boss, p) || getMinionAt(state, p) || getBossAllyAt(state, p)) {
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
      for (const dir of ALL_EIGHT_DIRS) {
        for (let step = 1; step <= abilityDef.range; step++) {
          const p = { row: piece.pos.row + dir.row * step, col: piece.pos.col + dir.col * step };
          if (!inBounds(p, boardSize)) break;
          if (getObstacleAt(state, p)) break;

          if (isBossMode) {
            if (isBossAt(state.boss, p) || getMinionAt(state, p) || getBossAllyAt(state, p)) {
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
      for (let r = 0; r < boardSize; r++) {
        for (let c = 0; c < boardSize; c++) {
          const p = { row: r, col: c };
          if (samePos(p, piece.pos)) continue;
          if (chebyshevDist(piece.pos, p) <= abilityDef.range && isCellFree(state, p)) {
            targets.push(p);
          }
        }
      }
      break;
    }

    case 'force_choke':
    case 'star_platinum_the_world': {
      for (let r = 0; r < boardSize; r++) {
        for (let c = 0; c < boardSize; c++) {
          const p = { row: r, col: c };
          if (samePos(p, piece.pos)) continue;
          if (chebyshevDist(piece.pos, p) > abilityDef.range) continue;

          if (isBossMode) {
            if (isBossAt(state.boss, p) || getMinionAt(state, p) || getBossAllyAt(state, p)) {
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

    case 'ora_rush': {
      // Star Platinum Ora-Ora: 8 straight directions, range 1–2; can smash obsidian/turrets OR enemies/boss
      for (const dir of ALL_EIGHT_DIRS) {
        for (let step = 1; step <= abilityDef.range; step++) {
          const p = { row: piece.pos.row + dir.row * step, col: piece.pos.col + dir.col * step };
          if (!inBounds(p, boardSize)) break;

          const obs = getObstacleAt(state, p);
          if (obs) {
            if (!isBossMode || obs.owner !== piece.team) {
              targets.push(p);
            }
            break;
          }

          if (isBossMode && (isBossAt(state.boss, p) || getMinionAt(state, p) || getBossAllyAt(state, p))) {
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

    default:
      break;
  }

  return targets;
}

/**
 * Executes a validated active ability on the cloned state, pushing VFX/SFX/damage events.
 */
export function executeAbilityOnState(
  state: GameState,
  piece: Piece,
  abilityId: AbilityId,
  targetPos: Pos | undefined,
  events: GameEvent[],
  secondaryTarget?: Pos
): { ok: boolean; consumedTurnAction: boolean } {
  const abilityDef = getAbilityDef(piece, abilityId);
  if (!abilityDef || abilityDef.type !== 'active') {
    return { ok: false, consumedTurnAction: false };
  }

  const availability = getAbilityAvailability(state, piece, abilityId);
  if (!availability.canUse) {
    return { ok: false, consumedTurnAction: false };
  }

  // Delegate to TF2 / Madness faction executors if registered
  for (const executor of factionExecutors) {
    const res = executor(state, piece, abilityDef, targetPos, secondaryTarget, events);
    if (res.handled) {
      return { ok: res.ok, consumedTurnAction: res.consumedTurnAction };
    }
  }

  const isBossMode = state.mode === 'boss_raid';
  const boardSize = getBoardSize(state);

  // Self-cast: David Martinez Sandevistan
  if (abilityDef.id === 'sandevistan') {
    piece.cooldowns[abilityDef.id] = abilityDef.cooldown;
    piece.sandevistanActive = true;
    piece.sandevistanMovesLeft = 2;
    state.lockedPieceId = piece.id;
    state.extraActionSource = 'sandevistan';
    state.stats.abilitiesUsed += 1;

    events.push(
      { type: 'vfx_burst', kind: 'sandevistan', pos: { ...piece.pos } },
      { type: 'floating_text', pos: { ...piece.pos }, text: 'САНДЕВИСТАН!', color: 'lime' },
      { type: 'sound', sfx: 'sandevistan' }
    );
    addLog(
      state,
      'Дэвид Мартинес активирует Сандевистан! Доступно 2 действия подряд с ускорением.',
      'ability'
    );
    return { ok: true, consumedTurnAction: false };
  }

  // Self-cast: Steve TNT Blast
  if (abilityDef.id === 'tnt_blast') {
    piece.cooldowns[abilityDef.id] = abilityDef.cooldown;
    state.stats.abilitiesUsed += 1;

    events.push(
      { type: 'vfx_burst', kind: 'explosion', pos: { ...piece.pos } },
      { type: 'floating_text', pos: { ...piece.pos }, text: 'ТНТ ВЗРЫВ!', color: 'red' },
      { type: 'sound', sfx: 'explosion' }
    );

    let hitBossOnce = false;
    for (const dir of ALL_EIGHT_DIRS) {
      if (state.winner) break;
      const p = { row: piece.pos.row + dir.row, col: piece.pos.col + dir.col };
      if (!inBounds(p, boardSize)) continue;

      const obs = getObstacleAt(state, p);
      if (obs) {
        destroyObstacleWithShrapnel(state, obs, 'Взрыв ТНТ Стива', events);
      }

      if (isBossMode) {
        const minion = getMinionAt(state, p);
        const bossAlly = getBossAllyAt(state, p);
        if (minion) {
          damageMinion(state, minion, abilityDef.bossDamage, 'Взрыв ТНТ Стива', events);
        } else if (bossAlly) {
          damageBossAlly(state, bossAlly, abilityDef.bossDamage, 'Взрыв ТНТ Стива', events);
        } else if (!hitBossOnce && isBossAt(state.boss, p)) {
          hitBossOnce = true;
          damageBoss(state, abilityDef.bossDamage, p, 'Взрыв ТНТ Стива', events);
        }
      } else {
        const victim = getPieceAt(state, p);
        if (victim && victim.team !== piece.team) {
          eliminateChessPiece(state, victim, piece, events, 'Взрыв ТНТ', {
            isExplosion: true,
            isIndirect: true,
          });
        }
      }
    }
    addLog(state, `Стив подорвал ТНТ вокруг ${formatCoord(piece.pos, boardSize)}!`, 'ability');
    return { ok: true, consumedTurnAction: true };
  }

  if (!targetPos || !availability.targets.some((t) => samePos(t, targetPos))) {
    return { ok: false, consumedTurnAction: false };
  }

  piece.cooldowns[abilityDef.id] = abilityDef.cooldown;
  state.stats.abilitiesUsed += 1;

  switch (abilityDef.id) {
    case 'heat_vision':
    case 'saber_throw':
    case 'arm_cannon': {
      const beamKind =
        abilityDef.id === 'saber_throw'
          ? 'saber_throw'
          : abilityDef.id === 'arm_cannon'
            ? 'arm_cannon'
            : 'laser';
      const label =
        abilityDef.id === 'saber_throw'
          ? 'Бросок меча'
          : abilityDef.id === 'arm_cannon'
            ? 'Выстрел из пушки'
            : 'Лазер из глаз';
      const floatText =
        abilityDef.id === 'saber_throw'
          ? 'СВЕТОВОЙ МЕЧ!'
          : abilityDef.id === 'arm_cannon'
            ? 'ВЫСТРЕЛ!'
            : 'ЛАЗЕР!';

      events.push(
        { type: 'vfx_beam', kind: beamKind, from: { ...piece.pos }, to: { ...targetPos } },
        {
          type: 'sound',
          sfx:
            abilityDef.id === 'saber_throw'
              ? 'silentSlash'
              : abilityDef.id === 'arm_cannon'
                ? 'armCannon'
                : 'laser',
        }
      );

      if (isBossMode) {
        const minion = getMinionAt(state, targetPos);
        const bossAlly = getBossAllyAt(state, targetPos);
        if (minion) {
          damageMinion(state, minion, abilityDef.bossDamage, label, events);
        } else if (bossAlly) {
          damageBossAlly(state, bossAlly, abilityDef.bossDamage, label, events);
        } else if (isBossAt(state.boss, targetPos)) {
          damageBoss(state, abilityDef.bossDamage, targetPos, label, events);
        }
      } else {
        const victim = getPieceAt(state, targetPos);
        if (victim) {
          events.push({
            type: 'floating_text',
            pos: { ...targetPos },
            text: floatText,
            color: abilityDef.id === 'arm_cannon' ? 'cyan' : 'red',
          });
          eliminateChessPiece(state, victim, piece, events, label);
        }
      }
      return { ok: true, consumedTurnAction: true };
    }

    case 'frost_breath': {
      events.push(
        { type: 'vfx_beam', kind: 'frost_cone', from: { ...piece.pos }, to: { ...targetPos } },
        { type: 'vfx_burst', kind: 'freeze', pos: { ...targetPos } },
        { type: 'sound', sfx: 'iceFreeze' }
      );

      if (isBossMode) {
        const minion = getMinionAt(state, targetPos);
        const bossAlly = getBossAllyAt(state, targetPos);
        if (minion) {
          const killed = damageMinion(state, minion, abilityDef.bossDamage, 'Ледяное дыхание', events);
          if (!killed) {
            minion.frozenTurns = 1;
            events.push({ type: 'floating_text', pos: { ...targetPos }, text: 'ЗАМОРОЖЕН!', color: 'cyan' });
          }
        } else if (bossAlly) {
          const killed = damageBossAlly(state, bossAlly, abilityDef.bossDamage, 'Ледяное дыхание', events);
          if (!killed) {
            bossAlly.frozenTurns = 1;
            events.push({ type: 'floating_text', pos: { ...targetPos }, text: 'ЗАМОРОЖЕН!', color: 'cyan' });
          }
        } else if (isBossAt(state.boss, targetPos)) {
          damageBoss(state, abilityDef.bossDamage, targetPos, 'Ледяное дыхание Супермена', events);
        }
      } else {
        const victim = getPieceAt(state, targetPos);
        if (victim && !tryBlockControlWithKrypton(state, victim, events)) {
          victim.frozenTurns = 1;
          events.push({ type: 'floating_text', pos: { ...targetPos }, text: 'ЛЁД!', color: 'cyan' });
          addLog(
            state,
            `Супермен заморозил ${getPieceDef(victim).name} Ледяным дыханием на 1 ход!`,
            'ability'
          );
        }
      }
      return { ok: true, consumedTurnAction: true };
    }

    case 'shadow_step': {
      const from = { ...piece.pos };
      piece.pos = { ...targetPos };
      piece.hasMoved = true;
      state.lastMove = { from, to: { ...targetPos }, kind: 'teleport', pieceId: piece.id };

      events.push(
        { type: 'vfx_burst', kind: 'shadow_step', pos: from },
        { type: 'vfx_beam', kind: 'shadow_step', from, to: { ...targetPos } },
        { type: 'vfx_burst', kind: 'shadow_step', pos: { ...targetPos } },
        { type: 'move', pieceId: piece.id, from, to: { ...targetPos }, teleport: true },
        { type: 'floating_text', pos: { ...targetPos }, text: 'ШАГ ИЗ ТЕНИ', color: 'violet' },
        { type: 'sound', sfx: 'shadowStep' }
      );
      addLog(
        state,
        `Майкл Майерс телепортировался «Шагом из тени»: ${formatCoord(from, boardSize)} → ${formatCoord(targetPos, boardSize)}!`,
        'ability'
      );
      return { ok: true, consumedTurnAction: true };
    }

    case 'fire_teleport': {
      const from = { ...piece.pos };
      piece.pos = { ...targetPos };
      piece.hasMoved = true;
      state.lastMove = { from, to: { ...targetPos }, kind: 'teleport', pieceId: piece.id };

      events.push(
        { type: 'vfx_burst', kind: 'hellfire', pos: from },
        { type: 'vfx_beam', kind: 'fire_trail', from, to: { ...targetPos } },
        { type: 'vfx_burst', kind: 'hellfire', pos: { ...targetPos } },
        { type: 'move', pieceId: piece.id, from, to: { ...targetPos }, teleport: true },
        { type: 'floating_text', pos: { ...targetPos }, text: 'ОГНЕННЫЙ ТЕЛЕПОРТ!', color: 'amber' },
        { type: 'sound', sfx: 'waterWind' }
      );
      addLog(
        state,
        `Скорпион совершил Огненный телепорт: ${formatCoord(from, boardSize)} → ${formatCoord(targetPos, boardSize)}!`,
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
        const bossAlly = getBossAllyAt(state, targetPos);
        if (minion) {
          damageMinion(state, minion, abilityDef.bossDamage, 'Тихий удар Майерса', events);
        } else if (bossAlly) {
          damageBossAlly(state, bossAlly, abilityDef.bossDamage, 'Тихий удар Майерса', events);
        } else if (isBossAt(state.boss, targetPos)) {
          damageBoss(state, abilityDef.bossDamage, targetPos, 'Тихий удар Майерса', events);
        }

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
        const bossAlly = getBossAllyAt(state, targetPos);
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
              `Скорпион притянул ${minion.name} на клетку ${formatCoord(pullDest, boardSize)}!`,
              'ability'
            );
          }
        } else if (bossAlly) {
          const killed = damageBossAlly(
            state,
            bossAlly,
            abilityDef.bossDamage,
            'Гарпун Скорпиона',
            events
          );
          if (!killed && dist >= 2 && !isImmuneToKnockback(bossAlly, state) && isCellFree(state, pullDest)) {
            bossAlly.pos = pullDest;
          }
        } else if (isBossAt(state.boss, targetPos)) {
          const strikeLabel =
            dist === 1 ? 'Гарпун Скорпиона (в упор)' : 'Гарпун Скорпиона';
          damageBoss(state, abilityDef.bossDamage, targetPos, strikeLabel, events);
        }
      } else {
        const victim = getPieceAt(state, targetPos);
        if (victim && dist >= 2 && isCellFree(state, pullDest)) {
          if (isImmuneToKnockback(victim)) {
            events.push({
              type: 'floating_text',
              pos: { ...victim.pos },
              text: 'АЛМАЗНАЯ БРОНЯ!',
              color: 'cyan',
            });
            addLog(state, 'Алмазная броня Стива не дала Скорпиону притянуть его гарпуном!', 'ability');
          } else {
            const fromStr = formatCoord(victim.pos, boardSize);
            const oldPos = { ...victim.pos };
            victim.pos = pullDest;
            victim.hasMoved = true;
            state.lastMove = { from: oldPos, to: pullDest, kind: 'move', pieceId: victim.id };
            addLog(
              state,
              `Скорпион притянул ${getPieceDef(victim).name} с ${fromStr} на ${formatCoord(pullDest, boardSize)}!`,
              'ability'
            );
          }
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
        kind: 'obsidian',
      });

      events.push(
        { type: 'vfx_burst', kind: 'obsidian', pos: { ...targetPos } },
        { type: 'floating_text', pos: { ...targetPos }, text: 'ОБСИДИАН', color: 'violet' },
        { type: 'sound', sfx: 'obsidian' }
      );
      addLog(
        state,
        `Стив установил Блок обсидиана на ${formatCoord(targetPos, boardSize)} (на 2 хода).`,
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
        const bossAlly = getBossAllyAt(state, targetPos);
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
        } else if (bossAlly) {
          const killed = damageBossAlly(
            state,
            bossAlly,
            abilityDef.bossDamage,
            'Удушье Силой Вейдера',
            events
          );
          if (!killed) {
            bossAlly.frozenTurns = 1;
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
          if (!tryBlockControlWithKrypton(state, victim, events)) {
            victim.frozenTurns = 1;
            events.push({
              type: 'floating_text',
              pos: { ...targetPos },
              text: 'ЗАМОРОЖЕН!',
              color: 'violet',
            });
            addLog(
              state,
              `Дарт Вейдер заморозил ${getPieceDef(victim).name} на ${formatCoord(targetPos, boardSize)} на 1 ход!`,
              'ability'
            );
          }
        }
      }
      return { ok: true, consumedTurnAction: true };
    }

    case 'ora_rush': {
      events.push(
        { type: 'vfx_beam', kind: 'ora_rush', from: { ...piece.pos }, to: { ...targetPos } },
        { type: 'vfx_burst', kind: 'menacing', pos: { ...piece.pos } },
        { type: 'floating_text', pos: { ...targetPos }, text: 'ОРА-ОРА!', color: 'violet' },
        { type: 'sound', sfx: 'bossHit' }
      );

      const obs = getObstacleAt(state, targetPos);
      if (obs) {
        destroyObstacleWithShrapnel(state, obs, 'Серия «Ора-Ора» Джотаро', events);
        return { ok: true, consumedTurnAction: true };
      }

      if (isBossMode) {
        const minion = getMinionAt(state, targetPos);
        const bossAlly = getBossAllyAt(state, targetPos);
        if (minion) {
          damageMinion(state, minion, abilityDef.bossDamage, 'Ора-Ора (Star Platinum)', events);
        } else if (bossAlly) {
          damageBossAlly(state, bossAlly, abilityDef.bossDamage, 'Ора-Ора (Star Platinum)', events);
        } else if (isBossAt(state.boss, targetPos)) {
          damageBoss(state, abilityDef.bossDamage, targetPos, 'Ора-Ора (Star Platinum)', events);
        }
      } else {
        const victim = getPieceAt(state, targetPos);
        if (victim) {
          eliminateChessPiece(state, victim, piece, events, 'Ора-Ора (Star Platinum)', {
            pierceArmor: true,
          });
        }
      }
      return { ok: true, consumedTurnAction: true };
    }

    case 'star_platinum_the_world': {
      events.push(
        { type: 'vfx_burst', kind: 'time_stop', pos: { ...targetPos } },
        { type: 'vfx_burst', kind: 'menacing', pos: { ...piece.pos } },
        { type: 'floating_text', pos: { ...targetPos }, text: 'THE WORLD!', color: 'violet' },
        { type: 'sound', sfx: 'sandevistan' }
      );

      if (isBossMode) {
        const minion = getMinionAt(state, targetPos);
        const bossAlly = getBossAllyAt(state, targetPos);
        if (minion) {
          const killed = damageMinion(
            state,
            minion,
            abilityDef.bossDamage,
            'Star Platinum: The World',
            events
          );
          if (!killed) {
            minion.frozenTurns = 1;
            events.push({
              type: 'floating_text',
              pos: { ...targetPos },
              text: 'ВРЕМЯ ОСТАНОВЛЕНО!',
              color: 'violet',
            });
          }
        } else if (bossAlly) {
          const killed = damageBossAlly(
            state,
            bossAlly,
            abilityDef.bossDamage,
            'Star Platinum: The World',
            events
          );
          if (!killed) {
            bossAlly.frozenTurns = 1;
            events.push({
              type: 'floating_text',
              pos: { ...targetPos },
              text: 'ВРЕМЯ ОСТАНОВЛЕНО!',
              color: 'violet',
            });
          }
        } else if (isBossAt(state.boss, targetPos)) {
          damageBoss(state, abilityDef.bossDamage, targetPos, 'Star Platinum: The World', events);
          if (state.boss && !state.winner) {
            disruptOneTelegraphCell(state, events, 'Остановка времени Джотаро');
          }
        }
        // In Boss Raid, stopping time marks Jotaro as acted without spending squad AP (+1 ally action!)
        piece.hasActedThisTurn = true;
        addLog(
          state,
          'Джотаро остановил время (Star Platinum: The World) — ОД отряда сохранены!',
          'ability'
        );
        return { ok: true, consumedTurnAction: false };
      }

      const victim = getPieceAt(state, targetPos);
      if (victim) {
        if (!tryBlockControlWithKrypton(state, victim, events)) {
          victim.frozenTurns = 1;
          events.push({
            type: 'floating_text',
            pos: { ...targetPos },
            text: 'ОСТАНОВКА ВРЕМЕНИ!',
            color: 'violet',
          });
          addLog(
            state,
            `Джотаро остановил время для ${getPieceDef(victim).name} на ${formatCoord(targetPos, boardSize)} (1 ход)!`,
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

function disruptOneTelegraphCell(
  state: GameState,
  events: GameEvent[],
  sourceName = 'Сила Вейдера'
): void {
  const boss = state.boss;
  if (!boss) return;

  const disruptable = boss.telegraphs.filter(
    (t) => t.kind !== 'wall_advance' && t.cells.length > 0
  );
  if (disruptable.length === 0) return;

  for (const t of disruptable) {
    const heroCellIdx = t.cells.findIndex((c) => {
      const p = getPieceAt(state, c);
      return Boolean(p && !p.isBossAlly);
    });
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
        `${sourceName} нейтрализовала опасный телеграф на клетке ${formatCoord(removed)}!`,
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

/**
 * Shared Step-2 target generator for all 2-step abilities (`tf2_swap`, `mc_hypnosis`,
 * `sw_force_meditation`, `bo_tk_throw`, `bo_telepathic_stun`, `av_sling_portal`).
 * Used by App.tsx UI, Chess AI, and Boss Raid tests so target rules never diverge.
 */
export function getSecondaryAbilityTargets(
  state: GameState,
  piece: Piece,
  abilityId: AbilityId,
  firstTarget: Pos
): Pos[] {
  const boardSize = getBoardSize(state);
  const res: Pos[] = [];

  if (abilityId === 'tf2_swap') {
    return state.pieces
      .filter((p) => p.team === piece.team && !p.isPlayerAlly && !samePos(p.pos, firstTarget))
      .map((p) => ({ ...p.pos }));
  }

  if (abilityId === 'mc_hypnosis') {
    for (const d of ALL_EIGHT_DIRS) {
      const p = { row: firstTarget.row + d.row, col: firstTarget.col + d.col };
      if (inBounds(p, boardSize)) res.push(p);
    }
    return res;
  }

  if (abilityId === 'sw_force_meditation') {
    // Same cell = meditate in place; any free cell within Chebyshev 2 = Force Reposition!
    res.push({ ...firstTarget });
    for (let r = 0; r < boardSize; r++) {
      for (let c = 0; c < boardSize; c++) {
        const p = { row: r, col: c };
        if (samePos(p, firstTarget)) continue;
        if (chebyshevDist(firstTarget, p) <= 2 && isCellFree(state, p)) {
          res.push(p);
        }
      }
    }
    return res;
  }

  if (abilityId === 'av_sling_portal') {
    const ally = getPieceAt(state, firstTarget);
    const isMultiTile = ally && ((ally.width ?? 1) > 1 || (ally.height ?? 1) > 1);
    // In-place shield/heal always allowed (also required for 2x2 Optimus ally!)
    res.push({ ...firstTarget });
    if (!isMultiTile) {
      for (let r = 0; r < boardSize; r++) {
        for (let c = 0; c < boardSize; c++) {
          const p = { row: r, col: c };
          if (isCellFree(state, p)) res.push(p);
        }
      }
    }
    return res;
  }

  if (abilityId === 'bo_tk_throw') {
    // If grabbing the Boss directly, cast directly on Boss cell (1-click feel on same tile)
    if (state.mode === 'boss_raid' && isBossAt(state.boss, firstTarget) && !getObstacleAt(state, firstTarget)) {
      return [{ ...firstTarget }];
    }
    // Grabbed obstacle/boulder or movable enemy: hurl anywhere within Chebyshev 3!
    res.push({ ...firstTarget });
    for (let r = 0; r < boardSize; r++) {
      for (let c = 0; c < boardSize; c++) {
        const p = { row: r, col: c };
        if (samePos(p, firstTarget) || chebyshevDist(firstTarget, p) > 3) continue;
        if (state.mode === 'boss_raid') {
          if (isCellFree(state, p) || isBossAt(state.boss, p) || getMinionAt(state, p) || getBossAllyAt(state, p)) {
            res.push(p);
          }
        } else {
          const occ = getPieceAt(state, p);
          if (isCellFree(state, p) || (occ && occ.team !== piece.team)) {
            res.push(p);
          }
        }
      }
    }
    return res;
  }

  if (abilityId === 'bo_telepathic_stun') {
    if (state.mode === 'boss_raid' && isBossAt(state.boss, firstTarget)) {
      return [{ ...firstTarget }];
    }
    res.push({ ...firstTarget });
    for (const d of ALL_EIGHT_DIRS) {
      const p = { row: firstTarget.row + d.row, col: firstTarget.col + d.col };
      if (!inBounds(p, boardSize)) continue;
      if (state.mode === 'boss_raid') {
        if (isCellFree(state, p) || isBossAt(state.boss, p)) res.push(p);
      } else {
        res.push(p);
      }
    }
    return res;
  }

  return res;
}

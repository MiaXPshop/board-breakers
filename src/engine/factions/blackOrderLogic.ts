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
  getRaidHeroes,
  inBounds,
  isBossAt,
  isCellFree,
  samePos,
} from '../board';
import { getPieceDef } from '../characters';
import {
  damageBoss,
  damageBossAlly,
  damageMinion,
  destroyObstacleWithShrapnel,
  eliminateChessPiece,
  isImmuneToKnockback,
  tryBlockControlWithKrypton,
} from '../combat';
import { AbilityDefinition, isKingUnit } from './index';
import { GameEvent, GameState, Piece, Pos } from '../types';

function stripBossTelegraphsNear(
  state: GameState,
  nearPos: Pos,
  maxCells: number,
  events: GameEvent[]
): void {
  if (!state.boss || state.boss.telegraphs.length === 0) return;
  let removed = 0;
  for (const tele of state.boss.telegraphs) {
    if (removed >= maxCells) break;
    if (tele.cells.length === 0) continue;
    const indexed = tele.cells.map((c, idx) => ({ c, idx, d: chebyshevDist(c, nearPos) }));
    indexed.sort((a, b) => a.d - b.d);
    const removeSet = new Set<number>();
    for (const item of indexed) {
      if (removed >= maxCells) break;
      removeSet.add(item.idx);
      removed += 1;
      events.push({
        type: 'floating_text',
        pos: { ...item.c },
        text: 'ТЕЛЕГРАФ СОРВАН!',
        color: 'violet',
      });
    }
    tele.cells = tele.cells.filter((_, idx) => !removeSet.has(idx));
  }
  state.boss.telegraphs = state.boss.telegraphs.filter((t) => t.cells.length > 0);
}

function isBossPhase2OrCharging(state: GameState): boolean {
  if (!state.boss) return false;
  return state.boss.phase === 2 || state.boss.snapState === 'charging';
}

function healMostWoundedRaidAlly(
  state: GameState,
  amount: number,
  sourceLabel: string,
  events: GameEvent[]
): void {
  const heroes = getRaidHeroes(state).filter((h) => h.hp < h.maxHp);
  if (heroes.length === 0) return;
  heroes.sort((a, b) => a.hp / a.maxHp - b.hp / b.maxHp);
  const target = heroes[0];
  const healed = Math.min(amount, target.maxHp - target.hp);
  if (healed <= 0) return;
  target.hp += healed;
  events.push(
    { type: 'vfx_burst', kind: 'medic_heal', pos: { ...target.pos } },
    { type: 'floating_text', pos: { ...target.pos }, text: `+${healed} HP`, color: 'lime' }
  );
  addLog(state, `${sourceLabel} восстановила +${healed} HP герою ${getPieceDef(target).name}!`, 'ability');
}

function addCooldownPenalty(target: Piece, delta = 1): void {
  for (const key of Object.keys(target.cooldowns) as Array<keyof Piece['cooldowns']>) {
    const val = target.cooldowns[key];
    if (typeof val === 'number' && val > 0) {
      target.cooldowns[key] = val + delta;
    }
  }
}

function computeHammerTargets(state: GameState, piece: Piece): Pos[] {
  const boardSize = getBoardSize(state);
  const isBossMode = state.mode === 'boss_raid';
  const hits: Pos[] = [];
  for (const d of ALL_EIGHT_DIRS) {
    const p = { row: piece.pos.row + d.row, col: piece.pos.col + d.col };
    if (!inBounds(p, boardSize)) continue;
    if (getObstacleAt(state, p)) {
      hits.push(p);
      continue;
    }
    if (isBossMode && (isBossAt(state.boss, p) || getMinionAt(state, p) || getBossAllyAt(state, p))) {
      hits.push(p);
      continue;
    }
    const occ = getPieceAt(state, p);
    if (occ && occ.team !== piece.team) hits.push(p);
  }
  return hits;
}

export function blackOrderAbilityTargetProvider(
  state: GameState,
  piece: Piece,
  abilityDef: AbilityDefinition
): { handled: boolean; canUse?: boolean; reason?: string; targets?: Pos[] } {
  if (!abilityDef.id.startsWith('bo_')) return { handled: false };
  const boardSize = getBoardSize(state);
  const isBossMode = state.mode === 'boss_raid';
  const targets: Pos[] = [];

  switch (abilityDef.id) {
    case 'bo_hammer_slam': {
      const hasAny = computeHammerTargets(state, piece).length > 0;
      return {
        handled: true,
        canUse: hasAny,
        reason: hasAny ? undefined : 'Рядом нет врагов или препятствий для удара молотом',
        targets: hasAny ? [{ ...piece.pos }] : [],
      };
    }

    case 'bo_pounce_bite': {
      for (const d of ALL_EIGHT_DIRS) {
        for (let step = 1; step <= 2; step++) {
          const p = { row: piece.pos.row + d.row * step, col: piece.pos.col + d.col * step };
          if (!inBounds(p, boardSize)) break;
          if (getObstacleAt(state, p)) break;
          if (isBossMode) {
            if (isBossAt(state.boss, p) || getMinionAt(state, p) || getBossAllyAt(state, p)) {
              targets.push(p);
              break;
            }
          } else {
            const occ = getPieceAt(state, p);
            if (occ && occ.team !== piece.team) {
              targets.push(p);
              break;
            }
          }
        }
      }
      return { handled: true, targets };
    }

    case 'bo_reckless_charge': {
      if (isBossMode) {
        for (let r = 0; r < boardSize; r++) {
          for (let c = 0; c < boardSize; c++) {
            const p = { row: r, col: c };
            if (samePos(p, piece.pos) || chebyshevDist(piece.pos, p) > 2) continue;
            if (isBossAt(state.boss, p) || getMinionAt(state, p) || getBossAllyAt(state, p)) {
              targets.push(p);
            }
          }
        }
        return { handled: true, targets };
      }
      for (const d of ALL_EIGHT_DIRS) {
        for (let step = 1; step <= 2; step++) {
          const p = { row: piece.pos.row + d.row * step, col: piece.pos.col + d.col * step };
          if (!isCellFree(state, p)) break;
          targets.push(p);
        }
      }
      return { handled: true, targets };
    }

    case 'bo_chain_pull': {
      for (const d of ALL_EIGHT_DIRS) {
        for (let step = 1; step <= abilityDef.range; step++) {
          const p = { row: piece.pos.row + d.row * step, col: piece.pos.col + d.col * step };
          if (!inBounds(p, boardSize)) break;
          if (getObstacleAt(state, p)) break;
          if (isBossMode) {
            if (isBossAt(state.boss, p) || getMinionAt(state, p) || getBossAllyAt(state, p)) {
              targets.push(p);
              break;
            }
            if (getPieceAt(state, p)) break;
          } else {
            const occ = getPieceAt(state, p);
            if (occ) {
              if (occ.team !== piece.team && step >= 2) targets.push(p);
              break;
            }
          }
        }
      }
      return { handled: true, targets };
    }

    case 'bo_energy_spear':
    case 'bo_shard_barrage': {
      for (const d of ALL_EIGHT_DIRS) {
        for (let step = 1; step <= abilityDef.range; step++) {
          const p = { row: piece.pos.row + d.row * step, col: piece.pos.col + d.col * step };
          if (!inBounds(p, boardSize)) break;
          const obs = getObstacleAt(state, p);
          if (obs) {
            if (abilityDef.id === 'bo_shard_barrage' && (!isBossMode || obs.owner !== piece.team)) {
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
            if (occ.team !== piece.team) targets.push(p);
            break;
          }
        }
      }
      return { handled: true, targets };
    }

    case 'bo_swift_lunge': {
      for (const d of ALL_EIGHT_DIRS) {
        const p2 = { row: piece.pos.row + d.row * 2, col: piece.pos.col + d.col * 2 };
        if (inBounds(p2, boardSize) && !getObstacleAt(state, p2)) {
          if (isCellFree(state, p2)) {
            targets.push(p2);
          } else if (isBossMode && (isBossAt(state.boss, p2) || getMinionAt(state, p2) || getBossAllyAt(state, p2))) {
            targets.push(p2);
          } else if (!isBossMode) {
            const occ = getPieceAt(state, p2);
            if (occ && occ.team !== piece.team) targets.push(p2);
          }
        }
        if (isBossMode) {
          const p1 = { row: piece.pos.row + d.row, col: piece.pos.col + d.col };
          if (inBounds(p1, boardSize) && (isBossAt(state.boss, p1) || getMinionAt(state, p1) || getBossAllyAt(state, p1))) {
            targets.push(p1);
          }
        }
      }
      return { handled: true, targets };
    }

    case 'bo_telepathic_stun':
    case 'bo_mind_siphon':
    case 'bo_shadow_strike': {
      for (let r = 0; r < boardSize; r++) {
        for (let c = 0; c < boardSize; c++) {
          const p = { row: r, col: c };
          if (samePos(p, piece.pos) || chebyshevDist(piece.pos, p) > abilityDef.range) continue;
          if (isBossMode) {
            if (isBossAt(state.boss, p) || getMinionAt(state, p) || getBossAllyAt(state, p)) {
              targets.push(p);
            }
          } else {
            const occ = getPieceAt(state, p);
            if (occ && occ.team !== piece.team) targets.push(p);
          }
        }
      }
      return { handled: true, targets };
    }

    case 'bo_cleaving_dash': {
      for (const d of ALL_EIGHT_DIRS) {
        let enemiesPassed = 0;
        for (let step = 1; step <= abilityDef.range; step++) {
          const p = { row: piece.pos.row + d.row * step, col: piece.pos.col + d.col * step };
          if (!inBounds(p, boardSize)) break;
          if (getObstacleAt(state, p)) break;
          if (isBossMode) {
            if (isBossAt(state.boss, p) || getMinionAt(state, p) || getBossAllyAt(state, p)) {
              targets.push(p);
              break;
            }
            if (getPieceAt(state, p)) break;
          } else {
            const occ = getPieceAt(state, p);
            if (occ) {
              if (occ.team === piece.team) break;
              enemiesPassed += 1;
              if (enemiesPassed > 1) break;
              // Can stop on enemy (normal cleave) or dash 1 tile past them if free!
              targets.push(p);
            } else if (isCellFree(state, p)) {
              targets.push(p);
            }
          }
        }
      }
      return { handled: true, targets };
    }

    case 'bo_tk_throw': {
      for (let r = 0; r < boardSize; r++) {
        for (let c = 0; c < boardSize; c++) {
          const p = { row: r, col: c };
          if (samePos(p, piece.pos) || chebyshevDist(piece.pos, p) > abilityDef.range) continue;
          const obs = getObstacleAt(state, p);
          if (obs && (!isBossMode || obs.owner !== piece.team)) {
            targets.push(p);
            continue;
          }
          if (isBossMode) {
            if (isBossAt(state.boss, p) || getMinionAt(state, p) || getBossAllyAt(state, p)) {
              targets.push(p);
            }
          } else {
            const occ = getPieceAt(state, p);
            if (occ && occ.team !== piece.team && !isKingUnit(occ)) {
              targets.push(p);
            }
          }
        }
      }
      return { handled: true, targets };
    }

    default:
      return { handled: false };
  }
}

export function blackOrderAbilityExecutor(
  state: GameState,
  piece: Piece,
  abilityDef: AbilityDefinition,
  targetPos: Pos | undefined,
  secondaryTarget: Pos | undefined,
  events: GameEvent[]
): { handled: boolean; ok: boolean; consumedTurnAction: boolean } {
  if (!abilityDef.id.startsWith('bo_')) {
    return { handled: false, ok: false, consumedTurnAction: false };
  }

  const boardSize = getBoardSize(state);
  const isBossMode = state.mode === 'boss_raid';

  // Self-cast: Cull Obsidian Hammer Slam
  if (abilityDef.id === 'bo_hammer_slam') {
    piece.cooldowns[abilityDef.id] = abilityDef.cooldown;
    state.stats.abilitiesUsed += 1;
    events.push(
      { type: 'vfx_burst', kind: 'cull_impact', pos: { ...piece.pos } },
      { type: 'floating_text', pos: { ...piece.pos }, text: 'УДАР МОЛОТОМ!', color: 'amber' },
      { type: 'sound', sfx: 'explosion', unitId: 'bo_cull', abilityId: 'bo_hammer_slam', cue: 'bo_chain_hammer' }
    );
    let hitBossOnce = false;
    for (const d of ALL_EIGHT_DIRS) {
      if (state.winner) break;
      const p = { row: piece.pos.row + d.row, col: piece.pos.col + d.col };
      if (!inBounds(p, boardSize)) continue;
      const obs = getObstacleAt(state, p);
      if (obs) {
        state.obstacles = state.obstacles.filter((o) => o.id !== obs.id);
        events.push({ type: 'vfx_burst', kind: 'hit', pos: p });
      }
      if (isBossMode) {
        const m = getMinionAt(state, p);
        const ba = getBossAllyAt(state, p);
        if (m) {
          damageMinion(state, m, abilityDef.bossDamage, 'Молот Кулла Обсидиана', events);
        } else if (ba) {
          damageBossAlly(state, ba, abilityDef.bossDamage, 'Молот Кулла Обсидиана', events);
        } else if (!hitBossOnce && isBossAt(state.boss, p)) {
          hitBossOnce = true;
          damageBoss(state, abilityDef.bossDamage, p, 'Молот Кулла Обсидиана', events);
        }
      } else {
        const victim = getPieceAt(state, p);
        if (victim && victim.team !== piece.team) {
          eliminateChessPiece(state, victim, piece, events, 'Удар молотом Кулла', {
            pierceArmor: true,
          });
        }
      }
    }
    addLog(state, `Кулл Обсидиан обрушил цепной молот вокруг ${formatCoord(piece.pos, boardSize)}!`, 'ability');
    return { handled: true, ok: true, consumedTurnAction: true };
  }

  if (!targetPos) return { handled: true, ok: false, consumedTurnAction: false };

  piece.cooldowns[abilityDef.id] = abilityDef.cooldown;
  state.stats.abilitiesUsed += 1;

  switch (abilityDef.id) {
    case 'bo_pounce_bite': {
      const from = { ...piece.pos };
      const bonus = isBossMode && isBossPhase2OrCharging(state) ? 4 : 0;
      events.push(
        { type: 'vfx_beam', kind: 'corpse_lunge', from, to: { ...targetPos } },
        { type: 'sound', sfx: 'corpseBite', unitId: 'bo_outrider', abilityId: 'bo_pounce_bite', cue: 'bo_feral' }
      );
      if (isBossMode) {
        const m = getMinionAt(state, targetPos);
        const ba = getBossAllyAt(state, targetPos);
        if (m) {
          const killed = damageMinion(state, m, abilityDef.bossDamage + bonus, 'Наскок Аутрайдера', events);
          if (killed) piece.pos = { ...targetPos };
        } else if (ba) {
          const killed = damageBossAlly(state, ba, abilityDef.bossDamage + bonus, 'Наскок Аутрайдера', events);
          if (killed) piece.pos = { ...targetPos };
        } else if (isBossAt(state.boss, targetPos)) {
          damageBoss(state, abilityDef.bossDamage + bonus, targetPos, 'Наскок Аутрайдера', events);
        }
      } else {
        const victim = getPieceAt(state, targetPos);
        if (victim && victim.team !== piece.team) {
          const killed = eliminateChessPiece(state, victim, piece, events, 'Наскок Аутрайдера');
          if (killed && state.pieces.some((p) => p.id === piece.id)) {
            piece.pos = { ...targetPos };
            piece.hasMoved = true;
            state.lastMove = { from, to: { ...targetPos }, kind: 'capture', pieceId: piece.id };
            events.push({ type: 'move', pieceId: piece.id, from, to: { ...targetPos } });
          }
        }
      }
      return { handled: true, ok: true, consumedTurnAction: true };
    }

    case 'bo_reckless_charge': {
      if (isBossMode) {
        const bonus = isBossPhase2OrCharging(state) ? 4 : 0;
        const recoil = Math.min(6, Math.max(0, piece.hp - 1));
        if (recoil > 0) {
          piece.hp -= recoil;
          events.push({ type: 'floating_text', pos: { ...piece.pos }, text: `-${recoil} HP`, color: 'red' });
        }
        events.push(
          { type: 'vfx_beam', kind: 'speed_dash', from: { ...piece.pos }, to: { ...targetPos } },
          { type: 'sound', sfx: 'capture', unitId: 'bo_outrider', abilityId: 'bo_reckless_charge', cue: 'bo_feral' }
        );
        const m = getMinionAt(state, targetPos);
        const ba = getBossAllyAt(state, targetPos);
        if (m) {
          damageMinion(state, m, abilityDef.bossDamage + bonus, 'Жертвенный рывок', events);
        } else if (ba) {
          damageBossAlly(state, ba, abilityDef.bossDamage + bonus, 'Жертвенный рывок', events);
        } else if (isBossAt(state.boss, targetPos)) {
          damageBoss(state, abilityDef.bossDamage + bonus, targetPos, 'Жертвенный рывок', events);
        }
      } else {
        const from = { ...piece.pos };
        piece.pos = { ...targetPos };
        piece.hasMoved = true;
        state.lastMove = { from, to: { ...targetPos }, kind: 'move', pieceId: piece.id };
        events.push(
          { type: 'move', pieceId: piece.id, from, to: { ...targetPos } },
          { type: 'vfx_beam', kind: 'speed_dash', from, to: { ...targetPos } },
          { type: 'sound', sfx: 'move' }
        );
        for (const d of ALL_EIGHT_DIRS) {
          const adj = { row: piece.pos.row + d.row, col: piece.pos.col + d.col };
          const enemy = getPieceAt(state, adj);
          if (enemy && enemy.team !== piece.team) {
            if (!tryBlockControlWithKrypton(state, enemy, events)) {
              enemy.stunnedTurns = Math.max(enemy.stunnedTurns ?? 0, 1);
              events.push({ type: 'floating_text', pos: { ...adj }, text: 'ОГЛУШЁН!', color: 'violet' });
            }
            break;
          }
        }
      }
      return { handled: true, ok: true, consumedTurnAction: true };
    }

    case 'bo_chain_pull': {
      events.push(
        { type: 'vfx_beam', kind: 'dark_chain', from: { ...piece.pos }, to: { ...targetPos } },
        { type: 'vfx_burst', kind: 'cull_impact', pos: { ...targetPos } },
        { type: 'sound', sfx: 'harpoon', unitId: 'bo_cull', abilityId: 'bo_chain_pull', cue: 'bo_chain_hammer' }
      );
      const dr = Math.sign(targetPos.row - piece.pos.row);
      const dc = Math.sign(targetPos.col - piece.pos.col);
      const pullDest = { row: piece.pos.row + dr, col: piece.pos.col + dc };
      if (isBossMode) {
        const m = getMinionAt(state, targetPos);
        const ba = getBossAllyAt(state, targetPos);
        if (m) {
          const killed = damageMinion(state, m, abilityDef.bossDamage, 'Цепь Кулла', events);
          if (!killed && isCellFree(state, pullDest)) m.pos = pullDest;
        } else if (ba) {
          const killed = damageBossAlly(state, ba, abilityDef.bossDamage, 'Цепь Кулла', events);
          if (!killed && !isImmuneToKnockback(ba, state) && isCellFree(state, pullDest)) {
            ba.pos = pullDest;
          }
        } else if (isBossAt(state.boss, targetPos)) {
          damageBoss(state, abilityDef.bossDamage, targetPos, 'Цепь Кулла', events);
          stripBossTelegraphsNear(state, targetPos, 1, events);
        }
        // Impact shockwave around landing cell hits 1 adjacent minion/bossAlly for 10 splash
        for (const d of ALL_EIGHT_DIRS) {
          if (state.winner) break;
          const adj = { row: pullDest.row + d.row, col: pullDest.col + d.col };
          const adjM = getMinionAt(state, adj);
          if (adjM) {
            damageMinion(state, adjM, 10, 'Волна цепи Кулла', events);
            break;
          }
        }
      } else {
        const victim = getPieceAt(state, targetPos);
        if (victim && victim.team !== piece.team) {
          if (!isImmuneToKnockback(victim, state) && isCellFree(state, pullDest)) {
            const orig = { ...victim.pos };
            victim.pos = pullDest;
            events.push({ type: 'move', pieceId: victim.id, from: orig, to: pullDest });
          }
          if (!tryBlockControlWithKrypton(state, victim, events)) {
            victim.noAttackTurns = Math.max(victim.noAttackTurns ?? 0, 1);
            events.push({
              type: 'floating_text',
              pos: { ...victim.pos },
              text: 'БЕЗ АТАКИ!',
              color: 'amber',
            });
          }
          // Shockwave stuns 1 adjacent enemy near landing!
          for (const d of ALL_EIGHT_DIRS) {
            const adj = { row: victim.pos.row + d.row, col: victim.pos.col + d.col };
            const neighbor = getPieceAt(state, adj);
            if (neighbor && neighbor.team !== piece.team && neighbor.id !== victim.id) {
              if (!tryBlockControlWithKrypton(state, neighbor, events)) {
                neighbor.stunnedTurns = Math.max(neighbor.stunnedTurns ?? 0, 1);
                events.push({ type: 'floating_text', pos: { ...neighbor.pos }, text: 'УДАР ЦЕПИ!', color: 'amber' });
              }
              break;
            }
          }
        }
      }
      return { handled: true, ok: true, consumedTurnAction: true };
    }

    case 'bo_energy_spear': {
      const bonus = isBossMode && isBossPhase2OrCharging(state) ? 6 : 0;
      events.push(
        { type: 'vfx_beam', kind: 'energy_spear', from: { ...piece.pos }, to: { ...targetPos } },
        { type: 'sound', sfx: 'laser', unitId: 'bo_proxima', abilityId: 'bo_energy_spear', cue: 'bo_spear' }
      );
      if (isBossMode) {
        const m = getMinionAt(state, targetPos);
        const ba = getBossAllyAt(state, targetPos);
        if (m) {
          damageMinion(state, m, abilityDef.bossDamage + bonus, 'Копьё Проксимы', events);
        } else if (ba) {
          damageBossAlly(state, ba, abilityDef.bossDamage + bonus, 'Копьё Проксимы', events);
        } else if (isBossAt(state.boss, targetPos)) {
          damageBoss(state, abilityDef.bossDamage + bonus, targetPos, 'Копьё Проксимы', events);
        }
      } else {
        const victim = getPieceAt(state, targetPos);
        if (victim && victim.team !== piece.team) {
          const isImpaired =
            victim.frozenTurns > 0 ||
            (victim.stunnedTurns ?? 0) > 0 ||
            (victim.noAttackTurns ?? 0) > 0;
          eliminateChessPiece(state, victim, piece, events, 'Энергетическое копьё', {
            pierceArmor: isImpaired,
            isIndirect: !isImpaired,
          });
        }
      }
      return { handled: true, ok: true, consumedTurnAction: true };
    }

    case 'bo_swift_lunge': {
      const from = { ...piece.pos };
      const bonus = isBossMode && isBossPhase2OrCharging(state) ? 6 : 0;
      events.push(
        { type: 'vfx_beam', kind: 'energy_spear', from, to: { ...targetPos } },
        { type: 'sound', sfx: 'silentSlash', unitId: 'bo_proxima', abilityId: 'bo_swift_lunge', cue: 'bo_spear' }
      );
      if (isCellFree(state, targetPos)) {
        piece.pos = { ...targetPos };
        piece.hasMoved = true;
        state.lastMove = { from, to: { ...targetPos }, kind: 'teleport', pieceId: piece.id };
        events.push({ type: 'move', pieceId: piece.id, from, to: { ...targetPos }, teleport: true });
      } else if (isBossMode) {
        const m = getMinionAt(state, targetPos);
        const ba = getBossAllyAt(state, targetPos);
        if (m) {
          const killed = damageMinion(state, m, abilityDef.bossDamage + bonus, 'Выпад Проксимы', events);
          if (killed) piece.pos = { ...targetPos };
        } else if (ba) {
          const killed = damageBossAlly(state, ba, abilityDef.bossDamage + bonus, 'Выпад Проксимы', events);
          if (killed) piece.pos = { ...targetPos };
        } else if (isBossAt(state.boss, targetPos)) {
          damageBoss(state, abilityDef.bossDamage + bonus, targetPos, 'Выпад Проксимы', events);
        }
      } else {
        const victim = getPieceAt(state, targetPos);
        if (victim && victim.team !== piece.team) {
          const isImpaired = victim.frozenTurns > 0 || (victim.stunnedTurns ?? 0) > 0;
          const killed = eliminateChessPiece(state, victim, piece, events, 'Стремительный выпад', {
            pierceArmor: isImpaired,
          });
          if (killed && state.pieces.some((p) => p.id === piece.id)) {
            piece.pos = { ...targetPos };
            piece.hasMoved = true;
            state.lastMove = { from, to: { ...targetPos }, kind: 'capture', pieceId: piece.id };
            events.push({ type: 'move', pieceId: piece.id, from, to: { ...targetPos } });
          }
        }
      }
      return { handled: true, ok: true, consumedTurnAction: true };
    }

    case 'bo_telepathic_stun': {
      // 2-step Mental Domination (with 1-step fallback when secondaryTarget is omitted!)
      events.push(
        { type: 'vfx_beam', kind: 'psychic_beam', from: { ...piece.pos }, to: { ...targetPos } },
        { type: 'vfx_burst', kind: 'psychic_ring', pos: { ...targetPos } },
        { type: 'sound', sfx: 'hypnosis', unitId: 'bo_supergiant', abilityId: 'bo_telepathic_stun', cue: 'bo_psychic' }
      );
      if (isBossMode) {
        const m = getMinionAt(state, targetPos);
        const ba = getBossAllyAt(state, targetPos);
        if (m) {
          if (secondaryTarget && chebyshevDist(targetPos, secondaryTarget) === 1) {
            if (isBossAt(state.boss, secondaryTarget)) {
              // Slam dominated minion straight into Boss for 24 damage!
              events.push(
                { type: 'vfx_beam', kind: 'psychic_beam', from: targetPos, to: secondaryTarget },
                { type: 'floating_text', pos: secondaryTarget, text: 'КОНТРОЛЬ РАЗУМА! 24', color: 'violet' }
              );
              damageBoss(state, 24, secondaryTarget, 'Ментальный контроль Супергиганта', events, { pierceShield: true });
              damageMinion(state, m, 24, 'Ментальный контроль Супергиганта', events);
            } else {
              if (isCellFree(state, secondaryTarget)) m.pos = { ...secondaryTarget };
              m.frozenTurns = Math.max(m.frozenTurns, 1);
              damageMinion(state, m, abilityDef.bossDamage, 'Ментальный контроль', events);
            }
          } else {
            m.frozenTurns = Math.max(m.frozenTurns, 1);
            damageMinion(state, m, abilityDef.bossDamage, 'Ментальный контроль', events);
          }
        } else if (ba) {
          if (secondaryTarget && chebyshevDist(targetPos, secondaryTarget) === 1 && isBossAt(state.boss, secondaryTarget)) {
            events.push(
              { type: 'vfx_beam', kind: 'psychic_beam', from: targetPos, to: secondaryTarget },
              { type: 'floating_text', pos: secondaryTarget, text: 'ПРЕДАТЕЛЬСТВО! 24', color: 'violet' }
            );
            damageBoss(state, 24, secondaryTarget, 'Ментальный контроль Супергиганта', events, { pierceShield: true });
            ba.stunnedTurns = Math.max(ba.stunnedTurns ?? 0, 1);
            damageBossAlly(state, ba, 18, 'Ментальный контроль', events);
          } else {
            if (secondaryTarget && chebyshevDist(targetPos, secondaryTarget) === 1 && isCellFree(state, secondaryTarget) && !isImmuneToKnockback(ba, state)) {
              const prev = { ...ba.pos };
              ba.pos = { ...secondaryTarget };
              events.push({ type: 'move', pieceId: ba.id, from: prev, to: { ...secondaryTarget } });
            }
            ba.stunnedTurns = Math.max(ba.stunnedTurns ?? 0, 1);
            damageBossAlly(state, ba, abilityDef.bossDamage, 'Ментальный контроль', events);
          }
        } else if (isBossAt(state.boss, targetPos)) {
          damageBoss(state, abilityDef.bossDamage, targetPos, 'Ментальный контроль', events);
          stripBossTelegraphsNear(state, targetPos, 2, events);
        }
        healMostWoundedRaidAlly(state, 8, 'Ментальный паразит Супергиганта', events);
      } else {
        const victim = getPieceAt(state, targetPos);
        if (victim && victim.team !== piece.team) {
          addCooldownPenalty(victim, 1);
          if (!tryBlockControlWithKrypton(state, victim, events)) {
            if (secondaryTarget && chebyshevDist(targetPos, secondaryTarget) === 1 && !isImmuneToKnockback(victim, state)) {
              if (isCellFree(state, secondaryTarget)) {
                const orig = { ...victim.pos };
                victim.pos = { ...secondaryTarget };
                events.push(
                  { type: 'move', pieceId: victim.id, from: orig, to: { ...secondaryTarget } },
                  { type: 'vfx_burst', kind: 'psychic_ring', pos: { ...secondaryTarget } }
                );
              } else {
                const blocker = getPieceAt(state, secondaryTarget);
                if (blocker && blocker.team === victim.team && !tryBlockControlWithKrypton(state, blocker, events)) {
                  blocker.stunnedTurns = Math.max(blocker.stunnedTurns ?? 0, 1);
                  events.push({ type: 'floating_text', pos: { ...blocker.pos }, text: 'СТОЛКНОВЕНИЕ!', color: 'violet' });
                }
              }
            }
            victim.stunnedTurns = Math.max(victim.stunnedTurns ?? 0, 1);
            events.push({
              type: 'floating_text',
              pos: { ...victim.pos },
              text: 'ПОД КОНТРОЛЕМ (+1 КД)',
              color: 'violet',
            });
            addLog(
              state,
              `Супергигант взяла под Ментальный контроль ${getPieceDef(victim).name} (+1 КД)!`,
              'ability'
            );
          }
        }
      }
      return { handled: true, ok: true, consumedTurnAction: true };
    }

    case 'bo_mind_siphon': {
      events.push(
        { type: 'vfx_beam', kind: 'psychic_beam', from: { ...piece.pos }, to: { ...targetPos } },
        { type: 'vfx_burst', kind: 'psychic_ring', pos: { ...targetPos } },
        { type: 'sound', sfx: 'choke', unitId: 'bo_supergiant', abilityId: 'bo_mind_siphon', cue: 'bo_psychic' }
      );
      if (isBossMode) {
        const m = getMinionAt(state, targetPos);
        const ba = getBossAllyAt(state, targetPos);
        if (m) {
          damageMinion(state, m, abilityDef.bossDamage, 'Вытягивание сил', events);
        } else if (ba) {
          damageBossAlly(state, ba, abilityDef.bossDamage, 'Вытягивание сил', events);
        } else if (isBossAt(state.boss, targetPos)) {
          damageBoss(state, abilityDef.bossDamage, targetPos, 'Вытягивание сил', events);
        }
        healMostWoundedRaidAlly(state, abilityDef.raidHeal ?? 12, 'Вытягивание сил Супергиганта', events);
      } else {
        const victim = getPieceAt(state, targetPos);
        if (victim && victim.team !== piece.team) {
          addCooldownPenalty(victim, 1);
          if (victim.frozenTurns > 0 || (victim.stunnedTurns ?? 0) > 0) {
            eliminateChessPiece(state, victim, piece, events, 'Ментальный шок Супергиганта', {
              pierceArmor: true,
            });
          } else if (!tryBlockControlWithKrypton(state, victim, events)) {
            victim.noAttackTurns = Math.max(victim.noAttackTurns ?? 0, 1);
            events.push({
              type: 'floating_text',
              pos: { ...targetPos },
              text: 'ИСТОЩЁН (+1 КД)',
              color: 'violet',
            });
            addLog(
              state,
              `Супергигант вытянула силы из ${getPieceDef(victim).name} (Без атаки +1 КД)!`,
              'ability'
            );
          }
        }
      }
      return { handled: true, ok: true, consumedTurnAction: true };
    }

    case 'bo_cleaving_dash': {
      const from = { ...piece.pos };
      events.push(
        { type: 'vfx_beam', kind: 'glaive_gold_arc', from, to: { ...targetPos } },
        { type: 'vfx_burst', kind: 'glaive_curse', pos: { ...targetPos } },
        { type: 'sound', sfx: 'silentSlash', unitId: 'bo_corvus', abilityId: 'bo_cleaving_dash', cue: 'bo_glaive' }
      );
      if (isBossMode) {
        const m = getMinionAt(state, targetPos);
        const ba = getBossAllyAt(state, targetPos);
        if (m) {
          const killed = damageMinion(state, m, abilityDef.bossDamage, 'Рывок сквозь строй Корвуса', events);
          if (killed) piece.pos = { ...targetPos };
        } else if (ba) {
          ba.glaiveCurseTurns = 2;
          const killed = damageBossAlly(state, ba, abilityDef.bossDamage, 'Рывок сквозь строй Корвуса', events);
          if (killed) piece.pos = { ...targetPos };
          else events.push({ type: 'floating_text', pos: { ...ba.pos }, text: 'ПРОКЛЯТИЕ +30%', color: 'amber' });
        } else if (isBossAt(state.boss, targetPos)) {
          if (state.boss) state.boss.glaiveCurseTurns = 2;
          damageBoss(state, abilityDef.bossDamage, targetPos, 'Рывок сквозь строй Корвуса', events, { pierceShield: true });
          events.push({ type: 'floating_text', pos: { ...targetPos }, text: 'ПРОКЛЯТИЕ ГЛЕФЫ +30%', color: 'amber' });
        }
      } else {
        // Check intermediate tile(s) along the straight line for a cleaved enemy
        const dr = Math.sign(targetPos.row - from.row);
        const dc = Math.sign(targetPos.col - from.col);
        const dist = chebyshevDist(from, targetPos);
        for (let step = 1; step <= dist; step++) {
          if (state.winner) break;
          const p = { row: from.row + dr * step, col: from.col + dc * step };
          const enemy = getPieceAt(state, p);
          if (enemy && enemy.team !== piece.team) {
            enemy.glaiveCurseTurns = 2;
            eliminateChessPiece(state, enemy, piece, events, 'Рывок сквозь строй Корвуса', {
              pierceArmor: true,
            });
          }
        }
        if (isCellFree(state, targetPos) && state.pieces.some((p) => p.id === piece.id)) {
          piece.pos = { ...targetPos };
          piece.hasMoved = true;
          state.lastMove = { from, to: { ...targetPos }, kind: 'capture', pieceId: piece.id };
          events.push({ type: 'move', pieceId: piece.id, from, to: { ...targetPos } });
        }
      }
      return { handled: true, ok: true, consumedTurnAction: true };
    }

    case 'bo_shadow_strike': {
      events.push(
        { type: 'vfx_beam', kind: 'glaive_gold_arc', from: { ...piece.pos }, to: { ...targetPos } },
        { type: 'vfx_burst', kind: 'glaive_curse', pos: { ...targetPos } },
        { type: 'sound', sfx: 'silentSlash', unitId: 'bo_corvus', abilityId: 'bo_shadow_strike', cue: 'bo_glaive' }
      );
      if (isBossMode) {
        const m = getMinionAt(state, targetPos);
        const ba = getBossAllyAt(state, targetPos);
        if (m) {
          damageMinion(state, m, m.maxHp, 'Проклятие глефы Корвуса', events);
        } else if (ba) {
          ba.glaiveCurseTurns = 2;
          damageBossAlly(state, ba, abilityDef.bossDamage, 'Проклятие глефы Корвуса', events);
          events.push({ type: 'floating_text', pos: { ...ba.pos }, text: 'ПРОКЛЯТИЕ +30%', color: 'amber' });
        } else if (isBossAt(state.boss, targetPos)) {
          if (state.boss) state.boss.glaiveCurseTurns = 2;
          damageBoss(state, abilityDef.bossDamage, targetPos, 'Проклятие глефы Корвуса', events, { pierceShield: true });
          events.push({ type: 'floating_text', pos: { ...targetPos }, text: 'ПРОКЛЯТИЕ ГЛЕФЫ +30%', color: 'amber' });
        }
      } else {
        const victim = getPieceAt(state, targetPos);
        if (victim && victim.team !== piece.team) {
          victim.glaiveCurseTurns = 2;
          eliminateChessPiece(state, victim, piece, events, 'Проклятие глефы Корвуса', {
            pierceArmor: true,
          });
        }
      }
      return { handled: true, ok: true, consumedTurnAction: true };
    }

    case 'bo_tk_throw': {
      // 2-step Telekinetic Hurl (grab obstacle/boulder/enemy and hurl up to 3 tiles; 1-step fallback when secondaryTarget omitted!)
      events.push(
        { type: 'vfx_beam', kind: 'telekinesis_throw', from: { ...piece.pos }, to: { ...targetPos } },
        { type: 'vfx_burst', kind: 'psychic_ring', pos: { ...targetPos } },
        { type: 'sound', sfx: 'choke', unitId: 'bo_ebony_maw', abilityId: 'bo_tk_throw', cue: 'bo_telekinesis' }
      );
      const obs = getObstacleAt(state, targetPos);
      if (obs) {
        // Hurl obstacle into secondaryTarget if provided!
        if (secondaryTarget && !samePos(secondaryTarget, targetPos) && chebyshevDist(targetPos, secondaryTarget) <= 3) {
          events.push(
            { type: 'vfx_beam', kind: 'telekinesis_throw', from: { ...targetPos }, to: { ...secondaryTarget } },
            { type: 'vfx_burst', kind: 'explosion', pos: { ...secondaryTarget } }
          );
          destroyObstacleWithShrapnel(state, obs, 'Телекинетический бросок Эбони Мо', events);
          if (isBossMode) {
            if (isBossAt(state.boss, secondaryTarget)) {
              damageBoss(state, 28, secondaryTarget, 'Телекинетический бросок (валун/обломок)', events, { pierceShield: true });
            } else {
              const m = getMinionAt(state, secondaryTarget);
              if (m) damageMinion(state, m, 28, 'Телекинетический бросок', events);
              const ba = getBossAllyAt(state, secondaryTarget);
              if (ba) damageBossAlly(state, ba, 28, 'Телекинетический бросок', events);
            }
          } else {
            const impactVictim = getPieceAt(state, secondaryTarget);
            if (impactVictim && impactVictim.team !== piece.team) {
              if (isKingUnit(impactVictim)) {
                if (!tryBlockControlWithKrypton(state, impactVictim, events)) {
                  impactVictim.stunnedTurns = Math.max(impactVictim.stunnedTurns ?? 0, 1);
                  events.push({ type: 'floating_text', pos: { ...secondaryTarget }, text: 'ОГЛУШЁН!', color: 'violet' });
                }
              } else {
                eliminateChessPiece(state, impactVictim, piece, events, 'Телекинетический бросок Эбони Мо', {
                  isIndirect: true,
                  pierceArmor: true,
                });
              }
            }
          }
          addLog(state, `Эбони Мо метнул преграду телекинезом в ${formatCoord(secondaryTarget, boardSize)}!`, 'ability');
          return { handled: true, ok: true, consumedTurnAction: true };
        }
        destroyObstacleWithShrapnel(state, obs, 'Телекинез Эбони Мо', events);
        events.push({ type: 'floating_text', pos: { ...targetPos }, text: 'РАЗБИТО!', color: 'violet' });
        addLog(state, 'Эбони Мо телекинезом разбил преграду!', 'ability');
        return { handled: true, ok: true, consumedTurnAction: true };
      }
      const dr = secondaryTarget && !samePos(secondaryTarget, targetPos)
        ? Math.sign(secondaryTarget.row - targetPos.row)
        : Math.sign(targetPos.row - piece.pos.row);
      const dc = secondaryTarget && !samePos(secondaryTarget, targetPos)
        ? Math.sign(secondaryTarget.col - targetPos.col)
        : Math.sign(targetPos.col - piece.pos.col);
      if (isBossMode) {
        const m = getMinionAt(state, targetPos);
        const ba = getBossAllyAt(state, targetPos);
        if (m) {
          if (secondaryTarget && chebyshevDist(targetPos, secondaryTarget) <= 3 && isBossAt(state.boss, secondaryTarget)) {
            events.push({ type: 'vfx_beam', kind: 'telekinesis_throw', from: targetPos, to: secondaryTarget });
            damageBoss(state, 28, secondaryTarget, 'Швырок миньона Эбони Мо', events, { pierceShield: true });
            damageMinion(state, m, 24, 'Швырок Эбони Мо', events);
          } else {
            const killed = damageMinion(state, m, 22, 'Швырок Эбони Мо', events);
            if (!killed) {
              if (secondaryTarget && chebyshevDist(targetPos, secondaryTarget) <= 3 && isCellFree(state, secondaryTarget)) {
                m.pos = { ...secondaryTarget };
              } else {
                for (let s = 0; s < 2; s++) {
                  const nextP = { row: m.pos.row + dr, col: m.pos.col + dc };
                  if (isCellFree(state, nextP)) m.pos = nextP;
                  else break;
                }
              }
            }
          }
        } else if (ba) {
          if (secondaryTarget && chebyshevDist(targetPos, secondaryTarget) <= 3 && isBossAt(state.boss, secondaryTarget)) {
            events.push({ type: 'vfx_beam', kind: 'telekinesis_throw', from: targetPos, to: secondaryTarget });
            damageBoss(state, 28, secondaryTarget, 'Швырок Эбони Мо', events, { pierceShield: true });
            damageBossAlly(state, ba, 22, 'Швырок Эбони Мо', events);
          } else {
            const killed = damageBossAlly(state, ba, 22, 'Швырок Эбони Мо', events);
            if (!killed && !isImmuneToKnockback(ba, state)) {
              if (secondaryTarget && chebyshevDist(targetPos, secondaryTarget) <= 3 && isCellFree(state, secondaryTarget)) {
                ba.pos = { ...secondaryTarget };
              } else {
                for (let s = 0; s < 2; s++) {
                  const nextP = { row: ba.pos.row + dr, col: ba.pos.col + dc };
                  if (isCellFree(state, nextP)) ba.pos = nextP;
                  else break;
                }
              }
            }
          }
        } else if (isBossAt(state.boss, targetPos)) {
          damageBoss(state, 24, targetPos, 'Телекинетический швырок Эбони Мо', events, { pierceShield: true });
          stripBossTelegraphsNear(state, targetPos, 2, events);
        }
      } else {
        const victim = getPieceAt(state, targetPos);
        if (victim && victim.team !== piece.team && !isKingUnit(victim)) {
          if (!isImmuneToKnockback(victim, state)) {
            const orig = { ...victim.pos };
            let collided = false;
            if (secondaryTarget && !samePos(secondaryTarget, targetPos) && chebyshevDist(targetPos, secondaryTarget) <= 3) {
              events.push({ type: 'vfx_beam', kind: 'telekinesis_throw', from: orig, to: { ...secondaryTarget } });
              if (isCellFree(state, secondaryTarget)) {
                victim.pos = { ...secondaryTarget };
              } else {
                const impactTarget = getPieceAt(state, secondaryTarget);
                collided = true;
                if (impactTarget && impactTarget.team !== piece.team && impactTarget.id !== victim.id) {
                  if (!tryBlockControlWithKrypton(state, impactTarget, events)) {
                    impactTarget.stunnedTurns = Math.max(impactTarget.stunnedTurns ?? 0, 1);
                    events.push({ type: 'floating_text', pos: { ...impactTarget.pos }, text: 'СТОЛКНОВЕНИЕ!', color: 'violet' });
                  }
                }
              }
            } else {
              for (let s = 0; s < 2; s++) {
                const nextP = { row: victim.pos.row + dr, col: victim.pos.col + dc };
                if (!inBounds(nextP, boardSize)) {
                  collided = true;
                  break;
                }
                if (isCellFree(state, nextP)) victim.pos = nextP;
                else {
                  collided = true;
                  break;
                }
              }
            }
            if (!samePos(orig, victim.pos)) {
              events.push({ type: 'move', pieceId: victim.id, from: orig, to: { ...victim.pos } });
            }
            if (collided && !tryBlockControlWithKrypton(state, victim, events)) {
              victim.stunnedTurns = Math.max(victim.stunnedTurns ?? 0, 1);
              events.push({ type: 'floating_text', pos: { ...victim.pos }, text: 'ОГЛУШЁН!', color: 'violet' });
            }
          }
        }
      }
      return { handled: true, ok: true, consumedTurnAction: true };
    }

    case 'bo_shard_barrage': {
      events.push(
        { type: 'vfx_beam', kind: 'telekinesis_throw', from: { ...piece.pos }, to: { ...targetPos } },
        { type: 'sound', sfx: 'sniperShot', unitId: 'bo_ebony_maw', abilityId: 'bo_shard_barrage', cue: 'bo_telekinesis' }
      );
      const obs = getObstacleAt(state, targetPos);
      if (obs) {
        state.obstacles = state.obstacles.filter((o) => o.id !== obs.id);
        events.push({ type: 'vfx_burst', kind: 'hit', pos: { ...targetPos } });
        return { handled: true, ok: true, consumedTurnAction: true };
      }
      if (isBossMode) {
        const m = getMinionAt(state, targetPos);
        const ba = getBossAllyAt(state, targetPos);
        if (m) {
          damageMinion(state, m, abilityDef.bossDamage, 'Шквал осколков Эбони Мо', events);
        } else if (ba) {
          damageBossAlly(state, ba, abilityDef.bossDamage, 'Шквал осколков Эбони Мо', events);
        } else if (isBossAt(state.boss, targetPos)) {
          damageBoss(state, abilityDef.bossDamage, targetPos, 'Шквал осколков Эбони Мо', events);
        }
      } else {
        const victim = getPieceAt(state, targetPos);
        if (victim && victim.team !== piece.team) {
          eliminateChessPiece(state, victim, piece, events, 'Шквал осколков Эбони Мо', {
            isIndirect: true,
          });
        }
      }
      return { handled: true, ok: true, consumedTurnAction: true };
    }

    default:
      return { handled: false, ok: false, consumedTurnAction: false };
  }
}

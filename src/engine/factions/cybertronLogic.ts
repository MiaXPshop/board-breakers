import {
  ALL_EIGHT_DIRS,
  addLog,
  chebyshevDist,
  formatCoord,
  getAllFriendlyRaidUnits,
  getBoardSize,
  getBossAllyAt,
  getMinionAt,
  getObstacleAt,
  getPieceAt,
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

function reduceBumblebeeCooldowns(piece: Piece, events: GameEvent[]): void {
  const next: Piece['cooldowns'] = {};
  for (const [k, v] of Object.entries(piece.cooldowns)) {
    if (typeof v === 'number' && v > 1) {
      next[k as keyof Piece['cooldowns']] = v - 1;
    }
  }
  piece.cooldowns = next;
  events.push({ type: 'floating_text', pos: { ...piece.pos }, text: 'КД -1!', color: 'amber' });
}

function getStarscreamBonusMultiplier(state: GameState, targetPos: Pos): number {
  if (state.mode === 'boss_raid') {
    if (isBossAt(state.boss, targetPos) && state.boss?.phase === 2) return 1.4;
    const m = getMinionAt(state, targetPos);
    if (m && m.frozenTurns > 0) return 1.4;
    const ba = getBossAllyAt(state, targetPos);
    if (ba && (ba.frozenTurns > 0 || (ba.stunnedTurns ?? 0) > 0 || (ba.noAttackTurns ?? 0) > 0)) {
      return 1.4;
    }
  }
  return 1;
}

function stripTelegraphAtCell(state: GameState, cell: Pos, events: GameEvent[]): boolean {
  if (!state.boss || state.boss.telegraphs.length === 0) return false;
  let removed = false;
  for (const tg of state.boss.telegraphs) {
    const before = tg.cells.length;
    tg.cells = tg.cells.filter((c) => !samePos(c, cell));
    if (tg.cells.length < before) removed = true;
  }
  state.boss.telegraphs = state.boss.telegraphs.filter((tg) => tg.cells.length > 0);
  if (removed) {
    events.push(
      { type: 'vfx_burst', kind: 'sonic_pulse', pos: { ...cell } },
      { type: 'floating_text', pos: { ...cell }, text: 'ТЕЛЕГРАФ СОРВАН!', color: 'cyan' }
    );
  }
  return removed;
}

function stripNearestTelegraphCells(
  state: GameState,
  origin: Pos,
  maxCells: number,
  events: GameEvent[]
): number {
  if (!state.boss || state.boss.telegraphs.length === 0) return 0;
  let removed = 0;
  for (const tg of state.boss.telegraphs) {
    if (removed >= maxCells) break;
    const indexed = tg.cells.map((c, idx) => ({ c, idx, d: chebyshevDist(c, origin) }));
    indexed.sort((a, b) => a.d - b.d);
    const toRemove = new Set<number>();
    for (const item of indexed) {
      if (removed >= maxCells) break;
      toRemove.add(item.idx);
      removed += 1;
      events.push({
        type: 'floating_text',
        pos: { ...item.c },
        text: 'ТЕЛЕГРАФ СОРВАН!',
        color: 'cyan',
      });
    }
    tg.cells = tg.cells.filter((_, idx) => !toRemove.has(idx));
  }
  state.boss.telegraphs = state.boss.telegraphs.filter((tg) => tg.cells.length > 0);
  return removed;
}

export function cybertronAbilityTargetProvider(
  state: GameState,
  piece: Piece,
  abilityDef: AbilityDefinition
): { handled: boolean; canUse?: boolean; reason?: string; targets?: Pos[] } {
  if (!abilityDef.id.startsWith('cyb_')) return { handled: false };
  const boardSize = getBoardSize(state);
  const isBossMode = state.mode === 'boss_raid';
  const targets: Pos[] = [];

  switch (abilityDef.id) {
    case 'cyb_plasma_shot':
    case 'cyb_twin_cannons': {
      for (const dir of ALL_EIGHT_DIRS) {
        for (let step = 1; step <= abilityDef.range; step++) {
          const p = { row: piece.pos.row + dir.row * step, col: piece.pos.col + dir.col * step };
          if (!inBounds(p, boardSize)) break;
          const obs = getObstacleAt(state, p);
          if (obs) {
            if (abilityDef.id === 'cyb_twin_cannons' && (!isBossMode || obs.owner !== piece.team)) {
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

    case 'cyb_afterburner': {
      const fwd = piece.team === 'white' ? -1 : 1;
      const dirs: Pos[] = isBossMode
        ? [...ALL_EIGHT_DIRS]
        : [
            { row: fwd, col: 0 },
            { row: fwd, col: -1 },
            { row: fwd, col: 1 },
          ];
      for (const dir of dirs) {
        for (let step = 1; step <= 2; step++) {
          const p = { row: piece.pos.row + dir.row * step, col: piece.pos.col + dir.col * step };
          if (!inBounds(p, boardSize)) break;
          if (isCellFree(state, p)) {
            targets.push(p);
          } else if (isBossMode && (isBossAt(state.boss, p) || getMinionAt(state, p) || getBossAllyAt(state, p))) {
            targets.push(p);
            break;
          } else if (!isBossMode) {
            const occ = getPieceAt(state, p);
            if (occ && occ.team !== piece.team) {
              targets.push(p);
              break;
            }
            // Can pass through friendly unit at step 1!
            if (occ && occ.team === piece.team && step === 1) continue;
            break;
          } else {
            break;
          }
        }
      }
      return { handled: true, targets };
    }

    case 'cyb_bastion_guard': {
      return { handled: true, canUse: true, targets: [] };
    }

    case 'cyb_stinger_dash': {
      const range = isBossMode ? abilityDef.range : 2;
      for (const dir of ALL_EIGHT_DIRS) {
        for (let step = 1; step <= range; step++) {
          const p = { row: piece.pos.row + dir.row * step, col: piece.pos.col + dir.col * step };
          if (!inBounds(p, boardSize)) break;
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

    case 'cyb_transform_shift': {
      for (const dir of ALL_EIGHT_DIRS) {
        for (let step = 1; step <= abilityDef.range; step++) {
          const p = { row: piece.pos.row + dir.row * step, col: piece.pos.col + dir.col * step };
          if (!isCellFree(state, p)) break;
          targets.push(p);
        }
      }
      return { handled: true, targets };
    }

    case 'cyb_null_ray': {
      const seen = new Set<string>();
      const pushUnique = (p: Pos) => {
        const k = `${p.row},${p.col}`;
        if (!seen.has(k)) {
          seen.add(k);
          targets.push(p);
        }
      };
      for (const dir of ALL_EIGHT_DIRS) {
        for (let step = 1; step <= abilityDef.range; step++) {
          const p = { row: piece.pos.row + dir.row * step, col: piece.pos.col + dir.col * step };
          if (!inBounds(p, boardSize)) break;
          if (isBossMode && (isBossAt(state.boss, p) || getMinionAt(state, p) || getBossAllyAt(state, p))) {
            pushUnique(p);
            break;
          }
          const occ = getPieceAt(state, p);
          if (occ) {
            if (occ.team !== piece.team) pushUnique(p);
            break;
          }
        }
      }
      // In Boss Raid, Null Ray can also target any red boss telegraph cell within range 5 to disrupt it!
      if (isBossMode && state.boss) {
        for (const tg of state.boss.telegraphs) {
          for (const c of tg.cells) {
            if (chebyshevDist(piece.pos, c) <= abilityDef.range) {
              pushUnique(c);
            }
          }
        }
      }
      return { handled: true, targets };
    }

    case 'cyb_airstrike': {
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

    case 'cyb_orbital_beam': {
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
            if (occ && occ.team !== piece.team) targets.push(p);
          }
        }
      }
      return { handled: true, targets };
    }

    case 'cyb_logic_disrupt':
    case 'cyb_cassette_deploy': {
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

    case 'cyb_sonic_wave': {
      if (isBossMode && state.boss && state.boss.telegraphs.length > 0) {
        return { handled: true, canUse: true, targets: [] };
      }
      for (let r = 0; r < boardSize; r++) {
        for (let c = 0; c < boardSize; c++) {
          const p = { row: r, col: c };
          if (samePos(p, piece.pos) || chebyshevDist(piece.pos, p) > 2) continue;
          if (isBossMode) {
            if (isBossAt(state.boss, p) || getMinionAt(state, p) || getBossAllyAt(state, p)) {
              return { handled: true, canUse: true, targets: [] };
            }
          } else {
            const occ = getPieceAt(state, p);
            if (occ && occ.team !== piece.team) return { handled: true, canUse: true, targets: [] };
          }
        }
      }
      return { handled: true, canUse: false, reason: 'Нет врагов или телеграфов в зоне звуковой волны', targets: [] };
    }

    default:
      return { handled: false };
  }
}

export function cybertronAbilityExecutor(
  state: GameState,
  piece: Piece,
  abilityDef: AbilityDefinition,
  target: Pos | undefined,
  _secondaryTarget: Pos | undefined,
  events: GameEvent[]
): { handled: boolean; ok: boolean; consumedTurnAction: boolean } {
  if (!abilityDef.id.startsWith('cyb_')) {
    return { handled: false, ok: false, consumedTurnAction: false };
  }
  const inner = runCybertronAbility(state, piece, abilityDef, target, events);
  if (!inner.executed) {
    return { handled: true, ok: false, consumedTurnAction: false };
  }
  piece.cooldowns[abilityDef.id] = abilityDef.cooldown;
  state.stats.abilitiesUsed += 1;
  return { handled: true, ok: true, consumedTurnAction: true };
}

function runCybertronAbility(
  state: GameState,
  piece: Piece,
  abilityDef: AbilityDefinition,
  target: Pos | undefined,
  events: GameEvent[]
): { handled: boolean; executed: boolean } {
  const boardSize = getBoardSize(state);
  const isBossMode = state.mode === 'boss_raid';

  switch (abilityDef.id) {
    case 'cyb_plasma_shot':
    case 'cyb_twin_cannons': {
      if (!target) return { handled: true, executed: false };
      const isTwin = abilityDef.id === 'cyb_twin_cannons';
      const label = isTwin ? 'Сдвоенные пушки Айронхайда' : 'Плазменный выстрел Вехикона';
      const raidDmg = isTwin ? 24 : 16;
      events.push(
        {
          type: 'vfx_beam',
          kind: isTwin ? 'arm_cannon' : 'blaster_bolt',
          from: { ...piece.pos },
          to: target,
        },
        { type: 'sound', sfx: isTwin ? 'armCannon' : 'laser' }
      );
      const obs = getObstacleAt(state, target);
      if (obs && isTwin) {
        destroyObstacleWithShrapnel(state, obs, label, events);
        return { handled: true, executed: true };
      }
      if (isBossMode) {
        if (isBossAt(state.boss, target)) {
          damageBoss(state, raidDmg, target, label, events, { pierceShield: isTwin });
        } else {
          const m = getMinionAt(state, target);
          const ba = getBossAllyAt(state, target);
          if (m) damageMinion(state, m, raidDmg, label, events);
          else if (ba) damageBossAlly(state, ba, raidDmg, label, events);
        }
      } else {
        const occ = getPieceAt(state, target);
        if (!occ || occ.team === piece.team) return { handled: true, executed: false };
        if (isKingUnit(occ)) {
          if (!tryBlockControlWithKrypton(state, occ, events)) {
            occ.stunnedTurns = Math.max(occ.stunnedTurns ?? 0, 1);
            events.push({ type: 'floating_text', pos: target, text: 'ОГЛУШЁН!', color: 'amber' });
          }
        } else {
          eliminateChessPiece(state, occ, piece, events, label, {
            isIndirect: true,
            pierceArmor: isTwin,
          });
        }
      }
      return { handled: true, executed: true };
    }

    case 'cyb_afterburner': {
      if (!target) return { handled: true, executed: false };
      const from = { ...piece.pos };
      events.push(
        { type: 'vfx_beam', kind: 'speed_dash', from, to: target },
        { type: 'sound', sfx: 'sandevistan' }
      );
      if (isCellFree(state, target)) {
        piece.pos = { ...target };
        events.push({ type: 'move', pieceId: piece.id, from, to: target });
        addLog(state, `Вехикон совершил Форсажный прорыв на ${formatCoord(target, boardSize)}.`, 'ability');
        return { handled: true, executed: true };
      }
      if (isBossMode) {
        if (isBossAt(state.boss, target)) {
          damageBoss(state, 18, target, 'Форсажный таран Вехикона', events);
        } else {
          const m = getMinionAt(state, target);
          const ba = getBossAllyAt(state, target);
          if (m) damageMinion(state, m, 18, 'Форсажный таран Вехикона', events);
          else if (ba) damageBossAlly(state, ba, 18, 'Форсажный таран Вехикона', events);
        }
      } else {
        const occ = getPieceAt(state, target);
        if (!occ || occ.team === piece.team) return { handled: true, executed: false };
        if (isKingUnit(occ)) {
          if (!tryBlockControlWithKrypton(state, occ, events)) {
            occ.stunnedTurns = Math.max(occ.stunnedTurns ?? 0, 1);
          }
        } else {
          const killed = eliminateChessPiece(state, occ, piece, events, 'Форсажный таран Вехикона', {
            attackerOccupiesDeathPos: true,
          });
          if (killed && isCellFree(state, target)) {
            piece.pos = { ...target };
          }
        }
      }
      return { handled: true, executed: true };
    }

    case 'cyb_bastion_guard': {
      events.push(
        { type: 'vfx_burst', kind: 'armor_fortify', pos: { ...piece.pos } },
        { type: 'floating_text', pos: { ...piece.pos }, text: 'БАСТИОН!', color: 'cyan' },
        { type: 'sound', sfx: 'obsidian' }
      );
      if (isBossMode) {
        const friendlies = getAllFriendlyRaidUnits(state).filter(
          (u) => chebyshevDist(u.pos, piece.pos) <= 1
        );
        for (const f of friendlies) {
          const heal = Math.min(10, Math.max(0, f.maxHp - f.hp));
          f.hp += heal;
          f.damageShieldTurns = Math.max(f.damageShieldTurns ?? 0, 1);
          events.push({
            type: 'floating_text',
            pos: { ...f.pos },
            text: heal > 0 ? `+${heal} HP ЩИТ` : 'ЩИТ!',
            color: 'lime',
          });
        }
        addLog(
          state,
          `Защитный бастион Айронхайда укрепил и восстановил ${friendlies.length} союзник(ов)!`,
          'ability'
        );
      } else {
        piece.invulnerableTurns = Math.max(piece.invulnerableTurns ?? 0, 1);
        for (const ally of state.pieces) {
          if (ally.team === piece.team && chebyshevDist(ally.pos, piece.pos) <= 1) {
            ally.frozenTurns = 0;
            ally.stunnedTurns = 0;
          }
        }
        addLog(state, 'Айронхайд активировал Защитный бастион (неуязвимость на 1 ход)!', 'ability');
      }
      return { handled: true, executed: true };
    }

    case 'cyb_stinger_dash': {
      if (!target) return { handled: true, executed: false };
      events.push(
        { type: 'vfx_beam', kind: 'speed_dash', from: { ...piece.pos }, to: target },
        { type: 'vfx_burst', kind: 'hit', pos: target },
        { type: 'sound', sfx: 'lightning' }
      );
      if (isBossMode) {
        if (isBossAt(state.boss, target)) {
          damageBoss(state, 20, target, 'Энерго-жало Бамблби', events);
        } else {
          const m = getMinionAt(state, target);
          const ba = getBossAllyAt(state, target);
          if (m) {
            m.frozenTurns = Math.max(m.frozenTurns, 1);
            const killed = damageMinion(state, m, 20, 'Энерго-жало Бамблби', events);
            if (killed) reduceBumblebeeCooldowns(piece, events);
          } else if (ba) {
            ba.stunnedTurns = Math.max(ba.stunnedTurns ?? 0, 1);
            const killed = damageBossAlly(state, ba, 20, 'Энерго-жало Бамблби', events);
            if (killed) reduceBumblebeeCooldowns(piece, events);
          }
        }
      } else {
        const occ = getPieceAt(state, target);
        if (!occ || occ.team === piece.team) return { handled: true, executed: false };
        if (isKingUnit(occ)) {
          if (!tryBlockControlWithKrypton(state, occ, events)) {
            occ.stunnedTurns = Math.max(occ.stunnedTurns ?? 0, 1);
          }
        } else {
          const killed = eliminateChessPiece(state, occ, piece, events, 'Энерго-жало Бамблби', {
            attackerOccupiesDeathPos: true,
          });
          if (killed) {
            if (isCellFree(state, target)) piece.pos = { ...target };
            reduceBumblebeeCooldowns(piece, events);
          }
        }
      }
      return { handled: true, executed: true };
    }

    case 'cyb_transform_shift': {
      if (!target || !isCellFree(state, target)) return { handled: true, executed: false };
      const from = { ...piece.pos };
      piece.pos = { ...target };
      events.push(
        { type: 'vfx_beam', kind: 'speed_dash', from, to: target },
        { type: 'move', pieceId: piece.id, from, to: target },
        { type: 'sound', sfx: 'waterWind' }
      );
      addLog(state, `Бамблби трансформировался и переехал на ${formatCoord(target, boardSize)}.`, 'ability');
      return { handled: true, executed: true };
    }

    case 'cyb_null_ray': {
      if (!target) return { handled: true, executed: false };
      events.push(
        { type: 'vfx_beam', kind: 'laser', from: { ...piece.pos }, to: target },
        { type: 'sound', sfx: 'laser' }
      );
      if (isBossMode) {
        const mult = getStarscreamBonusMultiplier(state, target);
        const dmg = Math.round(19 * mult);
        let hitSomething = false;
        if (isBossAt(state.boss, target)) {
          hitSomething = true;
          damageBoss(state, dmg, target, 'Нуль-лучи Старскрима', events);
        } else {
          const m = getMinionAt(state, target);
          const ba = getBossAllyAt(state, target);
          if (m) {
            hitSomething = true;
            m.frozenTurns = Math.max(m.frozenTurns, 1);
            damageMinion(state, m, dmg, 'Нуль-лучи Старскрима', events);
          } else if (ba) {
            hitSomething = true;
            ba.noAttackTurns = Math.max(ba.noAttackTurns ?? 0, 1);
            damageBossAlly(state, ba, dmg, 'Нуль-лучи Старскрима', events);
          }
        }
        const stripped = stripTelegraphAtCell(state, target, events);
        if (stripped && !hitSomething) {
          addLog(state, `Нуль-лучи Старскрима сорвали клетку телеграфа ${formatCoord(target, boardSize)}!`, 'ability');
        }
      } else {
        const occ = getPieceAt(state, target);
        if (!occ || occ.team === piece.team) return { handled: true, executed: false };
        const weakened =
          (occ.noAttackTurns ?? 0) > 0 || (occ.stunnedTurns ?? 0) > 0 || occ.frozenTurns > 0;
        if (weakened && !isKingUnit(occ)) {
          eliminateChessPiece(state, occ, piece, events, 'Нуль-лучи Старскрима', { isIndirect: true });
        } else if (!tryBlockControlWithKrypton(state, occ, events)) {
          occ.noAttackTurns = Math.max(occ.noAttackTurns ?? 0, 1);
          events.push({ type: 'floating_text', pos: target, text: 'БЕЗ АТАКИ!', color: 'red' });
          addLog(state, `Нуль-лучи Старскрима подавили ${getPieceDef(occ).name} на 1 ход!`, 'ability');
        }
      }
      return { handled: true, executed: true };
    }

    case 'cyb_airstrike': {
      if (!target) return { handled: true, executed: false };
      const dr = Math.sign(target.row - piece.pos.row);
      const dc = Math.sign(target.col - piece.pos.col);
      const lineCells: Pos[] = [target];
      for (let step = 1; step <= 2; step++) {
        const nextCell = { row: target.row + dr * step, col: target.col + dc * step };
        if (inBounds(nextCell, boardSize)) lineCells.push(nextCell);
      }
      events.push(
        { type: 'vfx_beam', kind: 'arm_cannon', from: { ...piece.pos }, to: lineCells[lineCells.length - 1] },
        { type: 'vfx_burst', kind: 'explosion', pos: target },
        { type: 'sound', sfx: 'explosion' }
      );
      let bossHit = false;
      for (let i = 0; i < lineCells.length; i++) {
        const cell = lineCells[i];
        if (isBossMode) {
          const mult = getStarscreamBonusMultiplier(state, cell);
          if (!bossHit && isBossAt(state.boss, cell)) {
            bossHit = true;
            damageBoss(state, Math.round(22 * mult), cell, 'Авиаудар Старскрима', events);
          }
          const m = getMinionAt(state, cell);
          if (m) damageMinion(state, m, Math.round(18 * mult), 'Авиаудар Старскрима', events);
          const ba = getBossAllyAt(state, cell);
          if (ba) damageBossAlly(state, ba, Math.round(18 * mult), 'Авиаудар Старскрима', events);
        } else {
          const occ = getPieceAt(state, cell);
          if (occ && occ.team !== piece.team) {
            if (i === 0 && !isKingUnit(occ)) {
              eliminateChessPiece(state, occ, piece, events, 'Авиаудар Старскрима', { isExplosion: true });
            } else if (!tryBlockControlWithKrypton(state, occ, events)) {
              occ.stunnedTurns = Math.max(occ.stunnedTurns ?? 0, 1);
            }
          }
        }
      }
      return { handled: true, executed: true };
    }

    case 'cyb_orbital_beam': {
      if (!target) return { handled: true, executed: false };
      events.push(
        { type: 'vfx_beam', kind: 'orbital_beam', from: { ...piece.pos }, to: target },
        { type: 'vfx_burst', kind: 'explosion', pos: target },
        { type: 'sound', sfx: 'bossLaser' }
      );
      const obs = getObstacleAt(state, target);
      if (obs) {
        destroyObstacleWithShrapnel(state, obs, 'Орбитальный луч Шоквейва', events);
        return { handled: true, executed: true };
      }
      if (isBossMode) {
        if (isBossAt(state.boss, target)) {
          // Cold Logic +25% Boss damage (26 * 1.25 = 33) + pierces Cyber-Shield
          damageBoss(state, 33, target, 'Орбитальный луч Шоквейва', events, { pierceShield: true });
        } else {
          const m = getMinionAt(state, target);
          const ba = getBossAllyAt(state, target);
          if (m) damageMinion(state, m, 26, 'Орбитальный луч Шоквейва', events);
          else if (ba) damageBossAlly(state, ba, 26, 'Орбитальный луч Шоквейва', events);
        }
      } else {
        const occ = getPieceAt(state, target);
        if (!occ || occ.team === piece.team) return { handled: true, executed: false };
        if (isKingUnit(occ)) {
          if (!tryBlockControlWithKrypton(state, occ, events)) {
            occ.stunnedTurns = Math.max(occ.stunnedTurns ?? 0, 1);
            events.push({ type: 'floating_text', pos: target, text: 'ОГЛУШЁН!', color: 'violet' });
          }
        } else {
          eliminateChessPiece(state, occ, piece, events, 'Орбитальный луч Шоквейва', {
            isIndirect: true,
            pierceArmor: true,
          });
        }
      }
      return { handled: true, executed: true };
    }

    case 'cyb_logic_disrupt': {
      if (!target) return { handled: true, executed: false };
      events.push(
        { type: 'vfx_beam', kind: 'dark_tether', from: { ...piece.pos }, to: target },
        { type: 'vfx_burst', kind: 'emp_pulse', pos: target },
        { type: 'sound', sfx: 'hypnosis' }
      );
      if (isBossMode) {
        if (isBossAt(state.boss, target)) {
          // Cold Logic +25% Boss damage (18 * 1.25 = 22) + SHREDS Megatron Cyber-Shield!
          damageBoss(state, 22, target, 'Логический сбой Шоквейва', events, {
            pierceShield: true,
            shredCyberShield: true,
          });
        } else {
          const m = getMinionAt(state, target);
          const ba = getBossAllyAt(state, target);
          if (m) {
            m.frozenTurns = Math.max(m.frozenTurns, 1);
            damageMinion(state, m, 18, 'Логический сбой Шоквейва', events);
          } else if (ba) {
            ba.stunnedTurns = Math.max(ba.stunnedTurns ?? 0, 1);
            damageBossAlly(state, ba, 18, 'Логический сбой Шоквейва', events);
          }
        }
      } else {
        const occ = getPieceAt(state, target);
        if (!occ || occ.team === piece.team) return { handled: true, executed: false };
        if (!tryBlockControlWithKrypton(state, occ, events)) {
          occ.stunnedTurns = Math.max(occ.stunnedTurns ?? 0, 1);
          const def = getPieceDef(occ);
          for (const ab of def.abilities) {
            if (ab.type === 'active') {
              occ.cooldowns[ab.id] = (occ.cooldowns[ab.id] ?? 0) + 1;
            }
          }
          events.push({ type: 'floating_text', pos: target, text: 'СБОЙ +1 КД!', color: 'violet' });
          addLog(state, `Логический сбой оглушил ${def.name} и увеличил КД способностей на +1!`, 'ability');
        }
      }
      return { handled: true, executed: true };
    }

    case 'cyb_sonic_wave': {
      events.push(
        { type: 'vfx_burst', kind: 'sonic_pulse', pos: { ...piece.pos } },
        { type: 'floating_text', pos: { ...piece.pos }, text: 'ЗВУКОВАЯ ВОЛНА!', color: 'cyan' },
        { type: 'sound', sfx: 'waterWind' }
      );
      if (isBossMode) {
        stripNearestTelegraphCells(state, piece.pos, 2, events);
        let bossHit = false;
        for (let r = 0; r < boardSize; r++) {
          for (let c = 0; c < boardSize; c++) {
            const p = { row: r, col: c };
            if (samePos(p, piece.pos) || chebyshevDist(piece.pos, p) > 2) continue;
            if (!bossHit && isBossAt(state.boss, p)) {
              bossHit = true;
              damageBoss(state, 16, p, 'Звуковая волна Саундвейва', events);
            }
            const m = getMinionAt(state, p);
            if (m) {
              const dr = Math.sign(m.pos.row - piece.pos.row);
              const dc = Math.sign(m.pos.col - piece.pos.col);
              const push = { row: m.pos.row + dr, col: m.pos.col + dc };
              if (isCellFree(state, push)) m.pos = push;
              damageMinion(state, m, 16, 'Звуковая волна Саундвейва', events);
            }
            const ba = getBossAllyAt(state, p);
            if (ba) {
              if (!isImmuneToKnockback(ba, state)) {
                const dr = Math.sign(ba.pos.row - piece.pos.row);
                const dc = Math.sign(ba.pos.col - piece.pos.col);
                const push = { row: ba.pos.row + dr, col: ba.pos.col + dc };
                if (isCellFree(state, push)) ba.pos = push;
              }
              damageBossAlly(state, ba, 16, 'Звуковая волна Саундвейва', events);
            }
          }
        }
      } else {
        for (const enemy of [...state.pieces]) {
          if (enemy.team === piece.team || chebyshevDist(enemy.pos, piece.pos) > 2) continue;
          if (!isImmuneToKnockback(enemy, state)) {
            const dr = Math.sign(enemy.pos.row - piece.pos.row);
            const dc = Math.sign(enemy.pos.col - piece.pos.col);
            const push = { row: enemy.pos.row + dr, col: enemy.pos.col + dc };
            if (isCellFree(state, push)) {
              enemy.pos = push;
            } else if (!tryBlockControlWithKrypton(state, enemy, events)) {
              enemy.stunnedTurns = Math.max(enemy.stunnedTurns ?? 0, 1);
            }
          }
        }
        addLog(state, 'Звуковая волна Саундвейва отбросила ближайших врагов!', 'ability');
      }
      return { handled: true, executed: true };
    }

    case 'cyb_cassette_deploy': {
      if (!target) return { handled: true, executed: false };
      events.push(
        { type: 'vfx_beam', kind: 'sonic_wave', from: { ...piece.pos }, to: target },
        { type: 'sound', sfx: 'buffFestive' }
      );
      if (isBossMode) {
        if (isBossAt(state.boss, target)) {
          damageBoss(state, 18, target, 'Мини-кассетник Саундвейва', events);
        } else {
          const m = getMinionAt(state, target);
          const ba = getBossAllyAt(state, target);
          if (m) damageMinion(state, m, 18, 'Мини-кассетник Саундвейва', events);
          else if (ba) damageBossAlly(state, ba, 18, 'Мини-кассетник Саундвейва', events);
        }
        // Heal most wounded friendly unit (including NPC Optimus Prime!) for +14 HP
        const wounded = getAllFriendlyRaidUnits(state)
          .filter((u) => u.hp < u.maxHp)
          .sort((a, b) => a.hp / a.maxHp - b.hp / b.maxHp)[0];
        if (wounded) {
          const heal = Math.min(14, wounded.maxHp - wounded.hp);
          wounded.hp += heal;
          events.push(
            { type: 'vfx_burst', kind: 'medic_heal', pos: { ...wounded.pos } },
            { type: 'floating_text', pos: { ...wounded.pos }, text: `+${heal} HP`, color: 'lime' }
          );
          addLog(
            state,
            `Лазербик восстановил +${heal} HP союзнику ${getPieceDef(wounded).name}!`,
            'ability'
          );
        }
      } else {
        const occ = getPieceAt(state, target);
        if (!occ || occ.team === piece.team) return { handled: true, executed: false };
        const weakened =
          (occ.noAttackTurns ?? 0) > 0 || (occ.stunnedTurns ?? 0) > 0 || occ.frozenTurns > 0;
        if (weakened && !isKingUnit(occ)) {
          eliminateChessPiece(state, occ, piece, events, 'Мини-кассетник Саундвейва', { isIndirect: true });
        } else if (!tryBlockControlWithKrypton(state, occ, events)) {
          occ.noAttackTurns = Math.max(occ.noAttackTurns ?? 0, 1);
          occ.stunnedTurns = Math.max(occ.stunnedTurns ?? 0, 1);
          events.push({ type: 'floating_text', pos: target, text: 'ЛАЗЕРБИК!', color: 'cyan' });
        }
      }
      return { handled: true, executed: true };
    }

    default:
      return { handled: false, executed: false };
  }
}

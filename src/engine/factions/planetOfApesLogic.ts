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
import { AbilityDefinition, isKingUnit, resolvePieceUnitId } from './index';
import { GameEvent, GameState, Piece, Pos } from '../types';

function reducePieceCooldowns(piece: Piece, events: GameEvent[]): void {
  const next: Piece['cooldowns'] = {};
  for (const [k, v] of Object.entries(piece.cooldowns)) {
    if (typeof v === 'number' && v > 1) {
      next[k as keyof Piece['cooldowns']] = v - 1;
    }
  }
  piece.cooldowns = next;
  events.push({ type: 'floating_text', pos: { ...piece.pos }, text: 'КД -1!', color: 'lime' });
}

function getApeAttackBonus(state: GameState, piece: Piece): number {
  let bonus = 0;
  // Caesar Cohesion Aura: +3 attack for adjacent allies
  const hasCaesarAdj = state.pieces.some(
    (ally) =>
      ally.id !== piece.id &&
      ally.team === piece.team &&
      !ally.isBossAlly &&
      resolvePieceUnitId(ally) === 'ape_caesar' &&
      chebyshevDist(ally.pos, piece.pos) === 1
  );
  if (hasCaesarAdj) bonus += 3;
  // Caesar War Cry active rally / Pack Onslaught
  if ((piece.caesarRallyTurns ?? 0) > 0) bonus += 5;
  if ((piece.packOnslaughtTurns ?? 0) > 0) bonus += 6;
  // Rocket Loyal Bond: +4 when within radius 2 of any ally
  if (resolvePieceUnitId(piece) === 'ape_rocket') {
    const hasAllyNear = state.pieces.some(
      (ally) =>
        ally.id !== piece.id &&
        ally.team === piece.team &&
        !ally.isBossAlly &&
        chebyshevDist(ally.pos, piece.pos) <= 2
    );
    if (hasAllyNear) bonus += 4;
  }
  return bonus;
}

function getKobaWoundedMultiplier(state: GameState, targetPos: Pos): number {
  if (state.mode !== 'boss_raid') return 1;
  if (isBossAt(state.boss, targetPos) && state.boss) {
    if (state.boss.phase === 2 || state.boss.hp < state.boss.maxHp) return 1.3;
  }
  const m = getMinionAt(state, targetPos);
  if (m && m.hp < m.maxHp) return 1.3;
  const ba = getBossAllyAt(state, targetPos);
  if (ba && ba.hp < ba.maxHp) return 1.3;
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

export function planetOfApesAbilityTargetProvider(
  state: GameState,
  piece: Piece,
  abilityDef: AbilityDefinition
): { handled: boolean; canUse?: boolean; reason?: string; targets?: Pos[] } {
  if (!abilityDef.id.startsWith('ape_')) return { handled: false };
  const boardSize = getBoardSize(state);
  const isBossMode = state.mode === 'boss_raid';
  const targets: Pos[] = [];

  switch (abilityDef.id) {
    case 'ape_spear_throw':
    case 'ape_rifle_burst':
    case 'ape_leader_spear': {
      for (const dir of ALL_EIGHT_DIRS) {
        for (let step = 1; step <= abilityDef.range; step++) {
          const p = { row: piece.pos.row + dir.row * step, col: piece.pos.col + dir.col * step };
          if (!inBounds(p, boardSize)) break;
          const obs = getObstacleAt(state, p);
          if (obs) {
            if (abilityDef.id === 'ape_rifle_burst' && (!isBossMode || obs.owner !== piece.team)) {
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
      // Caesar Leader Spear can also target a red telegraph cell in Boss Raid!
      if (abilityDef.id === 'ape_leader_spear' && isBossMode && state.boss) {
        for (const tg of state.boss.telegraphs) {
          for (const c of tg.cells) {
            if (
              chebyshevDist(piece.pos, c) <= abilityDef.range &&
              !targets.some((t) => samePos(t, c))
            ) {
              targets.push({ ...c });
            }
          }
        }
      }
      return { handled: true, targets };
    }

    case 'ape_flank_leap': {
      const fwd = piece.team === 'white' ? -1 : 1;
      const dirs: Pos[] = isBossMode
        ? [...ALL_EIGHT_DIRS]
        : [
            { row: fwd, col: 0 },
            { row: fwd, col: -1 },
            { row: fwd, col: 1 },
            { row: 0, col: -1 },
            { row: 0, col: 1 },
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
            if (occ && occ.team === piece.team && step === 1) continue;
            break;
          } else {
            break;
          }
        }
      }
      return { handled: true, targets };
    }

    case 'ape_crushing_slam':
    case 'ape_fierce_onslaught':
    case 'ape_ambush_pounce':
    case 'ape_treacherous_lunge': {
      const range = !isBossMode && abilityDef.id === 'ape_ambush_pounce' ? 2 : abilityDef.range;
      for (let r = 0; r < boardSize; r++) {
        for (let c = 0; c < boardSize; c++) {
          const p = { row: r, col: c };
          const d = chebyshevDist(piece.pos, p);
          if (d < 1 || d > range) continue;
          const obs = getObstacleAt(state, p);
          if (obs && abilityDef.id === 'ape_crushing_slam' && (!isBossMode || obs.owner !== piece.team)) {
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

    case 'ape_pack_shelter':
    case 'ape_war_cry': {
      return { handled: true, canUse: true, targets: [] };
    }

    case 'ape_eagle_strike': {
      // Eagle Eye ignores obstacles up to range 6!
      for (let r = 0; r < boardSize; r++) {
        for (let c = 0; c < boardSize; c++) {
          const p = { row: r, col: c };
          const d = chebyshevDist(piece.pos, p);
          if (d < 1 || d > abilityDef.range) continue;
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
      if (isBossMode && state.boss) {
        for (const tg of state.boss.telegraphs) {
          for (const c of tg.cells) {
            if (
              chebyshevDist(piece.pos, c) <= abilityDef.range &&
              !targets.some((t) => samePos(t, c))
            ) {
              targets.push({ ...c });
            }
          }
        }
      }
      return { handled: true, targets };
    }

    case 'ape_tactical_regroup': {
      // Swap with any friendly piece within range 5 OR relocate to empty cell within range 3
      for (const ally of state.pieces) {
        if (
          ally.id !== piece.id &&
          ally.team === piece.team &&
          !ally.isBossAlly &&
          !ally.isPlayerAlly &&
          chebyshevDist(piece.pos, ally.pos) <= abilityDef.range
        ) {
          targets.push({ ...ally.pos });
        }
      }
      for (let r = 0; r < boardSize; r++) {
        for (let c = 0; c < boardSize; c++) {
          const p = { row: r, col: c };
          const d = chebyshevDist(piece.pos, p);
          if (d >= 1 && d <= 3 && isCellFree(state, p)) {
            targets.push(p);
          }
        }
      }
      return { handled: true, targets };
    }

    default:
      return { handled: false };
  }
}

export function planetOfApesAbilityExecutor(
  state: GameState,
  piece: Piece,
  abilityDef: AbilityDefinition,
  targetPos: Pos | undefined,
  _secondaryTarget: Pos | undefined,
  events: GameEvent[]
): { handled: boolean; ok: boolean; consumedTurnAction: boolean } {
  if (!abilityDef.id.startsWith('ape_')) return { handled: false, ok: false, consumedTurnAction: false };
  const isBossMode = state.mode === 'boss_raid';
  const boardSize = getBoardSize(state);
  const def = getPieceDef(piece);
  const bonusAtk = isBossMode ? getApeAttackBonus(state, piece) : 0;

  switch (abilityDef.id) {
    case 'ape_spear_throw': {
      if (!targetPos) return { handled: true, ok: false, consumedTurnAction: false };
      events.push(
        { type: 'vfx_beam', kind: 'ape_spear', from: { ...piece.pos }, to: { ...targetPos } },
        { type: 'sound', sfx: 'harpoon', unitId: 'ape_scout', abilityId: 'ape_spear_throw', cue: 'ape_spear' }
      );
      if (isBossMode) {
        const dmg = (abilityDef.bossDamage ?? 16) + bonusAtk;
        if (isBossAt(state.boss, targetPos)) {
          damageBoss(state, dmg, targetPos, `${def.name}: Метательное копьё`, events);
        } else {
          const m = getMinionAt(state, targetPos);
          if (m) damageMinion(state, m, dmg, `${def.name}: Метательное копьё`, events);
          const ba = getBossAllyAt(state, targetPos);
          if (ba) damageBossAlly(state, ba, dmg, `${def.name}: Метательное копьё`, events);
        }
      } else {
        const victim = getPieceAt(state, targetPos);
        if (victim && victim.team !== piece.team) {
          if (isKingUnit(victim)) {
            if (!tryBlockControlWithKrypton(state, victim, events)) {
              victim.stunnedTurns = Math.max(victim.stunnedTurns ?? 0, 1);
              events.push({ type: 'floating_text', pos: { ...victim.pos }, text: 'ОГЛУШЁН!', color: 'amber' });
            }
          } else {
            eliminateChessPiece(state, victim, piece, events, `${def.name}: Метательное копьё`, {
              isIndirect: true,
            });
          }
        }
      }
      piece.cooldowns[abilityDef.id] = abilityDef.cooldown;
      state.stats.abilitiesUsed += 1;
      return { handled: true, ok: true, consumedTurnAction: true };
    }

    case 'ape_flank_leap': {
      if (!targetPos) return { handled: true, ok: false, consumedTurnAction: false };
      const from = { ...piece.pos };
      if (isCellFree(state, targetPos)) {
        piece.pos = { ...targetPos };
        piece.hasMoved = true;
        events.push(
          { type: 'move', pieceId: piece.id, from, to: { ...targetPos } },
          { type: 'vfx_burst', kind: 'shadow_step', pos: { ...targetPos } },
          { type: 'sound', sfx: 'move' }
        );
        addLog(state, `${def.name} совершил фланговый бросок на ${formatCoord(targetPos, boardSize)}!`, 'ability');
      } else if (isBossMode) {
        const dmg = (abilityDef.bossDamage ?? 18) + bonusAtk;
        events.push(
          { type: 'bounce_attack', pieceId: piece.id, from, target: { ...targetPos } },
          { type: 'vfx_burst', kind: 'hit', pos: { ...targetPos } }
        );
        if (isBossAt(state.boss, targetPos)) {
          damageBoss(state, dmg, targetPos, `${def.name}: Фланговый бросок`, events);
        } else {
          const m = getMinionAt(state, targetPos);
          if (m) damageMinion(state, m, dmg, `${def.name}: Фланговый бросок`, events);
          const ba = getBossAllyAt(state, targetPos);
          if (ba) damageBossAlly(state, ba, dmg, `${def.name}: Фланговый бросок`, events);
        }
      } else {
        const victim = getPieceAt(state, targetPos);
        if (victim && victim.team !== piece.team) {
          if (isKingUnit(victim)) {
            if (!tryBlockControlWithKrypton(state, victim, events)) {
              victim.stunnedTurns = Math.max(victim.stunnedTurns ?? 0, 1);
            }
          } else {
            const killed = eliminateChessPiece(state, victim, piece, events, `${def.name}: Фланговый бросок`, {
              attackerOccupiesDeathPos: true,
            });
            if (killed && isCellFree(state, targetPos)) {
              piece.pos = { ...targetPos };
              piece.hasMoved = true;
              events.push({ type: 'move', pieceId: piece.id, from, to: { ...targetPos } });
            }
          }
        }
      }
      piece.cooldowns[abilityDef.id] = abilityDef.cooldown;
      state.stats.abilitiesUsed += 1;
      return { handled: true, ok: true, consumedTurnAction: true };
    }

    case 'ape_crushing_slam': {
      if (!targetPos) return { handled: true, ok: false, consumedTurnAction: false };
      events.push(
        { type: 'vfx_burst', kind: 'hulk_smash_wave', pos: { ...targetPos } },
        { type: 'sound', sfx: 'explosion', unitId: 'ape_morris', abilityId: 'ape_crushing_slam', cue: 'ape_morris_barrier' }
      );
      const obs = getObstacleAt(state, targetPos);
      if (obs) {
        destroyObstacleWithShrapnel(state, obs, `${def.name}: Сокрушительный удар`, events);
      } else if (isBossMode) {
        const dmg = (abilityDef.bossDamage ?? 24) + bonusAtk;
        if (isBossAt(state.boss, targetPos)) {
          damageBoss(state, dmg, targetPos, `${def.name}: Сокрушительный удар`, events, {
            pierceShield: true,
          });
        } else {
          const m = getMinionAt(state, targetPos);
          if (m) damageMinion(state, m, dmg, `${def.name}: Сокрушительный удар`, events);
          const ba = getBossAllyAt(state, targetPos);
          if (ba) damageBossAlly(state, ba, dmg, `${def.name}: Сокрушительный удар`, events);
        }
      } else {
        const victim = getPieceAt(state, targetPos);
        if (victim && victim.team !== piece.team) {
          if (isKingUnit(victim)) {
            if (!tryBlockControlWithKrypton(state, victim, events)) {
              victim.stunnedTurns = Math.max(victim.stunnedTurns ?? 0, 1);
              events.push({ type: 'floating_text', pos: { ...victim.pos }, text: 'ОГЛУШЁН!', color: 'amber' });
            }
          } else {
            eliminateChessPiece(state, victim, piece, events, `${def.name}: Сокрушительный удар`, {
              pierceArmor: true,
            });
          }
        }
      }
      piece.cooldowns[abilityDef.id] = abilityDef.cooldown;
      state.stats.abilitiesUsed += 1;
      return { handled: true, ok: true, consumedTurnAction: true };
    }

    case 'ape_pack_shelter': {
      events.push(
        { type: 'vfx_burst', kind: 'morris_barrier', pos: { ...piece.pos } },
        { type: 'sound', sfx: 'buffFestive', unitId: 'ape_morris', abilityId: 'ape_pack_shelter', cue: 'ape_morris_barrier' }
      );
      if (isBossMode) {
        const healAmt = abilityDef.raidHeal ?? 12;
        const allies = getAllFriendlyRaidUnits(state).filter(
          (u) => chebyshevDist(piece.pos, u.pos) <= 2
        );
        for (const u of allies) {
          u.damageShieldTurns = Math.max(u.damageShieldTurns ?? 0, 2);
          const healed = Math.min(u.maxHp - u.hp, healAmt);
          u.hp = Math.min(u.maxHp, u.hp + healAmt);
          u.frozenTurns = 0;
          u.stunnedTurns = 0;
          u.noAttackTurns = 0;
          if (u.karmaDamage) u.karmaDamage = 0;
          events.push({
            type: 'floating_text',
            pos: { ...u.pos },
            text: healed > 0 ? `+${healed} HP • БАРЬЕР` : 'БАРЬЕР МОРИСА!',
            color: 'lime',
          });
        }
        addLog(state, `${def.name} поднял Защитный барьер: щит -60% (2х), очищение и +${healAmt} HP стае!`, 'ability');
      } else {
        piece.invulnerableTurns = Math.max(piece.invulnerableTurns ?? 0, 1);
        for (const ally of state.pieces) {
          if (ally.team === piece.team && chebyshevDist(piece.pos, ally.pos) <= 2) {
            ally.frozenTurns = 0;
            ally.stunnedTurns = 0;
            ally.noAttackTurns = 0;
          }
        }
        events.push({ type: 'floating_text', pos: { ...piece.pos }, text: 'БАРЬЕР МОРИСА!', color: 'lime' });
        addLog(state, `${def.name} защитил себя (неуязвимость 1х) и снял контроль с союзников рядом!`, 'ability');
      }
      piece.cooldowns[abilityDef.id] = abilityDef.cooldown;
      state.stats.abilitiesUsed += 1;
      return { handled: true, ok: true, consumedTurnAction: true };
    }

    case 'ape_ambush_pounce': {
      if (!targetPos) return { handled: true, ok: false, consumedTurnAction: false };
      events.push(
        { type: 'bounce_attack', pieceId: piece.id, from: { ...piece.pos }, target: { ...targetPos } },
        { type: 'vfx_burst', kind: 'pack_aura', pos: { ...targetPos } },
        { type: 'sound', sfx: 'capture', unitId: 'ape_rocket', abilityId: 'ape_ambush_pounce', cue: 'ape_spear' }
      );
      if (isBossMode) {
        const dmg = (abilityDef.bossDamage ?? 21) + bonusAtk;
        if (isBossAt(state.boss, targetPos)) {
          damageBoss(state, dmg, targetPos, `${def.name}: Прыжок из засады`, events);
        } else {
          const m = getMinionAt(state, targetPos);
          if (m) {
            const killed = damageMinion(state, m, dmg, `${def.name}: Прыжок из засады`, events);
            if (!killed) m.frozenTurns = Math.max(m.frozenTurns, 1);
            if (killed) reducePieceCooldowns(piece, events);
          }
          const ba = getBossAllyAt(state, targetPos);
          if (ba) {
            const killed = damageBossAlly(state, ba, dmg, `${def.name}: Прыжок из засады`, events);
            if (!killed) ba.stunnedTurns = Math.max(ba.stunnedTurns ?? 0, 1);
            if (killed) reducePieceCooldowns(piece, events);
          }
        }
      } else {
        const victim = getPieceAt(state, targetPos);
        if (victim && victim.team !== piece.team) {
          if (isKingUnit(victim)) {
            if (!tryBlockControlWithKrypton(state, victim, events)) {
              victim.stunnedTurns = Math.max(victim.stunnedTurns ?? 0, 1);
            }
          } else {
            const killed = eliminateChessPiece(state, victim, piece, events, `${def.name}: Прыжок из засады`, {
              isIndirect: true,
            });
            if (killed) reducePieceCooldowns(piece, events);
          }
        }
      }
      piece.cooldowns[abilityDef.id] = abilityDef.cooldown;
      state.stats.abilitiesUsed += 1;
      return { handled: true, ok: true, consumedTurnAction: true };
    }

    case 'ape_fierce_onslaught': {
      if (!targetPos) return { handled: true, ok: false, consumedTurnAction: false };
      events.push(
        { type: 'vfx_beam', kind: 'ape_spear', from: { ...piece.pos }, to: { ...targetPos } },
        { type: 'vfx_burst', kind: 'pack_aura', pos: { ...targetPos } },
        { type: 'sound', sfx: 'silentSlash', unitId: 'ape_rocket', abilityId: 'ape_fierce_onslaught', cue: 'ape_spear' }
      );
      if (isBossMode) {
        const halfDmg = Math.round(((abilityDef.bossDamage ?? 26) + bonusAtk) / 2);
        if (isBossAt(state.boss, targetPos)) {
          damageBoss(state, halfDmg, targetPos, `${def.name}: Шквальный натиск (1/2)`, events);
          if (state.boss && state.boss.hp > 0 && !state.winner) {
            damageBoss(state, halfDmg, { ...state.boss.pos }, `${def.name}: Шквальный натиск (2/2)`, events);
          }
        } else {
          const m = getMinionAt(state, targetPos);
          if (m) {
            const killed = damageMinion(state, m, halfDmg * 2, `${def.name}: Шквальный натиск`, events);
            if (killed) reducePieceCooldowns(piece, events);
          }
          const ba = getBossAllyAt(state, targetPos);
          if (ba) {
            const killed = damageBossAlly(state, ba, halfDmg * 2, `${def.name}: Шквальный натиск`, events);
            if (killed) reducePieceCooldowns(piece, events);
          }
        }
      } else {
        const victim = getPieceAt(state, targetPos);
        if (victim && victim.team !== piece.team) {
          if (isKingUnit(victim)) {
            if (!tryBlockControlWithKrypton(state, victim, events)) {
              victim.stunnedTurns = Math.max(victim.stunnedTurns ?? 0, 1);
            }
          } else {
            const killed = eliminateChessPiece(state, victim, piece, events, `${def.name}: Шквальный натиск`);
            if (killed) reducePieceCooldowns(piece, events);
          }
          // Push an adjacent enemy back 1 square
          const neighbor = state.pieces.find(
            (p) => p.team !== piece.team && chebyshevDist(p.pos, targetPos) === 1 && !isImmuneToKnockback(p, state)
          );
          if (neighbor) {
            const dr = Math.sign(neighbor.pos.row - targetPos.row);
            const dc = Math.sign(neighbor.pos.col - targetPos.col);
            const pushTo = { row: neighbor.pos.row + dr, col: neighbor.pos.col + dc };
            if (inBounds(pushTo, boardSize) && isCellFree(state, pushTo)) {
              const oldP = { ...neighbor.pos };
              neighbor.pos = pushTo;
              events.push({ type: 'move', pieceId: neighbor.id, from: oldP, to: pushTo });
            }
          }
        }
      }
      piece.cooldowns[abilityDef.id] = abilityDef.cooldown;
      state.stats.abilitiesUsed += 1;
      return { handled: true, ok: true, consumedTurnAction: true };
    }

    case 'ape_eagle_strike': {
      if (!targetPos) return { handled: true, ok: false, consumedTurnAction: false };
      events.push(
        { type: 'vfx_beam', kind: 'eagle_dive', from: { ...piece.pos }, to: { ...targetPos } },
        { type: 'sound', sfx: 'sniperShot', unitId: 'ape_noa', abilityId: 'ape_eagle_strike', cue: 'ape_eagle_screech' }
      );
      if (isBossMode) {
        const dist = chebyshevDist(piece.pos, targetPos);
        const mult = dist >= 3 ? 1.2 : 1;
        const dmg = Math.round(((abilityDef.bossDamage ?? 20) + bonusAtk) * mult);
        const hitBoss = isBossAt(state.boss, targetPos);
        const m = getMinionAt(state, targetPos);
        const ba = getBossAllyAt(state, targetPos);
        if (hitBoss && state.boss) {
          state.boss.eagleMarkTurns = 2;
          damageBoss(state, dmg, targetPos, `${def.name}: Метка орла Сан-Ди`, events, { pierceShield: true });
          events.push({ type: 'floating_text', pos: { ...targetPos }, text: '🦅 МЕТКА ОРЛА +35%!', color: 'amber' });
          stripTelegraphAtCell(state, targetPos, events);
        } else if (m) {
          damageMinion(state, m, dmg, `${def.name}: Метка орла Сан-Ди`, events);
        } else if (ba) {
          ba.eagleMarkTurns = 2;
          damageBossAlly(state, ba, dmg, `${def.name}: Метка орла Сан-Ди`, events);
          events.push({ type: 'floating_text', pos: { ...ba.pos }, text: '🦅 МЕТКА +35%!', color: 'amber' });
        } else if (stripTelegraphAtCell(state, targetPos, events)) {
          addLog(state, `Орёл Сан-Ди сорвал клетку телеграфа босса на ${formatCoord(targetPos, boardSize)}!`, 'ability');
        }
      } else {
        const victim = getPieceAt(state, targetPos);
        if (victim && victim.team !== piece.team) {
          victim.eagleMarkTurns = 2;
          const weakened =
            (victim.noAttackTurns ?? 0) > 0 || (victim.stunnedTurns ?? 0) > 0 || victim.frozenTurns > 0;
          if (weakened && !isKingUnit(victim)) {
            eliminateChessPiece(state, victim, piece, events, `${def.name}: Метка орла Сан-Ди`, {
              isIndirect: true,
            });
          } else if (!tryBlockControlWithKrypton(state, victim, events)) {
            victim.noAttackTurns = Math.max(victim.noAttackTurns ?? 0, 1);
            victim.stunnedTurns = Math.max(victim.stunnedTurns ?? 0, 1);
            events.push({ type: 'floating_text', pos: { ...victim.pos }, text: '🦅 МЕТКА ОРЛА!', color: 'amber' });
          }
        }
      }
      piece.cooldowns[abilityDef.id] = abilityDef.cooldown;
      state.stats.abilitiesUsed += 1;
      return { handled: true, ok: true, consumedTurnAction: true };
    }

    case 'ape_tactical_regroup': {
      if (!targetPos) return { handled: true, ok: false, consumedTurnAction: false };
      const oldPos = { ...piece.pos };
      const ally = getPieceAt(state, targetPos);
      if (ally && ally.team === piece.team && ally.id !== piece.id && !ally.isBossAlly && !ally.isPlayerAlly) {
        piece.pos = { ...ally.pos };
        ally.pos = oldPos;
        piece.hasMoved = true;
        ally.hasMoved = true;
        events.push(
          { type: 'move', pieceId: piece.id, from: oldPos, to: { ...piece.pos }, teleport: true },
          { type: 'move', pieceId: ally.id, from: { ...piece.pos }, to: oldPos, teleport: true },
          { type: 'vfx_burst', kind: 'pack_aura', pos: oldPos },
          { type: 'vfx_burst', kind: 'pack_aura', pos: { ...piece.pos } },
          { type: 'floating_text', pos: oldPos, text: 'РОКИРОВКА!', color: 'cyan' },
          { type: 'sound', sfx: 'shadowStep', unitId: 'ape_noa', abilityId: 'ape_tactical_regroup', cue: 'ape_eagle_screech' }
        );
        addLog(
          state,
          `${def.name} обменялся позицией с ${getPieceDef(ally).name} (${formatCoord(oldPos, boardSize)} ↔ ${formatCoord(piece.pos, boardSize)})!`,
          'ability'
        );
      } else if (isCellFree(state, targetPos)) {
        piece.pos = { ...targetPos };
        piece.hasMoved = true;
        events.push(
          { type: 'move', pieceId: piece.id, from: oldPos, to: { ...targetPos } },
          { type: 'vfx_burst', kind: 'pack_aura', pos: { ...targetPos } },
          { type: 'sound', sfx: 'move', unitId: 'ape_noa', abilityId: 'ape_tactical_regroup', cue: 'ape_eagle_screech' }
        );
      } else {
        return { handled: true, ok: false, consumedTurnAction: false };
      }
      piece.cooldowns[abilityDef.id] = abilityDef.cooldown;
      state.stats.abilitiesUsed += 1;
      return { handled: true, ok: true, consumedTurnAction: true };
    }

    case 'ape_rifle_burst': {
      if (!targetPos) return { handled: true, ok: false, consumedTurnAction: false };
      events.push(
        { type: 'vfx_beam', kind: 'koba_tracer_burst', from: { ...piece.pos }, to: { ...targetPos } },
        { type: 'sound', sfx: 'minigun', unitId: 'ape_koba', abilityId: 'ape_rifle_burst', cue: 'ape_koba_rifle' }
      );
      const obs = getObstacleAt(state, targetPos);
      if (obs) {
        destroyObstacleWithShrapnel(state, obs, `${def.name}: Трофейный автомат`, events);
      } else if (isBossMode) {
        const mult = getKobaWoundedMultiplier(state, targetPos);
        const dmg = Math.round(((abilityDef.bossDamage ?? 26) + bonusAtk) * mult);
        if (isBossAt(state.boss, targetPos) && state.boss) {
          // Shield Theft! Steal Megatron Cyber-Shield or Godzilla Alpha Scales onto Koba!
          let stoleShield = false;
          if ((state.boss.cyberShieldTurns ?? 0) > 0) {
            state.boss.cyberShieldTurns = 0;
            stoleShield = true;
          }
          if (state.boss.alphaScalesActive) {
            state.boss.alphaScalesActive = false;
            stoleShield = true;
          }
          if (stoleShield) {
            piece.damageShieldTurns = Math.max(piece.damageShieldTurns ?? 0, 2);
            events.push({ type: 'floating_text', pos: { ...piece.pos }, text: 'ЩИТ УКРАДЕН!', color: 'red' });
            addLog(state, 'Коба сорвал защиту босса и присвоил щит себе на 2 хода!', 'ability');
          }
          damageBoss(state, dmg, targetPos, `${def.name}: Трофейный автомат`, events, {
            pierceShield: true,
          });
        } else {
          const m = getMinionAt(state, targetPos);
          if (m) damageMinion(state, m, dmg, `${def.name}: Трофейный автомат`, events);
          const ba = getBossAllyAt(state, targetPos);
          if (ba) {
            if ((ba.damageShieldTurns ?? 0) > 0) {
              ba.damageShieldTurns = 0;
              piece.damageShieldTurns = Math.max(piece.damageShieldTurns ?? 0, 2);
              events.push({ type: 'floating_text', pos: { ...piece.pos }, text: 'ЩИТ УКРАДЕН!', color: 'red' });
            }
            damageBossAlly(state, ba, dmg, `${def.name}: Трофейный автомат`, events);
          }
        }
      } else {
        const victim = getPieceAt(state, targetPos);
        if (victim && victim.team !== piece.team) {
          // Steal invulnerability or disguise shield in Chess!
          if ((victim.invulnerableTurns ?? 0) > 0 || (victim.disguisedTurns ?? 0) > 0) {
            victim.invulnerableTurns = 0;
            victim.disguisedTurns = 0;
            piece.invulnerableTurns = Math.max(piece.invulnerableTurns ?? 0, 1);
            events.push({ type: 'floating_text', pos: { ...piece.pos }, text: 'ЩИТ УКРАДЕН!', color: 'red' });
          }
          if (isKingUnit(victim)) {
            if (!tryBlockControlWithKrypton(state, victim, events)) {
              victim.stunnedTurns = Math.max(victim.stunnedTurns ?? 0, 1);
            }
          } else {
            eliminateChessPiece(state, victim, piece, events, `${def.name}: Трофейный автомат`, {
              isIndirect: true,
              pierceArmor: true,
            });
          }
        }
      }
      piece.cooldowns[abilityDef.id] = abilityDef.cooldown;
      state.stats.abilitiesUsed += 1;
      return { handled: true, ok: true, consumedTurnAction: true };
    }

    case 'ape_treacherous_lunge': {
      if (!targetPos) return { handled: true, ok: false, consumedTurnAction: false };
      piece.kobaCounterTurns = 2;
      events.push(
        { type: 'vfx_beam', kind: 'koba_tracer_burst', from: { ...piece.pos }, to: { ...targetPos } },
        { type: 'vfx_burst', kind: 'koba_counter', pos: { ...piece.pos } },
        { type: 'floating_text', pos: { ...piece.pos }, text: 'КОНТРАТАКА!', color: 'red' },
        { type: 'sound', sfx: 'silentSlash', unitId: 'ape_koba', abilityId: 'ape_treacherous_lunge', cue: 'ape_koba_rifle' }
      );
      if (isBossMode) {
        const mult = getKobaWoundedMultiplier(state, targetPos);
        const dmg = Math.round(((abilityDef.bossDamage ?? 28) + bonusAtk) * mult);
        if (isBossAt(state.boss, targetPos)) {
          damageBoss(state, dmg, targetPos, `${def.name}: Вероломный рывок`, events, {
            pierceShield: true,
          });
        } else {
          const m = getMinionAt(state, targetPos);
          if (m) damageMinion(state, m, dmg, `${def.name}: Вероломный рывок`, events);
          const ba = getBossAllyAt(state, targetPos);
          if (ba) damageBossAlly(state, ba, dmg, `${def.name}: Вероломный рывок`, events);
        }
      } else {
        const victim = getPieceAt(state, targetPos);
        if (victim && victim.team !== piece.team) {
          if (isKingUnit(victim)) {
            if (!tryBlockControlWithKrypton(state, victim, events)) {
              victim.stunnedTurns = Math.max(victim.stunnedTurns ?? 0, 1);
            }
          } else {
            eliminateChessPiece(state, victim, piece, events, `${def.name}: Вероломный рывок`, {
              pierceArmor: true,
            });
          }
          const adjEnemy = state.pieces.find(
            (p) => p.team !== piece.team && chebyshevDist(p.pos, targetPos) === 1
          );
          if (adjEnemy && !tryBlockControlWithKrypton(state, adjEnemy, events)) {
            adjEnemy.stunnedTurns = Math.max(adjEnemy.stunnedTurns ?? 0, 1);
            events.push({ type: 'floating_text', pos: { ...adjEnemy.pos }, text: 'ОГЛУШЁН!', color: 'red' });
          }
        }
      }
      piece.cooldowns[abilityDef.id] = abilityDef.cooldown;
      state.stats.abilitiesUsed += 1;
      return { handled: true, ok: true, consumedTurnAction: true };
    }

    case 'ape_war_cry': {
      events.push(
        { type: 'vfx_burst', kind: 'caesar_war_cry', pos: { ...piece.pos } },
        { type: 'floating_text', pos: { ...piece.pos }, text: 'НАТИСК СТАИ!', color: 'lime' },
        { type: 'sound', sfx: 'bossRoar', unitId: 'ape_caesar', abilityId: 'ape_war_cry', cue: 'ape_war_cry' }
      );
      const allies = (isBossMode ? getAllFriendlyRaidUnits(state) : state.pieces.filter((p) => p.team === piece.team)).filter(
        (u) => chebyshevDist(piece.pos, u.pos) <= 2
      );
      for (const u of allies) {
        if (u.id !== piece.id) {
          reducePieceCooldowns(u, events);
          u.caesarRallyTurns = 2;
          u.packOnslaughtTurns = 2;
          events.push({ type: 'vfx_burst', kind: 'pack_aura', pos: { ...u.pos } });
        }
        if (isBossMode) {
          const heal = abilityDef.raidHeal ?? 10;
          const gained = Math.min(u.maxHp - u.hp, heal);
          u.hp = Math.min(u.maxHp, u.hp + heal);
          if (gained > 0) {
            events.push({ type: 'floating_text', pos: { ...u.pos }, text: `+${gained} HP`, color: 'lime' });
          }
        }
      }
      if (isBossMode) {
        const dmg = (abilityDef.bossDamage ?? 14) + bonusAtk;
        if (state.boss) {
          const closeBossCell = {
            row: Math.max(state.boss.pos.row, Math.min(piece.pos.row, state.boss.pos.row + state.boss.height - 1)),
            col: Math.max(state.boss.pos.col, Math.min(piece.pos.col, state.boss.pos.col + state.boss.width - 1)),
          };
          if (chebyshevDist(piece.pos, closeBossCell) <= 2) {
            damageBoss(state, dmg, closeBossCell, `${def.name}: Натиск стаи`, events);
          }
          // Synchronized Pack Volley: up to 2 adjacent allies immediately launch a coordinated 12-dmg strike into the Boss!
          let packVolleys = 0;
          for (const u of allies) {
            if (state.winner || !state.boss || packVolleys >= 2) break;
            if (u.id === piece.id || u.isPlayerAlly) continue;
            const bossNearest = {
              row: Math.max(state.boss.pos.row, Math.min(u.pos.row, state.boss.pos.row + state.boss.height - 1)),
              col: Math.max(state.boss.pos.col, Math.min(u.pos.col, state.boss.pos.col + state.boss.width - 1)),
            };
            if (chebyshevDist(u.pos, bossNearest) <= 4) {
              packVolleys += 1;
              events.push(
                { type: 'vfx_beam', kind: 'ape_spear', from: { ...u.pos }, to: bossNearest },
                { type: 'floating_text', pos: { ...u.pos }, text: 'ЗАЛП СТАИ!', color: 'lime' }
              );
              damageBoss(state, 12, bossNearest, `Залп стаи (${getPieceDef(u).name})`, events);
            }
          }
        }
        for (const m of [...state.minions]) {
          if (chebyshevDist(piece.pos, m.pos) <= 2) {
            damageMinion(state, m, dmg, `${def.name}: Натиск стаи`, events);
          }
        }
        for (const ba of state.pieces.filter((p) => p.isBossAlly && chebyshevDist(piece.pos, p.pos) <= 2)) {
          damageBossAlly(state, ba, dmg, `${def.name}: Натиск стаи`, events);
        }
      } else {
        for (const enemy of state.pieces.filter(
          (p) => p.team !== piece.team && chebyshevDist(piece.pos, p.pos) <= 1 && !isImmuneToKnockback(p, state)
        )) {
          const dr = Math.sign(enemy.pos.row - piece.pos.row);
          const dc = Math.sign(enemy.pos.col - piece.pos.col);
          const pushTo = { row: enemy.pos.row + dr, col: enemy.pos.col + dc };
          if (inBounds(pushTo, boardSize) && isCellFree(state, pushTo)) {
            const oldP = { ...enemy.pos };
            enemy.pos = pushTo;
            events.push({ type: 'move', pieceId: enemy.id, from: oldP, to: pushTo });
          }
        }
      }
      addLog(state, `${def.name} возглавил Натиск стаи (-1 КД, +6 ATK и синхронный залп)!`, 'ability');
      piece.cooldowns[abilityDef.id] = abilityDef.cooldown;
      state.stats.abilitiesUsed += 1;
      return { handled: true, ok: true, consumedTurnAction: true };
    }

    case 'ape_leader_spear': {
      if (!targetPos) return { handled: true, ok: false, consumedTurnAction: false };
      events.push(
        { type: 'vfx_beam', kind: 'ape_spear', from: { ...piece.pos }, to: { ...targetPos } },
        { type: 'sound', sfx: 'harpoon', unitId: 'ape_caesar', abilityId: 'ape_leader_spear', cue: 'ape_spear' }
      );
      if (isBossMode) {
        const dmg = (abilityDef.bossDamage ?? 22) + bonusAtk;
        if (isBossAt(state.boss, targetPos)) {
          damageBoss(state, dmg, targetPos, `${def.name}: Удар вожака`, events, { pierceShield: true });
        } else {
          const m = getMinionAt(state, targetPos);
          const ba = getBossAllyAt(state, targetPos);
          if (m) damageMinion(state, m, dmg, `${def.name}: Удар вожака`, events);
          else if (ba) damageBossAlly(state, ba, dmg, `${def.name}: Удар вожака`, events);
          else stripTelegraphAtCell(state, targetPos, events);
        }
      } else {
        const victim = getPieceAt(state, targetPos);
        if (victim && victim.team !== piece.team) {
          if (isKingUnit(victim)) {
            if (!tryBlockControlWithKrypton(state, victim, events)) {
              victim.stunnedTurns = Math.max(victim.stunnedTurns ?? 0, 1);
            }
          } else {
            eliminateChessPiece(state, victim, piece, events, `${def.name}: Удар вожака`, {
              pierceArmor: true,
            });
          }
        }
      }
      piece.cooldowns[abilityDef.id] = abilityDef.cooldown;
      state.stats.abilitiesUsed += 1;
      return { handled: true, ok: true, consumedTurnAction: true };
    }

    default:
      return { handled: false, ok: false, consumedTurnAction: false };
  }
}

import {
  ALL_EIGHT_DIRS,
  ORTHO_DIRS,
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
  nextUid,
  samePos,
} from '../board';
import { getPieceDef } from '../characters';
import {
  damageBoss,
  damageBossAlly,
  damageMinion,
  eliminateChessPiece,
  isImmuneToKnockback,
  tryBlockControlWithKrypton,
} from '../combat';
import { AbilityDefinition } from './index';
import { GameEvent, GameState, Piece, Pos } from '../types';

function stripBossTelegraphCells(
  state: GameState,
  nearPos: Pos,
  maxCells: number,
  events: GameEvent[]
): number {
  if (!state.boss || state.boss.telegraphs.length === 0) return 0;
  let removed = 0;
  for (const tele of state.boss.telegraphs) {
    if (removed >= maxCells) break;
    if (tele.cells.length === 0) continue;
    // Prefer removing cells closest to nearPos (or any dangerous cell)
    const indexed = tele.cells.map((c, idx) => ({ c, idx, d: chebyshevDist(c, nearPos) }));
    indexed.sort((a, b) => a.d - b.d);
    const removeIdxs = new Set<number>();
    for (const item of indexed) {
      if (removed >= maxCells) break;
      removeIdxs.add(item.idx);
      removed += 1;
      events.push({
        type: 'floating_text',
        pos: { ...item.c },
        text: 'ТЕЛЕГРАФ СОРВАН!',
        color: 'cyan',
      });
    }
    tele.cells = tele.cells.filter((_, idx) => !removeIdxs.has(idx));
  }
  state.boss.telegraphs = state.boss.telegraphs.filter((t) => t.cells.length > 0);
  return removed;
}

function getChewbaccaBonus(piece: Piece): number {
  return piece.hp <= Math.floor(piece.maxHp * 0.5) ? 5 : 0;
}

export function starWarsAbilityTargetProvider(
  state: GameState,
  piece: Piece,
  abilityDef: AbilityDefinition
): { handled: boolean; canUse?: boolean; reason?: string; targets?: Pos[] } {
  if (!abilityDef.id.startsWith('sw_')) return { handled: false };
  const boardSize = getBoardSize(state);
  const isBossMode = state.mode === 'boss_raid';
  const targets: Pos[] = [];

  switch (abilityDef.id) {
    case 'sw_blaster_shot':
    case 'sw_force_push': {
      for (const dir of ALL_EIGHT_DIRS) {
        for (let step = 1; step <= abilityDef.range; step++) {
          const p = { row: piece.pos.row + dir.row * step, col: piece.pos.col + dir.col * step };
          if (!inBounds(p, boardSize)) break;
          const obs = getObstacleAt(state, p);
          if (obs) {
            if (abilityDef.id === 'sw_force_push' && (!isBossMode || obs.owner !== piece.team)) {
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

    case 'sw_bowcaster': {
      for (const dir of ALL_EIGHT_DIRS) {
        for (let step = 1; step <= abilityDef.range; step++) {
          const p = { row: piece.pos.row + dir.row * step, col: piece.pos.col + dir.col * step };
          if (!inBounds(p, boardSize)) break;
          const obs = getObstacleAt(state, p);
          if (obs) {
            if (!isBossMode || obs.owner !== piece.team) targets.push(p);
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

    case 'sw_suppressing_fire': {
      // Overwatch Sector: can target an enemy/Boss OR any empty square within range 3 to lay a 3-cell killzone!
      for (let r = 0; r < boardSize; r++) {
        for (let c = 0; c < boardSize; c++) {
          const p = { row: r, col: c };
          if (samePos(p, piece.pos) || chebyshevDist(piece.pos, p) > abilityDef.range) continue;
          if (isBossMode) {
            if (isBossAt(state.boss, p) || getMinionAt(state, p) || getBossAllyAt(state, p) || isCellFree(state, p)) {
              targets.push(p);
            }
          } else {
            const occ = getPieceAt(state, p);
            if ((occ && occ.team !== piece.team) || isCellFree(state, p)) targets.push(p);
          }
        }
      }
      return { handled: true, targets };
    }

    case 'sw_dark_rage': {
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

    case 'sw_wookiee_roar': {
      for (const dir of ORTHO_DIRS) {
        for (let step = 1; step <= abilityDef.range; step++) {
          const p = { row: piece.pos.row + dir.row * step, col: piece.pos.col + dir.col * step };
          if (!isCellFree(state, p)) break;
          targets.push(p);
        }
      }
      return { handled: true, targets };
    }

    case 'sw_saber_spin':
    case 'sw_ataru_leap': {
      for (let r = 0; r < boardSize; r++) {
        for (let c = 0; c < boardSize; c++) {
          const p = { row: r, col: c };
          if (samePos(p, piece.pos)) continue;
          if (chebyshevDist(piece.pos, p) <= abilityDef.range && isCellFree(state, p)) {
            targets.push(p);
          }
        }
      }
      return { handled: true, targets };
    }

    case 'sw_jedi_guard': {
      for (const ally of state.pieces) {
        if (ally.team !== piece.team || Boolean(ally.isBossAlly) !== Boolean(piece.isBossAlly)) continue;
        if (chebyshevDist(piece.pos, ally.pos) > abilityDef.range) continue;
        if (!isBossMode && (ally.invulnerableTurns ?? 0) > 0) continue;
        targets.push({ ...ally.pos });
      }
      return { handled: true, targets };
    }

    case 'sw_force_meditation': {
      // 2-step Force Tempo Control: pick Yoda or any friendly non-NPC ally within range 4
      const allies = isBossMode
        ? getRaidHeroes(state)
        : state.pieces.filter((p) => p.team === piece.team && !p.isPlayerAlly);
      for (const ally of allies) {
        if (chebyshevDist(piece.pos, ally.pos) <= abilityDef.range) {
          targets.push({ ...ally.pos });
        }
      }
      if (targets.length === 0) targets.push({ ...piece.pos });
      return { handled: true, canUse: true, targets };
    }

    default:
      return { handled: false };
  }
}

export function starWarsAbilityExecutor(
  state: GameState,
  piece: Piece,
  abilityDef: AbilityDefinition,
  targetPos: Pos | undefined,
  secondaryTarget: Pos | undefined,
  events: GameEvent[]
): { handled: boolean; ok: boolean; consumedTurnAction: boolean } {
  if (!abilityDef.id.startsWith('sw_')) {
    return { handled: false, ok: false, consumedTurnAction: false };
  }

  const boardSize = getBoardSize(state);
  const isBossMode = state.mode === 'boss_raid';

  // 2-step (with 1-step & self fallback): Yoda Force Tempo Control
  if (abilityDef.id === 'sw_force_meditation') {
    const focusAlly = targetPos
      ? (getPieceAt(state, targetPos) ?? piece)
      : piece;
    if (focusAlly.team !== piece.team || focusAlly.isPlayerAlly) {
      return { handled: true, ok: false, consumedTurnAction: false };
    }

    piece.cooldowns[abilityDef.id] = abilityDef.cooldown;
    state.stats.abilitiesUsed += 1;

    // Optional Force Reposition if secondaryTarget is a valid free tile within Chebyshev 2 of focusAlly
    if (
      secondaryTarget &&
      !samePos(secondaryTarget, focusAlly.pos) &&
      chebyshevDist(focusAlly.pos, secondaryTarget) <= 2 &&
      isCellFree(state, secondaryTarget)
    ) {
      const prev = { ...focusAlly.pos };
      focusAlly.pos = { ...secondaryTarget };
      focusAlly.hasMoved = true;
      state.lastMove = { from: prev, to: { ...secondaryTarget }, kind: 'teleport', pieceId: focusAlly.id };
      events.push(
        { type: 'move', pieceId: focusAlly.id, from: prev, to: { ...secondaryTarget }, teleport: true },
        { type: 'vfx_beam', kind: 'saber_green_arc', from: prev, to: { ...secondaryTarget } },
        { type: 'vfx_burst', kind: 'force_push_wave', pos: { ...secondaryTarget } }
      );
    }

    // Focus ally gets -2 CD, full cleanse, and +14 HP in Raid
    focusAlly.frozenTurns = 0;
    focusAlly.stunnedTurns = 0;
    focusAlly.noAttackTurns = 0;
    if (focusAlly.karmaDamage && focusAlly.karmaDamage > 0) focusAlly.karmaDamage = 0;
    if (focusAlly.id !== piece.id) {
      for (const k of Object.keys(focusAlly.cooldowns) as Array<keyof Piece['cooldowns']>) {
        const cdVal = focusAlly.cooldowns[k];
        if (typeof cdVal === 'number' && cdVal > 0) {
          if (cdVal <= 2) delete focusAlly.cooldowns[k];
          else focusAlly.cooldowns[k] = cdVal - 2;
        }
      }
      events.push({ type: 'floating_text', pos: { ...focusAlly.pos }, text: 'ТЕМП СИЛЫ -2 КД!', color: 'lime' });
    }
    if (isBossMode) {
      const focusHeal = Math.min(abilityDef.raidHeal ?? 14, focusAlly.maxHp - focusAlly.hp);
      if (focusHeal > 0) {
        focusAlly.hp += focusHeal;
        events.push({ type: 'floating_text', pos: { ...focusAlly.pos }, text: `+${focusHeal} HP`, color: 'lime' });
      }
    }

    // Nearby allies within radius 2 of Yoda still receive -1 CD, cleanse, and +10 HP aura!
    let affectedCount = 1;
    const allies = isBossMode
      ? getRaidHeroes(state)
      : state.pieces.filter((p) => p.team === piece.team);

    for (const ally of allies) {
      if (ally.id === focusAlly.id) continue;
      if (chebyshevDist(piece.pos, ally.pos) > 2) continue;
      affectedCount += 1;
      ally.frozenTurns = 0;
      ally.stunnedTurns = 0;
      if (ally.karmaDamage && ally.karmaDamage > 0) ally.karmaDamage = 0;
      if (ally.id !== piece.id) {
        for (const k of Object.keys(ally.cooldowns) as Array<keyof Piece['cooldowns']>) {
          const cdVal = ally.cooldowns[k];
          if (typeof cdVal === 'number' && cdVal > 0) {
            if (cdVal <= 1) delete ally.cooldowns[k];
            else ally.cooldowns[k] = cdVal - 1;
          }
        }
      }
      if (isBossMode) {
        const healAmt = Math.min(10, ally.maxHp - ally.hp);
        if (healAmt > 0) {
          ally.hp += healAmt;
          events.push({
            type: 'floating_text',
            pos: { ...ally.pos },
            text: `+${healAmt} HP`,
            color: 'lime',
          });
        }
      }
      events.push({ type: 'vfx_burst', kind: 'medic_heal', pos: { ...ally.pos } });
    }

    events.push(
      { type: 'vfx_burst', kind: 'force_push_wave', pos: { ...piece.pos } },
      { type: 'floating_text', pos: { ...piece.pos }, text: 'КОНТРОЛЬ СИЛЫ!', color: 'lime' },
      { type: 'sound', sfx: 'buffFestive', unitId: 'sw_yoda', abilityId: 'sw_force_meditation', cue: 'sw_force' }
    );
    addLog(
      state,
      `Йода применил Контроль темпа Силы на ${getPieceDef(focusAlly).name} (усилено союзников: ${affectedCount})!`,
      'ability'
    );
    return { handled: true, ok: true, consumedTurnAction: true };
  }

  if (!targetPos) return { handled: true, ok: false, consumedTurnAction: false };

  piece.cooldowns[abilityDef.id] = abilityDef.cooldown;
  state.stats.abilitiesUsed += 1;

  switch (abilityDef.id) {
    case 'sw_blaster_shot': {
      events.push(
        { type: 'vfx_beam', kind: 'blaster_red', from: { ...piece.pos }, to: { ...targetPos } },
        { type: 'sound', sfx: 'armCannon', unitId: 'sw_stormtrooper', abilityId: 'sw_blaster_shot', cue: 'sw_blaster' }
      );
      if (isBossMode) {
        const minion = getMinionAt(state, targetPos);
        const bossAlly = getBossAllyAt(state, targetPos);
        if (minion) {
          damageMinion(state, minion, abilityDef.bossDamage, 'Бластер Штурмовика', events);
        } else if (bossAlly) {
          damageBossAlly(state, bossAlly, abilityDef.bossDamage, 'Бластер Штурмовика', events);
        } else if (isBossAt(state.boss, targetPos)) {
          damageBoss(state, abilityDef.bossDamage, targetPos, 'Бластер Штурмовика', events);
        }
      } else {
        const victim = getPieceAt(state, targetPos);
        if (victim && victim.team !== piece.team) {
          eliminateChessPiece(state, victim, piece, events, 'Бластерный выстрел', {
            isIndirect: true,
          });
        }
      }
      return { handled: true, ok: true, consumedTurnAction: true };
    }

    case 'sw_suppressing_fire': {
      events.push(
        { type: 'vfx_beam', kind: 'blaster_red', from: { ...piece.pos }, to: { ...targetPos } },
        { type: 'sound', sfx: 'armCannon', unitId: 'sw_stormtrooper', abilityId: 'sw_suppressing_fire', cue: 'sw_blaster' }
      );
      // Place a 3-cell Overwatch Sector perpendicular to shot direction (lasts 2 turns!)
      const dRow = Math.sign(targetPos.row - piece.pos.row);
      const dCol = Math.sign(targetPos.col - piece.pos.col);
      const perpA = dRow === 0 ? { row: -1, col: 0 } : dCol === 0 ? { row: 0, col: -1 } : { row: -dRow, col: dCol };
      const perpB = { row: -perpA.row, col: -perpA.col };
      const sectorCells = [
        targetPos,
        { row: targetPos.row + perpA.row, col: targetPos.col + perpA.col },
        { row: targetPos.row + perpB.row, col: targetPos.col + perpB.col },
      ].filter((c) => inBounds(c, boardSize) && !samePos(c, piece.pos));
      for (const sc of sectorCells) {
        if (!state.zones.some((z) => z.kind === 'overwatch_sector' && z.owner === piece.team && samePos(z.pos, sc))) {
          state.zones.push({
            id: nextUid(state, 'overwatch'),
            kind: 'overwatch_sector',
            pos: { ...sc },
            owner: piece.team,
            turnsRemaining: 2,
            sourcePieceId: piece.id,
          });
        }
      }
      events.push({ type: 'floating_text', pos: { ...targetPos }, text: 'СЕКТОР ПЕРЕХВАТА!', color: 'red' });
      if (isBossMode) {
        const minion = getMinionAt(state, targetPos);
        const bossAlly = getBossAllyAt(state, targetPos);
        if (minion) {
          minion.frozenTurns = Math.max(minion.frozenTurns, 1);
          damageMinion(state, minion, abilityDef.bossDamage, 'Сектор перехвата', events);
        } else if (bossAlly) {
          bossAlly.stunnedTurns = Math.max(bossAlly.stunnedTurns ?? 0, 1);
          damageBossAlly(state, bossAlly, abilityDef.bossDamage, 'Сектор перехвата', events);
        } else if (isBossAt(state.boss, targetPos)) {
          damageBoss(state, abilityDef.bossDamage, targetPos, 'Сектор перехвата', events);
          stripBossTelegraphCells(state, targetPos, 1, events);
        }
      } else {
        const victim = getPieceAt(state, targetPos);
        if (victim && victim.team !== piece.team) {
          if (!tryBlockControlWithKrypton(state, victim, events)) {
            victim.noAttackTurns = Math.max(victim.noAttackTurns ?? 0, 1);
            events.push({
              type: 'floating_text',
              pos: { ...targetPos },
              text: 'ПОДАВЛЕН!',
              color: 'amber',
            });
          }
        }
      }
      addLog(
        state,
        `Штурмовик выставил Сектор перехвата (${sectorCells.length} кл.) у ${formatCoord(targetPos, boardSize)}!`,
        'ability'
      );
      return { handled: true, ok: true, consumedTurnAction: true };
    }

    case 'sw_bowcaster': {
      const dmg = abilityDef.bossDamage + (isBossMode ? getChewbaccaBonus(piece) : 0);
      events.push(
        { type: 'vfx_beam', kind: 'bowcaster_bolt', from: { ...piece.pos }, to: { ...targetPos } },
        { type: 'sound', sfx: 'sniperShot', unitId: 'sw_chewbacca', abilityId: 'sw_bowcaster', cue: 'sw_chewbacca' }
      );
      const obs = getObstacleAt(state, targetPos);
      if (obs) {
        state.obstacles = state.obstacles.filter((o) => o.id !== obs.id);
        events.push(
          { type: 'vfx_burst', kind: 'explosion', pos: { ...targetPos } },
          { type: 'floating_text', pos: { ...targetPos }, text: 'ПРОБИТО!', color: 'amber' }
        );
        addLog(state, `Чубакка разнёс преграду выстрелом из боукастера!`, 'ability');
        return { handled: true, ok: true, consumedTurnAction: true };
      }
      const dr = Math.sign(targetPos.row - piece.pos.row);
      const dc = Math.sign(targetPos.col - piece.pos.col);
      if (isBossMode) {
        const minion = getMinionAt(state, targetPos);
        const bossAlly = getBossAllyAt(state, targetPos);
        if (minion) {
          const killed = damageMinion(state, minion, dmg, 'Боукастер Чубакки', events);
          if (!killed) {
            const pushDest = { row: minion.pos.row + dr, col: minion.pos.col + dc };
            if (isCellFree(state, pushDest)) minion.pos = pushDest;
          }
        } else if (bossAlly) {
          const killed = damageBossAlly(state, bossAlly, dmg, 'Боукастер Чубакки', events);
          if (!killed && !isImmuneToKnockback(bossAlly, state)) {
            const pushDest = { row: bossAlly.pos.row + dr, col: bossAlly.pos.col + dc };
            if (isCellFree(state, pushDest)) bossAlly.pos = pushDest;
          }
        } else if (isBossAt(state.boss, targetPos)) {
          damageBoss(state, dmg, targetPos, 'Боукастер Чубакки', events);
        }
      } else {
        const victim = getPieceAt(state, targetPos);
        if (victim && victim.team !== piece.team) {
          const killed = eliminateChessPiece(state, victim, piece, events, 'Боукастер Чубакки', {
            pierceArmor: true,
          });
          if (!killed && !isImmuneToKnockback(victim, state)) {
            const pushDest = { row: victim.pos.row + dr, col: victim.pos.col + dc };
            if (isCellFree(state, pushDest)) {
              const prev = { ...victim.pos };
              victim.pos = pushDest;
              events.push({ type: 'move', pieceId: victim.id, from: prev, to: pushDest });
            }
          }
        }
      }
      return { handled: true, ok: true, consumedTurnAction: true };
    }

    case 'sw_wookiee_roar': {
      const from = { ...piece.pos };
      piece.pos = { ...targetPos };
      piece.hasMoved = true;
      state.lastMove = { from, to: { ...targetPos }, kind: 'move', pieceId: piece.id };
      events.push(
        { type: 'move', pieceId: piece.id, from, to: { ...targetPos } },
        { type: 'vfx_burst', kind: 'explosion', pos: { ...targetPos } },
        { type: 'floating_text', pos: { ...targetPos }, text: 'РЁВ ВУКИ!', color: 'amber' },
        { type: 'sound', sfx: 'bossRoar', unitId: 'sw_chewbacca', abilityId: 'sw_wookiee_roar', cue: 'sw_chewbacca' }
      );

      if (isBossMode) {
        const dmg = abilityDef.bossDamage + getChewbaccaBonus(piece);
        const heal = Math.min(abilityDef.raidHeal ?? 8, piece.maxHp - piece.hp);
        if (heal > 0) {
          piece.hp += heal;
          events.push({ type: 'floating_text', pos: { ...piece.pos }, text: `+${heal} HP`, color: 'lime' });
        }
        let hitBoss = false;
        for (const d of ALL_EIGHT_DIRS) {
          if (state.winner) break;
          const adj = { row: piece.pos.row + d.row, col: piece.pos.col + d.col };
          if (!inBounds(adj, boardSize)) continue;
          const m = getMinionAt(state, adj);
          const ba = getBossAllyAt(state, adj);
          if (m) {
            m.frozenTurns = Math.max(m.frozenTurns, 1);
            damageMinion(state, m, dmg, 'Рёв вуки', events);
          } else if (ba) {
            ba.stunnedTurns = Math.max(ba.stunnedTurns ?? 0, 1);
            damageBossAlly(state, ba, dmg, 'Рёв вуки', events);
          } else if (!hitBoss && isBossAt(state.boss, adj)) {
            hitBoss = true;
            damageBoss(state, dmg, adj, 'Рёв вуки', events);
          }
        }
      } else {
        let stunnedOne = false;
        for (const d of ALL_EIGHT_DIRS) {
          const adj = { row: piece.pos.row + d.row, col: piece.pos.col + d.col };
          const enemy = getPieceAt(state, adj);
          if (!enemy || enemy.team === piece.team) continue;
          const pushDest = { row: adj.row + d.row, col: adj.col + d.col };
          if (!isImmuneToKnockback(enemy, state) && isCellFree(state, pushDest)) {
            const prev = { ...enemy.pos };
            enemy.pos = pushDest;
            events.push({ type: 'move', pieceId: enemy.id, from: prev, to: pushDest });
          } else if (!stunnedOne && !tryBlockControlWithKrypton(state, enemy, events)) {
            enemy.stunnedTurns = Math.max(enemy.stunnedTurns ?? 0, 1);
            stunnedOne = true;
            events.push({ type: 'floating_text', pos: { ...adj }, text: 'ОГЛУШЁН!', color: 'amber' });
          }
        }
      }
      addLog(state, `Чубакка ворвался на ${formatCoord(targetPos, boardSize)} с Рёвом вуки!`, 'ability');
      return { handled: true, ok: true, consumedTurnAction: true };
    }

    case 'sw_saber_spin': {
      const from = { ...piece.pos };
      piece.pos = { ...targetPos };
      piece.hasMoved = true;
      state.lastMove = { from, to: { ...targetPos }, kind: 'teleport', pieceId: piece.id };
      events.push(
        { type: 'move', pieceId: piece.id, from, to: { ...targetPos }, teleport: true },
        { type: 'vfx_beam', kind: 'saber_red_arc', from, to: { ...targetPos } },
        { type: 'vfx_burst', kind: 'saber_whirl_red', pos: { ...targetPos } },
        { type: 'floating_text', pos: { ...targetPos }, text: 'ВИХРЬ КЛИНКОВ!', color: 'red' },
        { type: 'sound', sfx: 'silentSlash', unitId: 'sw_maul', abilityId: 'sw_saber_spin', cue: 'sw_saber_red' }
      );
      if (isBossMode) {
        let hitBoss = false;
        for (const d of ALL_EIGHT_DIRS) {
          if (state.winner) break;
          const adj = { row: piece.pos.row + d.row, col: piece.pos.col + d.col };
          if (!inBounds(adj, boardSize)) continue;
          const m = getMinionAt(state, adj);
          const ba = getBossAllyAt(state, adj);
          if (m) {
            damageMinion(state, m, 18, 'Вихрь двойного клинка Мола', events);
          } else if (ba) {
            damageBossAlly(state, ba, 18, 'Вихрь двойного клинка Мола', events);
          } else if (!hitBoss && isBossAt(state.boss, adj)) {
            hitBoss = true;
            // Dual crimson slash: 14 + 14 (strips 2 Sans dodges!)
            damageBoss(state, 14, adj, 'Вихрь Мола (лезвие 1/2)', events);
            if (state.boss && state.boss.hp > 0 && !state.winner) {
              damageBoss(state, 14, { ...state.boss.pos }, 'Вихрь Мола (лезвие 2/2)', events);
            }
          }
        }
      } else {
        let hits = 0;
        for (const d of ALL_EIGHT_DIRS) {
          if (state.winner) break;
          const adj = { row: piece.pos.row + d.row, col: piece.pos.col + d.col };
          const enemy = getPieceAt(state, adj);
          if (enemy && enemy.team !== piece.team) {
            if (hits < 2) {
              hits += 1;
              eliminateChessPiece(state, enemy, piece, events, 'Вихрь двойного клинка Мола');
            } else if (!isImmuneToKnockback(enemy, state)) {
              const pushTo = { row: adj.row + d.row, col: adj.col + d.col };
              if (isCellFree(state, pushTo)) {
                const prev = { ...enemy.pos };
                enemy.pos = pushTo;
                events.push({ type: 'move', pieceId: enemy.id, from: prev, to: pushTo });
              }
            }
          }
        }
      }
      return { handled: true, ok: true, consumedTurnAction: true };
    }

    case 'sw_dark_rage': {
      events.push(
        { type: 'vfx_beam', kind: 'saber_red_arc', from: { ...piece.pos }, to: { ...targetPos } },
        { type: 'vfx_burst', kind: 'saber_whirl_red', pos: { ...targetPos } },
        { type: 'sound', sfx: 'silentSlash', unitId: 'sw_maul', abilityId: 'sw_dark_rage', cue: 'sw_saber_red' }
      );
      const spinCd = piece.cooldowns.sw_saber_spin ?? 0;
      if (spinCd > 0) {
        if (spinCd <= 1) delete piece.cooldowns.sw_saber_spin;
        else piece.cooldowns.sw_saber_spin = spinCd - 1;
      }
      if (isBossMode) {
        if (piece.hp < Math.floor(piece.maxHp * 0.7)) {
          const heal = Math.min(abilityDef.raidHeal ?? 8, piece.maxHp - piece.hp);
          if (heal > 0) {
            piece.hp += heal;
            events.push({ type: 'floating_text', pos: { ...piece.pos }, text: `+${heal} HP`, color: 'lime' });
          }
        }
        const m = getMinionAt(state, targetPos);
        const ba = getBossAllyAt(state, targetPos);
        if (m) {
          damageMinion(state, m, abilityDef.bossDamage, 'Тёмная ярость Мола', events);
        } else if (ba) {
          damageBossAlly(state, ba, abilityDef.bossDamage, 'Тёмная ярость Мола', events);
        } else if (isBossAt(state.boss, targetPos)) {
          damageBoss(state, abilityDef.bossDamage, targetPos, 'Тёмная ярость Мола', events);
        }
      } else {
        const victim = getPieceAt(state, targetPos);
        if (victim && victim.team !== piece.team) {
          eliminateChessPiece(state, victim, piece, events, 'Тёмная ярость Мола', {
            pierceArmor: true,
          });
        }
      }
      return { handled: true, ok: true, consumedTurnAction: true };
    }

    case 'sw_force_push': {
      events.push(
        { type: 'vfx_beam', kind: 'force_push', from: { ...piece.pos }, to: { ...targetPos } },
        { type: 'vfx_burst', kind: 'force_push_wave', pos: { ...targetPos } },
        { type: 'sound', sfx: 'waterWind', unitId: 'sw_obiwan', abilityId: 'sw_force_push', cue: 'sw_force' }
      );
      const obs = getObstacleAt(state, targetPos);
      if (obs) {
        state.obstacles = state.obstacles.filter((o) => o.id !== obs.id);
        events.push({ type: 'vfx_burst', kind: 'obsidian', pos: { ...targetPos } });
        addLog(state, 'Оби-Ван Кеноби снёс преграду Толчком Силы!', 'ability');
        return { handled: true, ok: true, consumedTurnAction: true };
      }
      const dr = Math.sign(targetPos.row - piece.pos.row);
      const dc = Math.sign(targetPos.col - piece.pos.col);
      if (isBossMode) {
        const m = getMinionAt(state, targetPos);
        const ba = getBossAllyAt(state, targetPos);
        if (m) {
          const killed = damageMinion(state, m, abilityDef.bossDamage, 'Толчок Силы Оби-Вана', events);
          if (!killed) {
            for (let s = 0; s < 2; s++) {
              const nextP = { row: m.pos.row + dr, col: m.pos.col + dc };
              if (isCellFree(state, nextP)) m.pos = nextP;
              else break;
            }
          }
        } else if (ba) {
          const killed = damageBossAlly(state, ba, abilityDef.bossDamage, 'Толчок Силы Оби-Вана', events);
          if (!killed && !isImmuneToKnockback(ba, state)) {
            for (let s = 0; s < 2; s++) {
              const nextP = { row: ba.pos.row + dr, col: ba.pos.col + dc };
              if (isCellFree(state, nextP)) ba.pos = nextP;
              else break;
            }
          }
        } else if (isBossAt(state.boss, targetPos)) {
          damageBoss(state, abilityDef.bossDamage, targetPos, 'Толчок Силы Оби-Вана', events);
          stripBossTelegraphCells(state, targetPos, 2, events);
        }
      } else {
        const victim = getPieceAt(state, targetPos);
        if (victim && victim.team !== piece.team) {
          if (isImmuneToKnockback(victim, state)) {
            events.push({ type: 'floating_text', pos: { ...targetPos }, text: 'СТОЙКОСТЬ!', color: 'cyan' });
          } else {
            const orig = { ...victim.pos };
            let collided = false;
            for (let s = 0; s < 2; s++) {
              const nextP = { row: victim.pos.row + dr, col: victim.pos.col + dc };
              if (!inBounds(nextP, boardSize)) {
                collided = true;
                break;
              }
              if (isCellFree(state, nextP)) {
                victim.pos = nextP;
              } else {
                collided = true;
                break;
              }
            }
            if (!samePos(orig, victim.pos)) {
              events.push({ type: 'move', pieceId: victim.id, from: orig, to: { ...victim.pos } });
            }
            if (collided && !tryBlockControlWithKrypton(state, victim, events)) {
              victim.stunnedTurns = Math.max(victim.stunnedTurns ?? 0, 1);
              events.push({
                type: 'floating_text',
                pos: { ...victim.pos },
                text: 'ОГЛУШЁН!',
                color: 'cyan',
              });
            }
            addLog(
              state,
              `Оби-Ван отбросил ${getPieceDef(victim).name} Толчком Силы на ${formatCoord(victim.pos, boardSize)}!`,
              'ability'
            );
          }
        }
      }
      return { handled: true, ok: true, consumedTurnAction: true };
    }

    case 'sw_jedi_guard': {
      const ally = getPieceAt(state, targetPos);
      if (!ally || ally.team !== piece.team) {
        return { handled: true, ok: false, consumedTurnAction: false };
      }
      ally.forceReflectTurns = 2;
      events.push(
        { type: 'vfx_beam', kind: 'saber_blue_arc', from: { ...piece.pos }, to: { ...ally.pos } },
        { type: 'vfx_burst', kind: 'force_reflect', pos: { ...ally.pos } },
        { type: 'floating_text', pos: { ...ally.pos }, text: 'ОТРАЖЕНИЕ СИЛЫ!', color: 'cyan' },
        { type: 'sound', sfx: 'buffFestive', unitId: 'sw_obiwan', abilityId: 'sw_jedi_guard', cue: 'sw_saber_blue' }
      );
      if (isBossMode) {
        const heal = Math.min(abilityDef.raidHeal ?? 12, ally.maxHp - ally.hp);
        if (heal > 0) ally.hp += heal;
        ally.damageShieldTurns = 2; // lasts through upcoming Boss turn!
        addLog(
          state,
          `Оби-Ван укрыл ${getPieceDef(ally).name} Отражением Силы (+${heal} HP, щит -70% и рикошет 22 ур. в босса)!`,
          'ability'
        );
      } else {
        ally.invulnerableTurns = Math.max(ally.invulnerableTurns ?? 0, 2);
        addLog(
          state,
          `Оби-Ван наложил на ${getPieceDef(ally).name} Отражение Силы (неуязвимость + рикошет дальнего удара)!`,
          'ability'
        );
      }
      return { handled: true, ok: true, consumedTurnAction: true };
    }

    case 'sw_ataru_leap': {
      const from = { ...piece.pos };
      piece.pos = { ...targetPos };
      piece.hasMoved = true;
      state.lastMove = { from, to: { ...targetPos }, kind: 'teleport', pieceId: piece.id };
      events.push(
        { type: 'move', pieceId: piece.id, from, to: { ...targetPos }, teleport: true },
        { type: 'vfx_beam', kind: 'saber_green_arc', from, to: { ...targetPos } },
        { type: 'vfx_burst', kind: 'jedi_guard', pos: { ...targetPos } },
        { type: 'floating_text', pos: { ...targetPos }, text: 'АТАРУ!', color: 'lime' },
        { type: 'sound', sfx: 'shadowStep', unitId: 'sw_yoda', abilityId: 'sw_ataru_leap', cue: 'sw_saber_green' }
      );
      if (isBossMode) {
        for (const d of ALL_EIGHT_DIRS) {
          const adj = { row: piece.pos.row + d.row, col: piece.pos.col + d.col };
          if (!inBounds(adj, boardSize)) continue;
          const ba = getBossAllyAt(state, adj);
          const m = getMinionAt(state, adj);
          if (isBossAt(state.boss, adj)) {
            damageBoss(state, abilityDef.bossDamage, adj, 'Атару-прыжок Йоды', events);
            break;
          } else if (ba) {
            damageBossAlly(state, ba, abilityDef.bossDamage, 'Атару-прыжок Йоды', events);
            break;
          } else if (m) {
            damageMinion(state, m, abilityDef.bossDamage, 'Атару-прыжок Йоды', events);
            break;
          }
        }
      }
      addLog(state, `Йода совершил Атару-прыжок на ${formatCoord(targetPos, boardSize)}!`, 'ability');
      return { handled: true, ok: true, consumedTurnAction: true };
    }

    default:
      return { handled: false, ok: false, consumedTurnAction: false };
  }
}

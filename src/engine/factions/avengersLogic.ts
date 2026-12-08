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
  getTelegraphedCellKeys,
  inBounds,
  isBossAt,
  isCellFree,
  manhattanDist,
  nextUid,
  posKey,
  samePos,
} from '../board';
import { getPieceDef } from '../characters';
import {
  damageBoss,
  damageBossAlly,
  damageMinion,
  destroyObstacleWithShrapnel,
  eliminateChessPiece,
  getHulkGammaRageBonus,
  isImmuneToKnockback,
  tryBlockControlWithKrypton,
} from '../combat';
import { AbilityDefinition, isKingUnit } from './index';
import { GameEvent, GameState, Piece, Pos } from '../types';

function triggerThorChainLightning(
  state: GameState,
  thor: Piece,
  startPos: Pos,
  events: GameEvent[],
  maxHops = 3
): void {
  if (state.winner) return;
  const visitedIds = new Set<string>();
  let currPos = { ...startPos };

  if (state.mode === 'boss_raid') {
    for (let hop = 0; hop < maxHops; hop++) {
      if (state.winner) break;
      const nextMinion = state.minions.find(
        (m) => !visitedIds.has(m.id) && chebyshevDist(m.pos, currPos) <= 2 && !samePos(m.pos, currPos)
      );
      if (nextMinion) {
        visitedIds.add(nextMinion.id);
        events.push({ type: 'vfx_beam', kind: 'thor_chain_lightning', from: { ...currPos }, to: { ...nextMinion.pos } });
        currPos = { ...nextMinion.pos };
        damageMinion(state, nextMinion, 12, 'Цепная молния Тора', events);
        continue;
      }
      const nextAlly = state.pieces.find(
        (p) => p.isBossAlly && !visitedIds.has(p.id) && chebyshevDist(p.pos, currPos) <= 2 && !samePos(p.pos, currPos)
      );
      if (nextAlly) {
        visitedIds.add(nextAlly.id);
        events.push({ type: 'vfx_beam', kind: 'thor_chain_lightning', from: { ...currPos }, to: { ...nextAlly.pos } });
        currPos = { ...nextAlly.pos };
        damageBossAlly(state, nextAlly, 12, 'Цепная молния Тора', events);
        continue;
      }
      break;
    }
  } else {
    for (let hop = 0; hop < Math.min(2, maxHops); hop++) {
      const nextEnemy = state.pieces.find(
        (p) =>
          p.team !== thor.team &&
          !visitedIds.has(p.id) &&
          !samePos(p.pos, currPos) &&
          chebyshevDist(p.pos, currPos) <= 2
      );
      if (!nextEnemy) break;
      visitedIds.add(nextEnemy.id);
      events.push({ type: 'vfx_beam', kind: 'thor_chain_lightning', from: { ...currPos }, to: { ...nextEnemy.pos } });
      currPos = { ...nextEnemy.pos };
      if (!tryBlockControlWithKrypton(state, nextEnemy, events)) {
        nextEnemy.stunnedTurns = Math.max(nextEnemy.stunnedTurns ?? 0, 1);
        events.push({ type: 'floating_text', pos: { ...nextEnemy.pos }, text: '⚡ ЦЕПЬ!', color: 'cyan' });
      }
    }
  }
}

export function avengersAbilityTargetProvider(
  state: GameState,
  piece: Piece,
  abilityDef: AbilityDefinition
): { handled: boolean; canUse?: boolean; reason?: string; targets?: Pos[] } {
  if (!abilityDef.id.startsWith('av_')) return { handled: false };
  const boardSize = getBoardSize(state);
  const isBossMode = state.mode === 'boss_raid';
  const targets: Pos[] = [];

  switch (abilityDef.id) {
    case 'av_micro_strike': {
      // Quantum Realm: self-cast to enter Quantum Phase OR strike an enemy in range 2 & vanish into Quantum Realm!
      targets.push({ ...piece.pos });
      for (const dir of ALL_EIGHT_DIRS) {
        for (let step = 1; step <= abilityDef.range; step++) {
          const p = { row: piece.pos.row + dir.row * step, col: piece.pos.col + dir.col * step };
          if (!inBounds(p, boardSize)) break;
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

    case 'av_giant_push': {
      for (const dir of ALL_EIGHT_DIRS) {
        const p = { row: piece.pos.row + dir.row, col: piece.pos.col + dir.col };
        if (!inBounds(p, boardSize)) continue;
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
      return { handled: true, targets };
    }

    case 'av_hulk_smash': {
      // Self-cast AoE 3x3 — usable whenever an enemy, boss, minion, or destructible obstacle is adjacent
      for (const dir of ALL_EIGHT_DIRS) {
        const p = { row: piece.pos.row + dir.row, col: piece.pos.col + dir.col };
        if (!inBounds(p, boardSize)) continue;
        const obs = getObstacleAt(state, p);
        if (obs && (!isBossMode || obs.owner !== piece.team)) return { handled: true, canUse: true, targets: [] };
        if (isBossMode) {
          if (isBossAt(state.boss, p) || getMinionAt(state, p) || getBossAllyAt(state, p)) {
            return { handled: true, canUse: true, targets: [] };
          }
        } else {
          const occ = getPieceAt(state, p);
          if (occ && occ.team !== piece.team) return { handled: true, canUse: true, targets: [] };
        }
      }
      return { handled: true, canUse: false, reason: 'Нет целей или преград рядом с Халком', targets: [] };
    }

    case 'av_gamma_leap':
    case 'av_web_swing': {
      for (let r = 0; r < boardSize; r++) {
        for (let c = 0; c < boardSize; c++) {
          const p = { row: r, col: c };
          if (samePos(p, piece.pos) || chebyshevDist(piece.pos, p) > abilityDef.range) continue;
          if (isCellFree(state, p)) targets.push(p);
        }
      }
      return { handled: true, targets };
    }

    case 'av_web_yank':
    case 'av_repulsor_volley': {
      const range = !isBossMode && abilityDef.id === 'av_repulsor_volley' ? 3 : abilityDef.range;
      for (const dir of ALL_EIGHT_DIRS) {
        for (let step = 1; step <= range; step++) {
          const p = { row: piece.pos.row + dir.row * step, col: piece.pos.col + dir.col * step };
          if (!inBounds(p, boardSize)) break;
          const obs = getObstacleAt(state, p);
          if (obs) break;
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

    case 'av_sling_portal': {
      const candidates = isBossMode
        ? getAllFriendlyRaidUnits(state).filter((p) => p.id !== piece.id)
        : state.pieces.filter((p) => p.team === piece.team && p.id !== piece.id);
      for (const ally of candidates) {
        if (chebyshevDist(piece.pos, ally.pos) <= abilityDef.range) {
          targets.push({ ...ally.pos });
        }
      }
      return { handled: true, targets };
    }

    case 'av_mirror_strike': {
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

    case 'av_mjolnir_throw':
    case 'av_unibeam': {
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

    case 'av_stormbreaker': {
      for (let r = 0; r < boardSize; r++) {
        for (let c = 0; c < boardSize; c++) {
          const p = { row: r, col: c };
          if (samePos(p, piece.pos) || chebyshevDist(piece.pos, p) > abilityDef.range) continue;
          const obs = getObstacleAt(state, p);
          if (isBossMode) {
            if (
              isBossAt(state.boss, p) ||
              getMinionAt(state, p) ||
              getBossAllyAt(state, p) ||
              (obs && obs.owner !== piece.team)
            ) {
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

    default:
      return { handled: false };
  }
}

export function avengersAbilityExecutor(
  state: GameState,
  piece: Piece,
  abilityDef: AbilityDefinition,
  target: Pos | undefined,
  secondaryTarget: Pos | undefined,
  events: GameEvent[]
): { handled: boolean; ok: boolean; consumedTurnAction: boolean } {
  if (!abilityDef.id.startsWith('av_')) {
    return { handled: false, ok: false, consumedTurnAction: false };
  }
  const inner = runAvengersAbility(state, piece, abilityDef, target, secondaryTarget, events);
  if (!inner.executed) {
    return { handled: true, ok: false, consumedTurnAction: false };
  }
  piece.cooldowns[abilityDef.id] = abilityDef.cooldown;
  state.stats.abilitiesUsed += 1;
  return { handled: true, ok: true, consumedTurnAction: true };
}

function runAvengersAbility(
  state: GameState,
  piece: Piece,
  abilityDef: AbilityDefinition,
  target: Pos | undefined,
  secondaryTarget: Pos | undefined,
  events: GameEvent[]
): { handled: boolean; executed: boolean } {
  const boardSize = getBoardSize(state);
  const isBossMode = state.mode === 'boss_raid';

  switch (abilityDef.id) {
    case 'av_micro_strike': {
      if (!target) return { handled: true, executed: false };
      if (samePos(target, piece.pos)) {
        // Pure Quantum Realm shift: untargetable/invulnerable 1 turn -> empowered on emergence!
        piece.quantumRealmTurns = 2;
        events.push(
          { type: 'vfx_burst', kind: 'quantum_shrink', pos: { ...piece.pos } },
          { type: 'floating_text', pos: { ...piece.pos }, text: 'КВАНТОВЫЙ МИР!', color: 'cyan' },
          { type: 'sound', sfx: 'shadowStep', unitId: 'av_antman', abilityId: 'av_micro_strike', cue: 'av_antman_quantum' }
        );
        addLog(state, 'Человек-муравей уменьшился в Квантовый мир (неуязвим 1 ход, усиление на выходе)!', 'ability');
        return { handled: true, executed: true };
      }
      const empowered = Boolean(piece.quantumEmpowered);
      const dmg = empowered ? 34 : 18;
      if (empowered) piece.quantumEmpowered = false;
      events.push(
        { type: 'vfx_beam', kind: 'speed_dash', from: { ...piece.pos }, to: target },
        { type: 'vfx_burst', kind: 'quantum_shrink', pos: target },
        { type: 'sound', sfx: 'silentSlash', unitId: 'av_antman', abilityId: 'av_micro_strike', cue: 'av_antman_quantum' }
      );
      if (isBossMode) {
        if (isBossAt(state.boss, target)) {
          damageBoss(state, dmg, target, empowered ? 'Квантовый удар Человека-муравья' : 'Микро-удар Человека-муравья', events, {
            pierceShield: empowered,
          });
        } else {
          const m = getMinionAt(state, target);
          const ba = getBossAllyAt(state, target);
          if (m) damageMinion(state, m, dmg, 'Микро-удар Человека-муравья', events);
          else if (ba) damageBossAlly(state, ba, dmg, 'Микро-удар Человека-муравья', events);
        }
        // Vanish into Quantum Realm after striking!
        piece.quantumRealmTurns = 2;
        events.push({ type: 'floating_text', pos: { ...piece.pos }, text: 'КВАНТОВЫЙ УХОД!', color: 'cyan' });
      } else {
        const occ = getPieceAt(state, target);
        if (!occ || occ.team === piece.team) return { handled: true, executed: false };
        if (isKingUnit(occ)) {
          if (!tryBlockControlWithKrypton(state, occ, events)) {
            occ.stunnedTurns = Math.max(occ.stunnedTurns ?? 0, 1);
            events.push({ type: 'floating_text', pos: target, text: 'ОГЛУШЁН!', color: 'amber' });
            addLog(state, `Микро-удар оглушил Короля ${getPieceDef(occ).name}!`, 'ability');
          }
        } else {
          const killed = eliminateChessPiece(state, occ, piece, events, 'Квантовый удар Человека-муравья', {
            attackerOccupiesDeathPos: true,
            pierceArmor: empowered,
          });
          if (killed && isCellFree(state, target)) {
            piece.pos = { ...target };
          }
        }
        piece.quantumRealmTurns = 2;
      }
      return { handled: true, executed: true };
    }

    case 'av_giant_push': {
      if (!target) return { handled: true, executed: false };
      const empowered = Boolean(piece.quantumEmpowered);
      const dmg = empowered ? 32 : 16;
      if (empowered) piece.quantumEmpowered = false;
      const obs = getObstacleAt(state, target);
      if (obs) {
        events.push(
          { type: 'vfx_burst', kind: 'hulk_smash_wave', pos: target },
          { type: 'sound', sfx: 'explosion', unitId: 'av_antman', abilityId: 'av_giant_push', cue: 'av_antman_quantum' }
        );
        destroyObstacleWithShrapnel(state, obs, 'Удар Великана (Человек-муравей)', events);
        return { handled: true, executed: true };
      }
      const dr = Math.sign(target.row - piece.pos.row);
      const dc = Math.sign(target.col - piece.pos.col);
      events.push(
        { type: 'vfx_burst', kind: 'hulk_smash_wave', pos: target },
        { type: 'floating_text', pos: target, text: empowered ? 'ВЕЛИКАН +16!' : 'ВЕЛИКАН!', color: 'cyan' },
        { type: 'sound', sfx: 'explosion', unitId: 'av_antman', abilityId: 'av_giant_push', cue: 'av_antman_quantum' }
      );
      if (isBossMode) {
        if (isBossAt(state.boss, target)) {
          damageBoss(state, dmg, target, 'Удар Великана (Человек-муравей)', events, { pierceShield: empowered });
        } else {
          const m = getMinionAt(state, target);
          const ba = getBossAllyAt(state, target);
          if (m) {
            for (let s = 2; s >= 1; s--) {
              const dest = { row: m.pos.row + dr * s, col: m.pos.col + dc * s };
              if (isCellFree(state, dest)) {
                m.pos = dest;
                break;
              }
            }
            m.frozenTurns = Math.max(m.frozenTurns, 1);
            damageMinion(state, m, dmg, 'Удар Великана (Человек-муравей)', events);
          } else if (ba) {
            if (!isImmuneToKnockback(ba, state)) {
              for (let s = 2; s >= 1; s--) {
                const dest = { row: ba.pos.row + dr * s, col: ba.pos.col + dc * s };
                if (isCellFree(state, dest)) {
                  ba.pos = dest;
                  break;
                }
              }
            }
            ba.stunnedTurns = Math.max(ba.stunnedTurns ?? 0, 1);
            damageBossAlly(state, ba, dmg, 'Удар Великана (Человек-муравей)', events);
          }
        }
      } else {
        const occ = getPieceAt(state, target);
        if (!occ || occ.team === piece.team) return { handled: true, executed: false };
        if (empowered && !isKingUnit(occ)) {
          eliminateChessPiece(state, occ, piece, events, 'Удар Великана (Квантовый разгон)', { pierceArmor: true });
        } else if (!isImmuneToKnockback(occ, state)) {
          let moved = false;
          for (let s = 1; s <= 2; s++) {
            const nextPos = { row: occ.pos.row + dr, col: occ.pos.col + dc };
            if (isCellFree(state, nextPos)) {
              occ.pos = nextPos;
              moved = true;
            } else {
              if (!tryBlockControlWithKrypton(state, occ, events)) {
                occ.stunnedTurns = Math.max(occ.stunnedTurns ?? 0, 1);
                events.push({ type: 'floating_text', pos: { ...occ.pos }, text: 'УДАР О СТЕНУ!', color: 'amber' });
              }
              break;
            }
          }
          if (moved) {
            events.push({ type: 'floating_text', pos: { ...occ.pos }, text: 'ОТБРОШЕН!', color: 'cyan' });
          }
        }
        addLog(state, `Человек-муравей вырос в Великана и ударил ${getPieceDef(occ).name}!`, 'ability');
      }
      return { handled: true, executed: true };
    }

    case 'av_hulk_smash': {
      const rage = getHulkGammaRageBonus(piece);
      const raidDmg = 24 + rage;
      events.push(
        { type: 'vfx_burst', kind: 'hulk_smash_wave', pos: { ...piece.pos } },
        { type: 'floating_text', pos: { ...piece.pos }, text: 'ХАЛК КРУШИТЬ!', color: 'lime' },
        { type: 'sound', sfx: 'explosion', unitId: 'av_hulk', abilityId: 'av_hulk_smash', cue: 'av_hulk_smash' }
      );
      let bossHit = false;
      let fissures = 0;
      for (const dir of ALL_EIGHT_DIRS) {
        const p = { row: piece.pos.row + dir.row, col: piece.pos.col + dir.col };
        if (!inBounds(p, boardSize)) continue;
        const obs = getObstacleAt(state, p);
        if (obs && (!isBossMode || obs.owner !== piece.team)) {
          destroyObstacleWithShrapnel(state, obs, '«Халк крушить!»', events);
        }
        if (isBossMode) {
          if (!bossHit && isBossAt(state.boss, p)) {
            bossHit = true;
            damageBoss(state, raidDmg, p, '«Халк крушить!»', events, { pierceShield: true });
          }
          const m = getMinionAt(state, p);
          if (m) damageMinion(state, m, raidDmg, '«Халк крушить!»', events);
          const ba = getBossAllyAt(state, p);
          if (ba) damageBossAlly(state, ba, raidDmg, '«Халк крушить!»', events);
        } else {
          const occ = getPieceAt(state, p);
          if (occ && occ.team !== piece.team) {
            if (isKingUnit(occ)) {
              if (!tryBlockControlWithKrypton(state, occ, events)) {
                occ.stunnedTurns = Math.max(occ.stunnedTurns ?? 0, 1);
                events.push({ type: 'floating_text', pos: p, text: 'ОГЛУШЁН!', color: 'amber' });
              }
            } else {
              eliminateChessPiece(state, occ, piece, events, '«Халк крушить!»', {
                isExplosion: true,
                pierceArmor: true,
              });
            }
          }
        }
        // Leave up to 3 Shattered Ground fissure zones on empty adjacent tiles (lasts 2 turns!)
        if (
          fissures < 3 &&
          isCellFree(state, p) &&
          !state.zones.some((z) => z.kind === 'shattered_ground' && samePos(z.pos, p))
        ) {
          fissures += 1;
          state.zones.push({
            id: nextUid(state, 'shatter'),
            kind: 'shattered_ground',
            pos: { ...p },
            owner: piece.team,
            turnsRemaining: 2,
          });
        }
      }
      return { handled: true, executed: true };
    }

    case 'av_gamma_leap': {
      if (!target || !isCellFree(state, target)) return { handled: true, executed: false };
      const from = { ...piece.pos };
      piece.pos = { ...target };
      const rage = getHulkGammaRageBonus(piece);
      const dmg = 16 + rage;
      events.push(
        { type: 'move', pieceId: piece.id, from, to: target, teleport: true },
        { type: 'vfx_burst', kind: 'hulk_smash_wave', pos: target },
        { type: 'sound', sfx: 'explosion', unitId: 'av_hulk', abilityId: 'av_gamma_leap', cue: 'av_hulk_smash' }
      );
      let bossHit = false;
      let fissures = 0;
      for (const dir of ALL_EIGHT_DIRS) {
        const p = { row: target.row + dir.row, col: target.col + dir.col };
        if (!inBounds(p, boardSize)) continue;
        if (isBossMode) {
          if (!bossHit && isBossAt(state.boss, p)) {
            bossHit = true;
            damageBoss(state, dmg, p, 'Гамма-прыжок Халка', events);
          }
          const m = getMinionAt(state, p);
          if (m) damageMinion(state, m, dmg, 'Гамма-прыжок Халка', events);
          const ba = getBossAllyAt(state, p);
          if (ba) damageBossAlly(state, ba, dmg, 'Гамма-прыжок Халка', events);
        } else {
          const occ = getPieceAt(state, p);
          if (occ && occ.team !== piece.team && !isImmuneToKnockback(occ, state)) {
            const pushTo = { row: occ.pos.row + dir.row, col: occ.pos.col + dir.col };
            if (isCellFree(state, pushTo)) {
              occ.pos = pushTo;
            } else if (!tryBlockControlWithKrypton(state, occ, events)) {
              occ.stunnedTurns = Math.max(occ.stunnedTurns ?? 0, 1);
            }
          }
        }
        if (
          fissures < 2 &&
          isCellFree(state, p) &&
          !state.zones.some((z) => z.kind === 'shattered_ground' && samePos(z.pos, p))
        ) {
          fissures += 1;
          state.zones.push({
            id: nextUid(state, 'shatter'),
            kind: 'shattered_ground',
            pos: { ...p },
            owner: piece.team,
            turnsRemaining: 2,
          });
        }
      }
      addLog(state, `Халк совершил Гамма-прыжок на ${formatCoord(target, boardSize)}!`, 'ability');
      return { handled: true, executed: true };
    }

    case 'av_web_yank': {
      if (!target) return { handled: true, executed: false };
      events.push(
        { type: 'vfx_beam', kind: 'spider_web_line', from: { ...piece.pos }, to: target },
        { type: 'vfx_burst', kind: 'web_collapse', pos: target },
        { type: 'sound', sfx: 'webSnap', unitId: 'av_spiderman', abilityId: 'av_web_yank', cue: 'av_spider_thwip' }
      );
      if (isBossMode) {
        if (isBossAt(state.boss, target)) {
          damageBoss(state, 18, target, 'Липкая паутина Человека-паука', events);
        } else {
          const m = getMinionAt(state, target);
          const ba = getBossAllyAt(state, target);
          if (m) {
            m.frozenTurns = Math.max(m.frozenTurns, 1);
            damageMinion(state, m, 18, 'Липкая паутина Человека-паука', events);
          } else if (ba) {
            ba.frozenTurns = Math.max(ba.frozenTurns, 1);
            ba.noAttackTurns = Math.max(ba.noAttackTurns ?? 0, 1);
            damageBossAlly(state, ba, 18, 'Липкая паутина Человека-паука', events);
          }
        }
      } else {
        const occ = getPieceAt(state, target);
        if (!occ || occ.team === piece.team) return { handled: true, executed: false };
        if (!isKingUnit(occ) && !isImmuneToKnockback(occ, state)) {
          const pullDr = Math.sign(piece.pos.row - occ.pos.row);
          const pullDc = Math.sign(piece.pos.col - occ.pos.col);
          const pullCell = { row: piece.pos.row - pullDr, col: piece.pos.col - pullDc };
          if (isCellFree(state, pullCell)) {
            occ.pos = pullCell;
          }
        }
        if (!tryBlockControlWithKrypton(state, occ, events)) {
          occ.stunnedTurns = Math.max(occ.stunnedTurns ?? 0, 1);
          events.push({ type: 'floating_text', pos: { ...occ.pos }, text: 'В ПАУТИНЕ!', color: 'white' });
        }
        addLog(state, `Человек-паук захватил паутиной ${getPieceDef(occ).name} и расстелил сеть!`, 'ability');
      }
      // Lay up to 3 persistent Sticky Spider Web traps around target for 3 turns!
      const webCandidates = [target, ...ALL_EIGHT_DIRS.map((d) => ({ row: target.row + d.row, col: target.col + d.col }))];
      let websPlaced = 0;
      for (const wc of webCandidates) {
        if (websPlaced >= 3) break;
        if (!inBounds(wc, boardSize) || samePos(wc, piece.pos)) continue;
        if (isBossMode && isBossAt(state.boss, wc)) continue;
        if (!state.zones.some((z) => z.kind === 'spider_web' && samePos(z.pos, wc))) {
          websPlaced += 1;
          state.zones.push({
            id: nextUid(state, 'sweb'),
            kind: 'spider_web',
            pos: { ...wc },
            owner: piece.team,
            turnsRemaining: 3,
          });
        }
      }
      return { handled: true, executed: true };
    }

    case 'av_web_swing': {
      if (!target || !isCellFree(state, target)) return { handled: true, executed: false };
      const from = { ...piece.pos };
      piece.pos = { ...target };
      // Leave 1 sticky spider web trap on departure tile!
      if (!state.zones.some((z) => z.kind === 'spider_web' && samePos(z.pos, from))) {
        state.zones.push({
          id: nextUid(state, 'sweb'),
          kind: 'spider_web',
          pos: { ...from },
          owner: piece.team,
          turnsRemaining: 3,
        });
      }
      events.push(
        { type: 'vfx_beam', kind: 'spider_web_line', from, to: target },
        { type: 'move', pieceId: piece.id, from, to: target, teleport: true },
        { type: 'sound', sfx: 'webSnap', unitId: 'av_spiderman', abilityId: 'av_web_swing', cue: 'av_spider_thwip' }
      );
      addLog(state, `Человек-паук перелетел на паутине на ${formatCoord(target, boardSize)} (оставив паутину позади).`, 'ability');
      return { handled: true, executed: true };
    }

    case 'av_sling_portal': {
      if (!target) return { handled: true, executed: false };
      const ally = getPieceAt(state, target);
      if (!ally || ally.team !== piece.team || ally.id === piece.id) {
        return { handled: true, executed: false };
      }
      const oldPos = { ...ally.pos };
      const isMultiTileAlly = (ally.width ?? 1) > 1 || (ally.height ?? 1) > 1;
      if (secondaryTarget && !samePos(secondaryTarget, ally.pos) && !isMultiTileAlly && isCellFree(state, secondaryTarget)) {
        // Explicit 2-step destination chosen by player!
        ally.pos = { ...secondaryTarget };
      } else if (!secondaryTarget && !isMultiTileAlly) {
        // 1-step fallback (backward compat with v150Wave3.test.ts): pick safest free cell outside boss telegraphs nearest to Strange
        const teleKeys = getTelegraphedCellKeys(state);
        const freeCells: Pos[] = [];
        for (let r = 0; r < boardSize; r++) {
          for (let c = 0; c < boardSize; c++) {
            const p = { row: r, col: c };
            if (isCellFree(state, p)) freeCells.push(p);
          }
        }
        const safeCells = freeCells.filter((p) => !teleKeys.has(posKey(p)));
        const pool = safeCells.length > 0 ? safeCells : freeCells;
        pool.sort((a, b) => manhattanDist(a, piece.pos) - manhattanDist(b, piece.pos));

        if (pool.length > 0) {
          ally.pos = { ...pool[0] };
        } else {
          ally.pos = { ...piece.pos };
          piece.pos = oldPos;
        }
      }

      // Place visible glowing orange Strange Portal rune zones at entry & exit for 2 turns!
      for (const pz of [oldPos, ally.pos]) {
        if (!state.zones.some((z) => z.kind === 'strange_portal' && samePos(z.pos, pz))) {
          state.zones.push({
            id: nextUid(state, 'sportal'),
            kind: 'strange_portal',
            pos: { ...pz },
            owner: piece.team,
            turnsRemaining: 2,
          });
        }
      }

      if (isBossMode) {
        const heal = Math.min(10, Math.max(0, ally.maxHp - ally.hp));
        ally.hp += heal;
        ally.damageShieldTurns = Math.max(ally.damageShieldTurns ?? 0, 1);
        events.push({
          type: 'floating_text',
          pos: { ...ally.pos },
          text: heal > 0 ? `ПОРТАЛ +${heal} HP` : 'ПОРТАЛ + ЩИТ',
          color: 'amber',
        });
      } else {
        events.push({ type: 'floating_text', pos: { ...ally.pos }, text: 'РУНИЧЕСКИЙ ПОРТАЛ!', color: 'amber' });
      }
      events.push(
        { type: 'move', pieceId: ally.id, from: oldPos, to: { ...ally.pos }, teleport: true },
        { type: 'vfx_burst', kind: 'strange_portal_rune', pos: oldPos },
        { type: 'vfx_burst', kind: 'strange_portal_rune', pos: { ...ally.pos } },
        { type: 'sound', sfx: 'shadowStep', unitId: 'av_strange', abilityId: 'av_sling_portal', cue: 'av_strange_portal' }
      );
      addLog(
        state,
        `Доктор Стрэндж перенёс ${getPieceDef(ally).name} через рунический портал на ${formatCoord(ally.pos, boardSize)}!`,
        'ability'
      );
      return { handled: true, executed: true };
    }

    case 'av_mirror_strike': {
      if (!target) return { handled: true, executed: false };
      events.push(
        { type: 'vfx_beam', kind: 'psychic_beam', from: { ...piece.pos }, to: target },
        { type: 'vfx_burst', kind: 'strange_portal_rune', pos: target },
        { type: 'sound', sfx: 'choke', unitId: 'av_strange', abilityId: 'av_mirror_strike', cue: 'av_strange_portal' }
      );
      if (isBossMode) {
        if (isBossAt(state.boss, target)) {
          damageBoss(state, 19, target, 'Зеркальный удар Стрэнджа', events);
        } else {
          const m = getMinionAt(state, target);
          const ba = getBossAllyAt(state, target);
          if (m) {
            m.frozenTurns = Math.max(m.frozenTurns, 1);
            damageMinion(state, m, 19, 'Зеркальный удар Стрэнджа', events);
          } else if (ba) {
            ba.noAttackTurns = Math.max(ba.noAttackTurns ?? 0, 1);
            damageBossAlly(state, ba, 19, 'Зеркальный удар Стрэнджа', events);
          }
        }
      } else {
        const occ = getPieceAt(state, target);
        if (!occ || occ.team === piece.team) return { handled: true, executed: false };
        const alreadyWeakened =
          (occ.noAttackTurns ?? 0) > 0 || (occ.stunnedTurns ?? 0) > 0 || occ.frozenTurns > 0;
        if (alreadyWeakened && !isKingUnit(occ)) {
          eliminateChessPiece(state, occ, piece, events, 'Зеркальный удар Стрэнджа', { isIndirect: true });
        } else if (!tryBlockControlWithKrypton(state, occ, events)) {
          occ.noAttackTurns = Math.max(occ.noAttackTurns ?? 0, 1);
          occ.stunnedTurns = Math.max(occ.stunnedTurns ?? 0, 1);
          events.push({ type: 'floating_text', pos: target, text: 'ЗЕРКАЛЬНЫЙ МИР!', color: 'violet' });
          addLog(state, `Зеркальный удар Стрэнджа ослабил ${getPieceDef(occ).name}!`, 'ability');
        }
      }
      return { handled: true, executed: true };
    }

    case 'av_mjolnir_throw': {
      if (!target) return { handled: true, executed: false };
      const label = 'Цепная молния Мьёльнира (Тор)';
      events.push(
        { type: 'vfx_beam', kind: 'thor_chain_lightning', from: { ...piece.pos }, to: target },
        { type: 'sound', sfx: 'lightning', unitId: 'av_thor', abilityId: 'av_mjolnir_throw', cue: 'av_thor_thunder' }
      );
      const obs = getObstacleAt(state, target);
      if (obs) {
        destroyObstacleWithShrapnel(state, obs, label, events);
        return { handled: true, executed: true };
      }
      if (isBossMode) {
        if (isBossAt(state.boss, target)) {
          damageBoss(state, 26, target, label, events, { pierceShield: true });
          triggerThorChainLightning(state, piece, target, events, 3);
        } else {
          const m = getMinionAt(state, target);
          const ba = getBossAllyAt(state, target);
          if (m) {
            damageMinion(state, m, 26, label, events);
            triggerThorChainLightning(state, piece, target, events, 3);
          } else if (ba) {
            damageBossAlly(state, ba, 26, label, events);
            triggerThorChainLightning(state, piece, target, events, 3);
          }
        }
      } else {
        const occ = getPieceAt(state, target);
        if (!occ || occ.team === piece.team) return { handled: true, executed: false };
        if (isKingUnit(occ)) {
          if (occ.lives && occ.lives > 1) {
            eliminateChessPiece(state, occ, piece, events, label, { isIndirect: true, pierceArmor: true });
          } else if (!tryBlockControlWithKrypton(state, occ, events)) {
            occ.stunnedTurns = Math.max(occ.stunnedTurns ?? 0, 1);
            events.push({ type: 'floating_text', pos: target, text: 'ОГЛУШЁН!', color: 'cyan' });
          }
        } else {
          eliminateChessPiece(state, occ, piece, events, label, { isIndirect: true, pierceArmor: true });
        }
        triggerThorChainLightning(state, piece, target, events, 2);
      }
      return { handled: true, executed: true };
    }

    case 'av_unibeam': {
      if (!target) return { handled: true, executed: false };
      const label = 'Пробивной Унилуч (Железный человек)';
      const dr = Math.sign(target.row - piece.pos.row);
      const dc = Math.sign(target.col - piece.pos.col);
      // True 6-tile line-piercing Unibeam!
      const rayCells: Pos[] = [];
      for (let step = 1; step <= abilityDef.range; step++) {
        const p = { row: piece.pos.row + dr * step, col: piece.pos.col + dc * step };
        if (!inBounds(p, boardSize)) break;
        rayCells.push(p);
      }
      const rayEnd = rayCells[rayCells.length - 1] ?? target;
      events.push(
        { type: 'vfx_beam', kind: 'ironman_unibeam', from: { ...piece.pos }, to: rayEnd, width: 1.5 },
        { type: 'sound', sfx: 'laser', unitId: 'av_ironman', abilityId: 'av_unibeam', cue: 'av_unibeam' }
      );
      let bossHit = false;
      let chessKills = 0;
      const hitAllyIds = new Set<string>();
      for (const cell of rayCells) {
        if (state.winner) break;
        const obs = getObstacleAt(state, cell);
        if (obs && (!isBossMode || obs.owner !== piece.team)) {
          destroyObstacleWithShrapnel(state, obs, label, events);
        }
        if (isBossMode) {
          if (!bossHit && isBossAt(state.boss, cell)) {
            bossHit = true;
            damageBoss(state, 28, cell, label, events, { pierceShield: true });
          }
          const m = getMinionAt(state, cell);
          if (m) damageMinion(state, m, 22, label, events);
          const ba = getBossAllyAt(state, cell);
          if (ba && !hitAllyIds.has(ba.id)) {
            hitAllyIds.add(ba.id);
            damageBossAlly(state, ba, 22, label, events);
          }
        } else {
          const occ = getPieceAt(state, cell);
          if (occ && occ.team !== piece.team && chessKills < 2) {
            if (isKingUnit(occ)) {
              if (occ.lives && occ.lives > 1) {
                eliminateChessPiece(state, occ, piece, events, label, { isIndirect: true, pierceArmor: true });
              } else if (!tryBlockControlWithKrypton(state, occ, events)) {
                occ.stunnedTurns = Math.max(occ.stunnedTurns ?? 0, 1);
                events.push({ type: 'floating_text', pos: cell, text: 'ОГЛУШЁН!', color: 'cyan' });
              }
            } else {
              chessKills += 1;
              eliminateChessPiece(state, occ, piece, events, label, { isIndirect: true, pierceArmor: true });
            }
          }
        }
      }
      return { handled: true, executed: true };
    }

    case 'av_stormbreaker': {
      if (!target) return { handled: true, executed: false };
      events.push(
        { type: 'vfx_beam', kind: 'thor_chain_lightning', from: { ...piece.pos }, to: target, width: 1.4 },
        { type: 'vfx_burst', kind: 'bifrost_strike', pos: target },
        { type: 'floating_text', pos: target, text: 'ГРОМСЕКИРА!', color: 'cyan' },
        { type: 'sound', sfx: 'lightning', unitId: 'av_thor', abilityId: 'av_stormbreaker', cue: 'av_thor_thunder' }
      );
      let bossHit = false;
      for (let dr = -1; dr <= 1; dr++) {
        for (let dc = -1; dc <= 1; dc++) {
          const p = { row: target.row + dr, col: target.col + dc };
          if (!inBounds(p, boardSize)) continue;
          const obs = getObstacleAt(state, p);
          if (obs && (!isBossMode || obs.owner !== piece.team)) {
            destroyObstacleWithShrapnel(state, obs, 'Удар Громсекиры (Тор)', events);
          }
          if (isBossMode) {
            if (!bossHit && isBossAt(state.boss, p)) {
              bossHit = true;
              damageBoss(state, 32, p, 'Удар Громсекиры (Тор)', events, { pierceShield: true });
            }
            const m = getMinionAt(state, p);
            if (m) damageMinion(state, m, 20, 'Удар Громсекиры (Тор)', events);
            const ba = getBossAllyAt(state, p);
            if (ba) damageBossAlly(state, ba, 20, 'Удар Громсекиры (Тор)', events);
          } else {
            const occ = getPieceAt(state, p);
            if (occ && occ.team !== piece.team) {
              if (dr === 0 && dc === 0 && !isKingUnit(occ)) {
                eliminateChessPiece(state, occ, piece, events, 'Удар Громсекиры (Тор)', {
                  isExplosion: true,
                  pierceArmor: true,
                });
              } else if (!tryBlockControlWithKrypton(state, occ, events)) {
                occ.stunnedTurns = Math.max(occ.stunnedTurns ?? 0, 1);
              }
            }
          }
        }
      }
      return { handled: true, executed: true };
    }

    case 'av_repulsor_volley': {
      if (!target) return { handled: true, executed: false };
      events.push(
        { type: 'vfx_beam', kind: 'ironman_unibeam', from: { ...piece.pos }, to: target, width: 0.75 },
        { type: 'sound', sfx: 'armCannon', unitId: 'av_ironman', abilityId: 'av_repulsor_volley', cue: 'av_repulsor' }
      );
      const dr = Math.sign(target.row - piece.pos.row);
      const dc = Math.sign(target.col - piece.pos.col);
      if (isBossMode) {
        if (isBossAt(state.boss, target)) {
          damageBoss(state, 18, target, 'Репульсорный залп Железного человека', events);
        } else {
          const m = getMinionAt(state, target);
          const ba = getBossAllyAt(state, target);
          if (m) {
            const push = { row: m.pos.row + dr, col: m.pos.col + dc };
            if (isCellFree(state, push)) m.pos = push;
            damageMinion(state, m, 18, 'Репульсорный залп Железного человека', events);
          } else if (ba) {
            if (!isImmuneToKnockback(ba, state)) {
              const push = { row: ba.pos.row + dr, col: ba.pos.col + dc };
              if (isCellFree(state, push)) ba.pos = push;
            }
            damageBossAlly(state, ba, 18, 'Репульсорный залп Железного человека', events);
          }
        }
      } else {
        const occ = getPieceAt(state, target);
        if (!occ || occ.team === piece.team) return { handled: true, executed: false };
        if (isKingUnit(occ)) {
          if (!isImmuneToKnockback(occ, state)) {
            const push = { row: occ.pos.row + dr, col: occ.pos.col + dc };
            if (isCellFree(state, push)) occ.pos = push;
          }
          events.push({ type: 'floating_text', pos: { ...occ.pos }, text: 'ОТБРОШЕН!', color: 'cyan' });
        } else {
          eliminateChessPiece(state, occ, piece, events, 'Репульсорный залп Железного человека', {
            isIndirect: true,
          });
        }
      }
      return { handled: true, executed: true };
    }

    default:
      return { handled: false, executed: false };
  }
}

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

function triggerThorChainSpark(state: GameState, thor: Piece, hitPos: Pos, events: GameEvent[]): void {
  if (state.mode !== 'boss_raid' || state.winner) return;
  const enemy =
    state.minions.find((m) => chebyshevDist(m.pos, hitPos) <= 2 && !samePos(m.pos, hitPos)) ??
    state.pieces.find(
      (p) => p.isBossAlly && chebyshevDist(p.pos, hitPos) <= 2 && !samePos(p.pos, hitPos)
    );
  if (!enemy) return;
  if ('kind' in enemy) {
    events.push({ type: 'vfx_beam', kind: 'chain_lightning', from: hitPos, to: enemy.pos });
    damageMinion(state, enemy, 8, 'Разряд Бога грома (Тор)', events);
  } else {
    events.push({ type: 'vfx_beam', kind: 'chain_lightning', from: hitPos, to: enemy.pos });
    damageBossAlly(state, enemy, 8, 'Разряд Бога грома (Тор)', events);
  }
  void thor;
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
  _secondaryTarget: Pos | undefined,
  events: GameEvent[]
): { handled: boolean; ok: boolean; consumedTurnAction: boolean } {
  if (!abilityDef.id.startsWith('av_')) {
    return { handled: false, ok: false, consumedTurnAction: false };
  }
  const inner = runAvengersAbility(state, piece, abilityDef, target, events);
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
  events: GameEvent[]
): { handled: boolean; executed: boolean } {
  const boardSize = getBoardSize(state);
  const isBossMode = state.mode === 'boss_raid';

  switch (abilityDef.id) {
    case 'av_micro_strike': {
      if (!target) return { handled: true, executed: false };
      events.push(
        { type: 'vfx_beam', kind: 'speed_dash', from: { ...piece.pos }, to: target },
        { type: 'vfx_burst', kind: 'hit', pos: target },
        { type: 'sound', sfx: 'silentSlash' }
      );
      if (isBossMode) {
        if (isBossAt(state.boss, target)) {
          damageBoss(state, 18, target, 'Микро-удар Человека-муравья', events);
        } else {
          const m = getMinionAt(state, target);
          const ba = getBossAllyAt(state, target);
          if (m) damageMinion(state, m, 18, 'Микро-удар Человека-муравья', events);
          else if (ba) damageBossAlly(state, ba, 18, 'Микро-удар Человека-муравья', events);
        }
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
          const killed = eliminateChessPiece(state, occ, piece, events, 'Микро-удар Человека-муравья', {
            attackerOccupiesDeathPos: true,
          });
          if (killed && isCellFree(state, target)) {
            piece.pos = { ...target };
          }
        }
      }
      return { handled: true, executed: true };
    }

    case 'av_giant_push': {
      if (!target) return { handled: true, executed: false };
      const obs = getObstacleAt(state, target);
      if (obs) {
        destroyObstacleWithShrapnel(state, obs, 'Гигантский толчок Человека-муравья', events);
        return { handled: true, executed: true };
      }
      const dr = Math.sign(target.row - piece.pos.row);
      const dc = Math.sign(target.col - piece.pos.col);
      events.push(
        { type: 'vfx_burst', kind: 'gamma_smash', pos: target },
        { type: 'sound', sfx: 'explosion' }
      );
      if (isBossMode) {
        if (isBossAt(state.boss, target)) {
          damageBoss(state, 16, target, 'Гигантский толчок Человека-муравья', events);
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
            damageMinion(state, m, 16, 'Гигантский толчок Человека-муравья', events);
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
            damageBossAlly(state, ba, 16, 'Гигантский толчок Человека-муравья', events);
          }
        }
      } else {
        const occ = getPieceAt(state, target);
        if (!occ || occ.team === piece.team) return { handled: true, executed: false };
        if (!isImmuneToKnockback(occ, state)) {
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
        addLog(state, `Человек-муравей вырос и оттолкнул ${getPieceDef(occ).name}!`, 'ability');
      }
      return { handled: true, executed: true };
    }

    case 'av_hulk_smash': {
      const rage = getHulkGammaRageBonus(piece);
      const raidDmg = 24 + rage;
      events.push(
        { type: 'vfx_burst', kind: 'gamma_smash', pos: { ...piece.pos } },
        { type: 'floating_text', pos: { ...piece.pos }, text: 'ХАЛК КРУШИТЬ!', color: 'lime' },
        { type: 'sound', sfx: 'explosion' }
      );
      let bossHit = false;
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
        { type: 'vfx_burst', kind: 'gamma_smash', pos: target },
        { type: 'sound', sfx: 'explosion' }
      );
      let bossHit = false;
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
      }
      addLog(state, `Халк совершил Гамма-прыжок на ${formatCoord(target, boardSize)}!`, 'ability');
      return { handled: true, executed: true };
    }

    case 'av_web_yank': {
      if (!target) return { handled: true, executed: false };
      events.push(
        { type: 'vfx_beam', kind: 'web_strand', from: { ...piece.pos }, to: target },
        { type: 'sound', sfx: 'webSnap' }
      );
      if (isBossMode) {
        if (isBossAt(state.boss, target)) {
          damageBoss(state, 18, target, 'Паутинный захват Человека-паука', events);
        } else {
          const m = getMinionAt(state, target);
          const ba = getBossAllyAt(state, target);
          if (m) {
            m.frozenTurns = Math.max(m.frozenTurns, 1);
            damageMinion(state, m, 18, 'Паутинный захват Человека-паука', events);
          } else if (ba) {
            ba.frozenTurns = Math.max(ba.frozenTurns, 1);
            ba.noAttackTurns = Math.max(ba.noAttackTurns ?? 0, 1);
            damageBossAlly(state, ba, 18, 'Паутинный захват Человека-паука', events);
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
        addLog(state, `Человек-паук захватил паутиной ${getPieceDef(occ).name}!`, 'ability');
      }
      return { handled: true, executed: true };
    }

    case 'av_web_swing': {
      if (!target || !isCellFree(state, target)) return { handled: true, executed: false };
      const from = { ...piece.pos };
      piece.pos = { ...target };
      events.push(
        { type: 'vfx_beam', kind: 'web_strand', from, to: target },
        { type: 'move', pieceId: piece.id, from, to: target, teleport: true },
        { type: 'sound', sfx: 'webSnap' }
      );
      addLog(state, `Человек-паук перелетел на паутине на ${formatCoord(target, boardSize)}.`, 'ability');
      return { handled: true, executed: true };
    }

    case 'av_sling_portal': {
      if (!target) return { handled: true, executed: false };
      const ally = getPieceAt(state, target);
      if (!ally || ally.team !== piece.team || ally.id === piece.id) {
        return { handled: true, executed: false };
      }
      const teleKeys = getTelegraphedCellKeys(state);
      const oldPos = { ...ally.pos };
      // Pick the safest free cell outside boss telegraphs, preferring near Strange or safe backline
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
        // Fallback: swap places with Strange
        ally.pos = { ...piece.pos };
        piece.pos = oldPos;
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
        events.push({ type: 'floating_text', pos: { ...ally.pos }, text: 'ПОРТАЛ!', color: 'amber' });
      }
      events.push(
        { type: 'vfx_burst', kind: 'portal_warp', pos: oldPos },
        { type: 'vfx_burst', kind: 'portal_warp', pos: { ...ally.pos } },
        { type: 'sound', sfx: 'shadowStep' }
      );
      addLog(
        state,
        `Доктор Стрэндж перенёс ${getPieceDef(ally).name} через портал на ${formatCoord(ally.pos, boardSize)}!`,
        'ability'
      );
      return { handled: true, executed: true };
    }

    case 'av_mirror_strike': {
      if (!target) return { handled: true, executed: false };
      events.push(
        { type: 'vfx_beam', kind: 'dark_tether', from: { ...piece.pos }, to: target },
        { type: 'vfx_burst', kind: 'reality_warp', pos: target },
        { type: 'sound', sfx: 'choke' }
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

    case 'av_mjolnir_throw':
    case 'av_unibeam': {
      if (!target) return { handled: true, executed: false };
      const isMjolnir = abilityDef.id === 'av_mjolnir_throw';
      const label = isMjolnir ? 'Бросок Мьёльнира (Тор)' : 'Унилуч Железного человека';
      const raidDmg = isMjolnir ? 26 : 28;
      events.push(
        {
          type: 'vfx_beam',
          kind: isMjolnir ? 'mjolnir_throw' : 'unibeam',
          from: { ...piece.pos },
          to: target,
        },
        { type: 'sound', sfx: isMjolnir ? 'lightning' : 'laser' }
      );
      const obs = getObstacleAt(state, target);
      if (obs) {
        destroyObstacleWithShrapnel(state, obs, label, events);
        return { handled: true, executed: true };
      }
      if (isBossMode) {
        if (isBossAt(state.boss, target)) {
          damageBoss(state, raidDmg, target, label, events, { pierceShield: true });
          if (isMjolnir) triggerThorChainSpark(state, piece, target, events);
        } else {
          const m = getMinionAt(state, target);
          const ba = getBossAllyAt(state, target);
          if (m) {
            damageMinion(state, m, raidDmg, label, events);
            if (isMjolnir) triggerThorChainSpark(state, piece, target, events);
          } else if (ba) {
            damageBossAlly(state, ba, raidDmg, label, events);
            if (isMjolnir) triggerThorChainSpark(state, piece, target, events);
          }
        }
      } else {
        const occ = getPieceAt(state, target);
        if (!occ || occ.team === piece.team) return { handled: true, executed: false };
        if (isKingUnit(occ)) {
          if (occ.lives && occ.lives > 1) {
            eliminateChessPiece(state, occ, piece, events, label, {
              isIndirect: true,
              pierceArmor: true,
            });
          } else if (!tryBlockControlWithKrypton(state, occ, events)) {
            occ.stunnedTurns = Math.max(occ.stunnedTurns ?? 0, 1);
            events.push({ type: 'floating_text', pos: target, text: 'ОГЛУШЁН!', color: 'cyan' });
          }
        } else {
          eliminateChessPiece(state, occ, piece, events, label, {
            isIndirect: true,
            pierceArmor: true,
          });
        }
      }
      return { handled: true, executed: true };
    }

    case 'av_stormbreaker': {
      if (!target) return { handled: true, executed: false };
      events.push(
        { type: 'vfx_beam', kind: 'chain_lightning', from: { ...piece.pos }, to: target },
        { type: 'vfx_burst', kind: 'explosion', pos: target },
        { type: 'floating_text', pos: target, text: 'ГРОМСЕКИРА!', color: 'cyan' },
        { type: 'sound', sfx: 'lightning' }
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
        { type: 'vfx_beam', kind: 'blaster_bolt', from: { ...piece.pos }, to: target },
        { type: 'sound', sfx: 'armCannon' }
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

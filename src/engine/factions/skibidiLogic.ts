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

function reduceSkibidiCooldowns(piece: Piece, events: GameEvent[]): void {
  const next: Piece['cooldowns'] = {};
  for (const [k, v] of Object.entries(piece.cooldowns)) {
    if (typeof v === 'number' && v > 1) {
      next[k as keyof Piece['cooldowns']] = v - 1;
    }
  }
  piece.cooldowns = next;
  events.push({ type: 'floating_text', pos: { ...piece.pos }, text: 'КД -1!', color: 'amber' });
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

export function skibidiAbilityTargetProvider(
  state: GameState,
  piece: Piece,
  abilityDef: AbilityDefinition
): { handled: boolean; canUse?: boolean; reason?: string; targets?: Pos[] } {
  if (!abilityDef.id.startsWith('sk_')) return { handled: false };
  const boardSize = getBoardSize(state);
  const isBossMode = state.mode === 'boss_raid';
  const targets: Pos[] = [];

  switch (abilityDef.id) {
    case 'sk_headbutt_ram': {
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
            break;
          } else {
            break;
          }
        }
      }
      return { handled: true, targets };
    }

    case 'sk_breach_ram':
    case 'sk_cleaving_dash':
    case 'sk_dual_eye_lasers': {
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

    case 'sk_perimeter_defense':
    case 'sk_saw_whirlwind':
    case 'sk_command_roar': {
      return { handled: true, canUse: true, targets: [] };
    }

    case 'sk_glitch_teleport': {
      for (let r = 0; r < boardSize; r++) {
        for (let c = 0; c < boardSize; c++) {
          const p = { row: r, col: c };
          const d = chebyshevDist(piece.pos, p);
          if (d >= 1 && d <= abilityDef.range && isCellFree(state, p)) {
            targets.push(p);
          }
        }
      }
      return { handled: true, targets };
    }

    case 'sk_disorient_screech':
    case 'sk_lightning_ricochet':
    case 'sk_paralyze_pulse': {
      const range = !isBossMode && abilityDef.id === 'sk_lightning_ricochet' ? 2 : abilityDef.range;
      for (let r = 0; r < boardSize; r++) {
        for (let c = 0; c < boardSize; c++) {
          const p = { row: r, col: c };
          const d = chebyshevDist(piece.pos, p);
          if (d < 1 || d > range) continue;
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

    case 'sk_acid_emitter': {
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

    default:
      return { handled: false };
  }
}

export function skibidiAbilityExecutor(
  state: GameState,
  piece: Piece,
  abilityDef: AbilityDefinition,
  targetPos: Pos | undefined,
  _secondaryTarget: Pos | undefined,
  events: GameEvent[]
): { handled: boolean; ok: boolean; consumedTurnAction: boolean } {
  if (!abilityDef.id.startsWith('sk_')) return { handled: false, ok: false, consumedTurnAction: false };
  const isBossMode = state.mode === 'boss_raid';
  const boardSize = getBoardSize(state);
  const def = getPieceDef(piece);

  switch (abilityDef.id) {
    case 'sk_headbutt_ram': {
      if (!targetPos) return { handled: true, ok: false, consumedTurnAction: false };
      const from = { ...piece.pos };
      if (isCellFree(state, targetPos)) {
        piece.pos = { ...targetPos };
        piece.hasMoved = true;
        events.push(
          { type: 'move', pieceId: piece.id, from, to: { ...targetPos } },
          { type: 'sound', sfx: 'move' }
        );
      } else if (isBossMode) {
        const dmg = abilityDef.bossDamage ?? 18;
        events.push(
          { type: 'bounce_attack', pieceId: piece.id, from, target: { ...targetPos } },
          { type: 'vfx_burst', kind: 'hit', pos: { ...targetPos } }
        );
        if (isBossAt(state.boss, targetPos)) {
          damageBoss(state, dmg, targetPos, `${def.name}: Стремительный таран`, events);
        } else {
          const m = getMinionAt(state, targetPos);
          if (m && damageMinion(state, m, dmg, `${def.name}: Стремительный таран`, events)) {
            reduceSkibidiCooldowns(piece, events);
          }
          const ba = getBossAllyAt(state, targetPos);
          if (ba && damageBossAlly(state, ba, dmg, `${def.name}: Стремительный таран`, events)) {
            reduceSkibidiCooldowns(piece, events);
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
            const killed = eliminateChessPiece(state, victim, piece, events, `${def.name}: Стремительный таран`, {
              attackerOccupiesDeathPos: true,
            });
            if (killed) {
              reduceSkibidiCooldowns(piece, events);
              if (isCellFree(state, targetPos)) {
                piece.pos = { ...targetPos };
                piece.hasMoved = true;
                events.push({ type: 'move', pieceId: piece.id, from, to: { ...targetPos } });
              }
            }
          }
        }
      }
      piece.cooldowns[abilityDef.id] = abilityDef.cooldown;
      state.stats.abilitiesUsed += 1;
      return { handled: true, ok: true, consumedTurnAction: true };
    }

    case 'sk_disorient_screech': {
      if (!targetPos) return { handled: true, ok: false, consumedTurnAction: false };
      events.push(
        { type: 'vfx_beam', kind: 'sonic_wave', from: { ...piece.pos }, to: { ...targetPos } },
        { type: 'vfx_burst', kind: 'sonic_pulse', pos: { ...targetPos } },
        { type: 'sound', sfx: 'hypnosis' }
      );
      if (isBossMode) {
        const dmg = abilityDef.bossDamage ?? 15;
        if (isBossAt(state.boss, targetPos)) {
          damageBoss(state, dmg, targetPos, `${def.name}: Дезориентирующий визг`, events);
        } else {
          const m = getMinionAt(state, targetPos);
          if (m) {
            const killed = damageMinion(state, m, dmg, `${def.name}: Дезориентирующий визг`, events);
            if (!killed) m.frozenTurns = Math.max(m.frozenTurns, 1);
            if (killed) reduceSkibidiCooldowns(piece, events);
          }
          const ba = getBossAllyAt(state, targetPos);
          if (ba) {
            const killed = damageBossAlly(state, ba, dmg, `${def.name}: Дезориентирующий визг`, events);
            if (!killed) ba.stunnedTurns = Math.max(ba.stunnedTurns ?? 0, 1);
            if (killed) reduceSkibidiCooldowns(piece, events);
          }
        }
      } else {
        const victim = getPieceAt(state, targetPos);
        if (victim && victim.team !== piece.team) {
          const weakened = (victim.noAttackTurns ?? 0) > 0 || (victim.stunnedTurns ?? 0) > 0;
          if (weakened && !isKingUnit(victim)) {
            const killed = eliminateChessPiece(state, victim, piece, events, `${def.name}: Визг`, {
              isIndirect: true,
            });
            if (killed) reduceSkibidiCooldowns(piece, events);
          } else if (!tryBlockControlWithKrypton(state, victim, events)) {
            victim.noAttackTurns = Math.max(victim.noAttackTurns ?? 0, 1);
            events.push({ type: 'floating_text', pos: { ...victim.pos }, text: 'БЕЗ АТАКИ!', color: 'amber' });
          }
        }
      }
      piece.cooldowns[abilityDef.id] = abilityDef.cooldown;
      state.stats.abilitiesUsed += 1;
      return { handled: true, ok: true, consumedTurnAction: true };
    }

    case 'sk_breach_ram': {
      if (!targetPos) return { handled: true, ok: false, consumedTurnAction: false };
      events.push(
        { type: 'vfx_burst', kind: 'gamma_smash', pos: { ...targetPos } },
        { type: 'sound', sfx: 'explosion' }
      );
      const obs = getObstacleAt(state, targetPos);
      if (obs) {
        destroyObstacleWithShrapnel(state, obs, `${def.name}: Таранный пролом`, events);
      } else if (isBossMode) {
        const dmg = abilityDef.bossDamage ?? 24;
        if (isBossAt(state.boss, targetPos)) {
          damageBoss(state, dmg, targetPos, `${def.name}: Таранный пролом`, events, { pierceShield: true });
        } else {
          const m = getMinionAt(state, targetPos);
          if (m) damageMinion(state, m, dmg, `${def.name}: Таранный пролом`, events);
          const ba = getBossAllyAt(state, targetPos);
          if (ba) damageBossAlly(state, ba, dmg, `${def.name}: Таранный пролом`, events);
        }
      } else {
        const victim = getPieceAt(state, targetPos);
        if (victim && victim.team !== piece.team) {
          if (isKingUnit(victim)) {
            if (!tryBlockControlWithKrypton(state, victim, events)) {
              victim.stunnedTurns = Math.max(victim.stunnedTurns ?? 0, 1);
            }
          } else {
            eliminateChessPiece(state, victim, piece, events, `${def.name}: Таранный пролом`, {
              pierceArmor: true,
            });
          }
        }
      }
      piece.cooldowns[abilityDef.id] = abilityDef.cooldown;
      state.stats.abilitiesUsed += 1;
      return { handled: true, ok: true, consumedTurnAction: true };
    }

    case 'sk_perimeter_defense': {
      events.push(
        { type: 'vfx_burst', kind: 'armor_fortify', pos: { ...piece.pos } },
        { type: 'sound', sfx: 'obsidian' }
      );
      if (isBossMode) {
        const healAmt = abilityDef.raidHeal ?? 12;
        const allies = getAllFriendlyRaidUnits(state).filter(
          (u) => chebyshevDist(piece.pos, u.pos) <= 1
        );
        for (const u of allies) {
          u.damageShieldTurns = Math.max(u.damageShieldTurns ?? 0, 1);
          const gained = Math.min(u.maxHp - u.hp, healAmt);
          u.hp = Math.min(u.maxHp, u.hp + healAmt);
          u.frozenTurns = 0;
          u.stunnedTurns = 0;
          events.push({
            type: 'floating_text',
            pos: { ...u.pos },
            text: gained > 0 ? `+${gained} HP • ЩИТ` : 'ОБОРОНА!',
            color: 'cyan',
          });
        }
        addLog(state, `${def.name} включил Круговую оборону: щит -60% и +${healAmt} HP соседям!`, 'ability');
      } else {
        piece.invulnerableTurns = Math.max(piece.invulnerableTurns ?? 0, 1);
        for (const ally of state.pieces) {
          if (ally.team === piece.team && chebyshevDist(piece.pos, ally.pos) <= 1) {
            ally.frozenTurns = 0;
            ally.stunnedTurns = 0;
          }
        }
        events.push({ type: 'floating_text', pos: { ...piece.pos }, text: 'КРУГОВАЯ ОБОРОНА!', color: 'cyan' });
      }
      piece.cooldowns[abilityDef.id] = abilityDef.cooldown;
      state.stats.abilitiesUsed += 1;
      return { handled: true, ok: true, consumedTurnAction: true };
    }

    case 'sk_glitch_teleport': {
      if (!targetPos || !isCellFree(state, targetPos)) return { handled: true, ok: false, consumedTurnAction: false };
      const from = { ...piece.pos };
      piece.pos = { ...targetPos };
      piece.hasMoved = true;
      events.push(
        { type: 'move', pieceId: piece.id, from, to: { ...targetPos }, teleport: true },
        { type: 'vfx_burst', kind: 'phase_shift', pos: from },
        { type: 'vfx_burst', kind: 'phase_shift', pos: { ...targetPos } },
        { type: 'floating_text', pos: { ...targetPos }, text: 'ГЛИТЧ!', color: 'cyan' },
        { type: 'sound', sfx: 'shadowStep' }
      );
      addLog(state, `${def.name} телепортировался на ${formatCoord(targetPos, boardSize)}!`, 'ability');
      piece.cooldowns[abilityDef.id] = abilityDef.cooldown;
      state.stats.abilitiesUsed += 1;
      return { handled: true, ok: true, consumedTurnAction: true };
    }

    case 'sk_lightning_ricochet': {
      if (!targetPos) return { handled: true, ok: false, consumedTurnAction: false };
      events.push(
        { type: 'vfx_beam', kind: 'chain_lightning', from: { ...piece.pos }, to: { ...targetPos } },
        { type: 'sound', sfx: 'lightning' }
      );
      if (isBossMode) {
        const dmg = abilityDef.bossDamage ?? 22;
        if (isBossAt(state.boss, targetPos)) {
          if (state.boss?.id === 'sans') {
            damageBoss(state, 11, targetPos, `${def.name}: Рикошет (1/2)`, events);
            if (state.boss && state.boss.hp > 0 && !state.winner) {
              damageBoss(state, 11, { ...state.boss.pos }, `${def.name}: Рикошет (2/2)`, events);
            }
          } else {
            damageBoss(state, dmg, targetPos, `${def.name}: Молниеносный рикошет`, events);
            const nearMinion = state.minions.find((m) => chebyshevDist(m.pos, targetPos) <= 2);
            if (nearMinion) {
              damageMinion(state, nearMinion, 12, `${def.name}: Рикошет`, events);
            } else {
              const nearAlly = state.pieces.find(
                (p) => p.isBossAlly && chebyshevDist(p.pos, targetPos) <= 2
              );
              if (nearAlly) damageBossAlly(state, nearAlly, 12, `${def.name}: Рикошет`, events);
            }
          }
        } else {
          const m = getMinionAt(state, targetPos);
          if (m) damageMinion(state, m, dmg, `${def.name}: Молниеносный рикошет`, events);
          const ba = getBossAllyAt(state, targetPos);
          if (ba) damageBossAlly(state, ba, dmg, `${def.name}: Молниеносный рикошет`, events);
          // Ricochet into Boss if close!
          if (state.boss && state.boss.hp > 0 && !state.winner) {
            const closeBoss = {
              row: Math.max(state.boss.pos.row, Math.min(targetPos.row, state.boss.pos.row + state.boss.height - 1)),
              col: Math.max(state.boss.pos.col, Math.min(targetPos.col, state.boss.pos.col + state.boss.width - 1)),
            };
            if (chebyshevDist(targetPos, closeBoss) <= 2) {
              damageBoss(state, 12, closeBoss, `${def.name}: Отскок рикошета`, events);
            }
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
            eliminateChessPiece(state, victim, piece, events, `${def.name}: Молниеносный рикошет`, {
              isIndirect: true,
            });
          }
          const bounce = state.pieces.find(
            (p) => p.team !== piece.team && chebyshevDist(p.pos, targetPos) === 1
          );
          if (bounce && !tryBlockControlWithKrypton(state, bounce, events)) {
            bounce.stunnedTurns = Math.max(bounce.stunnedTurns ?? 0, 1);
            events.push({ type: 'floating_text', pos: { ...bounce.pos }, text: 'РИКОШЕТ!', color: 'cyan' });
          }
        }
      }
      piece.cooldowns[abilityDef.id] = abilityDef.cooldown;
      state.stats.abilitiesUsed += 1;
      return { handled: true, ok: true, consumedTurnAction: true };
    }

    case 'sk_acid_emitter': {
      if (!targetPos) return { handled: true, ok: false, consumedTurnAction: false };
      events.push(
        { type: 'vfx_beam', kind: 'sonic_wave', from: { ...piece.pos }, to: { ...targetPos } },
        { type: 'sound', sfx: 'laser' }
      );
      if (isBossMode) {
        const dmg = abilityDef.bossDamage ?? 20;
        if (isBossAt(state.boss, targetPos)) {
          damageBoss(state, dmg, targetPos, `${def.name}: Звуковой излучатель`, events, { pierceShield: true });
        } else {
          const m = getMinionAt(state, targetPos);
          const ba = getBossAllyAt(state, targetPos);
          if (m) damageMinion(state, m, dmg, `${def.name}: Звуковой излучатель`, events);
          else if (ba) damageBossAlly(state, ba, dmg, `${def.name}: Звуковой излучатель`, events);
          else if (stripTelegraphAtCell(state, targetPos, events)) {
            addLog(state, `${def.name} сорвал клетку телеграфа на ${formatCoord(targetPos, boardSize)}!`, 'ability');
          }
        }
      } else {
        const victim = getPieceAt(state, targetPos);
        if (victim && victim.team !== piece.team) {
          const weakened = (victim.noAttackTurns ?? 0) > 0 || (victim.stunnedTurns ?? 0) > 0;
          if (weakened && !isKingUnit(victim)) {
            eliminateChessPiece(state, victim, piece, events, `${def.name}: Звуковой излучатель`, {
              isIndirect: true,
              pierceArmor: true,
            });
          } else if (!tryBlockControlWithKrypton(state, victim, events)) {
            victim.noAttackTurns = Math.max(victim.noAttackTurns ?? 0, 1);
            victim.stunnedTurns = Math.max(victim.stunnedTurns ?? 0, 1);
            events.push({ type: 'floating_text', pos: { ...victim.pos }, text: 'ИЗЛУЧАТЕЛЬ!', color: 'lime' });
          }
        }
      }
      piece.cooldowns[abilityDef.id] = abilityDef.cooldown;
      state.stats.abilitiesUsed += 1;
      return { handled: true, ok: true, consumedTurnAction: true };
    }

    case 'sk_paralyze_pulse': {
      if (!targetPos) return { handled: true, ok: false, consumedTurnAction: false };
      events.push(
        { type: 'vfx_burst', kind: 'emp_pulse', pos: { ...targetPos } },
        { type: 'sound', sfx: 'lightning' }
      );
      if (isBossMode) {
        const dmg = abilityDef.bossDamage ?? 18;
        if (isBossAt(state.boss, targetPos)) {
          damageBoss(state, dmg, targetPos, `${def.name}: Парализующий импульс`, events);
        } else {
          const m = getMinionAt(state, targetPos);
          if (m) {
            const killed = damageMinion(state, m, dmg, `${def.name}: Парализующий импульс`, events);
            if (!killed) m.frozenTurns = Math.max(m.frozenTurns, 1);
          }
          const ba = getBossAllyAt(state, targetPos);
          if (ba) {
            const killed = damageBossAlly(state, ba, dmg, `${def.name}: Парализующий импульс`, events);
            if (!killed) ba.stunnedTurns = Math.max(ba.stunnedTurns ?? 0, 1);
          }
        }
        // Also repair most wounded friendly unit by +10 HP!
        const healAmt = abilityDef.raidHeal ?? 10;
        const wounded = getAllFriendlyRaidUnits(state)
          .filter((u) => u.hp < u.maxHp)
          .sort((a, b) => a.hp / a.maxHp - b.hp / b.maxHp)[0];
        if (wounded) {
          const gained = Math.min(wounded.maxHp - wounded.hp, healAmt);
          wounded.hp += gained;
          events.push({
            type: 'floating_text',
            pos: { ...wounded.pos },
            text: `+${gained} HP`,
            color: 'lime',
          });
        }
      } else {
        const victim = getPieceAt(state, targetPos);
        if (victim && victim.team !== piece.team && !tryBlockControlWithKrypton(state, victim, events)) {
          victim.stunnedTurns = Math.max(victim.stunnedTurns ?? 0, 1);
          for (const ab of getPieceDef(victim).abilities) {
            if (ab.type === 'active') {
              victim.cooldowns[ab.id] = (victim.cooldowns[ab.id] ?? 0) + 1;
            }
          }
          events.push({ type: 'floating_text', pos: { ...victim.pos }, text: 'ПАРАЛИЧ +1 КД!', color: 'lime' });
        }
      }
      piece.cooldowns[abilityDef.id] = abilityDef.cooldown;
      state.stats.abilitiesUsed += 1;
      return { handled: true, ok: true, consumedTurnAction: true };
    }

    case 'sk_saw_whirlwind': {
      events.push(
        { type: 'vfx_burst', kind: 'saw_whirl', pos: { ...piece.pos } },
        { type: 'sound', sfx: 'silentSlash' }
      );
      // Destroy adjacent enemy/neutral obstacles
      const adjObs = state.obstacles.filter(
        (o) => chebyshevDist(piece.pos, o.pos) <= 1 && (!isBossMode || o.owner !== piece.team)
      );
      for (const o of adjObs) {
        destroyObstacleWithShrapnel(state, o, `${def.name}: Вихрь пил`, events);
      }
      if (isBossMode) {
        // Saw passive +6 bleed in close range (dist <= 2)
        const dmg = (abilityDef.bossDamage ?? 28) + 6;
        if (state.boss) {
          const closeBoss = {
            row: Math.max(state.boss.pos.row, Math.min(piece.pos.row, state.boss.pos.row + state.boss.height - 1)),
            col: Math.max(state.boss.pos.col, Math.min(piece.pos.col, state.boss.pos.col + state.boss.width - 1)),
          };
          if (chebyshevDist(piece.pos, closeBoss) <= 1) {
            damageBoss(state, dmg, closeBoss, `${def.name}: Вихрь пил`, events, { pierceShield: true });
          }
        }
        for (const m of [...state.minions]) {
          if (chebyshevDist(piece.pos, m.pos) <= 1) {
            damageMinion(state, m, dmg, `${def.name}: Вихрь пил`, events);
          }
        }
        for (const ba of state.pieces.filter((p) => p.isBossAlly && chebyshevDist(piece.pos, p.pos) <= 1)) {
          damageBossAlly(state, ba, dmg, `${def.name}: Вихрь пил`, events);
        }
      } else {
        for (const enemy of [...state.pieces].filter(
          (p) => p.team !== piece.team && chebyshevDist(piece.pos, p.pos) <= 1
        )) {
          if (isKingUnit(enemy)) {
            if (!tryBlockControlWithKrypton(state, enemy, events)) {
              enemy.stunnedTurns = Math.max(enemy.stunnedTurns ?? 0, 1);
            }
          } else {
            eliminateChessPiece(state, enemy, piece, events, `${def.name}: Вихрь пил`, {
              pierceArmor: true,
              isIndirect: true,
            });
          }
        }
      }
      piece.cooldowns[abilityDef.id] = abilityDef.cooldown;
      state.stats.abilitiesUsed += 1;
      return { handled: true, ok: true, consumedTurnAction: true };
    }

    case 'sk_cleaving_dash': {
      if (!targetPos) return { handled: true, ok: false, consumedTurnAction: false };
      events.push(
        { type: 'vfx_beam', kind: 'glaive_slash', from: { ...piece.pos }, to: { ...targetPos } },
        { type: 'vfx_burst', kind: 'saw_whirl', pos: { ...targetPos } },
        { type: 'sound', sfx: 'silentSlash' }
      );
      const obs = getObstacleAt(state, targetPos);
      if (obs) {
        destroyObstacleWithShrapnel(state, obs, `${def.name}: Рассекающий рывок`, events);
      } else if (isBossMode) {
        const bleedBonus = chebyshevDist(piece.pos, targetPos) <= 2 ? 6 : 0;
        const dmg = (abilityDef.bossDamage ?? 26) + bleedBonus;
        if (isBossAt(state.boss, targetPos)) {
          damageBoss(state, dmg, targetPos, `${def.name}: Рассекающий рывок`, events, { pierceShield: true });
        } else {
          const m = getMinionAt(state, targetPos);
          if (m) damageMinion(state, m, dmg, `${def.name}: Рассекающий рывок`, events);
          const ba = getBossAllyAt(state, targetPos);
          if (ba) damageBossAlly(state, ba, dmg, `${def.name}: Рассекающий рывок`, events);
        }
      } else {
        const victim = getPieceAt(state, targetPos);
        if (victim && victim.team !== piece.team) {
          if (isKingUnit(victim)) {
            if (!tryBlockControlWithKrypton(state, victim, events)) {
              victim.stunnedTurns = Math.max(victim.stunnedTurns ?? 0, 1);
            }
          } else {
            eliminateChessPiece(state, victim, piece, events, `${def.name}: Рассекающий рывок`, {
              pierceArmor: true,
            });
          }
        }
      }
      piece.cooldowns[abilityDef.id] = abilityDef.cooldown;
      state.stats.abilitiesUsed += 1;
      return { handled: true, ok: true, consumedTurnAction: true };
    }

    case 'sk_dual_eye_lasers': {
      if (!targetPos) return { handled: true, ok: false, consumedTurnAction: false };
      events.push(
        { type: 'vfx_beam', kind: 'unibeam', from: { ...piece.pos }, to: { ...targetPos }, width: 1.3 },
        { type: 'sound', sfx: 'laser' }
      );
      const obs = getObstacleAt(state, targetPos);
      if (obs) {
        destroyObstacleWithShrapnel(state, obs, `${def.name}: Двойной лазер`, events);
      } else if (isBossMode) {
        const dmg = abilityDef.bossDamage ?? 24;
        if (isBossAt(state.boss, targetPos)) {
          damageBoss(state, dmg, targetPos, `${def.name}: Двойной лазер из глаз`, events, {
            pierceShield: true,
          });
        } else {
          const m = getMinionAt(state, targetPos);
          if (m) damageMinion(state, m, dmg, `${def.name}: Двойной лазер из глаз`, events);
          const ba = getBossAllyAt(state, targetPos);
          if (ba) damageBossAlly(state, ba, dmg, `${def.name}: Двойной лазер из глаз`, events);
        }
      } else {
        const victim = getPieceAt(state, targetPos);
        if (victim && victim.team !== piece.team) {
          if (isKingUnit(victim)) {
            if (!tryBlockControlWithKrypton(state, victim, events)) {
              victim.stunnedTurns = Math.max(victim.stunnedTurns ?? 0, 1);
            }
          } else {
            eliminateChessPiece(state, victim, piece, events, `${def.name}: Двойной лазер из глаз`, {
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

    case 'sk_command_roar': {
      events.push(
        { type: 'vfx_burst', kind: 'sonic_pulse', pos: { ...piece.pos } },
        { type: 'floating_text', pos: { ...piece.pos }, text: 'КОМАНДНЫЙ РЁВ!', color: 'amber' },
        { type: 'sound', sfx: 'bossRoar' }
      );
      const allies = (isBossMode ? getAllFriendlyRaidUnits(state) : state.pieces.filter((p) => p.team === piece.team)).filter(
        (u) => chebyshevDist(piece.pos, u.pos) <= 3
      );
      for (const u of allies) {
        if (u.id !== piece.id) reduceSkibidiCooldowns(u, events);
        if (isBossMode && chebyshevDist(piece.pos, u.pos) <= 2) {
          const heal = abilityDef.raidHeal ?? 10;
          const gained = Math.min(u.maxHp - u.hp, heal);
          u.hp += gained;
          if (gained > 0) {
            events.push({ type: 'floating_text', pos: { ...u.pos }, text: `+${gained} HP`, color: 'lime' });
          }
        }
      }
      if (isBossMode) {
        stripNearestTelegraphCells(state, piece.pos, 2, events);
        const dmg = abilityDef.bossDamage ?? 14;
        if (state.boss) {
          const closeBoss = {
            row: Math.max(state.boss.pos.row, Math.min(piece.pos.row, state.boss.pos.row + state.boss.height - 1)),
            col: Math.max(state.boss.pos.col, Math.min(piece.pos.col, state.boss.pos.col + state.boss.width - 1)),
          };
          if (chebyshevDist(piece.pos, closeBoss) <= 2) {
            damageBoss(state, dmg, closeBoss, `${def.name}: Командный рёв`, events);
          }
        }
        for (const m of [...state.minions]) {
          if (chebyshevDist(piece.pos, m.pos) <= 2) damageMinion(state, m, dmg, `${def.name}: Командный рёв`, events);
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
      piece.cooldowns[abilityDef.id] = abilityDef.cooldown;
      state.stats.abilitiesUsed += 1;
      return { handled: true, ok: true, consumedTurnAction: true };
    }

    default:
      return { handled: false, ok: false, consumedTurnAction: false };
  }
}

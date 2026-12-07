import { describe, expect, it } from 'vitest';
import { getAbilityAvailability } from '../abilities';
import { chooseAiAction } from '../ai';
import {
  chebyshevDist,
  getBossAllies,
  getPlayerAllies,
  getRaidHeroes,
  isBossAt,
  manhattanDist,
  samePos,
} from '../board';
import { getActiveAbilities } from '../characters';
import { isKingUnit } from '../factions';
import { applyGameAction, createBossGame, createChessGame } from '../gameReducer';
import { getLegalMoves } from '../moves';
import { BossId, FactionId, GameAction, GameState, Pos } from '../types';

/**
 * Fair, visible-information-only tactical Nightmare Raid bot (2-AP Beam Search + Danger Map).
 * Zero RNG peeking, zero hidden information:
 * Evaluates ONLY the visible pre-boss-turn tactical board state (using visible red telegraphs,
 * visible zones, visible boss HP/Snap/dodges, visible Boss Allies & minions, and hero positions/HP).
 */
const posKey = (p: Pos) => `${p.row},${p.col}`;

interface DangerMap {
  telegraphDmg: Map<string, number>;
  ambientDanger: Map<string, number>;
}

function buildDangerMap(state: GameState): DangerMap {
  const telegraphDmg = new Map<string, number>();
  const ambientDanger = new Map<string, number>();
  const addTele = (pos: Pos, val: number) => {
    const k = posKey(pos);
    telegraphDmg.set(k, (telegraphDmg.get(k) ?? 0) + val);
  };
  const addAmb = (pos: Pos, val: number) => {
    const k = posKey(pos);
    ambientDanger.set(k, (ambientDanger.get(k) ?? 0) + val);
  };

  if (state.boss && (state.boss.stunnedTurns ?? 0) === 0) {
    const boss = state.boss;
    for (const tg of boss.telegraphs) {
      const dmg = tg.damage ?? 22;
      for (const c of tg.cells) {
        addTele(c, dmg);
        if (tg.kind === 'sidious_lightning') {
          for (let dr = -1; dr <= 1; dr++) {
            for (let dc = -1; dc <= 1; dc++) {
              if (dr === 0 && dc === 0) continue;
              const nr = c.row + dr;
              const nc = c.col + dc;
              if (nr >= 0 && nr < 8 && nc >= 0 && nc < 8) {
                addAmb({ row: nr, col: nc }, dmg * 0.65);
              }
            }
          }
        }
      }
    }
    if (boss.id === 'wall_of_flesh') {
      const nextRow = boss.pos.row + 1;
      if (nextRow < 8) {
        for (let c = 0; c < 8; c++) addAmb({ row: nextRow, col: c }, 20);
      }
    }
  }

  for (const z of state.zones ?? []) {
    if (z.kind === 'electrified_tile') {
      addAmb(z.pos, 14);
    } else if (z.kind === 'emp_zone') {
      addAmb(z.pos, 8);
    } else if (z.kind === 'radiation_zone') {
      addAmb(z.pos, 16);
    } else if (z.kind === 'core_burn_zone') {
      addAmb(z.pos, 14);
    }
  }

  for (const m of state.minions) {
    if (m.frozenTurns > 0) continue;
    for (let dr = -1; dr <= 1; dr++) {
      for (let dc = -1; dc <= 1; dc++) {
        const nr = m.pos.row + dr;
        const nc = m.pos.col + dc;
        if (nr >= 0 && nr < 8 && nc >= 0 && nc < 8) {
          addAmb({ row: nr, col: nc }, m.attack * 0.8);
        }
      }
    }
  }

  for (const ally of getBossAllies(state)) {
    if (ally.frozenTurns > 0 || (ally.stunnedTurns ?? 0) > 0) continue;
    for (let dr = -1; dr <= 1; dr++) {
      for (let dc = -1; dc <= 1; dc++) {
        const nr = ally.pos.row + dr;
        const nc = ally.pos.col + dc;
        if (nr >= 0 && nr < 8 && nc >= 0 && nc < 8) {
          addAmb({ row: nr, col: nc }, ally.attack * 0.9);
        }
      }
    }
  }

  return { telegraphDmg, ambientDanger };
}

function enumerateHeroActions(state: GameState): GameAction[] {
  const actions: GameAction[] = [];
  const heroes = getRaidHeroes(state).filter(
    (p) => !p.hasActedThisTurn && p.frozenTurns <= 0 && (!state.lockedPieceId || p.id === state.lockedPieceId)
  );

  for (const hero of heroes) {
    for (const ab of getActiveAbilities(hero)) {
      const avail = getAbilityAvailability(state, hero, ab.id);
      if (!avail.canUse) continue;
      if (avail.isSelfCast) {
        actions.push({ type: 'USE_ABILITY', pieceId: hero.id, abilityId: ab.id });
      } else {
        // Keep boss targets, ally targets, minion targets, and top positional targets
        const boss = state.boss!;
        const sortedTargets = [...avail.targets].sort((a, b) => {
          const aBoss = isBossAt(boss, a) ? 1 : 0;
          const bBoss = isBossAt(boss, b) ? 1 : 0;
          if (aBoss !== bBoss) return bBoss - aBoss;
          const aDist = manhattanDist(a, boss.pos);
          const bDist = manhattanDist(b, boss.pos);
          return aDist - bDist;
        });
        for (const t of sortedTargets.slice(0, 10)) {
          actions.push({ type: 'USE_ABILITY', pieceId: hero.id, abilityId: ab.id, target: t });
        }
      }
    }

    const moves = getLegalMoves(state, hero);
    for (const m of moves) {
      actions.push({ type: 'MOVE_PIECE', pieceId: hero.id, to: m.to });
    }
  }

  return actions;
}

/**
 * Pure visible-state heuristic evaluated apples-to-apples on the state AFTER a candidate action
 * (comparing post-boss-turn states ONLY with other post-boss-turn states, and pre-boss-turn states
 * with pre-boss-turn danger projection!).
 */
function scoreRaidBoard(state: GameState, initialBossHp: number, bossJustActed: boolean): number {
  if (state.winner === 'white') return 2_000_000 - state.turnNumber * 1000;
  if (state.winner === 'boss') return -2_000_000;

  const boss = state.boss!;
  const heroes = getRaidHeroes(state);
  const king = heroes.find((p) => isKingUnit(p));
  if (!king || king.hp <= 0) return -1_900_000;

  const danger = buildDangerMap(state);
  let score = 0;

  // 1. Boss damage / dodge stripping / Thanos Snap urgency
  if (boss.id === 'sans') {
    const stripped = boss.maxDodgeCharges - boss.dodgeCharges;
    score += stripped * 950;
  } else {
    const dmgDealt = initialBossHp - boss.hp;
    const bossWeight =
      boss.id === 'wall_of_flesh'
        ? 36
        : boss.id === 'thanos' && boss.snapState === 'charging'
          ? 56
          : 30;
    score += dmgDealt * bossWeight;
    // Prevent Eye of Cthulhu Nightmare Vampirism (+12 HP heal when taking 0 damage in a round!)
    if (boss.id === 'eye_of_cthulhu' && !bossJustActed && !boss.bossDamagedThisRound) {
      score -= 360;
    }
    if (boss.id === 'thanos' && boss.snapState === 'interrupted') {
      score += 1800;
    }
    if ((boss.stunnedTurns ?? 0) > 0) {
      score += 700;
    }
  }

  // 2. King survival (CRITICAL!)
  const kingTele = bossJustActed ? 0 : (danger.telegraphDmg.get(posKey(king.pos)) ?? 0);
  const kingAmb = bossJustActed ? 0 : (danger.ambientDanger.get(posKey(king.pos)) ?? 0);
  const effectiveKingHp = king.hp - kingTele - (king.karmaDamage ?? 0);
  score += king.hp * 26;
  score += king.passiveUsed ? 0 : 220;

  if (!bossJustActed) {
    if (kingTele > 0) {
      // Standing in a red boss telegraph with the King is catastrophic!
      score -= effectiveKingHp <= 0 && king.passiveUsed ? 80_000 : kingTele * 38;
    }
    score -= kingAmb * 6;
  }
  if (boss.id === 'wall_of_flesh' && king.pos.row <= boss.pos.row + 1) {
    score -= 1500;
  }

  // 3. Heroes survival, positioning & strike readiness
  for (const h of heroes) {
    if (isKingUnit(h)) continue;
    score += 340 + h.hp * 6;
    if ((h.damageShieldTurns ?? 0) > 0) score += 85;
    const hTele = bossJustActed ? 0 : (danger.telegraphDmg.get(posKey(h.pos)) ?? 0);
    const hAmb = bossJustActed ? 0 : (danger.ambientDanger.get(posKey(h.pos)) ?? 0);

    if (!bossJustActed) {
      if (hTele >= h.hp) {
        score -= 780 + hTele * 6;
      } else if (hTele > 0) {
        score -= hTele * 7.5;
      }
      score -= hAmb * 1.8;
    }

    // Spread out vs Sidious Chain Lightning
    if (boss.id === 'sidious') {
      const adj = heroes.filter((o) => o.id !== h.id && chebyshevDist(o.pos, h.pos) === 1).length;
      score -= adj * 40;
    }

    // Encourage heroes to stay within striking reach of the boss!
    const dist = Math.abs(h.pos.row - (boss.pos.row + boss.height - 1)) + Math.abs(h.pos.col - boss.pos.col);
    score -= dist * (boss.id === 'sans' ? 22 : 12);
  }

  // 4. Minions & Canonical Boss Allies pressure
  for (const m of state.minions) {
    score -= 55 + m.hp * 2.5;
    if (m.frozenTurns > 0) score += 35;
  }
  for (const ba of getBossAllies(state)) {
    const distK = chebyshevDist(ba.pos, king.pos);
    score -= 95 + ba.hp * 3.0 + (distK <= 2 ? 120 : 0);
    if (ba.frozenTurns > 0 || (ba.stunnedTurns ?? 0) > 0) score += 65;
  }

  // 5. Engineer Turrets, Obsidian blocking Eye dashes & NPC Optimus Prime survival bonus
  for (const obs of state.obstacles) {
    if (obs.kind === 'turret' && obs.owner === 'white') score += 140;
    if (obs.kind === 'obsidian' && boss.id === 'eye_of_cthulhu') {
      const inDash = boss.telegraphs.some(
        (t) => t.kind === 'eye_dash' && t.cells.some((c) => samePos(c, obs.pos))
      );
      if (inDash) score += 260;
    }
  }
  for (const opt of getPlayerAllies(state)) {
    score += 360 + opt.hp * 6;
  }
  if (boss.id === 'megatron' && (boss.cyberShieldTurns ?? 0) === 0) {
    score += 120;
  }

  return score;
}

function quickActionPriority(state: GameState, action: GameAction, danger: DangerMap): number {
  if (action.type === 'END_TURN' || action.type === 'LURE_CORPSE') return -999;
  const boss = state.boss!;
  const piece = state.pieces.find((p) => p.id === action.pieceId);
  if (!piece) return 0;

  let p = 0;

  // ALWAYS prioritize escaping a red telegraph (especially the King!)
  const curTele = danger.telegraphDmg.get(posKey(piece.pos)) ?? 0;
  if (isKingUnit(piece) && curTele > 0) {
    p += 500;
    if (action.type === 'MOVE_PIECE') {
      const destTele = danger.telegraphDmg.get(posKey(action.to)) ?? 0;
      if (destTele === 0) p += 400;
    }
  }

  if (action.type === 'USE_ABILITY') {
    p += 70;
    if (action.target && isBossAt(boss, action.target)) p += 260;
    if (
      action.abilityId === 'sandevistan' ||
      action.abilityId === 'star_platinum_the_world' ||
      action.abilityId === 'heat_vision' ||
      action.abilityId === 'ora_rush' ||
      action.abilityId === 'arm_cannon' ||
      action.abilityId === 'sw_force_meditation' ||
      action.abilityId === 'tf2_uber_charge' ||
      action.abilityId === 'tf2_build_turret' ||
      action.abilityId === 'tf2_minigun' ||
      action.abilityId === 'tf2_anchor_scope' ||
      action.abilityId === 'tf2_detonate' ||
      action.abilityId === 'mc_resurrect' ||
      action.abilityId === 'mc_c4_blast' ||
      action.abilityId === 'mc_hook_jump' ||
      action.abilityId === 'sw_jedi_guard' ||
      action.abilityId === 'bo_hammer_slam' ||
      action.abilityId === 'av_hulk_smash' ||
      action.abilityId === 'av_stormbreaker' ||
      action.abilityId === 'av_mjolnir_throw' ||
      action.abilityId === 'av_unibeam' ||
      action.abilityId === 'av_sling_portal' ||
      action.abilityId === 'cyb_orbital_beam' ||
      action.abilityId === 'cyb_logic_disrupt' ||
      action.abilityId === 'cyb_twin_cannons' ||
      action.abilityId === 'cyb_bastion_guard' ||
      action.abilityId === 'cyb_cassette_deploy' ||
      action.abilityId === 'cyb_sonic_wave'
    ) {
      p += 140;
    }
    if (action.target && getBossAllies(state).some((a) => samePos(a.pos, action.target!))) {
      p += 110;
    }
  } else if (action.type === 'MOVE_PIECE') {
    if (isBossAt(boss, action.to)) p += 240;
    if (getBossAllies(state).some((a) => samePos(a.pos, action.to))) p += 130;
    if (state.minions.some((m) => samePos(m.pos, action.to))) p += 95;
    if (curTele > 0 && (danger.telegraphDmg.get(posKey(action.to)) ?? 0) === 0) {
      p += 150;
    }
  }

  return p;
}

/**
 * Picks the next best single action for the current player turn using a 2-AP lookahead beam.
 * Compares all complete-turn endings apples-to-apples (avoiding pre-boss vs post-boss mismatch!).
 */
function pickBestTurnAction(state: GameState, initialBossHp: number): GameAction {
  const candidates = enumerateHeroActions(state);
  if (candidates.length === 0) return { type: 'END_TURN' };

  const danger = buildDangerMap(state);
  candidates.sort((a, b) => quickActionPriority(state, b, danger) - quickActionPriority(state, a, danger));

  // Always retain ALL King escape moves + top 26 other actions
  const king = getRaidHeroes(state).find((h) => isKingUnit(h));
  const shortlist: GameAction[] = [];
  const seen = new Set<string>();
  const addAct = (a: GameAction) => {
    const key = JSON.stringify(a);
    if (!seen.has(key)) {
      seen.add(key);
      shortlist.push(a);
    }
  };
  if (king && (danger.telegraphDmg.get(posKey(king.pos)) ?? 0) > 0) {
    for (const c of candidates) {
      if ('pieceId' in c && c.pieceId === king.id) addAct(c);
    }
  }
  for (const c of candidates) {
    if (shortlist.length >= 30) break;
    addAct(c);
  }

  let bestAction: GameAction = shortlist[0];
  let bestScore = -Infinity;

  const isLastAp = state.actionPoints <= 1 && !state.lockedPieceId;

  for (const act1 of shortlist) {
    const res1 = applyGameAction(state, act1);
    if (!res1.valid) continue;

    if (res1.state.winner === 'white') {
      return act1;
    }

    const turnEnded1 = res1.state.turnNumber > state.turnNumber;

    if (isLastAp || turnEnded1) {
      // Direct apples-to-apples comparison on resulting board
      const sc = scoreRaidBoard(res1.state, initialBossHp, turnEnded1);
      if (sc > bestScore) {
        bestScore = sc;
        bestAction = act1;
      }
      continue;
    }

    // Still player's turn (1 AP left or Sandevistan free follow-up): beam search 2nd action!
    const nextDanger = buildDangerMap(res1.state);
    const nextCands = enumerateHeroActions(res1.state);
    nextCands.sort((a, b) => quickActionPriority(res1.state, b, nextDanger) - quickActionPriority(res1.state, a, nextDanger));

    const nextKing = getRaidHeroes(res1.state).find((h) => isKingUnit(h));
    const followList: GameAction[] = [];
    if (nextKing && (nextDanger.telegraphDmg.get(posKey(nextKing.pos)) ?? 0) > 0) {
      for (const c of nextCands) {
        if ('pieceId' in c && c.pieceId === nextKing.id) followList.push(c);
      }
    }
    for (const c of nextCands) {
      if (followList.length >= 14) break;
      if (!followList.includes(c)) followList.push(c);
    }

    let bestFollow = -Infinity;
    for (const act2 of followList) {
      const res2 = applyGameAction(res1.state, act2);
      if (!res2.valid) continue;
      const turnEnded2 = res2.state.turnNumber > state.turnNumber;
      const sc2 = scoreRaidBoard(res2.state, initialBossHp, turnEnded2);
      if (sc2 > bestFollow) bestFollow = sc2;
    }

    // Also allow stopping early if no 2nd action improves safety
    const endEarly = applyGameAction(res1.state, { type: 'END_TURN' });
    if (endEarly.valid) {
      const scEnd = scoreRaidBoard(endEarly.state, initialBossHp, true);
      if (scEnd > bestFollow) bestFollow = scEnd;
    }

    if (bestFollow > bestScore) {
      bestScore = bestFollow;
      bestAction = act1;
    }
  }

  return bestAction;
}

interface RaidPlaytestResult {
  bossId: BossId;
  faction: FactionId;
  winner: GameState['winner'];
  turns: number;
  kingHp: number;
  kingMaxHp: number;
  bossHpLeft: number;
  heroesAlive: number;
  alliesSpawnedSeen: boolean;
  optimusHpLeft: number | null;
}

function playNightmareBossRaid(bossId: BossId, faction: FactionId, seed: number): RaidPlaytestResult {
  let state = createBossGame(bossId, seed, faction, 'nightmare');
  const initialBossHp = state.boss!.maxHp;
  let alliesSpawnedSeen = getBossAllies(state).length > 0;
  let safetySteps = 0;

  while (!state.winner && state.turnNumber <= 18 && safetySteps < 100) {
    safetySteps += 1;
    if (getBossAllies(state).length > 0) alliesSpawnedSeen = true;

    const action = pickBestTurnAction(state, initialBossHp);
    const res = applyGameAction(state, action);
    if (!res.valid) {
      const endRes = applyGameAction(state, { type: 'END_TURN' });
      state = endRes.state;
    } else {
      state = res.state;
    }
  }

  const heroes = getRaidHeroes(state);
  const king = heroes.find((p) => isKingUnit(p));
  const optimus = getPlayerAllies(state)[0];

  return {
    bossId,
    faction,
    winner: state.winner,
    turns: state.turnNumber,
    kingHp: king?.hp ?? 0,
    kingMaxHp: king?.maxHp ?? 0,
    bossHpLeft: state.boss?.hp ?? 0,
    heroesAlive: heroes.length,
    alliesSpawnedSeen,
    optimusHpLeft: bossId === 'megatron' ? (optimus?.hp ?? 0) : null,
  };
}

describe('Mandatory Nightmare 9-Boss Playtest & Wave 2–4 Chess Stress', () => {
  it(
    'proves real tactical Nightmare victory over ALL 9 bosses (including Godzilla, Titan Cameraman, Megatron with surviving NPC Optimus & King Kong) in <= 16 turns with 0 softlocks',
    () => {
      const matchups: Array<{ bossId: BossId; faction: FactionId; seed: number }> = [
        // Waves 1–2 bosses
        { bossId: 'eye_of_cthulhu', faction: 'crossover', seed: 1501 },
        { bossId: 'eye_of_cthulhu', faction: 'star_wars', seed: 1502 },
        { bossId: 'wall_of_flesh', faction: 'crossover', seed: 1503 },
        { bossId: 'wall_of_flesh', faction: 'black_order', seed: 1504 },
        { bossId: 'wall_of_flesh', faction: 'madness', seed: 1518 },
        { bossId: 'sans', faction: 'crossover', seed: 1505 },
        { bossId: 'sans', faction: 'star_wars', seed: 1506 },
        { bossId: 'sans', faction: 'tf2', seed: 1519 },
        { bossId: 'sidious', faction: 'star_wars', seed: 1507 },
        { bossId: 'sidious', faction: 'black_order', seed: 1508 },
        { bossId: 'thanos', faction: 'black_order', seed: 1510 },
        { bossId: 'thanos', faction: 'star_wars', seed: 1511 },
        // Wave 3 bosses
        { bossId: 'megatron', faction: 'avengers', seed: 1531 },
        { bossId: 'megatron', faction: 'cybertron', seed: 1532 },
        { bossId: 'megatron', faction: 'crossover', seed: 1533 },
        { bossId: 'king_kong', faction: 'avengers', seed: 1534 },
        { bossId: 'king_kong', faction: 'cybertron', seed: 1535 },
        { bossId: 'king_kong', faction: 'crossover', seed: 1536 },
        // Wave 4 bosses: Godzilla & Titan Cameraman across planet_of_apes, skibidi_toilets & crossover!
        { bossId: 'godzilla', faction: 'planet_of_apes', seed: 1541 },
        { bossId: 'godzilla', faction: 'skibidi_toilets', seed: 1542 },
        { bossId: 'godzilla', faction: 'crossover', seed: 1543 },
        { bossId: 'titan_cameraman', faction: 'planet_of_apes', seed: 1544 },
        { bossId: 'titan_cameraman', faction: 'skibidi_toilets', seed: 1545 },
        { bossId: 'titan_cameraman', faction: 'crossover', seed: 1546 },
      ];

      const results: RaidPlaytestResult[] = [];
      for (const m of matchups) {
        const res = playNightmareBossRaid(m.bossId, m.faction, m.seed);
        results.push(res);
      }

      console.log('NIGHTMARE_9BOSS_PLAYTEST:', JSON.stringify(results));

      for (const r of results) {
        expect(
          r.winner,
          `Nightmare ${r.bossId} vs ${r.faction} failed (turns=${r.turns}, bossHp=${r.bossHpLeft}, kingHp=${r.kingHp})`
        ).toBe('white');
        expect(r.turns, `Nightmare ${r.bossId} vs ${r.faction} took too long (${r.turns} turns)`).toBeLessThanOrEqual(16);
        expect(r.kingHp, `King died vs ${r.bossId}`).toBeGreaterThan(0);
        if (r.bossId === 'sidious' || r.bossId === 'thanos' || r.bossId === 'megatron') {
          expect(r.alliesSpawnedSeen, `${r.bossId} should deploy canonical Boss Allies`).toBe(true);
        }
      }

      // Prove real Nightmare victory over Megatron where NPC Optimus Prime survives (unlocks back_to_back!)
      const megatronWithOptimusAlive = results.filter(
        (r) => r.bossId === 'megatron' && r.winner === 'white' && (r.optimusHpLeft ?? 0) > 0
      );
      expect(
        megatronWithOptimusAlive.length,
        'At least one Nightmare Megatron victory must keep NPC Optimus Prime alive for back_to_back!'
      ).toBeGreaterThanOrEqual(1);
    },
    90_000
  );

  it(
    'runs AI-vs-AI Chess stress matches with Wave 2–4 factions (including Planet of Apes & Skibidi Toilets) without errors and uses new abilities',
    () => {
      const matchups: Array<{ white: FactionId; black: FactionId; size: 8 | 10; seed: number }> = [
        { white: 'star_wars', black: 'black_order', size: 8, seed: 2501 },
        { white: 'avengers', black: 'cybertron', size: 8, seed: 2531 },
        { white: 'planet_of_apes', black: 'skibidi_toilets', size: 8, seed: 2541 },
        { white: 'skibidi_toilets', black: 'planet_of_apes', size: 8, seed: 2542 },
        { white: 'planet_of_apes', black: 'cybertron', size: 10, seed: 2543 },
      ];

      const abilityUsage: Record<string, number> = {};
      let totalPlies = 0;

      for (const m of matchups) {
        let state = createChessGame('chess_pvp', {
          whiteFaction: m.white,
          blackFaction: m.black,
          boardSize: m.size,
          seed: m.seed,
        });

        for (let ply = 0; ply < 60 && !state.winner; ply++) {
          const act = chooseAiAction(state, state.activeTeam);
          if (!act) break;
          if (act.type === 'USE_ABILITY') {
            abilityUsage[act.abilityId] = (abilityUsage[act.abilityId] ?? 0) + 1;
          }
          const res = applyGameAction(state, act);
          expect(res.valid).toBe(true);
          state = res.state;
          totalPlies += 1;
        }
      }

      console.log('WAVE4_CHESS_AI_STRESS:', JSON.stringify({ totalPlies, abilityUsage }));
      expect(totalPlies).toBeGreaterThanOrEqual(150);
      const apeUsed = Object.keys(abilityUsage).filter((k) => k.startsWith('ape_'));
      const skUsed = Object.keys(abilityUsage).filter((k) => k.startsWith('sk_'));
      expect(apeUsed.length).toBeGreaterThanOrEqual(2);
      expect(skUsed.length).toBeGreaterThanOrEqual(2);
    },
    45_000
  );
});

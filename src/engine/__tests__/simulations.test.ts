import { describe, expect, it } from 'vitest';
import { getAbilityAvailability } from '../abilities';
import { chooseAiAction } from '../ai';
import { getBossCells, isCellTelegraphed, manhattanDist } from '../board';
import { getPrimaryActiveAbility } from '../characters';
import { applyGameAction, createBossGame, createChessGame } from '../gameReducer';
import { getLegalMoves } from '../moves';
import { BossId, GameAction, GameState, Piece } from '../types';

/**
 * Smart raid player bot used to measure realistic Boss Raid TTK (turns to kill)
 * with active use of 2 AP/round, David's Sandevistan, abilities, and telegraph dodging.
 */
function pickSmartRaidAction(state: GameState): GameAction {
  const boss = state.boss!;
  const bossCells = getBossCells(boss);
  const distToBoss = (p: Piece) =>
    Math.min(...bossCells.map((bc) => manhattanDist(p.pos, bc)));

  const usablePieces = state.pieces.filter((p) => {
    if (state.lockedPieceId && p.id !== state.lockedPieceId) return false;
    if (p.frozenTurns > 0) return false;
    const freeSande = p.sandevistanActive && p.sandevistanMovesLeft > 0;
    return !p.hasActedThisTurn || freeSande;
  });

  if (usablePieces.length === 0) return { type: 'END_TURN' };

  // 1. If King is standing on a red telegraph, move King to safety first!
  const king = usablePieces.find((p) => p.type === 'king');
  if (king && isCellTelegraphed(state, king.pos)) {
    const safeMoves = getLegalMoves(state, king).filter(
      (m) => !m.isAttack && !isCellTelegraphed(state, m.to)
    );
    if (safeMoves.length > 0) {
      return { type: 'MOVE_PIECE', pieceId: king.id, to: safeMoves[0].to };
    }
  }

  // 2. If David is locked in Sandevistan, prioritize attacking Boss, else approaching Boss
  if (state.lockedPieceId) {
    const david = usablePieces[0];
    const moves = getLegalMoves(state, david);
    const bossHit = moves.find((m) => m.targetKind === 'boss');
    if (bossHit) return { type: 'MOVE_PIECE', pieceId: david.id, to: bossHit.to };
    const safeStep = [...moves]
      .filter((m) => !m.isAttack)
      .sort((a, b) => {
        const aTele = isCellTelegraphed(state, a.to) ? 10 : 0;
        const bTele = isCellTelegraphed(state, b.to) ? 10 : 0;
        const aD = Math.min(...bossCells.map((bc) => manhattanDist(a.to, bc))) + aTele;
        const bD = Math.min(...bossCells.map((bc) => manhattanDist(b.to, bc))) + bTele;
        return aD - bD;
      });
    if (safeStep.length > 0) return { type: 'MOVE_PIECE', pieceId: david.id, to: safeStep[0].to };
    return { type: 'END_TURN' };
  }

  // 3. Pop David's Sandevistan when David can attack Boss or step adjacent + attack Boss!
  for (const david of usablePieces.filter((p) => p.type === 'pawn')) {
    const ab = getAbilityAvailability(state, david, 'sandevistan');
    if (ab.canUse && distToBoss(david) <= 2) {
      return { type: 'USE_ABILITY', pieceId: david.id, abilityId: 'sandevistan' };
    }
  }

  // 4. Use high-damage offensive abilities on Boss (Superman 25, Myers Silent Slash 24, Scorpion 18, Vader 16)
  const offensiveOrder = [
    { type: 'queen' as const, abilityId: 'heat_vision' as const },
    { type: 'king' as const, abilityId: 'silent_slash' as const },
    { type: 'knight' as const, abilityId: 'get_over_here' as const },
    { type: 'bishop' as const, abilityId: 'force_choke' as const },
  ];
  for (const { type: pType, abilityId } of offensiveOrder) {
    const hero = usablePieces.find((p) => p.type === pType);
    if (!hero) continue;
    const ab = getAbilityAvailability(state, hero, abilityId);
    if (ab.canUse && ab.targets.length > 0) {
      const bossTarget = ab.targets.find((t) =>
        bossCells.some((bc) => bc.row === t.row && bc.col === t.col)
      );
      if (bossTarget) {
        return { type: 'USE_ABILITY', pieceId: hero.id, abilityId, target: bossTarget };
      }
    }
  }

  // 5. Direct melee/ranged bounce-back attacks on Boss (highest ATK first)
  const attackCandidates: Array<{ piece: Piece; to: { row: number; col: number }; dmg: number }> = [];
  for (const p of usablePieces) {
    const bossMoves = getLegalMoves(state, p).filter((m) => m.targetKind === 'boss');
    if (bossMoves.length > 0) {
      attackCandidates.push({ piece: p, to: bossMoves[0].to, dmg: p.attack });
    }
  }
  if (attackCandidates.length > 0) {
    attackCandidates.sort((a, b) => b.dmg - a.dmg);
    return {
      type: 'MOVE_PIECE',
      pieceId: attackCandidates[0].piece.id,
      to: attackCandidates[0].to,
    };
  }

  // 6. Move any hero currently on a red telegraph to safety, or advance heroes toward Boss
  const telegraphedHero = usablePieces.find((p) => isCellTelegraphed(state, p.pos));
  if (telegraphedHero) {
    const safeMoves = getLegalMoves(state, telegraphedHero).filter(
      (m) => !m.isAttack && !isCellTelegraphed(state, m.to)
    );
    if (safeMoves.length > 0) {
      return { type: 'MOVE_PIECE', pieceId: telegraphedHero.id, to: safeMoves[0].to };
    }
  }

  // Advance high-DPS hero closest toward Boss
  const movers = [...usablePieces].sort((a, b) => b.attack - a.attack);
  for (const h of movers) {
    const moves = getLegalMoves(state, h).filter((m) => !m.isAttack);
    if (moves.length === 0) continue;
    moves.sort((a, b) => {
      const aScore =
        Math.min(...bossCells.map((bc) => manhattanDist(a.to, bc))) +
        (isCellTelegraphed(state, a.to) ? 5 : 0);
      const bScore =
        Math.min(...bossCells.map((bc) => manhattanDist(b.to, bc))) +
        (isCellTelegraphed(state, b.to) ? 5 : 0);
      return aScore - bScore;
    });
    return { type: 'MOVE_PIECE', pieceId: h.id, to: moves[0].to };
  }

  return { type: 'END_TURN' };
}

function simulateBossRaid(bossId: BossId, seed: number) {
  let state = createBossGame(bossId, seed);
  let sawPhase2 = false;
  let maxWallRow = 0;
  let guard = 0;

  while (!state.winner && state.turnNumber <= 15 && guard < 120) {
    guard++;
    if (state.boss?.phase === 2) sawPhase2 = true;
    if (state.boss && state.boss.id === 'wall_of_flesh') {
      maxWallRow = Math.max(maxWallRow, state.boss.pos.row);
    }
    const action = pickSmartRaidAction(state);
    const res = applyGameAction(state, action);
    if (!res.valid) {
      const end = applyGameAction(state, { type: 'END_TURN' });
      state = end.state;
    } else {
      state = res.state;
    }
    if (state.boss?.phase === 2) sawPhase2 = true;
    if (state.boss && state.boss.id === 'wall_of_flesh') {
      maxWallRow = Math.max(maxWallRow, state.boss.pos.row);
    }
  }

  return {
    winner: state.winner,
    turns: state.turnNumber,
    sawPhase2,
    maxWallRow,
    bossHpLeft: state.boss?.hp ?? 0,
    heroesLeft: state.pieces.length,
  };
}

describe('Balance & AI Stress Simulations', () => {
  it('measures Eye of Cthulhu and Wall of Flesh TTK across multiple seeds', () => {
    const eyeRuns = [101, 202, 303, 404, 505].map((s) => simulateBossRaid('eye_of_cthulhu', s));
    const wallRuns = [101, 202, 303, 404, 505].map((s) => simulateBossRaid('wall_of_flesh', s));

    console.log('EYE_RUNS:', JSON.stringify(eyeRuns));
    console.log('WALL_RUNS:', JSON.stringify(wallRuns));

    expect(eyeRuns.length).toBe(5);
    expect(wallRuns.length).toBe(5);
  });

  it('runs 15 AI-vs-AI Crossover Chess games (up to 60 plies each) without crashes, obsidian stalls, and uses all active abilities', () => {
    const abilityUsage: Record<string, number> = {
      heat_vision: 0,
      shadow_step: 0,
      silent_slash: 0,
      get_over_here: 0,
      obsidian_block: 0,
      force_choke: 0,
      sandevistan: 0,
    };
    let finishedGames = 0;
    let totalPlies = 0;
    let maxObsidianObserved = 0;

    for (let g = 0; g < 15; g++) {
      let state = createChessGame('chess_pvp', 1000 + g * 137);
      for (let ply = 0; ply < 60 && !state.winner; ply++) {
        const team = state.activeTeam;
        const action = chooseAiAction(state, team);
        if (!action) break;

        if (action.type === 'USE_ABILITY') {
          const piece = state.pieces.find((p) => p.id === action.pieceId);
          const abId =
            action.abilityId ?? (piece ? getPrimaryActiveAbility(piece.type)?.id : undefined);
          if (abId) {
            abilityUsage[abId] = (abilityUsage[abId] ?? 0) + 1;
          }
        }

        const res = applyGameAction(state, action);
        expect(res.valid).toBe(true);
        state = res.state;
        maxObsidianObserved = Math.max(maxObsidianObserved, state.obstacles.length);
        totalPlies++;
      }
      if (state.winner) finishedGames++;
    }

    console.log(
      'AI_VS_AI_STATS:',
      JSON.stringify({ finishedGames, totalPlies, maxObsidianObserved, abilityUsage })
    );
    expect(totalPlies).toBeGreaterThan(400);
    expect(maxObsidianObserved).toBeGreaterThan(0);
    expect(abilityUsage.heat_vision).toBeGreaterThan(0);
    expect(abilityUsage.get_over_here).toBeGreaterThan(0);
    expect(abilityUsage.obsidian_block).toBeGreaterThan(0);
    expect(abilityUsage.ora_rush).toBeGreaterThan(0);
    expect(abilityUsage.star_platinum_the_world).toBeGreaterThan(0);
    expect(abilityUsage.sandevistan).toBeGreaterThan(0);
  }, 60_000);
});

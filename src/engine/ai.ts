import { getAbilityAvailability } from './abilities';
import { chebyshevDist, getPieceAt, manhattanDist } from './board';
import {
  CHARACTER_CATALOG,
  getAbilityCooldown,
  getActiveAbilities,
} from './characters';
import { applyGameAction } from './gameReducer';
import { computeRawMoves, getLegalMoves, isKingThreatened } from './moves';
import { GameAction, GameState, Piece, Team } from './types';

/**
 * Lightweight tactical AI for Crossover Chess (defaults to Black in chess_ai,
 * supports optional `teamOverride` for AI-vs-AI testing):
 * Evaluates standard chess moves AND all active crossover abilities
 * (Superman Laser, Michael Myers Shadow Step & Silent Slash, Scorpion Harpoon,
 * Steve Obsidian Block, Darth Vader Force Choke, David Martinez Sandevistan).
 */
export function chooseAiAction(state: GameState, teamOverride?: Team): GameAction | null {
  if (state.winner) return null;
  if (!teamOverride && (state.mode !== 'chess_ai' || state.activeTeam !== 'black')) {
    return null;
  }

  const aiTeam: Team = teamOverride ?? 'black';
  if (state.activeTeam !== aiTeam) return null;

  const candidates = generateCandidateActions(state, aiTeam);
  if (candidates.length === 0) {
    if (state.lockedPieceId) {
      return { type: 'END_TURN' };
    }
    return null;
  }

  let bestScore = -Infinity;
  let bestAction: GameAction = candidates[0];

  for (const action of candidates) {
    const res = applyGameAction(state, action);
    if (!res.valid) continue;

    // Immediate winning move!
    if (res.state.winner === aiTeam) {
      return action;
    }

    let score: number;
    if (res.state.activeTeam === aiTeam && res.state.lockedPieceId) {
      score = evaluateSandevistanContinuation(res.state, aiTeam, 2);
    } else {
      score = evaluateAfterOpponentReply(res.state, aiTeam);
    }

    score += evaluateAbilityActionBonus(state, res.state, action, aiTeam);

    const mix = ((actionHash(action) ^ (state.rngState & 0xffff)) + state.turnNumber * 31) >>> 0;
    score += (mix % 17) * 0.75;

    if (score > bestScore) {
      bestScore = score;
      bestAction = action;
    }
  }

  return bestAction;
}

function generateCandidateActions(state: GameState, team: Team): GameAction[] {
  const actions: GameAction[] = [];
  const teamPieces = state.pieces.filter((p) => p.team === team && p.frozenTurns === 0);
  const enemies = state.pieces.filter((p) => p.team !== team);
  const kingInDanger = isKingThreatened(state, team);

  for (const piece of teamPieces) {
    if (state.lockedPieceId && state.lockedPieceId !== piece.id) continue;

    // Normal moves
    const moves = getLegalMoves(state, piece);
    for (const m of moves) {
      actions.push({ type: 'MOVE_PIECE', pieceId: piece.id, to: m.to });
    }

    // Iterate over ALL active abilities of this piece (e.g. Myers has Shadow Step + Silent Slash!)
    const activeAbilities = getActiveAbilities(piece.type);
    for (const abDef of activeAbilities) {
      const ab = getAbilityAvailability(state, piece, abDef.id);
      if (!ab.canUse) continue;

      if (ab.isSelfCast) {
        // David Sandevistan
        const advance = team === 'black' ? piece.pos.row : 7 - piece.pos.row;
        const canCaptureNow = moves.some((m) => m.isAttack);
        const isLeadPawn =
          advance >= 3 || (advance >= 1 && (piece.pos.col === 3 || piece.pos.col === 4));
        if (canCaptureNow || isLeadPawn) {
          actions.push({ type: 'USE_ABILITY', pieceId: piece.id, abilityId: abDef.id });
        }
      } else if (abDef.id === 'obsidian_block') {
        const existingOwn = state.obstacles.filter((o) => o.owner === team).length;
        if (existingOwn >= 1) continue;

        const ownKing = state.pieces.find((p) => p.team === team && p.type === 'king');
        const kingThreatenedNearby =
          ownKing && enemies.some((e) => chebyshevDist(e.pos, ownKing.pos) <= 4);

        const scored = ab.targets
          .map((t) => {
            let prio = 0;
            if (ownKing && kingThreatenedNearby && chebyshevDist(t, ownKing.pos) === 1) prio += 32;
            if (t.row >= 2 && t.row <= 5 && t.col >= 2 && t.col <= 5) prio += 16;
            for (const e of enemies) {
              if (
                (e.type === 'queen' || e.type === 'rook' || e.type === 'bishop') &&
                chebyshevDist(t, e.pos) <= 2
              ) {
                prio += 24;
              }
            }
            return { t, prio };
          })
          .filter((x) => x.prio >= 16)
          .sort((a, b) => b.prio - a.prio)
          .slice(0, 3);

        for (const { t } of scored) {
          actions.push({ type: 'USE_ABILITY', pieceId: piece.id, abilityId: abDef.id, target: t });
        }
      } else if (abDef.id === 'shadow_step') {
        // Michael Myers Shadow Step: evaluate top 5 smartest escape / repositioning squares
        const nearestEnemyDist = (pos: { row: number; col: number }) =>
          enemies.length === 0
            ? 8
            : Math.min(...enemies.map((e) => manhattanDist(pos, e.pos)));

        const ownBackRow = team === 'black' ? 0 : 7;
        const enemiesNearKing = enemies.some((e) => chebyshevDist(e.pos, piece.pos) <= 3);

        // Only consider Shadow Step when threatened, enemies are close, or escaping/repositioning meaningfully
        if (!kingInDanger && !enemiesNearKing && state.turnNumber < 5) {
          continue;
        }

        const scored = ab.targets
          .map((t) => {
            let prio = nearestEnemyDist(t) * 8;
            // Prefer moving away from edge threats or retreating to safer back-rank shelter when under check
            if (kingInDanger) {
              prio += Math.max(0, 4 - Math.abs(t.row - ownBackRow)) * 5;
            }
            if (chebyshevDist(piece.pos, t) === 2) {
              prio += 6; // prefer true 2-tile blink over normal 1-tile step
            }
            return { t, prio };
          })
          .sort((a, b) => b.prio - a.prio)
          .slice(0, 5);

        for (const { t } of scored) {
          actions.push({ type: 'USE_ABILITY', pieceId: piece.id, abilityId: abDef.id, target: t });
        }
      } else {
        // heat_vision, silent_slash, get_over_here, force_choke
        for (const t of ab.targets) {
          actions.push({ type: 'USE_ABILITY', pieceId: piece.id, abilityId: abDef.id, target: t });
        }
      }
    }
  }

  return actions;
}

function evaluateSandevistanContinuation(
  state: GameState,
  aiTeam: Team,
  depthLeft: number
): number {
  if (state.winner === aiTeam) return 100000;
  if (state.winner && state.winner !== aiTeam) return -100000;
  if (state.activeTeam !== aiTeam || !state.lockedPieceId || depthLeft <= 0) {
    return evaluateAfterOpponentReply(state, aiTeam);
  }

  const david = state.pieces.find((p) => p.id === state.lockedPieceId);
  if (!david) return evaluateAfterOpponentReply(state, aiTeam);

  const moves = getLegalMoves(state, david);
  if (moves.length === 0) {
    const ended = applyGameAction(state, { type: 'END_TURN' });
    return evaluateAfterOpponentReply(ended.state, aiTeam);
  }

  let best = -Infinity;
  for (const m of moves) {
    const res = applyGameAction(state, { type: 'MOVE_PIECE', pieceId: david.id, to: m.to });
    if (!res.valid) continue;
    if (res.state.winner === aiTeam) return 100000;

    const val =
      res.state.activeTeam === aiTeam && res.state.lockedPieceId
        ? evaluateSandevistanContinuation(res.state, aiTeam, depthLeft - 1)
        : evaluateAfterOpponentReply(res.state, aiTeam);

    if (val > best) best = val;
  }

  return best === -Infinity ? evaluateAfterOpponentReply(state, aiTeam) : best;
}

function evaluateAbilityActionBonus(
  prevState: GameState,
  nextState: GameState,
  action: GameAction,
  aiTeam: Team
): number {
  if (action.type !== 'USE_ABILITY') return 0;
  const piece = prevState.pieces.find((p) => p.id === action.pieceId);
  if (!piece) return 0;

  // Michael Myers "Shadow Step": huge reward for escaping check safely, slight caution if completely safe
  if (action.abilityId === 'shadow_step') {
    const wasThreatened = isKingThreatened(prevState, aiTeam);
    const stillThreatened = isKingThreatened(nextState, aiTeam);
    if (wasThreatened && !stillThreatened) return 135;
    if (!wasThreatened && !stillThreatened) {
      // Useful tactical blink when enemy pieces are closing in on Myers
      const enemiesNearby = prevState.pieces.some(
        (e) => e.team !== aiTeam && chebyshevDist(e.pos, piece.pos) <= 2
      );
      return enemiesNearby ? 32 : -12;
    }
    return -35;
  }

  // Michael Myers "Silent Slash": prefer slashing safely without moving King onto dangerous tile
  if (action.abilityId === 'silent_slash') {
    return 28;
  }

  // Scorpion "Get Over Here"
  if (action.abilityId === 'get_over_here' && action.target) {
    const victim = getPieceAt(prevState, action.target);
    if (!victim) return 0;
    const victimDef = CHARACTER_CATALOG[victim.type];
    const pulled = nextState.pieces.find((p) => p.id === victim.id);
    if (!pulled) return 0;

    let bonus = 52 + Math.min(110, victimDef.aiValue * 0.16);
    const friendlyThreat = nextState.pieces.some(
      (ally) =>
        ally.team === aiTeam &&
        ally.id !== piece.id &&
        ally.frozenTurns === 0 &&
        computeRawMoves(nextState, ally).some(
          (m) => m.isAttack && m.to.row === pulled.pos.row && m.to.col === pulled.pos.col
        )
    );
    if (friendlyThreat) bonus += 65;
    return bonus;
  }

  // Steve "Obsidian Block"
  if (action.abilityId === 'obsidian_block' && action.target) {
    const ownKing = prevState.pieces.find((p) => p.team === aiTeam && p.type === 'king');
    const enemies = prevState.pieces.filter((p) => p.team !== aiTeam);
    const kingUnderPressure =
      ownKing && enemies.some((e) => chebyshevDist(e.pos, ownKing.pos) <= 4);

    let bonus = 8;
    if (ownKing && kingUnderPressure && chebyshevDist(action.target, ownKing.pos) === 1) {
      bonus += 24;
    }
    if (
      action.target.row >= 2 &&
      action.target.row <= 5 &&
      action.target.col >= 2 &&
      action.target.col <= 5
    ) {
      bonus += 12;
    }
    const blocksSlider = enemies.some(
      (e) =>
        (e.type === 'queen' || e.type === 'rook' || e.type === 'bishop') &&
        chebyshevDist(action.target!, e.pos) <= 2
    );
    if (blocksSlider) bonus += 20;
    return bonus;
  }

  if (action.abilityId === 'sandevistan') {
    return 4;
  }

  return 0;
}

function evaluateAfterOpponentReply(state: GameState, aiTeam: Team): number {
  if (state.winner === aiTeam) return 100000;
  if (state.winner && state.winner !== aiTeam) return -100000;

  const oppTeam: Team = aiTeam === 'white' ? 'black' : 'white';
  const oppPieces = state.pieces.filter((p) => p.team === oppTeam && p.frozenTurns === 0);

  let worstForAi = evaluateBoard(state, aiTeam);

  for (const p of oppPieces) {
    const moves = getLegalMoves(state, p);
    for (const m of moves) {
      if (!m.isAttack) continue;
      const res = applyGameAction(state, { type: 'MOVE_PIECE', pieceId: p.id, to: m.to });
      if (!res.valid) continue;
      if (res.state.winner === oppTeam) return -90000;
      const val = evaluateBoard(res.state, aiTeam);
      if (val < worstForAi) worstForAi = val;
    }

    // Account for opponent's Superman Laser, Vader Force Choke, and Myers Silent Slash
    const threatAbilities =
      p.type === 'queen'
        ? (['heat_vision'] as const)
        : p.type === 'bishop'
          ? (['force_choke'] as const)
          : p.type === 'king'
            ? (['silent_slash'] as const)
            : ([] as const);

    for (const abId of threatAbilities) {
      const ab = getAbilityAvailability(state, p, abId);
      if (!ab.canUse) continue;
      for (const t of ab.targets) {
        const targetPiece = getPieceAt(state, t);
        if (!targetPiece || targetPiece.team !== aiTeam) continue;
        const res = applyGameAction(state, {
          type: 'USE_ABILITY',
          pieceId: p.id,
          abilityId: abId,
          target: t,
        });
        if (!res.valid) continue;
        if (res.state.winner === oppTeam) return -90000;
        const val = evaluateBoard(res.state, aiTeam);
        if (val < worstForAi) worstForAi = val;
      }
    }
  }

  return worstForAi;
}

function evaluateBoard(state: GameState, perspective: Team): number {
  if (state.winner === perspective) return 100000;
  if (state.winner && state.winner !== perspective) return -100000;

  const enemyKing = state.pieces.find((p) => p.team !== perspective && p.type === 'king');
  const ownKing = state.pieces.find((p) => p.team === perspective && p.type === 'king');

  let score = 0;
  for (const p of state.pieces) {
    const def = CHARACTER_CATALOG[p.type];
    const sign = p.team === perspective ? 1 : -1;

    let val = def.aiValue;

    if (p.type === 'king' && !p.passiveUsed) {
      val += 360;
    }

    if (p.frozenTurns > 0) {
      val -= def.aiValue * 0.35;
    }

    const centerBonus =
      (3.5 - Math.abs(p.pos.col - 3.5)) * 7 + (3.5 - Math.abs(p.pos.row - 3.5)) * 6;
    val += centerBonus;

    if (p.type === 'pawn') {
      const advance = p.team === 'black' ? p.pos.row : 7 - p.pos.row;
      val += advance * 16;
    }

    const targetKing: Piece | undefined = p.team === perspective ? enemyKing : ownKing;
    if (targetKing && p.type !== 'king') {
      const dist = manhattanDist(p.pos, targetKing.pos);
      if (dist <= 4) {
        val += (5 - dist) * 7;
      }
    }

    // Small bonus for ready active abilities
    for (const ab of getActiveAbilities(p.type)) {
      if (getAbilityCooldown(p, ab.id) === 0) {
        val += 4;
      }
    }

    score += sign * val;
  }

  for (const obs of state.obstacles) {
    const sign = obs.owner === perspective ? 1 : -1;
    score += sign * 6;
  }

  return score;
}

function actionHash(action: GameAction): number {
  if (action.type === 'END_TURN') return 7;
  if (action.type === 'MOVE_PIECE') {
    return action.to.row * 31 + action.to.col * 17 + action.pieceId.length * 13;
  }
  const t = action.target;
  return (
    (t ? t.row * 29 + t.col * 19 : 53) +
    action.pieceId.length * 11 +
    action.abilityId.length * 7
  );
}

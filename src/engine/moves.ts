import {
  ALL_EIGHT_DIRS,
  DIAG_DIRS,
  KNIGHT_DELTAS,
  ORTHO_DIRS,
  getMinionAt,
  getObstacleAt,
  getPieceAt,
  inBounds,
  isBossAt,
  samePos,
} from './board';
import { GameState, MoveOption, Piece, Pos, Team } from './types';

/**
 * Computes legal movement/attack squares for a piece in both Crossover Chess and Boss Raid.
 */
export function getLegalMoves(state: GameState, piece: Piece): MoveOption[] {
  if (state.winner) return [];
  if (piece.frozenTurns > 0) return [];
  if (piece.team !== state.activeTeam) return [];

  // If David's Sandevistan is currently locked in progress, only David can act
  if (state.lockedPieceId && state.lockedPieceId !== piece.id) {
    return [];
  }

  // In Boss Raid, check per-hero action limit & AP (unless David has a free Sandevistan move)
  if (state.mode === 'boss_raid') {
    const hasFreeSandevistan = piece.sandevistanActive && piece.sandevistanMovesLeft > 0;
    if (piece.hasActedThisTurn && !hasFreeSandevistan) return [];
    if (state.actionPoints <= 0 && !hasFreeSandevistan) return [];
  }

  return computeRawMoves(state, piece);
}

/**
 * Pure geometric move computation without turn/AP checks (used for threat/check detection too).
 */
export function computeRawMoves(state: GameState, piece: Piece): MoveOption[] {
  const moves: MoveOption[] = [];
  const isBossMode = state.mode === 'boss_raid';

  const tryAddTarget = (target: Pos, allowMoveEmpty = true, allowAttack = true): 'continue' | 'stop' => {
    if (!inBounds(target)) return 'stop';

    // Obsidian blocks stop movement completely
    if (getObstacleAt(state, target)) return 'stop';

    // Boss hitbox cell (Boss Raid)
    if (isBossMode && isBossAt(state.boss, target)) {
      if (allowAttack) {
        moves.push({ to: target, isAttack: true, targetKind: 'boss' });
      }
      return 'stop';
    }

    // Minion cell (Boss Raid)
    if (isBossMode && getMinionAt(state, target)) {
      if (allowAttack) {
        moves.push({ to: target, isAttack: true, targetKind: 'minion' });
      }
      return 'stop';
    }

    // Piece cell
    const occupant = getPieceAt(state, target);
    if (occupant) {
      if (occupant.team !== piece.team && allowAttack) {
        moves.push({ to: target, isAttack: true, targetKind: 'piece' });
      }
      return 'stop';
    }

    if (allowMoveEmpty) {
      moves.push({ to: target, isAttack: false });
    }
    return 'continue';
  };

  switch (piece.type) {
    case 'pawn': {
      if (isBossMode) {
        // In Boss Raid, David Martinez can step 1 square orthogonally (to dodge telegraphs anywhere)
        // and attack adjacent Boss/Minion orthogonally or diagonally forward.
        for (const d of ORTHO_DIRS) {
          const next = { row: piece.pos.row + d.row, col: piece.pos.col + d.col };
          tryAddTarget(next, true, true);
        }
        // Plus diagonal-forward melee strikes against Boss or Minions
        const diagFwd: Pos[] = [
          { row: piece.pos.row - 1, col: piece.pos.col - 1 },
          { row: piece.pos.row - 1, col: piece.pos.col + 1 },
        ];
        for (const df of diagFwd) {
          if (inBounds(df) && (isBossAt(state.boss, df) || getMinionAt(state, df))) {
            if (!moves.some((m) => samePos(m.to, df))) {
              tryAddTarget(df, false, true);
            }
          }
        }
      } else {
        // Classic Chess pawn movement
        const dir = piece.team === 'white' ? -1 : 1;
        const startRow = piece.team === 'white' ? 6 : 1;

        const oneStep = { row: piece.pos.row + dir, col: piece.pos.col };
        if (
          inBounds(oneStep) &&
          !getObstacleAt(state, oneStep) &&
          !getPieceAt(state, oneStep)
        ) {
          moves.push({ to: oneStep, isAttack: false });

          const twoStep = { row: piece.pos.row + dir * 2, col: piece.pos.col };
          if (
            piece.pos.row === startRow &&
            inBounds(twoStep) &&
            !getObstacleAt(state, twoStep) &&
            !getPieceAt(state, twoStep)
          ) {
            moves.push({ to: twoStep, isAttack: false });
          }
        }

        // Diagonal captures
        for (const dc of [-1, 1]) {
          const cap = { row: piece.pos.row + dir, col: piece.pos.col + dc };
          if (inBounds(cap) && !getObstacleAt(state, cap)) {
            const occ = getPieceAt(state, cap);
            if (occ && occ.team !== piece.team) {
              moves.push({ to: cap, isAttack: true, targetKind: 'piece' });
            }
          }
        }
      }
      break;
    }

    case 'knight': {
      for (const d of KNIGHT_DELTAS) {
        tryAddTarget({ row: piece.pos.row + d.row, col: piece.pos.col + d.col });
      }
      break;
    }

    case 'king': {
      for (const d of ALL_EIGHT_DIRS) {
        tryAddTarget({ row: piece.pos.row + d.row, col: piece.pos.col + d.col });
      }
      break;
    }

    case 'rook': {
      for (const d of ORTHO_DIRS) {
        for (let step = 1; step < 8; step++) {
          const res = tryAddTarget({
            row: piece.pos.row + d.row * step,
            col: piece.pos.col + d.col * step,
          });
          if (res === 'stop') break;
        }
      }
      break;
    }

    case 'bishop': {
      for (const d of DIAG_DIRS) {
        for (let step = 1; step < 8; step++) {
          const res = tryAddTarget({
            row: piece.pos.row + d.row * step,
            col: piece.pos.col + d.col * step,
          });
          if (res === 'stop') break;
        }
      }
      break;
    }

    case 'queen': {
      for (const d of ALL_EIGHT_DIRS) {
        for (let step = 1; step < 8; step++) {
          const res = tryAddTarget({
            row: piece.pos.row + d.row * step,
            col: piece.pos.col + d.col * step,
          });
          if (res === 'stop') break;
        }
      }
      break;
    }
  }

  return moves;
}

/**
 * Checks whether the given team's King is currently threatened by any opposing unfrozen piece.
 * Used for the arcade "ШАХ!" warning indicator in Crossover Chess.
 */
export function isKingThreatened(state: GameState, kingTeam: Team): boolean {
  if (state.mode === 'boss_raid') return false;
  const king = state.pieces.find((p) => p.team === kingTeam && p.type === 'king');
  if (!king) return false;

  const enemyTeam: Team = kingTeam === 'white' ? 'black' : 'white';
  for (const enemy of state.pieces) {
    if (enemy.team !== enemyTeam || enemy.frozenTurns > 0) continue;
    const enemyMoves = computeRawMoves(state, enemy);
    if (enemyMoves.some((m) => m.isAttack && samePos(m.to, king.pos))) {
      return true;
    }
  }
  return false;
}

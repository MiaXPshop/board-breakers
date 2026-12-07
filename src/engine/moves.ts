import {
  ALL_EIGHT_DIRS,
  DIAG_DIRS,
  EXTENDED_KNIGHT_DELTAS,
  KNIGHT_DELTAS,
  ORTHO_DIRS,
  getBoardSize,
  getBossAllyAt,
  getMinionAt,
  getObstacleAt,
  getPieceAt,
  hasZoneKindAt,
  inBounds,
  isBossAt,
  samePos,
} from './board';
import { isKingUnit, resolvePieceUnitId } from './factions';
import { applyStatusMoveConstraints, computeMadnessRawMoves } from './factions/madnessLogic';
import { computeTf2RawMoves } from './factions/tf2Logic';
import { GameState, MoveOption, Piece, Pos, Team } from './types';

/**
 * Computes legal movement/attack squares for a piece across Crossover, TF2, Madness, and Boss Raid.
 */
export function getLegalMoves(state: GameState, piece: Piece): MoveOption[] {
  if (state.winner) return [];
  if (piece.isPlayerAlly) return [];
  if (piece.frozenTurns > 0 || (piece.stunnedTurns ?? 0) > 0) return [];
  if ((piece.reloadTurns ?? 0) > 0) return [];
  if (piece.webbedStage === 1) return [];
  if (piece.team !== state.activeTeam) return [];

  // If Sandevistan / Fury / Holiday multi-move is locked in progress, only that piece can act
  if (state.lockedPieceId && state.lockedPieceId !== piece.id) {
    return [];
  }

  // In Boss Raid, check per-hero action limit & AP (unless David has a free Sandevistan move)
  if (state.mode === 'boss_raid') {
    const hasFreeSandevistan = piece.sandevistanActive && piece.sandevistanMovesLeft > 0;
    if (piece.hasActedThisTurn && !hasFreeSandevistan) return [];
    if (state.actionPoints <= 0 && !hasFreeSandevistan) return [];
  }

  const raw = computeRawMoves(state, piece);
  if (state.mode === 'boss_raid') {
    return raw;
  }
  return applyStatusMoveConstraints(state, piece, raw);
}

/**
 * Pure geometric move computation without turn/AP checks (used for threat/check detection too).
 */
export function computeRawMoves(state: GameState, piece: Piece): MoveOption[] {
  const isBossMode = state.mode === 'boss_raid';
  const boardSize = getBoardSize(state);

  const appendCatMutationPounce = (baseMoves: MoveOption[]): MoveOption[] => {
    if (isBossMode || (piece.catMutationTurns ?? 0) <= 0) return baseMoves;
    const result = [...baseMoves];
    for (const d of ALL_EIGHT_DIRS) {
      const target = { row: piece.pos.row + d.row, col: piece.pos.col + d.col };
      if (!inBounds(target, boardSize)) continue;
      if (result.some((m) => samePos(m.to, target))) continue;
      const enemyHellfire = (state.zones ?? []).some(
        (z) => z.kind === 'hellfire' && z.owner !== piece.team && samePos(z.pos, target)
      );
      if (enemyHellfire) continue;
      const obs = getObstacleAt(state, target);
      if (obs) {
        if (obs.kind === 'turret' && obs.owner !== piece.team) {
          result.push({ to: target, isAttack: true, targetKind: 'obstacle' });
        }
        continue;
      }
      if ((state.neutrals ?? []).some((n) => samePos(n.pos, target))) {
        result.push({ to: target, isAttack: true, targetKind: 'neutral' });
        continue;
      }
      const occ = getPieceAt(state, target);
      if (occ) {
        if (occ.team !== piece.team) {
          result.push({ to: target, isAttack: true, targetKind: 'piece' });
        }
        continue;
      }
      result.push({ to: target, isAttack: false });
    }
    return result;
  };

  if (!isBossMode) {
    const tf2Moves = computeTf2RawMoves(state, piece);
    if (tf2Moves !== null) return appendCatMutationPounce(tf2Moves);

    const madnessMoves = computeMadnessRawMoves(state, piece);
    if (madnessMoves !== null) return appendCatMutationPounce(madnessMoves);
  }

  const moves: MoveOption[] = [];

  const tryAddTarget = (
    target: Pos,
    allowMoveEmpty = true,
    allowAttack = true
  ): 'continue' | 'stop' => {
    if (!inBounds(target, boardSize)) return 'stop';

    // Obsidian / Turret blocks & Wall of Flesh Scorched Lava stop movement completely
    if (hasZoneKindAt(state, target, 'scorched_lava')) {
      return 'stop';
    }
    const obs = getObstacleAt(state, target);
    if (obs) {
      if (!isBossMode && allowAttack && obs.kind === 'turret' && obs.owner !== piece.team) {
        moves.push({ to: target, isAttack: true, targetKind: 'obstacle' });
      }
      return 'stop';
    }

    // Enemy Scorpion Hellfire zone blocks enemy entry
    const enemyHellfire = (state.zones ?? []).some(
      (z) => z.kind === 'hellfire' && z.owner !== piece.team && samePos(z.pos, target)
    );
    if (enemyHellfire) return 'stop';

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

    // Neutral entities (Chickens / Corpses can be captured/cleared!)
    if (!isBossMode && (state.neutrals ?? []).some((n) => samePos(n.pos, target))) {
      if (allowAttack) {
        moves.push({ to: target, isAttack: true, targetKind: 'neutral' });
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

  // Boss Raid specialized movement/attacks for TF2 Mercenaries & Madness Combat squads
  if (isBossMode) {
    const unitId = resolvePieceUnitId(piece);
    if (unitId.startsWith('tf2_') || unitId.startsWith('mc_')) {
      switch (unitId) {
        case 'tf2_scout': {
          for (const d of ORTHO_DIRS) {
            tryAddTarget({ row: piece.pos.row + d.row, col: piece.pos.col + d.col }, true, true);
          }
          for (const dc of [-1, 1]) {
            const df = { row: piece.pos.row - 1, col: piece.pos.col + dc };
            if (
              inBounds(df, boardSize) &&
              (isBossAt(state.boss, df) || getMinionAt(state, df) || getBossAllyAt(state, df))
            ) {
              tryAddTarget(df, false, true);
            }
          }
          return moves;
        }
        case 'tf2_spy':
        case 'tf2_heavy':
        case 'mc_jebus': {
          for (const d of ALL_EIGHT_DIRS) {
            tryAddTarget({ row: piece.pos.row + d.row, col: piece.pos.col + d.col }, true, true);
          }
          return moves;
        }
        case 'tf2_engineer':
        case 'mc_tank': {
          for (const d of ORTHO_DIRS) {
            for (let step = 1; step < boardSize; step++) {
              const res = tryAddTarget(
                { row: piece.pos.row + d.row * step, col: piece.pos.col + d.col * step },
                true,
                true
              );
              if (res === 'stop') break;
            }
          }
          return moves;
        }
        case 'tf2_demoman':
        case 'mc_hank': {
          const extended =
            (unitId === 'tf2_demoman' && piece.stickyJumpReady) ||
            (unitId === 'mc_hank' && piece.adrenalineActive);
          const deltas = extended ? [...KNIGHT_DELTAS, ...EXTENDED_KNIGHT_DELTAS] : KNIGHT_DELTAS;
          for (const d of deltas) {
            tryAddTarget({ row: piece.pos.row + d.row, col: piece.pos.col + d.col }, true, true);
          }
          return moves;
        }
        case 'tf2_sniper': {
          for (const d of DIAG_DIRS) {
            for (let step = 1; step < boardSize; step++) {
              const res = tryAddTarget(
                { row: piece.pos.row + d.row * step, col: piece.pos.col + d.col * step },
                true,
                false
              );
              if (res === 'stop') break;
            }
          }
          const maxRange = piece.sniperAnchored ? boardSize - 1 : 4;
          for (const d of ORTHO_DIRS) {
            for (let step = 1; step <= maxRange; step++) {
              const p = { row: piece.pos.row + d.row * step, col: piece.pos.col + d.col * step };
              if (!inBounds(p, boardSize)) break;
              if (getObstacleAt(state, p)) break;
              const bossAlly = getBossAllyAt(state, p);
              if (bossAlly) {
                if (step >= 2) moves.push({ to: p, isAttack: true, targetKind: 'piece' });
                break;
              }
              if (getPieceAt(state, p)) break;
              if (isBossAt(state.boss, p)) {
                if (step >= 2) moves.push({ to: p, isAttack: true, targetKind: 'boss' });
                break;
              }
              if (getMinionAt(state, p)) {
                if (step >= 2) moves.push({ to: p, isAttack: true, targetKind: 'minion' });
                break;
              }
            }
          }
          return moves;
        }
        case 'mc_sanford': {
          for (const d of DIAG_DIRS) {
            for (let step = 1; step < boardSize; step++) {
              const res = tryAddTarget(
                { row: piece.pos.row + d.row * step, col: piece.pos.col + d.col * step },
                true,
                false
              );
              if (res === 'stop') break;
            }
          }
          for (const d of ORTHO_DIRS) {
            for (let step = 1; step <= 3; step++) {
              const p = { row: piece.pos.row + d.row * step, col: piece.pos.col + d.col * step };
              if (!inBounds(p, boardSize)) break;
              if (getObstacleAt(state, p)) break;
              const bossAlly = getBossAllyAt(state, p);
              if (bossAlly) {
                moves.push({ to: p, isAttack: true, targetKind: 'piece' });
                break;
              }
              if (getPieceAt(state, p)) break;
              if (isBossAt(state.boss, p)) {
                moves.push({ to: p, isAttack: true, targetKind: 'boss' });
                break;
              }
              if (getMinionAt(state, p)) {
                moves.push({ to: p, isAttack: true, targetKind: 'minion' });
                break;
              }
            }
          }
          return moves;
        }
        case 'tf2_medic': {
          for (const d of ALL_EIGHT_DIRS) {
            for (let step = 1; step < boardSize; step++) {
              const res = tryAddTarget(
                { row: piece.pos.row + d.row * step, col: piece.pos.col + d.col * step },
                true,
                false
              );
              if (res === 'stop') break;
            }
          }
          return moves;
        }
        case 'mc_deimos': {
          for (const d of ALL_EIGHT_DIRS) {
            for (let step = 1; step < boardSize; step++) {
              const res = tryAddTarget(
                { row: piece.pos.row + d.row * step, col: piece.pos.col + d.col * step },
                true,
                true
              );
              if (res === 'stop') break;
            }
          }
          return moves;
        }
        case 'mc_grunt':
        case 'mc_grunt_bat': {
          const step1 = { row: piece.pos.row - 1, col: piece.pos.col };
          const r1 = tryAddTarget(step1, true, true);
          if (r1 === 'continue') {
            tryAddTarget({ row: piece.pos.row - 2, col: piece.pos.col }, true, false);
          }
          for (const d of [
            { row: 1, col: 0 },
            { row: 0, col: -1 },
            { row: 0, col: 1 },
          ]) {
            tryAddTarget({ row: piece.pos.row + d.row, col: piece.pos.col + d.col }, true, true);
          }
          for (const dc of [-1, 1]) {
            const df = { row: piece.pos.row - 1, col: piece.pos.col + dc };
            if (
              inBounds(df, boardSize) &&
              (isBossAt(state.boss, df) || getMinionAt(state, df) || getBossAllyAt(state, df))
            ) {
              tryAddTarget(df, false, true);
            }
          }
          return moves;
        }
      }
    }
  }

  switch (piece.type) {
    case 'pawn': {
      if (isBossMode) {
        for (const d of ORTHO_DIRS) {
          const next = { row: piece.pos.row + d.row, col: piece.pos.col + d.col };
          tryAddTarget(next, true, true);
        }
        const diagFwd: Pos[] = [
          { row: piece.pos.row - 1, col: piece.pos.col - 1 },
          { row: piece.pos.row - 1, col: piece.pos.col + 1 },
        ];
        for (const df of diagFwd) {
          if (
            inBounds(df, boardSize) &&
            (isBossAt(state.boss, df) || getMinionAt(state, df) || getBossAllyAt(state, df))
          ) {
            if (!moves.some((m) => samePos(m.to, df))) {
              tryAddTarget(df, false, true);
            }
          }
        }
      } else {
        const dir = piece.team === 'white' ? -1 : 1;
        const startRow = piece.team === 'white' ? boardSize - 2 : 1;

        const oneStep = { row: piece.pos.row + dir, col: piece.pos.col };
        const enemyHellfire1 = (state.zones ?? []).some(
          (z) => z.kind === 'hellfire' && z.owner !== piece.team && samePos(z.pos, oneStep)
        );
        if (
          inBounds(oneStep, boardSize) &&
          !enemyHellfire1 &&
          !getObstacleAt(state, oneStep) &&
          !getPieceAt(state, oneStep) &&
          !(state.neutrals ?? []).some((n) => samePos(n.pos, oneStep))
        ) {
          moves.push({ to: oneStep, isAttack: false });

          const twoStep = { row: piece.pos.row + dir * 2, col: piece.pos.col };
          const enemyHellfire2 = (state.zones ?? []).some(
            (z) => z.kind === 'hellfire' && z.owner !== piece.team && samePos(z.pos, twoStep)
          );
          if (
            piece.pos.row === startRow &&
            inBounds(twoStep, boardSize) &&
            !enemyHellfire2 &&
            !getObstacleAt(state, twoStep) &&
            !getPieceAt(state, twoStep) &&
            !(state.neutrals ?? []).some((n) => samePos(n.pos, twoStep))
          ) {
            moves.push({ to: twoStep, isAttack: false });
          }
        } else if (resolvePieceUnitId(piece) === 'av_antman') {
          // Ant-Man Quantum Shrink: can slip through a friendly piece directly ahead onto the free square beyond!
          const blocker = getPieceAt(state, oneStep);
          const twoStep = { row: piece.pos.row + dir * 2, col: piece.pos.col };
          const enemyHellfire2 = (state.zones ?? []).some(
            (z) => z.kind === 'hellfire' && z.owner !== piece.team && samePos(z.pos, twoStep)
          );
          if (
            blocker &&
            blocker.team === piece.team &&
            inBounds(twoStep, boardSize) &&
            !enemyHellfire2 &&
            !hasZoneKindAt(state, twoStep, 'scorched_lava') &&
            !getObstacleAt(state, twoStep) &&
            !getPieceAt(state, twoStep) &&
            !(state.neutrals ?? []).some((n) => samePos(n.pos, twoStep))
          ) {
            moves.push({ to: twoStep, isAttack: false });
          }
        }

        for (const dc of [-1, 1]) {
          const cap = { row: piece.pos.row + dir, col: piece.pos.col + dc };
          if (inBounds(cap, boardSize)) {
            const obs = getObstacleAt(state, cap);
            if (obs) {
              if (obs.kind === 'turret' && obs.owner !== piece.team) {
                moves.push({ to: cap, isAttack: true, targetKind: 'obstacle' });
              }
              continue;
            }
            const occ = getPieceAt(state, cap);
            if (occ && occ.team !== piece.team) {
              moves.push({ to: cap, isAttack: true, targetKind: 'piece' });
            } else if ((state.neutrals ?? []).some((n) => samePos(n.pos, cap))) {
              moves.push({ to: cap, isAttack: true, targetKind: 'neutral' });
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
        for (let step = 1; step < boardSize; step++) {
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
        for (let step = 1; step < boardSize; step++) {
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
        for (let step = 1; step < boardSize; step++) {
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

  return appendCatMutationPounce(moves);
}

/**
 * Checks whether the given team's King is currently threatened by any opposing unfrozen piece.
 */
export function isKingThreatened(state: GameState, kingTeam: Team): boolean {
  if (state.mode === 'boss_raid') return false;
  const king = state.pieces.find((p) => p.team === kingTeam && isKingUnit(p));
  if (!king) return false;

  const enemyTeam: Team = kingTeam === 'white' ? 'black' : 'white';
  for (const enemy of state.pieces) {
    if (enemy.team !== enemyTeam || enemy.frozenTurns > 0 || (enemy.stunnedTurns ?? 0) > 0) continue;
    const enemyMoves = computeRawMoves(state, enemy);
    if (enemyMoves.some((m) => m.isAttack && samePos(m.to, king.pos))) {
      return true;
    }
  }
  return false;
}

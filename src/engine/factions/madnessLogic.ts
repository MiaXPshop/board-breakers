import {
  ALL_EIGHT_DIRS,
  DIAG_DIRS,
  EXTENDED_KNIGHT_DELTAS,
  KNIGHT_DELTAS,
  ORTHO_DIRS,
  addLog,
  chebyshevDist,
  findMyersEscapeSquare,
  formatCoord,
  getBoardSize,
  getBossAllyAt,
  getMinionAt,
  getObstacleAt,
  getPieceAt,
  inBounds,
  isBossAt,
  isCellFree,
  nextUid,
  pickRandom,
  samePos,
} from '../board';
import { getPieceDef } from '../characters';
import {
  damageBoss,
  damageBossAlly,
  damageMinion,
  eliminateChessPiece,
  isImmuneToKnockback,
  isImmuneToSlowAndTraps,
  tryBlockControlWithKrypton,
} from '../combat';
import {
  AbilityDefinition,
  UNIT_CATALOG,
  createUnitPiece,
  isKingUnit,
  resolvePieceUnitId,
} from './index';
import { GameEvent, GameState, MoveOption, NeutralEntity, Piece, Pos, Team } from '../types';

/**
 * Computes raw movement/attack options for Madness Combat units (base + specials).
 * Returns `null` if piece is not a Madness Combat unit.
 */
export function computeMadnessRawMoves(state: GameState, piece: Piece): MoveOption[] | null {
  const unitId = resolvePieceUnitId(piece);
  if (!unitId.startsWith('mc_')) return null;

  const boardSize = getBoardSize(state);
  const forwardDir = piece.team === 'white' ? -1 : 1;
  const moves: MoveOption[] = [];

  const isEnemyHellfire = (pos: Pos) =>
    (state.zones ?? []).some((z) => z.kind === 'hellfire' && z.owner !== piece.team && samePos(z.pos, pos));

  const tryCell = (
    pos: Pos,
    allowEmpty: boolean,
    allowAttack: boolean
  ): 'continue' | 'stop' => {
    if (!inBounds(pos, boardSize)) return 'stop';
    if (isEnemyHellfire(pos)) return 'stop';
    const obs = getObstacleAt(state, pos);
    if (obs) {
      if (allowAttack && obs.kind === 'turret' && obs.owner !== piece.team) {
        moves.push({ to: pos, isAttack: true, targetKind: 'obstacle' });
      }
      return 'stop';
    }
    const occ = getPieceAt(state, pos);
    if (occ) {
      if (occ.team !== piece.team && allowAttack) {
        moves.push({ to: pos, isAttack: true, targetKind: 'piece' });
      }
      return 'stop';
    }
    if (allowEmpty) {
      moves.push({ to: pos, isAttack: false });
    }
    return 'continue';
  };

  switch (unitId) {
    case 'mc_grunt':
    case 'mc_grunt_bat': {
      const promoRow = piece.team === 'white' ? 0 : boardSize - 1;
      const step1 = { row: piece.pos.row + forwardDir, col: piece.pos.col };
      if (inBounds(step1, boardSize) && !isEnemyHellfire(step1)) {
        const obs1 = getObstacleAt(state, step1);
        const occ1 = getPieceAt(state, step1);
        if (obs1 && obs1.kind === 'turret' && obs1.owner !== piece.team) {
          moves.push({ to: step1, isAttack: true, targetKind: 'obstacle' });
        } else if (occ1) {
          // Grunt attacks STRAIGHT FORWARD!
          if (occ1.team !== piece.team) {
            moves.push({
              to: step1,
              isAttack: true,
              targetKind: 'piece',
              requiresPromotionChoice: unitId === 'mc_grunt' && step1.row === promoRow,
            });
          }
        } else if (!obs1) {
          moves.push({
            to: step1,
            isAttack: false,
            requiresPromotionChoice: unitId === 'mc_grunt' && step1.row === promoRow,
          });
          // 2 steps straight forward if free!
          const step2 = { row: piece.pos.row + forwardDir * 2, col: piece.pos.col };
          if (
            inBounds(step2, boardSize) &&
            !isEnemyHellfire(step2) &&
            !getObstacleAt(state, step2) &&
            !getPieceAt(state, step2)
          ) {
            moves.push({
              to: step2,
              isAttack: false,
              requiresPromotionChoice: unitId === 'mc_grunt' && step2.row === promoRow,
            });
          }
        }
      }

      // Promoted Grunt with Bat ALSO attacks diagonally forward!
      if (unitId === 'mc_grunt_bat') {
        for (const dc of [-1, 1]) {
          const diag = { row: piece.pos.row + forwardDir, col: piece.pos.col + dc };
          tryCell(diag, false, true);
        }
      }
      return moves;
    }

    case 'mc_tank': {
      // Straight line any distance, NO backward move; rams first enemy on path
      for (const d of ORTHO_DIRS) {
        if (d.row === -forwardDir) continue;
        for (let step = 1; step < boardSize; step++) {
          const res = tryCell(
            { row: piece.pos.row + d.row * step, col: piece.pos.col + d.col * step },
            true,
            true
          );
          if (res === 'stop') break;
        }
      }
      return moves;
    }

    case 'mc_hank': {
      // Knight L-jump (jumps over up to 2 pieces); Adrenaline adds +1 range (3x1)!
      const deltas = piece.adrenalineActive
        ? [...KNIGHT_DELTAS, ...EXTENDED_KNIGHT_DELTAS]
        : KNIGHT_DELTAS;
      for (const d of deltas) {
        tryCell({ row: piece.pos.row + d.row, col: piece.pos.col + d.col }, true, true);
      }
      return moves;
    }

    case 'mc_sanford': {
      // Moves diagonally (empty squares only) + attacks orthogonally at EXACTLY dist 2 (harpoon, not adjacent!)
      for (const d of DIAG_DIRS) {
        for (let step = 1; step < boardSize; step++) {
          const res = tryCell(
            { row: piece.pos.row + d.row * step, col: piece.pos.col + d.col * step },
            true,
            false
          );
          if (res === 'stop') break;
        }
      }
      for (const d of ORTHO_DIRS) {
        const mid = { row: piece.pos.row + d.row, col: piece.pos.col + d.col };
        const dst = { row: piece.pos.row + d.row * 2, col: piece.pos.col + d.col * 2 };
        if (!inBounds(dst, boardSize)) continue;
        if (getObstacleAt(state, mid) || getPieceAt(state, mid)) continue;
        tryCell(dst, false, true);
      }
      return moves;
    }

    case 'mc_deimos': {
      // Queen movement, CANNOT capture adjacent (step === 1)!
      for (const d of ALL_EIGHT_DIRS) {
        for (let step = 1; step < boardSize; step++) {
          const res = tryCell(
            { row: piece.pos.row + d.row * step, col: piece.pos.col + d.col * step },
            true,
            step >= 2
          );
          if (res === 'stop') break;
        }
      }
      return moves;
    }

    case 'mc_jebus': {
      // King 1-step, CANNOT step onto a cell adjacent to any enemy Hank!
      const enemyHanks = state.pieces.filter(
        (p) => p.team !== piece.team && resolvePieceUnitId(p) === 'mc_hank'
      );
      for (const d of ALL_EIGHT_DIRS) {
        const pos = { row: piece.pos.row + d.row, col: piece.pos.col + d.col };
        const nextToHank = enemyHanks.some((h) => chebyshevDist(pos, h.pos) <= 1);
        if (nextToHank) continue;
        tryCell(pos, true, true);
      }
      return moves;
    }

    case 'mc_tricky': {
      const phase = piece.trickyPhase ?? 'clown';
      if (phase === 'clown') {
        // Clown: moves 1-2 in 8 dirs on empty squares ONLY (no captures)
        for (const d of ALL_EIGHT_DIRS) {
          for (let step = 1; step <= 2; step++) {
            const res = tryCell(
              { row: piece.pos.row + d.row * step, col: piece.pos.col + d.col * step },
              true,
              false
            );
            if (res === 'stop') break;
          }
        }
      } else {
        // Demon: does NOT move to empty squares; attacks like Queen up to distance 2!
        for (const d of ALL_EIGHT_DIRS) {
          for (let step = 1; step <= 2; step++) {
            const pos = { row: piece.pos.row + d.row * step, col: piece.pos.col + d.col * step };
            if (!inBounds(pos, boardSize)) break;
            const obs = getObstacleAt(state, pos);
            if (obs) {
              if (obs.kind === 'turret' && obs.owner !== piece.team) {
                moves.push({ to: pos, isAttack: true, targetKind: 'obstacle' });
              }
              break;
            }
            const occ = getPieceAt(state, pos);
            if (occ) {
              if (occ.team !== piece.team) {
                moves.push({ to: pos, isAttack: true, targetKind: 'piece' });
              }
              break;
            }
          }
        }
      }
      return moves;
    }

    case 'mc_auditor':
    case 'mc_spider':
    case 'mc_spark': {
      // Utility specials: move 1-2 squares in 8 dirs (no normal capture)
      for (const d of ALL_EIGHT_DIRS) {
        for (let step = 1; step <= 2; step++) {
          const res = tryCell(
            { row: piece.pos.row + d.row * step, col: piece.pos.col + d.col * step },
            true,
            false
          );
          if (res === 'stop') break;
        }
      }
      return moves;
    }

    case 'mc_phobos': {
      // Diagonal slider (moves + captures)
      for (const d of DIAG_DIRS) {
        for (let step = 1; step < boardSize; step++) {
          const res = tryCell(
            { row: piece.pos.row + d.row * step, col: piece.pos.col + d.col * step },
            true,
            true
          );
          if (res === 'stop') break;
        }
      }
      return moves;
    }

    case 'mc_gol3m': {
      // Moves 1 square straight forward
      tryCell({ row: piece.pos.row + forwardDir, col: piece.pos.col }, true, true);
      return moves;
    }

    case 'mc_atp_sniper': {
      // Moves 1 square in 8 dirs (empty only — attacks via Aim + Fire!)
      for (const d of ALL_EIGHT_DIRS) {
        tryCell({ row: piece.pos.row + d.row, col: piece.pos.col + d.col }, true, false);
      }
      return moves;
    }

    case 'mc_bomber': {
      // Moves like Knight
      for (const d of KNIGHT_DELTAS) {
        tryCell({ row: piece.pos.row + d.row, col: piece.pos.col + d.col }, true, true);
      }
      return moves;
    }

    case 'mc_clown': {
      // Moves 1 square in 8 dirs (empty + capture)
      for (const d of ALL_EIGHT_DIRS) {
        tryCell({ row: piece.pos.row + d.row, col: piece.pos.col + d.col }, true, true);
      }
      return moves;
    }

    default:
      return null;
  }
}

/**
 * Applies cross-cutting Madness / Modifier movement constraints to any piece's computed moves:
 * - Phobos Hypnosis (forces exact 1-step vector, even hitting allies!)
 * - Clown-minion Aura (adjacent enemy cannot make non-attack moves)
 * - Auditor Debt Mark (cannot attack Auditor or move > dist 2 from Auditor)
 * - Spider Web stage 2 / Auditor noAttackTurns (cannot attack)
 * - Bloodstain (cannot retreat backward for 1 turn; David immune!)
 */
export function applyStatusMoveConstraints(
  state: GameState,
  piece: Piece,
  rawMoves: MoveOption[]
): MoveOption[] {
  const boardSize = getBoardSize(state);
  const forwardDir = piece.team === 'white' ? -1 : 1;

  // 1. Phobos Hypnosis overrides movement to a forced 1-step vector!
  if (piece.hypnotizedDir) {
    const forced = {
      row: piece.pos.row + piece.hypnotizedDir.row,
      col: piece.pos.col + piece.hypnotizedDir.col,
    };
    if (!inBounds(forced, boardSize) || getObstacleAt(state, forced)) {
      return [];
    }
    const occ = getPieceAt(state, forced);
    return [{ to: forced, isAttack: Boolean(occ), targetKind: occ ? 'piece' : undefined }];
  }

  let filtered = rawMoves;

  // 2. Adjacent enemy Clown-minion blocks non-attack moves
  const adjacentEnemyClown = state.pieces.some(
    (p) =>
      p.team !== piece.team &&
      resolvePieceUnitId(p) === 'mc_clown' &&
      chebyshevDist(p.pos, piece.pos) <= 1
  );
  if (adjacentEnemyClown && !isImmuneToSlowAndTraps(piece)) {
    filtered = filtered.filter((m) => m.isAttack);
  }

  // 3. Auditor Debt Mark: cannot attack marking Auditor or leave radius 2 of Auditor
  if (piece.debtMarkedBy) {
    const auditor = state.pieces.find((p) => p.id === piece.debtMarkedBy);
    if (auditor) {
      filtered = filtered.filter((m) => {
        if (samePos(m.to, auditor.pos)) return false;
        return chebyshevDist(m.to, auditor.pos) <= 2;
      });
    }
  }

  // 4. Spider Web stage 2 or Auditor converted noAttackTurns
  if ((piece.noAttackTurns ?? 0) > 0 || piece.webbedStage === 2) {
    filtered = filtered.filter((m) => !m.isAttack);
  }

  // 5. Bloodstain (Madness Rules): cannot move backward for 1 turn (David Cyber Implants immune!)
  const standingOnBlood = (state.zones ?? []).some(
    (z) => z.kind === 'blood' && samePos(z.pos, piece.pos)
  );
  if (((piece.bloodTrappedTurns ?? 0) > 0 || standingOnBlood) && !isImmuneToSlowAndTraps(piece)) {
    filtered = filtered.filter((m) => (m.to.row - piece.pos.row) * forwardDir >= 0);
  }

  return filtered;
}

export function madnessAbilityTargetProvider(
  state: GameState,
  piece: Piece,
  abilityDef: AbilityDefinition
): { handled: boolean; canUse?: boolean; reason?: string; targets?: Pos[] } {
  if (!abilityDef.id.startsWith('mc_')) return { handled: false };
  const boardSize = getBoardSize(state);
  const forwardDir = piece.team === 'white' ? -1 : 1;

  switch (abilityDef.id) {
    case 'mc_hook_jump': {
      // Sanford: jump over EXACTLY 1 piece/minion along any diagonal
      const targets: Pos[] = [];
      for (const d of DIAG_DIRS) {
        let jumped = false;
        for (let step = 1; step < boardSize; step++) {
          const p = { row: piece.pos.row + d.row * step, col: piece.pos.col + d.col * step };
          if (!inBounds(p, boardSize)) break;
          if (getObstacleAt(state, p)) break;
          const occ = getPieceAt(state, p);
          const minion = state.mode === 'boss_raid' ? getMinionAt(state, p) : undefined;
          const bossHere = state.mode === 'boss_raid' && isBossAt(state.boss, p);
          if (!jumped) {
            if (occ || minion) {
              jumped = true;
            } else if (bossHere) {
              break;
            }
          } else {
            if (state.mode === 'boss_raid') {
              if (!occ && !minion && !bossHere) {
                targets.push(p);
              } else if (minion || bossHere || (occ && occ.isBossAlly)) {
                targets.push(p);
              }
            } else if (!occ || occ.team !== piece.team) {
              targets.push(p);
            }
            break; // lands right after the jumped piece
          }
        }
      }
      return { handled: true, targets };
    }

    case 'mc_c4_blast': {
      // Deimos: destroy enemy at exact orthogonal dist 2 (or 2..3 vs Boss/Minion in Boss Raid!)
      const targets: Pos[] = [];
      if (state.mode === 'boss_raid') {
        for (const d of ORTHO_DIRS) {
          for (const dist of [2, 3]) {
            const p = { row: piece.pos.row + d.row * dist, col: piece.pos.col + d.col * dist };
            if (!inBounds(p, boardSize)) continue;
            if (isBossAt(state.boss, p) || getMinionAt(state, p) || getBossAllyAt(state, p)) {
              targets.push(p);
              break;
            }
          }
        }
        return { handled: true, targets };
      }
      for (const d of ORTHO_DIRS) {
        const p = { row: piece.pos.row + d.row * 2, col: piece.pos.col + d.col * 2 };
        if (!inBounds(p, boardSize)) continue;
        const occ = getPieceAt(state, p);
        if (occ && occ.team !== piece.team) targets.push(p);
      }
      return { handled: true, targets };
    }

    case 'mc_resurrect': {
      const hasFallen =
        state.mode === 'boss_raid'
          ? (state.fallenPieces ?? []).some((f) => f.team === piece.team && f.type !== 'king')
          : (state.fallenPieces ?? []).some((f) => f.team === piece.team && f.type === 'pawn');
      if (!hasFallen) {
        return {
          handled: true,
          canUse: false,
          reason:
            state.mode === 'boss_raid'
              ? 'Нет павших союзных героев для воскрешения'
              : 'Нет снятых пешек для воскрешения',
          targets: [],
        };
      }
      const targets: Pos[] = [];
      for (let r = 0; r < boardSize; r++) {
        for (let c = 0; c < boardSize; c++) {
          const p = { row: r, col: c };
          if (isCellFree(state, p)) targets.push(p);
        }
      }
      return { handled: true, targets };
    }

    case 'mc_tricky_toggle': {
      if (piece.trickyToggledThisTurn) {
        return { handled: true, canUse: false, reason: 'Фаза уже переключалась в этот ход', targets: [] };
      }
      return { handled: true, canUse: true, targets: [{ ...piece.pos }] };
    }

    case 'mc_debt_mark': {
      const existingMarks = state.pieces.filter((p) => p.debtMarkedBy === piece.id).length;
      if (existingMarks >= 2) {
        return { handled: true, canUse: false, reason: 'Достигнут лимит меток долга (2)', targets: [] };
      }
      const targets: Pos[] = [];
      for (const p of state.pieces) {
        if (
          p.team !== piece.team &&
          p.debtMarkedBy !== piece.id &&
          chebyshevDist(piece.pos, p.pos) <= 2
        ) {
          targets.push({ ...p.pos });
        }
      }
      return { handled: true, targets };
    }

    case 'mc_collect_debt': {
      const targets = state.pieces
        .filter((p) => p.debtMarkedBy === piece.id && p.team !== piece.team && !isKingUnit(p))
        .map((p) => ({ ...p.pos }));
      return { handled: true, targets };
    }

    case 'mc_spin_web': {
      const existingWebs = (state.zones ?? []).filter(
        (z) => z.kind === 'web' && z.sourcePieceId === piece.id
      ).length;
      if (existingWebs >= 4) {
        return { handled: true, canUse: false, reason: 'Максимум 4 паутины на доске', targets: [] };
      }
      const targets: Pos[] = [];
      for (const d of ALL_EIGHT_DIRS) {
        const p = { row: piece.pos.row + d.row, col: piece.pos.col + d.col };
        const hasWeb = (state.zones ?? []).some((z) => z.kind === 'web' && samePos(z.pos, p));
        if (isCellFree(state, p) && !hasWeb) targets.push(p);
      }
      return { handled: true, targets };
    }

    case 'mc_collapse_web': {
      const hasAnyWebOrTrapped =
        (state.zones ?? []).some((z) => z.kind === 'web' && z.sourcePieceId === piece.id) ||
        state.pieces.some((p) => (p.webbedStage ?? 0) > 0);
      if (!hasAnyWebOrTrapped) {
        return { handled: true, canUse: false, reason: 'Нет активных паутин для схлопывания', targets: [] };
      }
      return { handled: true, canUse: true, targets: [{ ...piece.pos }] };
    }

    case 'mc_chain_lightning': {
      if ((piece.sparkCharges ?? 0) <= 0) {
        return { handled: true, canUse: false, reason: 'Заряды молнии закончились (0/2)', targets: [] };
      }
      const targets = state.pieces
        .filter((p) => p.team !== piece.team && chebyshevDist(piece.pos, p.pos) <= 2)
        .map((p) => ({ ...p.pos }));
      return { handled: true, targets };
    }

    case 'mc_hypnosis': {
      const targets = state.pieces
        .filter(
          (p) => p.team !== piece.team && !isKingUnit(p) && chebyshevDist(piece.pos, p.pos) <= 2
        )
        .map((p) => ({ ...p.pos }));
      return { handled: true, targets };
    }

    case 'mc_gol3m_fortify': {
      if ((piece.armorStacks ?? 0) >= 3) {
        return { handled: true, canUse: false, reason: 'Броня уже максимальна (3/3)', targets: [] };
      }
      return { handled: true, canUse: true, targets: [{ ...piece.pos }] };
    }

    case 'mc_gol3m_release': {
      const stacks = piece.armorStacks ?? 0;
      if (stacks <= 0) {
        return { handled: true, canUse: false, reason: 'Сначала накопите Броню (1–3)', targets: [] };
      }
      if (stacks === 1) {
        // Shove adjacent enemy backward
        const targets = state.pieces
          .filter((p) => p.team !== piece.team && chebyshevDist(piece.pos, p.pos) <= 1)
          .map((p) => ({ ...p.pos }));
        return { handled: true, targets };
      }
      if (stacks === 2) {
        // Ram forward up to 2 tiles
        const targets: Pos[] = [];
        for (let step = 1; step <= 2; step++) {
          const p = { row: piece.pos.row + forwardDir * step, col: piece.pos.col };
          if (inBounds(p, boardSize)) targets.push(p);
        }
        return { handled: true, targets };
      }
      // stacks >= 3: circular radius-1 self-sacrificing blast (self-target!)
      return { handled: true, canUse: true, targets: [{ ...piece.pos }] };
    }

    case 'mc_atp_aim': {
      // Pick any cell in 8 directions (step 1) to aim along that whole line
      const targets: Pos[] = [];
      for (const d of ALL_EIGHT_DIRS) {
        const p = { row: piece.pos.row + d.row, col: piece.pos.col + d.col };
        if (inBounds(p, boardSize)) targets.push(p);
      }
      return { handled: true, targets };
    }

    case 'mc_atp_fire': {
      if (!piece.sniperAimLine) {
        return { handled: true, canUse: false, reason: 'Сначала пометьте линию «Прицелиться»', targets: [] };
      }
      return { handled: true, canUse: true, targets: [{ ...piece.pos }] };
    }

    case 'mc_place_mine': {
      const existing = (state.zones ?? []).filter(
        (z) => z.kind === 'mine' && z.sourcePieceId === piece.id
      ).length;
      if (existing >= 2) {
        return { handled: true, canUse: false, reason: 'Максимум 2 мины одновременно', targets: [] };
      }
      const targets: Pos[] = [{ ...piece.pos }];
      for (const d of ALL_EIGHT_DIRS) {
        const p = { row: piece.pos.row + d.row, col: piece.pos.col + d.col };
        if (isCellFree(state, p)) targets.push(p);
      }
      return { handled: true, targets };
    }

    case 'mc_detonate_mines': {
      const existing = (state.zones ?? []).some(
        (z) => z.kind === 'mine' && z.sourcePieceId === piece.id
      );
      if (!existing) {
        return { handled: true, canUse: false, reason: 'Нет установленных мин', targets: [] };
      }
      return { handled: true, canUse: true, targets: [{ ...piece.pos }] };
    }

    case 'mc_juggle': {
      const targets = state.pieces
        .filter(
          (p) =>
            p.team === piece.team &&
            p.id !== piece.id &&
            !isKingUnit(p) &&
            chebyshevDist(piece.pos, p.pos) <= 2
        )
        .map((p) => ({ ...p.pos }));
      return { handled: true, targets };
    }

    default:
      return { handled: false };
  }
}

export function madnessAbilityExecutor(
  state: GameState,
  piece: Piece,
  abilityDef: AbilityDefinition,
  targetPos: Pos | undefined,
  secondaryTarget: Pos | undefined,
  events: GameEvent[]
): { handled: boolean; ok: boolean; consumedTurnAction: boolean } {
  if (!abilityDef.id.startsWith('mc_')) {
    return { handled: false, ok: false, consumedTurnAction: false };
  }
  const boardSize = getBoardSize(state);

  switch (abilityDef.id) {
    case 'mc_hook_jump': {
      if (!targetPos) return { handled: true, ok: false, consumedTurnAction: false };
      const from = { ...piece.pos };
      piece.cooldowns[abilityDef.id] = abilityDef.cooldown;
      state.stats.abilitiesUsed += 1;

      if (state.mode === 'boss_raid') {
        const minion = getMinionAt(state, targetPos);
        const bossAlly = getBossAllyAt(state, targetPos);
        if (minion) {
          const killed = damageMinion(state, minion, abilityDef.bossDamage || 22, 'Крюк Сэнфорда', events);
          if (killed) piece.pos = { ...targetPos };
        } else if (bossAlly) {
          const killed = damageBossAlly(state, bossAlly, abilityDef.bossDamage || 22, 'Крюк Сэнфорда', events);
          if (killed) piece.pos = { ...targetPos };
        } else if (isBossAt(state.boss, targetPos)) {
          damageBoss(state, abilityDef.bossDamage || 22, targetPos, 'Крюк Сэнфорда', events);
        } else {
          piece.pos = { ...targetPos };
        }
      } else {
        const victim = getPieceAt(state, targetPos);
        if (victim && victim.team !== piece.team) {
          const killed = eliminateChessPiece(state, victim, piece, events, 'Крюк Сэнфорда', {
            attackerOccupiesDeathPos: true,
          });
          if (killed) piece.pos = { ...targetPos };
        } else {
          piece.pos = { ...targetPos };
        }
      }
      piece.hasMoved = true;
      state.lastMove = { from, to: { ...piece.pos }, kind: 'move', pieceId: piece.id };
      events.push(
        { type: 'vfx_beam', kind: 'harpoon', from, to: { ...targetPos } },
        { type: 'floating_text', pos: { ...targetPos }, text: 'КРЮК!', color: 'amber' },
        { type: 'sound', sfx: 'harpoon' }
      );
      addLog(state, `Сэнфорд перепрыгнул фигуру крюком к ${formatCoord(targetPos, boardSize)}!`, 'ability');
      return { handled: true, ok: true, consumedTurnAction: true };
    }

    case 'mc_c4_blast': {
      if (!targetPos) return { handled: true, ok: false, consumedTurnAction: false };
      if (state.mode === 'boss_raid') {
        const minion = getMinionAt(state, targetPos);
        const bossAlly = getBossAllyAt(state, targetPos);
        const bossHere = isBossAt(state.boss, targetPos);
        if (!minion && !bossAlly && !bossHere) {
          return { handled: true, ok: false, consumedTurnAction: false };
        }
        piece.cooldowns[abilityDef.id] = abilityDef.cooldown;
        state.stats.abilitiesUsed += 1;
        events.push(
          { type: 'vfx_beam', kind: 'fire_trail', from: { ...piece.pos }, to: { ...targetPos } },
          { type: 'vfx_burst', kind: 'explosion', pos: { ...targetPos } },
          { type: 'floating_text', pos: { ...targetPos }, text: 'C4 ПОДРЫВ!', color: 'red' },
          { type: 'sound', sfx: 'explosion' }
        );
        if (minion) {
          damageMinion(state, minion, abilityDef.bossDamage || 28, 'Подрыв C4 Деймоса', events);
        } else if (bossAlly) {
          damageBossAlly(state, bossAlly, abilityDef.bossDamage || 28, 'Подрыв C4 Деймоса', events);
        } else {
          damageBoss(state, abilityDef.bossDamage || 28, targetPos, 'Подрыв C4 Деймоса', events);
        }
        return { handled: true, ok: true, consumedTurnAction: true };
      }
      const victim = getPieceAt(state, targetPos);
      if (!victim || victim.team === piece.team) {
        return { handled: true, ok: false, consumedTurnAction: false };
      }
      piece.cooldowns[abilityDef.id] = abilityDef.cooldown;
      state.stats.abilitiesUsed += 1;
      events.push(
        { type: 'vfx_beam', kind: 'fire_trail', from: { ...piece.pos }, to: { ...targetPos } },
        { type: 'vfx_burst', kind: 'explosion', pos: { ...targetPos } },
        { type: 'floating_text', pos: { ...targetPos }, text: 'C4 ПОДРЫВ!', color: 'red' },
        { type: 'sound', sfx: 'explosion' }
      );
      eliminateChessPiece(state, victim, piece, events, 'Подрыв C4 Деймоса', {
        isExplosion: true,
      });
      return { handled: true, ok: true, consumedTurnAction: true };
    }

    case 'mc_resurrect': {
      if (!targetPos || !isCellFree(state, targetPos)) {
        return { handled: true, ok: false, consumedTurnAction: false };
      }
      const idx =
        state.mode === 'boss_raid'
          ? (state.fallenPieces ?? []).findIndex((f) => f.team === piece.team && f.type !== 'king')
          : (state.fallenPieces ?? []).findIndex((f) => f.team === piece.team && f.type === 'pawn');
      if (idx === -1) return { handled: true, ok: false, consumedTurnAction: false };
      const fallen = state.fallenPieces.splice(idx, 1)[0];
      piece.cooldowns[abilityDef.id] = abilityDef.cooldown;
      state.stats.abilitiesUsed += 1;

      const revived = createUnitPiece({
        id: nextUid(state, `${piece.team}-revived`),
        team: piece.team,
        unitId: fallen.unitId,
        pos: { ...targetPos },
        twoLives: state.modifiers?.twoLives,
      });
      if (state.mode === 'boss_raid') {
        const uDef = UNIT_CATALOG[fallen.unitId];
        revived.maxHp = uDef.raidHp;
        revived.hp = Math.max(1, Math.round(uDef.raidHp * 0.6));
        revived.attack = uDef.raidAttack;
        revived.hasActedThisTurn = true; // acts starting next round
      }
      state.pieces.push(revived);
      events.push(
        { type: 'vfx_burst', kind: 'holy_halo', pos: { ...targetPos } },
        { type: 'floating_text', pos: { ...targetPos }, text: 'ВОСКРЕШЕНИЕ!', color: 'amber' },
        { type: 'sound', sfx: 'revive' }
      );
      addLog(
        state,
        `Джебус воскресил ${getPieceDef(revived).name} на ${formatCoord(targetPos, boardSize)}!`,
        'ability'
      );
      return { handled: true, ok: true, consumedTurnAction: true };
    }

    case 'mc_tricky_toggle': {
      const nextPhase = (piece.trickyPhase ?? 'clown') === 'clown' ? 'demon' : 'clown';
      piece.trickyPhase = nextPhase;
      piece.trickyToggledThisTurn = true;
      state.stats.abilitiesUsed += 1;
      events.push(
        { type: 'vfx_burst', kind: 'phase_shift', pos: { ...piece.pos } },
        {
          type: 'floating_text',
          pos: { ...piece.pos },
          text: nextPhase === 'demon' ? 'ДЕМОН!' : 'КЛОУН!',
          color: 'red',
        },
        { type: 'sound', sfx: 'disguise' }
      );
      addLog(
        state,
        `Трики перешёл в фазу «${nextPhase === 'demon' ? 'Демон' : 'Клоун'}» (бесплатно)!`,
        'ability'
      );
      return { handled: true, ok: true, consumedTurnAction: false };
    }

    case 'mc_debt_mark': {
      if (!targetPos) return { handled: true, ok: false, consumedTurnAction: false };
      const victim = getPieceAt(state, targetPos);
      if (!victim || victim.team === piece.team) {
        return { handled: true, ok: false, consumedTurnAction: false };
      }
      victim.debtMarkedBy = piece.id;
      piece.cooldowns[abilityDef.id] = abilityDef.cooldown;
      state.stats.abilitiesUsed += 1;
      events.push(
        { type: 'vfx_beam', kind: 'dark_tether', from: { ...piece.pos }, to: { ...targetPos } },
        { type: 'floating_text', pos: { ...targetPos }, text: 'МЕТКА ДОЛГА!', color: 'red' },
        { type: 'sound', sfx: 'hypnosis' }
      );
      addLog(state, `Аудитор поставил Метку долга на ${getPieceDef(victim).name}!`, 'ability');
      return { handled: true, ok: true, consumedTurnAction: true };
    }

    case 'mc_collect_debt': {
      if (!targetPos) return { handled: true, ok: false, consumedTurnAction: false };
      const victim = getPieceAt(state, targetPos);
      if (!victim || victim.debtMarkedBy !== piece.id || isKingUnit(victim)) {
        return { handled: true, ok: false, consumedTurnAction: false };
      }
      victim.team = piece.team;
      victim.debtMarkedBy = null;
      victim.noAttackTurns = 3; // ticks down 1 at end of Auditor's turn -> 2 full turns without attacking!
      piece.cooldowns[abilityDef.id] = abilityDef.cooldown;
      state.stats.abilitiesUsed += 1;
      events.push(
        { type: 'vfx_beam', kind: 'dark_tether', from: { ...piece.pos }, to: { ...targetPos } },
        { type: 'vfx_burst', kind: 'phase_shift', pos: { ...targetPos } },
        { type: 'floating_text', pos: { ...targetPos }, text: 'ПЕРЕМАНИЛ!', color: 'violet' },
        { type: 'sound', sfx: 'hypnosis' }
      );
      addLog(
        state,
        `Аудитор списал долг и переманил ${getPieceDef(victim).name} на свою сторону (без атаки 2 хода)!`,
        'ability'
      );
      return { handled: true, ok: true, consumedTurnAction: true };
    }

    case 'mc_spin_web': {
      if (!targetPos || !isCellFree(state, targetPos)) {
        return { handled: true, ok: false, consumedTurnAction: false };
      }
      piece.cooldowns[abilityDef.id] = abilityDef.cooldown;
      state.stats.abilitiesUsed += 1;
      state.zones.push({
        id: nextUid(state, 'web'),
        kind: 'web',
        pos: { ...targetPos },
        owner: piece.team,
        sourcePieceId: piece.id,
        turnsRemaining: 12,
      });
      events.push(
        { type: 'vfx_beam', kind: 'web_strand', from: { ...piece.pos }, to: { ...targetPos } },
        { type: 'floating_text', pos: { ...targetPos }, text: 'ПАУТИНА', color: 'white' },
        { type: 'sound', sfx: 'webSnap' }
      );
      addLog(state, `Паук сплёл паутину на ${formatCoord(targetPos, boardSize)}!`, 'ability');
      return { handled: true, ok: true, consumedTurnAction: true };
    }

    case 'mc_collapse_web': {
      state.stats.abilitiesUsed += 1;
      const webPositions = (state.zones ?? [])
        .filter((z) => z.kind === 'web' && z.sourcePieceId === piece.id)
        .map((z) => z.pos);
      state.zones = (state.zones ?? []).filter(
        (z) => !(z.kind === 'web' && z.sourcePieceId === piece.id)
      );

      const trapped = state.pieces.filter(
        (p) =>
          p.id !== piece.id &&
          ((p.webbedStage ?? 0) > 0 || webPositions.some((wp) => samePos(wp, p.pos)))
      );

      // Spider sacrifices itself
      state.pieces = state.pieces.filter((p) => p.id !== piece.id);
      events.push(
        { type: 'vfx_burst', kind: 'web_collapse', pos: { ...piece.pos } },
        { type: 'floating_text', pos: { ...piece.pos }, text: 'СХЛОПНУЛ СЕТЬ!', color: 'red' },
        { type: 'sound', sfx: 'webSnap' }
      );
      for (const victim of trapped) {
        if (state.winner) break;
        const alive = state.pieces.find((p) => p.id === victim.id);
        if (alive) {
          eliminateChessPiece(state, alive, piece, events, 'Схлопывание сети Паука', {
            isExplosion: true,
          });
        }
      }
      addLog(state, 'Паук схлопнул сеть, уничтожив приклеенные фигуры и себя!', 'warning');
      return { handled: true, ok: true, consumedTurnAction: true };
    }

    case 'mc_chain_lightning': {
      if (!targetPos || (piece.sparkCharges ?? 0) <= 0) {
        return { handled: true, ok: false, consumedTurnAction: false };
      }
      const first = getPieceAt(state, targetPos);
      if (!first || first.team === piece.team) {
        return { handled: true, ok: false, consumedTurnAction: false };
      }
      piece.cooldowns[abilityDef.id] = abilityDef.cooldown;
      state.stats.abilitiesUsed += 1;

      // Build chain of up to 3 enemies of the same color (within dist 2 of previous link)
      const chain: Piece[] = [first];
      const visited = new Set<string>([first.id]);
      let curr = first;
      while (chain.length < 3) {
        const nextLink = state.pieces.find(
          (p) =>
            p.team === first.team &&
            !visited.has(p.id) &&
            chebyshevDist(curr.pos, p.pos) <= 2
        );
        if (!nextLink) break;
        visited.add(nextLink.id);
        chain.push(nextLink);
        curr = nextLink;
      }

      // If chain closes next to Spark (any chained link adjacent to Spark) -> FREE charge!
      const closedLoop =
        chain.length >= 2 &&
        chain.slice(1).some((link) => chebyshevDist(link.pos, piece.pos) <= 1);
      if (!closedLoop) {
        piece.sparkCharges = Math.max(0, (piece.sparkCharges ?? 2) - 1);
      }

      let prevPos = { ...piece.pos };
      for (const target of chain) {
        if (state.winner) break;
        events.push({ type: 'vfx_beam', kind: 'chain_lightning', from: prevPos, to: { ...target.pos } });
        prevPos = { ...target.pos };
        const alive = state.pieces.find((p) => p.id === target.id);
        if (alive) {
          eliminateChessPiece(state, alive, piece, events, 'Цепная молния Спарка');
        }
      }

      events.push(
        {
          type: 'floating_text',
          pos: { ...piece.pos },
          text: closedLoop ? 'ЗАМКНУТО! ЗАРЯД СОХРАНЁН' : `МОЛНИЯ (${piece.sparkCharges}/2)`,
          color: 'cyan',
        },
        { type: 'sound', sfx: 'lightning' }
      );
      addLog(
        state,
        `Спарк выпустил Цепную молнию по ${chain.length} целям${closedLoop ? ' (цепь замкнулась — заряд не потрачен!)' : ''}!`,
        'ability'
      );
      return { handled: true, ok: true, consumedTurnAction: true };
    }

    case 'mc_hypnosis': {
      if (!targetPos) return { handled: true, ok: false, consumedTurnAction: false };
      const victim = getPieceAt(state, targetPos);
      if (!victim || victim.team === piece.team || isKingUnit(victim)) {
        return { handled: true, ok: false, consumedTurnAction: false };
      }
      // Compute direction vector from victim to secondaryTarget (or default toward nearest victim ally!)
      let dir: Pos;
      if (secondaryTarget && !samePos(secondaryTarget, victim.pos)) {
        dir = {
          row: Math.sign(secondaryTarget.row - victim.pos.row),
          col: Math.sign(secondaryTarget.col - victim.pos.col),
        };
      } else {
        const adjAlly = ALL_EIGHT_DIRS.find((d) => {
          const p = { row: victim.pos.row + d.row, col: victim.pos.col + d.col };
          const o = getPieceAt(state, p);
          return Boolean(o && o.team === victim.team);
        });
        dir = adjAlly ?? { row: piece.team === 'white' ? -1 : 1, col: 0 };
      }

      piece.cooldowns[abilityDef.id] = abilityDef.cooldown;
      state.stats.abilitiesUsed += 1;

      if (!tryBlockControlWithKrypton(state, victim, events)) {
        victim.hypnotizedDir = dir;
        victim.hypnotizedBy = piece.id;
        events.push(
          { type: 'vfx_beam', kind: 'hypnosis_wave', from: { ...piece.pos }, to: { ...targetPos } },
          { type: 'floating_text', pos: { ...targetPos }, text: 'ГИПНОЗ!', color: 'violet' },
          { type: 'sound', sfx: 'hypnosis' }
        );
        addLog(state, `Фобос загипнотизировал ${getPieceDef(victim).name}!`, 'ability');
      }
      return { handled: true, ok: true, consumedTurnAction: true };
    }

    case 'mc_gol3m_fortify': {
      piece.armorStacks = Math.min(3, (piece.armorStacks ?? 0) + 1);
      state.stats.abilitiesUsed += 1;
      events.push(
        { type: 'vfx_burst', kind: 'armor_fortify', pos: { ...piece.pos } },
        { type: 'floating_text', pos: { ...piece.pos }, text: `БРОНЯ ${piece.armorStacks}/3`, color: 'amber' },
        { type: 'sound', sfx: 'obsidian' }
      );
      addLog(state, `Голиаф накопил Броню (${piece.armorStacks}/3)!`, 'ability');
      return { handled: true, ok: true, consumedTurnAction: true };
    }

    case 'mc_gol3m_release': {
      const stacks = piece.armorStacks ?? 0;
      if (stacks <= 0) return { handled: true, ok: false, consumedTurnAction: false };
      state.stats.abilitiesUsed += 1;
      const forwardDir = piece.team === 'white' ? -1 : 1;

      if (stacks === 1) {
        if (!targetPos) return { handled: true, ok: false, consumedTurnAction: false };
        const victim = getPieceAt(state, targetPos);
        if (!victim || victim.team === piece.team) {
          return { handled: true, ok: false, consumedTurnAction: false };
        }
        piece.armorStacks = 0;
        const dr = Math.sign(victim.pos.row - piece.pos.row);
        const dc = Math.sign(victim.pos.col - piece.pos.col);
        const pushDest = { row: victim.pos.row + dr, col: victim.pos.col + dc };
        events.push(
          { type: 'vfx_burst', kind: 'armor_fortify', pos: { ...victim.pos } },
          { type: 'sound', sfx: 'bossHit' }
        );
        if (!isImmuneToKnockback(victim) && isCellFree(state, pushDest)) {
          victim.pos = pushDest;
          events.push({ type: 'floating_text', pos: pushDest, text: 'ТОЛЧОК!', color: 'amber' });
        }
        addLog(state, `Голиаф (1 Броня) оттолкнул ${getPieceDef(victim).name}!`, 'ability');
        return { handled: true, ok: true, consumedTurnAction: true };
      }

      if (stacks === 2) {
        piece.armorStacks = 0;
        const from = { ...piece.pos };
        for (let step = 1; step <= 2; step++) {
          const p = { row: from.row + forwardDir * step, col: from.col };
          if (!inBounds(p, boardSize) || getObstacleAt(state, p)) break;
          const occ = getPieceAt(state, p);
          if (occ) {
            if (occ.team !== piece.team) {
              const killed = eliminateChessPiece(state, occ, piece, events, 'Таран Голиафа', {
                attackerOccupiesDeathPos: true,
              });
              if (killed) piece.pos = p;
            }
            break;
          }
          piece.pos = p;
        }
        state.lastMove = { from, to: { ...piece.pos }, kind: 'move', pieceId: piece.id };
        events.push(
          { type: 'move', pieceId: piece.id, from, to: { ...piece.pos } },
          { type: 'vfx_beam', kind: 'fire_trail', from, to: { ...piece.pos } },
          { type: 'floating_text', pos: { ...piece.pos }, text: 'ТАРАН GOL3M!', color: 'amber' },
          { type: 'sound', sfx: 'bossHit' }
        );
        addLog(state, 'Голиаф (2 Брони) протаранил вперёд!', 'ability');
        return { handled: true, ok: true, consumedTurnAction: true };
      }

      // stacks >= 3: circular blast radius 1 + self-sacrifice!
      const origin = { ...piece.pos };
      piece.armorStacks = 0;
      const blastTargets = state.pieces.filter(
        (p) => p.id !== piece.id && chebyshevDist(p.pos, origin) <= 1
      );
      state.pieces = state.pieces.filter((p) => p.id !== piece.id);
      events.push(
        { type: 'vfx_burst', kind: 'explosion', pos: origin },
        { type: 'floating_text', pos: origin, text: 'МЕГА-ВЗРЫВ GOL3M!', color: 'red' },
        { type: 'sound', sfx: 'explosion' }
      );
      for (const bt of blastTargets) {
        if (state.winner) break;
        const alive = state.pieces.find((p) => p.id === bt.id);
        if (alive) {
          eliminateChessPiece(state, alive, piece, events, 'Круговой взрыв Голиафа', {
            isExplosion: true,
            isIndirect: true,
          });
        }
      }
      addLog(state, 'Голиаф (3 Брони) совершил круговой самоподрыв!', 'warning');
      return { handled: true, ok: true, consumedTurnAction: true };
    }

    case 'mc_atp_aim': {
      if (!targetPos) return { handled: true, ok: false, consumedTurnAction: false };
      const dr = Math.sign(targetPos.row - piece.pos.row);
      const dc = Math.sign(targetPos.col - piece.pos.col);
      if (dr === 0 && dc === 0) return { handled: true, ok: false, consumedTurnAction: false };

      // Clear previous sight zones for this sniper
      state.zones = (state.zones ?? []).filter(
        (z) => !(z.kind === 'sniper_sight' && z.sourcePieceId === piece.id)
      );

      const cells: Pos[] = [];
      for (let step = 1; step < boardSize; step++) {
        const p = { row: piece.pos.row + dr * step, col: piece.pos.col + dc * step };
        if (!inBounds(p, boardSize)) break;
        cells.push(p);
        state.zones.push({
          id: nextUid(state, 'sight'),
          kind: 'sniper_sight',
          pos: p,
          owner: piece.team,
          sourcePieceId: piece.id,
          turnsRemaining: 3,
        });
      }

      piece.sniperAimLine = { dir: { row: dr, col: dc }, cells };
      piece.cooldowns[abilityDef.id] = abilityDef.cooldown;
      state.stats.abilitiesUsed += 1;
      events.push(
        { type: 'vfx_burst', kind: 'armor_fortify', pos: { ...piece.pos } },
        { type: 'floating_text', pos: { ...piece.pos }, text: 'ПРИЦЕЛ!', color: 'red' },
        { type: 'sound', sfx: 'buffFestive' }
      );
      addLog(state, 'Снайпер A.T.P. навёл красный прицел по линии!', 'ability');
      return { handled: true, ok: true, consumedTurnAction: true };
    }

    case 'mc_atp_fire': {
      if (!piece.sniperAimLine) return { handled: true, ok: false, consumedTurnAction: false };
      const line = piece.sniperAimLine;
      piece.sniperAimLine = null;
      state.zones = (state.zones ?? []).filter(
        (z) => !(z.kind === 'sniper_sight' && z.sourcePieceId === piece.id)
      );
      state.stats.abilitiesUsed += 1;

      let hitTarget: Piece | null = null;
      let endPos = line.cells[line.cells.length - 1] ?? piece.pos;
      for (const cell of line.cells) {
        if (getObstacleAt(state, cell)) {
          endPos = cell;
          break;
        }
        const occ = getPieceAt(state, cell);
        if (occ) {
          endPos = cell;
          if (occ.team !== piece.team) {
            hitTarget = occ;
          }
          break;
        }
      }

      events.push(
        { type: 'vfx_beam', kind: 'sniper_shot', from: { ...piece.pos }, to: endPos },
        { type: 'sound', sfx: 'sniperShot' }
      );

      if (hitTarget) {
        eliminateChessPiece(state, hitTarget, piece, events, 'Выстрел Снайпера A.T.P.');
      } else {
        // Missed -> reload penalty skips next turn!
        piece.reloadTurns = 2; // ticks to 1 on own turn end -> skips next turn
        events.push({
          type: 'floating_text',
          pos: { ...piece.pos },
          text: 'ПРОМАХ! ПЕРЕЗАРЯДКА',
          color: 'amber',
        });
        addLog(state, 'Снайпер A.T.P. промахнулся и ушёл на перезарядку (1 ход)!', 'warning');
      }
      return { handled: true, ok: true, consumedTurnAction: true };
    }

    case 'mc_place_mine': {
      if (!targetPos) return { handled: true, ok: false, consumedTurnAction: false };
      piece.cooldowns[abilityDef.id] = abilityDef.cooldown;
      state.stats.abilitiesUsed += 1;
      state.zones.push({
        id: nextUid(state, 'mine'),
        kind: 'mine',
        pos: { ...targetPos },
        owner: piece.team,
        sourcePieceId: piece.id,
        turnsRemaining: 2,
        radius: 2,
      });
      events.push(
        { type: 'vfx_burst', kind: 'hit', pos: { ...targetPos } },
        { type: 'floating_text', pos: { ...targetPos }, text: 'МИНА (2х)', color: 'amber' },
        { type: 'sound', sfx: 'obsidian' }
      );
      addLog(state, `Камикадзе установил мину на ${formatCoord(targetPos, boardSize)} (таймер 2 хода)!`, 'ability');
      return { handled: true, ok: true, consumedTurnAction: true };
    }

    case 'mc_detonate_mines': {
      const mines = (state.zones ?? []).filter(
        (z) => z.kind === 'mine' && z.sourcePieceId === piece.id
      );
      if (mines.length === 0) return { handled: true, ok: false, consumedTurnAction: false };
      state.zones = (state.zones ?? []).filter(
        (z) => !(z.kind === 'mine' && z.sourcePieceId === piece.id)
      );
      state.stats.abilitiesUsed += 1;
      for (const mine of mines) {
        detonateBomberMine(state, mine.pos, 1, piece, events);
      }
      addLog(state, 'Камикадзе досрочно подорвал свои мины (радиус 1)!', 'warning');
      return { handled: true, ok: true, consumedTurnAction: true };
    }

    case 'mc_juggle': {
      if (!targetPos) return { handled: true, ok: false, consumedTurnAction: false };
      const ally = getPieceAt(state, targetPos);
      if (!ally || ally.team !== piece.team || ally.id === piece.id || isKingUnit(ally)) {
        return { handled: true, ok: false, consumedTurnAction: false };
      }
      const posA = { ...piece.pos };
      const posB = { ...ally.pos };
      piece.pos = posB;
      ally.pos = posA;
      piece.cooldowns[abilityDef.id] = abilityDef.cooldown;
      state.stats.abilitiesUsed += 1;
      state.lastMove = { from: posA, to: posB, kind: 'swap', pieceId: piece.id };
      events.push(
        { type: 'vfx_beam', kind: 'medic_beam', from: posA, to: posB },
        { type: 'vfx_burst', kind: 'clown_chaos', pos: posB },
        { type: 'floating_text', pos: posB, text: 'ЖОНГЛИРОВАНИЕ!', color: 'violet' },
        { type: 'sound', sfx: 'buffFestive' }
      );
      addLog(state, `Клоун-миньон поменялся местами с ${getPieceDef(ally).name}!`, 'ability');
      return { handled: true, ok: true, consumedTurnAction: true };
    }

    default:
      return { handled: false, ok: false, consumedTurnAction: false };
  }
}

export function detonateBomberMine(
  state: GameState,
  pos: Pos,
  radius: number,
  bomber: Piece | null,
  events: GameEvent[]
): void {
  const safeForAllies = Boolean(bomber && samePos(bomber.pos, pos));
  events.push(
    { type: 'vfx_burst', kind: 'explosion', pos: { ...pos } },
    { type: 'floating_text', pos: { ...pos }, text: 'ВЗРЫВ МИНЫ!', color: 'red' },
    { type: 'sound', sfx: 'explosion' }
  );
  const victims = state.pieces.filter((p) => chebyshevDist(p.pos, pos) <= radius);
  for (const v of victims) {
    if (state.winner) break;
    if (safeForAllies && bomber && v.team === bomber.team) continue;
    const alive = state.pieces.find((p) => p.id === v.id);
    if (alive) {
      eliminateChessPiece(state, alive, bomber, events, 'Взрыв мины Камикадзе', {
        isExplosion: true,
        isIndirect: true,
      });
    }
  }
}

/**
 * Returns all legal command target cells for a Neutral Corpse:
 * - moveCells (green): adjacent free cells (Corpse stays on board after moving)
 * - attackCells (red): adjacent enemy non-King pieces or enemy turrets (Corpse crumbles right after attacking!)
 */
export function getCorpseCommandTargets(
  state: GameState,
  corpse: NeutralEntity,
  team: Team = state.activeTeam
): { moveCells: Pos[]; attackCells: Pos[] } {
  const boardSize = getBoardSize(state);
  const moveCells: Pos[] = [];
  const attackCells: Pos[] = [];

  for (const d of ALL_EIGHT_DIRS) {
    const p = { row: corpse.pos.row + d.row, col: corpse.pos.col + d.col };
    if (!inBounds(p, boardSize)) continue;
    if (isCellFree(state, p)) {
      moveCells.push(p);
      continue;
    }
    const occ = getPieceAt(state, p);
    if (occ && occ.team !== team && !isKingUnit(occ)) {
      attackCells.push(p);
      continue;
    }
    const obs = getObstacleAt(state, p);
    if (obs && obs.kind === 'turret' && obs.owner !== team) {
      attackCells.push(p);
    }
  }

  return { moveCells, attackCells };
}

/**
 * v1.2.5 Balanced Neutral Corpse Command (100% deterministic — ZERO 50/50 RNG!):
 * - Green cell (empty adjacent cell): 100% guaranteed move of Corpse to `to` (Corpse remains on board).
 * - Red cell (adjacent enemy non-King piece or enemy turret): 100% guaranteed attack ("натравить Труп"),
 *   after which the Corpse immediately crumbles and disappears from the board!
 * - Kings can NEVER be targeted or attacked by Corpses.
 */
export function executeCorpseLure(
  state: GameState,
  neutralId: string,
  to: Pos,
  events: GameEvent[]
): boolean {
  const boardSize = getBoardSize(state);
  const corpse = (state.neutrals ?? []).find((n) => n.id === neutralId && n.kind === 'corpse');
  if (!corpse || !inBounds(to, boardSize) || chebyshevDist(corpse.pos, to) !== 1) {
    return false;
  }

  const from = { ...corpse.pos };
  const activeTeam = state.activeTeam;

  // Case 1: Adjacent enemy piece -> 100% guaranteed single-use attack (NEVER Kings, NEVER allies!)
  const victim = getPieceAt(state, to);
  if (victim) {
    if (victim.team === activeTeam || isKingUnit(victim)) {
      return false;
    }
    const vDef = getPieceDef(victim);

    events.push(
      { type: 'vfx_beam', kind: 'corpse_lunge', from, to: { ...to } },
      { type: 'vfx_burst', kind: 'corpse_bite', pos: { ...to } },
      { type: 'floating_text', pos: { ...to }, text: 'НАТРАВИЛ!', color: 'red' },
      { type: 'sound', sfx: 'corpseBite' }
    );
    eliminateChessPiece(state, victim, null, events, 'Приказ Нейтральному Трупу', {
      isIndirect: true,
      suppressCorpseSpawn: true,
    });
    // Single-use attack: Corpse immediately crumbles and disappears from the board!
    state.neutrals = (state.neutrals ?? []).filter((n) => n.id !== corpse.id);
    addLog(
      state,
      `Приказ Трупу: Нейтральный Труп атаковал ${vDef.name} на ${formatCoord(to, boardSize)} и рассыпался!`,
      'ability'
    );
    return true;
  }

  // Case 2: Adjacent enemy turret -> 100% guaranteed smash, then Corpse crumbles!
  const obs = getObstacleAt(state, to);
  if (obs && obs.kind === 'turret' && obs.owner !== activeTeam) {
    state.obstacles = state.obstacles.filter((o) => o.id !== obs.id);
    state.neutrals = (state.neutrals ?? []).filter((n) => n.id !== corpse.id);
    events.push(
      { type: 'vfx_beam', kind: 'corpse_lunge', from, to: { ...to } },
      { type: 'vfx_burst', kind: 'corpse_bite', pos: { ...to } },
      { type: 'floating_text', pos: { ...to }, text: 'СЛОМАЛ ТУРЕЛЬ!', color: 'amber' },
      { type: 'sound', sfx: 'corpseBite' }
    );
    addLog(
      state,
      `Приказ Трупу: Нейтральный Труп разнёс вражескую турель на ${formatCoord(to, boardSize)} и рассыпался!`,
      'ability'
    );
    return true;
  }

  // Case 3: Free adjacent square -> 100% guaranteed move (Corpse stays on board!)
  if (!isCellFree(state, to)) {
    return false;
  }

  corpse.pos = { ...to };
  corpse.tamedThisTurn = true;
  corpse.tamedByTeam = activeTeam;
  corpse.justSpawned = false;

  events.push(
    { type: 'vfx_beam', kind: 'corpse_lunge', from, to: { ...to } },
    { type: 'floating_text', pos: { ...to }, text: 'ПРИКАЗ: ШАГ', color: 'lime' },
    { type: 'sound', sfx: 'corpseBite' }
  );
  addLog(
    state,
    `Приказ Трупу: Труп переведён на ${formatCoord(to, boardSize)} (в этом раунде удерживает позицию и не тронет ваших)!`,
    'ability'
  );
  return true;
}

/**
 * End-of-turn Madness Combat hooks:
 * - Tricky Clown phase pushes adjacent enemies 1 tile away
 * - Pending Tricky revives countdown & respawn
 * - Bomber timed mines explode when timer hits 0
 * - Neutral Corpses & Chickens wander randomly (PRNG) and Corpses strike adjacent pieces
 * - Mind-controlled pieces return to originalTeam when timer expires
 */
export function tickMadnessEndOfTurn(
  state: GameState,
  endingTeam: Team,
  nextTeam: Team,
  events: GameEvent[]
): void {
  const boardSize = getBoardSize(state);

  // 1. Tricky Clown phase pushback on adjacent enemies
  const clownTrickies = state.pieces.filter(
    (p) =>
      p.team === endingTeam &&
      resolvePieceUnitId(p) === 'mc_tricky' &&
      (p.trickyPhase ?? 'clown') === 'clown'
  );
  for (const tricky of clownTrickies) {
    const adjEnemies = state.pieces.filter(
      (p) => p.team !== tricky.team && chebyshevDist(p.pos, tricky.pos) <= 1
    );
    for (const enemy of adjEnemies) {
      if (isImmuneToKnockback(enemy)) continue;
      const dr = Math.sign(enemy.pos.row - tricky.pos.row);
      const dc = Math.sign(enemy.pos.col - tricky.pos.col);
      const dest = { row: enemy.pos.row + dr, col: enemy.pos.col + dc };
      if (isCellFree(state, dest)) {
        enemy.pos = dest;
        events.push({ type: 'floating_text', pos: dest, text: 'ОТТОЛКНУТ!', color: 'amber' });
      }
    }
  }

  // 2. Pending Tricky revives (tick at start of owner's turn)
  const remainingRevives = [];
  for (const rev of state.pendingRevives ?? []) {
    if (rev.piece.team === nextTeam) {
      const nextTurns = rev.turnsRemaining - 1;
      if (nextTurns <= 0) {
        const spawnPos = isCellFree(state, rev.preferredPos)
          ? rev.preferredPos
          : findMyersEscapeSquare(state, rev.preferredPos, rev.piece.id);
        if (spawnPos) {
          rev.piece.pos = spawnPos;
          state.pieces.push(rev.piece);
          events.push(
            { type: 'vfx_burst', kind: 'revive', pos: spawnPos },
            { type: 'floating_text', pos: spawnPos, text: 'ТРИКИ ВЕРНУЛСЯ!', color: 'red' },
            { type: 'sound', sfx: 'revive' }
          );
          addLog(state, `Трики (Клоун) возродился на ${formatCoord(spawnPos, boardSize)}!`, 'warning');
        }
      } else {
        remainingRevives.push({ ...rev, turnsRemaining: nextTurns });
      }
    } else {
      remainingRevives.push(rev);
    }
  }
  state.pendingRevives = remainingRevives;

  // 3. Bomber mines reaching timer 0 explode with radius 2!
  const expiringMines = (state.zones ?? []).filter(
    (z) => z.kind === 'mine' && z.owner === nextTeam && z.turnsRemaining <= 1
  );
  if (expiringMines.length > 0) {
    const expIds = new Set(expiringMines.map((m) => m.id));
    state.zones = state.zones.filter((z) => !expIds.has(z.id));
    for (const mine of expiringMines) {
      if (state.winner) break;
      const bomber = mine.sourcePieceId
        ? state.pieces.find((p) => p.id === mine.sourcePieceId) ?? null
        : null;
      detonateBomberMine(state, mine.pos, mine.radius ?? 2, bomber, events);
    }
  }

  // 4. Neutral Entities (Corpse & Chicken) move once per full round (when turn passes to white)
  if ((state.neutrals ?? []).length > 0) {
    const aliveNeutrals = [];
    for (const n of state.neutrals) {
      if (n.justSpawned) {
        // Give the upcoming player a fair turn to see / lure / react to a freshly spawned Corpse!
        n.justSpawned = false;
        aliveNeutrals.push(n);
        continue;
      }

      if (nextTeam === 'white') {
        if (n.kind === 'corpse' && n.tamedThisTurn) {
          // Commanded this round -> stays safe, does NOT wander or strike player pieces!
          n.tamedThisTurn = false;
          n.tamedByTeam = null;
          n.turnsRemaining -= 1;
          if (n.turnsRemaining > 0) {
            addLog(
              state,
              `Управляемый Нейтральный Труп удерживает позицию (осталось ${n.turnsRemaining} ход.).`,
              'info'
            );
          }
        } else {
          const prevPos = { ...n.pos };
          const freeAdj = ALL_EIGHT_DIRS.map((d) => ({
            row: n.pos.row + d.row,
            col: n.pos.col + d.col,
          })).filter((c) => isCellFree(state, c));

          if (freeAdj.length > 0) {
            n.pos = pickRandom(state, freeAdj);
          }

          if (n.kind === 'corpse' && !state.winner) {
            // Wild Corpses NEVER attack Kings and crumble immediately after any attack!
            const victims = state.pieces.filter(
              (p) => !isKingUnit(p) && chebyshevDist(p.pos, n.pos) <= 1
            );
            if (victims.length > 0) {
              const hit = pickRandom(state, victims);
              events.push(
                { type: 'vfx_beam', kind: 'corpse_lunge', from: { ...n.pos }, to: { ...hit.pos } },
                { type: 'vfx_burst', kind: 'corpse_bite', pos: { ...hit.pos } },
                { type: 'sound', sfx: 'corpseBite' }
              );
              addLog(
                state,
                `Дикий Нейтральный Труп побрёл на ${formatCoord(n.pos, boardSize)}, атаковал ${getPieceDef(hit).name} и рассыпался!`,
                'warning'
              );
              eliminateChessPiece(state, hit, null, events, 'Дикий Нейтральный Труп', {
                isIndirect: true,
                suppressCorpseSpawn: true,
              });
              n.turnsRemaining = 0; // Single-use attack -> crumbles immediately!
              continue;
            } else if (!samePos(prevPos, n.pos)) {
              addLog(
                state,
                `Дикий Нейтральный Труп (без приказа) побрёл на ${formatCoord(n.pos, boardSize)}.`,
                'info'
              );
            }
          }

          n.turnsRemaining -= 1;
        }
      }

      if (n.turnsRemaining > 0) {
        aliveNeutrals.push(n);
      }
    }
    state.neutrals = aliveNeutrals;
  }

  // 5. Return Phobos mind-controlled pieces after 1 turn & progress Spider webs
  for (const p of state.pieces) {
    if (p.team === endingTeam) {
      if (p.mindControlTurns && p.mindControlTurns > 0) {
        p.mindControlTurns -= 1;
        if (p.mindControlTurns === 0 && p.originalTeam) {
          p.team = p.originalTeam;
          p.mindControlledBy = null;
          p.originalTeam = undefined;
        }
      }
      if (p.webbedStage === 1) {
        p.webbedStage = 2; // 2nd turn: can move, cannot attack
      } else if (p.webbedStage === 2) {
        p.webbedStage = 0;
      }
    }
  }
}

import {
  ALL_EIGHT_DIRS,
  DIAG_DIRS,
  EXTENDED_KNIGHT_DELTAS,
  KNIGHT_DELTAS,
  ORTHO_DIRS,
  addLog,
  chebyshevDist,
  formatCoord,
  getBoardSize,
  getObstacleAt,
  getPieceAt,
  inBounds,
  isCellFree,
  nextUid,
  samePos,
} from '../board';
import { getPieceDef } from '../characters';
import { eliminateChessPiece } from '../combat';
import { AbilityDefinition, resolvePieceUnitId } from './index';
import { GameEvent, GameState, MoveOption, Piece, Pos, Team } from '../types';

/**
 * Checks whether Spy at `spyPos` is attacking `victim` from behind or the side
 * (i.e. NOT directly from in front of victim's `facing` vector).
 */
export function isSpyBackstabValid(spyPos: Pos, victim: Piece): boolean {
  const facing = victim.facing ?? { row: victim.team === 'white' ? -1 : 1, col: 0 };
  const vecRow = Math.sign(spyPos.row - victim.pos.row);
  const vecCol = Math.sign(spyPos.col - victim.pos.col);
  // Dot product > 0 means Spy is standing in front of victim's facing direction -> cannot backstab!
  const dot = vecRow * facing.row + vecCol * facing.col;
  return dot <= 0;
}

/**
 * Computes raw movement/attack options for TF2 Mercenaries units.
 * Returns `null` if piece is not a TF2 unit.
 */
export function computeTf2RawMoves(state: GameState, piece: Piece): MoveOption[] | null {
  const unitId = resolvePieceUnitId(piece);
  if (!unitId.startsWith('tf2_')) return null;

  const boardSize = getBoardSize(state);
  const forwardDir = piece.team === 'white' ? -1 : 1;
  const moves: MoveOption[] = [];

  const isEnemyHellfire = (pos: Pos) =>
    (state.zones ?? []).some((z) => z.kind === 'hellfire' && z.owner !== piece.team && samePos(z.pos, pos));

  const tryCell = (pos: Pos, allowEmpty: boolean, allowAttack: boolean): 'continue' | 'stop' => {
    if (!inBounds(pos, boardSize)) return 'stop';
    if (isEnemyHellfire(pos)) return 'stop';
    const obs = getObstacleAt(state, pos);
    if (obs) {
      // Enemy destructible turret can be attacked!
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
    case 'tf2_scout': {
      // Moves 1 forward (empty), captures diagonally forward
      const fwd = { row: piece.pos.row + forwardDir, col: piece.pos.col };
      tryCell(fwd, true, false);
      for (const dc of [-1, 1]) {
        const diag = { row: piece.pos.row + forwardDir, col: piece.pos.col + dc };
        tryCell(diag, false, true);
      }
      return moves;
    }

    case 'tf2_spy': {
      // Moves 1 square in all 8 dirs; attacks ONLY enemies standing sideways or with backs turned!
      for (const d of ALL_EIGHT_DIRS) {
        const pos = { row: piece.pos.row + d.row, col: piece.pos.col + d.col };
        if (!inBounds(pos, boardSize) || isEnemyHellfire(pos)) continue;
        const obs = getObstacleAt(state, pos);
        if (obs) {
          if (obs.kind === 'turret' && obs.owner !== piece.team) {
            moves.push({ to: pos, isAttack: true, targetKind: 'obstacle' });
          }
          continue;
        }
        const occ = getPieceAt(state, pos);
        if (occ) {
          if (occ.team !== piece.team && isSpyBackstabValid(piece.pos, occ)) {
            moves.push({ to: pos, isAttack: true, targetKind: 'piece' });
          }
        } else {
          moves.push({ to: pos, isAttack: false });
        }
      }
      return moves;
    }

    case 'tf2_engineer': {
      // Rook slider (cannot pass through own turrets; can destroy enemy turrets)
      for (const d of ORTHO_DIRS) {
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

    case 'tf2_demoman': {
      // Knight jump; if stickyJumpReady, also allows 3+1 leap through any pieces!
      const deltas = piece.stickyJumpReady
        ? [...KNIGHT_DELTAS, ...EXTENDED_KNIGHT_DELTAS]
        : KNIGHT_DELTAS;
      for (const d of deltas) {
        tryCell({ row: piece.pos.row + d.row, col: piece.pos.col + d.col }, true, true);
      }
      return moves;
    }

    case 'tf2_sniper': {
      // Moves diagonally (empty tiles ONLY — no melee attack at dist 1!)
      for (const d of DIAG_DIRS) {
        for (let step = 1; step < boardSize; step++) {
          const pos = { row: piece.pos.row + d.row * step, col: piece.pos.col + d.col * step };
          if (!inBounds(pos, boardSize) || isEnemyHellfire(pos)) break;
          if (getObstacleAt(state, pos) || getPieceAt(state, pos)) break;
          moves.push({ to: pos, isAttack: false });
        }
      }
      // Attacks ONLY orthogonally at distance 2..4 (or 2..boardSize-1 if anchored!)
      const maxRange = piece.sniperAnchored ? boardSize - 1 : 4;
      for (const d of ORTHO_DIRS) {
        for (let step = 1; step <= maxRange; step++) {
          const pos = { row: piece.pos.row + d.row * step, col: piece.pos.col + d.col * step };
          if (!inBounds(pos, boardSize)) break;
          const obs = getObstacleAt(state, pos);
          if (obs) {
            if (step >= 2 && obs.kind === 'turret' && obs.owner !== piece.team) {
              moves.push({ to: pos, isAttack: true, targetKind: 'obstacle' });
            }
            break;
          }
          const occ = getPieceAt(state, pos);
          if (occ) {
            if (step >= 2 && occ.team !== piece.team) {
              moves.push({ to: pos, isAttack: true, targetKind: 'piece' });
            }
            break;
          }
        }
      }
      return moves;
    }

    case 'tf2_medic': {
      // Moves like Queen on empty squares ONLY (cannot capture via normal move)
      for (const d of ALL_EIGHT_DIRS) {
        for (let step = 1; step < boardSize; step++) {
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

    case 'tf2_heavy': {
      // Moves 1 square, CANNOT move backward; if spun-up after moving last turn, CANNOT move to empty tiles (attack only!)
      for (const d of ALL_EIGHT_DIRS) {
        const isBackward = d.row === -forwardDir;
        const pos = { row: piece.pos.row + d.row, col: piece.pos.col + d.col };
        const allowMove = !isBackward && !piece.heavySpunUp;
        tryCell(pos, allowMove, true);
      }
      return moves;
    }

    default:
      return null;
  }
}

export function tf2AbilityTargetProvider(
  state: GameState,
  piece: Piece,
  abilityDef: AbilityDefinition
): { handled: boolean; canUse?: boolean; reason?: string; targets?: Pos[] } {
  if (!abilityDef.id.startsWith('tf2_')) return { handled: false };
  const boardSize = getBoardSize(state);

  switch (abilityDef.id) {
    case 'tf2_double_dash': {
      // Scout: move exactly 2 squares in any of 8 dirs (no capture, unobstructed)
      const targets: Pos[] = [];
      for (const d of ALL_EIGHT_DIRS) {
        const mid = { row: piece.pos.row + d.row, col: piece.pos.col + d.col };
        const dst = { row: piece.pos.row + d.row * 2, col: piece.pos.col + d.col * 2 };
        if (isCellFree(state, mid) && isCellFree(state, dst)) {
          targets.push(dst);
        }
      }
      return { handled: true, targets };
    }

    case 'tf2_disguise': {
      return { handled: true, canUse: true, targets: [{ ...piece.pos }] };
    }

    case 'tf2_build_turret': {
      const targets: Pos[] = [];
      for (const d of ALL_EIGHT_DIRS) {
        const p = { row: piece.pos.row + d.row, col: piece.pos.col + d.col };
        if (isCellFree(state, p)) targets.push(p);
      }
      return { handled: true, targets };
    }

    case 'tf2_detonate': {
      return { handled: true, canUse: true, targets: [{ ...piece.pos }] };
    }

    case 'tf2_sticky_jump': {
      if (piece.stickyJumpUsed) {
        return { handled: true, canUse: false, reason: 'Липучий прыжок уже использован в этой партии', targets: [] };
      }
      return { handled: true, canUse: true, targets: [{ ...piece.pos }] };
    }

    case 'tf2_anchor_scope': {
      if (piece.sniperAnchored) {
        return { handled: true, canUse: false, reason: 'Снайпер уже засел в засаде', targets: [] };
      }
      return { handled: true, canUse: true, targets: [{ ...piece.pos }] };
    }

    case 'tf2_swap': {
      const allies = state.pieces.filter((p) => p.team === piece.team);
      if (allies.length < 2) {
        return { handled: true, canUse: false, reason: 'Нужно минимум 2 союзные фигуры для перестановки', targets: [] };
      }
      return { handled: true, targets: allies.map((a) => ({ ...a.pos })) };
    }

    case 'tf2_uber_charge': {
      const targets: Pos[] = [];
      for (const d of ALL_EIGHT_DIRS) {
        const p = { row: piece.pos.row + d.row, col: piece.pos.col + d.col };
        if (!inBounds(p, boardSize)) continue;
        const occ = getPieceAt(state, p);
        if (occ && occ.team !== piece.team) targets.push(p);
      }
      return { handled: true, targets };
    }

    case 'tf2_minigun': {
      const targets: Pos[] = [];
      for (const d of ALL_EIGHT_DIRS) {
        for (let step = 1; step <= 2; step++) {
          const p = { row: piece.pos.row + d.row * step, col: piece.pos.col + d.col * step };
          if (!inBounds(p, boardSize)) break;
          const obs = getObstacleAt(state, p);
          if (obs) {
            if (obs.kind === 'turret' && obs.owner !== piece.team) targets.push(p);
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

    default:
      return { handled: false };
  }
}

export function tf2AbilityExecutor(
  state: GameState,
  piece: Piece,
  abilityDef: AbilityDefinition,
  targetPos: Pos | undefined,
  secondaryTarget: Pos | undefined,
  events: GameEvent[]
): { handled: boolean; ok: boolean; consumedTurnAction: boolean } {
  if (!abilityDef.id.startsWith('tf2_')) {
    return { handled: false, ok: false, consumedTurnAction: false };
  }
  const boardSize = getBoardSize(state);

  switch (abilityDef.id) {
    case 'tf2_double_dash': {
      if (!targetPos) return { handled: true, ok: false, consumedTurnAction: false };
      const from = { ...piece.pos };
      piece.pos = { ...targetPos };
      piece.hasMoved = true;
      piece.cooldowns[abilityDef.id] = abilityDef.cooldown;
      state.stats.abilitiesUsed += 1;
      state.lastMove = { from, to: { ...targetPos }, kind: 'move', pieceId: piece.id };

      // Check Scout promotion to Spy on last rank!
      if (
        (piece.team === 'white' && piece.pos.row === 0) ||
        (piece.team === 'black' && piece.pos.row === boardSize - 1)
      ) {
        promoteScoutToSpy(state, piece, events);
      }

      events.push(
        { type: 'move', pieceId: piece.id, from, to: { ...targetPos }, sandevistan: true },
        { type: 'floating_text', pos: { ...targetPos }, text: 'ДВОЙНОЙ РЫВОК!', color: 'cyan' },
        { type: 'sound', sfx: 'sandevistan' }
      );
      addLog(
        state,
        `Скаут совершил Двойной рывок: ${formatCoord(from, boardSize)} → ${formatCoord(targetPos, boardSize)}!`,
        'ability'
      );
      return { handled: true, ok: true, consumedTurnAction: true };
    }

    case 'tf2_disguise': {
      piece.disguisedTurns = 2;
      piece.cooldowns[abilityDef.id] = abilityDef.cooldown;
      state.stats.abilitiesUsed += 1;
      events.push(
        { type: 'vfx_burst', kind: 'shadow_step', pos: { ...piece.pos } },
        { type: 'floating_text', pos: { ...piece.pos }, text: 'МАСКИРОВКА!', color: 'violet' },
        { type: 'sound', sfx: 'shadowStep' }
      );
      addLog(state, 'Шпион активировал Маскировку (1 ход неуязвимости к обычным атакам)!', 'ability');
      return { handled: true, ok: true, consumedTurnAction: true };
    }

    case 'tf2_build_turret': {
      if (!targetPos || !isCellFree(state, targetPos)) {
        return { handled: true, ok: false, consumedTurnAction: false };
      }
      piece.cooldowns[abilityDef.id] = abilityDef.cooldown;
      state.stats.abilitiesUsed += 1;
      state.obstacles.push({
        id: nextUid(state, 'turret'),
        pos: { ...targetPos },
        owner: piece.team,
        turnsRemaining: 4,
        kind: 'turret',
        sourcePieceId: piece.id,
      });
      events.push(
        { type: 'vfx_burst', kind: 'obsidian', pos: { ...targetPos } },
        { type: 'floating_text', pos: { ...targetPos }, text: 'ТУРЕЛЬ!', color: 'amber' },
        { type: 'sound', sfx: 'obsidian' }
      );
      addLog(state, `Инженер установил Турель на ${formatCoord(targetPos, boardSize)} (4 хода)!`, 'ability');
      return { handled: true, ok: true, consumedTurnAction: true };
    }

    case 'tf2_detonate': {
      const origin = { ...piece.pos };
      state.stats.abilitiesUsed += 1;
      events.push(
        { type: 'vfx_burst', kind: 'phase2', pos: origin },
        { type: 'floating_text', pos: origin, text: 'ПОДРЫВ!', color: 'red' },
        { type: 'sound', sfx: 'bossRoar' }
      );
      const targets = state.pieces.filter(
        (p) => p.id !== piece.id && chebyshevDist(p.pos, origin) <= 1
      );
      // Remove Demoman himself first
      state.pieces = state.pieces.filter((p) => p.id !== piece.id);
      for (const t of targets) {
        if (state.winner) break;
        const alive = state.pieces.find((p) => p.id === t.id);
        if (alive) {
          eliminateChessPiece(state, alive, piece, events, 'Подрыв Подрывника', {
            isExplosion: true,
            isIndirect: true,
          });
        }
      }
      addLog(state, `Подрывник взорвал себя на ${formatCoord(origin, boardSize)}!`, 'warning');
      return { handled: true, ok: true, consumedTurnAction: true };
    }

    case 'tf2_sticky_jump': {
      piece.stickyJumpReady = true;
      piece.stickyJumpUsed = true;
      piece.cooldowns[abilityDef.id] = 99;
      state.stats.abilitiesUsed += 1;
      events.push(
        { type: 'vfx_burst', kind: 'revive', pos: { ...piece.pos } },
        { type: 'floating_text', pos: { ...piece.pos }, text: 'ЛИПУЧКА ГОТОВА!', color: 'amber' },
        { type: 'sound', sfx: 'obsidian' }
      );
      addLog(state, 'Подрывник заложил липучку — на следующем ходу доступен прыжок 3+1!', 'ability');
      return { handled: true, ok: true, consumedTurnAction: true };
    }

    case 'tf2_anchor_scope': {
      piece.sniperAnchored = true;
      piece.cooldowns[abilityDef.id] = abilityDef.cooldown;
      state.stats.abilitiesUsed += 1;
      events.push(
        { type: 'vfx_burst', kind: 'hit', pos: { ...piece.pos } },
        { type: 'floating_text', pos: { ...piece.pos }, text: 'В ЗАСАДЕ!', color: 'amber' },
        { type: 'sound', sfx: 'uiClick' }
      );
      addLog(state, 'Снайпер засел в засаде — на следующем ходу стреляет до края доски!', 'ability');
      return { handled: true, ok: true, consumedTurnAction: true };
    }

    case 'tf2_swap': {
      if (!targetPos) return { handled: true, ok: false, consumedTurnAction: false };
      const first = getPieceAt(state, targetPos);
      if (!first || first.team !== piece.team) {
        return { handled: true, ok: false, consumedTurnAction: false };
      }
      const second = secondaryTarget ? getPieceAt(state, secondaryTarget) : undefined;
      if (!second || second.team !== piece.team || second.id === first.id) {
        return { handled: true, ok: false, consumedTurnAction: false };
      }

      const posA = { ...first.pos };
      const posB = { ...second.pos };
      first.pos = posB;
      second.pos = posA;
      piece.cooldowns[abilityDef.id] = abilityDef.cooldown;
      state.stats.abilitiesUsed += 1;
      state.lastMove = { from: posA, to: posB, kind: 'swap', pieceId: first.id };

      events.push(
        { type: 'vfx_beam', kind: 'shadow_step', from: posA, to: posB },
        { type: 'floating_text', pos: posB, text: 'ПЕРЕСТАНОВКА!', color: 'lime' },
        { type: 'sound', sfx: 'shadowStep' }
      );
      addLog(
        state,
        `Медик поменял местами ${getPieceDef(first).name} и ${getPieceDef(second).name}!`,
        'ability'
      );
      return { handled: true, ok: true, consumedTurnAction: true };
    }

    case 'tf2_uber_charge': {
      if (!targetPos) return { handled: true, ok: false, consumedTurnAction: false };
      const victim = getPieceAt(state, targetPos);
      if (!victim || victim.team === piece.team) {
        return { handled: true, ok: false, consumedTurnAction: false };
      }
      piece.cooldowns[abilityDef.id] = abilityDef.cooldown;
      state.stats.abilitiesUsed += 1;
      events.push(
        { type: 'vfx_beam', kind: 'laser', from: { ...piece.pos }, to: { ...targetPos } },
        { type: 'floating_text', pos: { ...targetPos }, text: 'УБЕР-ЗАРЯД!', color: 'cyan' },
        { type: 'sound', sfx: 'laser' }
      );
      eliminateChessPiece(state, victim, piece, events, 'Убер-заряд Медика');
      return { handled: true, ok: true, consumedTurnAction: true };
    }

    case 'tf2_minigun': {
      if (!targetPos) return { handled: true, ok: false, consumedTurnAction: false };
      piece.cooldowns[abilityDef.id] = abilityDef.cooldown;
      piece.heavySpunUp = false;
      state.stats.abilitiesUsed += 1;
      events.push(
        { type: 'vfx_beam', kind: 'wall_laser', from: { ...piece.pos }, to: { ...targetPos } },
        { type: 'floating_text', pos: { ...targetPos }, text: 'МИНИГАН!', color: 'red' },
        { type: 'sound', sfx: 'laser' }
      );
      const obs = getObstacleAt(state, targetPos);
      if (obs && obs.kind === 'turret' && obs.owner !== piece.team) {
        state.obstacles = state.obstacles.filter((o) => o.id !== obs.id);
        addLog(state, 'Пулемётчик расстрелял вражескую турель!', 'damage');
      } else {
        const victim = getPieceAt(state, targetPos);
        if (victim && victim.team !== piece.team) {
          eliminateChessPiece(state, victim, piece, events, 'Миниган Пулемётчика');
        }
      }
      return { handled: true, ok: true, consumedTurnAction: true };
    }

    default:
      return { handled: false, ok: false, consumedTurnAction: false };
  }
}

export function promoteScoutToSpy(state: GameState, piece: Piece, events: GameEvent[]): void {
  piece.unitId = 'tf2_spy';
  piece.type = 'queen';
  piece.cooldowns = {};
  events.push(
    { type: 'vfx_burst', kind: 'revive', pos: { ...piece.pos } },
    { type: 'floating_text', pos: { ...piece.pos }, text: 'ШПИОН!', color: 'violet' },
    { type: 'sound', sfx: 'revive' }
  );
  addLog(
    state,
    `Скаут дошёл до края доски и превратился в Шпиона (${formatCoord(piece.pos, getBoardSize(state))})!`,
    'ability'
  );
}

/**
 * End-of-turn Engineer Turret auto-fire: each turret owned by `team` shoots 1 adjacent orthogonal enemy.
 */
export function tickTurretsForTeam(state: GameState, team: Team, events: GameEvent[]): void {
  const boardSize = getBoardSize(state);
  const turrets = state.obstacles.filter((o) => o.kind === 'turret' && (o.owner === team || o.owner === 'neutral'));

  for (const turret of turrets) {
    if (state.winner) break;
    for (const d of ORTHO_DIRS) {
      const p = { row: turret.pos.row + d.row, col: turret.pos.col + d.col };
      if (!inBounds(p, boardSize)) continue;
      const target = getPieceAt(state, p);
      if (target && (turret.owner === 'neutral' || target.team !== turret.owner)) {
        events.push(
          { type: 'vfx_beam', kind: 'wall_laser', from: { ...turret.pos }, to: { ...p } },
          { type: 'floating_text', pos: { ...p }, text: 'ТУРЕЛЬ!', color: 'amber' },
          { type: 'sound', sfx: 'laser' }
        );
        eliminateChessPiece(state, target, null, events, 'Авто-турель Инженера', {
          isIndirect: true,
        });
        break; // 1 shot per turret per turn
      }
    }
  }
}

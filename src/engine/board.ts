import { BossState, GameState, Minion, Obstacle, Piece, Pos } from './types';

export const BOARD_SIZE = 8;

export const FILE_LABELS = ['a', 'b', 'c', 'd', 'e', 'f', 'g', 'h'] as const;
export const RANK_LABELS = ['8', '7', '6', '5', '4', '3', '2', '1'] as const;

export const ORTHO_DIRS: readonly Pos[] = [
  { row: -1, col: 0 },
  { row: 1, col: 0 },
  { row: 0, col: -1 },
  { row: 0, col: 1 },
];

export const DIAG_DIRS: readonly Pos[] = [
  { row: -1, col: -1 },
  { row: -1, col: 1 },
  { row: 1, col: -1 },
  { row: 1, col: 1 },
];

export const ALL_EIGHT_DIRS: readonly Pos[] = [...ORTHO_DIRS, ...DIAG_DIRS];

export const KNIGHT_DELTAS: readonly Pos[] = [
  { row: -2, col: -1 },
  { row: -2, col: 1 },
  { row: -1, col: -2 },
  { row: -1, col: 2 },
  { row: 1, col: -2 },
  { row: 1, col: 2 },
  { row: 2, col: -1 },
  { row: 2, col: 1 },
];

export function inBounds(pos: Pos): boolean {
  return pos.row >= 0 && pos.row < BOARD_SIZE && pos.col >= 0 && pos.col < BOARD_SIZE;
}

export function samePos(a: Pos, b: Pos): boolean {
  return a.row === b.row && a.col === b.col;
}

export function posKey(pos: Pos): string {
  return `${pos.row},${pos.col}`;
}

export function formatCoord(pos: Pos): string {
  if (!inBounds(pos)) return '??';
  return `${FILE_LABELS[pos.col]}${RANK_LABELS[pos.row]}`;
}

export function chebyshevDist(a: Pos, b: Pos): number {
  return Math.max(Math.abs(a.row - b.row), Math.abs(a.col - b.col));
}

export function manhattanDist(a: Pos, b: Pos): number {
  return Math.abs(a.row - b.row) + Math.abs(a.col - b.col);
}

export function getBossCells(boss: BossState | null): Pos[] {
  if (!boss) return [];
  const cells: Pos[] = [];
  for (let r = boss.pos.row; r < boss.pos.row + boss.height; r++) {
    for (let c = boss.pos.col; c < boss.pos.col + boss.width; c++) {
      if (r >= 0 && r < BOARD_SIZE && c >= 0 && c < BOARD_SIZE) {
        cells.push({ row: r, col: c });
      }
    }
  }
  return cells;
}

export function isBossAt(boss: BossState | null, pos: Pos): boolean {
  if (!boss) return false;
  return (
    pos.row >= boss.pos.row &&
    pos.row < boss.pos.row + boss.height &&
    pos.col >= boss.pos.col &&
    pos.col < boss.pos.col + boss.width
  );
}

export function getPieceAt(state: GameState, pos: Pos): Piece | undefined {
  return state.pieces.find((p) => samePos(p.pos, pos));
}

export function getObstacleAt(state: GameState, pos: Pos): Obstacle | undefined {
  return state.obstacles.find((o) => samePos(o.pos, pos));
}

export function getMinionAt(state: GameState, pos: Pos): Minion | undefined {
  return state.minions.find((m) => samePos(m.pos, pos));
}

export function isCellFree(state: GameState, pos: Pos, ignorePieceId?: string): boolean {
  if (!inBounds(pos)) return false;
  if (isBossAt(state.boss, pos)) return false;
  if (state.obstacles.some((o) => samePos(o.pos, pos))) return false;
  if (state.minions.some((m) => samePos(m.pos, pos))) return false;
  if (state.pieces.some((p) => p.id !== ignorePieceId && samePos(p.pos, pos))) return false;
  return true;
}

export function getTelegraphedCellKeys(state: GameState): Set<string> {
  const keys = new Set<string>();
  if (!state.boss) return keys;
  for (const t of state.boss.telegraphs) {
    for (const c of t.cells) {
      keys.add(posKey(c));
    }
  }
  return keys;
}

export function isCellTelegraphed(state: GameState, pos: Pos): boolean {
  if (!state.boss) return false;
  for (const t of state.boss.telegraphs) {
    if (t.cells.some((c) => samePos(c, pos))) return true;
  }
  return false;
}

/**
 * Deterministic LCG random helper stored on GameState so tests are 100% reproducible.
 */
export function nextRandom(state: GameState): number {
  const next = (Math.imul(state.rngState, 1664525) + 1013904223) >>> 0;
  state.rngState = next;
  return next / 4294967296;
}

export function pickRandom<T>(state: GameState, list: readonly T[]): T {
  const idx = Math.floor(nextRandom(state) * list.length);
  return list[Math.min(idx, list.length - 1)];
}

export function nextUid(state: GameState, prefix: string): string {
  state.nextIdCounter += 1;
  return `${prefix}-${state.nextIdCounter}`;
}

/**
 * Finds the best escape square for Michael Myers' "Undying" passive:
 * 1. Free adjacent (8-way) square OUTSIDE active red boss telegraphs.
 * 2. Any free adjacent (8-way) square.
 * 3. Nearest free square on the entire board outside active telegraphs.
 * 4. Nearest free square on the entire board overall.
 */
export function findMyersEscapeSquare(
  state: GameState,
  from: Pos,
  myersId: string
): Pos | null {
  const teleKeys = getTelegraphedCellKeys(state);

  const adjacentFree: Pos[] = [];
  for (const d of ALL_EIGHT_DIRS) {
    const candidate = { row: from.row + d.row, col: from.col + d.col };
    if (isCellFree(state, candidate, myersId)) {
      adjacentFree.push(candidate);
    }
  }

  const safeAdjacent = adjacentFree.filter((c) => !teleKeys.has(posKey(c)));
  if (safeAdjacent.length > 0) {
    return pickRandom(state, safeAdjacent);
  }
  if (adjacentFree.length > 0) {
    return pickRandom(state, adjacentFree);
  }

  // Fallback: all adjacent squares are occupied/blocked -> nearest free cell on board
  const boardFree: Pos[] = [];
  for (let r = 0; r < BOARD_SIZE; r++) {
    for (let c = 0; c < BOARD_SIZE; c++) {
      const candidate = { row: r, col: c };
      if (!samePos(candidate, from) && isCellFree(state, candidate, myersId)) {
        boardFree.push(candidate);
      }
    }
  }

  if (boardFree.length === 0) return null;

  const sortByDistance = (cells: Pos[]) =>
    [...cells].sort((a, b) => {
      const mDiff = manhattanDist(from, a) - manhattanDist(from, b);
      if (mDiff !== 0) return mDiff;
      return chebyshevDist(from, a) - chebyshevDist(from, b);
    });

  const safeBoard = boardFree.filter((c) => !teleKeys.has(posKey(c)));
  if (safeBoard.length > 0) {
    return sortByDistance(safeBoard)[0];
  }
  return sortByDistance(boardFree)[0];
}

export function cloneState(state: GameState): GameState {
  return {
    ...state,
    pieces: state.pieces.map((p) => ({
      ...p,
      pos: { ...p.pos },
      cooldowns: { ...p.cooldowns },
    })),
    obstacles: state.obstacles.map((o) => ({ ...o, pos: { ...o.pos } })),
    minions: state.minions.map((m) => ({ ...m, pos: { ...m.pos } })),
    boss: state.boss
      ? {
          ...state.boss,
          pos: { ...state.boss.pos },
          telegraphs: state.boss.telegraphs.map((t) => ({
            ...t,
            cells: t.cells.map((c) => ({ ...c })),
          })),
        }
      : null,
    log: [...state.log],
    stats: { ...state.stats },
  };
}

export function addLog(
  state: GameState,
  text: string,
  tone: GameState['log'][number]['tone'] = 'info'
): void {
  const entry = {
    id: nextUid(state, 'log'),
    turn: state.turnNumber,
    text,
    tone,
  };
  state.log = [entry, ...state.log].slice(0, 40);
}

import {
  BoardSize,
  BoardZone,
  BossState,
  GameState,
  Minion,
  NeutralEntity,
  Obstacle,
  Piece,
  Pos,
} from './types';

export const BOARD_SIZE = 8;

const ALL_FILE_LABELS = ['a', 'b', 'c', 'd', 'e', 'f', 'g', 'h', 'i', 'j', 'k', 'l'] as const;

export const FILE_LABELS = ['a', 'b', 'c', 'd', 'e', 'f', 'g', 'h'] as const;
export const RANK_LABELS = ['8', '7', '6', '5', '4', '3', '2', '1'] as const;

export function getBoardSize(state?: { boardSize?: BoardSize } | null): BoardSize {
  const s = state?.boardSize;
  return s === 6 || s === 8 || s === 10 || s === 12 ? s : 8;
}

export function getFileLabels(size: BoardSize = 8): string[] {
  return ALL_FILE_LABELS.slice(0, size) as unknown as string[];
}

export function getRankLabels(size: BoardSize = 8): string[] {
  return Array.from({ length: size }, (_, i) => String(size - i));
}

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

export const EXTENDED_KNIGHT_DELTAS: readonly Pos[] = [
  { row: -3, col: -1 },
  { row: -3, col: 1 },
  { row: -1, col: -3 },
  { row: -1, col: 3 },
  { row: 1, col: -3 },
  { row: 1, col: 3 },
  { row: 3, col: -1 },
  { row: 3, col: 1 },
];

export function inBounds(pos: Pos, size: number = BOARD_SIZE): boolean {
  return pos.row >= 0 && pos.row < size && pos.col >= 0 && pos.col < size;
}

export function samePos(a: Pos, b: Pos): boolean {
  return a.row === b.row && a.col === b.col;
}

export function posKey(pos: Pos): string {
  return `${pos.row},${pos.col}`;
}

export function formatCoord(pos: Pos, size: BoardSize = 8): string {
  if (!inBounds(pos, size)) return '??';
  return `${ALL_FILE_LABELS[pos.col]}${size - pos.row}`;
}

export function chebyshevDist(a: Pos, b: Pos): number {
  return Math.max(Math.abs(a.row - b.row), Math.abs(a.col - b.col));
}

export function manhattanDist(a: Pos, b: Pos): number {
  return Math.abs(a.row - b.row) + Math.abs(a.col - b.col);
}

export function normalizeFacing(from: Pos, to: Pos, fallback: Pos): Pos {
  const dr = Math.sign(to.row - from.row);
  const dc = Math.sign(to.col - from.col);
  if (dr === 0 && dc === 0) return fallback;
  return { row: dr, col: dc };
}

export function getBossCells(boss: BossState | null, size: number = BOARD_SIZE): Pos[] {
  if (!boss) return [];
  const cells: Pos[] = [];
  for (let r = boss.pos.row; r < boss.pos.row + boss.height; r++) {
    for (let c = boss.pos.col; c < boss.pos.col + boss.width; c++) {
      if (r >= 0 && r < size && c >= 0 && c < size) {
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

export function getPieceCells(piece: Piece, size: number = BOARD_SIZE): Pos[] {
  const w = Math.max(1, piece.width ?? 1);
  const h = Math.max(1, piece.height ?? 1);
  if (w === 1 && h === 1) return [{ ...piece.pos }];
  const cells: Pos[] = [];
  for (let r = piece.pos.row; r < piece.pos.row + h; r++) {
    for (let c = piece.pos.col; c < piece.pos.col + w; c++) {
      if (r >= 0 && r < size && c >= 0 && c < size) {
        cells.push({ row: r, col: c });
      }
    }
  }
  return cells;
}

export function isPieceAt(piece: Piece, pos: Pos): boolean {
  const w = Math.max(1, piece.width ?? 1);
  const h = Math.max(1, piece.height ?? 1);
  return (
    pos.row >= piece.pos.row &&
    pos.row < piece.pos.row + h &&
    pos.col >= piece.pos.col &&
    pos.col < piece.pos.col + w
  );
}

export function getPieceCenter(piece: Piece): Pos {
  const w = Math.max(1, piece.width ?? 1);
  const h = Math.max(1, piece.height ?? 1);
  return {
    row: piece.pos.row + (h - 1) / 2,
    col: piece.pos.col + (w - 1) / 2,
  };
}

export function getPieceDistanceToPos(
  piece: Piece,
  target: Pos
): { chebyshev: number; manhattan: number; closestCell: Pos } {
  const cells = getPieceCells(piece, 12);
  let best = cells[0] ?? piece.pos;
  let bestCheb = chebyshevDist(best, target);
  let bestManh = manhattanDist(best, target);
  for (let i = 1; i < cells.length; i++) {
    const c = cells[i];
    const ch = chebyshevDist(c, target);
    const mh = manhattanDist(c, target);
    if (ch < bestCheb || (ch === bestCheb && mh < bestManh)) {
      best = c;
      bestCheb = ch;
      bestManh = mh;
    }
  }
  return { chebyshev: bestCheb, manhattan: bestManh, closestCell: best };
}

export function getPieceAt(state: GameState, pos: Pos): Piece | undefined {
  return state.pieces.find((p) => isPieceAt(p, pos));
}

export function getBossAllyAt(state: GameState, pos: Pos): Piece | undefined {
  return state.pieces.find((p) => Boolean(p.isBossAlly) && isPieceAt(p, pos));
}

export function getRaidHeroes(state: GameState): Piece[] {
  return state.pieces.filter((p) => !p.isBossAlly && !p.isPlayerAlly && p.team === 'white');
}

export function getPlayerAllies(state: GameState): Piece[] {
  return state.pieces.filter((p) => Boolean(p.isPlayerAlly));
}

export function getAllFriendlyRaidUnits(state: GameState): Piece[] {
  return state.pieces.filter((p) => !p.isBossAlly && p.team === 'white');
}

export function getBossAllies(state: GameState): Piece[] {
  return state.pieces.filter((p) => Boolean(p.isBossAlly));
}

export function getObstacleAt(state: GameState, pos: Pos): Obstacle | undefined {
  return state.obstacles.find((o) => samePos(o.pos, pos));
}

export function getMinionAt(state: GameState, pos: Pos): Minion | undefined {
  return state.minions.find((m) => samePos(m.pos, pos));
}

export function getNeutralAt(state: GameState, pos: Pos): NeutralEntity | undefined {
  return (state.neutrals ?? []).find((n) => samePos(n.pos, pos));
}

export function getZonesAt(state: GameState, pos: Pos): BoardZone[] {
  return (state.zones ?? []).filter((z) => samePos(z.pos, pos));
}

export function hasZoneKindAt(
  state: GameState,
  pos: Pos,
  kind: BoardZone['kind']
): boolean {
  return (state.zones ?? []).some((z) => z.kind === kind && samePos(z.pos, pos));
}

export function isCellFree(state: GameState, pos: Pos, ignorePieceId?: string): boolean {
  const size = getBoardSize(state);
  if (!inBounds(pos, size)) return false;
  if (isBossAt(state.boss, pos)) return false;
  if (state.obstacles.some((o) => samePos(o.pos, pos))) return false;
  if (hasZoneKindAt(state, pos, 'scorched_lava')) return false;
  if (state.minions.some((m) => samePos(m.pos, pos))) return false;
  if ((state.neutrals ?? []).some((n) => samePos(n.pos, pos))) return false;
  if (state.pieces.some((p) => p.id !== ignorePieceId && isPieceAt(p, pos))) return false;
  return true;
}

export function isFootprintFree(
  state: GameState,
  topLeft: Pos,
  width: number,
  height: number,
  ignorePieceId?: string
): boolean {
  const size = getBoardSize(state);
  if (
    topLeft.row < 0 ||
    topLeft.col < 0 ||
    topLeft.row + height > size ||
    topLeft.col + width > size
  ) {
    return false;
  }
  for (let r = topLeft.row; r < topLeft.row + height; r++) {
    for (let c = topLeft.col; c < topLeft.col + width; c++) {
      if (!isCellFree(state, { row: r, col: c }, ignorePieceId)) {
        return false;
      }
    }
  }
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
 * Deterministic LCG random helper stored on GameState so P2P & unit tests are 100% reproducible.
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
 * Finds the best escape square for Michael Myers' "Undying" / Jebus' "Salvation" passive:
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
  const size = getBoardSize(state);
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
  for (let r = 0; r < size; r++) {
    for (let c = 0; c < size; c++) {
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

export function clonePiece(p: Piece): Piece {
  return {
    ...p,
    pos: { ...p.pos },
    cooldowns: { ...p.cooldowns },
    facing: p.facing ? { ...p.facing } : undefined,
    hypnotizedDir: p.hypnotizedDir ? { ...p.hypnotizedDir } : p.hypnotizedDir,
    sniperAimLine: p.sniperAimLine
      ? {
          dir: { ...p.sniperAimLine.dir },
          cells: p.sniperAimLine.cells.map((c) => ({ ...c })),
        }
      : p.sniperAimLine,
  };
}

export function cloneState(state: GameState): GameState {
  return {
    ...state,
    factions: { ...(state.factions ?? { white: 'crossover', black: 'crossover' }) },
    modifiers: {
      ...(state.modifiers ?? {
        randomEvents: 'off',
        twoLives: false,
        madnessRules: false,
        corpsesEnabled: false,
      }),
    },
    pieces: state.pieces.map(clonePiece),
    obstacles: state.obstacles.map((o) => ({ ...o, pos: { ...o.pos } })),
    zones: (state.zones ?? []).map((z) => ({ ...z, pos: { ...z.pos } })),
    neutrals: (state.neutrals ?? []).map((n) => ({ ...n, pos: { ...n.pos } })),
    pendingRevives: (state.pendingRevives ?? []).map((r) => ({
      ...r,
      piece: clonePiece(r.piece),
      preferredPos: { ...r.preferredPos },
    })),
    fallenPieces: (state.fallenPieces ?? []).map((f) => ({ ...f })),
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
    lastMove: state.lastMove
      ? {
          ...state.lastMove,
          from: { ...state.lastMove.from },
          to: { ...state.lastMove.to },
        }
      : null,
    log: [...state.log],
    stats: { ...state.stats },
    consecutiveLosses: { ...(state.consecutiveLosses ?? { white: 0, black: 0 }) },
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
  state.log = [entry, ...state.log].slice(0, 50);
}

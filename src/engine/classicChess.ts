/**
 * Completely isolated Classic FIDE Chess engine for Secret Mode #1 («Обычные шахматы»).
 * Zero dependencies on Board Breakers abilities, HP, bosses, events, or factions.
 *
 * Implements 100% standard rules:
 * - Legal moves for all 6 pieces with strict king-safety filtering
 * - Check, Checkmate, Stalemate, Insufficient Material, 50-move rule & Threefold Repetition
 * - Kingside & Queenside Castling (verifying untouched king/rook, empty path, non-attacked squares)
 * - En Passant (including horizontal-pin king-safety verification)
 * - Pawn Promotion with choice (Queen / Rook / Bishop / Knight)
 * - Compact Classical AI: Negamax + Alpha-Beta + MVV-LVA + 2-ply Quiescence
 *   using Tomasz Michniewski's Simplified Evaluation Function PSTs (Chessprogramming Wiki).
 */

export type ClassicColor = 'white' | 'black';
export type ClassicPieceKind = 'king' | 'queen' | 'rook' | 'bishop' | 'knight' | 'pawn';
export type PromotionPieceKind = 'queen' | 'rook' | 'bishop' | 'knight';

export interface ClassicPiece {
  color: ClassicColor;
  kind: ClassicPieceKind;
}

export interface ClassicPos {
  row: number; // 0 = rank 8, 7 = rank 1
  col: number; // 0 = file a, 7 = file h
}

export interface CastlingRights {
  whiteKingside: boolean;
  whiteQueenside: boolean;
  blackKingside: boolean;
  blackQueenside: boolean;
}

export interface ClassicMove {
  from: ClassicPos;
  to: ClassicPos;
  piece: ClassicPieceKind;
  captured?: ClassicPieceKind;
  promotion?: PromotionPieceKind;
  isCastle?: 'kingside' | 'queenside';
  isEnPassant?: boolean;
  san?: string;
}

export type ClassicGameStatus =
  | 'playing'
  | 'check'
  | 'checkmate'
  | 'stalemate'
  | 'draw_insufficient'
  | 'draw_fifty_move'
  | 'draw_threefold';

export interface ClassicChessState {
  board: (ClassicPiece | null)[][];
  turn: ClassicColor;
  castling: CastlingRights;
  enPassantTarget: ClassicPos | null;
  halfMoveClock: number;
  fullMoveNumber: number;
  status: ClassicGameStatus;
  winner: ClassicColor | 'draw' | null;
  inCheckColor: ClassicColor | null;
  lastMove: ClassicMove | null;
  moveHistory: ClassicMove[];
  capturedByWhite: ClassicPieceKind[];
  capturedByBlack: ClassicPieceKind[];
  positionCounts: Record<string, number>;
}

const FILES = 'abcdefgh';
const PROMOTION_KINDS: readonly PromotionPieceKind[] = ['queen', 'rook', 'bishop', 'knight'];
const KNIGHT_OFFSETS: readonly [number, number][] = [
  [-2, -1], [-2, 1], [-1, -2], [-1, 2],
  [1, -2], [1, 2], [2, -1], [2, 1],
];
const KING_OFFSETS: readonly [number, number][] = [
  [-1, -1], [-1, 0], [-1, 1],
  [0, -1],           [0, 1],
  [1, -1],  [1, 0],  [1, 1],
];
const DIAG_DIRS: readonly [number, number][] = [[-1, -1], [-1, 1], [1, -1], [1, 1]];
const ORTHO_DIRS: readonly [number, number][] = [[-1, 0], [1, 0], [0, -1], [0, 1]];

export function oppositeColor(color: ClassicColor): ClassicColor {
  return color === 'white' ? 'black' : 'white';
}

export function inClassicBounds(row: number, col: number): boolean {
  return row >= 0 && row < 8 && col >= 0 && col < 8;
}

export function formatClassicSquare(pos: ClassicPos): string {
  return `${FILES[pos.col] ?? 'a'}${8 - pos.row}`;
}

function cloneBoard(board: (ClassicPiece | null)[][]): (ClassicPiece | null)[][] {
  return board.map((row) => row.map((cell) => (cell ? { ...cell } : null)));
}

function computePositionKey(
  board: (ClassicPiece | null)[][],
  turn: ClassicColor,
  castling: CastlingRights,
  enPassantTarget: ClassicPos | null
): string {
  let rows = '';
  for (let r = 0; r < 8; r++) {
    let empty = 0;
    for (let c = 0; c < 8; c++) {
      const p = board[r][c];
      if (!p) {
        empty += 1;
      } else {
        if (empty > 0) {
          rows += String(empty);
          empty = 0;
        }
        const ch =
          p.kind === 'knight'
            ? 'n'
            : p.kind[0];
        rows += p.color === 'white' ? ch.toUpperCase() : ch;
      }
    }
    if (empty > 0) rows += String(empty);
    if (r < 7) rows += '/';
  }
  const cStr =
    `${castling.whiteKingside ? 'K' : ''}${castling.whiteQueenside ? 'Q' : ''}` +
    `${castling.blackKingside ? 'k' : ''}${castling.blackQueenside ? 'q' : ''}` || '-';
  const epStr = enPassantTarget ? formatClassicSquare(enPassantTarget) : '-';
  return `${rows} ${turn[0]} ${cStr} ${epStr}`;
}

export function createInitialClassicChessState(): ClassicChessState {
  return createClassicStateFromFen('rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQkq - 0 1');
}

/**
 * Loads any valid standard FEN position into a complete ClassicChessState.
 */
export function createClassicStateFromFen(fen: string): ClassicChessState {
  const parts = fen.trim().split(/\s+/);
  const placement = parts[0] ?? 'rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR';
  const turn: ClassicColor = parts[1] === 'b' ? 'black' : 'white';
  const castlingStr = parts[2] ?? '-';
  const epStr = parts[3] ?? '-';
  const halfMoveClock = Number.parseInt(parts[4] ?? '0', 10) || 0;
  const fullMoveNumber = Math.max(1, Number.parseInt(parts[5] ?? '1', 10) || 1);

  const board: (ClassicPiece | null)[][] = Array.from({ length: 8 }, () =>
    Array.from({ length: 8 }, () => null)
  );

  const fenRows = placement.split('/');
  const charToKind: Record<string, ClassicPieceKind> = {
    p: 'pawn',
    n: 'knight',
    b: 'bishop',
    r: 'rook',
    q: 'queen',
    k: 'king',
  };

  for (let r = 0; r < 8 && r < fenRows.length; r++) {
    let c = 0;
    for (const ch of fenRows[r]) {
      if (ch >= '1' && ch <= '8') {
        c += Number(ch);
      } else {
        const lower = ch.toLowerCase();
        const kind = charToKind[lower];
        if (kind && c < 8) {
          board[r][c] = { color: ch === lower ? 'black' : 'white', kind };
          c += 1;
        }
      }
    }
  }

  const castling: CastlingRights = {
    whiteKingside: castlingStr.includes('K'),
    whiteQueenside: castlingStr.includes('Q'),
    blackKingside: castlingStr.includes('k'),
    blackQueenside: castlingStr.includes('q'),
  };

  let enPassantTarget: ClassicPos | null = null;
  if (/^[a-h][1-8]$/.test(epStr)) {
    enPassantTarget = {
      row: 8 - Number(epStr[1]),
      col: FILES.indexOf(epStr[0]),
    };
  }

  const posKey = computePositionKey(board, turn, castling, enPassantTarget);
  const state: ClassicChessState = {
    board,
    turn,
    castling,
    enPassantTarget,
    halfMoveClock,
    fullMoveNumber,
    status: 'playing',
    winner: null,
    inCheckColor: null,
    lastMove: null,
    moveHistory: [],
    capturedByWhite: [],
    capturedByBlack: [],
    positionCounts: { [posKey]: 1 },
  };

  return finalizeStatus(state);
}

export function findKingPos(board: (ClassicPiece | null)[][], color: ClassicColor): ClassicPos | null {
  for (let r = 0; r < 8; r++) {
    for (let c = 0; c < 8; c++) {
      const p = board[r][c];
      if (p && p.color === color && p.kind === 'king') {
        return { row: r, col: c };
      }
    }
  }
  return null;
}

/**
 * Checks if `target` square is attacked by any piece of `byColor`.
 */
export function isSquareAttacked(
  board: (ClassicPiece | null)[][],
  target: ClassicPos,
  byColor: ClassicColor
): boolean {
  // 1. Pawn attacks
  const pawnSourceRow = byColor === 'white' ? target.row + 1 : target.row - 1;
  if (pawnSourceRow >= 0 && pawnSourceRow < 8) {
    for (const dc of [-1, 1]) {
      const pc = target.col + dc;
      if (pc >= 0 && pc < 8) {
        const p = board[pawnSourceRow][pc];
        if (p && p.color === byColor && p.kind === 'pawn') return true;
      }
    }
  }

  // 2. Knight attacks
  for (const [dr, dc] of KNIGHT_OFFSETS) {
    const nr = target.row + dr;
    const nc = target.col + dc;
    if (!inClassicBounds(nr, nc)) continue;
    const p = board[nr][nc];
    if (p && p.color === byColor && p.kind === 'knight') return true;
  }

  // 3. King attacks
  for (const [dr, dc] of KING_OFFSETS) {
    const nr = target.row + dr;
    const nc = target.col + dc;
    if (!inClassicBounds(nr, nc)) continue;
    const p = board[nr][nc];
    if (p && p.color === byColor && p.kind === 'king') return true;
  }

  // 4. Diagonal sliders (Bishop / Queen)
  for (const [dr, dc] of DIAG_DIRS) {
    let nr = target.row + dr;
    let nc = target.col + dc;
    while (inClassicBounds(nr, nc)) {
      const p = board[nr][nc];
      if (p) {
        if (p.color === byColor && (p.kind === 'bishop' || p.kind === 'queen')) return true;
        break;
      }
      nr += dr;
      nc += dc;
    }
  }

  // 5. Orthogonal sliders (Rook / Queen)
  for (const [dr, dc] of ORTHO_DIRS) {
    let nr = target.row + dr;
    let nc = target.col + dc;
    while (inClassicBounds(nr, nc)) {
      const p = board[nr][nc];
      if (p) {
        if (p.color === byColor && (p.kind === 'rook' || p.kind === 'queen')) return true;
        break;
      }
      nr += dr;
      nc += dc;
    }
  }

  return false;
}

export function isColorInCheck(board: (ClassicPiece | null)[][], color: ClassicColor): boolean {
  const king = findKingPos(board, color);
  if (!king) return false;
  return isSquareAttacked(board, king, oppositeColor(color));
}

function applyMoveToBoardMut(
  board: (ClassicPiece | null)[][],
  move: ClassicMove,
  color: ClassicColor
): void {
  const moving = board[move.from.row][move.from.col];
  if (!moving) return;

  board[move.from.row][move.from.col] = null;

  if (move.isEnPassant) {
    board[move.from.row][move.to.col] = null;
  }

  if (move.isCastle) {
    const row = color === 'white' ? 7 : 0;
    if (move.isCastle === 'kingside') {
      board[row][5] = board[row][7];
      board[row][7] = null;
    } else {
      board[row][3] = board[row][0];
      board[row][0] = null;
    }
  }

  board[move.to.row][move.to.col] = {
    color,
    kind: move.promotion ?? moving.kind,
  };
}

function generatePseudoLegalMovesForSquare(
  state: ClassicChessState,
  row: number,
  col: number
): ClassicMove[] {
  const piece = state.board[row][col];
  if (!piece || piece.color !== state.turn) return [];

  const moves: ClassicMove[] = [];
  const enemy = oppositeColor(piece.color);
  const from: ClassicPos = { row, col };

  switch (piece.kind) {
    case 'pawn': {
      const dir = piece.color === 'white' ? -1 : 1;
      const startRow = piece.color === 'white' ? 6 : 1;
      const promoRow = piece.color === 'white' ? 0 : 7;

      const pushOrPromote = (to: ClassicPos, captured?: ClassicPieceKind) => {
        if (to.row === promoRow) {
          for (const promotion of PROMOTION_KINDS) {
            moves.push({ from, to, piece: 'pawn', captured, promotion });
          }
        } else {
          moves.push({ from, to, piece: 'pawn', captured });
        }
      };

      const r1 = row + dir;
      if (inClassicBounds(r1, col) && !state.board[r1][col]) {
        pushOrPromote({ row: r1, col });
        const r2 = row + dir * 2;
        if (row === startRow && inClassicBounds(r2, col) && !state.board[r2][col]) {
          moves.push({ from, to: { row: r2, col }, piece: 'pawn' });
        }
      }

      for (const dc of [-1, 1]) {
        const nc = col + dc;
        if (!inClassicBounds(r1, nc)) continue;
        const target = state.board[r1][nc];
        if (target && target.color === enemy) {
          pushOrPromote({ row: r1, col: nc }, target.kind);
        } else if (
          state.enPassantTarget &&
          state.enPassantTarget.row === r1 &&
          state.enPassantTarget.col === nc
        ) {
          const epPawn = state.board[row][nc];
          if (epPawn && epPawn.color === enemy && epPawn.kind === 'pawn') {
            moves.push({
              from,
              to: { row: r1, col: nc },
              piece: 'pawn',
              captured: 'pawn',
              isEnPassant: true,
            });
          }
        }
      }
      break;
    }

    case 'knight': {
      for (const [dr, dc] of KNIGHT_OFFSETS) {
        const nr = row + dr;
        const nc = col + dc;
        if (!inClassicBounds(nr, nc)) continue;
        const occ = state.board[nr][nc];
        if (!occ) {
          moves.push({ from, to: { row: nr, col: nc }, piece: 'knight' });
        } else if (occ.color === enemy) {
          moves.push({ from, to: { row: nr, col: nc }, piece: 'knight', captured: occ.kind });
        }
      }
      break;
    }

    case 'bishop':
    case 'rook':
    case 'queen': {
      const dirs =
        piece.kind === 'bishop'
          ? DIAG_DIRS
          : piece.kind === 'rook'
            ? ORTHO_DIRS
            : [...DIAG_DIRS, ...ORTHO_DIRS];
      for (const [dr, dc] of dirs) {
        let nr = row + dr;
        let nc = col + dc;
        while (inClassicBounds(nr, nc)) {
          const occ = state.board[nr][nc];
          if (!occ) {
            moves.push({ from, to: { row: nr, col: nc }, piece: piece.kind });
          } else {
            if (occ.color === enemy) {
              moves.push({ from, to: { row: nr, col: nc }, piece: piece.kind, captured: occ.kind });
            }
            break;
          }
          nr += dr;
          nc += dc;
        }
      }
      break;
    }

    case 'king': {
      for (const [dr, dc] of KING_OFFSETS) {
        const nr = row + dr;
        const nc = col + dc;
        if (!inClassicBounds(nr, nc)) continue;
        const occ = state.board[nr][nc];
        if (!occ) {
          moves.push({ from, to: { row: nr, col: nc }, piece: 'king' });
        } else if (occ.color === enemy) {
          moves.push({ from, to: { row: nr, col: nc }, piece: 'king', captured: occ.kind });
        }
      }

      // Castling (Kingside & Queenside)
      const homeRow = piece.color === 'white' ? 7 : 0;
      if (row === homeRow && col === 4 && !isSquareAttacked(state.board, from, enemy)) {
        const canShort =
          piece.color === 'white' ? state.castling.whiteKingside : state.castling.blackKingside;
        const shortRook = state.board[homeRow][7];
        if (
          canShort &&
          shortRook?.kind === 'rook' &&
          shortRook.color === piece.color &&
          !state.board[homeRow][5] &&
          !state.board[homeRow][6] &&
          !isSquareAttacked(state.board, { row: homeRow, col: 5 }, enemy) &&
          !isSquareAttacked(state.board, { row: homeRow, col: 6 }, enemy)
        ) {
          moves.push({
            from,
            to: { row: homeRow, col: 6 },
            piece: 'king',
            isCastle: 'kingside',
          });
        }

        const canLong =
          piece.color === 'white' ? state.castling.whiteQueenside : state.castling.blackQueenside;
        const longRook = state.board[homeRow][0];
        if (
          canLong &&
          longRook?.kind === 'rook' &&
          longRook.color === piece.color &&
          !state.board[homeRow][1] &&
          !state.board[homeRow][2] &&
          !state.board[homeRow][3] &&
          !isSquareAttacked(state.board, { row: homeRow, col: 3 }, enemy) &&
          !isSquareAttacked(state.board, { row: homeRow, col: 2 }, enemy)
        ) {
          moves.push({
            from,
            to: { row: homeRow, col: 2 },
            piece: 'king',
            isCastle: 'queenside',
          });
        }
      }
      break;
    }
  }

  return moves;
}

/**
 * Returns all strictly legal moves (either for a single square `from` or for the entire active side).
 */
export function getLegalClassicMoves(
  state: ClassicChessState,
  from?: ClassicPos
): ClassicMove[] {
  if (state.winner !== null) return [];

  const pseudo: ClassicMove[] = [];
  if (from) {
    pseudo.push(...generatePseudoLegalMovesForSquare(state, from.row, from.col));
  } else {
    for (let r = 0; r < 8; r++) {
      for (let c = 0; c < 8; c++) {
        const p = state.board[r][c];
        if (p && p.color === state.turn) {
          pseudo.push(...generatePseudoLegalMovesForSquare(state, r, c));
        }
      }
    }
  }

  const legal: ClassicMove[] = [];
  for (const m of pseudo) {
    const copy = cloneBoard(state.board);
    applyMoveToBoardMut(copy, m, state.turn);
    if (!isColorInCheck(copy, state.turn)) {
      legal.push(m);
    }
  }
  return legal;
}

export function isInsufficientMaterial(board: (ClassicPiece | null)[][]): boolean {
  const minors: Array<{ color: ClassicColor; kind: ClassicPieceKind; squareColor: number }> = [];

  for (let r = 0; r < 8; r++) {
    for (let c = 0; c < 8; c++) {
      const p = board[r][c];
      if (!p || p.kind === 'king') continue;
      if (p.kind === 'pawn' || p.kind === 'rook' || p.kind === 'queen') {
        return false;
      }
      minors.push({ color: p.color, kind: p.kind, squareColor: (r + c) % 2 });
    }
  }

  if (minors.length <= 1) return true; // K vs K, K+B vs K, K+N vs K
  if (
    minors.length === 2 &&
    minors[0].kind === 'bishop' &&
    minors[1].kind === 'bishop' &&
    minors[0].color !== minors[1].color &&
    minors[0].squareColor === minors[1].squareColor
  ) {
    return true; // K+B vs K+B on same-colored squares
  }
  return false;
}

function finalizeStatus(state: ClassicChessState): ClassicChessState {
  const inCheck = isColorInCheck(state.board, state.turn);
  state.inCheckColor = inCheck ? state.turn : null;

  // Temporarily allow legal move generation (winner is null here)
  state.winner = null;
  const legal = getLegalClassicMoves(state);

  if (legal.length === 0) {
    if (inCheck) {
      state.status = 'checkmate';
      state.winner = oppositeColor(state.turn);
    } else {
      state.status = 'stalemate';
      state.winner = 'draw';
    }
    return state;
  }

  if (isInsufficientMaterial(state.board)) {
    state.status = 'draw_insufficient';
    state.winner = 'draw';
    return state;
  }

  if (state.halfMoveClock >= 100) {
    state.status = 'draw_fifty_move';
    state.winner = 'draw';
    return state;
  }

  const key = computePositionKey(state.board, state.turn, state.castling, state.enPassantTarget);
  if ((state.positionCounts[key] ?? 0) >= 3) {
    state.status = 'draw_threefold';
    state.winner = 'draw';
    return state;
  }

  state.status = inCheck ? 'check' : 'playing';
  state.winner = null;
  return state;
}

function formatSan(
  prevState: ClassicChessState,
  move: ClassicMove,
  nextState: ClassicChessState
): string {
  const suffix =
    nextState.status === 'checkmate' ? '#' : nextState.status === 'check' ? '+' : '';
  if (move.isCastle === 'kingside') return `O-O${suffix}`;
  if (move.isCastle === 'queenside') return `O-O-O${suffix}`;

  const pieceLetter: Record<ClassicPieceKind, string> = {
    king: 'K',
    queen: 'Q',
    rook: 'R',
    bishop: 'B',
    knight: 'N',
    pawn: '',
  };

  let disambig = '';
  if (move.piece !== 'pawn') {
    const others = getLegalClassicMoves(prevState).filter(
      (m) =>
        m.piece === move.piece &&
        m.to.row === move.to.row &&
        m.to.col === move.to.col &&
        (m.from.row !== move.from.row || m.from.col !== move.from.col)
    );
    if (others.length > 0) {
      const sameFile = others.some((m) => m.from.col === move.from.col);
      const sameRank = others.some((m) => m.from.row === move.from.row);
      if (!sameFile) {
        disambig = FILES[move.from.col] ?? '';
      } else if (!sameRank) {
        disambig = String(8 - move.from.row);
      } else {
        disambig = formatClassicSquare(move.from);
      }
    }
  } else if (move.captured) {
    disambig = FILES[move.from.col] ?? '';
  }

  const captureMark = move.captured ? 'x' : '';
  const promoStr = move.promotion ? `=${pieceLetter[move.promotion]}` : '';
  return `${pieceLetter[move.piece]}${disambig}${captureMark}${formatClassicSquare(move.to)}${promoStr}${suffix}`;
}

/**
 * Applies a legal move immutably and returns the updated ClassicChessState,
 * or null if the move is illegal.
 */
export function applyClassicMove(
  prevState: ClassicChessState,
  candidate: Pick<ClassicMove, 'from' | 'to' | 'promotion'>
): ClassicChessState | null {
  if (prevState.winner !== null) return null;

  const legal = getLegalClassicMoves(prevState, candidate.from);
  const matched = legal.find(
    (m) =>
      m.to.row === candidate.to.row &&
      m.to.col === candidate.to.col &&
      (m.promotion ?? undefined) === (candidate.promotion ?? (m.promotion ? 'queen' : undefined))
  );
  if (!matched) return null;

  const nextBoard = cloneBoard(prevState.board);
  applyMoveToBoardMut(nextBoard, matched, prevState.turn);

  // Update castling rights (king move, rook move, OR rook captured on its starting corner!)
  const nextCastling: CastlingRights = { ...prevState.castling };
  if (matched.piece === 'king') {
    if (prevState.turn === 'white') {
      nextCastling.whiteKingside = false;
      nextCastling.whiteQueenside = false;
    } else {
      nextCastling.blackKingside = false;
      nextCastling.blackQueenside = false;
    }
  }
  const clearCornerRight = (pos: ClassicPos) => {
    if (pos.row === 7 && pos.col === 0) nextCastling.whiteQueenside = false;
    if (pos.row === 7 && pos.col === 7) nextCastling.whiteKingside = false;
    if (pos.row === 0 && pos.col === 0) nextCastling.blackQueenside = false;
    if (pos.row === 0 && pos.col === 7) nextCastling.blackKingside = false;
  };
  clearCornerRight(matched.from);
  clearCornerRight(matched.to);

  // Update en passant target square
  let nextEp: ClassicPos | null = null;
  if (matched.piece === 'pawn' && Math.abs(matched.to.row - matched.from.row) === 2) {
    nextEp = {
      row: (matched.from.row + matched.to.row) / 2,
      col: matched.from.col,
    };
  }

  const nextTurn = oppositeColor(prevState.turn);
  const nextHalfMove = matched.piece === 'pawn' || matched.captured ? 0 : prevState.halfMoveClock + 1;
  const nextFullMove =
    prevState.turn === 'black' ? prevState.fullMoveNumber + 1 : prevState.fullMoveNumber;

  const nextCapturedWhite = [...prevState.capturedByWhite];
  const nextCapturedBlack = [...prevState.capturedByBlack];
  if (matched.captured) {
    if (prevState.turn === 'white') nextCapturedWhite.push(matched.captured);
    else nextCapturedBlack.push(matched.captured);
  }

  const posKey = computePositionKey(nextBoard, nextTurn, nextCastling, nextEp);
  const nextPositionCounts = {
    ...prevState.positionCounts,
    [posKey]: (prevState.positionCounts[posKey] ?? 0) + 1,
  };

  const nextState = finalizeStatus({
    board: nextBoard,
    turn: nextTurn,
    castling: nextCastling,
    enPassantTarget: nextEp,
    halfMoveClock: nextHalfMove,
    fullMoveNumber: nextFullMove,
    status: 'playing',
    winner: null,
    inCheckColor: null,
    lastMove: matched,
    moveHistory: [...prevState.moveHistory],
    capturedByWhite: nextCapturedWhite,
    capturedByBlack: nextCapturedBlack,
    positionCounts: nextPositionCounts,
  });

  const moveWithSan: ClassicMove = {
    ...matched,
    san: formatSan(prevState, matched, nextState),
  };
  nextState.lastMove = moveWithSan;
  nextState.moveHistory.push(moveWithSan);

  return nextState;
}

/* -------------------------------------------------------------------------- */
/* Compact Classical AI (Opening Book + Iterative Alpha-Beta + TT + Quiesc.)  */
/* References: Michniewski PSTs, angela-engine, KnightFall, js-chess-engine   */
/* -------------------------------------------------------------------------- */

export type ClassicAiDifficulty = 'easy' | 'medium' | 'strong';

interface OpeningBookChoice {
  uci: string; // e.g. 'e2e4', 'g8f6'
  weight: number;
}

/**
 * Compact curated classical opening book keyed by `computePositionKey` (FEN board+turn+castling+ep).
 * Gives the AI natural, varied master openings (Italian, Ruy Lopez, Sicilian, French, Caro-Kann,
 * Queen's Gambit, Slav, King's Indian, English) instead of repeating one stiff pattern.
 */
const CLASSIC_OPENING_BOOK: Record<string, readonly OpeningBookChoice[]> = {
  // Start position (White move 1)
  'rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQkq -': [
    { uci: 'e2e4', weight: 40 },
    { uci: 'd2d4', weight: 32 },
    { uci: 'g1f3', weight: 16 },
    { uci: 'c2c4', weight: 12 },
  ],
  // Responses to 1. e4
  'rnbqkbnr/pppppppp/8/8/4P3/8/PPPP1PPP/RNBQKBNR b KQkq e3': [
    { uci: 'e7e5', weight: 35 },
    { uci: 'c7c5', weight: 30 },
    { uci: 'e7e6', weight: 20 },
    { uci: 'c7c6', weight: 15 },
  ],
  // Responses to 1. d4
  'rnbqkbnr/pppppppp/8/8/3P4/8/PPP1PPPP/RNBQKBNR b KQkq d3': [
    { uci: 'd7d5', weight: 42 },
    { uci: 'g8f6', weight: 38 },
    { uci: 'e7e6', weight: 20 },
  ],
  // Responses to 1. Nf3
  'rnbqkbnr/pppppppp/8/8/8/5N2/PPPPPPPP/RNBQKB1R b KQkq -': [
    { uci: 'd7d5', weight: 45 },
    { uci: 'g8f6', weight: 35 },
    { uci: 'c7c5', weight: 20 },
  ],
  // Responses to 1. c4
  'rnbqkbnr/pppppppp/8/8/2P5/8/PP1PPPPP/RNBQKBNR b KQkq c3': [
    { uci: 'e7e5', weight: 40 },
    { uci: 'g8f6', weight: 35 },
    { uci: 'c7c5', weight: 25 },
  ],
  // 1. e4 e5 -> 2. Nf3 / Nc3 / Bc4
  'rnbqkbnr/pppp1ppp/8/4p3/4P3/8/PPPP1PPP/RNBQKBNR w KQkq e6': [
    { uci: 'g1f3', weight: 65 },
    { uci: 'b1c3', weight: 20 },
    { uci: 'f1c4', weight: 15 },
  ],
  // 1. e4 e5 2. Nf3 -> 2... Nc6 / Nf6
  'rnbqkbnr/pppp1ppp/8/4p3/4P3/5N2/PPPP1PPP/RNBQKB1R b KQkq -': [
    { uci: 'b8c6', weight: 70 },
    { uci: 'g8f6', weight: 30 },
  ],
  // 1. e4 e5 2. Nf3 Nc6 -> 3. Bb5 (Ruy Lopez) / 3. Bc4 (Italian) / 3. d4 (Scotch)
  'r1bqkbnr/pppp1ppp/2n5/4p3/4P3/5N2/PPPP1PPP/RNBQKB1R w KQkq -': [
    { uci: 'f1c4', weight: 40 },
    { uci: 'f1b5', weight: 40 },
    { uci: 'd2d4', weight: 20 },
  ],
  // 1. e4 e5 2. Nf3 Nc6 3. Bc4 -> 3... Bc5 / Nf6
  'r1bqkbnr/pppp1ppp/2n5/4p3/2B1P3/5N2/PPPP1PPP/RNBQK2R b KQkq -': [
    { uci: 'f8c5', weight: 55 },
    { uci: 'g8f6', weight: 45 },
  ],
  // 1. e4 e5 2. Nf3 Nc6 3. Bb5 -> 3... a6 / Nf6
  'r1bqkbnr/pppp1ppp/2n5/1B2p3/4P3/5N2/PPPP1PPP/RNBQK2R b KQkq -': [
    { uci: 'a7a6', weight: 65 },
    { uci: 'g8f6', weight: 35 },
  ],
  // 1. e4 c5 -> 2. Nf3 / Nc3
  'rnbqkbnr/pp1ppppp/8/2p5/4P3/8/PPPP1PPP/RNBQKBNR w KQkq c6': [
    { uci: 'g1f3', weight: 70 },
    { uci: 'b1c3', weight: 30 },
  ],
  // 1. e4 c5 2. Nf3 -> 2... d6 / Nc6 / e6
  'rnbqkbnr/pp1ppppp/8/2p5/4P3/5N2/PPPP1PPP/RNBQKB1R b KQkq -': [
    { uci: 'd7d6', weight: 45 },
    { uci: 'b8c6', weight: 35 },
    { uci: 'e7e6', weight: 20 },
  ],
  // 1. e4 c5 2. Nf3 d6 -> 3. d4
  'rnbqkbnr/pp2pppp/3p4/2p5/4P3/5N2/PPPP1PPP/RNBQKB1R w KQkq -': [
    { uci: 'd2d4', weight: 75 },
    { uci: 'f1b5', weight: 25 },
  ],
  // 1. e4 e6 -> 2. d4
  'rnbqkbnr/pppp1ppp/4p3/8/4P3/8/PPPP1PPP/RNBQKBNR w KQkq -': [
    { uci: 'd2d4', weight: 80 },
    { uci: 'g1f3', weight: 20 },
  ],
  // 1. e4 e6 2. d4 -> 2... d5
  'rnbqkbnr/pppp1ppp/4p3/8/3PP3/8/PPP2PPP/RNBQKBNR b KQkq d3': [
    { uci: 'd7d5', weight: 100 },
  ],
  // 1. e4 c6 -> 2. d4
  'rnbqkbnr/pp1ppppp/2p5/8/4P3/8/PPPP1PPP/RNBQKBNR w KQkq -': [
    { uci: 'd2d4', weight: 80 },
    { uci: 'b1c3', weight: 20 },
  ],
  // 1. e4 c6 2. d4 -> 2... d5
  'rnbqkbnr/pp1ppppp/2p5/8/3PP3/8/PPP2PPP/RNBQKBNR b KQkq d3': [
    { uci: 'd7d5', weight: 100 },
  ],
  // 1. d4 d5 -> 2. c4 (Queen's Gambit) / 2. Nf3 / 2. Bf4 (London)
  'rnbqkbnr/ppp1pppp/8/3p4/3P4/8/PPP1PPPP/RNBQKBNR w KQkq d6': [
    { uci: 'c2c4', weight: 55 },
    { uci: 'g1f3', weight: 25 },
    { uci: 'c1f4', weight: 20 },
  ],
  // 1. d4 d5 2. c4 -> 2... e6 (QGD) / c6 (Slav)
  'rnbqkbnr/ppp1pppp/8/3p4/2PP4/8/PP2PPPP/RNBQKBNR b KQkq c3': [
    { uci: 'e7e6', weight: 55 },
    { uci: 'c7c6', weight: 45 },
  ],
  // 1. d4 Nf6 -> 2. c4 / 2. Nf3 / 2. Bf4
  'rnbqkb1r/pppppppp/5n2/8/3P4/8/PPP1PPPP/RNBQKBNR w KQkq -': [
    { uci: 'c2c4', weight: 55 },
    { uci: 'g1f3', weight: 25 },
    { uci: 'c1f4', weight: 20 },
  ],
  // 1. d4 Nf6 2. c4 -> 2... e6 / g6 (King's Indian)
  'rnbqkb1r/pppppppp/5n2/8/2PP4/8/PP2PPPP/RNBQKBNR b KQkq c3': [
    { uci: 'e7e6', weight: 50 },
    { uci: 'g7g6', weight: 50 },
  ],
  // 1. d4 Nf6 2. c4 g6 -> 3. Nc3
  'rnbqkb1r/pppppp1p/5np1/8/2PP4/8/PP2PPPP/RNBQKBNR w KQkq -': [
    { uci: 'b1c3', weight: 75 },
    { uci: 'g1f3', weight: 25 },
  ],
  // 1. d4 Nf6 2. c4 g6 3. Nc3 -> 3... Bg7 / d5
  'rnbqkb1r/pppppp1p/5np1/8/2PP4/2N5/PP2PPPP/R1BQKBNR b KQkq -': [
    { uci: 'f8g7', weight: 65 },
    { uci: 'd7d5', weight: 35 },
  ],
};

function moveToUci(m: ClassicMove): string {
  const promo = m.promotion ? (m.promotion === 'knight' ? 'n' : m.promotion[0]) : '';
  return `${formatClassicSquare(m.from)}${formatClassicSquare(m.to)}${promo}`;
}

export function lookupClassicOpeningBookMove(
  state: ClassicChessState,
  legalMoves: readonly ClassicMove[],
  rng: () => number = Math.random
): ClassicMove | null {
  if (state.moveHistory.length > 10) return null;
  const key = computePositionKey(state.board, state.turn, state.castling, state.enPassantTarget);
  const entries = CLASSIC_OPENING_BOOK[key];
  if (!entries || entries.length === 0) return null;

  const matched: Array<{ move: ClassicMove; weight: number }> = [];
  for (const entry of entries) {
    const mv = legalMoves.find((m) => moveToUci(m) === entry.uci);
    if (mv) matched.push({ move: mv, weight: entry.weight });
  }
  if (matched.length === 0) return null;

  const totalWeight = matched.reduce((acc, x) => acc + x.weight, 0);
  let pick = rng() * totalWeight;
  for (const item of matched) {
    pick -= item.weight;
    if (pick <= 0) return item.move;
  }
  return matched[matched.length - 1].move;
}

const PIECE_VALUES: Record<ClassicPieceKind, number> = {
  pawn: 100,
  knight: 320,
  bishop: 330,
  rook: 500,
  queen: 900,
  king: 20000,
};

// Piece-Square Tables (White's perspective: row 0 = rank 8, row 7 = rank 1)
// Source: Tomasz Michniewski — Simplified Evaluation Function (Chessprogramming Wiki)
const PST_PAWN: readonly number[] = [
  0, 0, 0, 0, 0, 0, 0, 0,
  50, 50, 50, 50, 50, 50, 50, 50,
  10, 10, 20, 30, 30, 20, 10, 10,
  5, 5, 10, 25, 25, 10, 5, 5,
  0, 0, 0, 20, 20, 0, 0, 0,
  5, -5, -10, 0, 0, -10, -5, 5,
  5, 10, 10, -20, -20, 10, 10, 5,
  0, 0, 0, 0, 0, 0, 0, 0,
];

const PST_KNIGHT: readonly number[] = [
  -50, -40, -30, -30, -30, -30, -40, -50,
  -40, -20, 0, 0, 0, 0, -20, -40,
  -30, 0, 10, 15, 15, 10, 0, -30,
  -30, 5, 15, 20, 20, 15, 5, -30,
  -30, 0, 15, 20, 20, 15, 0, -30,
  -30, 5, 10, 15, 15, 10, 5, -30,
  -40, -20, 0, 5, 5, 0, -20, -40,
  -50, -40, -30, -30, -30, -30, -40, -50,
];

const PST_BISHOP: readonly number[] = [
  -20, -10, -10, -10, -10, -10, -10, -20,
  -10, 0, 0, 0, 0, 0, 0, -10,
  -10, 0, 5, 10, 10, 5, 0, -10,
  -10, 5, 5, 10, 10, 5, 5, -10,
  -10, 0, 10, 10, 10, 10, 0, -10,
  -10, 10, 10, 10, 10, 10, 10, -10,
  -10, 5, 0, 0, 0, 0, 5, -10,
  -20, -10, -10, -10, -10, -10, -10, -20,
];

const PST_ROOK: readonly number[] = [
  0, 0, 0, 0, 0, 0, 0, 0,
  5, 10, 10, 10, 10, 10, 10, 5,
  -5, 0, 0, 0, 0, 0, 0, -5,
  -5, 0, 0, 0, 0, 0, 0, -5,
  -5, 0, 0, 0, 0, 0, 0, -5,
  -5, 0, 0, 0, 0, 0, 0, -5,
  -5, 0, 0, 0, 0, 0, 0, -5,
  0, 0, 0, 5, 5, 0, 0, 0,
];

const PST_QUEEN: readonly number[] = [
  -20, -10, -10, -5, -5, -10, -10, -20,
  -10, 0, 0, 0, 0, 0, 0, -10,
  -10, 0, 5, 5, 5, 5, 0, -10,
  -5, 0, 5, 5, 5, 5, 0, -5,
  0, 0, 5, 5, 5, 5, 0, -5,
  -10, 5, 5, 5, 5, 5, 0, -10,
  -10, 0, 5, 0, 0, 0, 0, -10,
  -20, -10, -10, -5, -5, -10, -10, -20,
];

const PST_KING_MID: readonly number[] = [
  -30, -40, -40, -50, -50, -40, -40, -30,
  -30, -40, -40, -50, -50, -40, -40, -30,
  -30, -40, -40, -50, -50, -40, -40, -30,
  -30, -40, -40, -50, -50, -40, -40, -30,
  -20, -30, -30, -40, -40, -30, -30, -20,
  -10, -20, -20, -20, -20, -20, -20, -10,
  20, 20, 0, 0, 0, 0, 20, 20,
  20, 30, 10, 0, 0, 10, 30, 20,
];

const PST_KING_END: readonly number[] = [
  -50, -40, -30, -20, -20, -30, -40, -50,
  -30, -20, -10, 0, 0, -10, -20, -30,
  -30, -10, 20, 30, 30, 20, -10, -30,
  -30, -10, 30, 40, 40, 30, -10, -30,
  -30, -10, 30, 40, 40, 30, -10, -30,
  -30, -10, 20, 30, 30, 20, -10, -30,
  -30, -30, 0, 0, 0, 0, -30, -30,
  -50, -30, -30, -30, -30, -30, -30, -50,
];

export function evaluateClassicPosition(state: ClassicChessState): number {
  if (state.status === 'checkmate') {
    return state.winner === 'white' ? 99999 : -99999;
  }
  if (state.winner === 'draw') return 0;

  let nonPawnMaterial = 0;
  let whiteQueens = 0;
  let blackQueens = 0;

  for (let r = 0; r < 8; r++) {
    for (let c = 0; c < 8; c++) {
      const p = state.board[r][c];
      if (!p || p.kind === 'king' || p.kind === 'pawn') continue;
      nonPawnMaterial += PIECE_VALUES[p.kind];
      if (p.kind === 'queen') {
        if (p.color === 'white') whiteQueens += 1;
        else blackQueens += 1;
      }
    }
  }

  const isEndgame = (whiteQueens === 0 && blackQueens === 0) || nonPawnMaterial <= 2600;
  let score = 0;

  for (let r = 0; r < 8; r++) {
    for (let c = 0; c < 8; c++) {
      const p = state.board[r][c];
      if (!p) continue;
      const idx = p.color === 'white' ? r * 8 + c : (7 - r) * 8 + c;
      let pst = 0;
      switch (p.kind) {
        case 'pawn':
          pst = PST_PAWN[idx];
          break;
        case 'knight':
          pst = PST_KNIGHT[idx];
          break;
        case 'bishop':
          pst = PST_BISHOP[idx];
          break;
        case 'rook':
          pst = PST_ROOK[idx];
          break;
        case 'queen':
          pst = PST_QUEEN[idx];
          break;
        case 'king':
          pst = isEndgame ? PST_KING_END[idx] : PST_KING_MID[idx];
          break;
      }
      const total = PIECE_VALUES[p.kind] + pst;
      score += p.color === 'white' ? total : -total;
    }
  }

  return score;
}

function moveOrderScore(m: ClassicMove): number {
  let s = 0;
  if (m.captured) {
    s += 10 * PIECE_VALUES[m.captured] - PIECE_VALUES[m.piece];
  }
  if (m.promotion) {
    s += PIECE_VALUES[m.promotion];
  }
  if (m.isCastle) {
    s += 60;
  }
  return s;
}

function applyFastSearchMove(state: ClassicChessState, move: ClassicMove): ClassicChessState {
  const nextBoard = cloneBoard(state.board);
  applyMoveToBoardMut(nextBoard, move, state.turn);
  const nextCastling: CastlingRights = { ...state.castling };
  if (move.piece === 'king') {
    if (state.turn === 'white') {
      nextCastling.whiteKingside = false;
      nextCastling.whiteQueenside = false;
    } else {
      nextCastling.blackKingside = false;
      nextCastling.blackQueenside = false;
    }
  }
  if ((move.from.row === 7 && move.from.col === 0) || (move.to.row === 7 && move.to.col === 0)) {
    nextCastling.whiteQueenside = false;
  }
  if ((move.from.row === 7 && move.from.col === 7) || (move.to.row === 7 && move.to.col === 7)) {
    nextCastling.whiteKingside = false;
  }
  if ((move.from.row === 0 && move.from.col === 0) || (move.to.row === 0 && move.to.col === 0)) {
    nextCastling.blackQueenside = false;
  }
  if ((move.from.row === 0 && move.from.col === 7) || (move.to.row === 0 && move.to.col === 7)) {
    nextCastling.blackKingside = false;
  }
  const nextEp: ClassicPos | null =
    move.piece === 'pawn' && Math.abs(move.to.row - move.from.row) === 2
      ? { row: (move.from.row + move.to.row) / 2, col: move.from.col }
      : null;

  return {
    board: nextBoard,
    turn: oppositeColor(state.turn),
    castling: nextCastling,
    enPassantTarget: nextEp,
    halfMoveClock: move.piece === 'pawn' || move.captured ? 0 : state.halfMoveClock + 1,
    fullMoveNumber: state.turn === 'black' ? state.fullMoveNumber + 1 : state.fullMoveNumber,
    status: 'playing',
    winner: null,
    inCheckColor: null,
    lastMove: move,
    moveHistory: state.moveHistory,
    capturedByWhite: state.capturedByWhite,
    capturedByBlack: state.capturedByBlack,
    positionCounts: state.positionCounts,
  };
}

interface SearchTTEntry {
  depth: number;
  score: number;
  flag: 'exact' | 'lower' | 'upper';
  bestUci?: string;
}

interface SearchContext {
  nodes: number;
  maxNodes: number;
  deadlineMs: number;
  aborted: boolean;
  qMaxDepth: number;
  tt: Map<string, SearchTTEntry>;
  killers: Map<number, [string | null, string | null]>;
  pathCounts: Map<string, number>;
}

function scoreMoveWithHints(
  m: ClassicMove,
  ply: number,
  ttBestUci: string | undefined,
  ctx: SearchContext
): number {
  const uci = moveToUci(m);
  if (ttBestUci && uci === ttBestUci) return 1_000_000;
  let s = moveOrderScore(m);
  if (!m.captured) {
    const k = ctx.killers.get(ply);
    if (k) {
      if (k[0] === uci) s += 8500;
      else if (k[1] === uci) s += 7500;
    }
  }
  return s;
}

function recordKillerMove(ctx: SearchContext, ply: number, uci: string): void {
  const prev = ctx.killers.get(ply) ?? [null, null];
  if (prev[0] !== uci) {
    ctx.killers.set(ply, [uci, prev[0]]);
  }
}

function isSearchBudgetExceeded(ctx: SearchContext): boolean {
  if (ctx.aborted) return true;
  if (ctx.nodes >= ctx.maxNodes) {
    ctx.aborted = true;
    return true;
  }
  if ((ctx.nodes & 255) === 0 && Date.now() >= ctx.deadlineMs) {
    ctx.aborted = true;
    return true;
  }
  return false;
}

function quiescence(
  state: ClassicChessState,
  alpha: number,
  beta: number,
  qDepth: number,
  ply: number,
  ctx: SearchContext
): number {
  ctx.nodes += 1;
  // Always recognize terminal checkmate / stalemate at leaf nodes (even at depth 1!)
  if (isColorInCheck(state.board, state.turn)) {
    const evasions = getLegalClassicMoves(state);
    if (evasions.length === 0) {
      return -(90000 - ply * 10);
    }
  }
  const sideSign = state.turn === 'white' ? 1 : -1;
  const standPat = sideSign * evaluateClassicPosition(state);
  if (standPat >= beta) return beta;
  if (standPat > alpha) alpha = standPat;
  if (qDepth <= 0 || isSearchBudgetExceeded(ctx)) return alpha;

  const captures = getLegalClassicMoves(state)
    .filter((m) => Boolean(m.captured || m.promotion))
    .sort((a, b) => moveOrderScore(b) - moveOrderScore(a));

  for (const m of captures) {
    // Delta pruning for hopeless under-captures
    const gain = (m.captured ? PIECE_VALUES[m.captured] : 0) + (m.promotion ? 800 : 0);
    if (standPat + gain + 180 < alpha) continue;

    const child = applyFastSearchMove(state, m);
    const score = -quiescence(child, -beta, -alpha, qDepth - 1, ply + 1, ctx);
    if (ctx.aborted) return alpha;
    if (score >= beta) return beta;
    if (score > alpha) alpha = score;
  }
  return alpha;
}

function negamax(
  state: ClassicChessState,
  depth: number,
  alpha: number,
  beta: number,
  ply: number,
  ctx: SearchContext
): number {
  ctx.nodes += 1;

  // Repetition & 50-move draw detection inside search tree (avoids repeating when winning!)
  const posKey = computePositionKey(state.board, state.turn, state.castling, state.enPassantTarget);
  if (ply > 0) {
    if (state.halfMoveClock >= 100 || isInsufficientMaterial(state.board)) {
      return 0;
    }
    const priorGameCount = state.positionCounts[posKey] ?? 0;
    const inPathCount = ctx.pathCounts.get(posKey) ?? 0;
    if (priorGameCount + inPathCount >= 2) {
      return 0;
    }
  }

  if (depth <= 0 || isSearchBudgetExceeded(ctx)) {
    return quiescence(state, alpha, beta, ctx.qMaxDepth, ply, ctx);
  }

  const origAlpha = alpha;
  const ttEntry = ctx.tt.get(posKey);
  if (ttEntry && ttEntry.depth >= depth) {
    if (ttEntry.flag === 'exact') return ttEntry.score;
    if (ttEntry.flag === 'lower') alpha = Math.max(alpha, ttEntry.score);
    else if (ttEntry.flag === 'upper') beta = Math.min(beta, ttEntry.score);
    if (alpha >= beta) return ttEntry.score;
  }

  const moves = getLegalClassicMoves(state);
  if (moves.length === 0) {
    if (isColorInCheck(state.board, state.turn)) {
      return -(90000 - ply * 10);
    }
    return 0; // Stalemate
  }

  moves.sort(
    (a, b) =>
      scoreMoveWithHints(b, ply, ttEntry?.bestUci, ctx) -
      scoreMoveWithHints(a, ply, ttEntry?.bestUci, ctx)
  );

  ctx.pathCounts.set(posKey, (ctx.pathCounts.get(posKey) ?? 0) + 1);
  let best = -Infinity;
  let bestUci: string | undefined;

  for (const m of moves) {
    const child = applyFastSearchMove(state, m);
    const score = -negamax(child, depth - 1, -beta, -alpha, ply + 1, ctx);
    if (ctx.aborted) break;
    if (score > best) {
      best = score;
      bestUci = moveToUci(m);
    }
    if (score > alpha) alpha = score;
    if (alpha >= beta) {
      if (!m.captured) {
        recordKillerMove(ctx, ply, moveToUci(m));
      }
      break;
    }
  }

  const nextPathCount = (ctx.pathCounts.get(posKey) ?? 1) - 1;
  if (nextPathCount <= 0) ctx.pathCounts.delete(posKey);
  else ctx.pathCounts.set(posKey, nextPathCount);

  if (!ctx.aborted && best > -Infinity) {
    const flag: SearchTTEntry['flag'] =
      best <= origAlpha ? 'upper' : best >= beta ? 'lower' : 'exact';
    ctx.tt.set(posKey, { depth, score: best, flag, bestUci });
  }
  return best > -Infinity ? best : alpha;
}

/**
 * Selects a responsive classical chess move for the active side:
 * - Supports named difficulties (`'easy' | 'medium' | 'strong'`) AND numeric depth for backward compatibility.
 * - Uses the curated opening book on `'medium'` and `'strong'`.
 * - Uses Iterative Deepening + TT + MVV-LVA + Killer Moves + Quiescence + Repetition detection.
 */
export function chooseClassicAiMove(
  state: ClassicChessState,
  difficultyOrDepth: ClassicAiDifficulty | number = 'medium',
  rng: () => number = Math.random
): ClassicMove | null {
  if (state.winner !== null) return null;
  const moves = getLegalClassicMoves(state);
  if (moves.length === 0) return null;
  if (moves.length === 1) return moves[0];

  const difficulty: ClassicAiDifficulty =
    typeof difficultyOrDepth === 'string'
      ? difficultyOrDepth
      : difficultyOrDepth <= 1
        ? 'easy'
        : difficultyOrDepth === 2
          ? 'medium'
          : 'strong';

  const maxDepth =
    typeof difficultyOrDepth === 'number'
      ? Math.max(1, Math.min(4, difficultyOrDepth))
      : difficulty === 'easy'
        ? 1
        : difficulty === 'medium'
          ? 2
          : 4;

  // Use curated classical opening book on medium & strong (and depth >= 2)
  if (difficulty !== 'easy') {
    const bookMove = lookupClassicOpeningBookMove(state, moves, rng);
    if (bookMove) return bookMove;
  }

  const maxNodes = difficulty === 'easy' ? 4_000 : difficulty === 'medium' ? 16_000 : 45_000;
  const timeBudgetMs = difficulty === 'easy' ? 35 : difficulty === 'medium' ? 80 : 145;
  const qMaxDepth = difficulty === 'easy' ? 1 : difficulty === 'medium' ? 2 : 4;
  const tieWindow = difficulty === 'easy' ? 38 : difficulty === 'medium' ? 10 : 4;

  const ctx: SearchContext = {
    nodes: 0,
    maxNodes,
    deadlineMs: Date.now() + timeBudgetMs,
    aborted: false,
    qMaxDepth,
    tt: new Map(),
    killers: new Map(),
    pathCounts: new Map(),
  };

  let bestMoves: ClassicMove[] = [moves[0]];
  let pvMoveUci: string | undefined;

  for (let iterDepth = 1; iterDepth <= maxDepth; iterDepth++) {
    const ordered = [...moves].sort(
      (a, b) =>
        scoreMoveWithHints(b, 0, pvMoveUci, ctx) - scoreMoveWithHints(a, 0, pvMoveUci, ctx)
    );
    let iterBestScore = -Infinity;
    let iterBestMoves: ClassicMove[] = [ordered[0]];
    let completedIter = true;

    for (const m of ordered) {
      const child = applyFastSearchMove(state, m);
      const score = -negamax(child, Math.max(0, iterDepth - 1), -100000, 100000, 1, ctx);
      if (ctx.aborted && iterDepth > 1) {
        completedIter = false;
        break;
      }
      if (score > iterBestScore + tieWindow) {
        iterBestScore = score;
        iterBestMoves = [m];
      } else if (Math.abs(score - iterBestScore) <= tieWindow) {
        iterBestMoves.push(m);
      }
    }

    if (completedIter && iterBestMoves.length > 0) {
      bestMoves = iterBestMoves;
      pvMoveUci = moveToUci(iterBestMoves[0]);
      // Forced mate found -> no need to spend extra depth
      if (iterBestScore >= 85000) break;
    }
    if (ctx.aborted) break;
  }

  const pickIdx = Math.floor(rng() * bestMoves.length);
  return bestMoves[Math.min(pickIdx, bestMoves.length - 1)];
}

export function getClassicMaterialDelta(state: ClassicChessState): number {
  const vals: Record<ClassicPieceKind, number> = {
    pawn: 1,
    knight: 3,
    bishop: 3,
    rook: 5,
    queen: 9,
    king: 0,
  };
  let delta = 0;
  for (let r = 0; r < 8; r++) {
    for (let c = 0; c < 8; c++) {
      const p = state.board[r][c];
      if (!p) continue;
      delta += p.color === 'white' ? vals[p.kind] : -vals[p.kind];
    }
  }
  return delta;
}

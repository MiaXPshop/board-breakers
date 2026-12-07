import { describe, expect, it } from 'vitest';
import {
  applyClassicMove,
  chooseClassicAiMove,
  createClassicStateFromFen,
  createInitialClassicChessState,
  getLegalClassicMoves,
} from '../classicChess';

describe('classicChess — Isolated FIDE Chess Engine & AI', () => {
  it('starts with exact 20 legal moves for White', () => {
    const state = createInitialClassicChessState();
    const moves = getLegalClassicMoves(state);
    expect(moves).toHaveLength(20);
    expect(state.turn).toBe('white');
    expect(state.status).toBe('playing');
    expect(state.winner).toBeNull();
  });

  it('supports Kingside and Queenside castling only when path is clear and unattacked', () => {
    const clearCastle = createClassicStateFromFen('r3k2r/8/8/8/8/8/8/R3K2R w KQkq - 0 1');
    const kingMoves = getLegalClassicMoves(clearCastle, { row: 7, col: 4 });
    expect(kingMoves.some((m) => m.isCastle === 'kingside' && m.to.col === 6)).toBe(true);
    expect(kingMoves.some((m) => m.isCastle === 'queenside' && m.to.col === 2)).toBe(true);

    // Execute kingside castle -> rook moves from h1 (7,7) to f1 (7,5)
    const ksMove = kingMoves.find((m) => m.isCastle === 'kingside')!;
    const afterCastle = applyClassicMove(clearCastle, ksMove)!;
    expect(afterCastle).not.toBeNull();
    expect(afterCastle.board[7][6]?.kind).toBe('king');
    expect(afterCastle.board[7][5]?.kind).toBe('rook');
    expect(afterCastle.castling.whiteKingside).toBe(false);
    expect(afterCastle.castling.whiteQueenside).toBe(false);

    // Rook on f8 attacks f1 -> kingside castling must be forbidden!
    const attackedPath = createClassicStateFromFen('4kr2/8/8/8/8/8/8/R3K2R w KQ - 0 1');
    const blockedMoves = getLegalClassicMoves(attackedPath, { row: 7, col: 4 });
    expect(blockedMoves.some((m) => m.isCastle === 'kingside')).toBe(false);
    expect(blockedMoves.some((m) => m.isCastle === 'queenside')).toBe(true);
  });

  it('supports En Passant and blocks horizontal-pin illegal En Passant', () => {
    // Normal En Passant: White pawn on e5 (row 3, col 4), Black pawn just moved d7->d5
    const epState = createClassicStateFromFen('4k3/8/8/3pP3/8/8/8/4K3 w - d6 0 1');
    const epMoves = getLegalClassicMoves(epState, { row: 3, col: 4 });
    const epCapture = epMoves.find((m) => m.isEnPassant);
    expect(epCapture).toBeDefined();
    const afterEp = applyClassicMove(epState, epCapture!)!;
    expect(afterEp).not.toBeNull();
    expect(afterEp.board[2][3]?.kind).toBe('pawn');
    expect(afterEp.board[3][3]).toBeNull(); // captured pawn removed

    // Horizontal pin: White King a5, White pawn d5, Black pawn e5, Black Rook h5 -> EP exposes king!
    const pinnedEp = createClassicStateFromFen('4k3/8/8/K2Pp2r/8/8/8/8 w - e6 0 1');
    const pinnedMoves = getLegalClassicMoves(pinnedEp, { row: 3, col: 3 });
    expect(pinnedMoves.some((m) => m.isEnPassant)).toBe(false);
  });

  it('supports all 4 pawn promotion choices (Q / R / B / N)', () => {
    const promoState = createClassicStateFromFen('4k3/P7/8/8/8/8/8/4K3 w - - 0 1');
    const pawnMoves = getLegalClassicMoves(promoState, { row: 1, col: 0 });
    expect(pawnMoves.map((m) => m.promotion).sort()).toEqual(['bishop', 'knight', 'queen', 'rook']);

    const knightPromo = pawnMoves.find((m) => m.promotion === 'knight')!;
    const next = applyClassicMove(promoState, knightPromo)!;
    expect(next).not.toBeNull();
    expect(next.board[0][0]).toEqual({ color: 'white', kind: 'knight' });
  });

  it('detects Checkmate (Fools Mate), Stalemate, Insufficient Material, 50-move and Threefold draws', () => {
    // Fool's Mate: 1. f3 e5 2. g4 Qh4#
    let st = createInitialClassicChessState();
    const play = (from: [number, number], to: [number, number]) => {
      const m = getLegalClassicMoves(st, { row: from[0], col: from[1] }).find(
        (mv) => mv.to.row === to[0] && mv.to.col === to[1]
      );
      expect(m).toBeDefined();
      const nextSt = applyClassicMove(st, m!);
      expect(nextSt).not.toBeNull();
      st = nextSt!;
    };
    play([6, 5], [5, 5]); // f3
    play([1, 4], [3, 4]); // e5
    play([6, 6], [4, 6]); // g4
    play([0, 3], [4, 7]); // Qh4#
    expect(st.status).toBe('checkmate');
    expect(st.winner).toBe('black');

    // Stalemate
    const stale = createClassicStateFromFen('7k/5Q2/6K1/8/8/8/8/8 b - - 0 1');
    expect(stale.status).toBe('stalemate');
    expect(stale.winner).toBe('draw');

    // Insufficient material (K+N vs K)
    const insuff = createClassicStateFromFen('7k/8/5NK1/8/8/8/8/8 w - - 0 1');
    expect(insuff.status).toBe('draw_insufficient');
    expect(insuff.winner).toBe('draw');

    // 50-move rule
    const fifty = createClassicStateFromFen('4k3/8/8/8/8/8/4R3/4K3 w - - 99 50');
    const quietRookMove = getLegalClassicMoves(fifty, { row: 6, col: 4 }).find(
      (m) => m.to.row === 6 && m.to.col === 3
    )!;
    const afterFifty = applyClassicMove(fifty, quietRookMove)!;
    expect(afterFifty).not.toBeNull();
    expect(afterFifty.status).toBe('draw_fifty_move');
    expect(afterFifty.winner).toBe('draw');

    // Threefold repetition
    let rep = createInitialClassicChessState();
    const moveSq = (fr: number, fc: number, tr: number, tc: number) => {
      const m = getLegalClassicMoves(rep, { row: fr, col: fc }).find(
        (mv) => mv.to.row === tr && mv.to.col === tc
      )!;
      const nextRep = applyClassicMove(rep, m);
      expect(nextRep).not.toBeNull();
      rep = nextRep!;
    };
    for (let i = 0; i < 2; i++) {
      moveSq(7, 6, 5, 5); // Nf3
      moveSq(0, 6, 2, 5); // Nf6
      moveSq(5, 5, 7, 6); // Ng1
      moveSq(2, 5, 0, 6); // Ng8
    }
    expect(rep.status).toBe('draw_threefold');
    expect(rep.winner).toBe('draw');
  });

  it('AI selects legal moves quickly and spots forced Mate-in-1', () => {
    // Black Queen on h4, Black King e8, White King e1 trapped -> Black has Qh1# or Qe1#? Let's use clean mate-in-1:
    // White King g1, pawns f2 g2 h2; Black Rook on a8 -> Ra1# is checkmate!
    const mateInOne = createClassicStateFromFen('r5k1/5ppp/8/8/8/8/5PPP/6K1 b - - 0 1');
    const started = Date.now();
    const aiMove = chooseClassicAiMove(mateInOne, 3);
    const elapsed = Date.now() - started;

    expect(aiMove).not.toBeNull();
    expect(elapsed).toBeLessThan(2000);
    const afterAi = applyClassicMove(mateInOne, aiMove!)!;
    expect(afterAi).not.toBeNull();
    expect(afterAi.status).toBe('checkmate');
    expect(afterAi.winner).toBe('black');
  });
});

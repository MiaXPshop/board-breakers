import { describe, expect, it } from 'vitest';
import { chooseAiAction } from '../ai';
import { getPieceAt } from '../board';
import { ALL_RANDOM_EVENT_IDS, triggerRandomEventById } from '../events';
import { createConstructorPresets, createUnitPiece } from '../factions';
import { applyGameAction, createChessGame } from '../gameReducer';
import { getLegalMoves } from '../moves';
import { CustomBoardSetup, GameEvent } from '../types';

describe('v1.2.0 Random Events (All 14 + Deterministic PRNG)', () => {
  it('executes every one of the 14 random events cleanly without throwing', () => {
    for (const eventId of ALL_RANDOM_EVENT_IDS) {
      const state = createChessGame('chess_pvp', {
        seed: 5001,
        modifiers: { randomEvents: 'every_2', twoLives: false, madnessRules: false },
      });
      const events: GameEvent[] = [];
      expect(() => triggerRandomEventById(state, eventId, 'white', events)).not.toThrow();
      expect(state.lastEventId).toBe(eventId);
    }
  });

  it('Holiday (Праздник) grants 1 random alive piece of activeTeam 1-turn invulnerability + double move', () => {
    const state = createChessGame('chess_pvp', 5002);
    const events: GameEvent[] = [];

    triggerRandomEventById(state, 'holiday', 'white', events);

    const blessed = state.pieces.filter(
      (p) => p.team === 'white' && (p.invulnerableTurns ?? 0) > 0 && p.furyActive
    );
    expect(blessed).toHaveLength(1);
    expect(events.some((e) => e.type === 'floating_text' && e.text.includes('ПРАЗДНИК'))).toBe(true);

    // Ensure a pawn is the blessed piece for deterministic 2-step check
    const pawn = state.pieces.find((p) => p.team === 'white' && p.type === 'pawn' && p.pos.col === 4)!;
    pawn.invulnerableTurns = 2;
    pawn.furyActive = true;

    const firstMove = applyGameAction(state, {
      type: 'MOVE_PIECE',
      pieceId: pawn.id,
      to: { row: 5, col: 4 },
    });
    expect(firstMove.valid).toBe(true);
    expect(firstMove.state.activeTeam).toBe('white');
    expect(firstMove.state.lockedPieceId).toBe(pawn.id);

    const secondMove = applyGameAction(firstMove.state, {
      type: 'MOVE_PIECE',
      pieceId: pawn.id,
      to: { row: 4, col: 4 },
    });
    expect(secondMove.valid).toBe(true);
    expect(secondMove.state.activeTeam).toBe('black');
    expect(secondMove.state.lockedPieceId).toBeNull();
  });

  it('Twin Portal teleports a piece stepping onto portal A to portal B', () => {
    const state = createChessGame('chess_pvp', 5003);
    state.zones.push(
      { id: 'p-a', kind: 'portal', pos: { row: 5, col: 4 }, owner: 'neutral', turnsRemaining: 5, pairId: 'pair1' },
      { id: 'p-b', kind: 'portal', pos: { row: 3, col: 2 }, owner: 'neutral', turnsRemaining: 5, pairId: 'pair1' }
    );
    const pawn = state.pieces.find((p) => p.team === 'white' && p.type === 'pawn' && p.pos.col === 4)!;
    const res = applyGameAction(state, {
      type: 'MOVE_PIECE',
      pieceId: pawn.id,
      to: { row: 5, col: 4 },
    });
    expect(res.valid).toBe(true);
    expect(res.state.pieces.find((p) => p.id === pawn.id)!.pos).toEqual({ row: 3, col: 2 });
    expect(res.state.lastMove?.kind).toBe('teleport');
  });

  it('Fire telegraph detonates after 2 turns and eliminates standing piece', () => {
    const state = createChessGame('chess_pvp', 5004);
    const victim = state.pieces.find((p) => p.team === 'white' && p.type === 'pawn' && p.pos.col === 0)!;
    state.zones.push({
      id: 'fire-1',
      kind: 'fire_telegraph',
      pos: { ...victim.pos },
      owner: 'neutral',
      turnsRemaining: 1,
    });
    // End white turn -> black turn -> white turn triggers fire detonation
    const wPawn = state.pieces.find((p) => p.team === 'white' && p.type === 'pawn' && p.pos.col === 4)!;
    const bPawn = state.pieces.find((p) => p.team === 'black' && p.type === 'pawn' && p.pos.col === 4)!;
    const s1 = applyGameAction(state, { type: 'MOVE_PIECE', pieceId: wPawn.id, to: { row: 5, col: 4 } }).state;
    const s2 = applyGameAction(s1, { type: 'MOVE_PIECE', pieceId: bPawn.id, to: { row: 2, col: 4 } }).state;

    expect(s2.pieces.find((p) => p.id === victim.id)).toBeUndefined();
    expect(s2.zones.find((z) => z.id === 'fire-1')).toBeUndefined();
  });

  it('Double Turn keeps active team turn for one extra action', () => {
    const state = createChessGame('chess_pvp', 5005);
    const events: GameEvent[] = [];
    triggerRandomEventById(state, 'double_turn', 'white', events);
    expect(state.extraTurnTeam).toBe('white');

    const wPawn = state.pieces.find((p) => p.team === 'white' && p.type === 'pawn' && p.pos.col === 4)!;
    const res = applyGameAction(state, {
      type: 'MOVE_PIECE',
      pieceId: wPawn.id,
      to: { row: 5, col: 4 },
    });
    expect(res.valid).toBe(true);
    expect(res.state.activeTeam).toBe('white');
    expect(res.state.extraTurnTeam).toBeNull();
  });

  it('identical rngSeed produces 100% deterministic event sequence across two independent games', () => {
    const runMatch = (seed: number) => {
      let st = createChessGame('chess_pvp', {
        seed,
        modifiers: { randomEvents: 'every_2', twoLives: false, madnessRules: false },
      });
      for (let i = 0; i < 6; i++) {
        const act = chooseAiAction(st, st.activeTeam);
        if (!act) break;
        st = applyGameAction(st, act).state;
      }
      return {
        rngState: st.rngState,
        lastEventId: st.lastEventId,
        zones: st.zones.map((z) => ({ kind: z.kind, pos: z.pos })),
        neutrals: st.neutrals.map((n) => ({ kind: n.kind, pos: n.pos })),
        pieces: st.pieces.map((p) => ({
          id: p.id,
          pos: p.pos,
          inv: p.invulnerableTurns ?? 0,
          fury: Boolean(p.furyActive),
        })),
      };
    };

    expect(runMatch(424242)).toEqual(runMatch(424242));
  });
});

describe('v1.2.0 Match Modifiers — Two Lives & Madness Rules', () => {
  it('Two Lives strips 1 heart and bounces attacker back on 1st capture, then eliminates on 2nd', () => {
    const state = createChessGame('chess_pvp', {
      seed: 6001,
      modifiers: { randomEvents: 'off', twoLives: true, madnessRules: false },
    });
    state.pieces = [
      createUnitPiece({ id: 'wk', team: 'white', unitId: 'myers', pos: { row: 7, col: 4 }, twoLives: true }),
      createUnitPiece({ id: 'bk', team: 'black', unitId: 'myers', pos: { row: 0, col: 4 }, twoLives: true }),
      createUnitPiece({ id: 'w-rook', team: 'white', unitId: 'steve', pos: { row: 4, col: 2 }, twoLives: true }),
      createUnitPiece({ id: 'b-pawn', team: 'black', unitId: 'david', pos: { row: 2, col: 2 }, twoLives: true }),
    ];

    // 1st capture -> black David survives with 1/2 lives, white Steve bounces back to (4, 2)!
    const hit1 = applyGameAction(state, {
      type: 'MOVE_PIECE',
      pieceId: 'w-rook',
      to: { row: 2, col: 2 },
    });
    expect(hit1.valid).toBe(true);
    const survivedDavid = hit1.state.pieces.find((p) => p.id === 'b-pawn');
    expect(survivedDavid).toBeDefined();
    expect(survivedDavid!.lives).toBe(1);
    expect(hit1.state.pieces.find((p) => p.id === 'w-rook')!.pos).toEqual({ row: 4, col: 2 });

    // 2nd capture -> black David eliminated, white Steve takes (2, 2)!
    hit1.state.activeTeam = 'white';
    const hit2 = applyGameAction(hit1.state, {
      type: 'MOVE_PIECE',
      pieceId: 'w-rook',
      to: { row: 2, col: 2 },
    });
    expect(hit2.valid).toBe(true);
    expect(hit2.state.pieces.find((p) => p.id === 'b-pawn')).toBeUndefined();
    expect(hit2.state.pieces.find((p) => p.id === 'w-rook')!.pos).toEqual({ row: 2, col: 2 });
  });

  it('Madness Rules: bloodstain prevents backward retreat & 3 consecutive losses trigger Fury', () => {
    const state = createChessGame('chess_pvp', {
      seed: 6002,
      whiteFaction: 'crossover',
      blackFaction: 'crossover',
      modifiers: { randomEvents: 'off', twoLives: false, madnessRules: true },
    });
    state.pieces = [
      createUnitPiece({ id: 'wk', team: 'white', unitId: 'myers', pos: { row: 7, col: 4 } }),
      createUnitPiece({ id: 'bk', team: 'black', unitId: 'myers', pos: { row: 0, col: 4 } }),
      createUnitPiece({ id: 'w-rook', team: 'white', unitId: 'steve', pos: { row: 4, col: 2 } }),
      createUnitPiece({ id: 'w-knight', team: 'white', unitId: 'scorpion', pos: { row: 5, col: 5 } }),
      createUnitPiece({ id: 'b-p1', team: 'black', unitId: 'david', pos: { row: 4, col: 5 } }),
    ];
    // Place bloodstain directly under white Steve at (4,2)
    state.zones.push({
      id: 'blood-1',
      kind: 'blood',
      pos: { row: 4, col: 2 },
      owner: 'neutral',
      turnsRemaining: 1,
    });
    const steve = state.pieces.find((p) => p.id === 'w-rook')!;
    const steveMoves = getLegalMoves(state, steve);
    // White backward is row > 4 (rows 5,6,7) -> must be blocked by bloodstain!
    expect(steveMoves.some((m) => m.to.row > 4)).toBe(false);
    // Forward (row < 4) is still legal!
    expect(steveMoves.some((m) => m.to.row < 4)).toBe(true);

    // Fury: simulate 2 consecutive losses for white already, then black captures 3rd white piece -> white Scorpion gets furyActive!
    state.consecutiveLosses.white = 2;
    state.pieces.push(createUnitPiece({ id: 'w-sac', team: 'white', unitId: 'david', pos: { row: 5, col: 6 } }));
    state.activeTeam = 'black';
    const cap = applyGameAction(state, {
      type: 'MOVE_PIECE',
      pieceId: 'b-p1',
      to: { row: 5, col: 6 },
    });
    expect(cap.valid).toBe(true);
    const furiousScorpion = cap.state.pieces.find((p) => p.id === 'w-knight')!;
    expect(furiousScorpion.furyActive).toBe(true);
    expect(cap.state.consecutiveLosses.white).toBe(0);
  });
});

describe('v1.2.0 Open Board Constructor (6×6 to 12×12 & Presets)', () => {
  it('initializes all 3 presets (classic 8×8, tf2_vs_madness 8×8, total_chaos 10×10) and runs AI moves cleanly', () => {
    const presets = createConstructorPresets();
    for (const key of ['classic', 'tf2_vs_madness', 'total_chaos'] as const) {
      const state = createChessGame('chess_ai', {
        seed: 7001,
        customSetup: presets[key].setup,
        modifiers: { randomEvents: 'every_2', twoLives: false, madnessRules: true },
      });
      expect(state.boardSize).toBe(presets[key].setup.boardSize);
      expect(state.pieces.length).toBeGreaterThanOrEqual(4);

      const aiAction = chooseAiAction(state, state.activeTeam);
      expect(aiAction).not.toBeNull();
      const res = applyGameAction(state, aiAction!);
      expect(res.valid).toBe(true);
    }
  });

  it('supports custom 6×6 and 12×12 setups with mixed factions and neutrals', () => {
    for (const boardSize of [6, 12] as const) {
      const setup: CustomBoardSetup = {
        boardSize,
        pieces: [
          { team: 'white', unitId: 'myers', pos: { row: boardSize - 1, col: 2 } },
          { team: 'white', unitId: 'tf2_heavy', pos: { row: boardSize - 2, col: 1 } },
          { team: 'black', unitId: 'mc_tricky', pos: { row: 0, col: 2 } },
          { team: 'black', unitId: 'mc_gol3m', pos: { row: 1, col: 3 } },
        ],
        neutrals: [{ kind: 'corpse', pos: { row: Math.floor(boardSize / 2), col: 2 } }],
      };

      const state = createChessGame('chess_pvp', { seed: 7010 + boardSize, customSetup: setup });
      expect(state.boardSize).toBe(boardSize);
      expect(getPieceAt(state, { row: boardSize - 1, col: 2 })?.unitId).toBe('myers');
      expect(state.neutrals).toHaveLength(1);

      const heavy = state.pieces.find((p) => p.unitId === 'tf2_heavy')!;
      const moves = getLegalMoves(state, heavy);
      expect(moves.length).toBeGreaterThan(0);
      const res = applyGameAction(state, {
        type: 'MOVE_PIECE',
        pieceId: heavy.id,
        to: moves[0].to,
      });
      expect(res.valid).toBe(true);
    }
  });
});

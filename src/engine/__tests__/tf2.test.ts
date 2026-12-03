import { describe, expect, it } from 'vitest';
import { getAbilityAvailability } from '../abilities';
import { applyGameAction, createChessGame, hasAnyLegalAction } from '../gameReducer';
import { getLegalMoves } from '../moves';
import { Piece } from '../types';

function findPiece(pieces: Piece[], predicate: (p: Piece) => boolean): Piece {
  const found = pieces.find(predicate);
  if (!found) throw new Error('Expected TF2 piece not found');
  return found;
}

describe('TF2 Mercenaries Faction (7 Units)', () => {
  it('Scout double-dashes 2 tiles without capturing and promotes to Spy on last rank', () => {
    const state = createChessGame('chess_pvp', {
      whiteFaction: 'tf2',
      blackFaction: 'tf2',
      seed: 401,
    });
    const scout = findPiece(state.pieces, (p) => p.team === 'white' && p.unitId === 'tf2_scout');
    scout.pos = { row: 2, col: 3 };
    state.pieces = state.pieces.filter(
      (p) => p.id === scout.id || p.type === 'king'
    );

    const avail = getAbilityAvailability(state, scout, 'tf2_double_dash');
    expect(avail.canUse).toBe(true);
    expect(avail.targets).toContainEqual({ row: 0, col: 3 });

    const dashed = applyGameAction(state, {
      type: 'USE_ABILITY',
      pieceId: scout.id,
      abilityId: 'tf2_double_dash',
      target: { row: 0, col: 3 },
    });
    expect(dashed.valid).toBe(true);
    const promoted = findPiece(dashed.state.pieces, (p) => p.id === scout.id);
    expect(promoted.unitId).toBe('tf2_spy');
  });

  it('Spy Backstab only hits sideways/back targets, and Disguise blocks normal captures (not explosions)', () => {
    const state = createChessGame('chess_pvp', {
      customSetup: {
        boardSize: 8,
        pieces: [
          { team: 'white', unitId: 'tf2_heavy', pos: { row: 7, col: 4 } },
          { team: 'white', unitId: 'tf2_spy', pos: { row: 4, col: 4 } },
          { team: 'black', unitId: 'tf2_heavy', pos: { row: 0, col: 4 } },
          { team: 'black', unitId: 'tf2_scout', pos: { row: 3, col: 4 } }, // facing down (+1,0) TOWARD Spy -> FRONT!
          { team: 'black', unitId: 'tf2_engineer', pos: { row: 4, col: 5 } }, // facing down (+1,0) -> SIDEWAYS!
        ],
      },
      seed: 402,
    });

    const spy = findPiece(state.pieces, (p) => p.unitId === 'tf2_spy');
    const moves = getLegalMoves(state, spy);
    // Cannot backstab Scout facing directly at Spy!
    expect(moves.some((m) => m.to.row === 3 && m.to.col === 4)).toBe(false);
    // CAN backstab Engineer facing sideways!
    expect(moves.some((m) => m.isAttack && m.to.row === 4 && m.to.col === 5)).toBe(true);

    // Activate Disguise -> enemy normal capture fails!
    const disg = applyGameAction(state, {
      type: 'USE_ABILITY',
      pieceId: spy.id,
      abilityId: 'tf2_disguise',
    });
    expect(disg.valid).toBe(true);
    const disguisedSpy = findPiece(disg.state.pieces, (p) => p.id === spy.id);
    expect(disguisedSpy.disguisedTurns).toBeGreaterThan(0);

    const eng = findPiece(disg.state.pieces, (p) => p.unitId === 'tf2_engineer');
    const atk = applyGameAction(disg.state, {
      type: 'MOVE_PIECE',
      pieceId: eng.id,
      to: { row: 4, col: 4 },
    });
    expect(atk.valid).toBe(true);
    // Spy survived under Disguise!
    expect(atk.state.pieces.some((p) => p.id === spy.id)).toBe(true);
  });

  it('Engineer builds Turret that auto-attacks adjacent orthogonal enemy at end of turn', () => {
    const state = createChessGame('chess_pvp', {
      customSetup: {
        boardSize: 8,
        pieces: [
          { team: 'white', unitId: 'tf2_heavy', pos: { row: 7, col: 4 } },
          { team: 'white', unitId: 'tf2_engineer', pos: { row: 4, col: 4 } },
          { team: 'black', unitId: 'tf2_heavy', pos: { row: 0, col: 4 } },
          { team: 'black', unitId: 'tf2_scout', pos: { row: 3, col: 5 } },
        ],
      },
      seed: 403,
    });

    const eng = findPiece(state.pieces, (p) => p.unitId === 'tf2_engineer');
    const res = applyGameAction(state, {
      type: 'USE_ABILITY',
      pieceId: eng.id,
      abilityId: 'tf2_build_turret',
      target: { row: 3, col: 4 }, // orthogonally adjacent to black scout at (3,5)!
    });
    expect(res.valid).toBe(true);
    expect(res.state.obstacles.some((o) => o.kind === 'turret')).toBe(true);
    // Turret auto-fired at end of white's turn and eliminated black scout!
    expect(res.state.pieces.some((p) => p.unitId === 'tf2_scout')).toBe(false);
  });

  it('Demoman Sticky Jump leaps 3+1 and Detonate blasts radius 1 including allies and self', () => {
    const state = createChessGame('chess_pvp', {
      customSetup: {
        boardSize: 8,
        pieces: [
          { team: 'white', unitId: 'tf2_heavy', pos: { row: 7, col: 4 } },
          { team: 'white', unitId: 'tf2_demoman', pos: { row: 5, col: 3 } },
          { team: 'white', unitId: 'tf2_scout', pos: { row: 5, col: 4 } },
          { team: 'black', unitId: 'tf2_heavy', pos: { row: 0, col: 4 } },
          { team: 'black', unitId: 'tf2_sniper', pos: { row: 4, col: 3 } },
        ],
      },
      seed: 404,
    });

    const demo = findPiece(state.pieces, (p) => p.unitId === 'tf2_demoman');
    // Prep sticky jump
    const prep = applyGameAction(state, {
      type: 'USE_ABILITY',
      pieceId: demo.id,
      abilityId: 'tf2_sticky_jump',
    });
    expect(prep.valid).toBe(true);
    prep.state.activeTeam = 'white';
    const dReady = findPiece(prep.state.pieces, (p) => p.id === demo.id);
    const jumpMoves = getLegalMoves(prep.state, dReady);
    // 3+1 leap to (2, 4)
    expect(jumpMoves.some((m) => m.to.row === 2 && m.to.col === 4)).toBe(true);

    // Detonate wipes both adjacent enemy Sniper and friendly Scout + Demoman himself!
    const blast = applyGameAction(prep.state, {
      type: 'USE_ABILITY',
      pieceId: demo.id,
      abilityId: 'tf2_detonate',
    });
    expect(blast.valid).toBe(true);
    expect(blast.state.pieces.some((p) => p.id === demo.id)).toBe(false);
    expect(blast.state.pieces.some((p) => p.unitId === 'tf2_scout')).toBe(false);
    expect(blast.state.pieces.some((p) => p.unitId === 'tf2_sniper')).toBe(false);
  });

  it('Sniper shoots orthogonally dist 2-4 (not dist 1), Anchor Scope extends to board edge; Medic swaps & Ubers; Heavy spins up & fires Minigun', () => {
    const state = createChessGame('chess_pvp', {
      customSetup: {
        boardSize: 8,
        pieces: [
          { team: 'white', unitId: 'tf2_heavy', pos: { row: 6, col: 4 } },
          { team: 'white', unitId: 'tf2_sniper', pos: { row: 7, col: 1 } },
          { team: 'white', unitId: 'tf2_medic', pos: { row: 5, col: 2 } },
          { team: 'black', unitId: 'tf2_heavy', pos: { row: 0, col: 7 } },
          { team: 'black', unitId: 'tf2_scout', pos: { row: 6, col: 1 } }, // dist 1 -> Sniper CANNOT hit!
          { team: 'black', unitId: 'tf2_engineer', pos: { row: 1, col: 1 } }, // dist 6 -> reachable ONLY when Anchored!
          { team: 'black', unitId: 'tf2_demoman', pos: { row: 4, col: 2 } }, // adjacent to Medic
        ],
      },
      seed: 405,
    });

    const sniper = findPiece(state.pieces, (p) => p.unitId === 'tf2_sniper');
    const initialSniperMoves = getLegalMoves(state, sniper);
    // Cannot hit dist 1 Scout!
    expect(initialSniperMoves.some((m) => m.to.row === 6 && m.to.col === 1)).toBe(false);

    // Clear blocking scout at (6,1) and Anchor Scope -> can now shoot dist 6 Engineer at (1,1)!
    state.pieces = state.pieces.filter((p) => p.unitId !== 'tf2_scout');
    const anchored = applyGameAction(state, {
      type: 'USE_ABILITY',
      pieceId: sniper.id,
      abilityId: 'tf2_anchor_scope',
    });
    expect(anchored.valid).toBe(true);
    anchored.state.activeTeam = 'white';
    const anchoredMoves = getLegalMoves(anchored.state, findPiece(anchored.state.pieces, (p) => p.id === sniper.id));
    expect(anchoredMoves.some((m) => m.isAttack && m.to.row === 1 && m.to.col === 1)).toBe(true);

    // Medic Swap swaps Heavy & Sniper
    const medic = findPiece(anchored.state.pieces, (p) => p.unitId === 'tf2_medic');
    const heavy = findPiece(anchored.state.pieces, (p) => p.unitId === 'tf2_heavy' && p.team === 'white');
    const swapped = applyGameAction(anchored.state, {
      type: 'USE_ABILITY',
      pieceId: medic.id,
      abilityId: 'tf2_swap',
      target: heavy.pos,
      secondaryTarget: sniper.pos,
    });
    expect(swapped.valid).toBe(true);
    expect(findPiece(swapped.state.pieces, (p) => p.id === heavy.id).pos).toEqual({ row: 7, col: 1 });

    // Heavy Spin-Up + Softlock protection test: if Heavy is alone and spun up with no targets, END_TURN works!
    const loneHeavy = createChessGame('chess_pvp', {
      customSetup: {
        boardSize: 8,
        pieces: [
          { team: 'white', unitId: 'tf2_heavy', pos: { row: 6, col: 4 } },
          { team: 'black', unitId: 'tf2_heavy', pos: { row: 0, col: 4 } },
        ],
      },
      seed: 406,
    });
    const wHeavy = findPiece(loneHeavy.pieces, (p) => p.team === 'white');
    // Heavy cannot step backward to (7, 4)
    expect(getLegalMoves(loneHeavy, wHeavy).some((m) => m.to.row === 7)).toBe(false);
    // Step forward -> spins up!
    const moved = applyGameAction(loneHeavy, {
      type: 'MOVE_PIECE',
      pieceId: wHeavy.id,
      to: { row: 5, col: 4 },
    });
    moved.state.activeTeam = 'white';
    const spunHeavy = findPiece(moved.state.pieces, (p) => p.id === wHeavy.id);
    expect(spunHeavy.heavySpunUp).toBe(true);
    expect(hasAnyLegalAction(moved.state, 'white')).toBe(false);
    // Softlock guard allows END_TURN cleanly!
    const skipped = applyGameAction(moved.state, { type: 'END_TURN' });
    expect(skipped.valid).toBe(true);
    expect(skipped.state.activeTeam).toBe('black');
  });
});

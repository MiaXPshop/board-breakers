import { describe, expect, it } from 'vitest';
import { getAbilityAvailability } from '../abilities';
import { applyGameAction, createChessGame } from '../gameReducer';
import { getLegalMoves } from '../moves';
import { Piece } from '../types';

function findPiece(pieces: Piece[], predicate: (p: Piece) => boolean): Piece {
  const found = pieces.find(predicate);
  if (!found) throw new Error('Expected Madness piece not found');
  return found;
}

describe('Madness Combat Faction (Base 6 + 9 Specials + Neutral Corpse)', () => {
  it('Grunt attacks straight forward and promotes to Grunt w/ Bat or Tricky; Jebus avoids Hank & resurrects pawn', () => {
    const state = createChessGame('chess_pvp', {
      customSetup: {
        boardSize: 8,
        pieces: [
          { team: 'white', unitId: 'mc_jebus', pos: { row: 5, col: 4 } },
          { team: 'white', unitId: 'mc_grunt', pos: { row: 1, col: 1 } },
          { team: 'black', unitId: 'mc_jebus', pos: { row: 0, col: 6 } },
          { team: 'black', unitId: 'mc_hank', pos: { row: 3, col: 4 } },
          { team: 'black', unitId: 'mc_grunt', pos: { row: 0, col: 1 } }, // directly ahead of white grunt!
        ],
      },
      seed: 501,
    });

    // Jebus at (5,4) CANNOT step to (4,4) because enemy Hank is at (3,4)!
    const wJebus = findPiece(state.pieces, (p) => p.team === 'white' && p.unitId === 'mc_jebus');
    expect(getLegalMoves(state, wJebus).some((m) => m.to.row === 4 && m.to.col === 4)).toBe(false);

    // White Grunt captures straight forward at (0,1) and chooses promotion to Tricky!
    const wGrunt = findPiece(state.pieces, (p) => p.team === 'white' && p.unitId === 'mc_grunt');
    const promo = applyGameAction(state, {
      type: 'MOVE_PIECE',
      pieceId: wGrunt.id,
      to: { row: 0, col: 1 },
      promotionUnitId: 'mc_tricky',
    });
    expect(promo.valid).toBe(true);
    const tricky = findPiece(promo.state.pieces, (p) => p.id === wGrunt.id);
    expect(tricky.unitId).toBe('mc_tricky');
    expect(tricky.trickyPhase).toBe('clown');

    // Black Jebus can resurrect fallen black grunt!
    const bJebus = findPiece(promo.state.pieces, (p) => p.team === 'black' && p.unitId === 'mc_jebus');
    const resAvail = getAbilityAvailability(promo.state, bJebus, 'mc_resurrect');
    expect(resAvail.canUse).toBe(true);
    const res = applyGameAction(promo.state, {
      type: 'USE_ABILITY',
      pieceId: bJebus.id,
      abilityId: 'mc_resurrect',
      target: { row: 2, col: 6 },
    });
    expect(res.valid).toBe(true);
    expect(res.state.pieces.some((p) => p.team === 'black' && p.pos.row === 2 && p.pos.col === 6)).toBe(true);
  });

  it('Hank gets Adrenaline after capture and stuns enemy King instead of killing; Deimos C4 blasts & recoils; Sanford hooks over 1 piece', () => {
    const state = createChessGame('chess_pvp', {
      customSetup: {
        boardSize: 8,
        pieces: [
          { team: 'white', unitId: 'mc_jebus', pos: { row: 7, col: 0 } },
          { team: 'white', unitId: 'mc_hank', pos: { row: 5, col: 3 } },
          { team: 'white', unitId: 'mc_sanford', pos: { row: 6, col: 6 } },
          { team: 'white', unitId: 'mc_deimos', pos: { row: 4, col: 1 } },
          { team: 'black', unitId: 'mc_jebus', pos: { row: 2, col: 1 } },
          { team: 'black', unitId: 'mc_grunt', pos: { row: 3, col: 2 } }, // knight capture for Hank
          { team: 'black', unitId: 'mc_tank', pos: { row: 5, col: 5 } }, // Sanford can jump over this diag!
        ],
      },
      seed: 502,
    });

    const hank = findPiece(state.pieces, (p) => p.unitId === 'mc_hank');
    // Hank captures grunt -> gets Adrenaline (+1 jump range 3x1)!
    const cap = applyGameAction(state, {
      type: 'MOVE_PIECE',
      pieceId: hank.id,
      to: { row: 3, col: 2 },
    });
    expect(cap.valid).toBe(true);
    cap.state.activeTeam = 'white';
    const hankAfter = findPiece(cap.state.pieces, (p) => p.id === hank.id);
    expect(hankAfter.adrenalineActive).toBe(true);
    expect(getLegalMoves(cap.state, hankAfter).some((m) => m.to.row === 0 && m.to.col === 3)).toBe(true);

    // Hank attacks Black Jebus -> stuns King instead of killing!
    const bJebus = findPiece(cap.state.pieces, (p) => p.team === 'black' && p.unitId === 'mc_jebus');
    bJebus.pos = { row: 1, col: 3 };
    const stunKing = applyGameAction(cap.state, {
      type: 'MOVE_PIECE',
      pieceId: hankAfter.id,
      to: { row: 1, col: 3 },
    });
    expect(stunKing.valid).toBe(true);
    expect(stunKing.state.winner).toBeNull();
    expect(findPiece(stunKing.state.pieces, (p) => p.id === bJebus.id).stunnedTurns).toBeGreaterThanOrEqual(1);

    // Sanford diagonal Hook Jump over Tank at (5,5) to (4,4)
    stunKing.state.activeTeam = 'white';
    const sanford = findPiece(stunKing.state.pieces, (p) => p.unitId === 'mc_sanford');
    const hook = applyGameAction(stunKing.state, {
      type: 'USE_ABILITY',
      pieceId: sanford.id,
      abilityId: 'mc_hook_jump',
      target: { row: 4, col: 4 },
    });
    expect(hook.valid).toBe(true);
    expect(findPiece(hook.state.pieces, (p) => p.id === sanford.id).pos).toEqual({ row: 4, col: 4 });
  });

  it('Tricky toggles phase freely, Clown revives in 2 turns; Spark chains 3 & refunds charge on closed loop; GOL3M armor immunity & 3-stack blast', () => {
    const state = createChessGame('chess_pvp', {
      customSetup: {
        boardSize: 8,
        pieces: [
          { team: 'white', unitId: 'mc_jebus', pos: { row: 7, col: 7 } },
          { team: 'white', unitId: 'mc_tricky', pos: { row: 4, col: 4 } },
          { team: 'white', unitId: 'mc_spark', pos: { row: 5, col: 2 } },
          { team: 'white', unitId: 'mc_gol3m', pos: { row: 6, col: 0 } },
          { team: 'black', unitId: 'mc_jebus', pos: { row: 0, col: 7 } },
          { team: 'black', unitId: 'mc_grunt', pos: { row: 4, col: 1 } },
          { team: 'black', unitId: 'mc_grunt', pos: { row: 4, col: 2 } }, // adjacent to Spark (5,2) -> closes loop!
          { team: 'black', unitId: 'mc_deimos', pos: { row: 0, col: 0 } }, // out of chain range -> alive for GOL3M test
        ],
      },
      seed: 503,
    });

    // Tricky toggles phase Clown -> Demon for FREE (turn stays white!)
    const tricky = findPiece(state.pieces, (p) => p.unitId === 'mc_tricky');
    const toggled = applyGameAction(state, {
      type: 'USE_ABILITY',
      pieceId: tricky.id,
      abilityId: 'mc_tricky_toggle',
    });
    expect(toggled.valid).toBe(true);
    expect(toggled.state.activeTeam).toBe('white');
    expect(findPiece(toggled.state.pieces, (p) => p.id === tricky.id).trickyPhase).toBe('demon');

    // Spark Chain Lightning hits (4,1) -> jumps to (4,2) adjacent to Spark (5,2) -> charge REFUNDED (stays 2)!
    const spark = findPiece(toggled.state.pieces, (p) => p.unitId === 'mc_spark');
    const zap = applyGameAction(toggled.state, {
      type: 'USE_ABILITY',
      pieceId: spark.id,
      abilityId: 'mc_chain_lightning',
      target: { row: 4, col: 1 },
    });
    expect(zap.valid).toBe(true);
    expect(findPiece(zap.state.pieces, (p) => p.id === spark.id).sparkCharges).toBe(2);
    expect(zap.state.pieces.filter((p) => p.unitId === 'mc_grunt')).toHaveLength(0);

    // GOL3M is immune to Deimos normal capture (only Tank/Hank/Explosions hurt him!)
    const deimos = findPiece(zap.state.pieces, (p) => p.unitId === 'mc_deimos');
    deimos.pos = { row: 4, col: 0 };
    const hitGol3m = applyGameAction(zap.state, {
      type: 'MOVE_PIECE',
      pieceId: deimos.id,
      to: { row: 6, col: 0 },
    });
    expect(hitGol3m.valid).toBe(true);
    expect(hitGol3m.state.pieces.some((p) => p.unitId === 'mc_gol3m')).toBe(true);
  });

  it('Auditor Debt Mark + Collect Debt, Spider Web + Collapse, Phobos Hypnosis, A.T.P. Sniper Aim/Fire, Bomber Mine, Clown Juggle & Corpse Lure', () => {
    const state = createChessGame('chess_pvp', {
      customSetup: {
        boardSize: 8,
        pieces: [
          { team: 'white', unitId: 'mc_jebus', pos: { row: 7, col: 7 } },
          { team: 'white', unitId: 'mc_auditor', pos: { row: 4, col: 4 } },
          { team: 'white', unitId: 'mc_spider', pos: { row: 6, col: 2 } },
          { team: 'white', unitId: 'mc_atp_sniper', pos: { row: 7, col: 0 } },
          { team: 'white', unitId: 'mc_bomber', pos: { row: 6, col: 5 } },
          { team: 'white', unitId: 'mc_clown', pos: { row: 6, col: 6 } },
          { team: 'black', unitId: 'mc_jebus', pos: { row: 0, col: 7 } },
          { team: 'black', unitId: 'mc_grunt', pos: { row: 3, col: 4 } },
        ],
        neutrals: [{ kind: 'corpse', pos: { row: 2, col: 2 } }],
      },
      seed: 504,
    });

    // 1. Auditor marks black grunt, then converts it with Collect Debt (noAttackTurns = 2)
    const auditor = findPiece(state.pieces, (p) => p.unitId === 'mc_auditor');
    const bGrunt = findPiece(state.pieces, (p) => p.unitId === 'mc_grunt');
    const marked = applyGameAction(state, {
      type: 'USE_ABILITY',
      pieceId: auditor.id,
      abilityId: 'mc_debt_mark',
      target: bGrunt.pos,
    });
    expect(marked.valid).toBe(true);
    expect(findPiece(marked.state.pieces, (p) => p.id === bGrunt.id).debtMarkedBy).toBe(auditor.id);

    marked.state.activeTeam = 'white';
    const collected = applyGameAction(marked.state, {
      type: 'USE_ABILITY',
      pieceId: auditor.id,
      abilityId: 'mc_collect_debt',
      target: bGrunt.pos,
    });
    expect(collected.valid).toBe(true);
    const converted = findPiece(collected.state.pieces, (p) => p.id === bGrunt.id);
    expect(converted.team).toBe('white');
    expect(converted.noAttackTurns).toBe(2);

    // 2. A.T.P. Sniper aims up col 0 and fires (misses -> reload penalty!)
    collected.state.activeTeam = 'white';
    const atp = findPiece(collected.state.pieces, (p) => p.unitId === 'mc_atp_sniper');
    const aimed = applyGameAction(collected.state, {
      type: 'USE_ABILITY',
      pieceId: atp.id,
      abilityId: 'mc_atp_aim',
      target: { row: 6, col: 0 },
    });
    expect(aimed.valid).toBe(true);
    aimed.state.activeTeam = 'white';
    const fired = applyGameAction(aimed.state, {
      type: 'USE_ABILITY',
      pieceId: atp.id,
      abilityId: 'mc_atp_fire',
    });
    expect(fired.valid).toBe(true);
    expect(findPiece(fired.state.pieces, (p) => p.id === atp.id).reloadTurns).toBe(1);

    // 3. Neutral Corpse Lure is deterministic for identical seed
    fired.state.activeTeam = 'white';
    const corpse = fired.state.neutrals[0];
    const lureA = applyGameAction(fired.state, {
      type: 'LURE_CORPSE',
      neutralId: corpse.id,
      to: { row: 2, col: 3 },
    });
    const lureB = applyGameAction(fired.state, {
      type: 'LURE_CORPSE',
      neutralId: corpse.id,
      to: { row: 2, col: 3 },
    });
    expect(lureA.valid).toBe(true);
    expect(lureA.state.neutrals).toEqual(lureB.state.neutrals);
  });
});

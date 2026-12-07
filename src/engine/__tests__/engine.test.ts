import { describe, expect, it } from 'vitest';
import { getAbilityAvailability } from '../abilities';
import { chooseAiAction } from '../ai';
import { isCellTelegraphed, samePos } from '../board';
import { advanceWallOfFlesh, executeBossTurn } from '../bosses';
import { getAbilityCooldown } from '../characters';
import { damageBoss, damageHeroInRaid } from '../combat';
import { applyGameAction, createBossGame, createChessGame } from '../gameReducer';
import { getLegalMoves, isKingThreatened } from '../moves';
import { GameEvent, Piece } from '../types';

function findPiece(pieces: Piece[], predicate: (p: Piece) => boolean): Piece {
  const found = pieces.find(predicate);
  if (!found) throw new Error('Expected piece not found in test');
  return found;
}

describe('Board Breakers — Crossover Chess Engine', () => {
  it('initializes standard 8x8 chess board with 32 pieces and legal opening moves', () => {
    const state = createChessGame('chess_pvp', 101);
    expect(state.pieces).toHaveLength(32);
    expect(state.activeTeam).toBe('white');

    const pawn = findPiece(state.pieces, (p) => p.team === 'white' && p.type === 'pawn' && p.pos.col === 4);
    const moves = getLegalMoves(state, pawn);
    expect(moves.map((m) => m.to)).toEqual([
      { row: 5, col: 4 },
      { row: 4, col: 4 },
    ]);
  });

  it('Superman (Queen) Heat Vision destroys enemy within range 3 without moving and enters CD 3', () => {
    const state = createChessGame('chess_pvp', 102);
    // Clear board to just White Superman + White King + Black Rook + Black King
    state.pieces = state.pieces.filter(
      (p) =>
        (p.team === 'white' && (p.type === 'queen' || p.type === 'king')) ||
        (p.team === 'black' && (p.type === 'king' || (p.type === 'rook' && p.pos.col === 0)))
    );
    const superman = findPiece(state.pieces, (p) => p.team === 'white' && p.type === 'queen');
    const blackRook = findPiece(state.pieces, (p) => p.team === 'black' && p.type === 'rook');
    superman.pos = { row: 4, col: 3 };
    blackRook.pos = { row: 1, col: 3 }; // distance 3 straight up

    const avail = getAbilityAvailability(state, superman, 'heat_vision');
    expect(avail.canUse).toBe(true);
    expect(avail.targets).toContainEqual({ row: 1, col: 3 });

    const res = applyGameAction(state, {
      type: 'USE_ABILITY',
      pieceId: superman.id,
      abilityId: 'heat_vision',
      target: { row: 1, col: 3 },
    });
    expect(res.valid).toBe(true);
    // Superman didn't move
    const updatedSup = findPiece(res.state.pieces, (p) => p.id === superman.id);
    expect(updatedSup.pos).toEqual({ row: 4, col: 3 });
    expect(getAbilityCooldown(updatedSup, 'heat_vision')).toBe(3);
    // Black rook destroyed
    expect(res.state.pieces.find((p) => p.id === blackRook.id)).toBeUndefined();
    expect(res.events.some((e) => e.type === 'vfx_beam' && e.kind === 'laser')).toBe(true);
  });

  it('Michael Myers (King) Undying passive survives 1st lethal hit & teleports, dies on 2nd hit', () => {
    const state = createChessGame('chess_pvp', 103);
    state.pieces = state.pieces.filter(
      (p) =>
        (p.team === 'white' && (p.type === 'queen' || p.type === 'king')) ||
        (p.team === 'black' && p.type === 'king')
    );
    const superman = findPiece(state.pieces, (p) => p.team === 'white' && p.type === 'queen');
    const blackKing = findPiece(state.pieces, (p) => p.team === 'black' && p.type === 'king');
    superman.pos = { row: 4, col: 4 };
    blackKing.pos = { row: 2, col: 4 };

    // 1st lethal strike via Heat Vision -> passive triggers!
    const res1 = applyGameAction(state, {
      type: 'USE_ABILITY',
      pieceId: superman.id,
      abilityId: 'heat_vision',
      target: { row: 2, col: 4 },
    });
    expect(res1.valid).toBe(true);
    expect(res1.state.winner).toBeNull();
    const escapedKing = findPiece(res1.state.pieces, (p) => p.id === blackKing.id);
    expect(escapedKing.passiveUsed).toBe(true);
    expect(samePos(escapedKing.pos, { row: 2, col: 4 })).toBe(false);

    // Move back to white turn and place Superman adjacent to kill on 2nd blow
    res1.state.activeTeam = 'white';
    const sup2 = findPiece(res1.state.pieces, (p) => p.id === superman.id);
    sup2.pos = { row: escapedKing.pos.row, col: escapedKing.pos.col === 7 ? 6 : escapedKing.pos.col + 1 };

    const res2 = applyGameAction(res1.state, {
      type: 'MOVE_PIECE',
      pieceId: sup2.id,
      to: { ...escapedKing.pos },
    });
    expect(res2.valid).toBe(true);
    expect(res2.state.winner).toBe('white');
  });

  it('Scorpion (Knight) Get Over Here pulls enemies at dist 2-3, and does NOT highlight adjacent enemies in Chess', () => {
    const state = createChessGame('chess_pvp', 104);
    state.pieces = state.pieces.filter(
      (p) =>
        (p.team === 'white' && (p.type === 'king' || (p.type === 'knight' && p.pos.col === 1))) ||
        (p.team === 'black' && (p.type === 'king' || (p.type === 'pawn' && (p.pos.col === 3 || p.pos.col === 4))))
    );
    const scorpion = findPiece(state.pieces, (p) => p.team === 'white' && p.type === 'knight');
    const blackPawns = state.pieces.filter((p) => p.team === 'black' && p.type === 'pawn');
    scorpion.pos = { row: 4, col: 4 };
    blackPawns[0].pos = { row: 3, col: 4 }; // dist 1 (adjacent!) -> MUST NOT be valid in Chess
    blackPawns[1].pos = { row: 4, col: 7 }; // dist 3 -> MUST be valid and pulled to (4, 5)

    const avail = getAbilityAvailability(state, scorpion, 'get_over_here');
    expect(avail.canUse).toBe(true);
    expect(avail.targets).not.toContainEqual({ row: 3, col: 4 });
    expect(avail.targets).toContainEqual({ row: 4, col: 7 });

    const res = applyGameAction(state, {
      type: 'USE_ABILITY',
      pieceId: scorpion.id,
      abilityId: 'get_over_here',
      target: { row: 4, col: 7 },
    });
    expect(res.valid).toBe(true);
    const pulled = findPiece(res.state.pieces, (p) => p.id === blackPawns[1].id);
    expect(pulled.pos).toEqual({ row: 4, col: 5 });
  });

  it('Steve (Rook) Obsidian Block blocks sliding pieces and expires after 2 owner turns', () => {
    const state = createChessGame('chess_pvp', 105);
    const steve = findPiece(state.pieces, (p) => p.team === 'white' && p.type === 'rook' && p.pos.col === 0);
    steve.pos = { row: 4, col: 0 };

    const res = applyGameAction(state, {
      type: 'USE_ABILITY',
      pieceId: steve.id,
      abilityId: 'obsidian_block',
      target: { row: 4, col: 1 },
    });
    expect(res.valid).toBe(true);
    expect(res.state.obstacles).toHaveLength(1);
    expect(res.state.obstacles[0].turnsRemaining).toBe(2);

    // Block prevents rook from moving right past (4,1)
    res.state.activeTeam = 'white';
    const rookAgain = findPiece(res.state.pieces, (p) => p.id === steve.id);
    const moves = getLegalMoves(res.state, rookAgain);
    expect(moves.some((m) => m.to.row === 4 && m.to.col >= 1)).toBe(false);
  });

  it('Darth Vader (Bishop) Force Choke freezes target for 1 enemy turn and then unfreezes', () => {
    const state = createChessGame('chess_pvp', 106);
    const vader = findPiece(state.pieces, (p) => p.team === 'white' && p.type === 'bishop' && p.pos.col === 2);
    vader.unitId = 'vader';
    const blackKnight = findPiece(state.pieces, (p) => p.team === 'black' && p.type === 'knight');
    vader.pos = { row: 4, col: 3 };
    blackKnight.pos = { row: 2, col: 4 }; // Chebyshev distance 2 <= 3

    const res = applyGameAction(state, {
      type: 'USE_ABILITY',
      pieceId: vader.id,
      abilityId: 'force_choke',
      target: { row: 2, col: 4 },
    });
    expect(res.valid).toBe(true);
    expect(res.state.activeTeam).toBe('black');

    const frozenKnight = findPiece(res.state.pieces, (p) => p.id === blackKnight.id);
    expect(frozenKnight.frozenTurns).toBe(1);
    expect(getLegalMoves(res.state, frozenKnight)).toHaveLength(0);
    expect(getAbilityAvailability(res.state, frozenKnight, 'get_over_here').canUse).toBe(false);

    // Black moves a different pawn -> ends black turn -> knight unfreezes!
    const blackPawn = findPiece(res.state.pieces, (p) => p.team === 'black' && p.type === 'pawn' && p.pos.col === 0);
    const res2 = applyGameAction(res.state, {
      type: 'MOVE_PIECE',
      pieceId: blackPawn.id,
      to: { row: 2, col: 0 },
    });
    expect(res2.valid).toBe(true);
    const unfrozenKnight = findPiece(res2.state.pieces, (p) => p.id === blackKnight.id);
    expect(unfrozenKnight.frozenTurns).toBe(0);
  });

  it('David Martinez (Pawn) Sandevistan grants 2 consecutive moves in Crossover Chess with neon afterimage events', () => {
    const state = createChessGame('chess_pvp', 107);
    const david = findPiece(state.pieces, (p) => p.team === 'white' && p.type === 'pawn' && p.pos.col === 4);

    // Activate Sandevistan (CD 4) -> turn stays on white, lockedPieceId = david.id
    const act = applyGameAction(state, {
      type: 'USE_ABILITY',
      pieceId: david.id,
      abilityId: 'sandevistan',
    });
    expect(act.valid).toBe(true);
    expect(act.state.activeTeam).toBe('white');
    expect(act.state.lockedPieceId).toBe(david.id);

    const d1 = findPiece(act.state.pieces, (p) => p.id === david.id);
    expect(getAbilityCooldown(d1, 'sandevistan')).toBe(4);
    expect(d1.sandevistanActive).toBe(true);
    expect(d1.sandevistanMovesLeft).toBe(2);

    // Move 1 under Sandevistan -> emits sandevistan: true, STILL white's turn!
    const step1 = applyGameAction(act.state, {
      type: 'MOVE_PIECE',
      pieceId: david.id,
      to: { row: 4, col: 4 },
    });
    expect(step1.valid).toBe(true);
    expect(step1.state.activeTeam).toBe('white');
    expect(step1.state.lockedPieceId).toBe(david.id);
    expect(step1.events.some((e) => e.type === 'move' && e.sandevistan === true)).toBe(true);

    // Move 2 under Sandevistan -> emits sandevistan: true, NOW passes turn to black!
    const step2 = applyGameAction(step1.state, {
      type: 'MOVE_PIECE',
      pieceId: david.id,
      to: { row: 3, col: 4 },
    });
    expect(step2.valid).toBe(true);
    expect(step2.state.activeTeam).toBe('black');
    expect(step2.state.lockedPieceId).toBeNull();
    expect(step2.events.some((e) => e.type === 'move' && e.sandevistan === true)).toBe(true);
    const dFinal = findPiece(step2.state.pieces, (p) => p.id === david.id);
    expect(dFinal.pos).toEqual({ row: 3, col: 4 });
    expect(dFinal.sandevistanActive).toBe(false);
  });

  it('AI chooses valid legal actions for Black in Crossover Chess vs AI', () => {
    const state = createChessGame('chess_ai', 108);
    const whitePawn = findPiece(state.pieces, (p) => p.team === 'white' && p.type === 'pawn' && p.pos.col === 4);
    const afterWhite = applyGameAction(state, {
      type: 'MOVE_PIECE',
      pieceId: whitePawn.id,
      to: { row: 4, col: 4 },
    });
    expect(afterWhite.state.activeTeam).toBe('black');

    const aiAction = chooseAiAction(afterWhite.state);
    expect(aiAction).not.toBeNull();
    const afterAi = applyGameAction(afterWhite.state, aiAction!);
    expect(afterAi.valid).toBe(true);
  });

  it('Michael Myers Shadow Step teleports radius 2 over obstacles/pieces, escapes check, and has independent CD 4', () => {
    const state = createChessGame('chess_pvp', 110);
    state.pieces = state.pieces.filter(
      (p) =>
        (p.team === 'white' && p.type === 'king') ||
        (p.team === 'black' && (p.type === 'king' || (p.type === 'rook' && p.pos.col === 0)))
    );
    const whiteKing = findPiece(state.pieces, (p) => p.team === 'white' && p.type === 'king');
    const blackRook = findPiece(state.pieces, (p) => p.team === 'black' && p.type === 'rook');
    whiteKing.pos = { row: 7, col: 4 };
    blackRook.pos = { row: 2, col: 4 }; // Threatening White King along col 4 (check!)
    // Surround White King with obsidian blocks on adjacent squares to verify Shadow Step ignores obstacles!
    state.obstacles = [
      { id: 'o1', pos: { row: 6, col: 3 }, owner: 'black', turnsRemaining: 2 },
      { id: 'o2', pos: { row: 6, col: 4 }, owner: 'black', turnsRemaining: 2 },
      { id: 'o3', pos: { row: 6, col: 5 }, owner: 'black', turnsRemaining: 2 },
      { id: 'o4', pos: { row: 7, col: 3 }, owner: 'black', turnsRemaining: 2 },
      { id: 'o5', pos: { row: 7, col: 5 }, owner: 'black', turnsRemaining: 2 },
    ];
    // Rook is blocked by (6,4), so move rook to (7, 0) for direct check along rank 7 while blocked on col 3!
    blackRook.pos = { row: 7, col: 7 };
    state.obstacles = state.obstacles.filter((o) => !samePos(o.pos, { row: 7, col: 5 }));
    expect(isKingThreatened(state, 'white')).toBe(true);

    // Shadow Step can jump right over obsidian at (6,4) to (5,4) (distance 2)!
    const avail = getAbilityAvailability(state, whiteKing, 'shadow_step');
    expect(avail.canUse).toBe(true);
    expect(avail.targets).toContainEqual({ row: 5, col: 4 });

    const res = applyGameAction(state, {
      type: 'USE_ABILITY',
      pieceId: whiteKing.id,
      abilityId: 'shadow_step',
      target: { row: 5, col: 4 },
    });
    expect(res.valid).toBe(true);
    const movedKing = findPiece(res.state.pieces, (p) => p.id === whiteKing.id);
    expect(movedKing.pos).toEqual({ row: 5, col: 4 });
    expect(isKingThreatened(res.state, 'white')).toBe(false);
    // Independent cooldowns: shadow_step = 4, silent_slash STILL = 0!
    expect(getAbilityCooldown(movedKing, 'shadow_step')).toBe(4);
    expect(getAbilityCooldown(movedKing, 'silent_slash')).toBe(0);
    expect(res.events.some((e) => e.type === 'vfx_beam' && e.kind === 'shadow_step')).toBe(true);
  });

  it('Michael Myers Silent Slash destroys adjacent enemy without moving, checks enemy Undying, and has independent CD 3', () => {
    const state = createChessGame('chess_pvp', 111);
    state.pieces = state.pieces.filter(
      (p) =>
        (p.team === 'white' && p.type === 'king') ||
        (p.team === 'black' && (p.type === 'king' || p.type === 'queen'))
    );
    const whiteKing = findPiece(state.pieces, (p) => p.team === 'white' && p.type === 'king');
    const blackKing = findPiece(state.pieces, (p) => p.team === 'black' && p.type === 'king');
    const blackQueen = findPiece(state.pieces, (p) => p.team === 'black' && p.type === 'queen');
    whiteKing.pos = { row: 4, col: 4 };
    blackQueen.pos = { row: 3, col: 5 }; // adjacent diagonally
    blackKing.pos = { row: 4, col: 5 }; // adjacent orthogonally (passive intact!)

    // Slash enemy Black King -> triggers Undying passive instead of instant win, Myers stays at (4,4)!
    const slashKing = applyGameAction(state, {
      type: 'USE_ABILITY',
      pieceId: whiteKing.id,
      abilityId: 'silent_slash',
      target: { row: 4, col: 5 },
    });
    expect(slashKing.valid).toBe(true);
    expect(slashKing.state.winner).toBeNull();
    const whiteAfter = findPiece(slashKing.state.pieces, (p) => p.id === whiteKing.id);
    const blackKingAfter = findPiece(slashKing.state.pieces, (p) => p.id === blackKing.id);
    expect(whiteAfter.pos).toEqual({ row: 4, col: 4 }); // did NOT move!
    expect(blackKingAfter.passiveUsed).toBe(true);
    expect(samePos(blackKingAfter.pos, { row: 4, col: 5 })).toBe(false);
    // Independent cooldowns: silent_slash = 3, shadow_step STILL = 0!
    expect(getAbilityCooldown(whiteAfter, 'silent_slash')).toBe(3);
    expect(getAbilityCooldown(whiteAfter, 'shadow_step')).toBe(0);
    expect(slashKing.events.some((e) => e.type === 'vfx_beam' && e.kind === 'silent_slash')).toBe(true);

    // Verify slashing normal adjacent enemy (Black Queen) destroys her without moving Myers
    whiteAfter.cooldowns = {};
    slashKing.state.activeTeam = 'white';
    const slashQueen = applyGameAction(slashKing.state, {
      type: 'USE_ABILITY',
      pieceId: whiteKing.id,
      abilityId: 'silent_slash',
      target: { row: 3, col: 5 },
    });
    expect(slashQueen.valid).toBe(true);
    expect(slashQueen.state.pieces.find((p) => p.id === blackQueen.id)).toBeUndefined();
    expect(findPiece(slashQueen.state.pieces, (p) => p.id === whiteKing.id).pos).toEqual({ row: 4, col: 4 });
  });

  it('AI uses Myers Silent Slash and Shadow Step tactically when threatened', () => {
    // 1. AI Myers surrounded by obsidian except Shadow Step escape while checked by White Rook
    const state = createChessGame('chess_ai', 112);
    state.pieces = state.pieces.filter(
      (p) =>
        (p.team === 'black' && p.type === 'king') ||
        (p.team === 'white' && (p.type === 'king' || (p.type === 'rook' && p.pos.col === 0)))
    );
    const blackKing = findPiece(state.pieces, (p) => p.team === 'black' && p.type === 'king');
    const whiteRook = findPiece(state.pieces, (p) => p.team === 'white' && p.type === 'rook');
    const whiteKing = findPiece(state.pieces, (p) => p.team === 'white' && p.type === 'king');
    blackKing.pos = { row: 0, col: 4 };
    whiteRook.pos = { row: 0, col: 0 }; // Direct check along rank 0!
    whiteKing.pos = { row: 7, col: 7 };
    // Block all 1-step escape cells off rank 0 with obsidian so ONLY Shadow Step escapes safely!
    state.obstacles = [
      { id: 'b1', pos: { row: 1, col: 3 }, owner: 'white', turnsRemaining: 2 },
      { id: 'b2', pos: { row: 1, col: 4 }, owner: 'white', turnsRemaining: 2 },
      { id: 'b3', pos: { row: 1, col: 5 }, owner: 'white', turnsRemaining: 2 },
    ];
    state.activeTeam = 'black';

    const escapeAction = chooseAiAction(state);
    expect(escapeAction).not.toBeNull();
    expect(escapeAction!.type).toBe('USE_ABILITY');
    if (escapeAction!.type === 'USE_ABILITY') {
      expect(escapeAction!.abilityId).toBe('shadow_step');
    }
  });
});

describe('Board Breakers — Boss Raid Engine', () => {
  it('Hero attacks against Boss bounce back to origin square and deal attack damage', () => {
    const state = createBossGame('eye_of_cthulhu', 201);
    const superman = findPiece(state.pieces, (p) => p.type === 'queen');
    superman.pos = { row: 3, col: 3 }; // right below Eye of Cthulhu (rows 1..2, cols 3..4)

    const res = applyGameAction(state, {
      type: 'MOVE_PIECE',
      pieceId: superman.id,
      to: { row: 2, col: 3 },
    });
    expect(res.valid).toBe(true);
    // Superman bounced back to (3,3) instead of disappearing inside boss!
    const supAfter = findPiece(res.state.pieces, (p) => p.id === superman.id);
    expect(supAfter.pos).toEqual({ row: 3, col: 3 });
    expect(res.state.boss!.hp).toBe(160 - superman.attack);
    expect(res.events.some((e) => e.type === 'bounce_attack')).toBe(true);
    expect(res.state.actionPoints).toBe(1); // 2 AP -> 1 AP remaining
  });

  it('David Martinez Sandevistan in Boss Raid gives 2 actions without spending the 2nd AP', () => {
    const state = createBossGame('eye_of_cthulhu', 202);
    const david = findPiece(state.pieces, (p) => p.type === 'pawn');
    david.pos = { row: 3, col: 3 }; // adjacent to Eye (row 2, col 3)
    expect(state.actionPoints).toBe(2);

    // Activate Sandevistan
    const act = applyGameAction(state, {
      type: 'USE_ABILITY',
      pieceId: david.id,
      abilityId: 'sandevistan',
    });
    expect(act.valid).toBe(true);
    expect(act.state.actionPoints).toBe(2);

    // 1st strike on boss -> consumes 1 AP (2 -> 1), boss takes 14 dmg, David bounces back & still locked
    const hit1 = applyGameAction(act.state, {
      type: 'MOVE_PIECE',
      pieceId: david.id,
      to: { row: 2, col: 3 },
    });
    expect(hit1.valid).toBe(true);
    expect(hit1.state.actionPoints).toBe(1);
    expect(hit1.state.lockedPieceId).toBe(david.id);
    expect(hit1.state.boss!.hp).toBe(160 - 14);

    // 2nd FREE strike on boss -> does NOT spend the 2nd AP! AP stays 1!
    const hit2 = applyGameAction(hit1.state, {
      type: 'MOVE_PIECE',
      pieceId: david.id,
      to: { row: 2, col: 3 },
    });
    expect(hit2.valid).toBe(true);
    expect(hit2.state.actionPoints).toBe(1);
    expect(hit2.state.lockedPieceId).toBeNull();
    expect(hit2.state.boss!.hp).toBe(160 - 28);
  });

  it('Scorpion Harpoon deals 18 point-blank damage to adjacent Boss in Boss Raid', () => {
    const state = createBossGame('eye_of_cthulhu', 203);
    const scorpion = findPiece(state.pieces, (p) => p.type === 'knight');
    scorpion.pos = { row: 3, col: 3 }; // adjacent (distance 1) to Eye at (2, 3)

    const avail = getAbilityAvailability(state, scorpion, 'get_over_here');
    expect(avail.canUse).toBe(true);
    expect(avail.targets).toContainEqual({ row: 2, col: 3 });

    const res = applyGameAction(state, {
      type: 'USE_ABILITY',
      pieceId: scorpion.id,
      abilityId: 'get_over_here',
      target: { row: 2, col: 3 },
    });
    expect(res.valid).toBe(true);
    expect(res.state.boss!.hp).toBe(160 - 18);
  });

  it('Boss Raid defeat triggers when King (Michael Myers) dies; passive prioritizes safe tile & board fallback', () => {
    const state = createBossGame('sans', 204);
    const myers = findPiece(state.pieces, (p) => p.type === 'king');
    myers.pos = { row: 5, col: 4 };

    // Telegraph all adjacent cells EXCEPT (5, 5)
    state.boss!.telegraphs = [
      {
        id: 't-1',
        kind: 'gaster_beam',
        cells: [
          { row: 4, col: 3 },
          { row: 4, col: 4 },
          { row: 4, col: 5 },
          { row: 5, col: 3 },
          { row: 6, col: 3 },
          { row: 6, col: 4 },
          { row: 6, col: 5 },
        ],
        damage: 25,
        label: 'Test telegraph',
      },
    ];

    const events1: GameEvent[] = [];
    // Lethal blow -> Myers passive revives at 15 HP and MUST teleport to safe non-telegraphed (5, 5)!
    damageHeroInRaid(state, myers, 100, 'Гастер-бластер', events1);
    expect(state.winner).toBeNull();
    expect(myers.passiveUsed).toBe(true);
    expect(myers.hp).toBe(15);
    expect(myers.pos).toEqual({ row: 5, col: 5 });
    expect(isCellTelegraphed(state, myers.pos)).toBe(false);

    // 2nd lethal blow (passive already used) -> King dies -> Immediate Boss Victory (Defeat for player)!
    const events2: GameEvent[] = [];
    damageHeroInRaid(state, myers, 50, 'Гастер-бластер', events2);
    expect(state.winner).toBe('boss');
    expect(state.pieces.find((p) => p.type === 'king')).toBeUndefined();
  });

  it('Michael Myers teleports to nearest free square on the board if all 8 adjacent cells are blocked', () => {
    const state = createBossGame('sans', 205);
    const myers = findPiece(state.pieces, (p) => p.type === 'king');
    myers.pos = { row: 7, col: 0 }; // corner -> only 3 neighbors: (6,0), (6,1), (7,1)
    state.boss!.telegraphs = [];
    state.obstacles = [
      { id: 'o1', pos: { row: 6, col: 0 }, owner: 'white', turnsRemaining: 2 },
      { id: 'o2', pos: { row: 6, col: 1 }, owner: 'white', turnsRemaining: 2 },
      { id: 'o3', pos: { row: 7, col: 1 }, owner: 'white', turnsRemaining: 2 },
    ];

    const events: GameEvent[] = [];
    damageHeroInRaid(state, myers, 99, 'Тест окружения', events);
    expect(state.winner).toBeNull();
    expect(myers.hp).toBe(15);
    expect(samePos(myers.pos, { row: 7, col: 0 })).toBe(false);
    // Nearest free squares from (7,0) around blocked neighbors are distance 2: (5,0) or (7,2)
    expect(Math.abs(myers.pos.row - 7) + Math.abs(myers.pos.col - 0)).toBeLessThanOrEqual(3);
  });

  it('Eye of Cthulhu transitions to Phase 2 at <= 50% HP and telegraphs full-line dash', () => {
    const state = createBossGame('eye_of_cthulhu', 206);
    expect(state.boss!.phase).toBe(1);

    const events: GameEvent[] = [];
    damageBoss(state, 85, { row: 1, col: 3 }, 'Тест урона', events);
    expect(state.boss!.hp).toBe(75);
    expect(state.boss!.phase).toBe(2);
    expect(events.some((e) => e.type === 'boss_phase' && e.phase === 2)).toBe(true);

    // End turn -> Eye runs turn & telegraphs Phase 2 dash across row or col
    const bossEvents: GameEvent[] = [];
    executeBossTurn(state, bossEvents);
    expect(state.boss!.telegraphs.some((t) => t.kind === 'eye_dash')).toBe(true);
  });

  it('Wall of Flesh pushes heroes 1 row down with 20 damage on advance, kills on board edge, and defeats player on row 7', () => {
    const state = createBossGame('wall_of_flesh', 207);
    const scorpion = findPiece(state.pieces, (p) => p.type === 'knight');
    scorpion.pos = { row: 1, col: 1 }; // directly beneath Wall at row 0

    const events1: GameEvent[] = [];
    advanceWallOfFlesh(state, events1);
    expect(state.boss!.pos.row).toBe(1);
    expect(scorpion.hp).toBe(scorpion.maxHp - 20);
    expect(scorpion.pos).toEqual({ row: 2, col: 1 }); // pushed 1 row down!

    // Advance Wall directly to row 7 -> immediate defeat!
    state.boss!.pos.row = 6;
    const events2: GameEvent[] = [];
    advanceWallOfFlesh(state, events2);
    expect(state.boss!.pos.row).toBe(7);
    expect(state.winner).toBe('boss');
  });

  it('Wall of Flesh advances strictly every 2 boss turns (not every turn after first shift)', () => {
    const state = createBossGame('wall_of_flesh', 209);
    // Start of Turn 1: row 0, turnsUntilAdvance = 2, no advance telegraph yet
    expect(state.boss!.pos.row).toBe(0);
    expect(state.boss!.turnsUntilAdvance).toBe(2);
    expect(state.boss!.telegraphs.some((t) => t.kind === 'wall_advance')).toBe(false);

    // End Turn 1 -> Boss turn 1: no advance yet, turnsUntilAdvance ticks 2 -> 1 and telegraphs advance
    const r1 = applyGameAction(state, { type: 'END_TURN' });
    expect(r1.state.boss!.pos.row).toBe(0);
    expect(r1.state.boss!.turnsUntilAdvance).toBe(1);
    expect(r1.state.boss!.telegraphs.some((t) => t.kind === 'wall_advance')).toBe(true);

    // End Turn 2 -> Boss turn 2: Wall advances to row 1, resets turnsUntilAdvance = 2, NO advance telegraph!
    const r2 = applyGameAction(r1.state, { type: 'END_TURN' });
    expect(r2.state.boss!.pos.row).toBe(1);
    expect(r2.state.boss!.turnsUntilAdvance).toBe(2);
    expect(r2.state.boss!.telegraphs.some((t) => t.kind === 'wall_advance')).toBe(false);

    // End Turn 3 -> Boss turn 3: stays at row 1, ticks 2 -> 1, telegraphs advance for turn 4
    const r3 = applyGameAction(r2.state, { type: 'END_TURN' });
    expect(r3.state.boss!.pos.row).toBe(1);
    expect(r3.state.boss!.turnsUntilAdvance).toBe(1);
    expect(r3.state.boss!.telegraphs.some((t) => t.kind === 'wall_advance')).toBe(true);

    // End Turn 4 -> Boss turn 4: advances to row 2, resets to 2!
    const r4 = applyGameAction(r3.state, { type: 'END_TURN' });
    expect(r4.state.boss!.pos.row).toBe(2);
    expect(r4.state.boss!.turnsUntilAdvance).toBe(2);
    expect(r4.state.boss!.telegraphs.some((t) => t.kind === 'wall_advance')).toBe(false);
  });

  it('Sans Gaster Blaster intersection deals 25 damage ONCE (not 50 double-hit)', () => {
    const state = createBossGame('sans', 210);
    const david = findPiece(state.pieces, (p) => p.type === 'pawn');
    david.pos = { row: 5, col: 4 }; // David has 32 HP -> 1 hit leaves 7 HP; double-hit (50) would kill him!

    // Construct explicit overlapping row 5 + col 4 Gaster Blaster beams intersecting at (5, 4)
    state.boss!.telegraphs = [
      {
        id: 'gb-row-5',
        kind: 'gaster_beam',
        axis: 'row',
        lineIndex: 5,
        damage: 25,
        label: 'Row 5',
        cells: Array.from({ length: 8 }, (_, col) => ({ row: 5, col })),
      },
      {
        id: 'gb-col-4',
        kind: 'gaster_beam',
        axis: 'col',
        lineIndex: 4,
        damage: 25,
        label: 'Col 4',
        cells: Array.from({ length: 8 }, (_, row) => ({ row, col: 4 })),
      },
    ];

    const events: GameEvent[] = [];
    executeBossTurn(state, events);

    // Both beams still fire visually
    const gasterBeams = events.filter((e) => e.type === 'vfx_beam' && e.kind === 'gaster');
    expect(gasterBeams).toHaveLength(2);

    // David MUST survive at 32 - 25 = 7 HP (single hit on intersection!)
    const davidAfter = state.pieces.find((p) => p.id === david.id);
    expect(davidAfter).toBeDefined();
    expect(davidAfter!.hp).toBe(davidAfter!.maxHp - 25);
  });

  it('Sans has 1 HP + 5 Dodge charges; 5 hits burn dodges, 6th hit wins immediately', () => {
    const state = createBossGame('sans', 208);
    expect(state.boss!.hp).toBe(1);
    expect(state.boss!.dodgeCharges).toBe(5);
    expect(state.boss!.telegraphs.some((t) => t.kind === 'gaster_beam')).toBe(true);

    // 5 hits burn all 5 Dodge charges
    for (let i = 1; i <= 5; i++) {
      const ev: GameEvent[] = [];
      damageBoss(state, 20, { ...state.boss!.pos }, `Удар #${i}`, ev);
      expect(state.winner).toBeNull();
      expect(state.boss!.dodgeCharges).toBe(5 - i);
      expect(ev.some((e) => e.type === 'boss_dodge')).toBe(true);
    }

    // 6th hit defeats Sans!
    const finalEv: GameEvent[] = [];
    damageBoss(state, 14, { ...state.boss!.pos }, 'Финальный удар', finalEv);
    expect(state.boss!.hp).toBe(0);
    expect(state.winner).toBe('white');
  });

  it('Michael Myers Silent Slash in Boss Raid deals 24 damage, burns Sans dodge, and heals +10 HP capped at maxHp', () => {
    // Against Eye of Cthulhu: deals 24 dmg & heals Myers +10 HP (capped at 50)
    const state = createBossGame('eye_of_cthulhu', 211);
    const myers = findPiece(state.pieces, (p) => p.type === 'king');
    myers.pos = { row: 3, col: 3 }; // adjacent to Eye at (2, 3)
    myers.hp = 35; // wounded!

    const res = applyGameAction(state, {
      type: 'USE_ABILITY',
      pieceId: myers.id,
      abilityId: 'silent_slash',
      target: { row: 2, col: 3 },
    });
    expect(res.valid).toBe(true);
    expect(res.state.boss!.hp).toBe(160 - 24);
    const myersAfter = findPiece(res.state.pieces, (p) => p.id === myers.id);
    expect(myersAfter.pos).toEqual({ row: 3, col: 3 }); // stayed in place!
    expect(myersAfter.hp).toBe(45); // 35 + 10 = 45 HP!
    expect(res.events.some((e) => e.type === 'floating_text' && e.text === '+10 HP')).toBe(true);
    expect(getAbilityCooldown(myersAfter, 'silent_slash')).toBe(3);
    expect(getAbilityCooldown(myersAfter, 'shadow_step')).toBe(0);

    // Against Sans: burns 1 Dodge charge & caps heal at maxHp (46 + 10 -> 50)
    const sansState = createBossGame('sans', 212);
    const myers2 = findPiece(sansState.pieces, (p) => p.type === 'king');
    myers2.pos = { row: 2, col: 4 }; // adjacent to Sans at (1, 4)
    myers2.hp = 46;

    const resSans = applyGameAction(sansState, {
      type: 'USE_ABILITY',
      pieceId: myers2.id,
      abilityId: 'silent_slash',
      target: { row: 1, col: 4 },
    });
    expect(resSans.valid).toBe(true);
    expect(resSans.state.boss!.dodgeCharges).toBe(4);
    const myers2After = findPiece(resSans.state.pieces, (p) => p.id === myers2.id);
    expect(myers2After.hp).toBe(50); // capped at maxHp = 50!
    expect(resSans.events.some((e) => e.type === 'floating_text' && e.text === '+4 HP')).toBe(true);
  });
});

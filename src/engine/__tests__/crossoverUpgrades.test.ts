import { describe, expect, it } from 'vitest';
import { getAbilityAvailability } from '../abilities';
import { getAbilityCooldown, getActiveAbilities, getPassiveAbilities } from '../characters';
import { damageHeroInRaid } from '../combat';
import { applyGameAction, createBossGame, createChessGame } from '../gameReducer';
import { GameEvent, Piece } from '../types';

function findPiece(pieces: Piece[], predicate: (p: Piece) => boolean): Piece {
  const found = pieces.find(predicate);
  if (!found) throw new Error('Expected piece not found');
  return found;
}

describe('v1.2.0 Crossover Hero Upgrades (Passives + 2nd Active Abilities)', () => {
  it('all 6 Crossover heroes have 2 active abilities and 1 passive ability', () => {
    const state = createChessGame('chess_pvp', 301);
    for (const type of ['queen', 'king', 'knight', 'rook', 'bishop', 'pawn'] as const) {
      const p = findPiece(state.pieces, (x) => x.team === 'white' && x.type === type);
      expect(getActiveAbilities(p)).toHaveLength(2);
      expect(getPassiveAbilities(p)).toHaveLength(1);
    }
  });

  it('Superman Kryptonian Resilience blocks 1st freeze (CD 4) and Frost Breath freezes enemy in radius 2', () => {
    const state = createChessGame('chess_pvp', 302);
    const vader = findPiece(state.pieces, (p) => p.team === 'white' && p.type === 'bishop');
    vader.unitId = 'vader';
    const blackSup = findPiece(state.pieces, (p) => p.team === 'black' && p.type === 'queen');
    const whiteSup = findPiece(state.pieces, (p) => p.team === 'white' && p.type === 'queen');
    const blackRook = findPiece(state.pieces, (p) => p.team === 'black' && p.type === 'rook');

    vader.pos = { row: 4, col: 3 };
    blackSup.pos = { row: 2, col: 4 };

    // 1st Force Choke -> blocked by Kryptonian Resilience!
    const r1 = applyGameAction(state, {
      type: 'USE_ABILITY',
      pieceId: vader.id,
      abilityId: 'force_choke',
      target: { row: 2, col: 4 },
    });
    expect(r1.valid).toBe(true);
    const supAfter = findPiece(r1.state.pieces, (p) => p.id === blackSup.id);
    expect(supAfter.frozenTurns).toBe(0);
    expect(supAfter.kryptonPassiveCd).toBe(4);

    // White Superman Frost Breath freezes Black Rook in radius 2
    r1.state.activeTeam = 'white';
    const wSup = findPiece(r1.state.pieces, (p) => p.id === whiteSup.id);
    const bRook = findPiece(r1.state.pieces, (p) => p.id === blackRook.id);
    wSup.pos = { row: 5, col: 5 };
    bRook.pos = { row: 3, col: 5 };
    const r2 = applyGameAction(r1.state, {
      type: 'USE_ABILITY',
      pieceId: wSup.id,
      abilityId: 'frost_breath',
      target: { row: 3, col: 5 },
    });
    expect(r2.valid).toBe(true);
    expect(findPiece(r2.state.pieces, (p) => p.id === bRook.id).frozenTurns).toBe(1);
    expect(getAbilityCooldown(findPiece(r2.state.pieces, (p) => p.id === wSup.id), 'frost_breath')).toBe(3);
  });

  it('Scorpion Hellfire Trail leaves burning tile after capture, and Fire Teleport blinks next to enemy within radius 3', () => {
    const state = createChessGame('chess_pvp', 303);
    state.pieces = state.pieces.filter(
      (p) =>
        (p.team === 'white' && (p.type === 'king' || (p.type === 'knight' && p.pos.col === 1))) ||
        (p.team === 'black' && (p.type === 'king' || (p.type === 'pawn' && p.pos.col === 3)))
    );
    const scorp = findPiece(state.pieces, (p) => p.team === 'white' && p.type === 'knight');
    const bPawn = findPiece(state.pieces, (p) => p.team === 'black' && p.type === 'pawn');
    scorp.pos = { row: 5, col: 4 };
    bPawn.pos = { row: 3, col: 3 }; // knight capture

    const cap = applyGameAction(state, {
      type: 'MOVE_PIECE',
      pieceId: scorp.id,
      to: { row: 3, col: 3 },
    });
    expect(cap.valid).toBe(true);
    // Origin tile (5, 4) now has Hellfire zone!
    expect(cap.state.zones.some((z) => z.kind === 'hellfire' && z.pos.row === 5 && z.pos.col === 4)).toBe(true);

    // Fire Teleport adjacent to black king within radius 3
    cap.state.activeTeam = 'white';
    const bKing = findPiece(cap.state.pieces, (p) => p.team === 'black' && p.type === 'king');
    bKing.pos = { row: 1, col: 5 };
    const avail = getAbilityAvailability(cap.state, findPiece(cap.state.pieces, (p) => p.id === scorp.id), 'fire_teleport');
    expect(avail.canUse).toBe(true);
    const target = avail.targets[0];
    const tp = applyGameAction(cap.state, {
      type: 'USE_ABILITY',
      pieceId: scorp.id,
      abilityId: 'fire_teleport',
      target,
    });
    expect(tp.valid).toBe(true);
    expect(findPiece(tp.state.pieces, (p) => p.id === scorp.id).pos).toEqual(target);
  });

  it('Steve Diamond Armor resists Harpoon pull and TNT Blast destroys adjacent enemies & obstacles', () => {
    const state = createChessGame('chess_pvp', 304);
    state.pieces = state.pieces.filter(
      (p) =>
        (p.team === 'white' && (p.type === 'king' || (p.type === 'knight' && p.pos.col === 1))) ||
        (p.team === 'black' && (p.type === 'king' || (p.type === 'rook' && p.pos.col === 0)))
    );
    const scorp = findPiece(state.pieces, (p) => p.team === 'white' && p.type === 'knight');
    const bSteve = findPiece(state.pieces, (p) => p.team === 'black' && p.type === 'rook');
    scorp.pos = { row: 4, col: 2 };
    bSteve.pos = { row: 4, col: 5 }; // dist 3

    // Scorpion tries to pull Steve -> Diamond Armor resists!
    const pull = applyGameAction(state, {
      type: 'USE_ABILITY',
      pieceId: scorp.id,
      abilityId: 'get_over_here',
      target: { row: 4, col: 5 },
    });
    expect(pull.valid).toBe(true);
    expect(findPiece(pull.state.pieces, (p) => p.id === bSteve.id).pos).toEqual({ row: 4, col: 5 });

    // Black Steve detonates TNT next to White Scorpion + obstacle
    const steveNow = findPiece(pull.state.pieces, (p) => p.id === bSteve.id);
    steveNow.pos = { row: 4, col: 3 };
    pull.state.obstacles.push({ id: 'obs-1', pos: { row: 3, col: 3 }, owner: 'white', turnsRemaining: 2 });
    const tnt = applyGameAction(pull.state, {
      type: 'USE_ABILITY',
      pieceId: steveNow.id,
      abilityId: 'tnt_blast',
    });
    expect(tnt.valid).toBe(true);
    expect(tnt.state.obstacles).toHaveLength(0);
    expect(tnt.state.pieces.find((p) => p.id === scorp.id)).toBeUndefined();
  });

  it('Darth Vader Sith Armor halves Boss damage (CD 3), Saber Throw hits range 3, David Arm Cannon hits range 2', () => {
    const raid = createBossGame('eye_of_cthulhu', 305);
    const vader = findPiece(raid.pieces, (p) => p.type === 'bishop');
    vader.unitId = 'vader';
    const david = findPiece(raid.pieces, (p) => p.type === 'pawn');
    const ev: GameEvent[] = [];

    // Sith Armor halves 20 -> 10 on first hit
    damageHeroInRaid(raid, vader, 20, 'Тест босса', ev);
    expect(vader.hp).toBe(vader.maxHp - 10);
    expect(vader.sithArmorCd).toBe(3);

    // Vader Saber Throw hits Eye of Cthulhu from dist 3 for 20 dmg
    vader.pos = { row: 5, col: 3 };
    const r1 = applyGameAction(raid, {
      type: 'USE_ABILITY',
      pieceId: vader.id,
      abilityId: 'saber_throw',
      target: { row: 2, col: 3 },
    });
    expect(r1.valid).toBe(true);
    expect(r1.state.boss!.hp).toBe(160 - 20);

    // David Arm Cannon hits Eye from dist 2 for 16 dmg
    const dNow = findPiece(r1.state.pieces, (p) => p.id === david.id);
    dNow.pos = { row: 4, col: 4 };
    const r2 = applyGameAction(r1.state, {
      type: 'USE_ABILITY',
      pieceId: dNow.id,
      abilityId: 'arm_cannon',
      target: { row: 2, col: 4 },
    });
    expect(r2.valid).toBe(true);
    expect(r2.state.boss!.hp).toBe(160 - 20 - 16);
  });
});

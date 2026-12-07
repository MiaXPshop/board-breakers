import { describe, expect, it } from 'vitest';
import {
  PROTOCOL_VERSION,
  parseP2PMessage,
  serializeP2PMessage,
} from '../../network/protocol';
import { PlayerStatsManager } from '../../stats/playerStats';
import { triggerRandomEventById } from '../events';
import { UNIT_CATALOG, createUnitPiece } from '../factions';
import { applyGameAction, createChessGame } from '../gameReducer';
import { getExtraActionBannerInfo } from '../statusMeta';
import { GameEvent } from '../types';

describe('v1.2.0 Polish — extraActionSource isolation (no false Sandevistan)', () => {
  it('David Sandevistan sets extraActionSource="sandevistan", neon trail & sandevistan SFX', () => {
    const state = createChessGame('chess_pvp', 9101);
    const david = state.pieces.find((p) => p.team === 'white' && p.type === 'pawn' && p.pos.col === 4)!;

    const act = applyGameAction(state, {
      type: 'USE_ABILITY',
      pieceId: david.id,
      abilityId: 'sandevistan',
    });
    expect(act.valid).toBe(true);
    expect(act.state.extraActionSource).toBe('sandevistan');
    expect(act.events.some((e) => e.type === 'sound' && e.sfx === 'sandevistan')).toBe(true);

    const banner = getExtraActionBannerInfo(act.state);
    expect(banner?.source).toBe('sandevistan');
    expect(banner?.title).toContain('Сандевистан');

    const move1 = applyGameAction(act.state, {
      type: 'MOVE_PIECE',
      pieceId: david.id,
      to: { row: 5, col: 4 },
    });
    expect(move1.valid).toBe(true);
    expect(move1.state.extraActionSource).toBe('sandevistan');
    expect(move1.events.some((e) => e.type === 'move' && e.sandevistan === true)).toBe(true);
    expect(move1.events.some((e) => e.type === 'sound' && e.sfx === 'sandevistan')).toBe(true);
  });

  it('Event "double_turn" sets extraActionSource="event_double_turn" with NO Sandevistan SFX/flags', () => {
    const state = createChessGame('chess_pvp', 9102);
    const evs: GameEvent[] = [];
    triggerRandomEventById(state, 'double_turn', 'white', evs);

    expect(state.extraActionSource).toBe('event_double_turn');
    expect(evs.some((e) => e.type === 'sound' && e.sfx === 'sandevistan')).toBe(false);

    const banner = getExtraActionBannerInfo(state);
    expect(banner?.source).toBe('event_double_turn');
    expect(banner?.title).toContain('Двойной ход');
    expect(banner?.title).not.toContain('Сандевистан');

    const pawn = state.pieces.find((p) => p.team === 'white' && p.type === 'pawn' && p.pos.col === 4)!;
    const m1 = applyGameAction(state, {
      type: 'MOVE_PIECE',
      pieceId: pawn.id,
      to: { row: 5, col: 4 },
    });
    expect(m1.valid).toBe(true);
    expect(m1.state.activeTeam).toBe('white');
    expect(m1.state.extraActionSource).toBe('event_double_turn');
    expect(m1.events.some((e) => e.type === 'move' && e.sandevistan === true)).toBe(false);
    expect(m1.events.some((e) => e.type === 'sound' && e.sfx === 'sandevistan')).toBe(false);
  });

  it('Event "holiday" sets extraActionSource="event_holiday" with NO Sandevistan or false revive SFX', () => {
    const state = createChessGame('chess_pvp', 9103);
    const evs: GameEvent[] = [];
    triggerRandomEventById(state, 'holiday', 'white', evs);

    expect(state.extraActionSource).toBe('event_holiday');
    expect(evs.some((e) => e.type === 'sound' && e.sfx === 'sandevistan')).toBe(false);
    expect(evs.some((e) => e.type === 'sound' && e.sfx === 'revive')).toBe(false);

    // Deterministic pawn test for 2-move holiday chain
    const pawn = state.pieces.find((p) => p.team === 'white' && p.type === 'pawn' && p.pos.col === 3)!;
    pawn.furyActive = true;
    pawn.extraMoveSource = 'event_holiday';
    pawn.invulnerableTurns = 2;

    const m1 = applyGameAction(state, {
      type: 'MOVE_PIECE',
      pieceId: pawn.id,
      to: { row: 5, col: 3 },
    });
    expect(m1.valid).toBe(true);
    expect(m1.state.activeTeam).toBe('white');
    expect(m1.state.lockedPieceId).toBe(pawn.id);
    expect(m1.state.extraActionSource).toBe('event_holiday');
    const locked = m1.state.pieces.find((p) => p.id === pawn.id)!;
    expect(locked.sandevistanActive).toBe(false);
    expect(locked.extraMovesLeft).toBe(1);
    expect(locked.extraMoveSource).toBe('event_holiday');
    expect(m1.events.some((e) => e.type === 'move' && e.sandevistan === true)).toBe(false);
    expect(m1.events.some((e) => e.type === 'sound' && e.sfx === 'sandevistan')).toBe(false);

    const banner = getExtraActionBannerInfo(m1.state);
    expect(banner?.source).toBe('event_holiday');
    expect(banner?.title).toContain('Праздник');
    expect(banner?.title).not.toContain('Сандевистан');

    const m2 = applyGameAction(m1.state, {
      type: 'MOVE_PIECE',
      pieceId: pawn.id,
      to: { row: 4, col: 3 },
    });
    expect(m2.valid).toBe(true);
    expect(m2.state.activeTeam).toBe('black');
    expect(m2.state.lockedPieceId).toBeNull();
    expect(m2.state.extraActionSource).toBeNull();
  });

  it('Madness Rage sets extraActionSource="madness_rage" with NO Sandevistan SFX/VFX and zero Sandevistan stat inflation', () => {
    const store = new PlayerStatsManager();
    store.resetStats();

    const state = createChessGame('chess_pvp', {
      seed: 9104,
      modifiers: { randomEvents: 'off', twoLives: false, madnessRules: true },
    });
    state.pieces = [
      createUnitPiece({ id: 'wk', team: 'white', unitId: 'myers', pos: { row: 7, col: 4 } }),
      createUnitPiece({ id: 'bk', team: 'black', unitId: 'myers', pos: { row: 0, col: 4 } }),
      createUnitPiece({ id: 'w-knight', team: 'white', unitId: 'scorpion', pos: { row: 5, col: 2 } }),
      createUnitPiece({ id: 'w-sac', team: 'white', unitId: 'david', pos: { row: 4, col: 5 } }),
      createUnitPiece({ id: 'b-rook', team: 'black', unitId: 'steve', pos: { row: 2, col: 5 } }),
    ];
    state.consecutiveLosses.white = 2;
    state.activeTeam = 'black';

    const cap = applyGameAction(state, {
      type: 'MOVE_PIECE',
      pieceId: 'b-rook',
      to: { row: 4, col: 5 },
    });
    expect(cap.valid).toBe(true);
    expect(cap.state.activeTeam).toBe('white');
    expect(cap.state.extraActionSource).toBe('madness_rage');
    expect(cap.events.some((e) => e.type === 'vfx_burst' && e.kind === 'sandevistan')).toBe(false);
    expect(cap.events.some((e) => e.type === 'sound' && e.sfx === 'sandevistan')).toBe(false);

    const bannerBefore = getExtraActionBannerInfo(cap.state);
    expect(bannerBefore?.source).toBe('madness_rage');
    expect(bannerBefore?.title).toContain('Ярость Маднесса');
    expect(bannerBefore?.title).not.toContain('Сандевистан');

    const m1 = applyGameAction(cap.state, {
      type: 'MOVE_PIECE',
      pieceId: 'w-knight',
      to: { row: 3, col: 3 },
    });
    expect(m1.valid).toBe(true);
    expect(m1.state.activeTeam).toBe('white');
    expect(m1.state.lockedPieceId).toBe('w-knight');
    expect(m1.state.extraActionSource).toBe('madness_rage');
    expect(m1.state.pieces.find((p) => p.id === 'w-knight')!.sandevistanActive).toBe(false);
    expect(m1.events.some((e) => e.type === 'move' && e.sandevistan === true)).toBe(false);
    expect(m1.events.some((e) => e.type === 'sound' && e.sfx === 'sandevistan')).toBe(false);

    // Confirm playerStats never records Sandevistan usage from non-Sandevistan moves
    expect(store.getStats().abilityCounts.sandevistan ?? 0).toBe(0);
  });

  it('P2P sync_state preserves and strictly validates extraActionSource, extraMovesLeft, and extraMoveSource', () => {
    const state = createChessGame('chess_online', 9105);
    state.extraActionSource = 'event_holiday';
    state.pieces[0].extraMovesLeft = 1;
    state.pieces[0].extraMoveSource = 'event_holiday';

    const validMsg = {
      type: 'sync_state' as const,
      protocolVersion: PROTOCOL_VERSION,
      rngSeed: 9105,
      state,
      events: [],
      hostTeam: 'white' as const,
      guestTeam: 'black' as const,
      seq: 3,
    };

    const parsed = parseP2PMessage(serializeP2PMessage(validMsg));
    expect(parsed).toEqual(validMsg);

    // Corrupted extraActionSource -> rejected!
    const badSource = {
      ...validMsg,
      state: { ...state, extraActionSource: 'invalid_source' },
    };
    expect(parseP2PMessage(badSource)).toBeNull();

    // Corrupted piece extraMovesLeft -> rejected!
    const badMovesLeft = {
      ...validMsg,
      state: {
        ...state,
        pieces: [{ ...state.pieces[0], extraMovesLeft: -2 }, ...state.pieces.slice(1)],
      },
    };
    expect(parseP2PMessage(badMovesLeft)).toBeNull();

    // Corrupted piece extraMoveSource -> rejected!
    const badPieceSource = {
      ...validMsg,
      state: {
        ...state,
        pieces: [{ ...state.pieces[0], extraMoveSource: 'sandevistan' }, ...state.pieces.slice(1)],
      },
    };
    expect(parseP2PMessage(badPieceSource)).toBeNull();
  });
});

describe('v1.2.0 Polish — Ability Ordering (Passive First) & Complete Descriptions', () => {
  it('places every passive ability strictly BEFORE any active ability across all 41 units', () => {
    const allUnits = Object.values(UNIT_CATALOG);
    expect(allUnits.length).toBe(41);

    for (const unit of allUnits) {
      expect(unit.abilities.length).toBeGreaterThan(0);

      let seenActive = false;
      for (const ab of unit.abilities) {
        expect(ab.shortDesc.trim().length).toBeGreaterThan(5);
        expect(ab.chessDesc.trim().length).toBeGreaterThan(5);
        if (ab.type === 'active') {
          seenActive = true;
        } else if (ab.type === 'passive') {
          expect(
            seenActive,
            `Unit ${unit.unitId} has passive "${ab.id}" listed AFTER an active ability!`
          ).toBe(false);
        }
      }
    }
  });

  it('provides non-empty passive descriptions and movement notes for Grunt, Grunt w/ Bat, and GOL3M', () => {
    const grunt = UNIT_CATALOG.mc_grunt;
    expect(grunt.abilities[0]?.type).toBe('passive');
    expect(grunt.abilities[0]?.name).toBe('Напролом');
    expect(grunt.movementNote).toBeTruthy();

    const gruntBat = UNIT_CATALOG.mc_grunt_bat;
    expect(gruntBat.abilities[0]?.type).toBe('passive');
    expect(gruntBat.abilities[0]?.name).toBe('Бита');
    expect(gruntBat.movementNote).toBeTruthy();

    const gol3m = UNIT_CATALOG.mc_gol3m;
    expect(gol3m.abilities[0]?.type).toBe('passive');
    expect(gol3m.abilities[0]?.name).toBe('Броня Голиафа');
    expect(gol3m.movementNote).toBeTruthy();
  });
});

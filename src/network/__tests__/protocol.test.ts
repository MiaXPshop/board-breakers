import { describe, expect, it } from 'vitest';
import { applyGameAction, applyResign, createChessGame } from '../../engine/gameReducer';
import {
  P2PMessage,
  PROTOCOL_VERSION,
  PUBLIC_GAME_URL,
  buildRoomInviteUrl,
  checkProtocolCompatibility,
  extractRoomCodeFromSearch,
  formatPeerErrorMessage,
  generateMatchSeed,
  generateRoomCode,
  normalizeRoomCode,
  parseP2PMessage,
  serializeP2PMessage,
  toPeerId,
  validateAndApplyGuestAction,
} from '../protocol';

describe('P2P Network Protocol — Room Codes & Invite URLs', () => {
  it('generates valid 5-char unambiguous room codes and formats bb- peer IDs', () => {
    for (let i = 0; i < 20; i++) {
      const code = generateRoomCode(5);
      expect(code).toMatch(/^[A-Z0-9]{5}$/);
      expect(code).not.toMatch(/[0O1IL]/);
      expect(toPeerId(code)).toBe(`bb-${code.toLowerCase()}`);
    }
  });

  it('normalizes 4–5 char codes with spaces, lowercase, or optional bb- prefix and rejects invalid codes', () => {
    expect(normalizeRoomCode('  k7m9x ')).toBe('K7M9X');
    expect(normalizeRoomCode('bb-ab12')).toBe('AB12');
    expect(normalizeRoomCode('BB-K7M9X')).toBe('K7M9X');
    expect(normalizeRoomCode('a b 3 4')).toBe('AB34');

    expect(normalizeRoomCode('')).toBeNull();
    expect(normalizeRoomCode('AB3')).toBeNull(); // too short
    expect(normalizeRoomCode('ABCDEF')).toBeNull(); // too long
    expect(normalizeRoomCode('K7$9X')).toBeNull(); // invalid char
    expect(() => toPeerId('bad!')).toThrow();
  });

  it('builds and extracts ?room= invite links cleanly for root and GitHub Pages subpaths', () => {
    const rootUrl = buildRoomInviteUrl('https://boardbreakers.app', '/', 'k7m9x');
    expect(rootUrl).toBe('https://boardbreakers.app/?room=K7M9X');

    // GitHub Pages subpath deployment (/board-breakers/) MUST preserve pathname!
    expect(buildRoomInviteUrl('https://user.github.io', '/board-breakers/', 'k7m9x')).toBe(
      'https://user.github.io/board-breakers/?room=K7M9X'
    );
    expect(buildRoomInviteUrl('https://user.github.io', '/board-breakers', 'bb-k7m9x')).toBe(
      'https://user.github.io/board-breakers/?room=K7M9X'
    );
    expect(
      buildRoomInviteUrl('https://user.github.io/', '/board-breakers/index.html', 'k7m9x')
    ).toBe('https://user.github.io/board-breakers/?room=K7M9X');

    // Native Capacitor APK MUST emit public GitHub Pages URL so friends can open it from messengers
    expect(
      buildRoomInviteUrl('https://localhost', '/', 'k7m9x', { isNative: true })
    ).toBe(`${PUBLIC_GAME_URL}?room=K7M9X`);
    expect(buildRoomInviteUrl('capacitor://localhost', '/', 'bb-ab34')).toBe(
      `${PUBLIC_GAME_URL}?room=AB34`
    );
    expect(buildRoomInviteUrl('ionic://localhost', '/', 'k7m9x')).toBe(
      `${PUBLIC_GAME_URL}?room=K7M9X`
    );
    // Regular local web dev (non-native) still preserves local origin
    expect(
      buildRoomInviteUrl('http://localhost:5174', '/', 'k7m9x', { isNative: false })
    ).toBe('http://localhost:5174/?room=K7M9X');

    expect(extractRoomCodeFromSearch('?room=k7m9x')).toBe('K7M9X');
    expect(extractRoomCodeFromSearch('?utm=share&room=bb-ab34')).toBe('AB34');
    expect(extractRoomCodeFromSearch('?room=invalid!!')).toBeNull();
    expect(extractRoomCodeFromSearch('?other=123')).toBeNull();
    expect(extractRoomCodeFromSearch('')).toBeNull();
  });
});

describe('P2P Network Protocol — Serialization & Strict Validation', () => {
  it('round-trips every valid P2PMessage variant through JSON serialization and object parsing', () => {
    const initialState = createChessGame('chess_online', 777);

    const messages: P2PMessage[] = [
      { type: 'hello', version: PROTOCOL_VERSION, appVersion: '1.2.0' },
      {
        type: 'version_mismatch',
        protocolVersion: PROTOCOL_VERSION,
        appVersion: '1.2.0',
        peerProtocolVersion: 1,
        peerAppVersion: '1.1.0',
        reason: 'Несовместимые версии игры.',
      },
      {
        type: 'sync_state',
        protocolVersion: PROTOCOL_VERSION,
        rngSeed: 777,
        state: initialState,
        events: [{ type: 'sound', sfx: 'move' }],
        hostTeam: 'white',
        guestTeam: 'black',
        seq: 1,
      },
      {
        type: 'action',
        action: { type: 'MOVE_PIECE', pieceId: 'black-pawn-4', to: { row: 3, col: 4 } },
      },
      {
        type: 'action',
        action: {
          type: 'MOVE_PIECE',
          pieceId: 'black-grunt-1',
          to: { row: 11, col: 11 }, // valid 12×12 coord + Grunt promotion!
          promotionUnitId: 'mc_tricky',
        },
      },
      {
        type: 'action',
        action: {
          type: 'USE_ABILITY',
          pieceId: 'black-queen-3',
          abilityId: 'heat_vision',
          target: { row: 3, col: 3 },
        },
      },
      {
        type: 'action',
        action: {
          type: 'USE_ABILITY',
          pieceId: 'black-medic-1',
          abilityId: 'tf2_swap',
          target: { row: 5, col: 5 },
          secondaryTarget: { row: 6, col: 6 },
        },
      },
      {
        type: 'action',
        action: {
          type: 'USE_ABILITY',
          pieceId: 'black-king-4',
          abilityId: 'shadow_step',
          target: { row: 2, col: 4 },
        },
      },
      {
        type: 'action',
        action: {
          type: 'USE_ABILITY',
          pieceId: 'black-king-4',
          abilityId: 'silent_slash',
          target: { row: 1, col: 4 },
        },
      },
      {
        type: 'action',
        action: {
          type: 'USE_ABILITY',
          pieceId: 'black-pawn-4',
          abilityId: 'sandevistan',
        }, // self-cast Sandevistan
      },
      {
        type: 'action',
        action: { type: 'LURE_CORPSE', neutralId: 'corpse-1', to: { row: 4, col: 4 } },
      },
      {
        type: 'action',
        action: { type: 'END_TURN' },
      },
      { type: 'action_rejected', reason: 'Сейчас не ваш ход.' },
      { type: 'resign' },
      { type: 'rematch_offer', swapColors: true },
      { type: 'rematch_accept', swapColors: false },
      { type: 'rematch_decline' },
      { type: 'ping', ts: 1700000000000 },
      { type: 'pong', ts: 1700000000000 },
      { type: 'leave', reason: 'tab_closed' },
    ];

    for (const msg of messages) {
      const serialized = serializeP2PMessage(msg);
      const fromString = parseP2PMessage(serialized);
      expect(fromString).toEqual(msg);

      const fromObject = parseP2PMessage(JSON.parse(serialized));
      expect(fromObject).toEqual(msg);
    }
  });

  it('safely rejects corrupted, unknown, or out-of-bounds payloads without throwing', () => {
    const state = createChessGame('chess_online', 888);

    const badPayloads: unknown[] = [
      null,
      undefined,
      42,
      '{not-json',
      [],
      {},
      { type: 'unknown_packet' },
      { type: 'action', action: { type: 'MOVE_PIECE', pieceId: '', to: { row: 3, col: 4 } } },
      { type: 'action', action: { type: 'MOVE_PIECE', pieceId: 'p1', to: { row: 12, col: 0 } } },
      { type: 'action', action: { type: 'MOVE_PIECE', pieceId: 'p1', to: { row: -1, col: 0 } } },
      { type: 'action', action: { type: 'MOVE_PIECE', pieceId: 'p1', to: { row: 1.5, col: 2 } } },
      { type: 'action', action: { type: 'MOVE_PIECE', pieceId: 'p1', to: { row: 0, col: 0 }, promotionUnitId: 'fake_unit' } },
      { type: 'action', action: { type: 'USE_ABILITY', pieceId: 'p1', target: { row: 3, col: 3 } } }, // missing abilityId!
      { type: 'action', action: { type: 'USE_ABILITY', pieceId: 'p1', abilityId: 'fake_skill', target: { row: 3, col: 3 } } },
      { type: 'action', action: { type: 'USE_ABILITY', pieceId: 'p1', abilityId: 'heat_vision', target: { row: 12, col: 12 } } },
      { type: 'action', action: { type: 'LURE_CORPSE', neutralId: '', to: { row: 2, col: 2 } } },
      {
        type: 'sync_state',
        state,
        events: [],
        hostTeam: 'white',
        guestTeam: 'white', // invalid: same team!
        seq: 1,
      },
      {
        type: 'sync_state',
        state,
        events: [],
        hostTeam: 'white',
        guestTeam: 'black',
        seq: -5, // invalid negative seq
      },
      { type: 'rematch_offer', swapColors: 'yes' },
      { type: 'action_rejected', reason: '' },
      { type: 'ping', ts: Number.NaN },
    ];

    for (const bad of badPayloads) {
      expect(() => parseP2PMessage(bad)).not.toThrow();
      expect(parseP2PMessage(bad)).toBeNull();
    }
  });

  it('maps PeerJS error types to clear Russian messages', () => {
    expect(formatPeerErrorMessage('peer-unavailable')).toContain('Комната');
    expect(formatPeerErrorMessage('timeout')).toContain('время ожидания');
    expect(formatPeerErrorMessage('network')).toContain('сигнальным сервером');
    expect(formatPeerErrorMessage('browser-incompatible')).toContain('WebRTC');
    expect(formatPeerErrorMessage('version-mismatch', 'Версия не совпадает')).toBe(
      'Версия не совпадает'
    );
    expect(formatPeerErrorMessage('unknown-err', 'Custom fallback')).toBe('Custom fallback');
  });

  it('enforces P2P Protocol v4 version compatibility handshake and deterministic seed generation', () => {
    expect(PROTOCOL_VERSION).toBe(4);

    // Matching v4 protocol -> compatible
    expect(checkProtocolCompatibility(4, '1.2.5', 4, '1.2.5')).toEqual({ compatible: true });

    // v3 peer -> rejected with BOTH versions clearly stated!
    const oldPeer = checkProtocolCompatibility(4, '1.2.5', 3, '1.2.1');
    expect(oldPeer.compatible).toBe(false);
    expect(oldPeer.reason).toContain('v1.2.5');
    expect(oldPeer.reason).toContain('протокол v4');
    expect(oldPeer.reason).toContain('v1.2.1');
    expect(oldPeer.reason).toContain('протокол v3');

    // Missing version field (legacy/malformed hello) -> parsed with version: null and rejected!
    const parsedLegacyHello = parseP2PMessage({ type: 'hello' });
    expect(parsedLegacyHello).toEqual({ type: 'hello', version: null, appVersion: undefined });
    const missingVer = checkProtocolCompatibility(4, '1.2.5', null);
    expect(missingVer.compatible).toBe(false);
    expect(missingVer.reason).toContain('без версии протокола');

    // Match seed generator produces non-zero 32-bit unsigned ints
    const seed = generateMatchSeed(() => 0.5);
    expect(seed).toBeGreaterThan(0);
    expect(Number.isInteger(seed)).toBe(true);
  });
});

describe('P2P Host-Authoritative Action Validation', () => {
  it('rejects Guest moves during Host turn and rejects commanding Host pieces', () => {
    const state = createChessGame('chess_online', 901);
    // Turn 1 starts on White (Host)
    const blackPawn = state.pieces.find((p) => p.team === 'black' && p.type === 'pawn' && p.pos.col === 4)!;
    const whitePawn = state.pieces.find((p) => p.team === 'white' && p.type === 'pawn' && p.pos.col === 4)!;

    // Guest tries to move on Host's turn -> rejected
    const outOfTurn = validateAndApplyGuestAction(state, 'black', {
      type: 'MOVE_PIECE',
      pieceId: blackPawn.id,
      to: { row: 3, col: 4 },
    });
    expect(outOfTurn.ok).toBe(false);

    // Host moves white pawn -> now Black (Guest) turn!
    const afterHost = applyGameAction(state, {
      type: 'MOVE_PIECE',
      pieceId: whitePawn.id,
      to: { row: 4, col: 4 },
    });
    expect(afterHost.state.activeTeam).toBe('black');

    // Guest tries to move White's piece -> rejected!
    const hijack = validateAndApplyGuestAction(afterHost.state, 'black', {
      type: 'MOVE_PIECE',
      pieceId: whitePawn.id,
      to: { row: 3, col: 4 },
    });
    expect(hijack.ok).toBe(false);

    // Guest makes legal move -> accepted with events!
    const legal = validateAndApplyGuestAction(afterHost.state, 'black', {
      type: 'MOVE_PIECE',
      pieceId: blackPawn.id,
      to: { row: 3, col: 4 },
    });
    expect(legal.ok).toBe(true);
    expect(legal.state.activeTeam).toBe('white');
    expect(legal.events.some((e) => e.type === 'move')).toBe(true);
  });

  it('supports Guest David Martinez Sandevistan 2-move sequence and blocks other pieces while locked', () => {
    const state = createChessGame('chess_online', 902);
    const whitePawn = state.pieces.find((p) => p.team === 'white' && p.type === 'pawn' && p.pos.col === 0)!;
    const blackDavid = state.pieces.find((p) => p.team === 'black' && p.type === 'pawn' && p.pos.col === 4)!;
    const otherBlackPawn = state.pieces.find((p) => p.team === 'black' && p.type === 'pawn' && p.pos.col === 3)!;

    // Host plays opening move -> Guest's turn
    const turnBlack = applyGameAction(state, {
      type: 'MOVE_PIECE',
      pieceId: whitePawn.id,
      to: { row: 5, col: 0 },
    }).state;

    // 1. Guest activates Sandevistan on Black David
    const act = validateAndApplyGuestAction(turnBlack, 'black', {
      type: 'USE_ABILITY',
      pieceId: blackDavid.id,
      abilityId: 'sandevistan',
    });
    expect(act.ok).toBe(true);
    expect(act.state.activeTeam).toBe('black');
    expect(act.state.lockedPieceId).toBe(blackDavid.id);

    // Attempting to move another Black piece while David is locked -> rejected!
    const wrongPiece = validateAndApplyGuestAction(act.state, 'black', {
      type: 'MOVE_PIECE',
      pieceId: otherBlackPawn.id,
      to: { row: 2, col: 3 },
    });
    expect(wrongPiece.ok).toBe(false);

    // 2. Guest moves David step 1 -> still Guest's turn!
    const step1 = validateAndApplyGuestAction(act.state, 'black', {
      type: 'MOVE_PIECE',
      pieceId: blackDavid.id,
      to: { row: 3, col: 4 },
    });
    expect(step1.ok).toBe(true);
    expect(step1.state.activeTeam).toBe('black');
    expect(step1.state.lockedPieceId).toBe(blackDavid.id);
    expect(step1.events.some((e) => e.type === 'move' && e.sandevistan === true)).toBe(true);

    // 3. Guest moves David step 2 -> turn cleanly passes back to White (Host)!
    const step2 = validateAndApplyGuestAction(step1.state, 'black', {
      type: 'MOVE_PIECE',
      pieceId: blackDavid.id,
      to: { row: 4, col: 4 },
    });
    expect(step2.ok).toBe(true);
    expect(step2.state.activeTeam).toBe('white');
    expect(step2.state.lockedPieceId).toBeNull();
  });

  it('validates Guest as White after color-swapped rematch and supports applyResign', () => {
    const rematchState = createChessGame('chess_online', 903);
    // Swapped colors: Host = black, Guest = white
    const whitePawn = rematchState.pieces.find((p) => p.team === 'white' && p.type === 'pawn' && p.pos.col === 4)!;

    const guestWhiteMove = validateAndApplyGuestAction(rematchState, 'white', {
      type: 'MOVE_PIECE',
      pieceId: whitePawn.id,
      to: { row: 4, col: 4 },
    });
    expect(guestWhiteMove.ok).toBe(true);
    expect(guestWhiteMove.state.activeTeam).toBe('black');

    // Guest resigns -> Black (Host) wins!
    const resigned = applyResign(guestWhiteMove.state, 'white');
    expect(resigned.valid).toBe(true);
    expect(resigned.state.winner).toBe('black');
    expect(resigned.events.some((e) => e.type === 'game_over' && e.winner === 'black')).toBe(true);

    // Double resign rejected after game ended
    const doubleResign = applyResign(resigned.state, 'black');
    expect(doubleResign.valid).toBe(false);
  });

  it('validates Michael Myers shadow_step and silent_slash on Guest King and rejects mismatched abilityId', () => {
    const state = createChessGame('chess_online', 904);
    state.pieces = state.pieces.filter(
      (p) =>
        (p.team === 'white' && (p.type === 'king' || (p.type === 'pawn' && p.pos.col === 4))) ||
        (p.team === 'black' && p.type === 'king')
    );
    const whitePawn = state.pieces.find((p) => p.team === 'white' && p.type === 'pawn')!;
    const blackKing = state.pieces.find((p) => p.team === 'black' && p.type === 'king')!;
    blackKing.pos = { row: 3, col: 4 };
    whitePawn.pos = { row: 4, col: 4 }; // adjacent to Black King
    state.activeTeam = 'black';

    // Mismatched abilityId (trying Superman heat_vision on Myers King!) -> rejected!
    const spoofed = validateAndApplyGuestAction(state, 'black', {
      type: 'USE_ABILITY',
      pieceId: blackKing.id,
      abilityId: 'heat_vision',
      target: { row: 4, col: 4 },
    });
    expect(spoofed.ok).toBe(false);

    // Passive abilityId ('undying') cannot be actively cast -> rejected!
    const passiveCast = validateAndApplyGuestAction(state, 'black', {
      type: 'USE_ABILITY',
      pieceId: blackKing.id,
      abilityId: 'undying',
    });
    expect(passiveCast.ok).toBe(false);

    // Valid Guest Silent Slash -> accepted! Destroys adjacent white pawn without moving Myers!
    const slashRes = validateAndApplyGuestAction(state, 'black', {
      type: 'USE_ABILITY',
      pieceId: blackKing.id,
      abilityId: 'silent_slash',
      target: { row: 4, col: 4 },
    });
    expect(slashRes.ok).toBe(true);
    expect(slashRes.state.pieces.find((p) => p.id === whitePawn.id)).toBeUndefined();
    expect(slashRes.state.pieces.find((p) => p.id === blackKing.id)!.pos).toEqual({ row: 3, col: 4 });

    // Valid Guest Shadow Step on next Black turn -> accepted even while silent_slash is on CD 3!
    slashRes.state.activeTeam = 'black';
    const stepRes = validateAndApplyGuestAction(slashRes.state, 'black', {
      type: 'USE_ABILITY',
      pieceId: blackKing.id,
      abilityId: 'shadow_step',
      target: { row: 1, col: 2 },
    });
    expect(stepRes.ok).toBe(true);
    expect(stepRes.state.pieces.find((p) => p.id === blackKing.id)!.pos).toEqual({ row: 1, col: 2 });
  });

  it('allows Guest softlock END_TURN ONLY when Guest truly has 0 legal actions, and rejects otherwise', () => {
    const state = createChessGame('chess_online', 905);
    state.activeTeam = 'black';

    // On a normal turn, Guest has legal moves -> END_TURN must be rejected!
    const prematureSkip = validateAndApplyGuestAction(state, 'black', { type: 'END_TURN' });
    expect(prematureSkip.ok).toBe(false);

    // Freeze every Black piece -> 0 legal actions -> END_TURN must be accepted!
    for (const p of state.pieces) {
      if (p.team === 'black') {
        p.frozenTurns = 1;
      }
    }
    const softlockSkip = validateAndApplyGuestAction(state, 'black', { type: 'END_TURN' });
    expect(softlockSkip.ok).toBe(true);
    expect(softlockSkip.state.activeTeam).toBe('white');
  });
});

import { describe, expect, it, vi } from 'vitest';
import { StorageLike } from '../../audio/audioSettings';
import { samePos } from '../board';
import { applyGameAction, applyResign, createChessGame } from '../gameReducer';
import { PROTOCOL_VERSION, parseP2PMessage } from '../../network/protocol';
import {
  BUG_REPORT_COOLDOWN_MS,
  formatBugReportMessage,
  getBugReportCooldownRemainingMs,
  markBugReportSent,
  submitBugReport,
} from '../../platform/bugReport';

function createMemoryStorage(): StorageLike {
  const map = new Map<string, string>();
  return {
    getItem: (k: string) => map.get(k) ?? null,
    setItem: (k: string, v: string) => {
      map.set(k, v);
    },
  };
}

describe('Match Report Stats & P2P Sync Validation', () => {
  it('collects per-team captures, abilities, 2-Lives losses, and endedAt cleanly', () => {
    let state = createChessGame('chess_pvp', {
      whiteFaction: 'crossover',
      blackFaction: 'tf2',
      modifiers: { twoLives: true, madnessRules: false, randomEvents: 'off' },
      seed: 9101,
      customSetup: {
        boardSize: 8,
        pieces: [
          { team: 'white', unitId: 'myers', pos: { row: 7, col: 4 } },
          { team: 'white', unitId: 'superman', pos: { row: 4, col: 4 } },
          { team: 'white', unitId: 'david', pos: { row: 6, col: 0 } },
          { team: 'black', unitId: 'tf2_heavy', pos: { row: 2, col: 4 } },
          { team: 'black', unitId: 'tf2_scout', pos: { row: 3, col: 4 } },
        ],
      },
    });

    expect(state.matchStats).toBeDefined();
    expect(state.matchStats.startedAt).toBeGreaterThan(0);
    expect(state.matchStats.endedAt).toBeNull();

    // 1. White David uses Sandevistan -> ability counter increments for white
    const david = state.pieces.find((p) => p.unitId === 'david')!;
    const sande = applyGameAction(state, {
      type: 'USE_ABILITY',
      pieceId: david.id,
      abilityId: 'sandevistan',
    });
    expect(sande.valid).toBe(true);
    state = sande.state;
    expect(state.matchStats.byTeam.white.abilitiesUsed).toBe(1);
    expect(state.matchStats.byTeam.white.abilityCounts.sandevistan).toBe(1);

    // Finish David's 2 extra moves so turn passes cleanly
    state = applyGameAction(state, {
      type: 'MOVE_PIECE',
      pieceId: david.id,
      to: { row: 5, col: 0 },
    }).state;
    state = applyGameAction(state, {
      type: 'MOVE_PIECE',
      pieceId: david.id,
      to: { row: 4, col: 0 },
    }).state;

    // 2. White Superman hits Black Scout twice in 2-Lives mode
    state.activeTeam = 'white';
    const superman = state.pieces.find((p) => p.unitId === 'superman')!;
    const hit1 = applyGameAction(state, {
      type: 'MOVE_PIECE',
      pieceId: superman.id,
      to: { row: 3, col: 4 },
    });
    expect(hit1.valid).toBe(true);
    state = hit1.state;
    expect(state.matchStats.byTeam.black.livesLost).toBe(1);
    expect(state.matchStats.byTeam.white.captures).toBe(0);

    // Second hit kills Scout
    state.activeTeam = 'white';
    const hit2 = applyGameAction(state, {
      type: 'MOVE_PIECE',
      pieceId: superman.id,
      to: { row: 3, col: 4 },
    });
    expect(hit2.valid).toBe(true);
    state = hit2.state;
    expect(state.matchStats.byTeam.white.captures).toBe(1);

    // 3. Resign sets endedAt cleanly
    const resigned = applyResign(state, 'black');
    expect(resigned.state.winner).toBe('white');
    expect(resigned.state.matchStats.endedAt).not.toBeNull();
    expect(
      Math.max(0, (resigned.state.matchStats.endedAt ?? 0) - resigned.state.matchStats.startedAt)
    ).toBeGreaterThanOrEqual(0);
  });

  it('validates matchStats inside P2P sync_state and rejects malformed shapes', () => {
    const state = createChessGame('chess_online', { seed: 4242 });
    const validMsg = parseP2PMessage({
      type: 'sync_state',
      protocolVersion: PROTOCOL_VERSION,
      state,
      events: [],
      hostTeam: 'white',
      guestTeam: 'black',
      seq: 1,
    });
    expect(validMsg).not.toBeNull();
    expect(validMsg?.type).toBe('sync_state');

    const corrupted = structuredClone(state) as unknown as Record<string, unknown>;
    corrupted.matchStats = { startedAt: 'bad', endedAt: null, byTeam: {} };
    const invalidMsg = parseP2PMessage({
      type: 'sync_state',
      protocolVersion: PROTOCOL_VERSION,
      state: corrupted,
      events: [],
      hostTeam: 'white',
      guestTeam: 'black',
      seq: 2,
    });
    expect(invalidMsg).toBeNull();
  });

  it('never stacks a newly spawned Madness Neutral Corpse under the capturing melee piece', () => {
    let state = createChessGame('chess_pvp', {
      whiteFaction: 'madness',
      blackFaction: 'madness',
      modifiers: { twoLives: false, madnessRules: true, randomEvents: 'off' },
      seed: 777,
    });

    // White Grunt (6,3) -> (4,3), Black Grunt (1,3) -> (3,3), White Grunt (4,3) captures (3,3)
    const wGrunt = state.pieces.find((p) => p.team === 'white' && p.pos.row === 6 && p.pos.col === 3)!;
    const bGrunt = state.pieces.find((p) => p.team === 'black' && p.pos.row === 1 && p.pos.col === 3)!;

    state = applyGameAction(state, { type: 'MOVE_PIECE', pieceId: wGrunt.id, to: { row: 4, col: 3 } }).state;
    state = applyGameAction(state, { type: 'MOVE_PIECE', pieceId: bGrunt.id, to: { row: 3, col: 3 } }).state;
    const cap = applyGameAction(state, { type: 'MOVE_PIECE', pieceId: wGrunt.id, to: { row: 3, col: 3 } });
    expect(cap.valid).toBe(true);
    state = cap.state;

    const movedAttacker = state.pieces.find((p) => p.id === wGrunt.id)!;
    const corpse = state.neutrals.find((n) => n.kind === 'corpse');
    expect(corpse).toBeDefined();
    expect(samePos(corpse!.pos, movedAttacker.pos)).toBe(false);
  });
});

describe('Bug Report Formatting, Anti-Spam Cooldown & Telegram/Web3Forms Delivery', () => {
  it('always prepends БАГ on line 1 without duplicating an existing prefix and attaches tech info + log', () => {
    const gs = createChessGame('chess_pvp', {
      whiteFaction: 'crossover',
      blackFaction: 'madness',
      modifiers: { twoLives: true, madnessRules: true, randomEvents: 'every_2' },
      seed: 123,
    });

    const msg1 = formatBugReportMessage({
      description: 'Фигура не двигается после паутины',
      gameState: gs,
      includeLog: true,
      appVersion: '1.2.0',
      platform: 'Android APK',
      screenSize: '360×800',
      theme: 'slate',
    });
    expect(msg1.startsWith('БАГ\n')).toBe(true);
    expect(msg1).toContain('Фигура не двигается после паутины');
    expect(msg1).toContain('v1.2.0');
    expect(msg1).toContain('Android APK');
    expect(msg1).toContain('360×800');
    expect(msg1).toContain('--- Последние ходы ---');

    const msg2 = formatBugReportMessage({
      description: 'БАГ: завис экран победы',
      gameState: null,
      includeLog: false,
      appVersion: '1.2.0',
      platform: 'Web',
      screenSize: '1366×900',
      theme: 'neon',
    });
    expect(msg2.startsWith('БАГ\n\nзавис экран победы')).toBe(true);
    expect(msg2.match(/БАГ/g)?.length).toBe(1);
  });

  it('enforces 45-second anti-spam cooldown in storage', () => {
    const store = createMemoryStorage();
    let now = 1_000_000;
    const clock = () => now;

    expect(getBugReportCooldownRemainingMs(store, clock)).toBe(0);
    markBugReportSent(store, clock);
    expect(getBugReportCooldownRemainingMs(store, clock)).toBe(BUG_REPORT_COOLDOWN_MS);

    now += 20_000;
    expect(getBugReportCooldownRemainingMs(store, clock)).toBe(BUG_REPORT_COOLDOWN_MS - 20_000);

    now += 30_000;
    expect(getBugReportCooldownRemainingMs(store, clock)).toBe(0);
  });

  it('sends WebM video via Telegram sendDocument and splits long reports (>1000 chars) into sendMessage', async () => {
    const store = createMemoryStorage();
    const calls: Array<{ url: string; body: unknown }> = [];
    const fetchMock = vi.fn(async (url: string, init?: RequestInit) => {
      calls.push({ url, body: init?.body });
      return new Response(JSON.stringify({ ok: true }), { status: 200 });
    }) as unknown as typeof fetch;

    const longDesc = 'Описание проблемы. '.repeat(80); // > 1400 chars
    const clip = {
      blob: new Blob([new Uint8Array([1, 2, 3, 4])], { type: 'video/webm' }),
      mimeType: 'video/webm',
      fileExt: 'webm' as const,
      durationMs: 6500,
      sizeBytes: 4,
      filename: 'board-breakers-clip.webm',
      createdAt: Date.now(),
      replayLogJson: '{}',
    };

    const res = await submitBugReport(
      { description: longDesc, includeLog: false, clip, attachVideo: true },
      {
        fetchImpl: fetchMock,
        storage: store,
        env: { tgBotToken: 'TEST_TOKEN', tgChatId: '123456', web3formsKey: '' },
      }
    );

    expect(res.ok).toBe(true);
    expect(res.channel).toBe('telegram');
    expect(calls).toHaveLength(2);
    expect(calls[0].url).toContain('/botTEST_TOKEN/sendMessage');
    expect(calls[1].url).toContain('/botTEST_TOKEN/sendDocument');
  });

  it('falls back cleanly to Web3Forms JSON when Telegram is unconfigured and surfaces videoFallbackNotice', async () => {
    const store = createMemoryStorage();
    const calls: Array<{ url: string; body: unknown }> = [];
    const fetchMock = vi.fn(async (url: string, init?: RequestInit) => {
      calls.push({ url, body: init?.body });
      return new Response(JSON.stringify({ success: true }), { status: 200 });
    }) as unknown as typeof fetch;

    const clip = {
      blob: new Blob([new Uint8Array([9, 8, 7])], { type: 'video/webm' }),
      mimeType: 'video/webm',
      fileExt: 'webm' as const,
      durationMs: 4000,
      sizeBytes: 3,
      filename: 'clip.webm',
      createdAt: Date.now(),
      replayLogJson: '{}',
    };

    const res = await submitBugReport(
      { description: 'Баг на телефоне', includeLog: false, clip, attachVideo: true },
      {
        fetchImpl: fetchMock,
        storage: store,
        env: { tgBotToken: '', tgChatId: '', web3formsKey: 'W3F_TEST_KEY' },
      }
    );

    expect(res.ok).toBe(true);
    expect(res.channel).toBe('web3forms');
    expect(res.videoFallbackNotice).toBe(true);
    expect(calls).toHaveLength(1);
    expect(calls[0].url).toBe('https://api.web3forms.com/submit');
    const payload = JSON.parse(String(calls[0].body));
    expect(payload.message.startsWith('БАГ\n')).toBe(true);
  });
});

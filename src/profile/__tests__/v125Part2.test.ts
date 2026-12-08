import { describe, expect, it } from 'vitest';
import { StorageLike } from '../../audio/audioSettings';
import { FriendsManager } from '../../network/friends';
import {
  FriendPresenceManager,
  IncomingRoomInvite,
  PresenceDataConnLike,
  PresencePeerLike,
  parsePresenceMessage,
} from '../../network/presence';
import { PROTOCOL_VERSION, parseP2PMessage } from '../../network/protocol';
import { ALLNOTE_PACKAGE_NAME, launchExternalApp } from '../../platform/appLauncher';
import { formatBugReportMessage } from '../../platform/bugReport';
import { ALL_AVATAR_FRAME_IDS, isFrameUnlocked } from '../avatarFrames';
import {
  AVATAR_CANVAS_SIZE,
  MAX_AVATAR_DATA_URL_BYTES,
  PlayerProfileManager,
  compressAvatarPhoto,
  generateProfileId,
  isValidAvatarPhotoDataUrl,
  normalizeProfileId,
  sanitizeNickname,
  sanitizePeerProfileSummary,
  toPresencePeerId,
} from '../playerProfile';
import { ACHIEVEMENT_CATALOG, AchievementsManager } from '../../stats/achievements';
import { createEmptyPlayerStats } from '../../stats/playerStats';

function createMemoryStorage(): StorageLike {
  const map = new Map<string, string>();
  return {
    getItem: (k: string) => map.get(k) ?? null,
    setItem: (k: string, v: string) => {
      map.set(k, v);
    },
  };
}

interface MockPresenceConn extends PresenceDataConnLike {
  sent: unknown[];
  closed: boolean;
  emit: (event: string, ...args: unknown[]) => void;
}

function createMockConn(autoOpen = true): MockPresenceConn {
  const listeners = new Map<string, Array<(...args: unknown[]) => void>>();
  let isOpen = autoOpen;
  const conn: MockPresenceConn = {
    get open() {
      return isOpen;
    },
    sent: [],
    closed: false,
    send(data) {
      conn.sent.push(data);
    },
    close() {
      isOpen = false;
      conn.closed = true;
      for (const fn of listeners.get('close') ?? []) fn();
    },
    on(event, fn) {
      if (!listeners.has(event)) listeners.set(event, []);
      listeners.get(event)!.push(fn);
    },
    emit(event, ...args) {
      if (event === 'open') isOpen = true;
      for (const fn of listeners.get(event) ?? []) fn(...args);
    },
  };
  return conn;
}

interface MockPresencePeer extends PresencePeerLike {
  createdId?: string;
  destroyedCount: number;
  disconnectCount: number;
  reconnectCount: number;
  outgoingConns: Array<{ targetPeerId: string; conn: MockPresenceConn }>;
  emit: (event: string, ...args: unknown[]) => void;
}

function createMockPeer(createdId?: string): MockPresencePeer {
  const listeners = new Map<string, Array<(...args: unknown[]) => void>>();
  let isDestroyed = false;
  let isDisconnected = false;

  const peer: MockPresencePeer = {
    createdId,
    id: createdId ?? 'anon-peer',
    get open() {
      return !isDestroyed && !isDisconnected;
    },
    get destroyed() {
      return isDestroyed;
    },
    get disconnected() {
      return isDisconnected;
    },
    destroyedCount: 0,
    disconnectCount: 0,
    reconnectCount: 0,
    outgoingConns: [],
    connect(targetPeerId) {
      const conn = createMockConn(false);
      peer.outgoingConns.push({ targetPeerId, conn });
      return conn;
    },
    on(event, fn) {
      if (!listeners.has(event)) listeners.set(event, []);
      listeners.get(event)!.push(fn);
    },
    disconnect() {
      isDisconnected = true;
      peer.disconnectCount += 1;
    },
    reconnect() {
      isDisconnected = false;
      peer.reconnectCount += 1;
    },
    destroy() {
      isDestroyed = true;
      peer.destroyedCount += 1;
    },
    emit(event, ...args) {
      for (const fn of listeners.get(event) ?? []) fn(...args);
    },
  };
  return peer;
}

describe('Board Breakers v1.2.5 Part 2 — Profile, Photo Compression & P2P v4', () => {
  it('generates/normalizes profileId, validates nickname, persists profile, and formats bug report with player info', () => {
    const store = createMemoryStorage();
    const id = generateProfileId(() => 0.1);
    expect(id).toMatch(/^BB-[A-Z0-9]{6}$/);
    expect(normalizeProfileId('bb-7k4m9x')).toBe('BB-7K4M9X');
    expect(normalizeProfileId('7k4m9x')).toBe('BB-7K4M9X');
    expect(normalizeProfileId('invalid!')).toBeNull();
    expect(toPresencePeerId('BB-7K4M9X')).toBe('bb-u-7k4m9x');
    expect(sanitizeNickname('  A  ')).toBe('Игрок');
    expect(sanitizeNickname('  Тактик_2026  ')).toBe('Тактик_2026');

    const mgr = new PlayerProfileManager({ storage: store, rng: () => 0.25 });
    const initialId = mgr.getProfile().profileId;
    expect(mgr.setNickname('X').ok).toBe(false);
    expect(mgr.setNickname('CyberKing').ok).toBe(true);
    mgr.setAvatar({ kind: 'boss', bossId: 'sans' });
    mgr.setFrame('cobalt');

    const reloaded = new PlayerProfileManager({ storage: store });
    expect(reloaded.getProfile().profileId).toBe(initialId);
    expect(reloaded.getProfile().nickname).toBe('CyberKing');
    expect(reloaded.getProfile().avatar).toEqual({ kind: 'boss', bossId: 'sans' });
    expect(reloaded.getProfile().frameId).toBe('cobalt');

    const bugText = formatBugReportMessage({
      description: 'Тестовый репорт',
      playerNickname: 'CyberKing',
      playerProfileId: initialId,
    });
    expect(bugText).toContain(`Игрок: CyberKing (${initialId})`);
  });

  it('center-crops & compresses uploaded photos to 128x128 <= 30KB with WebP->JPEG fallback and blocks unsafe Data URLs', async () => {
    expect(isValidAvatarPhotoDataUrl('data:image/svg+xml;base64,PHN2Zz48L3N2Zz4=')).toBe(false);
    expect(isValidAvatarPhotoDataUrl(`data:image/jpeg;base64,${'A'.repeat(MAX_AVATAR_DATA_URL_BYTES + 100)}`)).toBe(false);
    expect(isValidAvatarPhotoDataUrl(`data:image/webp;base64,${'A'.repeat(120)}`)).toBe(true);

    const drawCalls: number[][] = [];
    const blob = new Blob([new Uint8Array(512)], { type: 'image/png' });

    // Simulate a browser where WebP falls back to PNG and JPEG quality 0.82 is > 30KB, while 0.72 fits <= 30KB
    const res = await compressAvatarPhoto(blob, {
      loadImageSource: async () => ({ source: { mock: true }, width: 400, height: 200 }),
      createCanvas: (size) => ({
        width: size,
        height: size,
        getContext: () => ({
          clearRect: () => {},
          drawImage: (_img, sx, sy, sw, sh, dx, dy, dw, dh) => {
            drawCalls.push([sx, sy, sw, sh, dx, dy, dw, dh]);
          },
        }),
        toDataURL: (type, quality) => {
          if (type === 'image/webp') {
            return 'data:image/png;base64,AAAA'; // simulate unsupported WebP
          }
          if ((quality ?? 1) > 0.75) {
            return `data:image/jpeg;base64,${'A'.repeat(MAX_AVATAR_DATA_URL_BYTES + 500)}`;
          }
          return `data:image/jpeg;base64,${'B'.repeat(4096)}`;
        },
      }),
    });

    expect(res.ok).toBe(true);
    expect(res.mimeType).toBe('image/jpeg');
    expect(res.width).toBe(AVATAR_CANVAS_SIZE);
    expect(res.sizeBytes!).toBeLessThanOrEqual(MAX_AVATAR_DATA_URL_BYTES);
    // Center square crop of 400x200 -> sx=100, sy=0, sw=200, sh=200 -> dx=0, dy=0, dw=128, dh=128
    expect(drawCalls[0]).toEqual([100, 0, 200, 200, 0, 0, 128, 128]);

    // Reject non-image MIME
    const badMime = await compressAvatarPhoto(new Blob(['hello'], { type: 'text/plain' }));
    expect(badMime.ok).toBe(false);
  });

  it('keeps P2P PROTOCOL_VERSION = 5 backward-compatible while validating optional hello.profile', () => {
    expect(PROTOCOL_VERSION).toBe(5);

    // Part 1 client without profile field
    const legacyHello = parseP2PMessage({ type: 'hello', version: 4, appVersion: '1.2.5' });
    expect(legacyHello).toEqual({ type: 'hello', version: 4, appVersion: '1.2.5' });

    // Part 2 client with valid profile
    const validPhoto = `data:image/webp;base64,${'A'.repeat(120)}`;
    const profileHello = parseP2PMessage({
      type: 'hello',
      version: 4,
      appVersion: '1.2.5',
      profile: {
        profileId: 'bb-7k4m9x',
        nickname: 'HostPro',
        avatar: { kind: 'photo', dataUrl: validPhoto },
        frameId: 'raid_gold',
      },
    });
    expect(profileHello).toEqual({
      type: 'hello',
      version: 4,
      appVersion: '1.2.5',
      profile: {
        profileId: 'BB-7K4M9X',
        nickname: 'HostPro',
        avatar: { kind: 'photo', dataUrl: validPhoto },
        frameId: 'raid_gold',
      },
    });

    // Oversized photo Data URL is safely downgraded to default unit avatar (handshake still succeeds!)
    const sanitized = sanitizePeerProfileSummary({
      profileId: 'BB-7K4M9X',
      nickname: 'Hacker',
      avatar: { kind: 'photo', dataUrl: `data:image/jpeg;base64,${'Z'.repeat(50_000)}` },
      frameId: 'unknown_frame',
    });
    expect(sanitized?.avatar).toEqual({ kind: 'unit', unitId: 'superman' });
    expect(sanitized?.frameId).toBe('default');
  });
});

describe('Board Breakers v1.2.5 Part 2 — Achievements & Reward Frames', () => {
  it('retroactively credits cumulative achievements silently without toast spam and unlocks 6 reward frames', () => {
    expect(ACHIEVEMENT_CATALOG).toHaveLength(51);
    expect(ALL_AVATAR_FRAME_IDS).toHaveLength(14);

    const store = createMemoryStorage();
    const toasts: string[] = [];
    const ach = new AchievementsManager({ storage: store, skipAutoStatsSync: true });
    ach.onUnlock((def) => toasts.push(def.id));

    // Existing playerStats with prior victories, abilities, and all 9 bosses defeated
    const stats = createEmptyPlayerStats('2026-12-01T00:00:00.000Z');
    stats.totalGames = 12;
    stats.wins = 5;
    stats.bestWinStreak = 3;
    stats.totalPlayTimeSeconds = 3700;
    stats.abilitiesUsed = 55;
    stats.piecesCaptured = 60;
    stats.modes.onlineP2p.games = 2;
    stats.bosses.eye_of_cthulhu.wins = 1;
    stats.bosses.wall_of_flesh.wins = 1;
    stats.bosses.sans.wins = 1;
    stats.bosses.sidious.wins = 1;
    stats.bosses.thanos.wins = 1;
    stats.bosses.megatron.wins = 1;
    stats.bosses.king_kong.wins = 1;
    stats.bosses.godzilla.wins = 1;
    stats.bosses.titan_cameraman.wins = 1;

    // First run: silent retroactive credit -> 0 toast spam, unseen = 0, cumulative unlocked including boss_slayer_all & cosmic_conqueror!
    const credited = ach.syncFromStats(stats, { silent: true });
    expect(credited).toHaveLength(9);
    expect(toasts).toEqual([]);
    expect(ach.getUnseenCount()).toBe(0);
    expect(isFrameUnlocked('raid_gold', new Set(ach.getUnlockedIds()))).toBe(true);
    expect(isFrameUnlocked('neon_pulse', new Set(ach.getUnlockedIds()))).toBe(true);
    expect(isFrameUnlocked('dj_vinyl', new Set(ach.getUnlockedIds()))).toBe(false);

    // Live unlock (custom_dj + secret allnote_focus) fires toasts & updates unseen count
    expect(ach.unlock('custom_dj')).toBe(true);
    expect(ach.unlock('custom_dj')).toBe(false); // strictly idempotent
    expect(ach.unlock('allnote_focus')).toBe(true);
    expect(toasts).toEqual(['custom_dj', 'allnote_focus']);
    expect(ach.getUnseenCount()).toBe(2);
    expect(ach.getUnlockedFrameIds()).toContain('dj_vinyl');

    ach.markAllSeen();
    expect(ach.getUnseenCount()).toBe(0);
  });
});

describe('Board Breakers v1.2.5 Part 2 — Friends, Presence Protocol & AppLauncher', () => {
  it('manages friends list, prevents self/duplicate adds, blocks/unblocks, and validates Presence messages', () => {
    const store = createMemoryStorage();
    const fm = new FriendsManager({ storage: store });

    expect(fm.addFriend('BB-AAAAAA', { selfProfileId: 'BB-AAAAAA' }).ok).toBe(false);
    expect(fm.addFriend('bad-id').ok).toBe(false);
    expect(fm.addFriend('7k4m9x', { selfProfileId: 'BB-AAAAAA' }).ok).toBe(true);
    expect(fm.addFriend('BB-7K4M9X').ok).toBe(false); // duplicate
    expect(fm.isFriend('BB-7K4M9X')).toBe(true);

    fm.blockId('BB-7K4M9X');
    expect(fm.isFriend('BB-7K4M9X')).toBe(false);
    expect(fm.isBlocked('BB-7K4M9X')).toBe(true);
    fm.unblockId('BB-7K4M9X');
    expect(fm.isBlocked('BB-7K4M9X')).toBe(false);

    const parsedInvite = parsePresenceMessage({
      type: 'room_invite',
      protocolVersion: 4,
      roomCode: 'k7m9x',
      from: {
        profileId: 'BB-7K4M9X',
        nickname: 'FriendOne',
        avatar: { kind: 'unit', unitId: 'david' },
        frameId: 'neon_pulse',
      },
      summary: {
        boardSize: 8,
        whiteFaction: 'tf2',
        blackFaction: 'madness',
        modifiers: { randomEvents: 'every_3', twoLives: true, madnessRules: false, corpsesEnabled: true },
      },
      ts: 123456,
    });
    expect(parsedInvite?.type).toBe('room_invite');
    if (parsedInvite?.type === 'room_invite') {
      expect(parsedInvite.roomCode).toBe('K7M9X');
      expect(parsedInvite.from.nickname).toBe('FriendOne');
    }
  });

  it('handles standby_conflict & privacy via ephemeral anonymous Peers (always destroyed), respects 45s cache & concurrency=2', async () => {
    const friendsStore = new FriendsManager({ storage: createMemoryStorage() });
    friendsStore.addFriend('BB-222222');
    friendsStore.addFriend('BB-333333');
    friendsStore.addFriend('BB-444444');

    let currentNow = 100_000;
    const peers: MockPresencePeer[] = [];
    const receivedInvites: IncomingRoomInvite[] = [];

    const presence = new FriendPresenceManager({
      getLocalProfile: () => ({
        profileId: 'BB-111111',
        nickname: 'LocalHost',
        avatar: { kind: 'unit', unitId: 'superman' },
        frameId: 'default',
      }),
      friends: friendsStore,
      now: () => currentNow,
      pingTimeoutMs: 60,
      inviteTimeoutMs: 60,
      cacheTtlMs: 45_000,
      cooldownMs: 10_000,
      maxConcurrentChecks: 2,
      lifecycleSubscribe: () => () => {},
      onRoomInvite: (inv) => receivedInvites.push(inv),
      createPeer: (id) => {
        const p = createMockPeer(id);
        peers.push(p);
        return p;
      },
    });

    presence.start();
    expect(peers).toHaveLength(1);
    expect(peers[0].createdId).toBe('bb-u-111111');

    // Simulate 2nd tab conflict -> silent standby_conflict!
    peers[0].emit('error', { type: 'unavailable-id' });
    expect(presence.getChannelState()).toBe('standby_conflict');

    // Outgoing ping MUST still work using an ephemeral anonymous Peer AND destroy it after pong!
    const pingPromise = presence.checkFriendOnline('BB-222222');
    const anonPeer = peers[1];
    expect(anonPeer.createdId).toBeUndefined();
    anonPeer.emit('open', 'anon-1');

    const outConn = anonPeer.outgoingConns[0];
    expect(outConn.targetPeerId).toBe('bb-u-222222');
    outConn.conn.emit('open');
    expect((outConn.conn.sent[0] as { type: string }).type).toBe('friend_ping');

    outConn.conn.emit('data', {
      type: 'friend_pong',
      protocolVersion: 4,
      from: {
        profileId: 'BB-222222',
        nickname: 'UpdatedFriend',
        avatar: { kind: 'boss', bossId: 'sans' },
        frameId: 'raid_gold',
      },
      ts: currentNow,
    });

    const pingRes = await pingPromise;
    expect(pingRes.status).toBe('online');
    expect(anonPeer.destroyedCount).toBe(1); // Ephemeral peer strictly destroyed!
    expect(friendsStore.getFriends().find((f) => f.id === 'BB-222222')?.nickname).toBe('UpdatedFriend');

    // Within 45s cache TTL, checking BB-222222 again returns cached 'online' without spawning a new Peer
    const peerCountBeforeCacheHit = peers.length;
    const cached = await presence.checkFriendOnline('BB-222222');
    expect(cached.status).toBe('online');
    expect(peers.length).toBe(peerCountBeforeCacheHit);

    // Privacy toggle hides personal channel, yet outgoing room_invite still works via ephemeral Peer!
    friendsStore.setPrivacyHidePresence(true);
    expect(presence.getChannelState()).toBe('hidden');

    const invitePromise = presence.sendRoomInvite('BB-222222', 'K7M9X', {
      boardSize: 8,
      whiteFaction: 'crossover',
      blackFaction: 'tf2',
      modifiers: { randomEvents: 'off', twoLives: false, madnessRules: false, corpsesEnabled: false },
    });
    const invitePeer = peers[peers.length - 1];
    expect(invitePeer.createdId).toBeUndefined();
    invitePeer.emit('open', 'anon-invite');
    const inviteConn = invitePeer.outgoingConns[0];
    inviteConn.conn.emit('open');
    inviteConn.conn.emit('data', {
      type: 'room_invite_reply',
      roomCode: 'K7M9X',
      accepted: true,
      fromId: 'BB-222222',
    });

    const inviteRes = await invitePromise;
    expect(inviteRes.ok).toBe(true);
    expect(invitePeer.destroyedCount).toBe(1);

    // Unreachable timeout test -> honest 'unreachable' status & ephemeral peer destroyed
    currentNow += 50_000;
    const unreachablePromise = presence.checkFriendOnline('BB-333333');
    const timeoutPeer = peers[peers.length - 1];
    timeoutPeer.emit('open', 'anon-timeout');
    const unreachableRes = await unreachablePromise;
    expect(unreachableRes.status).toBe('unreachable');
    expect(timeoutPeer.destroyedCount).toBe(1);

    // Re-enable personal channel and verify incoming room_invite triggers callback, while blocked ID is ignored
    friendsStore.setPrivacyHidePresence(false);
    const personalPeer2 = peers[peers.length - 1];
    expect(personalPeer2.createdId).toBe('bb-u-111111');
    personalPeer2.emit('open', 'bb-u-111111');

    const incomingConn = createMockConn(true);
    personalPeer2.emit('connection', incomingConn);
    incomingConn.emit('data', {
      type: 'room_invite',
      protocolVersion: 4,
      roomCode: 'ZX92P',
      from: {
        profileId: 'BB-222222',
        nickname: 'UpdatedFriend',
        avatar: { kind: 'boss', bossId: 'sans' },
        frameId: 'raid_gold',
      },
      summary: {
        boardSize: 8,
        whiteFaction: 'crossover',
        blackFaction: 'crossover',
        modifiers: { randomEvents: 'off', twoLives: false, madnessRules: false, corpsesEnabled: false },
      },
      ts: currentNow,
    });
    expect(receivedInvites).toHaveLength(1);
    expect(receivedInvites[0].roomCode).toBe('ZX92P');

    // Blocked sender is silently ignored
    friendsStore.blockId('BB-999999');
    const blockedConn = createMockConn(true);
    personalPeer2.emit('connection', blockedConn);
    blockedConn.emit('data', {
      type: 'room_invite',
      protocolVersion: 4,
      roomCode: 'BLOCK',
      from: {
        profileId: 'BB-999999',
        nickname: 'Spammer',
        avatar: { kind: 'unit', unitId: 'steve' },
        frameId: 'default',
      },
      summary: {
        boardSize: 8,
        whiteFaction: 'crossover',
        blackFaction: 'crossover',
        modifiers: { randomEvents: 'off', twoLives: false, madnessRules: false, corpsesEnabled: false },
      },
      ts: currentNow,
    });
    expect(receivedInvites).toHaveLength(1);
    expect(blockedConn.closed).toBe(true);

    presence.dispose();
  });

  it('handles AppLauncher gracefully on Web and dispatches to native Capacitor plugin on Android', async () => {
    const webRes = await launchExternalApp(ALLNOTE_PACKAGE_NAME, { isNative: false });
    expect(webRes).toEqual({ launched: false, reason: 'web_unsupported' });

    const launchedPackages: string[] = [];
    const nativeOk = await launchExternalApp(ALLNOTE_PACKAGE_NAME, {
      isNative: true,
      nativePlugin: {
        launchApp: async ({ packageName }) => {
          launchedPackages.push(packageName);
          return { launched: true };
        },
      },
    });
    expect(nativeOk).toEqual({ launched: true });
    expect(launchedPackages).toEqual(['com.allnote.app']);

    const nativeMissing = await launchExternalApp(ALLNOTE_PACKAGE_NAME, {
      isNative: true,
      nativePlugin: {
        launchApp: async () => ({ launched: false, reason: 'not_found' }),
      },
    });
    expect(nativeMissing).toEqual({ launched: false, reason: 'not_found' });
  });
});

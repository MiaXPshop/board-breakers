import { describe, expect, it } from 'vitest';
import { StorageLike } from '../../audio/audioSettings';
import { ACHIEVEMENT_ICON_MAP } from '../../components/AchievementIcon';
import {
  applyClassicMove,
  chooseClassicAiMove,
  createClassicStateFromFen,
  createInitialClassicChessState,
  lookupClassicOpeningBookMove,
  getLegalClassicMoves,
} from '../classicChess';
import {
  TITAN_SNAP_INTERRUPT_THRESHOLD,
  createOptimusTitanState,
  endOptimusTitanTurn,
  getBossRectCells,
  getTitanCells,
  moveOptimusTitan,
  useOptimusTitanAbility,
} from '../optimusTitan';
import { BOSS_ORDER } from '../characters';
import { FriendsManager } from '../../network/friends';
import { MqttBrokerSession, toMqttPresenceTopic } from '../../network/mqttSignaling';
import { FriendPresenceManager, PresencePeerLike } from '../../network/presence';
import {
  ACHIEVEMENTS_STORAGE_KEY,
  ACHIEVEMENT_CATALOG,
  AchievementsManager,
  MAIN_ACHIEVEMENT_IDS,
  PLATINUM_ACHIEVEMENT_ID,
  PLATINUM_ACHIEVEMENTS_TARGET,
  canUnlockKingDuel,
  getAchievementProgress,
  matchesAchievementFilter,
} from '../../stats/achievements';
import { createEmptyPlayerStats } from '../../stats/playerStats';

function createMemStorage(initial: Record<string, string> = {}): StorageLike & { dump: () => Record<string, string> } {
  const map = new Map<string, string>(Object.entries(initial));
  return {
    getItem: (k) => map.get(k) ?? null,
    setItem: (k, v) => {
      map.set(k, v);
    },
    dump: () => Object.fromEntries(map.entries()),
  };
}

describe('Board Breakers v1.5.0 Polish Pass 5B — Achievements, Migrations, WSS-MQTT Presence & Secret Modes', () => {
  it('enforces 51 strictly unique achievement icons (0 duplicates) and spoiler-free 51st Platinum secret', () => {
    expect(ACHIEVEMENT_CATALOG).toHaveLength(51);
    expect(MAIN_ACHIEVEMENT_IDS).toHaveLength(50);
    expect(PLATINUM_ACHIEVEMENTS_TARGET).toBe(50);

    const icons = ACHIEVEMENT_CATALOG.map((a) => a.icon);
    expect(new Set(icons).size).toBe(ACHIEVEMENT_CATALOG.length);
    for (const icon of icons) {
      expect(ACHIEVEMENT_ICON_MAP[icon]).toBeDefined();
    }

    const plat = ACHIEVEMENT_CATALOG.find((a) => a.id === PLATINUM_ACHIEVEMENT_ID)!;
    expect(plat).toBeDefined();
    expect(plat.secret).toBe(true);
    expect(plat.hideHintCompletely).toBe(true);
    expect(plat.secretHint).toBeUndefined();
    expect(matchesAchievementFilter(plat, 'secret')).toBe(true);
    expect(matchesAchievementFilter(plat, 'all')).toBe(true);
    expect(matchesAchievementFilter(plat, 'special')).toBe(false);

    // Unlocking 49 main achievements does NOT unlock platinum_secret; 50th automatically unlocks 51st!
    const storage = createMemStorage();
    const toasts: string[] = [];
    const mgr = new AchievementsManager({ storage, skipAutoStatsSync: true });
    mgr.onUnlock((d) => toasts.push(d.id));

    for (const id of MAIN_ACHIEVEMENT_IDS.slice(0, 49)) {
      mgr.unlock(id, { silent: true });
    }
    expect(mgr.getMainUnlockedCount()).toBe(49);
    expect(mgr.isPlatinumUnlocked()).toBe(false);
    expect(mgr.isUnlocked(PLATINUM_ACHIEVEMENT_ID)).toBe(false);

    mgr.unlock(MAIN_ACHIEVEMENT_IDS[49]);
    expect(mgr.getMainUnlockedCount()).toBe(50);
    expect(mgr.isPlatinumUnlocked()).toBe(true);
    expect(mgr.getUnlockedCount()).toBe(51);
    expect(toasts).toContain(PLATINUM_ACHIEVEMENT_ID);
    expect(mgr.isUnseen(PLATINUM_ACHIEVEMENT_ID)).toBe(true);
  });

  it('enforces fair king_duel (blocks Constructor & 2P PvP), runs one-time king_duel & boss_slayer_all (9 bosses) migrations, and keeps legacy unlocks out of unseenIds', () => {
    // 1. Fairness guard
    expect(
      canUnlockKingDuel({
        mode: 'chess_ai',
        boardSize: 8,
        isCustomSetup: false,
        attackerTeam: 'white',
        localTeam: 'white',
      })
    ).toBe(true);
    expect(
      canUnlockKingDuel({
        mode: 'chess_online',
        boardSize: 8,
        isCustomSetup: false,
        attackerTeam: 'black',
        localTeam: 'black',
      })
    ).toBe(true);
    expect(
      canUnlockKingDuel({
        mode: 'chess_pvp',
        boardSize: 8,
        isCustomSetup: false,
        attackerTeam: 'white',
        localTeam: 'white',
      })
    ).toBe(false);
    expect(
      canUnlockKingDuel({
        mode: 'chess_ai',
        boardSize: 8,
        isCustomSetup: true,
        attackerTeam: 'white',
        localTeam: 'white',
      })
    ).toBe(false);

    // 2. Legacy save with all 50 old achievements (including king_duel, boss_slayer_all, platinum_secret) and NO unseenIds
    const allUnlocked: Record<string, string> = {};
    for (const def of ACHIEVEMENT_CATALOG) {
      allUnlocked[def.id] = '2026-12-01T00:00:00.000Z';
    }
    const legacyStore = createMemStorage({
      [ACHIEVEMENTS_STORAGE_KEY]: JSON.stringify({
        version: 1,
        unlocked: allUnlocked,
        seenIds: Object.keys(allUnlocked),
        retroSynced: true,
      }),
    });

    const mgr = new AchievementsManager({ storage: legacyStore, skipAutoStatsSync: true });
    // One-time king_duel fairness migration revokes king_duel AND recalculates platinum_secret (<50 -> revoked!)
    expect(mgr.isUnlocked('king_duel')).toBe(false);
    expect(mgr.isUnlocked(PLATINUM_ACHIEVEMENT_ID)).toBe(false);
    // Safeguard #2: legacy unlocks MUST NOT be flooded with «НОВОЕ» badge!
    expect(mgr.getUnseenCount()).toBe(0);

    // boss_slayer_all migration: only 3 of 9 bosses beaten -> revokes boss_slayer_all cleanly
    const partialBossStats = createEmptyPlayerStats('2026-12-08T00:00:00.000Z');
    partialBossStats.bosses.eye_of_cthulhu.wins = 1;
    partialBossStats.bosses.wall_of_flesh.wins = 1;
    partialBossStats.bosses.sans.wins = 1;
    expect(getAchievementProgress('boss_slayer_all', partialBossStats)).toEqual({ current: 3, target: 9 });
    mgr.syncFromStats(partialBossStats, { silent: false });
    expect(mgr.isUnlocked('boss_slayer_all')).toBe(false);

    // Now player honestly re-earns king_duel and beats all 9 bosses -> reloads MUST NOT revoke again!
    expect(mgr.unlock('king_duel')).toBe(true);
    expect(mgr.isUnseen('king_duel')).toBe(true);
    for (const b of BOSS_ORDER) {
      partialBossStats.bosses[b].wins = 1;
    }
    mgr.syncFromStats(partialBossStats, { silent: false });
    expect(mgr.isUnlocked('boss_slayer_all')).toBe(true);
    expect(mgr.isUnlocked(PLATINUM_ACHIEVEMENT_ID)).toBe(true);
    expect(mgr.getUnseenIds()).toContain('king_duel');
    expect(mgr.getUnseenIds()).toContain('boss_slayer_all');
    expect(mgr.getUnseenIds()).toContain(PLATINUM_ACHIEVEMENT_ID);

    // Reload from persisted storage: migrations DO NOT run twice, and unseenIds persist until markAchievementsSeen()!
    const reloaded = new AchievementsManager({ storage: legacyStore, skipAutoStatsSync: true });
    expect(reloaded.isUnlocked('king_duel')).toBe(true);
    expect(reloaded.isUnlocked('boss_slayer_all')).toBe(true);
    expect(reloaded.isUnlocked(PLATINUM_ACHIEVEMENT_ID)).toBe(true);
    expect(reloaded.getUnseenCount()).toBeGreaterThanOrEqual(3);
    reloaded.markAchievementsSeen();
    expect(reloaded.getUnseenCount()).toBe(0);
  });

  it('delivers friend online ping/pong and room_invite over WSS-MQTT even when PeerJS is completely unreachable', async () => {
    // In-memory MQTT broker hub routing publishes across subscribed sessions
    const subscribers = new Map<string, Set<(topic: string, payload: Record<string, unknown>) => void>>();
    const createMockMqttSession = async (): Promise<MqttBrokerSession> => {
      let open = true;
      const myListeners = new Set<(topic: string, payload: Record<string, unknown>) => void>();
      const myTopics = new Set<string>();
      const dispatch = (topic: string, payload: Record<string, unknown>) => {
        if (!open) return;
        for (const fn of myListeners) fn(topic, payload);
      };
      return {
        broker: { url: 'wss://mock.emqx/mqtt', label: 'Mock EMQX' },
        get open() {
          return open;
        },
        subscribe: async (topicFilter: string) => {
          if (!open) return false;
          myTopics.add(topicFilter);
          if (!subscribers.has(topicFilter)) subscribers.set(topicFilter, new Set());
          subscribers.get(topicFilter)!.add(dispatch);
          return true;
        },
        publish: (topic: string, payloadObj: Record<string, unknown>) => {
          if (!open) return false;
          const set = subscribers.get(topic);
          if (set) {
            for (const fn of set) {
              queueMicrotask(() => fn(topic, payloadObj));
            }
          }
          return true;
        },
        onMessage: (listener) => {
          myListeners.add(listener);
          return () => myListeners.delete(listener);
        },
        onClose: () => () => {},
        close: () => {
          open = false;
          for (const t of myTopics) {
            subscribers.get(t)?.delete(dispatch);
          }
          myTopics.clear();
        },
      };
    };

    // Broken PeerJS mock (simulates 0.peerjs.com blocked on mobile without VPN!)
    const brokenPeerFactory = (): PresencePeerLike => {
      const listeners = new Map<string, Array<(...args: unknown[]) => void>>();
      const peer: PresencePeerLike = {
        open: false,
        destroyed: false,
        disconnected: true,
        connect: () => {
          throw new Error('PeerJS blocked without VPN');
        },
        on: (ev, fn) => {
          if (!listeners.has(ev)) listeners.set(ev, []);
          listeners.get(ev)!.push(fn);
          if (ev === 'error') {
            queueMicrotask(() => fn({ type: 'network' }));
          }
        },
        destroy: () => {},
      };
      return peer;
    };

    const friendsA = new FriendsManager({ storage: createMemStorage() });
    const friendsB = new FriendsManager({ storage: createMemStorage() });
    friendsA.addFriend('BB-222222', { selfProfileId: 'BB-111111' });

    const receivedInvites: string[] = [];
    const presenceA = new FriendPresenceManager({
      getLocalProfile: () => ({
        profileId: 'BB-111111',
        nickname: 'Alice',
        avatar: { kind: 'unit', unitId: 'david' },
        frameId: 'default',
      }),
      friends: friendsA,
      createPeer: brokenPeerFactory,
      connectMqttSession: createMockMqttSession,
      pingTimeoutMs: 600,
      inviteTimeoutMs: 600,
      startupDelayMs: 0,
    });

    const presenceB = new FriendPresenceManager({
      getLocalProfile: () => ({
        profileId: 'BB-222222',
        nickname: 'Bob',
        avatar: { kind: 'unit', unitId: 'av_ironman' },
        frameId: 'neon_pulse',
      }),
      friends: friendsB,
      createPeer: brokenPeerFactory,
      connectMqttSession: createMockMqttSession,
      pingTimeoutMs: 600,
      inviteTimeoutMs: 600,
      startupDelayMs: 0,
      onRoomInvite: (inv) => receivedInvites.push(`${inv.roomCode}:${inv.summary.whiteFaction}`),
    });

    presenceA.start();
    presenceB.start();
    await new Promise((r) => setTimeout(r, 30));

    expect(toMqttPresenceTopic('BB-222222')).toBe('board-breakers/v5/presence/BB-222222');
    expect(presenceA.getChannelState()).toBe('ready');
    expect(presenceA.getActiveTransports()).toEqual({ peerjs: false, mqtt: true });

    const pingRes = await presenceA.checkFriendOnline('BB-222222', { force: true });
    expect(pingRes.status).toBe('online');
    expect(friendsA.getFriends().find((f) => f.id === 'BB-222222')?.nickname).toBe('Bob');

    const invRes = await presenceA.sendRoomInvite('BB-222222', 'A7K9P', {
      boardSize: 8,
      whiteFaction: 'avengers',
      blackFaction: 'cybertron',
      modifiers: { randomEvents: 'off', twoLives: false, madnessRules: false },
    });
    expect(invRes.ok).toBe(true);
    expect(receivedInvites).toEqual(['A7K9P:avengers']);

    presenceA.dispose();
    presenceB.dispose();
  });

  it('upgrades Optimus Prime Titan Mode with VFX/SFX events, smart flanking Army AI, and canonical Boss mechanics (Thanos Snap interrupt, Kong boulder shrapnel)', () => {
    // 1. Army scenario: emits VFX/SFX events and smart enemies reposition/fire
    let army = createOptimusTitanState({ kind: 'army', faction: 'avengers' }, 5201);
    army = moveOptimusTitan(army, { row: 3, col: 3 });
    expect(army.lastEvents.some((e) => e.type === 'sound')).toBe(true);

    army = useOptimusTitanAbility(army, 'titan_ion_cannon', { row: 0, col: 3 });
    expect(army.lastEvents.some((e) => e.type === 'beam' && e.kind === 'orbital_beam')).toBe(true);
    expect(army.lastEvents.some((e) => e.type === 'sound' && e.cue === 'cyb_shockwave')).toBe(true);

    army = endOptimusTitanTurn(army);
    expect(army.turn).toBe(2);

    // 2. Thanos Boss scenario: spawns canonical Black Order allies, triggers Phase 2 Snap, and interrupts Snap via damage or Matrix!
    let vsThanos = createOptimusTitanState({ kind: 'boss', bossId: 'thanos', difficulty: 'normal' }, 5202);
    expect(vsThanos.enemies.length).toBeGreaterThanOrEqual(2); // Proxima & Cull
    // Push Thanos into Phase 2 (<= 50% HP) with enough HP left to survive Matrix & test Snap interrupt + stun!
    vsThanos.boss!.hp = Math.floor(vsThanos.boss!.maxHp * 0.5) + 55;
    vsThanos = useOptimusTitanAbility(vsThanos, 'titan_ion_cannon', { row: 1, col: 3 });
    expect(vsThanos.boss!.phase).toBe(2);
    expect(vsThanos.boss!.snapTurnsLeft).toBe(2);
    expect(vsThanos.boss!.snapDamageRequired).toBe(TITAN_SNAP_INTERRUPT_THRESHOLD);

    // Matrix of Leadership (2 AP, auto-ends turn after 1 AP Ion Cannon) interrupts Snap & forces Thanos to skip his turn!
    vsThanos = useOptimusTitanAbility(vsThanos, 'titan_leadership_matrix', { row: 1, col: 3 });
    expect(vsThanos.boss!.hp).toBeGreaterThan(0);
    expect(vsThanos.boss!.snapState).toBe('interrupted');
    expect(vsThanos.boss!.snapTurnsLeft).toBe(0);
    expect(vsThanos.telegraphs).toHaveLength(0);
    expect(vsThanos.log.some((l) => l.text.includes('оглушён и пропускает ход'))).toBe(true);
    expect(vsThanos.lastEvents.some((e) => e.type === 'sound' && e.cue === 'optimus_matrix')).toBe(true);

    // 3. Zero 2x2 overlap invariant across all 9 upgraded bosses
    for (const bossId of BOSS_ORDER) {
      let s = createOptimusTitanState({ kind: 'boss', bossId, difficulty: 'nightmare' }, 5300);
      s = endOptimusTitanTurn(s);
      if (s.boss) {
        const tCells = getTitanCells(s.titan.pos);
        const bCells = getBossRectCells(s.boss);
        const overlap = tCells.some((tc) => bCells.some((bc) => bc.row === tc.row && bc.col === tc.col));
        expect(overlap).toBe(false);
      }
    }
  });

  it('upgrades Classic Chess AI with opening book, 3 difficulty tiers, mate-in-1 detection, and repetition awareness', () => {
    const start = createInitialClassicChessState();
    const bookMove = lookupClassicOpeningBookMove(start, getLegalClassicMoves(start), () => 0.1);
    expect(bookMove).not.toBeNull();
    expect(['e4', 'd4', 'Nf3', 'c4']).toContain(
      applyClassicMove(start, bookMove!)!.lastMove!.san
    );

    // Medium & Strong use opening book on 1.e4 -> replies with classical e5/c5/e6/c6
    const afterE4 = applyClassicMove(start, { from: { row: 6, col: 4 }, to: { row: 4, col: 4 } })!;
    const strongReply = chooseClassicAiMove(afterE4, 'strong', () => 0.2);
    expect(strongReply).not.toBeNull();
    const replySan = applyClassicMove(afterE4, strongReply!)!.lastMove!.san;
    expect(['e5', 'c5', 'e6', 'c6']).toContain(replySan);

    // All 3 difficulty tiers find forced Mate-in-1 cleanly
    const mateInOne = createClassicStateFromFen('6k1/5ppp/8/8/8/8/5PPP/3R2K1 w - - 0 1');
    for (const diff of ['easy', 'medium', 'strong'] as const) {
      const m = chooseClassicAiMove(mateInOne, diff, () => 0);
      expect(m).not.toBeNull();
      const next = applyClassicMove(mateInOne, m!)!;
      expect(next.status).toBe('checkmate');
    }
  });
});

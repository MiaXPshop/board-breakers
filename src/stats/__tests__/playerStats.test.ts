import { describe, expect, it } from 'vitest';
import pkg from '../../../package.json';
import { StorageLike } from '../../audio/audioSettings';
import {
  APP_VERSION,
  PLAYER_STATS_STORAGE_KEY,
  PLAYTIME_AUTOSAVE_INTERVAL_MS,
  PlayerStatsManager,
  formatPlayTime,
  getFavoriteAbility,
  getWinRatePercent,
  loadPlayerStats,
} from '../playerStats';

class MemoryStorage implements StorageLike {
  private map = new Map<string, string>();
  public getItem(key: string): string | null {
    return this.map.has(key) ? this.map.get(key)! : null;
  }
  public setItem(key: string, value: string): void {
    this.map.set(key, value);
  }
}

function createHarness(initialTimeMs = Date.UTC(2026, 5, 1, 12, 0, 0), storage?: MemoryStorage) {
  let nowMs = initialTimeMs;
  const store = storage ?? new MemoryStorage();

  let lifecycleSubCalls = 0;
  let onBg: (() => void) | null = null;
  let onFg: (() => void) | null = null;
  let intervalCb: (() => void) | null = null;
  let intervalMs: number | null = null;
  let intervalCalls = 0;
  let clearedTimerId: unknown = null;

  const manager = new PlayerStatsManager({
    storage: store,
    now: () => nowMs,
    initialHidden: false,
    lifecycleSubscribe: (bg, fg) => {
      lifecycleSubCalls += 1;
      onBg = bg;
      onFg = fg;
      return () => {
        onBg = null;
        onFg = null;
      };
    },
    setIntervalImpl: (cb, ms) => {
      intervalCalls += 1;
      intervalCb = cb;
      intervalMs = ms;
      return 777;
    },
    clearIntervalImpl: (id) => {
      clearedTimerId = id;
    },
  });

  return {
    manager,
    storage: store,
    advanceMs: (ms: number) => {
      nowMs += ms;
    },
    setNowMs: (ms: number) => {
      nowMs = ms;
    },
    getNowMs: () => nowMs,
    triggerBackground: () => onBg?.(),
    triggerForeground: () => onFg?.(),
    triggerAutosaveTick: () => intervalCb?.(),
    getLifecycleSubCalls: () => lifecycleSubCalls,
    getIntervalCalls: () => intervalCalls,
    getIntervalMs: () => intervalMs,
    getClearedTimerId: () => clearedTimerId,
  };
}

describe('playerStats (v1.2.5)', () => {
  it('exposes APP_VERSION synced with package.json (1.5.0)', () => {
    expect(APP_VERSION).toBe(pkg.version);
    expect(APP_VERSION).toBe('1.5.0');
  });

  it('migrates and preserves v1.1.0 localStorage stats cleanly in v1.2.0', () => {
    const storage = new MemoryStorage();
    storage.setItem(
      PLAYER_STATS_STORAGE_KEY,
      JSON.stringify({
        version: 1,
        firstLaunchAt: '2026-12-01T10:00:00.000Z',
        lastLaunchAt: '2026-12-02T15:00:00.000Z',
        launchCount: 7,
        totalPlayTimeSeconds: 1845,
        totalGames: 12,
        wins: 8,
        losses: 2,
        currentWinStreak: 3,
        bestWinStreak: 5,
        modes: {
          ai: { games: 5, wins: 4, losses: 1 },
          localPvp: { games: 2, whiteWins: 1, blackWins: 1 },
          onlineP2p: { games: 2, wins: 1, losses: 1 },
          bossRaid: { games: 3, wins: 3, losses: 0 },
        },
        bosses: {
          eye_of_cthulhu: { wins: 2, losses: 0, attempts: 2, bestTurns: 6 },
          wall_of_flesh: { wins: 1, losses: 0, attempts: 1, bestTurns: 7 },
          sans: { wins: 0, losses: 0, attempts: 0, bestTurns: null },
        },
        piecesCaptured: 44,
        abilitiesUsed: 29,
        abilityCounts: { sandevistan: 12, heat_vision: 9, silent_slash: 8 },
        undyingSaves: 4,
      })
    );

    const loaded = loadPlayerStats(storage);
    expect(loaded.hadPersistedRecord).toBe(true);
    expect(loaded.stats.launchCount).toBe(7);
    expect(loaded.stats.totalPlayTimeSeconds).toBe(1845);
    expect(loaded.stats.wins).toBe(8);
    expect(loaded.stats.bosses.eye_of_cthulhu.bestTurns).toBe(6);
    expect(loaded.stats.abilityCounts.sandevistan).toBe(12);
    expect(loaded.stats.undyingSaves).toBe(4);
  });

  it('initSession() is strictly idempotent within one page load (StrictMode safe)', () => {
    const t0 = Date.UTC(2026, 5, 1, 10, 0, 0);
    const h = createHarness(t0);

    h.manager.initSession();
    h.advanceMs(5_000);
    // Repeated call in React StrictMode must be a complete no-op
    h.manager.initSession();

    const stats = h.manager.getStats();
    expect(stats.launchCount).toBe(1);
    expect(stats.firstLaunchAt).toBe(new Date(t0).toISOString());
    expect(stats.lastLaunchAt).toBe(new Date(t0).toISOString());
    expect(h.getLifecycleSubCalls()).toBe(1);
    expect(h.getIntervalCalls()).toBe(1);
    expect(h.getIntervalMs()).toBe(PLAYTIME_AUTOSAVE_INTERVAL_MS);

    h.manager.dispose();
    expect(h.getClearedTimerId()).toBe(777);
  });

  it('preserves firstLaunchAt and increments launchCount across separate sessions', () => {
    const storage = new MemoryStorage();
    const t0 = Date.UTC(2026, 5, 1, 10, 0, 0);
    const h1 = createHarness(t0, storage);
    h1.manager.initSession();
    h1.advanceMs(42_000);
    h1.manager.dispose();

    const t1 = t0 + 3_600_000;
    const h2 = createHarness(t1, storage);
    h2.manager.initSession();

    const stats = h2.manager.getStats();
    expect(stats.launchCount).toBe(2);
    expect(stats.firstLaunchAt).toBe(new Date(t0).toISOString());
    expect(stats.lastLaunchAt).toBe(new Date(t1).toISOString());
    expect(stats.totalPlayTimeSeconds).toBe(42);
    h2.manager.dispose();
  });

  it('tracks active playtime, pauses in background, excludes hidden duration, and autosaves every 15s', () => {
    const h = createHarness();
    h.manager.initSession();

    // 10.6 seconds active -> live reads 10s
    h.advanceMs(10_600);
    expect(h.manager.getLivePlayTimeSeconds()).toBe(10);
    expect(h.manager.isSessionPaused()).toBe(false);

    // 4.7 seconds more -> 15.3s total; autosave tick flushes 15s and keeps 0.3s remainder
    h.advanceMs(4_700);
    h.triggerAutosaveTick();
    expect(h.manager.getStats().totalPlayTimeSeconds).toBe(15);
    expect(loadPlayerStats(h.storage).stats.totalPlayTimeSeconds).toBe(15);

    // 1.8s active (0.3 + 1.8 = 2.1s -> +2s = 17s), then app goes to background
    h.advanceMs(1_800);
    h.triggerBackground();
    expect(h.manager.isSessionPaused()).toBe(true);
    expect(h.manager.getStats().totalPlayTimeSeconds).toBe(17);
    expect(loadPlayerStats(h.storage).stats.totalPlayTimeSeconds).toBe(17);

    // 10 full minutes pass while backgrounded + autosave ticks fire -> MUST NOT count!
    h.advanceMs(600_000);
    h.triggerAutosaveTick();
    expect(h.manager.getLivePlayTimeSeconds()).toBe(17);
    expect(h.manager.getStats().totalPlayTimeSeconds).toBe(17);

    // Return to foreground and play 23 more seconds (0.1s remainder + 23.0s = 23s -> 40s)
    h.triggerForeground();
    expect(h.manager.isSessionPaused()).toBe(false);
    h.advanceMs(23_000);
    expect(h.manager.getLivePlayTimeSeconds()).toBe(40);
    h.triggerAutosaveTick();
    expect(h.manager.getStats().totalPlayTimeSeconds).toBe(40);

    h.manager.dispose();
  });

  it('resetStats() clears persisted data AND active session clock/buffer so playtime restarts cleanly from 0s', () => {
    const t0 = Date.UTC(2026, 5, 1, 10, 0, 0);
    const h = createHarness(t0);
    h.manager.initSession();

    // Accumulate 2m 05s + some sub-second buffer + combat/match stats
    h.advanceMs(125_800);
    h.manager.recordMatchResult({ mode: 'chess_ai', winner: 'white' });
    h.manager.recordPiecesCaptured(9);
    h.manager.recordAbilityUse('heat_vision');
    h.manager.recordUndyingSave(2);
    // Let another 37.9s accumulate UNFLUSHED in the live active buffer
    h.advanceMs(37_900);
    expect(h.manager.getLivePlayTimeSeconds()).toBe(163);

    const resetTime = h.getNowMs();
    h.manager.resetStats();

    const afterReset = h.manager.getStats();
    expect(afterReset.totalPlayTimeSeconds).toBe(0);
    expect(h.manager.getLivePlayTimeSeconds()).toBe(0);
    expect(afterReset.firstLaunchAt).toBe(new Date(resetTime).toISOString());
    expect(afterReset.lastLaunchAt).toBe(new Date(resetTime).toISOString());
    expect(afterReset.launchCount).toBe(1);
    expect(afterReset.totalGames).toBe(0);
    expect(afterReset.wins).toBe(0);
    expect(afterReset.piecesCaptured).toBe(0);
    expect(afterReset.abilitiesUsed).toBe(0);
    expect(afterReset.undyingSaves).toBe(0);

    // Next 15s autosave must record strictly 15s, with zero leaked time from before reset!
    h.advanceMs(15_000);
    h.triggerAutosaveTick();
    expect(h.manager.getStats().totalPlayTimeSeconds).toBe(15);
    expect(h.manager.getLivePlayTimeSeconds()).toBe(15);
    expect(loadPlayerStats(h.storage).stats.totalPlayTimeSeconds).toBe(15);

    h.manager.dispose();
  });

  it('records all 4 modes accurately, keeps local PvP separate from competitive winrate/streak, and tracks boss bestTurns', () => {
    const h = createHarness();
    h.manager.initSession();

    // 1. AI win -> streak 1
    h.manager.recordMatchResult({ mode: 'chess_ai', winner: 'white' });
    // 2. Online P2P win as Black -> streak 2
    h.manager.recordMatchResult({ mode: 'chess_online', winner: 'black', localTeam: 'black' });
    // 3. Boss Raid win vs Sans in 9 turns -> streak 3
    h.manager.recordMatchResult({
      mode: 'boss_raid',
      winner: 'white',
      bossId: 'sans',
      turns: 9,
    });
    // 4. Faster Boss Raid win vs Sans in 6 turns -> streak 4, bestTurns updated to 6
    h.manager.recordMatchResult({
      mode: 'boss_raid',
      winner: 'white',
      bossId: 'sans',
      turns: 6,
    });
    // 5. Local PvP games (2 players on 1 device) -> MUST NOT alter wins/losses/streak/winrate!
    h.manager.recordMatchResult({ mode: 'chess_pvp', winner: 'white' });
    h.manager.recordMatchResult({ mode: 'chess_pvp', winner: 'black' });

    let s = h.manager.getStats();
    expect(s.totalGames).toBe(6);
    expect(s.wins).toBe(4);
    expect(s.losses).toBe(0);
    expect(s.currentWinStreak).toBe(4);
    expect(s.bestWinStreak).toBe(4);
    expect(getWinRatePercent(s)).toBe(100);
    expect(s.modes.localPvp).toEqual({ games: 2, whiteWins: 1, blackWins: 1 });

    // 6. Boss Raid defeat vs Eye of Cthulhu -> streak resets to 0, bestWinStreak stays 4
    h.manager.recordMatchResult({
      mode: 'boss_raid',
      winner: 'boss',
      bossId: 'eye_of_cthulhu',
      turns: 4,
    });
    // 7. Slower win vs Sans (11 turns) -> bestTurns must stay 6
    h.manager.recordMatchResult({
      mode: 'boss_raid',
      winner: 'white',
      bossId: 'sans',
      turns: 11,
    });
    // 8. Online P2P loss as White
    h.manager.recordMatchResult({ mode: 'chess_online', winner: 'black', localTeam: 'white' });

    s = h.manager.getStats();
    expect(s.totalGames).toBe(9);
    expect(s.wins).toBe(5);
    expect(s.losses).toBe(2);
    expect(s.currentWinStreak).toBe(0);
    expect(s.bestWinStreak).toBe(4);
    expect(getWinRatePercent(s)).toBe(71); // Math.round(5 / 7 * 100)

    expect(s.modes.ai).toEqual({ games: 1, wins: 1, losses: 0 });
    expect(s.modes.onlineP2p).toEqual({ games: 2, wins: 1, losses: 1 });
    expect(s.modes.bossRaid).toEqual({ games: 4, wins: 3, losses: 1 });

    expect(s.bosses.sans).toEqual({
      wins: 3,
      losses: 0,
      attempts: 3,
      bestTurns: 6,
      nightmareWins: 0,
      nightmareLosses: 0,
      nightmareBestTurns: null,
    });
    expect(s.bosses.eye_of_cthulhu).toEqual({
      wins: 0,
      losses: 1,
      attempts: 1,
      bestTurns: null,
      nightmareWins: 0,
      nightmareLosses: 0,
      nightmareBestTurns: null,
    });
    expect(s.bosses.wall_of_flesh).toEqual({
      wins: 0,
      losses: 0,
      attempts: 0,
      bestTurns: null,
      nightmareWins: 0,
      nightmareLosses: 0,
      nightmareBestTurns: null,
    });

    h.manager.dispose();
  });

  it('tracks combat counters, favorite ability, formatting, and recovers safely from corrupt JSON', () => {
    const storage = new MemoryStorage();
    storage.setItem(PLAYER_STATS_STORAGE_KEY, '{corrupted_json!!!');

    const loaded = loadPlayerStats(storage);
    expect(loaded.hadPersistedRecord).toBe(false);
    expect(loaded.stats.totalGames).toBe(0);

    const h = createHarness(Date.UTC(2026, 5, 1, 12, 0, 0), storage);
    h.manager.initSession();

    expect(getFavoriteAbility(h.manager.getStats())).toBeNull();

    h.manager.recordAbilityUse('get_over_here');
    h.manager.recordAbilityUse('sandevistan');
    h.manager.recordAbilityUse('sandevistan');
    h.manager.recordAbilityUse('sandevistan');
    h.manager.recordAbilityUse('heat_vision');
    h.manager.recordPiecesCaptured(4);
    h.manager.recordUndyingSave(1);

    const stats = h.manager.getStats();
    expect(stats.abilitiesUsed).toBe(5);
    expect(getFavoriteAbility(stats)).toEqual({ id: 'sandevistan', count: 3 });
    expect(stats.piecesCaptured).toBe(4);
    expect(stats.undyingSaves).toBe(1);

    expect(formatPlayTime(0)).toBe('0 сек');
    expect(formatPlayTime(59)).toBe('59 сек');
    expect(formatPlayTime(60)).toBe('1 мин 0 сек');
    expect(formatPlayTime(185)).toBe('3 мин 5 сек');
    expect(formatPlayTime(3661)).toBe('1 ч 1 мин');

    h.manager.dispose();
  });
});

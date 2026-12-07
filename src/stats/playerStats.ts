import { StorageLike } from '../audio/audioSettings';
import { ALL_ABILITY_IDS, BOSS_ORDER } from '../engine/characters';
import { AbilityId, BossDifficulty, BossId, GameMode, Team } from '../engine/types';
import { subscribeAppLifecycle } from '../platform/device';

export const PLAYER_STATS_STORAGE_KEY = 'board_breakers_player_stats';
export const PLAYER_STATS_SCHEMA_VERSION = 1;
export const PLAYTIME_AUTOSAVE_INTERVAL_MS = 15_000;

export const APP_VERSION: string =
  typeof __APP_VERSION__ !== 'undefined' ? __APP_VERSION__ : '1.5.0';

export interface CompetitiveModeStats {
  games: number;
  wins: number;
  losses: number;
}

export interface LocalPvpStats {
  games: number;
  whiteWins: number;
  blackWins: number;
}

export interface BossEncounterStats {
  wins: number;
  losses: number;
  attempts: number;
  bestTurns: number | null;
  nightmareWins: number;
  nightmareLosses: number;
  nightmareBestTurns: number | null;
}

export interface PlayerStats {
  version: number;
  firstLaunchAt: string;
  lastLaunchAt: string;
  launchCount: number;
  totalPlayTimeSeconds: number;
  totalGames: number;
  wins: number;
  losses: number;
  currentWinStreak: number;
  bestWinStreak: number;
  modes: {
    ai: CompetitiveModeStats;
    localPvp: LocalPvpStats;
    onlineP2p: CompetitiveModeStats;
    bossRaid: CompetitiveModeStats;
  };
  bosses: Record<BossId, BossEncounterStats>;
  piecesCaptured: number;
  abilitiesUsed: number;
  abilityCounts: Partial<Record<AbilityId, number>>;
  undyingSaves: number;
  /** Unlocked at 50/50 Platinum achievements: toggles golden Champion Crown over any avatar frame/photo */
  showChampionCrown: boolean;
}

export interface MatchResultInput {
  mode: GameMode;
  winner: 'white' | 'black' | 'boss';
  localTeam?: Team;
  bossId?: BossId;
  bossDifficulty?: BossDifficulty;
  turns?: number;
}

export interface PlayerStatsDeps {
  storage?: StorageLike | null;
  now?: () => number;
  lifecycleSubscribe?: (onBackground: () => void, onForeground: () => void) => () => void;
  setIntervalImpl?: (cb: () => void, ms: number) => unknown;
  clearIntervalImpl?: (id: unknown) => void;
  initialHidden?: boolean;
}

type StatsListener = (stats: PlayerStats) => void;

const BOSS_IDS: readonly BossId[] = BOSS_ORDER;

function safeLocalStorage(): StorageLike | null {
  try {
    return typeof window !== 'undefined' ? window.localStorage : null;
  } catch {
    return null;
  }
}

function nonNegInt(val: unknown, fallback = 0): number {
  if (typeof val !== 'number' || !Number.isFinite(val)) return fallback;
  return Math.max(0, Math.floor(val));
}

function validIso(val: unknown, fallback: string): string {
  if (typeof val !== 'string' || val.trim().length === 0) return fallback;
  const parsed = Date.parse(val);
  return Number.isFinite(parsed) ? new Date(parsed).toISOString() : fallback;
}

export function createEmptyPlayerStats(nowIso: string): PlayerStats {
  return {
    version: PLAYER_STATS_SCHEMA_VERSION,
    firstLaunchAt: nowIso,
    lastLaunchAt: nowIso,
    launchCount: 0,
    totalPlayTimeSeconds: 0,
    totalGames: 0,
    wins: 0,
    losses: 0,
    currentWinStreak: 0,
    bestWinStreak: 0,
    modes: {
      ai: { games: 0, wins: 0, losses: 0 },
      localPvp: { games: 0, whiteWins: 0, blackWins: 0 },
      onlineP2p: { games: 0, wins: 0, losses: 0 },
      bossRaid: { games: 0, wins: 0, losses: 0 },
    },
    bosses: {
      eye_of_cthulhu: {
        wins: 0,
        losses: 0,
        attempts: 0,
        bestTurns: null,
        nightmareWins: 0,
        nightmareLosses: 0,
        nightmareBestTurns: null,
      },
      wall_of_flesh: {
        wins: 0,
        losses: 0,
        attempts: 0,
        bestTurns: null,
        nightmareWins: 0,
        nightmareLosses: 0,
        nightmareBestTurns: null,
      },
      sans: {
        wins: 0,
        losses: 0,
        attempts: 0,
        bestTurns: null,
        nightmareWins: 0,
        nightmareLosses: 0,
        nightmareBestTurns: null,
      },
      sidious: {
        wins: 0,
        losses: 0,
        attempts: 0,
        bestTurns: null,
        nightmareWins: 0,
        nightmareLosses: 0,
        nightmareBestTurns: null,
      },
      thanos: {
        wins: 0,
        losses: 0,
        attempts: 0,
        bestTurns: null,
        nightmareWins: 0,
        nightmareLosses: 0,
        nightmareBestTurns: null,
      },
      megatron: {
        wins: 0,
        losses: 0,
        attempts: 0,
        bestTurns: null,
        nightmareWins: 0,
        nightmareLosses: 0,
        nightmareBestTurns: null,
      },
      king_kong: {
        wins: 0,
        losses: 0,
        attempts: 0,
        bestTurns: null,
        nightmareWins: 0,
        nightmareLosses: 0,
        nightmareBestTurns: null,
      },
      godzilla: {
        wins: 0,
        losses: 0,
        attempts: 0,
        bestTurns: null,
        nightmareWins: 0,
        nightmareLosses: 0,
        nightmareBestTurns: null,
      },
      titan_cameraman: {
        wins: 0,
        losses: 0,
        attempts: 0,
        bestTurns: null,
        nightmareWins: 0,
        nightmareLosses: 0,
        nightmareBestTurns: null,
      },
    },
    piecesCaptured: 0,
    abilitiesUsed: 0,
    abilityCounts: {},
    undyingSaves: 0,
    showChampionCrown: false,
  };
}

export function clonePlayerStats(stats: PlayerStats): PlayerStats {
  return {
    ...stats,
    modes: {
      ai: { ...stats.modes.ai },
      localPvp: { ...stats.modes.localPvp },
      onlineP2p: { ...stats.modes.onlineP2p },
      bossRaid: { ...stats.modes.bossRaid },
    },
    bosses: {
      eye_of_cthulhu: { ...stats.bosses.eye_of_cthulhu },
      wall_of_flesh: { ...stats.bosses.wall_of_flesh },
      sans: { ...stats.bosses.sans },
      sidious: { ...stats.bosses.sidious },
      thanos: { ...stats.bosses.thanos },
      megatron: { ...stats.bosses.megatron },
      king_kong: { ...stats.bosses.king_kong },
      godzilla: { ...stats.bosses.godzilla },
      titan_cameraman: { ...stats.bosses.titan_cameraman },
    },
    abilityCounts: { ...stats.abilityCounts },
    showChampionCrown: Boolean(stats.showChampionCrown),
  };
}

function parseCompetitiveMode(raw: unknown): CompetitiveModeStats {
  const rec = raw && typeof raw === 'object' ? (raw as Record<string, unknown>) : {};
  return {
    games: nonNegInt(rec.games),
    wins: nonNegInt(rec.wins),
    losses: nonNegInt(rec.losses),
  };
}

function parseLocalPvp(raw: unknown): LocalPvpStats {
  const rec = raw && typeof raw === 'object' ? (raw as Record<string, unknown>) : {};
  return {
    games: nonNegInt(rec.games),
    whiteWins: nonNegInt(rec.whiteWins),
    blackWins: nonNegInt(rec.blackWins),
  };
}

function parseBossStats(raw: unknown): BossEncounterStats {
  const rec = raw && typeof raw === 'object' ? (raw as Record<string, unknown>) : {};
  const bestRaw = rec.bestTurns;
  const bestTurns =
    typeof bestRaw === 'number' && Number.isFinite(bestRaw) && bestRaw >= 1
      ? Math.floor(bestRaw)
      : null;
  const nmBestRaw = rec.nightmareBestTurns;
  const nightmareBestTurns =
    typeof nmBestRaw === 'number' && Number.isFinite(nmBestRaw) && nmBestRaw >= 1
      ? Math.floor(nmBestRaw)
      : null;
  const wins = nonNegInt(rec.wins);
  const losses = nonNegInt(rec.losses);
  const attempts = Math.max(wins + losses, nonNegInt(rec.attempts));
  const nightmareWins = nonNegInt(rec.nightmareWins);
  const nightmareLosses = nonNegInt(rec.nightmareLosses);
  return {
    wins,
    losses,
    attempts,
    bestTurns,
    nightmareWins,
    nightmareLosses,
    nightmareBestTurns,
  };
}

export function loadPlayerStats(
  storage?: StorageLike | null,
  nowMs: number = Date.now()
): { stats: PlayerStats; hadPersistedRecord: boolean } {
  const nowIso = new Date(nowMs).toISOString();
  const store = storage ?? safeLocalStorage();
  if (!store) {
    return { stats: createEmptyPlayerStats(nowIso), hadPersistedRecord: false };
  }

  try {
    const raw = store.getItem(PLAYER_STATS_STORAGE_KEY);
    if (!raw) {
      return { stats: createEmptyPlayerStats(nowIso), hadPersistedRecord: false };
    }

    const parsed = JSON.parse(raw) as Record<string, unknown>;
    if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) {
      return { stats: createEmptyPlayerStats(nowIso), hadPersistedRecord: false };
    }

    const modesRaw =
      parsed.modes && typeof parsed.modes === 'object'
        ? (parsed.modes as Record<string, unknown>)
        : {};
    const bossesRaw =
      parsed.bosses && typeof parsed.bosses === 'object'
        ? (parsed.bosses as Record<string, unknown>)
        : {};
    const abilityCountsRaw =
      parsed.abilityCounts && typeof parsed.abilityCounts === 'object'
        ? (parsed.abilityCounts as Record<string, unknown>)
        : {};

    const abilityCounts: Partial<Record<AbilityId, number>> = {};
    for (const id of ALL_ABILITY_IDS) {
      const cnt = nonNegInt(abilityCountsRaw[id]);
      if (cnt > 0) {
        abilityCounts[id] = cnt;
      }
    }

    const bosses = {} as Record<BossId, BossEncounterStats>;
    for (const bossId of BOSS_IDS) {
      bosses[bossId] = parseBossStats(bossesRaw[bossId]);
    }

    const stats: PlayerStats = {
      version: PLAYER_STATS_SCHEMA_VERSION,
      firstLaunchAt: validIso(parsed.firstLaunchAt, nowIso),
      lastLaunchAt: validIso(parsed.lastLaunchAt, nowIso),
      launchCount: nonNegInt(parsed.launchCount),
      totalPlayTimeSeconds: nonNegInt(parsed.totalPlayTimeSeconds),
      totalGames: nonNegInt(parsed.totalGames),
      wins: nonNegInt(parsed.wins),
      losses: nonNegInt(parsed.losses),
      currentWinStreak: nonNegInt(parsed.currentWinStreak),
      bestWinStreak: nonNegInt(parsed.bestWinStreak),
      modes: {
        ai: parseCompetitiveMode(modesRaw.ai),
        localPvp: parseLocalPvp(modesRaw.localPvp),
        onlineP2p: parseCompetitiveMode(modesRaw.onlineP2p),
        bossRaid: parseCompetitiveMode(modesRaw.bossRaid),
      },
      bosses,
      piecesCaptured: nonNegInt(parsed.piecesCaptured),
      abilitiesUsed: nonNegInt(parsed.abilitiesUsed),
      abilityCounts,
      undyingSaves: nonNegInt(parsed.undyingSaves),
      showChampionCrown: Boolean(parsed.showChampionCrown),
    };

    return { stats, hadPersistedRecord: true };
  } catch {
    return { stats: createEmptyPlayerStats(nowIso), hadPersistedRecord: false };
  }
}

export function savePlayerStats(stats: PlayerStats, storage?: StorageLike | null): void {
  const store = storage ?? safeLocalStorage();
  if (!store) return;
  try {
    store.setItem(
      PLAYER_STATS_STORAGE_KEY,
      JSON.stringify({
        ...stats,
        version: PLAYER_STATS_SCHEMA_VERSION,
      })
    );
  } catch {
    // ignore storage quota / privacy mode errors
  }
}

export function getWinRatePercent(stats: PlayerStats): number | null {
  const decided = stats.wins + stats.losses;
  if (decided <= 0) return null;
  return Math.round((stats.wins / decided) * 100);
}

export function getFavoriteAbility(
  stats: PlayerStats
): { id: AbilityId; count: number } | null {
  let bestId: AbilityId | null = null;
  let bestCount = 0;

  for (const id of ALL_ABILITY_IDS) {
    const count = stats.abilityCounts[id] ?? 0;
    if (count > bestCount) {
      bestCount = count;
      bestId = id;
    }
  }

  return bestId && bestCount > 0 ? { id: bestId, count: bestCount } : null;
}

export function formatPlayTime(totalSeconds: number): string {
  const safe = Math.max(0, Math.floor(Number.isFinite(totalSeconds) ? totalSeconds : 0));
  const hours = Math.floor(safe / 3600);
  const minutes = Math.floor((safe % 3600) / 60);
  const seconds = safe % 60;

  if (hours > 0) {
    return `${hours} ч ${minutes} мин`;
  }
  if (minutes > 0) {
    return `${minutes} мин ${seconds} сек`;
  }
  return `${seconds} сек`;
}

export function formatStatDate(iso: string): string {
  const ts = Date.parse(iso);
  if (!Number.isFinite(ts)) return '—';
  try {
    return new Intl.DateTimeFormat('ru-RU', {
      day: '2-digit',
      month: '2-digit',
      year: 'numeric',
      hour: '2-digit',
      minute: '2-digit',
    }).format(new Date(ts));
  } catch {
    return new Date(ts).toISOString().slice(0, 16).replace('T', ' ');
  }
}

export class PlayerStatsManager {
  private stats: PlayerStats;
  private hadPersistedRecord: boolean;
  private listeners = new Set<StatsListener>();

  private sessionInitialized = false;
  private isInBackground = false;
  private activeSegmentStartMs: number | null = null;
  private remainderMs = 0;

  private unsubscribeLifecycle: (() => void) | null = null;
  private autosaveTimer: unknown = null;
  private beforeUnloadHandler: (() => void) | null = null;

  private storage?: StorageLike | null;
  private now: () => number;
  private lifecycleSubscribe: (onBackground: () => void, onForeground: () => void) => () => void;
  private setIntervalImpl: (cb: () => void, ms: number) => unknown;
  private clearIntervalImpl: (id: unknown) => void;
  private initialHidden?: boolean;

  constructor(deps: PlayerStatsDeps = {}) {
    this.storage = deps.storage;
    this.now = deps.now ?? (() => Date.now());
    this.lifecycleSubscribe = deps.lifecycleSubscribe ?? subscribeAppLifecycle;
    this.setIntervalImpl =
      deps.setIntervalImpl ??
      ((cb, ms) => (typeof window !== 'undefined' ? window.setInterval(cb, ms) : null));
    this.clearIntervalImpl =
      deps.clearIntervalImpl ??
      ((id) => {
        if (typeof window !== 'undefined' && typeof id === 'number') {
          window.clearInterval(id);
        }
      });
    this.initialHidden = deps.initialHidden;

    const loaded = loadPlayerStats(this.storage, this.now());
    this.stats = loaded.stats;
    this.hadPersistedRecord = loaded.hadPersistedRecord;
  }

  /**
   * Idempotent per page load: calling multiple times (e.g. React StrictMode double effect)
   * only increments `launchCount` and registers lifecycle/autosave listeners ONCE.
   */
  public initSession(): void {
    if (this.sessionInitialized) return;
    this.sessionInitialized = true;

    const nowMs = this.now();
    const nowIso = new Date(nowMs).toISOString();

    if (!this.hadPersistedRecord) {
      this.stats.firstLaunchAt = nowIso;
      this.stats.lastLaunchAt = nowIso;
      this.stats.launchCount = 1;
      this.hadPersistedRecord = true;
    } else {
      this.stats.lastLaunchAt = nowIso;
      this.stats.launchCount += 1;
    }

    const hidden =
      this.initialHidden ??
      Boolean(typeof document !== 'undefined' && (document.hidden || document.visibilityState === 'hidden'));
    this.isInBackground = hidden;
    this.remainderMs = 0;
    this.activeSegmentStartMs = hidden ? null : nowMs;

    this.save();
    this.notify();

    this.unsubscribeLifecycle = this.lifecycleSubscribe(
      () => this.handleBackground(),
      () => this.handleForeground()
    );

    this.autosaveTimer = this.setIntervalImpl(() => {
      if (!this.isInBackground) {
        this.flushPlayTime(true);
      }
    }, PLAYTIME_AUTOSAVE_INTERVAL_MS);

    if (typeof window !== 'undefined' && typeof window.addEventListener === 'function') {
      this.beforeUnloadHandler = () => {
        this.flushPlayTime(true);
      };
      window.addEventListener('beforeunload', this.beforeUnloadHandler);
    }
  }

  public dispose(): void {
    this.flushPlayTime(true);
    if (this.unsubscribeLifecycle) {
      this.unsubscribeLifecycle();
      this.unsubscribeLifecycle = null;
    }
    if (this.autosaveTimer !== null && this.autosaveTimer !== undefined) {
      this.clearIntervalImpl(this.autosaveTimer);
      this.autosaveTimer = null;
    }
    if (this.beforeUnloadHandler && typeof window !== 'undefined') {
      window.removeEventListener('beforeunload', this.beforeUnloadHandler);
      this.beforeUnloadHandler = null;
    }
    this.activeSegmentStartMs = null;
  }

  public isSessionPaused(): boolean {
    return this.isInBackground;
  }

  public getStats(): PlayerStats {
    return clonePlayerStats(this.stats);
  }

  /**
   * Returns total active play time including the currently running foreground segment.
   */
  public getLivePlayTimeSeconds(): number {
    const pendingMs =
      this.activeSegmentStartMs !== null && !this.isInBackground
        ? Math.max(0, this.now() - this.activeSegmentStartMs)
        : 0;
    return this.stats.totalPlayTimeSeconds + Math.floor((this.remainderMs + pendingMs) / 1000);
  }

  public subscribe(listener: StatsListener): () => void {
    this.listeners.add(listener);
    return () => {
      this.listeners.delete(listener);
    };
  }

  /**
   * Flushes elapsed foreground playtime into `stats.totalPlayTimeSeconds` and optionally saves.
   */
  public flushPlayTime(persist = true): void {
    let addedSeconds = 0;
    if (this.activeSegmentStartMs !== null && !this.isInBackground) {
      const nowMs = this.now();
      const deltaMs = Math.max(0, nowMs - this.activeSegmentStartMs);
      this.activeSegmentStartMs = nowMs;
      const totalMs = this.remainderMs + deltaMs;
      addedSeconds = Math.floor(totalMs / 1000);
      this.remainderMs = totalMs % 1000;
      if (addedSeconds > 0) {
        this.stats.totalPlayTimeSeconds += addedSeconds;
      }
    }

    if (persist && addedSeconds > 0) {
      this.save();
      this.notify();
    }
  }

  public recordMatchResult(input: MatchResultInput): void {
    this.flushPlayTime(false);
    this.stats.totalGames += 1;

    if (input.mode === 'chess_pvp') {
      this.stats.modes.localPvp.games += 1;
      if (input.winner === 'white') {
        this.stats.modes.localPvp.whiteWins += 1;
      } else if (input.winner === 'black') {
        this.stats.modes.localPvp.blackWins += 1;
      }
    } else {
      const didWin =
        input.mode === 'chess_online'
          ? input.winner === (input.localTeam ?? 'white')
          : input.winner === 'white';

      if (didWin) {
        this.stats.wins += 1;
        this.stats.currentWinStreak += 1;
        if (this.stats.currentWinStreak > this.stats.bestWinStreak) {
          this.stats.bestWinStreak = this.stats.currentWinStreak;
        }
      } else {
        this.stats.losses += 1;
        this.stats.currentWinStreak = 0;
      }

      const modeBucket =
        input.mode === 'chess_ai'
          ? this.stats.modes.ai
          : input.mode === 'chess_online'
            ? this.stats.modes.onlineP2p
            : this.stats.modes.bossRaid;
      modeBucket.games += 1;
      if (didWin) {
        modeBucket.wins += 1;
      } else {
        modeBucket.losses += 1;
      }

      if (input.mode === 'boss_raid' && input.bossId) {
        const bossEntry = this.stats.bosses[input.bossId];
        const isNightmare = input.bossDifficulty === 'nightmare';
        bossEntry.attempts += 1;
        if (didWin) {
          bossEntry.wins += 1;
          if (isNightmare) {
            bossEntry.nightmareWins += 1;
          }
          if (typeof input.turns === 'number' && Number.isFinite(input.turns) && input.turns >= 1) {
            const turnsInt = Math.floor(input.turns);
            bossEntry.bestTurns =
              bossEntry.bestTurns === null ? turnsInt : Math.min(bossEntry.bestTurns, turnsInt);
            if (isNightmare) {
              bossEntry.nightmareBestTurns =
                bossEntry.nightmareBestTurns === null
                  ? turnsInt
                  : Math.min(bossEntry.nightmareBestTurns, turnsInt);
            }
          }
        } else {
          bossEntry.losses += 1;
          if (isNightmare) {
            bossEntry.nightmareLosses += 1;
          }
        }
      }
    }

    this.save();
    this.notify();
  }

  public recordAbilityUse(abilityId: AbilityId): void {
    this.stats.abilitiesUsed += 1;
    this.stats.abilityCounts[abilityId] = (this.stats.abilityCounts[abilityId] ?? 0) + 1;
    this.save();
    this.notify();
  }

  public recordPiecesCaptured(count = 1): void {
    const safe = nonNegInt(count);
    if (safe <= 0) return;
    this.stats.piecesCaptured += safe;
    this.save();
    this.notify();
  }

  public recordUndyingSave(count = 1): void {
    const safe = nonNegInt(count);
    if (safe <= 0) return;
    this.stats.undyingSaves += safe;
    this.save();
    this.notify();
  }

  public setShowChampionCrown(enabled: boolean): void {
    const next = Boolean(enabled);
    if (this.stats.showChampionCrown === next) return;
    this.stats.showChampionCrown = next;
    this.save();
    this.notify();
  }

  /**
   * Fully resets persisted stats AND the active in-memory session clock/buffer so the live
   * timer immediately restarts cleanly from 0 seconds and sets fresh first/last launch timestamps.
   */
  public resetStats(): void {
    const nowMs = this.now();
    const nowIso = new Date(nowMs).toISOString();

    const fresh = createEmptyPlayerStats(nowIso);
    fresh.firstLaunchAt = nowIso;
    fresh.lastLaunchAt = nowIso;
    fresh.launchCount = 1;

    this.stats = fresh;
    this.hadPersistedRecord = true;
    this.remainderMs = 0;
    this.activeSegmentStartMs = this.sessionInitialized && !this.isInBackground ? nowMs : null;

    this.save();
    this.notify();
  }

  private handleBackground(): void {
    if (this.isInBackground) return;
    this.flushPlayTime(false);
    this.isInBackground = true;
    this.activeSegmentStartMs = null;
    this.save();
    this.notify();
  }

  private handleForeground(): void {
    if (!this.isInBackground) return;
    this.isInBackground = false;
    this.activeSegmentStartMs = this.now();
  }

  private save(): void {
    savePlayerStats(this.stats, this.storage);
  }

  private notify(): void {
    const snapshot = this.getStats();
    for (const listener of this.listeners) {
      listener(snapshot);
    }
  }
}

export const playerStats = new PlayerStatsManager();

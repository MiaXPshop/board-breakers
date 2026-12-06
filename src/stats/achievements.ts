import { StorageLike } from '../audio/audioSettings';
import { AVATAR_FRAME_MAP, AvatarFrameId } from '../profile/avatarFrames';
import { PlayerStats, playerStats } from './playerStats';

export const ACHIEVEMENTS_STORAGE_KEY = 'board_breakers_achievements';
export const ACHIEVEMENTS_SCHEMA_VERSION = 1;

export type AchievementId =
  | 'first_victory'
  | 'veteran_10'
  | 'hour_played'
  | 'win_streak_3'
  | 'boss_slayer_all'
  | 'ability_master_50'
  | 'piece_collector_50'
  | 'online_debut'
  | 'boss_tf2'
  | 'boss_madness'
  | 'corpse_finisher'
  | 'king_clutch_win'
  | 'constructor_12x12_win'
  | 'winter_match'
  | 'custom_dj'
  | 'allnote_focus';

export type AchievementCategory = 'progress' | 'mastery' | 'special';

export interface AchievementDef {
  id: AchievementId;
  title: string;
  description: string;
  category: AchievementCategory;
  icon: string;
  secret?: boolean;
  rewardFrameId?: AvatarFrameId;
  targetValue?: number;
}

export interface AchievementProgress {
  current: number;
  target: number;
}

export interface PersistedAchievementsState {
  version: number;
  unlocked: Partial<Record<AchievementId, string>>;
  seenIds: AchievementId[];
  retroSynced: boolean;
}

export const ACHIEVEMENT_CATALOG: readonly AchievementDef[] = [
  // 1. Cumulative / Retroactive Progress (8)
  {
    id: 'first_victory',
    title: 'Первая кровь',
    description: 'Одержите свою первую победу в любом соревновательном режиме.',
    category: 'progress',
    icon: '🏆',
    targetValue: 1,
  },
  {
    id: 'veteran_10',
    title: 'Закалённый тактик',
    description: 'Сыграйте 10 завершённых партий.',
    category: 'progress',
    icon: '⚔️',
    targetValue: 10,
  },
  {
    id: 'hour_played',
    title: 'Час на арене',
    description: 'Проведите в игре суммарно 1 час.',
    category: 'progress',
    icon: '⏱️',
    targetValue: 3600,
  },
  {
    id: 'win_streak_3',
    title: 'Неудержимый',
    description: 'Достигните серии из 3 побед подряд.',
    category: 'progress',
    icon: '🔥',
    targetValue: 3,
  },
  {
    id: 'boss_slayer_all',
    title: 'Покоритель боссов',
    description: 'Победите всех трёх боссов: Глаз Ктулху, Стену Плоти и Санса.',
    category: 'progress',
    icon: '👑',
    rewardFrameId: 'raid_gold',
    targetValue: 3,
  },
  {
    id: 'ability_master_50',
    title: 'Мастер способностей',
    description: 'Примените 50 активных способностей в боях.',
    category: 'progress',
    icon: '⚡',
    rewardFrameId: 'neon_pulse',
    targetValue: 50,
  },
  {
    id: 'piece_collector_50',
    title: 'Гроссмейстер разгрома',
    description: 'Уничтожьте 50 вражеских фигур или миньонов.',
    category: 'progress',
    icon: '💥',
    targetValue: 50,
  },
  {
    id: 'online_debut',
    title: 'Связь установлена',
    description: 'Завершите онлайн-матч с другим игроком по P2P.',
    category: 'progress',
    icon: '📡',
    targetValue: 1,
  },

  // 2. Situational Mastery (6)
  {
    id: 'boss_tf2',
    title: 'Контракт выполнен',
    description: 'Победите любого босса отрядом наёмников TF2.',
    category: 'mastery',
    icon: '🎯',
  },
  {
    id: 'boss_madness',
    title: 'Невада в огне',
    description: 'Победите любого босса отрядом Madness Combat.',
    category: 'mastery',
    icon: '🩸',
    rewardFrameId: 'blood_madness',
  },
  {
    id: 'corpse_finisher',
    title: 'Дирижёр трупов',
    description: 'Уничтожьте вражескую фигуру натравленным Нейтральным Трупом.',
    category: 'mastery',
    icon: '💀',
  },
  {
    id: 'king_clutch_win',
    title: 'Второе дыхание',
    description: 'Выживите благодаря пассивке Короля (Майерс / Джебус) и выиграйте этот же матч.',
    category: 'mastery',
    icon: '🛡️',
  },
  {
    id: 'constructor_12x12_win',
    title: 'Властелин 12×12',
    description: 'Одержите победу в партии на гигантской доске 12×12 из Конструктора.',
    category: 'mastery',
    icon: '♟️',
    rewardFrameId: 'grand_tactician',
  },
  {
    id: 'winter_match',
    title: 'Зимний стратег',
    description: 'Сыграйте партию с включённым Зимним режимом.',
    category: 'mastery',
    icon: '❄️',
    rewardFrameId: 'frost_crystal',
  },

  // 3. Special & Easter Eggs (2)
  {
    id: 'custom_dj',
    title: 'Симфония по-своему',
    description: 'Добавьте свой первый музыкальный трек в раздел «Мои треки».',
    category: 'special',
    icon: '🎧',
    rewardFrameId: 'dj_vinyl',
  },
  {
    id: 'allnote_focus',
    title: 'Взялся за ум',
    description: 'Попробовать перейти к заметкам Allnote из раздела «Продуктивность».',
    category: 'special',
    icon: '📝',
    secret: true,
  },
];

export const ACHIEVEMENT_MAP: Record<AchievementId, AchievementDef> = Object.fromEntries(
  ACHIEVEMENT_CATALOG.map((a) => [a.id, a])
) as Record<AchievementId, AchievementDef>;

const VALID_ACHIEVEMENT_IDS = new Set<string>(ACHIEVEMENT_CATALOG.map((a) => a.id));

function safeLocalStorage(): StorageLike | null {
  try {
    return typeof window !== 'undefined' ? window.localStorage : null;
  } catch {
    return null;
  }
}

export function createEmptyAchievementsState(): PersistedAchievementsState {
  return {
    version: ACHIEVEMENTS_SCHEMA_VERSION,
    unlocked: {},
    seenIds: [],
    retroSynced: false,
  };
}

export function loadAchievementsState(storage?: StorageLike | null): PersistedAchievementsState {
  const store = storage ?? safeLocalStorage();
  if (!store) return createEmptyAchievementsState();
  try {
    const raw = store.getItem(ACHIEVEMENTS_STORAGE_KEY);
    if (!raw) return createEmptyAchievementsState();
    const parsed = JSON.parse(raw) as Record<string, unknown>;
    if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) {
      return createEmptyAchievementsState();
    }
    const unlockedRaw =
      parsed.unlocked && typeof parsed.unlocked === 'object'
        ? (parsed.unlocked as Record<string, unknown>)
        : {};
    const unlocked: Partial<Record<AchievementId, string>> = {};
    for (const [key, val] of Object.entries(unlockedRaw)) {
      if (VALID_ACHIEVEMENT_IDS.has(key) && typeof val === 'string' && val.length > 0) {
        unlocked[key as AchievementId] = val;
      }
    }
    const seenIds: AchievementId[] = Array.isArray(parsed.seenIds)
      ? Array.from(
          new Set(
            parsed.seenIds.filter(
              (id): id is AchievementId =>
                typeof id === 'string' && VALID_ACHIEVEMENT_IDS.has(id) && Boolean(unlocked[id as AchievementId])
            )
          )
        )
      : [];
    return {
      version: ACHIEVEMENTS_SCHEMA_VERSION,
      unlocked,
      seenIds,
      retroSynced: Boolean(parsed.retroSynced),
    };
  } catch {
    return createEmptyAchievementsState();
  }
}

export function saveAchievementsState(
  state: PersistedAchievementsState,
  storage?: StorageLike | null
): void {
  const store = storage ?? safeLocalStorage();
  if (!store) return;
  try {
    store.setItem(
      ACHIEVEMENTS_STORAGE_KEY,
      JSON.stringify({
        ...state,
        version: ACHIEVEMENTS_SCHEMA_VERSION,
      })
    );
  } catch {
    // ignore storage quota errors
  }
}

export function getAchievementProgress(
  id: AchievementId,
  stats: PlayerStats,
  livePlaySeconds?: number
): AchievementProgress | null {
  switch (id) {
    case 'first_victory':
      return { current: Math.min(1, stats.wins), target: 1 };
    case 'veteran_10':
      return { current: Math.min(10, stats.totalGames), target: 10 };
    case 'hour_played': {
      const secs = Math.max(stats.totalPlayTimeSeconds, livePlaySeconds ?? 0);
      return { current: Math.min(3600, secs), target: 3600 };
    }
    case 'win_streak_3':
      return { current: Math.min(3, stats.bestWinStreak), target: 3 };
    case 'boss_slayer_all': {
      const beaten =
        (stats.bosses.eye_of_cthulhu.wins > 0 ? 1 : 0) +
        (stats.bosses.wall_of_flesh.wins > 0 ? 1 : 0) +
        (stats.bosses.sans.wins > 0 ? 1 : 0);
      return { current: beaten, target: 3 };
    }
    case 'ability_master_50':
      return { current: Math.min(50, stats.abilitiesUsed), target: 50 };
    case 'piece_collector_50':
      return { current: Math.min(50, stats.piecesCaptured), target: 50 };
    case 'online_debut':
      return { current: Math.min(1, stats.modes.onlineP2p.games), target: 1 };
    default:
      return null;
  }
}

type AchievementsListener = () => void;
type UnlockToastListener = (achievement: AchievementDef) => void;

export class AchievementsManager {
  private state: PersistedAchievementsState;
  private listeners = new Set<AchievementsListener>();
  private unlockListeners = new Set<UnlockToastListener>();
  private storage?: StorageLike | null;
  private now: () => number;

  constructor(deps: { storage?: StorageLike | null; now?: () => number; skipAutoStatsSync?: boolean } = {}) {
    this.storage = deps.storage;
    this.now = deps.now ?? (() => Date.now());
    this.state = loadAchievementsState(this.storage);

    if (!deps.skipAutoStatsSync) {
      // Retroactively credit cumulative achievements from existing playerStats on first run (silent!)
      this.syncFromStats(playerStats.getStats(), {
        silent: !this.state.retroSynced,
        livePlaySeconds: playerStats.getLivePlayTimeSeconds(),
      });
      playerStats.subscribe((nextStats) => {
        this.syncFromStats(nextStats, {
          silent: false,
          livePlaySeconds: playerStats.getLivePlayTimeSeconds(),
        });
      });
    }
  }

  public getState(): PersistedAchievementsState {
    return {
      ...this.state,
      unlocked: { ...this.state.unlocked },
      seenIds: [...this.state.seenIds],
    };
  }

  public isUnlocked(id: AchievementId): boolean {
    return Boolean(this.state.unlocked[id]);
  }

  public getUnlockedAt(id: AchievementId): string | null {
    return this.state.unlocked[id] ?? null;
  }

  public getUnlockedIds(): AchievementId[] {
    return Object.keys(this.state.unlocked) as AchievementId[];
  }

  public getUnlockedCount(): number {
    return Object.keys(this.state.unlocked).length;
  }

  public getUnseenCount(): number {
    const seen = new Set(this.state.seenIds);
    let count = 0;
    for (const id of Object.keys(this.state.unlocked) as AchievementId[]) {
      if (!seen.has(id)) count += 1;
    }
    return count;
  }

  public getUnlockedFrameIds(): AvatarFrameId[] {
    const unlocked = new Set<string>(Object.keys(this.state.unlocked));
    const result: AvatarFrameId[] = [];
    for (const frame of Object.values(AVATAR_FRAME_MAP)) {
      if (!frame.unlockAchievementId || unlocked.has(frame.unlockAchievementId)) {
        result.push(frame.id);
      }
    }
    return result;
  }

  public markAllSeen(): void {
    const unlockedIds = Object.keys(this.state.unlocked) as AchievementId[];
    if (unlockedIds.length === this.state.seenIds.length) {
      const seenSet = new Set(this.state.seenIds);
      if (unlockedIds.every((id) => seenSet.has(id))) return;
    }
    this.state = {
      ...this.state,
      seenIds: unlockedIds,
    };
    this.persistAndNotify();
  }

  public unlock(id: AchievementId, options?: { silent?: boolean }): boolean {
    if (!VALID_ACHIEVEMENT_IDS.has(id)) return false;
    if (this.state.unlocked[id]) return false;

    const nowIso = new Date(this.now()).toISOString();
    const nextUnlocked = { ...this.state.unlocked, [id]: nowIso };
    const nextSeen = options?.silent
      ? Array.from(new Set([...this.state.seenIds, id]))
      : [...this.state.seenIds];

    this.state = {
      ...this.state,
      unlocked: nextUnlocked,
      seenIds: nextSeen,
    };
    this.persistAndNotify();

    if (!options?.silent) {
      const def = ACHIEVEMENT_MAP[id];
      for (const listener of this.unlockListeners) {
        listener(def);
      }
    }
    return true;
  }

  /**
   * Checks all 8 cumulative achievements against PlayerStats.
   * When `silent: true` (first-time retroactive sync), marks newly credited achievements
   * as already seen and does NOT spam toasts.
   */
  public syncFromStats(
    stats: PlayerStats,
    options: { silent?: boolean; livePlaySeconds?: number } = {}
  ): AchievementId[] {
    const newlyUnlocked: AchievementId[] = [];
    const cumulativeIds: AchievementId[] = [
      'first_victory',
      'veteran_10',
      'hour_played',
      'win_streak_3',
      'boss_slayer_all',
      'ability_master_50',
      'piece_collector_50',
      'online_debut',
    ];

    const nowIso = new Date(this.now()).toISOString();
    let changed = !this.state.retroSynced;
    const nextUnlocked = { ...this.state.unlocked };
    const nextSeen = new Set<AchievementId>(this.state.seenIds);

    for (const id of cumulativeIds) {
      if (nextUnlocked[id]) continue;
      const prog = getAchievementProgress(id, stats, options.livePlaySeconds);
      if (prog && prog.current >= prog.target) {
        nextUnlocked[id] = nowIso;
        if (options.silent) {
          nextSeen.add(id);
        }
        newlyUnlocked.push(id);
        changed = true;
      }
    }

    if (!changed) return newlyUnlocked;

    this.state = {
      ...this.state,
      unlocked: nextUnlocked,
      seenIds: Array.from(nextSeen),
      retroSynced: true,
    };
    this.persistAndNotify();

    if (!options.silent) {
      for (const id of newlyUnlocked) {
        const def = ACHIEVEMENT_MAP[id];
        for (const listener of this.unlockListeners) {
          listener(def);
        }
      }
    }

    return newlyUnlocked;
  }

  public subscribe(listener: AchievementsListener): () => void {
    this.listeners.add(listener);
    return () => {
      this.listeners.delete(listener);
    };
  }

  public onUnlock(listener: UnlockToastListener): () => void {
    this.unlockListeners.add(listener);
    return () => {
      this.unlockListeners.delete(listener);
    };
  }

  private persistAndNotify(): void {
    saveAchievementsState(this.state, this.storage);
    for (const listener of this.listeners) {
      listener();
    }
  }
}

export const achievementsManager = new AchievementsManager();

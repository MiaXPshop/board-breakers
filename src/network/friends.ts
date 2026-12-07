import { StorageLike } from '../audio/audioSettings';
import { AvatarFrameId, isValidAvatarFrameId } from '../profile/avatarFrames';
import {
  PeerProfileSummary,
  PlayerAvatarConfig,
  normalizeProfileId,
  sanitizeAvatarConfig,
  sanitizeNickname,
} from '../profile/playerProfile';

export const FRIENDS_STORAGE_KEY = 'board_breakers_friends';
export const FRIENDS_SCHEMA_VERSION = 1;
export const MAX_FRIENDS_COUNT = 60;

export interface FriendEntry {
  id: string;
  nickname: string;
  avatar: PlayerAvatarConfig;
  frameId: AvatarFrameId;
  lastSeenAt: string | null;
  addedAt: string;
}

export interface FriendsPersistedState {
  version: number;
  friends: FriendEntry[];
  blockedIds: string[];
  privacyHidePresence: boolean;
}

function safeLocalStorage(): StorageLike | null {
  try {
    return typeof window !== 'undefined' ? window.localStorage : null;
  } catch {
    return null;
  }
}

function validIsoOrNull(val: unknown): string | null {
  if (typeof val !== 'string' || val.trim().length === 0) return null;
  const parsed = Date.parse(val);
  return Number.isFinite(parsed) ? new Date(parsed).toISOString() : null;
}

export function createEmptyFriendsState(): FriendsPersistedState {
  return {
    version: FRIENDS_SCHEMA_VERSION,
    friends: [],
    blockedIds: [],
    privacyHidePresence: false,
  };
}

export function loadFriendsState(storage?: StorageLike | null): FriendsPersistedState {
  const store = storage ?? safeLocalStorage();
  if (!store) return createEmptyFriendsState();
  try {
    const raw = store.getItem(FRIENDS_STORAGE_KEY);
    if (!raw) return createEmptyFriendsState();
    const parsed = JSON.parse(raw) as Record<string, unknown>;
    if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) {
      return createEmptyFriendsState();
    }

    const blockedSet = new Set<string>();
    if (Array.isArray(parsed.blockedIds)) {
      for (const item of parsed.blockedIds) {
        const norm = normalizeProfileId(item);
        if (norm) blockedSet.add(norm);
      }
    }

    const friends: FriendEntry[] = [];
    const seenIds = new Set<string>();
    if (Array.isArray(parsed.friends)) {
      for (const item of parsed.friends) {
        if (!item || typeof item !== 'object' || Array.isArray(item)) continue;
        const rec = item as Record<string, unknown>;
        const id = normalizeProfileId(rec.id);
        if (!id || seenIds.has(id) || blockedSet.has(id)) continue;
        seenIds.add(id);
        friends.push({
          id,
          nickname: sanitizeNickname(rec.nickname, id),
          avatar: sanitizeAvatarConfig(rec.avatar),
          frameId: isValidAvatarFrameId(rec.frameId) ? rec.frameId : 'default',
          lastSeenAt: validIsoOrNull(rec.lastSeenAt),
          addedAt: validIsoOrNull(rec.addedAt) ?? new Date().toISOString(),
        });
        if (friends.length >= MAX_FRIENDS_COUNT) break;
      }
    }

    return {
      version: FRIENDS_SCHEMA_VERSION,
      friends,
      blockedIds: Array.from(blockedSet),
      privacyHidePresence: Boolean(parsed.privacyHidePresence),
    };
  } catch {
    return createEmptyFriendsState();
  }
}

export function saveFriendsState(
  state: FriendsPersistedState,
  storage?: StorageLike | null
): void {
  const store = storage ?? safeLocalStorage();
  if (!store) return;
  try {
    store.setItem(
      FRIENDS_STORAGE_KEY,
      JSON.stringify({
        ...state,
        version: FRIENDS_SCHEMA_VERSION,
      })
    );
  } catch {
    // ignore storage quota errors
  }
}

type FriendsListener = (state: FriendsPersistedState) => void;

export class FriendsManager {
  private state: FriendsPersistedState;
  private listeners = new Set<FriendsListener>();
  private storage?: StorageLike | null;
  private now: () => number;

  constructor(deps: { storage?: StorageLike | null; now?: () => number } = {}) {
    this.storage = deps.storage;
    this.now = deps.now ?? (() => Date.now());
    this.state = loadFriendsState(this.storage);
  }

  public getState(): FriendsPersistedState {
    return {
      ...this.state,
      friends: this.state.friends.map((f) => ({ ...f, avatar: { ...f.avatar } })),
      blockedIds: [...this.state.blockedIds],
    };
  }

  public getFriends(): FriendEntry[] {
    return this.state.friends.map((f) => ({ ...f, avatar: { ...f.avatar } }));
  }

  public getBlockedIds(): string[] {
    return [...this.state.blockedIds];
  }

  public isPrivacyHidden(): boolean {
    return this.state.privacyHidePresence;
  }

  public isFriend(rawId: string): boolean {
    const id = normalizeProfileId(rawId);
    if (!id) return false;
    return this.state.friends.some((f) => f.id === id);
  }

  public isBlocked(rawId: string): boolean {
    const id = normalizeProfileId(rawId);
    if (!id) return false;
    return this.state.blockedIds.includes(id);
  }

  public addFriend(
    rawId: string,
    options?: {
      selfProfileId?: string;
      profileHint?: Partial<PeerProfileSummary>;
      seenNow?: boolean;
    }
  ): { ok: boolean; friend?: FriendEntry; error?: string; selfAttempt?: boolean } {
    const id = normalizeProfileId(rawId);
    if (!id) {
      return { ok: false, error: 'Некорректный ID. Пример формата: BB-7K4M9X.' };
    }
    const selfId = options?.selfProfileId ? normalizeProfileId(options.selfProfileId) : null;
    if (selfId && selfId === id) {
      return {
        ok: false,
        selfAttempt: true,
        error: 'Нельзя добавить свой собственный ID в друзья.',
      };
    }
    if (this.state.friends.some((f) => f.id === id)) {
      return { ok: false, error: 'Этот игрок уже в списке друзей.' };
    }
    if (this.state.friends.length >= MAX_FRIENDS_COUNT) {
      return { ok: false, error: `Достигнут лимит списка друзей (${MAX_FRIENDS_COUNT}).` };
    }

    const nowIso = new Date(this.now()).toISOString();
    const hint = options?.profileHint;
    const entry: FriendEntry = {
      id,
      nickname: sanitizeNickname(hint?.nickname, id),
      avatar: hint?.avatar ? sanitizeAvatarConfig(hint.avatar) : { kind: 'unit', unitId: 'superman' },
      frameId: hint?.frameId && isValidAvatarFrameId(hint.frameId) ? hint.frameId : 'default',
      lastSeenAt: options?.seenNow ? nowIso : null,
      addedAt: nowIso,
    };

    this.state = {
      ...this.state,
      friends: [entry, ...this.state.friends],
      blockedIds: this.state.blockedIds.filter((b) => b !== id),
    };
    this.persistAndNotify();
    return { ok: true, friend: entry };
  }

  public updateFriendProfile(profile: PeerProfileSummary, markSeenNow = true): boolean {
    const id = normalizeProfileId(profile.profileId);
    if (!id) return false;
    const idx = this.state.friends.findIndex((f) => f.id === id);
    if (idx < 0) return false;

    const existing = this.state.friends[idx];
    const updated: FriendEntry = {
      ...existing,
      nickname: sanitizeNickname(profile.nickname, existing.nickname),
      avatar: sanitizeAvatarConfig(profile.avatar),
      frameId: isValidAvatarFrameId(profile.frameId) ? profile.frameId : existing.frameId,
      lastSeenAt: markSeenNow ? new Date(this.now()).toISOString() : existing.lastSeenAt,
    };
    const nextFriends = [...this.state.friends];
    nextFriends[idx] = updated;
    this.state = {
      ...this.state,
      friends: nextFriends,
    };
    this.persistAndNotify();
    return true;
  }

  public removeFriend(rawId: string): boolean {
    const id = normalizeProfileId(rawId);
    if (!id) return false;
    const nextFriends = this.state.friends.filter((f) => f.id !== id);
    if (nextFriends.length === this.state.friends.length) return false;
    this.state = {
      ...this.state,
      friends: nextFriends,
    };
    this.persistAndNotify();
    return true;
  }

  public blockId(rawId: string): boolean {
    const id = normalizeProfileId(rawId);
    if (!id) return false;
    const alreadyBlocked = this.state.blockedIds.includes(id);
    const nextFriends = this.state.friends.filter((f) => f.id !== id);
    if (alreadyBlocked && nextFriends.length === this.state.friends.length) return false;
    this.state = {
      ...this.state,
      friends: nextFriends,
      blockedIds: alreadyBlocked ? this.state.blockedIds : [id, ...this.state.blockedIds],
    };
    this.persistAndNotify();
    return true;
  }

  public unblockId(rawId: string): boolean {
    const id = normalizeProfileId(rawId);
    if (!id) return false;
    const nextBlocked = this.state.blockedIds.filter((b) => b !== id);
    if (nextBlocked.length === this.state.blockedIds.length) return false;
    this.state = {
      ...this.state,
      blockedIds: nextBlocked,
    };
    this.persistAndNotify();
    return true;
  }

  public setPrivacyHidePresence(hidden: boolean): void {
    if (this.state.privacyHidePresence === hidden) return;
    this.state = {
      ...this.state,
      privacyHidePresence: hidden,
    };
    this.persistAndNotify();
  }

  public subscribe(listener: FriendsListener): () => void {
    this.listeners.add(listener);
    return () => {
      this.listeners.delete(listener);
    };
  }

  private persistAndNotify(): void {
    saveFriendsState(this.state, this.storage);
    const snapshot = this.getState();
    for (const listener of this.listeners) {
      listener(snapshot);
    }
  }
}

export const friendsManager = new FriendsManager();

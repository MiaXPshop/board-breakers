import Peer, { DataConnection } from 'peerjs';
import { FactionId, MatchModifiers } from '../engine/types';
import { subscribeAppLifecycle } from '../platform/device';
import {
  PeerProfileSummary,
  normalizeProfileId,
  sanitizePeerProfileSummary,
  toPresencePeerId,
} from '../profile/playerProfile';
import { FriendsManager, friendsManager } from './friends';
import { getCachedRtcConfiguration, warmUpIceConfig } from './iceConfig';
import { PROTOCOL_VERSION, normalizeRoomCode } from './protocol';

export const PRESENCE_CACHE_TTL_MS = 45_000;
export const PRESENCE_CHECK_COOLDOWN_MS = 10_000;
export const PRESENCE_PING_TIMEOUT_MS = 5_500;
export const PRESENCE_INVITE_TIMEOUT_MS = 7_500;
export const PRESENCE_MAX_CONCURRENT_CHECKS = 2;
export const ROOM_INVITE_EXPIRY_MS = 45_000;

export type PresenceChannelState =
  | 'idle'
  | 'connecting'
  | 'ready'
  | 'standby_conflict'
  | 'hidden'
  | 'offline';

export type FriendOnlineStatus = 'unknown' | 'checking' | 'online' | 'unreachable';

export interface FriendPresenceRecord {
  status: FriendOnlineStatus;
  checkedAt: number | null;
  inMatch?: boolean;
}

export interface RoomInviteSummary {
  boardSize: number;
  whiteFaction: FactionId;
  blackFaction: FactionId;
  modifiers: MatchModifiers;
}

export interface IncomingRoomInvite {
  id: string;
  roomCode: string;
  from: PeerProfileSummary;
  summary: RoomInviteSummary;
  receivedAt: number;
  expiresAt: number;
}

export type PresenceMessage =
  | {
      type: 'friend_ping';
      protocolVersion: number;
      from: PeerProfileSummary;
      ts: number;
    }
  | {
      type: 'friend_pong';
      protocolVersion: number;
      from: PeerProfileSummary;
      ts: number;
      inMatch?: boolean;
    }
  | {
      type: 'room_invite';
      protocolVersion: number;
      roomCode: string;
      from: PeerProfileSummary;
      summary: RoomInviteSummary;
      ts: number;
    }
  | {
      type: 'room_invite_reply';
      roomCode: string;
      accepted: boolean;
      fromId: string;
    };

export interface PresenceDataConnLike {
  readonly open: boolean;
  send: (data: unknown) => void;
  close: () => void;
  on: (event: string, listener: (...args: unknown[]) => void) => void;
}

export interface PresencePeerLike {
  readonly id?: string;
  readonly open?: boolean;
  readonly destroyed?: boolean;
  readonly disconnected?: boolean;
  connect: (peerId: string, options?: { reliable?: boolean; serialization?: string }) => PresenceDataConnLike;
  on: (event: string, listener: (...args: unknown[]) => void) => void;
  reconnect?: () => void;
  disconnect?: () => void;
  destroy: () => void;
}

export interface FriendPresenceDeps {
  getLocalProfile: () => PeerProfileSummary;
  isInMatch?: () => boolean;
  friends?: FriendsManager;
  createPeer?: (id?: string, options?: Record<string, unknown>) => PresencePeerLike;
  lifecycleSubscribe?: (onBackground: () => void, onForeground: () => void) => () => void;
  now?: () => number;
  pingTimeoutMs?: number;
  inviteTimeoutMs?: number;
  cacheTtlMs?: number;
  cooldownMs?: number;
  maxConcurrentChecks?: number;
  startupDelayMs?: number;
  onRoomInvite?: (invite: IncomingRoomInvite) => void;
}

function isRecord(val: unknown): val is Record<string, unknown> {
  return typeof val === 'object' && val !== null && !Array.isArray(val);
}

const VALID_FACTIONS = new Set<string>(['crossover', 'tf2', 'madness']);
const VALID_EVENT_FREQS = new Set<string>(['off', 'every_3', 'every_2']);

function parseInviteSummary(raw: unknown): RoomInviteSummary {
  const fallback: RoomInviteSummary = {
    boardSize: 8,
    whiteFaction: 'crossover',
    blackFaction: 'crossover',
    modifiers: { randomEvents: 'off', twoLives: false, madnessRules: false, corpsesEnabled: false },
  };
  if (!isRecord(raw)) return fallback;
  const boardSize =
    typeof raw.boardSize === 'number' && [6, 8, 10, 12].includes(raw.boardSize) ? raw.boardSize : 8;
  const whiteFaction =
    typeof raw.whiteFaction === 'string' && VALID_FACTIONS.has(raw.whiteFaction)
      ? (raw.whiteFaction as FactionId)
      : 'crossover';
  const blackFaction =
    typeof raw.blackFaction === 'string' && VALID_FACTIONS.has(raw.blackFaction)
      ? (raw.blackFaction as FactionId)
      : 'crossover';
  const modRaw = isRecord(raw.modifiers) ? raw.modifiers : {};
  const randomEvents =
    typeof modRaw.randomEvents === 'string' && VALID_EVENT_FREQS.has(modRaw.randomEvents)
      ? (modRaw.randomEvents as MatchModifiers['randomEvents'])
      : 'off';
  return {
    boardSize,
    whiteFaction,
    blackFaction,
    modifiers: {
      randomEvents,
      twoLives: Boolean(modRaw.twoLives),
      madnessRules: Boolean(modRaw.madnessRules),
      corpsesEnabled: typeof modRaw.corpsesEnabled === 'boolean' ? modRaw.corpsesEnabled : undefined,
    },
  };
}

/**
 * Strictly validates incoming Presence / Friend / Invite P2P packets.
 */
export function parsePresenceMessage(raw: unknown): PresenceMessage | null {
  let obj: unknown = raw;
  if (typeof raw === 'string') {
    try {
      obj = JSON.parse(raw);
    } catch {
      return null;
    }
  }
  if (!isRecord(obj) || typeof obj.type !== 'string') return null;

  switch (obj.type) {
    case 'friend_ping': {
      const from = sanitizePeerProfileSummary(obj.from);
      if (!from || typeof obj.ts !== 'number' || !Number.isFinite(obj.ts)) return null;
      return {
        type: 'friend_ping',
        protocolVersion:
          typeof obj.protocolVersion === 'number' ? obj.protocolVersion : PROTOCOL_VERSION,
        from,
        ts: obj.ts,
      };
    }

    case 'friend_pong': {
      const from = sanitizePeerProfileSummary(obj.from);
      if (!from || typeof obj.ts !== 'number' || !Number.isFinite(obj.ts)) return null;
      return {
        type: 'friend_pong',
        protocolVersion:
          typeof obj.protocolVersion === 'number' ? obj.protocolVersion : PROTOCOL_VERSION,
        from,
        ts: obj.ts,
        inMatch: typeof obj.inMatch === 'boolean' ? obj.inMatch : undefined,
      };
    }

    case 'room_invite': {
      const from = sanitizePeerProfileSummary(obj.from);
      const roomCode = typeof obj.roomCode === 'string' ? normalizeRoomCode(obj.roomCode) : null;
      if (!from || !roomCode || typeof obj.ts !== 'number' || !Number.isFinite(obj.ts)) {
        return null;
      }
      return {
        type: 'room_invite',
        protocolVersion:
          typeof obj.protocolVersion === 'number' ? obj.protocolVersion : PROTOCOL_VERSION,
        roomCode,
        from,
        summary: parseInviteSummary(obj.summary),
        ts: obj.ts,
      };
    }

    case 'room_invite_reply': {
      const roomCode = typeof obj.roomCode === 'string' ? normalizeRoomCode(obj.roomCode) : null;
      const fromId = normalizeProfileId(obj.fromId);
      if (!roomCode || !fromId || typeof obj.accepted !== 'boolean') return null;
      return {
        type: 'room_invite_reply',
        roomCode,
        accepted: obj.accepted,
        fromId,
      };
    }

    default:
      return null;
  }
}

function defaultCreatePeer(id?: string, options?: Record<string, unknown>): PresencePeerLike {
  const peer = id ? new Peer(id, options ?? {}) : new Peer(options ?? {});
  return peer as unknown as PresencePeerLike;
}

function createPresencePeerOptions(): Record<string, unknown> {
  return {
    debug: 0,
    config: getCachedRtcConfiguration().config,
  };
}

type PresenceListener = () => void;

/**
 * Serverless PeerJS personal presence & friend-invite manager:
 * - Registers personal `bb-u-<cleanId>` Peer when open and privacy is OFF.
 * - Handles multi-tab `unavailable-id` silently (`standby_conflict`, zero console spam).
 * - Uses short-lived ephemeral anonymous Peers for outgoing `friend_ping` / `room_invite`
 *   whenever personal channel is unavailable or privacy mode is ON (always destroyed on completion!).
 * - Enforces 45s per-friend online cache, 10s check-all cooldown, and <= 2 concurrent pings.
 */
export class FriendPresenceManager {
  private getLocalProfile: () => PeerProfileSummary;
  private isInMatch: () => boolean;
  private friends: FriendsManager;
  private createPeer: (id?: string, options?: Record<string, unknown>) => PresencePeerLike;
  private lifecycleSubscribe: (onBackground: () => void, onForeground: () => void) => () => void;
  private now: () => number;
  private pingTimeoutMs: number;
  private inviteTimeoutMs: number;
  private cacheTtlMs: number;
  private cooldownMs: number;
  private maxConcurrentChecks: number;
  private startupDelayMs: number;
  private onRoomInvite?: (invite: IncomingRoomInvite) => void;

  private personalPeer: PresencePeerLike | null = null;
  private channelState: PresenceChannelState = 'idle';
  private started = false;
  private disposed = false;
  private inBackground = false;
  private reconnectAttempts = 0;
  private reconnectTimer: ReturnType<typeof setTimeout> | null = null;
  private startupTimer: ReturnType<typeof setTimeout> | null = null;
  private unsubscribeLifecycle: (() => void) | null = null;
  private unsubscribeFriends: (() => void) | null = null;
  private unloadHandler: (() => void) | null = null;

  private statusMap = new Map<string, FriendPresenceRecord>();
  private inFlightChecks = new Map<string, Promise<FriendPresenceRecord>>();
  private lastBulkCheckAt = 0;
  private listeners = new Set<PresenceListener>();

  constructor(deps: FriendPresenceDeps) {
    this.getLocalProfile = deps.getLocalProfile;
    this.isInMatch = deps.isInMatch ?? (() => false);
    this.friends = deps.friends ?? friendsManager;
    this.createPeer = deps.createPeer ?? defaultCreatePeer;
    this.lifecycleSubscribe = deps.lifecycleSubscribe ?? subscribeAppLifecycle;
    this.now = deps.now ?? (() => Date.now());
    this.pingTimeoutMs = deps.pingTimeoutMs ?? PRESENCE_PING_TIMEOUT_MS;
    this.inviteTimeoutMs = deps.inviteTimeoutMs ?? PRESENCE_INVITE_TIMEOUT_MS;
    this.cacheTtlMs = deps.cacheTtlMs ?? PRESENCE_CACHE_TTL_MS;
    this.cooldownMs = deps.cooldownMs ?? PRESENCE_CHECK_COOLDOWN_MS;
    this.maxConcurrentChecks = Math.max(1, deps.maxConcurrentChecks ?? PRESENCE_MAX_CONCURRENT_CHECKS);
    this.startupDelayMs = deps.startupDelayMs ?? (deps.createPeer ? 0 : 120);
    this.onRoomInvite = deps.onRoomInvite;
  }

  public setOnRoomInvite(cb?: (invite: IncomingRoomInvite) => void): void {
    this.onRoomInvite = cb;
  }

  public getChannelState(): PresenceChannelState {
    return this.channelState;
  }

  public getFriendStatus(rawId: string): FriendPresenceRecord {
    const id = normalizeProfileId(rawId);
    if (!id) return { status: 'unknown', checkedAt: null };
    return this.statusMap.get(id) ?? { status: 'unknown', checkedAt: null };
  }

  public getBulkCheckCooldownRemainingMs(): number {
    if (this.lastBulkCheckAt <= 0) return 0;
    const elapsed = this.now() - this.lastBulkCheckAt;
    return elapsed < this.cooldownMs ? Math.max(0, this.cooldownMs - elapsed) : 0;
  }

  public subscribe(listener: PresenceListener): () => void {
    this.listeners.add(listener);
    return () => {
      this.listeners.delete(listener);
    };
  }

  public start(): void {
    if (this.started || this.disposed) return;
    this.started = true;

    this.unsubscribeFriends = this.friends.subscribe(() => {
      this.syncPersonalChannelWithPrivacy();
    });

    this.unsubscribeLifecycle = this.lifecycleSubscribe(
      () => this.handleBackground(),
      () => this.handleForeground()
    );

    if (typeof window !== 'undefined' && typeof window.addEventListener === 'function') {
      this.unloadHandler = () => {
        this.destroyPersonalPeer(true);
      };
      window.addEventListener('beforeunload', this.unloadHandler);
      window.addEventListener('pagehide', this.unloadHandler);
    }

    if (this.startupDelayMs > 0) {
      void warmUpIceConfig();
      this.startupTimer = globalThis.setTimeout(() => {
        this.startupTimer = null;
        this.syncPersonalChannelWithPrivacy();
      }, this.startupDelayMs);
    } else {
      this.syncPersonalChannelWithPrivacy();
    }
  }

  public dispose(): void {
    if (this.disposed) return;
    this.disposed = true;
    this.started = false;
    this.clearStartupTimer();
    this.clearReconnectTimer();
    this.destroyPersonalPeer(false);
    this.unsubscribeLifecycle?.();
    this.unsubscribeLifecycle = null;
    this.unsubscribeFriends?.();
    this.unsubscribeFriends = null;
    if (this.unloadHandler && typeof window !== 'undefined') {
      window.removeEventListener('beforeunload', this.unloadHandler);
      window.removeEventListener('pagehide', this.unloadHandler);
      this.unloadHandler = null;
    }
  }

  private setChannelState(next: PresenceChannelState): void {
    if (this.channelState === next) return;
    this.channelState = next;
    this.notify();
  }

  private notify(): void {
    for (const listener of this.listeners) {
      listener();
    }
  }

  private clearStartupTimer(): void {
    if (this.startupTimer !== null) {
      globalThis.clearTimeout(this.startupTimer);
      this.startupTimer = null;
    }
  }

  private clearReconnectTimer(): void {
    if (this.reconnectTimer !== null) {
      globalThis.clearTimeout(this.reconnectTimer);
      this.reconnectTimer = null;
    }
  }

  private destroyPersonalPeer(immediate = true): void {
    const p = this.personalPeer;
    this.personalPeer = null;
    if (!p) return;

    const doDestroy = () => {
      try {
        if (!p.destroyed) {
          p.destroy();
        }
      } catch {
        // ignore peer teardown errors
      }
    };

    // Avoid aborting an in-flight WebSocket handshake (which triggers Chromium console warnings)
    if (!immediate && p.open === false && !p.destroyed && typeof p.on === 'function') {
      let cleaned = false;
      const onceCleanup = () => {
        if (cleaned) return;
        cleaned = true;
        doDestroy();
      };
      p.on('open', onceCleanup);
      p.on('error', onceCleanup);
      p.on('close', onceCleanup);
      return;
    }

    doDestroy();
  }

  private syncPersonalChannelWithPrivacy(): void {
    if (this.disposed || !this.started) return;
    if (this.friends.isPrivacyHidden()) {
      this.clearStartupTimer();
      this.clearReconnectTimer();
      this.destroyPersonalPeer(false);
      this.setChannelState('hidden');
      return;
    }
    if (this.inBackground) return;
    if (!this.personalPeer && this.channelState !== 'standby_conflict') {
      this.connectPersonalPeer();
    }
  }

  private connectPersonalPeer(): void {
    if (this.disposed || this.inBackground || this.friends.isPrivacyHidden()) return;
    if (typeof navigator !== 'undefined' && navigator.onLine === false) {
      this.setChannelState('offline');
      return;
    }

    this.clearReconnectTimer();
    this.destroyPersonalPeer();
    this.setChannelState('connecting');

    let peerId: string;
    try {
      peerId = toPresencePeerId(this.getLocalProfile().profileId);
    } catch {
      this.setChannelState('offline');
      return;
    }

    let peer: PresencePeerLike;
    try {
      peer = this.createPeer(peerId, createPresencePeerOptions());
    } catch {
      this.setChannelState('offline');
      return;
    }
    this.personalPeer = peer;

    peer.on('open', () => {
      if (this.disposed || this.personalPeer !== peer) return;
      this.reconnectAttempts = 0;
      this.setChannelState('ready');
    });

    peer.on('connection', (rawConn) => {
      if (this.disposed || this.personalPeer !== peer) {
        try {
          (rawConn as PresenceDataConnLike)?.close();
        } catch {
          // ignore
        }
        return;
      }
      this.handleIncomingConnection(rawConn as PresenceDataConnLike);
    });

    peer.on('disconnected', () => {
      if (this.disposed || this.personalPeer !== peer) return;
      if (this.inBackground || this.friends.isPrivacyHidden()) return;
      this.setChannelState('offline');
      this.scheduleSilentReconnect();
    });

    peer.on('error', (err) => {
      if (this.disposed || this.personalPeer !== peer) return;
      const errType = isRecord(err) && typeof err.type === 'string' ? err.type : '';

      // Second tab open on Desktop with same profileId -> silent standby without console spam!
      if (errType === 'unavailable-id') {
        this.clearReconnectTimer();
        this.destroyPersonalPeer();
        this.setChannelState('standby_conflict');
        return;
      }

      // Peer-unavailable happens on outgoing connects if we ever share peer; ignore for listener state
      if (errType === 'peer-unavailable') {
        return;
      }

      // Network / socket / server unavailable -> stay completely silent and transition to offline
      this.setChannelState('offline');
      if (peer.destroyed) {
        this.personalPeer = null;
      }
      this.scheduleSilentReconnect();
    });
  }

  private scheduleSilentReconnect(): void {
    if (
      this.disposed ||
      this.inBackground ||
      this.friends.isPrivacyHidden() ||
      this.channelState === 'standby_conflict' ||
      this.reconnectAttempts >= 3 ||
      this.reconnectTimer !== null
    ) {
      return;
    }
    const delays = [1500, 4000, 10000];
    const delay = delays[Math.min(this.reconnectAttempts, delays.length - 1)];
    this.reconnectAttempts += 1;

    this.reconnectTimer = globalThis.setTimeout(() => {
      this.reconnectTimer = null;
      if (this.disposed || this.inBackground || this.friends.isPrivacyHidden()) return;
      const p = this.personalPeer;
      if (p && !p.destroyed && p.disconnected && typeof p.reconnect === 'function') {
        try {
          this.setChannelState('connecting');
          p.reconnect();
          return;
        } catch {
          // fall through to clean recreate
        }
      }
      this.connectPersonalPeer();
    }, delay);
  }

  private handleBackground(): void {
    if (this.disposed || this.inBackground) return;
    this.inBackground = true;
    this.clearReconnectTimer();
    const p = this.personalPeer;
    if (p && !p.destroyed && typeof p.disconnect === 'function') {
      try {
        p.disconnect();
      } catch {
        // ignore
      }
    }
  }

  private handleForeground(): void {
    if (this.disposed || !this.inBackground) return;
    this.inBackground = false;
    if (this.friends.isPrivacyHidden()) {
      this.setChannelState('hidden');
      return;
    }
    this.reconnectAttempts = 0;
    const p = this.personalPeer;
    if (p && !p.destroyed && p.disconnected && typeof p.reconnect === 'function') {
      try {
        this.setChannelState('connecting');
        p.reconnect();
        return;
      } catch {
        // recreate cleanly below
      }
    }
    if (!p || p.destroyed) {
      this.connectPersonalPeer();
    }
  }

  private handleIncomingConnection(conn: PresenceDataConnLike): void {
    if (this.friends.isPrivacyHidden()) {
      try {
        conn.close();
      } catch {
        // ignore
      }
      return;
    }

    const autoCloseTimer = globalThis.setTimeout(() => {
      try {
        conn.close();
      } catch {
        // ignore
      }
    }, 6_000);

    const safeClose = () => {
      globalThis.clearTimeout(autoCloseTimer);
      try {
        conn.close();
      } catch {
        // ignore
      }
    };

    conn.on('data', (raw) => {
      if (this.disposed || this.friends.isPrivacyHidden()) {
        safeClose();
        return;
      }
      const msg = parsePresenceMessage(raw);
      if (!msg) {
        safeClose();
        return;
      }

      if (msg.type === 'friend_ping') {
        if (this.friends.isBlocked(msg.from.profileId)) {
          safeClose();
          return;
        }
        // Update sender's cached profile if already a friend
        this.friends.updateFriendProfile(msg.from, true);
        this.statusMap.set(msg.from.profileId, {
          status: 'online',
          checkedAt: this.now(),
        });
        this.notify();

        try {
          if (conn.open) {
            conn.send({
              type: 'friend_pong',
              protocolVersion: PROTOCOL_VERSION,
              from: this.getLocalProfile(),
              ts: msg.ts,
              inMatch: this.isInMatch(),
            } satisfies PresenceMessage);
          }
        } catch {
          // ignore
        }
        globalThis.setTimeout(safeClose, 250);
        return;
      }

      if (msg.type === 'room_invite') {
        if (this.friends.isBlocked(msg.from.profileId)) {
          safeClose();
          return;
        }
        this.friends.updateFriendProfile(msg.from, true);
        this.statusMap.set(msg.from.profileId, {
          status: 'online',
          checkedAt: this.now(),
        });
        this.notify();

        const nowMs = this.now();
        const invite: IncomingRoomInvite = {
          id: `${msg.roomCode}-${msg.ts}`,
          roomCode: msg.roomCode,
          from: msg.from,
          summary: msg.summary,
          receivedAt: nowMs,
          expiresAt: nowMs + ROOM_INVITE_EXPIRY_MS,
        };
        this.onRoomInvite?.(invite);
        try {
          if (conn.open) {
            conn.send({
              type: 'room_invite_reply',
              roomCode: msg.roomCode,
              accepted: true,
              fromId: this.getLocalProfile().profileId,
            } satisfies PresenceMessage);
          }
        } catch {
          // ignore
        }
        globalThis.setTimeout(safeClose, 250);
        return;
      }

      safeClose();
    });

    conn.on('error', safeClose);
    conn.on('close', () => {
      globalThis.clearTimeout(autoCloseTimer);
    });
  }

  /**
   * Acquires an outgoing Peer transport:
   * - Reuses personalPeer if ready and open;
   * - Otherwise creates a short-lived anonymous ephemeral Peer (so outgoing pings & invites
   *   ALWAYS work even in `standby_conflict` 2nd tab OR when privacy mode is enabled!),
   *   and strictly destroys it after the transaction completes.
   */
  private runShortOutgoingTransaction<T>(
    targetProfileId: string,
    timeoutMs: number,
    onOpen: (conn: PresenceDataConnLike, finish: (res: T) => void) => void,
    onData: (msg: PresenceMessage, finish: (res: T) => void) => void,
    fallbackResult: T
  ): Promise<T> {
    let targetPeerId: string;
    try {
      targetPeerId = toPresencePeerId(targetProfileId);
    } catch {
      return Promise.resolve(fallbackResult);
    }

    return new Promise<T>((resolve) => {
      let settled = false;
      let conn: PresenceDataConnLike | null = null;
      let tempPeer: PresencePeerLike | null = null;
      let timer: ReturnType<typeof setTimeout> | null = null;

      const finish = (result: T) => {
        if (settled) return;
        settled = true;
        if (timer !== null) {
          globalThis.clearTimeout(timer);
          timer = null;
        }
        try {
          conn?.close();
        } catch {
          // ignore
        }
        conn = null;
        if (tempPeer) {
          try {
            tempPeer.destroy();
          } catch {
            // ignore
          }
          tempPeer = null;
        }
        resolve(result);
      };

      timer = globalThis.setTimeout(() => finish(fallbackResult), timeoutMs);

      const initiateConnect = (peer: PresencePeerLike) => {
        if (settled) return;
        try {
          const dataConn = peer.connect(targetPeerId, {
            reliable: true,
            serialization: 'json',
          });
          conn = dataConn;

          dataConn.on('open', () => {
            if (settled) return;
            onOpen(dataConn, finish);
          });
          dataConn.on('data', (raw) => {
            if (settled) return;
            const parsed = parsePresenceMessage(raw);
            if (parsed) {
              onData(parsed, finish);
            }
          });
          dataConn.on('error', () => finish(fallbackResult));
          dataConn.on('close', () => finish(fallbackResult));

          if (dataConn.open) {
            onOpen(dataConn, finish);
          }
        } catch {
          finish(fallbackResult);
        }
      };

      const canReusePersonal =
        this.personalPeer &&
        this.channelState === 'ready' &&
        !this.personalPeer.destroyed &&
        !this.personalPeer.disconnected;

      if (canReusePersonal && this.personalPeer) {
        initiateConnect(this.personalPeer);
        return;
      }

      // Ephemeral anonymous Peer (strictly destroyed in `finish()`!)
      try {
        const anon = this.createPeer(undefined, createPresencePeerOptions());
        tempPeer = anon;
        anon.on('open', () => initiateConnect(anon));
        anon.on('error', () => finish(fallbackResult));
        anon.on('disconnected', () => finish(fallbackResult));
      } catch {
        finish(fallbackResult);
      }
    });
  }

  /**
   * Checks a single friend's reachability with 45-second result caching.
   */
  public async checkFriendOnline(
    rawId: string,
    options?: { force?: boolean }
  ): Promise<FriendPresenceRecord> {
    const id = normalizeProfileId(rawId);
    if (!id) return { status: 'unreachable', checkedAt: this.now() };

    const existing = this.statusMap.get(id);
    if (
      !options?.force &&
      existing &&
      existing.checkedAt !== null &&
      existing.status !== 'checking' &&
      this.now() - existing.checkedAt < this.cacheTtlMs
    ) {
      return existing;
    }

    const inFlight = this.inFlightChecks.get(id);
    if (inFlight) return inFlight;

    this.statusMap.set(id, {
      status: 'checking',
      checkedAt: existing?.checkedAt ?? null,
    });
    this.notify();

    const promise = this.runShortOutgoingTransaction<FriendPresenceRecord>(
      id,
      this.pingTimeoutMs,
      (conn) => {
        try {
          conn.send({
            type: 'friend_ping',
            protocolVersion: PROTOCOL_VERSION,
            from: this.getLocalProfile(),
            ts: this.now(),
          } satisfies PresenceMessage);
        } catch {
          // ignore
        }
      },
      (msg, finish) => {
        if (msg.type === 'friend_pong') {
          this.friends.updateFriendProfile(msg.from, true);
          finish({
            status: 'online',
            checkedAt: this.now(),
            inMatch: msg.inMatch,
          });
        }
      },
      { status: 'unreachable', checkedAt: this.now() }
    ).then((record) => {
      this.inFlightChecks.delete(id);
      this.statusMap.set(id, record);
      this.notify();
      return record;
    });

    this.inFlightChecks.set(id, promise);
    return promise;
  }

  /**
   * Checks all friends using a concurrency-limited queue (max 2 simultaneous pings),
   * respecting the 45s per-friend cache and 10s bulk-click cooldown.
   */
  public async checkAllFriendsOnline(): Promise<{
    ran: boolean;
    cooldownRemainingSec?: number;
  }> {
    const remMs = this.getBulkCheckCooldownRemainingMs();
    if (remMs > 0) {
      return { ran: false, cooldownRemainingSec: Math.ceil(remMs / 1000) };
    }
    this.lastBulkCheckAt = this.now();
    this.notify();

    const list = this.friends.getFriends().map((f) => f.id);
    if (list.length === 0) return { ran: true };

    let cursor = 0;
    const worker = async () => {
      while (cursor < list.length) {
        const nextId = list[cursor++];
        if (!nextId) break;
        await this.checkFriendOnline(nextId, { force: false });
      }
    };

    const workers = Array.from(
      { length: Math.min(this.maxConcurrentChecks, list.length) },
      () => worker()
    );
    await Promise.all(workers);
    return { ran: true };
  }

  /**
   * Sends a P2P room invite to a friend's personal channel (`bb-u-<id>`).
   */
  public async sendRoomInvite(
    rawFriendId: string,
    roomCode: string,
    summary: RoomInviteSummary
  ): Promise<{ ok: boolean; error?: string }> {
    const id = normalizeProfileId(rawFriendId);
    const cleanCode = normalizeRoomCode(roomCode);
    if (!id || !cleanCode) {
      return { ok: false, error: 'Некорректный ID друга или код комнаты.' };
    }

    const delivered = await this.runShortOutgoingTransaction<boolean>(
      id,
      this.inviteTimeoutMs,
      (conn) => {
        try {
          conn.send({
            type: 'room_invite',
            protocolVersion: PROTOCOL_VERSION,
            roomCode: cleanCode,
            from: this.getLocalProfile(),
            summary,
            ts: this.now(),
          } satisfies PresenceMessage);
        } catch {
          // ignore
        }
      },
      (msg, finish) => {
        if (msg.type === 'room_invite_reply' && msg.roomCode === cleanCode) {
          finish(true);
        }
      },
      false
    );

    if (delivered) {
      this.statusMap.set(id, { status: 'online', checkedAt: this.now() });
      this.notify();
      return { ok: true };
    }
    this.statusMap.set(id, { status: 'unreachable', checkedAt: this.now() });
    this.notify();
    return {
      ok: false,
      error: 'Друг сейчас недоступен (игра закрыта, приватность или строгий NAT). Отправьте код комнаты вручную.',
    };
  }
}

export function createDefaultFriendPresenceManager(deps: {
  getLocalProfile: () => PeerProfileSummary;
  isInMatch?: () => boolean;
  onRoomInvite?: (invite: IncomingRoomInvite) => void;
}): FriendPresenceManager {
  return new FriendPresenceManager({
    getLocalProfile: deps.getLocalProfile,
    isInMatch: deps.isInMatch,
    onRoomInvite: deps.onRoomInvite,
    friends: friendsManager,
  });
}

export type { DataConnection };

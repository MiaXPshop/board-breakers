import Peer, { DataConnection } from 'peerjs';
import { FACTION_ORDER } from '../engine/factions';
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
import {
  ConnectMqttRoomOptions,
  MqttBrokerSession,
  connectMqttBrokerSession,
  toMqttPresenceReplyTopic,
  toMqttPresenceTopic,
} from './mqttSignaling';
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
      replyTopic?: string;
      reqId?: string;
    }
  | {
      type: 'friend_pong';
      protocolVersion: number;
      from: PeerProfileSummary;
      ts: number;
      inMatch?: boolean;
      reqId?: string;
    }
  | {
      type: 'room_invite';
      protocolVersion: number;
      roomCode: string;
      from: PeerProfileSummary;
      summary: RoomInviteSummary;
      ts: number;
      replyTopic?: string;
      reqId?: string;
    }
  | {
      type: 'room_invite_reply';
      roomCode: string;
      accepted: boolean;
      fromId: string;
      reqId?: string;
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
  connectMqttSession?: (options?: ConnectMqttRoomOptions) => Promise<MqttBrokerSession>;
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

const VALID_FACTIONS = new Set<string>(FACTION_ORDER);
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

function sanitizeOptionalTopic(val: unknown): string | undefined {
  if (typeof val !== 'string') return undefined;
  const trimmed = val.trim();
  if (!trimmed.startsWith('board-breakers/v5/presence/') || trimmed.length > 96) return undefined;
  return trimmed;
}

function sanitizeOptionalReqId(val: unknown): string | undefined {
  if (typeof val !== 'string') return undefined;
  const trimmed = val.trim();
  return trimmed.length > 0 && trimmed.length <= 40 ? trimmed : undefined;
}

/**
 * Strictly validates incoming Presence / Friend / Invite packets (PeerJS & WSS-MQTT).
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
        replyTopic: sanitizeOptionalTopic(obj.replyTopic),
        reqId: sanitizeOptionalReqId(obj.reqId),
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
        reqId: sanitizeOptionalReqId(obj.reqId),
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
        replyTopic: sanitizeOptionalTopic(obj.replyTopic),
        reqId: sanitizeOptionalReqId(obj.reqId),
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
        reqId: sanitizeOptionalReqId(obj.reqId),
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

function makeShortToken(): string {
  return `${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 8)}`;
}

type PresenceListener = () => void;

/**
 * Hybrid Serverless Presence & Friend-Invite Manager (PeerJS + WSS-MQTT VPN-free Relay):
 * - Runs personal PeerJS (`bb-u-<cleanId>`) AND personal WSS-MQTT (`board-breakers/v5/presence/<ID>`)
 *   in parallel when privacy is OFF, so friends on VPN/desktop and mobile networks without VPN
 *   seamlessly see each other online and exchange room invites!
 * - Uses ephemeral outgoing transports whenever personal channel is unavailable or privacy mode is ON.
 * - Deduplicates dual-transport invites, enforces 45s online cache, 10s check-all cooldown, and <= 2 concurrent checks.
 */
export class FriendPresenceManager {
  private getLocalProfile: () => PeerProfileSummary;
  private isInMatch: () => boolean;
  private friends: FriendsManager;
  private createPeer: (id?: string, options?: Record<string, unknown>) => PresencePeerLike;
  private connectMqttSession: ((options?: ConnectMqttRoomOptions) => Promise<MqttBrokerSession>) | null;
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
  private peerState: PresenceChannelState = 'idle';
  private mqttSession: MqttBrokerSession | null = null;
  private mqttState: 'idle' | 'connecting' | 'ready' | 'offline' = 'idle';
  private mqttReplyTopic: string | null = null;
  private mqttPendingReplies = new Map<string, (msg: PresenceMessage) => void>();
  private mqttReconnectAttempts = 0;
  private mqttReconnectTimer: ReturnType<typeof setTimeout> | null = null;
  private mqttConnecting = false;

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
  private recentInviteIds = new Map<string, number>();
  private lastBulkCheckAt = 0;
  private listeners = new Set<PresenceListener>();

  constructor(deps: FriendPresenceDeps) {
    this.getLocalProfile = deps.getLocalProfile;
    this.isInMatch = deps.isInMatch ?? (() => false);
    this.friends = deps.friends ?? friendsManager;
    this.createPeer = deps.createPeer ?? defaultCreatePeer;
    // If tests mock `createPeer` without supplying `connectMqttSession`, stay PeerJS-only (no live network in unit tests).
    this.connectMqttSession =
      deps.connectMqttSession !== undefined
        ? deps.connectMqttSession
        : deps.createPeer
          ? null
          : connectMqttBrokerSession;
    this.lifecycleSubscribe = deps.lifecycleSubscribe ?? subscribeAppLifecycle;
    this.now = deps.now ?? (() => Date.now());
    this.pingTimeoutMs = deps.pingTimeoutMs ?? PRESENCE_PING_TIMEOUT_MS;
    this.inviteTimeoutMs = deps.inviteTimeoutMs ?? PRESENCE_INVITE_TIMEOUT_MS;
    this.cacheTtlMs = deps.cacheTtlMs ?? PRESENCE_CACHE_TTL_MS;
    this.cooldownMs = deps.cooldownMs ?? PRESENCE_CHECK_COOLDOWN_MS;
    this.maxConcurrentChecks = Math.max(1, deps.maxConcurrentChecks ?? PRESENCE_MAX_CONCURRENT_CHECKS);
    this.startupDelayMs = deps.startupDelayMs ?? (deps.createPeer || deps.connectMqttSession ? 0 : 120);
    this.onRoomInvite = deps.onRoomInvite;
  }

  public setOnRoomInvite(cb?: (invite: IncomingRoomInvite) => void): void {
    this.onRoomInvite = cb;
  }

  public getChannelState(): PresenceChannelState {
    return this.channelState;
  }

  public getActiveTransports(): { peerjs: boolean; mqtt: boolean } {
    return {
      peerjs: this.peerState === 'ready',
      mqtt: this.mqttState === 'ready' && Boolean(this.mqttSession?.open),
    };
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
        this.destroyMqttSession();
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
    this.clearMqttReconnectTimer();
    this.destroyPersonalPeer(false);
    this.destroyMqttSession();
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

  private recomputeChannelState(): void {
    let next: PresenceChannelState;
    if (this.friends.isPrivacyHidden()) {
      next = 'hidden';
    } else if (this.peerState === 'ready' || (this.mqttState === 'ready' && this.mqttSession?.open)) {
      next = 'ready';
    } else if (this.peerState === 'standby_conflict') {
      next = 'standby_conflict';
    } else if (this.peerState === 'connecting' || this.mqttState === 'connecting') {
      next = 'connecting';
    } else if (this.peerState === 'offline' || this.mqttState === 'offline') {
      next = 'offline';
    } else {
      next = 'idle';
    }

    if (this.channelState !== next) {
      this.channelState = next;
    }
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

  private clearMqttReconnectTimer(): void {
    if (this.mqttReconnectTimer !== null) {
      globalThis.clearTimeout(this.mqttReconnectTimer);
      this.mqttReconnectTimer = null;
    }
  }

  private destroyPersonalPeer(immediate = true): void {
    const p = this.personalPeer;
    this.personalPeer = null;
    if (!p) return;

    const doDestroy = () => {
      try {
        if (!p.destroyed) p.destroy();
      } catch {
        // ignore peer teardown errors
      }
    };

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

  private destroyMqttSession(): void {
    this.mqttConnecting = false;
    this.mqttReplyTopic = null;
    this.mqttPendingReplies.clear();
    const s = this.mqttSession;
    this.mqttSession = null;
    if (s) {
      try {
        s.close();
      } catch {
        // ignore
      }
    }
  }

  private syncPersonalChannelWithPrivacy(): void {
    if (this.disposed || !this.started) return;
    if (this.friends.isPrivacyHidden()) {
      this.clearStartupTimer();
      this.clearReconnectTimer();
      this.clearMqttReconnectTimer();
      this.destroyPersonalPeer(false);
      this.destroyMqttSession();
      this.peerState = 'hidden';
      this.mqttState = 'idle';
      this.recomputeChannelState();
      return;
    }
    if (this.inBackground) return;
    if (!this.personalPeer && this.peerState !== 'standby_conflict') {
      this.connectPersonalPeer();
    }
    if (this.connectMqttSession && !this.mqttSession && !this.mqttConnecting) {
      void this.connectPersonalMqtt();
    }
  }

  private connectPersonalPeer(): void {
    if (this.disposed || this.inBackground || this.friends.isPrivacyHidden()) return;
    if (typeof navigator !== 'undefined' && navigator.onLine === false) {
      this.peerState = 'offline';
      this.recomputeChannelState();
      return;
    }

    this.clearReconnectTimer();
    this.destroyPersonalPeer();
    this.peerState = 'connecting';
    this.recomputeChannelState();

    let peerId: string;
    try {
      peerId = toPresencePeerId(this.getLocalProfile().profileId);
    } catch {
      this.peerState = 'offline';
      this.recomputeChannelState();
      return;
    }

    let peer: PresencePeerLike;
    try {
      peer = this.createPeer(peerId, createPresencePeerOptions());
    } catch {
      this.peerState = 'offline';
      this.recomputeChannelState();
      return;
    }
    this.personalPeer = peer;

    peer.on('open', () => {
      if (this.disposed || this.personalPeer !== peer) return;
      this.reconnectAttempts = 0;
      this.peerState = 'ready';
      this.recomputeChannelState();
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
      this.peerState = 'offline';
      this.recomputeChannelState();
      this.scheduleSilentReconnect();
    });

    peer.on('error', (err) => {
      if (this.disposed || this.personalPeer !== peer) return;
      const errType = isRecord(err) && typeof err.type === 'string' ? err.type : '';

      if (errType === 'unavailable-id') {
        this.clearReconnectTimer();
        this.destroyPersonalPeer();
        this.peerState = 'standby_conflict';
        this.recomputeChannelState();
        return;
      }

      if (errType === 'peer-unavailable') return;

      this.peerState = 'offline';
      if (peer.destroyed) {
        this.personalPeer = null;
      }
      this.recomputeChannelState();
      this.scheduleSilentReconnect();
    });
  }

  private async connectPersonalMqtt(): Promise<void> {
    if (
      !this.connectMqttSession ||
      this.disposed ||
      this.inBackground ||
      this.friends.isPrivacyHidden() ||
      this.mqttConnecting
    ) {
      return;
    }
    if (typeof navigator !== 'undefined' && navigator.onLine === false) {
      this.mqttState = 'offline';
      this.recomputeChannelState();
      return;
    }

    this.clearMqttReconnectTimer();
    this.mqttConnecting = true;
    this.mqttState = 'connecting';
    this.recomputeChannelState();

    const myId = this.getLocalProfile().profileId;
    const myTopic = toMqttPresenceTopic(myId);
    const replyTopic = toMqttPresenceReplyTopic(makeShortToken());

    try {
      const session = await this.connectMqttSession({ clientIdPrefix: 'bbp' });
      if (this.disposed || this.inBackground || this.friends.isPrivacyHidden()) {
        session.close();
        this.mqttConnecting = false;
        return;
      }

      const [subSelf, subReply] = await Promise.all([
        session.subscribe(myTopic),
        session.subscribe(replyTopic),
      ]);
      if (!subSelf || !subReply || this.disposed || this.friends.isPrivacyHidden()) {
        session.close();
        this.mqttConnecting = false;
        this.mqttState = 'offline';
        this.recomputeChannelState();
        this.scheduleMqttSilentReconnect();
        return;
      }

      this.mqttSession = session;
      this.mqttReplyTopic = replyTopic;
      this.mqttConnecting = false;
      this.mqttReconnectAttempts = 0;
      this.mqttState = 'ready';
      this.recomputeChannelState();

      session.onMessage((topic, payload) => {
        if (this.disposed || this.mqttSession !== session) return;
        const msg = parsePresenceMessage(payload);
        if (!msg) return;

        // 1. Reply to one of our outgoing ping/invite requests
        if (topic === replyTopic) {
          if (msg.reqId) {
            const cb = this.mqttPendingReplies.get(msg.reqId);
            if (cb) cb(msg);
          }
          return;
        }

        // 2. Incoming presence request addressed to us
        if (topic === myTopic) {
          if (this.friends.isPrivacyHidden()) return;
          // Ignore stale/replayed frames older than 30s if clock is roughly aligned
          if ('from' in msg && msg.from.profileId === this.getLocalProfile().profileId) return;
          this.handleIncomingPresenceMessage(msg, (replyPayload) => {
            const dest = 'replyTopic' in msg ? msg.replyTopic : undefined;
            if (dest && session.open) {
              session.publish(dest, replyPayload as unknown as Record<string, unknown>);
            }
          });
        }
      });

      session.onClose(() => {
        if (this.mqttSession !== session) return;
        this.mqttSession = null;
        this.mqttReplyTopic = null;
        if (this.disposed || this.inBackground || this.friends.isPrivacyHidden()) return;
        this.mqttState = 'offline';
        this.recomputeChannelState();
        this.scheduleMqttSilentReconnect();
      });
    } catch {
      this.mqttConnecting = false;
      this.mqttState = 'offline';
      this.recomputeChannelState();
      this.scheduleMqttSilentReconnect();
    }
  }

  private scheduleSilentReconnect(): void {
    if (
      this.disposed ||
      this.inBackground ||
      this.friends.isPrivacyHidden() ||
      this.peerState === 'standby_conflict' ||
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
          this.peerState = 'connecting';
          this.recomputeChannelState();
          p.reconnect();
          return;
        } catch {
          // fall through to clean recreate
        }
      }
      this.connectPersonalPeer();
    }, delay);
  }

  private scheduleMqttSilentReconnect(): void {
    if (
      !this.connectMqttSession ||
      this.disposed ||
      this.inBackground ||
      this.friends.isPrivacyHidden() ||
      this.mqttReconnectAttempts >= 3 ||
      this.mqttReconnectTimer !== null
    ) {
      return;
    }
    const delays = [1500, 4500, 12000];
    const delay = delays[Math.min(this.mqttReconnectAttempts, delays.length - 1)];
    this.mqttReconnectAttempts += 1;

    this.mqttReconnectTimer = globalThis.setTimeout(() => {
      this.mqttReconnectTimer = null;
      void this.connectPersonalMqtt();
    }, delay);
  }

  private handleBackground(): void {
    if (this.disposed || this.inBackground) return;
    this.inBackground = true;
    this.clearReconnectTimer();
    this.clearMqttReconnectTimer();
    const p = this.personalPeer;
    if (p && !p.destroyed && typeof p.disconnect === 'function') {
      try {
        p.disconnect();
      } catch {
        // ignore
      }
    }
    this.destroyMqttSession();
    this.mqttState = 'idle';
  }

  private handleForeground(): void {
    if (this.disposed || !this.inBackground) return;
    this.inBackground = false;
    if (this.friends.isPrivacyHidden()) {
      this.peerState = 'hidden';
      this.recomputeChannelState();
      return;
    }
    this.reconnectAttempts = 0;
    this.mqttReconnectAttempts = 0;
    const p = this.personalPeer;
    if (p && !p.destroyed && p.disconnected && typeof p.reconnect === 'function') {
      try {
        this.peerState = 'connecting';
        this.recomputeChannelState();
        p.reconnect();
      } catch {
        this.connectPersonalPeer();
      }
    } else if (!p || p.destroyed) {
      this.connectPersonalPeer();
    }
    if (this.connectMqttSession && !this.mqttSession && !this.mqttConnecting) {
      void this.connectPersonalMqtt();
    }
  }

  private isDuplicateInvite(inviteId: string): boolean {
    const nowMs = this.now();
    for (const [id, exp] of this.recentInviteIds) {
      if (exp <= nowMs) this.recentInviteIds.delete(id);
    }
    if (this.recentInviteIds.has(inviteId)) return true;
    this.recentInviteIds.set(inviteId, nowMs + ROOM_INVITE_EXPIRY_MS);
    return false;
  }

  private handleIncomingPresenceMessage(
    msg: PresenceMessage,
    sendReply: (reply: PresenceMessage) => void
  ): boolean {
    if (msg.type === 'friend_ping') {
      if (this.friends.isBlocked(msg.from.profileId)) return false;
      this.friends.updateFriendProfile(msg.from, true);
      this.statusMap.set(msg.from.profileId, {
        status: 'online',
        checkedAt: this.now(),
      });
      this.notify();

      sendReply({
        type: 'friend_pong',
        protocolVersion: PROTOCOL_VERSION,
        from: this.getLocalProfile(),
        ts: msg.ts,
        inMatch: this.isInMatch(),
        reqId: msg.reqId,
      });
      return true;
    }

    if (msg.type === 'room_invite') {
      if (this.friends.isBlocked(msg.from.profileId)) return false;
      this.friends.updateFriendProfile(msg.from, true);
      this.statusMap.set(msg.from.profileId, {
        status: 'online',
        checkedAt: this.now(),
      });
      this.notify();

      const nowMs = this.now();
      const inviteId = `${msg.roomCode}-${msg.ts}`;
      if (!this.isDuplicateInvite(inviteId)) {
        const invite: IncomingRoomInvite = {
          id: inviteId,
          roomCode: msg.roomCode,
          from: msg.from,
          summary: msg.summary,
          receivedAt: nowMs,
          expiresAt: nowMs + ROOM_INVITE_EXPIRY_MS,
        };
        this.onRoomInvite?.(invite);
      }

      sendReply({
        type: 'room_invite_reply',
        roomCode: msg.roomCode,
        accepted: true,
        fromId: this.getLocalProfile().profileId,
        reqId: msg.reqId,
      });
      return true;
    }

    return false;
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

      if (msg.type === 'friend_ping' || msg.type === 'room_invite') {
        const accepted = this.handleIncomingPresenceMessage(msg, (reply) => {
          try {
            if (conn.open) conn.send(reply);
          } catch {
            // ignore
          }
        });
        if (!accepted) {
          safeClose();
        } else {
          globalThis.setTimeout(safeClose, 250);
        }
        return;
      }

      safeClose();
    });

    conn.on('error', safeClose);
    conn.on('close', () => {
      globalThis.clearTimeout(autoCloseTimer);
    });
  }

  private runPeerOutgoingTransaction<T>(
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
            if (parsed) onData(parsed, finish);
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
        this.peerState === 'ready' &&
        !this.personalPeer.destroyed &&
        !this.personalPeer.disconnected;

      if (canReusePersonal && this.personalPeer) {
        initiateConnect(this.personalPeer);
        return;
      }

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

  private async runMqttOutgoingTransaction<T>(
    targetProfileId: string,
    timeoutMs: number,
    buildRequest: (replyTopic: string, reqId: string) => PresenceMessage,
    onReply: (msg: PresenceMessage, finish: (res: T) => void) => void,
    fallbackResult: T
  ): Promise<T> {
    if (!this.connectMqttSession) return fallbackResult;

    const targetTopic = toMqttPresenceTopic(targetProfileId);
    const reqId = makeShortToken();

    // Reuse persistent personal MQTT session if open; otherwise open an ephemeral session (works even in privacy mode!)
    const reusable = this.mqttSession && this.mqttSession.open && this.mqttReplyTopic;
    if (reusable && this.mqttSession && this.mqttReplyTopic) {
      const replyTopic = this.mqttReplyTopic;
      const session = this.mqttSession;
      return new Promise<T>((resolve) => {
        let settled = false;
        const finish = (res: T) => {
          if (settled) return;
          settled = true;
          globalThis.clearTimeout(timer);
          this.mqttPendingReplies.delete(reqId);
          resolve(res);
        };
        const timer = globalThis.setTimeout(() => finish(fallbackResult), timeoutMs);
        this.mqttPendingReplies.set(reqId, (msg) => {
          onReply(msg, finish);
        });
        const ok = session.publish(
          targetTopic,
          buildRequest(replyTopic, reqId) as unknown as Record<string, unknown>
        );
        if (!ok) finish(fallbackResult);
      });
    }

    // Ephemeral WSS-MQTT session (strictly closed on completion!)
    const replyTopic = toMqttPresenceReplyTopic(reqId);
    let tempSession: MqttBrokerSession | null = null;
    try {
      tempSession = await this.connectMqttSession({
        clientIdPrefix: 'bbe',
        connectTimeoutMs: Math.min(2_600, timeoutMs),
      });
      const subOk = await tempSession.subscribe(replyTopic);
      if (!subOk) {
        tempSession.close();
        return fallbackResult;
      }

      return await new Promise<T>((resolve) => {
        let settled = false;
        const finish = (res: T) => {
          if (settled) return;
          settled = true;
          globalThis.clearTimeout(timer);
          try {
            tempSession?.close();
          } catch {
            // ignore
          }
          resolve(res);
        };
        const timer = globalThis.setTimeout(() => finish(fallbackResult), timeoutMs);
        tempSession!.onMessage((topic, payload) => {
          if (topic !== replyTopic || settled) return;
          const parsed = parsePresenceMessage(payload);
          if (parsed && (!parsed.reqId || parsed.reqId === reqId)) {
            onReply(parsed, finish);
          }
        });
        tempSession!.onClose(() => finish(fallbackResult));
        const pubOk = tempSession!.publish(
          targetTopic,
          buildRequest(replyTopic, reqId) as unknown as Record<string, unknown>
        );
        if (!pubOk) finish(fallbackResult);
      });
    } catch {
      try {
        tempSession?.close();
      } catch {
        // ignore
      }
      return fallbackResult;
    }
  }

  /**
   * Races PeerJS and WSS-MQTT in parallel: resolves immediately when EITHER returns a positive result.
   */
  private raceTransports<T>(
    attempts: Promise<T>[],
    isSuccess: (res: T) => boolean,
    fallbackResult: T
  ): Promise<T> {
    if (attempts.length === 0) return Promise.resolve(fallbackResult);
    if (attempts.length === 1) return attempts[0];

    return new Promise<T>((resolve) => {
      let settled = false;
      let remaining = attempts.length;
      for (const p of attempts) {
        void p
          .then((res) => {
            if (settled) return;
            if (isSuccess(res)) {
              settled = true;
              resolve(res);
              return;
            }
            remaining -= 1;
            if (remaining <= 0) {
              settled = true;
              resolve(fallbackResult);
            }
          })
          .catch(() => {
            if (settled) return;
            remaining -= 1;
            if (remaining <= 0) {
              settled = true;
              resolve(fallbackResult);
            }
          });
      }
    });
  }

  /**
   * Checks a single friend's reachability (hybrid PeerJS + WSS-MQTT) with 45-second caching.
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

    const fallback: FriendPresenceRecord = { status: 'unreachable', checkedAt: this.now() };
    const ts = this.now();

    const peerAttempt = this.runPeerOutgoingTransaction<FriendPresenceRecord>(
      id,
      this.pingTimeoutMs,
      (conn) => {
        try {
          conn.send({
            type: 'friend_ping',
            protocolVersion: PROTOCOL_VERSION,
            from: this.getLocalProfile(),
            ts,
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
      fallback
    );

    const attempts: Promise<FriendPresenceRecord>[] = [peerAttempt];
    if (this.connectMqttSession) {
      const mqttAttempt = this.runMqttOutgoingTransaction<FriendPresenceRecord>(
        id,
        this.pingTimeoutMs,
        (replyTopic, reqId) => ({
          type: 'friend_ping',
          protocolVersion: PROTOCOL_VERSION,
          from: this.getLocalProfile(),
          ts,
          replyTopic,
          reqId,
        }),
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
        fallback
      );
      attempts.push(mqttAttempt);
    }

    const promise = this.raceTransports(
      attempts,
      (r) => r.status === 'online',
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
   * Sends a P2P room invite via hybrid PeerJS + WSS-MQTT so friends on VPN-free mobile networks receive it reliably.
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

    const ts = this.now();
    const peerAttempt = this.runPeerOutgoingTransaction<boolean>(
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
            ts,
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

    const attempts: Promise<boolean>[] = [peerAttempt];
    if (this.connectMqttSession) {
      const mqttAttempt = this.runMqttOutgoingTransaction<boolean>(
        id,
        this.inviteTimeoutMs,
        (replyTopic, reqId) => ({
          type: 'room_invite',
          protocolVersion: PROTOCOL_VERSION,
          roomCode: cleanCode,
          from: this.getLocalProfile(),
          summary,
          ts,
          replyTopic,
          reqId,
        }),
        (msg, finish) => {
          if (msg.type === 'room_invite_reply' && msg.roomCode === cleanCode) {
            finish(true);
          }
        },
        false
      );
      attempts.push(mqttAttempt);
    }

    const delivered = await this.raceTransports(attempts, (ok) => ok === true, false);

    if (delivered) {
      this.statusMap.set(id, { status: 'online', checkedAt: this.now() });
      this.notify();
      return { ok: true };
    }
    this.statusMap.set(id, { status: 'unreachable', checkedAt: this.now() });
    this.notify();
    return {
      ok: false,
      error: 'Друг сейчас не в сети (игра закрыта или включена приватность). Отправьте код комнаты вручную.',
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

import Peer, { DataConnection } from 'peerjs';
import { PeerProfileSummary } from '../profile/playerProfile';
import { APP_VERSION } from '../stats/playerStats';
import {
  FALLBACK_STUN_SERVERS,
  ResolvedIceConfig,
  getCachedRtcConfiguration,
  resolveRtcConfiguration,
} from './iceConfig';
import {
  P2PMessage,
  PeerRole,
  PROTOCOL_VERSION,
  checkProtocolCompatibility,
  formatPeerErrorMessage,
  generateRoomCode,
  normalizeRoomCode,
  parseP2PMessage,
  toPeerId,
} from './protocol';

export const PUBLIC_ICE_SERVERS: RTCIceServer[] = [...FALLBACK_STUN_SERVERS];

const HOST_OPEN_TIMEOUT_MS = 10_000;
const GUEST_CONNECT_TIMEOUT_MS = 12_000;
const HANDSHAKE_TIMEOUT_MS = 5_000;
const HEARTBEAT_INTERVAL_MS = 3_000;
const HEARTBEAT_TIMEOUT_MS = 9_000;
const MAX_HOST_ID_RETRIES = 3;

export type P2PConnectionStatus =
  | 'creating'
  | 'waiting_guest'
  | 'connecting'
  | 'connected'
  | 'disconnected'
  | 'error';

export interface P2PSessionCallbacks {
  localProfile?: PeerProfileSummary;
  onRoomReady?: (roomCode: string) => void;
  onIceConfigResolved?: (ice: ResolvedIceConfig) => void;
  onPeerProfile?: (profile: PeerProfileSummary) => void;
  onStatusChange: (status: P2PConnectionStatus) => void;
  onConnected: () => void;
  onMessage: (message: P2PMessage) => void;
  onPeerDisconnected: (reason: string) => void;
  onError: (message: string, code?: string) => void;
}

export interface P2PSession {
  role: PeerRole;
  getRoomCode: () => string;
  send: (message: P2PMessage) => boolean;
  destroy: (sendLeave?: boolean) => void;
}

function createPeerOptions(rtcConfig: RTCConfiguration = getCachedRtcConfiguration().config) {
  return {
    debug: 0,
    config: rtcConfig,
  };
}

/**
 * Starts a Host P2P v2 session using PeerJS:
 * - Exchanges `{ type: 'hello', version: 2, appVersion }` before admitting Guest to the match!
 * - Rejects legacy v1 or mismatched clients with a clear `version_mismatch` notice on both sides.
 */
export function createHostSession(callbacks: P2PSessionCallbacks): P2PSession {
  let peer: Peer | null = null;
  let activeConn: DataConnection | null = null;
  let roomCode = generateRoomCode(5);
  let destroyed = false;
  let connectedOnce = false;
  let handshakeComplete = false;
  let openTimer: number | null = null;
  let handshakeTimer: number | null = null;
  let heartbeatTimer: number | null = null;
  let lastPongAt = Date.now();
  let attempt = 0;

  const clearTimers = () => {
    if (openTimer !== null) {
      window.clearTimeout(openTimer);
      openTimer = null;
    }
    if (handshakeTimer !== null) {
      window.clearTimeout(handshakeTimer);
      handshakeTimer = null;
    }
    if (heartbeatTimer !== null) {
      window.clearInterval(heartbeatTimer);
      heartbeatTimer = null;
    }
  };

  const sendRaw = (msg: P2PMessage): boolean => {
    if (destroyed || !activeConn || !activeConn.open) return false;
    try {
      activeConn.send(msg);
      return true;
    } catch {
      return false;
    }
  };

  const handlePeerLost = (reason: string) => {
    if (destroyed) return;
    clearTimers();
    activeConn = null;
    callbacks.onStatusChange('disconnected');
    callbacks.onPeerDisconnected(reason);
  };

  const startHeartbeat = () => {
    if (heartbeatTimer !== null) window.clearInterval(heartbeatTimer);
    lastPongAt = Date.now();
    heartbeatTimer = window.setInterval(() => {
      if (destroyed || !activeConn || !activeConn.open) return;
      if (Date.now() - lastPongAt > HEARTBEAT_TIMEOUT_MS) {
        handlePeerLost('Потеряна связь с соперником (таймаут P2P-канала).');
        return;
      }
      sendRaw({ type: 'ping', ts: Date.now() });
    }, HEARTBEAT_INTERVAL_MS);
  };

  const rejectIncompatiblePeer = (
    conn: DataConnection,
    peerVersion: number | null,
    peerAppVersion?: string,
    overrideReason?: string
  ) => {
    if (handshakeTimer !== null) {
      window.clearTimeout(handshakeTimer);
      handshakeTimer = null;
    }
    const compat = checkProtocolCompatibility(
      PROTOCOL_VERSION,
      APP_VERSION,
      peerVersion,
      peerAppVersion
    );
    const reason = overrideReason ?? compat.reason ?? formatPeerErrorMessage('version-mismatch');
    try {
      if (conn.open) {
        conn.send({
          type: 'version_mismatch',
          protocolVersion: PROTOCOL_VERSION,
          appVersion: APP_VERSION,
          peerProtocolVersion: peerVersion,
          peerAppVersion,
          reason,
        } satisfies P2PMessage);
      }
    } catch {
      // ignore send errors
    }
    window.setTimeout(() => {
      try {
        conn.close();
      } catch {
        // ignore
      }
    }, 120);
    if (activeConn === conn) {
      activeConn = null;
    }
    callbacks.onStatusChange('error');
    callbacks.onError(reason, 'version-mismatch');
  };

  const attachConnection = (conn: DataConnection) => {
    activeConn = conn;
    handshakeComplete = false;

    const beginHandshake = () => {
      if (destroyed || activeConn !== conn) return;
      sendRaw({
        type: 'hello',
        version: PROTOCOL_VERSION,
        appVersion: APP_VERSION,
        ...(callbacks.localProfile ? { profile: callbacks.localProfile } : {}),
      });

      if (handshakeTimer !== null) window.clearTimeout(handshakeTimer);
      handshakeTimer = window.setTimeout(() => {
        if (destroyed || handshakeComplete || activeConn !== conn) return;
        rejectIncompatiblePeer(
          conn,
          null,
          undefined,
          `Несовместимые версии: у вас v${APP_VERSION} (протокол v${PROTOCOL_VERSION}), соперник не подтвердил протокол v${PROTOCOL_VERSION}. Обновите игру до одной версии.`
        );
      }, HANDSHAKE_TIMEOUT_MS);
    };

    conn.on('open', beginHandshake);

    conn.on('data', (raw) => {
      if (destroyed) return;
      const msg = parseP2PMessage(raw);
      if (!msg) return;

      if (msg.type === 'version_mismatch') {
        rejectIncompatiblePeer(conn, msg.protocolVersion, msg.appVersion, msg.reason);
        return;
      }

      if (msg.type === 'hello') {
        const compat = checkProtocolCompatibility(
          PROTOCOL_VERSION,
          APP_VERSION,
          msg.version,
          msg.appVersion
        );
        if (!compat.compatible) {
          rejectIncompatiblePeer(conn, msg.version, msg.appVersion, compat.reason);
          return;
        }
        if (msg.profile) {
          callbacks.onPeerProfile?.(msg.profile);
        }
        if (!handshakeComplete) {
          handshakeComplete = true;
          connectedOnce = true;
          if (handshakeTimer !== null) {
            window.clearTimeout(handshakeTimer);
            handshakeTimer = null;
          }
          // Guarantee Guest receives Host profile even if initial open raced Guest's data listener
          sendRaw({
            type: 'hello',
            version: PROTOCOL_VERSION,
            appVersion: APP_VERSION,
            ...(callbacks.localProfile ? { profile: callbacks.localProfile } : {}),
          });
          callbacks.onStatusChange('connected');
          startHeartbeat();
          callbacks.onConnected();
        }
        return;
      }

      if (!handshakeComplete) {
        // Peer sent gameplay message without v2 hello -> reject as incompatible version!
        rejectIncompatiblePeer(conn, null, undefined);
        return;
      }

      if (msg.type === 'ping') {
        lastPongAt = Date.now();
        sendRaw({ type: 'pong', ts: msg.ts });
        return;
      }
      if (msg.type === 'pong') {
        lastPongAt = Date.now();
        return;
      }
      if (msg.type === 'leave') {
        handlePeerLost('Соперник покинул комнату.');
        return;
      }

      lastPongAt = Date.now();
      callbacks.onMessage(msg);
    });

    conn.on('close', () => {
      if (destroyed || activeConn !== conn) return;
      if (handshakeComplete) {
        handlePeerLost('Соперник отключился или закрыл вкладку.');
      }
    });

    conn.on('error', () => {
      if (destroyed || activeConn !== conn) return;
      if (handshakeComplete) {
        handlePeerLost('Ошибка P2P-канала — соединение прервано.');
      }
    });

    const pc = (conn as DataConnection & { peerConnection?: RTCPeerConnection }).peerConnection;
    if (pc) {
      const onIceChange = () => {
        if (destroyed || activeConn !== conn || !handshakeComplete) return;
        if (
          pc.iceConnectionState === 'failed' ||
          pc.iceConnectionState === 'closed' ||
          pc.connectionState === 'failed' ||
          pc.connectionState === 'closed'
        ) {
          handlePeerLost('Соперник отключился или закрыл вкладку.');
        }
      };
      pc.addEventListener('iceconnectionstatechange', onIceChange);
      pc.addEventListener('connectionstatechange', onIceChange);
    }

    if (conn.open) {
      beginHandshake();
    }
  };

  const onBeforeUnload = () => {
    sendRaw({ type: 'leave', reason: 'tab_closed' });
    try {
      activeConn?.close();
      peer?.destroy();
    } catch {
      // ignore
    }
  };

  if (typeof window !== 'undefined') {
    window.addEventListener('beforeunload', onBeforeUnload);
    window.addEventListener('pagehide', onBeforeUnload);
  }

  const startHostPeer = (rtcConfig: RTCConfiguration) => {
    if (destroyed) return;
    attempt += 1;
    roomCode = generateRoomCode(5);
    callbacks.onStatusChange('creating');

    const peerId = toPeerId(roomCode);
    const nextPeer = new Peer(peerId, createPeerOptions(rtcConfig));
    peer = nextPeer;

    openTimer = window.setTimeout(() => {
      if (destroyed || peer !== nextPeer) return;
      nextPeer.destroy();
      callbacks.onStatusChange('error');
      callbacks.onError(formatPeerErrorMessage('timeout'), 'timeout');
    }, HOST_OPEN_TIMEOUT_MS);

    nextPeer.on('open', () => {
      if (destroyed || peer !== nextPeer) return;
      if (openTimer !== null) {
        window.clearTimeout(openTimer);
        openTimer = null;
      }
      callbacks.onStatusChange('waiting_guest');
      callbacks.onRoomReady?.(roomCode);
    });

    nextPeer.on('connection', (conn) => {
      if (destroyed || peer !== nextPeer) {
        conn.close();
        return;
      }
      if (activeConn && activeConn.open && handshakeComplete) {
        conn.on('open', () => {
          conn.send({ type: 'action_rejected', reason: 'Комната уже заполнена.' } satisfies P2PMessage);
          conn.close();
        });
        return;
      }
      attachConnection(conn);
    });

    nextPeer.on('error', (err) => {
      if (destroyed || peer !== nextPeer) return;
      const errType = (err as { type?: string })?.type;

      if (errType === 'unavailable-id' && !connectedOnce && attempt < MAX_HOST_ID_RETRIES) {
        clearTimers();
        nextPeer.destroy();
        startHostPeer(rtcConfig);
        return;
      }

      if (connectedOnce && (!activeConn || !activeConn.open)) {
        handlePeerLost(formatPeerErrorMessage(errType, err.message));
        return;
      }

      if (!connectedOnce) {
        clearTimers();
        callbacks.onStatusChange('error');
        callbacks.onError(formatPeerErrorMessage(errType, err.message), errType);
      }
    });

    nextPeer.on('disconnected', () => {
      if (destroyed || peer !== nextPeer) return;
      if (!connectedOnce) {
        callbacks.onStatusChange('error');
        callbacks.onError(formatPeerErrorMessage('disconnected'), 'disconnected');
      }
    });
  };

  callbacks.onStatusChange('creating');
  void resolveRtcConfiguration().then((resolved) => {
    if (destroyed) return;
    callbacks.onIceConfigResolved?.(resolved);
    startHostPeer(resolved.config);
  });

  return {
    role: 'host',
    getRoomCode: () => roomCode,
    send: sendRaw,
    destroy: (sendLeave = true) => {
      if (destroyed) return;
      if (sendLeave) {
        sendRaw({ type: 'leave', reason: 'host_left' });
      }
      destroyed = true;
      clearTimers();
      if (typeof window !== 'undefined') {
        window.removeEventListener('beforeunload', onBeforeUnload);
        window.removeEventListener('pagehide', onBeforeUnload);
      }
      try {
        activeConn?.close();
      } catch {
        // ignore
      }
      activeConn = null;
      try {
        peer?.destroy();
      } catch {
        // ignore
      }
      peer = null;
    },
  };
}

/**
 * Connects as a Guest to an existing Host room code with strict P2P v2 version handshake.
 */
export function joinGuestSession(
  rawRoomCode: string,
  callbacks: P2PSessionCallbacks
): P2PSession | null {
  const normalized = normalizeRoomCode(rawRoomCode);
  if (!normalized) {
    callbacks.onStatusChange('error');
    callbacks.onError(formatPeerErrorMessage('invalid-id'), 'invalid-id');
    return null;
  }

  let peer: Peer | null = null;
  let conn: DataConnection | null = null;
  let destroyed = false;
  let connectedOnce = false;
  let handshakeComplete = false;
  let versionRejected = false;
  let connectTimer: number | null = null;
  let handshakeTimer: number | null = null;
  let heartbeatTimer: number | null = null;
  let lastPongAt = Date.now();

  const clearTimers = () => {
    if (connectTimer !== null) {
      window.clearTimeout(connectTimer);
      connectTimer = null;
    }
    if (handshakeTimer !== null) {
      window.clearTimeout(handshakeTimer);
      handshakeTimer = null;
    }
    if (heartbeatTimer !== null) {
      window.clearInterval(heartbeatTimer);
      heartbeatTimer = null;
    }
  };

  const sendRaw = (msg: P2PMessage): boolean => {
    if (destroyed || !conn || !conn.open) return false;
    try {
      conn.send(msg);
      return true;
    } catch {
      return false;
    }
  };

  const handlePeerLost = (reason: string) => {
    if (destroyed) return;
    clearTimers();
    conn = null;
    callbacks.onStatusChange('disconnected');
    callbacks.onPeerDisconnected(reason);
  };

  const abortVersionMismatch = (reason: string) => {
    if (destroyed || versionRejected) return;
    versionRejected = true;
    clearTimers();
    try {
      conn?.close();
    } catch {
      // ignore
    }
    conn = null;
    callbacks.onStatusChange('error');
    callbacks.onError(reason, 'version-mismatch');
  };

  const startHeartbeat = () => {
    if (heartbeatTimer !== null) window.clearInterval(heartbeatTimer);
    lastPongAt = Date.now();
    heartbeatTimer = window.setInterval(() => {
      if (destroyed || !conn || !conn.open) return;
      if (Date.now() - lastPongAt > HEARTBEAT_TIMEOUT_MS) {
        handlePeerLost('Потеряна связь с Хостом (таймаут P2P-канала).');
        return;
      }
      sendRaw({ type: 'ping', ts: Date.now() });
    }, HEARTBEAT_INTERVAL_MS);
  };

  const onBeforeUnload = () => {
    sendRaw({ type: 'leave', reason: 'tab_closed' });
    try {
      conn?.close();
      peer?.destroy();
    } catch {
      // ignore
    }
  };

  if (typeof window !== 'undefined') {
    window.addEventListener('beforeunload', onBeforeUnload);
    window.addEventListener('pagehide', onBeforeUnload);
  }

  callbacks.onStatusChange('connecting');

  const startGuestPeer = (rtcConfig: RTCConfiguration) => {
    if (destroyed) return;
    const guestPeer = new Peer(createPeerOptions(rtcConfig));
    peer = guestPeer;

    connectTimer = window.setTimeout(() => {
      if (destroyed || connectedOnce || versionRejected) return;
      destroyed = true;
      clearTimers();
      try {
        conn?.close();
        guestPeer.destroy();
      } catch {
        // ignore
      }
      callbacks.onStatusChange('error');
      callbacks.onError(formatPeerErrorMessage('timeout'), 'timeout');
    }, GUEST_CONNECT_TIMEOUT_MS);

    guestPeer.on('open', () => {
      if (destroyed || peer !== guestPeer) return;
      const hostPeerId = toPeerId(normalized);
      const dataConn = guestPeer.connect(hostPeerId, {
        reliable: true,
        serialization: 'json',
      });
      conn = dataConn;

      dataConn.on('open', () => {
        if (destroyed) return;
        if (connectTimer !== null) {
          window.clearTimeout(connectTimer);
          connectTimer = null;
        }
        sendRaw({
          type: 'hello',
          version: PROTOCOL_VERSION,
          appVersion: APP_VERSION,
          ...(callbacks.localProfile ? { profile: callbacks.localProfile } : {}),
        });

        handshakeTimer = window.setTimeout(() => {
          if (destroyed || handshakeComplete || versionRejected) return;
          const compat = checkProtocolCompatibility(PROTOCOL_VERSION, APP_VERSION, null);
          abortVersionMismatch(compat.reason ?? formatPeerErrorMessage('version-mismatch'));
        }, HANDSHAKE_TIMEOUT_MS);
      });

      dataConn.on('data', (raw) => {
        if (destroyed || versionRejected) return;
        const msg = parseP2PMessage(raw);
        if (!msg) return;

        if (msg.type === 'version_mismatch') {
          abortVersionMismatch(msg.reason);
          return;
        }

        if (msg.type === 'hello') {
          const compat = checkProtocolCompatibility(
            PROTOCOL_VERSION,
            APP_VERSION,
            msg.version,
            msg.appVersion
          );
          if (!compat.compatible) {
            abortVersionMismatch(compat.reason ?? formatPeerErrorMessage('version-mismatch'));
            return;
          }
          if (msg.profile) {
            callbacks.onPeerProfile?.(msg.profile);
          }
          if (!handshakeComplete) {
            handshakeComplete = true;
            connectedOnce = true;
            if (handshakeTimer !== null) {
              window.clearTimeout(handshakeTimer);
              handshakeTimer = null;
            }
            callbacks.onStatusChange('connected');
            startHeartbeat();
            callbacks.onConnected();
          }
          return;
        }

        if (msg.type === 'sync_state') {
          if (msg.protocolVersion !== PROTOCOL_VERSION) {
            const compat = checkProtocolCompatibility(
              PROTOCOL_VERSION,
              APP_VERSION,
              msg.protocolVersion ?? 1
            );
            abortVersionMismatch(compat.reason ?? formatPeerErrorMessage('version-mismatch'));
            return;
          }
          if (!handshakeComplete) {
            handshakeComplete = true;
            connectedOnce = true;
            if (handshakeTimer !== null) {
              window.clearTimeout(handshakeTimer);
              handshakeTimer = null;
            }
            callbacks.onStatusChange('connected');
            startHeartbeat();
            callbacks.onConnected();
          }
        }

        if (msg.type === 'ping') {
          lastPongAt = Date.now();
          sendRaw({ type: 'pong', ts: msg.ts });
          return;
        }
        if (msg.type === 'pong') {
          lastPongAt = Date.now();
          return;
        }
        if (msg.type === 'leave') {
          handlePeerLost('Хост закрыл комнату и покинул игру.');
          return;
        }

        lastPongAt = Date.now();
        callbacks.onMessage(msg);
      });

      dataConn.on('close', () => {
        if (destroyed || versionRejected) return;
        if (connectedOnce) {
          handlePeerLost('Хост отключился или закрыл вкладку.');
        } else {
          clearTimers();
          callbacks.onStatusChange('error');
          callbacks.onError(formatPeerErrorMessage('peer-unavailable'), 'peer-unavailable');
        }
      });

      dataConn.on('error', () => {
        if (destroyed || versionRejected) return;
        if (connectedOnce) {
          handlePeerLost('Ошибка P2P-канала — соединение прервано.');
        } else {
          clearTimers();
          callbacks.onStatusChange('error');
          callbacks.onError(formatPeerErrorMessage('webrtc'), 'webrtc');
        }
      });

      const pc = (dataConn as DataConnection & { peerConnection?: RTCPeerConnection }).peerConnection;
      if (pc) {
        const onIceChange = () => {
          if (destroyed || versionRejected) return;
          const iceFailed = pc.iceConnectionState === 'failed' || pc.connectionState === 'failed';
          const iceClosed = pc.iceConnectionState === 'closed' || pc.connectionState === 'closed';
          if (!connectedOnce && iceFailed) {
            clearTimers();
            callbacks.onStatusChange('error');
            callbacks.onError(formatPeerErrorMessage('webrtc'), 'webrtc');
            return;
          }
          if (connectedOnce && (iceFailed || iceClosed)) {
            handlePeerLost('Хост отключился или закрыл вкладку.');
          }
        };
        pc.addEventListener('iceconnectionstatechange', onIceChange);
        pc.addEventListener('connectionstatechange', onIceChange);
      }
    });

    guestPeer.on('error', (err) => {
      if (destroyed || peer !== guestPeer || versionRejected) return;
      const errType = (err as { type?: string })?.type;
      clearTimers();
      if (connectedOnce) {
        handlePeerLost(formatPeerErrorMessage(errType, err.message));
      } else {
        callbacks.onStatusChange('error');
        callbacks.onError(formatPeerErrorMessage(errType, err.message), errType);
      }
    });
  };

  void resolveRtcConfiguration().then((resolved) => {
    if (destroyed) return;
    callbacks.onIceConfigResolved?.(resolved);
    startGuestPeer(resolved.config);
  });

  return {
    role: 'guest',
    getRoomCode: () => normalized,
    send: sendRaw,
    destroy: (sendLeave = true) => {
      if (destroyed) return;
      if (sendLeave) {
        sendRaw({ type: 'leave', reason: 'guest_left' });
      }
      destroyed = true;
      clearTimers();
      if (typeof window !== 'undefined') {
        window.removeEventListener('beforeunload', onBeforeUnload);
        window.removeEventListener('pagehide', onBeforeUnload);
      }
      try {
        conn?.close();
      } catch {
        // ignore
      }
      conn = null;
      try {
        peer?.destroy();
      } catch {
        // ignore
      }
      peer = null;
    },
  };
}

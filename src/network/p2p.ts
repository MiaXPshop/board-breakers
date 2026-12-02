import Peer, { DataConnection } from 'peerjs';
import {
  P2PMessage,
  PeerRole,
  PROTOCOL_VERSION,
  formatPeerErrorMessage,
  generateRoomCode,
  normalizeRoomCode,
  parseP2PMessage,
  toPeerId,
} from './protocol';

export const PUBLIC_ICE_SERVERS: RTCIceServer[] = [
  { urls: 'stun:stun.l.google.com:19302' },
  { urls: 'stun:stun1.l.google.com:19302' },
];

const HOST_OPEN_TIMEOUT_MS = 10_000;
const GUEST_CONNECT_TIMEOUT_MS = 12_000;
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
  onRoomReady?: (roomCode: string) => void;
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

function createPeerOptions() {
  return {
    debug: 0,
    config: {
      iceServers: PUBLIC_ICE_SERVERS,
    },
  };
}

/**
 * Starts a Host P2P session using PeerJS:
 * - Registers a readable 5-char room code (`bb-xxxxx` under the hood) with auto-retry on rare ID collision.
 * - Accepts 1 Guest DataConnection (rejecting extra connections while occupied).
 * - Monitors heartbeat liveness + `beforeunload` tab closure.
 */
export function createHostSession(callbacks: P2PSessionCallbacks): P2PSession {
  let peer: Peer | null = null;
  let activeConn: DataConnection | null = null;
  let roomCode = generateRoomCode(5);
  let destroyed = false;
  let connectedOnce = false;
  let openTimer: number | null = null;
  let heartbeatTimer: number | null = null;
  let lastPongAt = Date.now();
  let attempt = 0;

  const clearTimers = () => {
    if (openTimer !== null) {
      window.clearTimeout(openTimer);
      openTimer = null;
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

  const attachConnection = (conn: DataConnection) => {
    activeConn = conn;

    conn.on('open', () => {
      if (destroyed) return;
      connectedOnce = true;
      callbacks.onStatusChange('connected');
      startHeartbeat();
      callbacks.onConnected();
    });

    conn.on('data', (raw) => {
      if (destroyed) return;
      const msg = parseP2PMessage(raw);
      if (!msg) return;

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
      handlePeerLost('Соперник отключился или закрыл вкладку.');
    });

    conn.on('error', () => {
      if (destroyed || activeConn !== conn) return;
      handlePeerLost('Ошибка P2P-канала — соединение прервано.');
    });

    // Listen to underlying WebRTC ICE / connection state for faster abrupt tab-close detection
    const pc = (conn as DataConnection & { peerConnection?: RTCPeerConnection }).peerConnection;
    if (pc) {
      const onIceChange = () => {
        if (destroyed || activeConn !== conn) return;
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

    // If connection is already open when received
    if (conn.open) {
      connectedOnce = true;
      callbacks.onStatusChange('connected');
      startHeartbeat();
      callbacks.onConnected();
    }
  };

  const onBeforeUnload = () => {
    sendRaw({ type: 'leave', reason: 'tab_closed' });
    try {
      activeConn?.close();
      peer?.destroy();
    } catch {
      // ignore teardown errors during unload
    }
  };

  if (typeof window !== 'undefined') {
    window.addEventListener('beforeunload', onBeforeUnload);
    window.addEventListener('pagehide', onBeforeUnload);
  }

  const startHostPeer = () => {
    attempt += 1;
    roomCode = generateRoomCode(5);
    callbacks.onStatusChange('creating');

    const peerId = toPeerId(roomCode);
    const nextPeer = new Peer(peerId, createPeerOptions());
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
      if (activeConn && activeConn.open) {
        // Room already has a guest; reject extra visitor cleanly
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

      // Auto-retry if random 5-char code collided on public PeerJS cloud
      if (errType === 'unavailable-id' && !connectedOnce && attempt < MAX_HOST_ID_RETRIES) {
        clearTimers();
        nextPeer.destroy();
        startHostPeer();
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
      // Existing WebRTC DataChannel stays alive even if signaling drops; only report if waiting for guest
      if (!connectedOnce) {
        callbacks.onStatusChange('error');
        callbacks.onError(formatPeerErrorMessage('disconnected'), 'disconnected');
      }
    });
  };

  startHostPeer();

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
 * Connects as a Guest to an existing Host room code via PeerJS DataChannel.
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
  let connectTimer: number | null = null;
  let heartbeatTimer: number | null = null;
  let lastPongAt = Date.now();

  const clearTimers = () => {
    if (connectTimer !== null) {
      window.clearTimeout(connectTimer);
      connectTimer = null;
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
  const guestPeer = new Peer(createPeerOptions());
  peer = guestPeer;

  connectTimer = window.setTimeout(() => {
    if (destroyed || connectedOnce) return;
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
      connectedOnce = true;
      if (connectTimer !== null) {
        window.clearTimeout(connectTimer);
        connectTimer = null;
      }
      callbacks.onStatusChange('connected');
      startHeartbeat();
      sendRaw({ type: 'hello', version: PROTOCOL_VERSION });
      callbacks.onConnected();
    });

    dataConn.on('data', (raw) => {
      if (destroyed) return;
      const msg = parseP2PMessage(raw);
      if (!msg) return;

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
      if (destroyed) return;
      if (connectedOnce) {
        handlePeerLost('Хост отключился или закрыл вкладку.');
      } else {
        clearTimers();
        callbacks.onStatusChange('error');
        callbacks.onError(formatPeerErrorMessage('peer-unavailable'), 'peer-unavailable');
      }
    });

    dataConn.on('error', () => {
      if (destroyed) return;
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
        if (destroyed || !connectedOnce) return;
        if (
          pc.iceConnectionState === 'failed' ||
          pc.iceConnectionState === 'closed' ||
          pc.connectionState === 'failed' ||
          pc.connectionState === 'closed'
        ) {
          handlePeerLost('Хост отключился или закрыл вкладку.');
        }
      };
      pc.addEventListener('iceconnectionstatechange', onIceChange);
      pc.addEventListener('connectionstatechange', onIceChange);
    }
  });

  guestPeer.on('error', (err) => {
    if (destroyed || peer !== guestPeer) return;
    const errType = (err as { type?: string })?.type;
    clearTimers();
    if (connectedOnce) {
      handlePeerLost(formatPeerErrorMessage(errType, err.message));
    } else {
      callbacks.onStatusChange('error');
      callbacks.onError(formatPeerErrorMessage(errType, err.message), errType);
    }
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

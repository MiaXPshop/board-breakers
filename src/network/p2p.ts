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
  ConnectMqttRoomOptions,
  MqttSignalingHandle,
  UnifiedDataChannel,
  startMqttGuestSignaling,
  startMqttHostSignaling,
} from './mqttSignaling';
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

export const PEERJS_FAST_TIMEOUT_MS = 3_200;
const GUEST_TOTAL_CONNECT_TIMEOUT_MS = 14_000;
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

export type SignalingTransport = 'auto' | 'peerjs' | 'wss_mqtt' | 'hybrid';

export interface SignalingInfo {
  transport: SignalingTransport;
  label: string;
  brokerLabel?: string;
}

export interface P2PSessionCallbacks {
  localProfile?: PeerProfileSummary;
  onRoomReady?: (roomCode: string) => void;
  onIceConfigResolved?: (ice: ResolvedIceConfig) => void;
  onSignalingChange?: (info: SignalingInfo) => void;
  onPeerProfile?: (profile: PeerProfileSummary) => void;
  onStatusChange: (status: P2PConnectionStatus) => void;
  onConnected: () => void;
  onMessage: (message: P2PMessage) => void;
  onPeerDisconnected: (reason: string) => void;
  onError: (message: string, code?: string) => void;
}

export interface P2PSessionOptions {
  peerJsTimeoutMs?: number;
  skipPeerJs?: boolean;
  mqttOptions?: ConnectMqttRoomOptions;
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

function wrapPeerJsConnection(conn: DataConnection): UnifiedDataChannel {
  const pc = (conn as DataConnection & { peerConnection?: RTCPeerConnection }).peerConnection;
  return {
    get open() {
      return Boolean(conn.open);
    },
    transport: 'peerjs',
    peerConnection: pc,
    send: (payload) => {
      if (!conn.open) return false;
      try {
        conn.send(payload);
        return true;
      } catch {
        return false;
      }
    },
    close: () => {
      try {
        conn.close();
      } catch {
        // ignore
      }
    },
    onOpen: (cb) => {
      conn.on('open', cb);
    },
    onData: (cb) => {
      conn.on('data', cb);
    },
    onClose: (cb) => {
      conn.on('close', cb);
    },
    onError: (cb) => {
      conn.on('error', cb);
    },
  };
}

/**
 * Starts a Host P2P v5 session with dual signaling:
 * 1. Tries PeerJS (`0.peerjs.com`) with a fast 3.2s timeout.
 * 2. If PeerJS is blocked/slow (no VPN on mobile), switches silently to WSS-MQTT (`emqx -> hivemq`)
 *    and creates a standard browser `RTCPeerConnection` + `DataChannel`.
 * 3. Even if PeerJS succeeds, silently opens a background WSS-MQTT listener on the same room code
 *    so mixed pairs (Wi-Fi/VPN Host + 4G no-VPN Guest) connect seamlessly!
 */
export function createHostSession(
  callbacks: P2PSessionCallbacks,
  options: P2PSessionOptions = {}
): P2PSession {
  const peerTimeoutMs = options.peerJsTimeoutMs ?? PEERJS_FAST_TIMEOUT_MS;
  let peer: Peer | null = null;
  let mqttHandle: MqttSignalingHandle | null = null;
  let activeChannel: UnifiedDataChannel | null = null;
  let roomCode = generateRoomCode(5);
  let roomAnnounced = false;
  let destroyed = false;
  let connectedOnce = false;
  let handshakeComplete = false;
  let switchedToMqttOnly = false;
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
    if (destroyed || !activeChannel || !activeChannel.open) return false;
    return activeChannel.send(msg);
  };

  const handlePeerLost = (reason: string) => {
    if (destroyed) return;
    clearTimers();
    activeChannel = null;
    callbacks.onStatusChange('disconnected');
    callbacks.onPeerDisconnected(reason);
  };

  const startHeartbeat = () => {
    if (heartbeatTimer !== null) window.clearInterval(heartbeatTimer);
    lastPongAt = Date.now();
    heartbeatTimer = window.setInterval(() => {
      if (destroyed || !activeChannel || !activeChannel.open) return;
      if (Date.now() - lastPongAt > HEARTBEAT_TIMEOUT_MS) {
        handlePeerLost('Потеряна связь с соперником (таймаут P2P-канала).');
        return;
      }
      sendRaw({ type: 'ping', ts: Date.now() });
    }, HEARTBEAT_INTERVAL_MS);
  };

  const rejectIncompatiblePeer = (
    channel: UnifiedDataChannel,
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
      if (channel.open) {
        channel.send({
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
      channel.close();
    }, 120);
    if (activeChannel === channel) {
      activeChannel = null;
    }
    callbacks.onStatusChange('error');
    callbacks.onError(reason, 'version-mismatch');
  };

  const attachChannel = (channel: UnifiedDataChannel) => {
    if (destroyed) {
      channel.close();
      return;
    }
    if (activeChannel && activeChannel.open && handshakeComplete) {
      channel.onOpen(() => {
        channel.send({
          type: 'action_rejected',
          reason: 'Комната уже заполнена.',
        } satisfies P2PMessage);
        channel.close();
      });
      if (channel.open) {
        channel.send({
          type: 'action_rejected',
          reason: 'Комната уже заполнена.',
        } satisfies P2PMessage);
        channel.close();
      }
      return;
    }

    activeChannel = channel;
    handshakeComplete = false;

    const beginHandshake = () => {
      if (destroyed || activeChannel !== channel) return;
      sendRaw({
        type: 'hello',
        version: PROTOCOL_VERSION,
        appVersion: APP_VERSION,
        ...(callbacks.localProfile ? { profile: callbacks.localProfile } : {}),
      });

      if (handshakeTimer !== null) window.clearTimeout(handshakeTimer);
      handshakeTimer = window.setTimeout(() => {
        if (destroyed || handshakeComplete || activeChannel !== channel) return;
        rejectIncompatiblePeer(
          channel,
          null,
          undefined,
          `Несовместимые версии: у вас v${APP_VERSION} (протокол v${PROTOCOL_VERSION}), соперник не подтвердил протокол v${PROTOCOL_VERSION}. Обновите игру до одной версии.`
        );
      }, HANDSHAKE_TIMEOUT_MS);
    };

    channel.onOpen(beginHandshake);

    channel.onData((raw) => {
      if (destroyed || activeChannel !== channel) return;
      const msg = parseP2PMessage(raw);
      if (!msg) return;

      if (msg.type === 'version_mismatch') {
        rejectIncompatiblePeer(channel, msg.protocolVersion, msg.appVersion, msg.reason);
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
          rejectIncompatiblePeer(channel, msg.version, msg.appVersion, compat.reason);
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
          // Close unused signaling once DataChannel handshake is locked in
          if (channel.transport === 'peerjs') {
            mqttHandle?.destroy();
            mqttHandle = null;
          } else {
            mqttHandle?.closeSignalingOnly();
            try {
              peer?.destroy();
            } catch {
              // ignore
            }
            peer = null;
          }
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
        rejectIncompatiblePeer(channel, null, undefined);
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

    channel.onClose(() => {
      if (destroyed || activeChannel !== channel) return;
      if (handshakeComplete) {
        handlePeerLost('Соперник отключился или закрыл вкладку.');
      }
    });

    channel.onError(() => {
      if (destroyed || activeChannel !== channel) return;
      if (handshakeComplete) {
        handlePeerLost('Ошибка P2P-канала — соединение прервано.');
      }
    });

    const pc = channel.peerConnection;
    if (pc) {
      const onIceChange = () => {
        if (destroyed || activeChannel !== channel || !handshakeComplete) return;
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

    if (channel.open) {
      beginHandshake();
    }
  };

  const onBeforeUnload = () => {
    sendRaw({ type: 'leave', reason: 'tab_closed' });
    try {
      activeChannel?.close();
      mqttHandle?.destroy();
      peer?.destroy();
    } catch {
      // ignore
    }
  };

  if (typeof window !== 'undefined') {
    window.addEventListener('beforeunload', onBeforeUnload);
    window.addEventListener('pagehide', onBeforeUnload);
  }

  const startMqttFallback = (rtcConfig: RTCConfiguration, isBackgroundHybrid: boolean) => {
    if (destroyed || mqttHandle) return;
    if (!isBackgroundHybrid) {
      switchedToMqttOnly = true;
      if (openTimer !== null) {
        window.clearTimeout(openTimer);
        openTimer = null;
      }
      if (peer) {
        try {
          peer.destroy();
        } catch {
          // ignore
        }
        peer = null;
      }
    }

    void startMqttHostSignaling({
      roomCode,
      rtcConfig,
      isRoomOccupied: () => Boolean(activeChannel && activeChannel.open && handshakeComplete),
      onChannel: (ch) => {
        if (destroyed) {
          ch.close();
          return;
        }
        if (handshakeComplete) {
          ch.close();
          return;
        }
        attachChannel(ch);
      },
      options: options.mqttOptions,
    })
      .then((handle) => {
        if (destroyed || handshakeComplete) {
          handle.destroy();
          return;
        }
        mqttHandle = handle;
        if (isBackgroundHybrid && peer) {
          callbacks.onSignalingChange?.({
            transport: 'hybrid',
            label: `PeerJS + WSS Relay (${handle.broker.label})`,
            brokerLabel: handle.broker.label,
          });
        } else {
          callbacks.onSignalingChange?.({
            transport: 'wss_mqtt',
            label: `WSS Relay (${handle.broker.label}, без VPN)`,
            brokerLabel: handle.broker.label,
          });
          if (!roomAnnounced) {
            roomAnnounced = true;
            callbacks.onStatusChange('waiting_guest');
            callbacks.onRoomReady?.(roomCode);
          }
        }
      })
      .catch(() => {
        if (destroyed || isBackgroundHybrid || roomAnnounced) return;
        clearTimers();
        callbacks.onStatusChange('error');
        callbacks.onError(
          'Не удалось подключиться ни к PeerJS, ни к резервному WSS Relay. Проверьте интернет и попробуйте снова.',
          'network'
        );
      });
  };

  const startHostPeer = (rtcConfig: RTCConfiguration) => {
    if (destroyed) return;
    if (options.skipPeerJs) {
      startMqttFallback(rtcConfig, false);
      return;
    }

    attempt += 1;
    if (attempt > 1) {
      roomCode = generateRoomCode(5);
    }
    callbacks.onStatusChange('creating');

    const peerId = toPeerId(roomCode);
    let nextPeer: Peer;
    try {
      nextPeer = new Peer(peerId, createPeerOptions(rtcConfig));
    } catch {
      startMqttFallback(rtcConfig, false);
      return;
    }
    peer = nextPeer;

    openTimer = window.setTimeout(() => {
      if (destroyed || peer !== nextPeer || roomAnnounced || switchedToMqttOnly) return;
      // Silent automatic fallback to WSS-MQTT when 0.peerjs.com is slow/blocked without VPN!
      startMqttFallback(rtcConfig, false);
    }, peerTimeoutMs);

    nextPeer.on('open', () => {
      if (destroyed || peer !== nextPeer || switchedToMqttOnly) return;
      if (openTimer !== null) {
        window.clearTimeout(openTimer);
        openTimer = null;
      }
      callbacks.onSignalingChange?.({
        transport: 'peerjs',
        label: 'PeerJS',
      });
      if (!roomAnnounced) {
        roomAnnounced = true;
        callbacks.onStatusChange('waiting_guest');
        callbacks.onRoomReady?.(roomCode);
      }
      // Also attach silent background WSS-MQTT listener for mixed networks (VPN/Wi-Fi + 4G no-VPN)
      startMqttFallback(rtcConfig, true);
    });

    nextPeer.on('connection', (conn) => {
      if (destroyed || peer !== nextPeer) {
        conn.close();
        return;
      }
      attachChannel(wrapPeerJsConnection(conn));
    });

    nextPeer.on('error', (err) => {
      if (destroyed || peer !== nextPeer || switchedToMqttOnly) return;
      const errType = (err as { type?: string })?.type;

      if (errType === 'unavailable-id' && !connectedOnce && !roomAnnounced && attempt < MAX_HOST_ID_RETRIES) {
        clearTimers();
        nextPeer.destroy();
        startHostPeer(rtcConfig);
        return;
      }

      if (!connectedOnce && !roomAnnounced) {
        // Silent automatic fallback to WSS-MQTT instead of failing on blocked PeerJS!
        startMqttFallback(rtcConfig, false);
        return;
      }

      if (connectedOnce && (!activeChannel || !activeChannel.open)) {
        handlePeerLost(formatPeerErrorMessage(errType, err.message));
      }
    });

    nextPeer.on('disconnected', () => {
      if (destroyed || peer !== nextPeer || switchedToMqttOnly) return;
      if (!connectedOnce && !roomAnnounced) {
        startMqttFallback(rtcConfig, false);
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
        activeChannel?.close();
      } catch {
        // ignore
      }
      activeChannel = null;
      try {
        mqttHandle?.destroy();
      } catch {
        // ignore
      }
      mqttHandle = null;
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
 * Connects as a Guest to an existing Host room code with dual signaling (PeerJS 3.2s -> WSS-MQTT fallback)
 * and strict P2P v5 version handshake.
 */
export function joinGuestSession(
  rawRoomCode: string,
  callbacks: P2PSessionCallbacks,
  options: P2PSessionOptions = {}
): P2PSession | null {
  const normalized = normalizeRoomCode(rawRoomCode);
  if (!normalized) {
    callbacks.onStatusChange('error');
    callbacks.onError(formatPeerErrorMessage('invalid-id'), 'invalid-id');
    return null;
  }

  const peerTimeoutMs = options.peerJsTimeoutMs ?? PEERJS_FAST_TIMEOUT_MS;
  let peer: Peer | null = null;
  let mqttHandle: MqttSignalingHandle | null = null;
  let activeChannel: UnifiedDataChannel | null = null;
  let destroyed = false;
  let connectedOnce = false;
  let handshakeComplete = false;
  let versionRejected = false;
  let fellBackToMqtt = false;
  let peerFastTimer: number | null = null;
  let totalConnectTimer: number | null = null;
  let handshakeTimer: number | null = null;
  let heartbeatTimer: number | null = null;
  let lastPongAt = Date.now();

  const clearTimers = () => {
    if (peerFastTimer !== null) {
      window.clearTimeout(peerFastTimer);
      peerFastTimer = null;
    }
    if (totalConnectTimer !== null) {
      window.clearTimeout(totalConnectTimer);
      totalConnectTimer = null;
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
    if (destroyed || !activeChannel || !activeChannel.open) return false;
    return activeChannel.send(msg);
  };

  const handlePeerLost = (reason: string) => {
    if (destroyed) return;
    clearTimers();
    activeChannel = null;
    callbacks.onStatusChange('disconnected');
    callbacks.onPeerDisconnected(reason);
  };

  const abortVersionMismatch = (reason: string) => {
    if (destroyed || versionRejected) return;
    versionRejected = true;
    clearTimers();
    try {
      activeChannel?.close();
    } catch {
      // ignore
    }
    activeChannel = null;
    callbacks.onStatusChange('error');
    callbacks.onError(reason, 'version-mismatch');
  };

  const startHeartbeat = () => {
    if (heartbeatTimer !== null) window.clearInterval(heartbeatTimer);
    lastPongAt = Date.now();
    heartbeatTimer = window.setInterval(() => {
      if (destroyed || !activeChannel || !activeChannel.open) return;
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
      activeChannel?.close();
      mqttHandle?.destroy();
      peer?.destroy();
    } catch {
      // ignore
    }
  };

  if (typeof window !== 'undefined') {
    window.addEventListener('beforeunload', onBeforeUnload);
    window.addEventListener('pagehide', onBeforeUnload);
  }

  const attachGuestChannel = (channel: UnifiedDataChannel) => {
    if (destroyed || versionRejected) {
      channel.close();
      return;
    }
    activeChannel = channel;

    const handleChannelOpen = () => {
      if (destroyed || activeChannel !== channel || versionRejected) return;
      if (peerFastTimer !== null) {
        window.clearTimeout(peerFastTimer);
        peerFastTimer = null;
      }
      if (totalConnectTimer !== null) {
        window.clearTimeout(totalConnectTimer);
        totalConnectTimer = null;
      }

      sendRaw({
        type: 'hello',
        version: PROTOCOL_VERSION,
        appVersion: APP_VERSION,
        ...(callbacks.localProfile ? { profile: callbacks.localProfile } : {}),
      });

      if (handshakeTimer !== null) window.clearTimeout(handshakeTimer);
      handshakeTimer = window.setTimeout(() => {
        if (destroyed || handshakeComplete || versionRejected || activeChannel !== channel) return;
        const compat = checkProtocolCompatibility(PROTOCOL_VERSION, APP_VERSION, null);
        abortVersionMismatch(compat.reason ?? formatPeerErrorMessage('version-mismatch'));
      }, HANDSHAKE_TIMEOUT_MS);
    };

    channel.onOpen(handleChannelOpen);

    channel.onData((raw) => {
      if (destroyed || versionRejected || activeChannel !== channel) return;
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
          if (channel.transport === 'wss_mqtt') {
            mqttHandle?.closeSignalingOnly();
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
          if (channel.transport === 'wss_mqtt') {
            mqttHandle?.closeSignalingOnly();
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

    channel.onClose(() => {
      if (destroyed || versionRejected || activeChannel !== channel) return;
      if (connectedOnce) {
        handlePeerLost('Хост отключился или закрыл вкладку.');
      } else if (channel.transport === 'wss_mqtt') {
        clearTimers();
        callbacks.onStatusChange('error');
        callbacks.onError(formatPeerErrorMessage('peer-unavailable'), 'peer-unavailable');
      }
    });

    channel.onError(() => {
      if (destroyed || versionRejected || activeChannel !== channel) return;
      if (connectedOnce) {
        handlePeerLost('Ошибка P2P-канала — соединение прервано.');
      } else if (channel.transport === 'wss_mqtt') {
        clearTimers();
        callbacks.onStatusChange('error');
        callbacks.onError(formatPeerErrorMessage('webrtc'), 'webrtc');
      }
    });

    const pc = channel.peerConnection;
    if (pc) {
      const onIceChange = () => {
        if (destroyed || versionRejected || activeChannel !== channel) return;
        const iceFailed = pc.iceConnectionState === 'failed' || pc.connectionState === 'failed';
        const iceClosed = pc.iceConnectionState === 'closed' || pc.connectionState === 'closed';
        if (!connectedOnce && iceFailed && channel.transport === 'wss_mqtt') {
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

    if (channel.open) {
      handleChannelOpen();
    }
  };

  callbacks.onStatusChange('connecting');

  const switchGuestToMqtt = (rtcConfig: RTCConfiguration) => {
    if (destroyed || connectedOnce || versionRejected || fellBackToMqtt) return;
    fellBackToMqtt = true;
    if (peerFastTimer !== null) {
      window.clearTimeout(peerFastTimer);
      peerFastTimer = null;
    }
    if (activeChannel && activeChannel.transport === 'peerjs') {
      activeChannel.close();
      activeChannel = null;
    }
    if (peer) {
      try {
        peer.destroy();
      } catch {
        // ignore
      }
      peer = null;
    }

    void startMqttGuestSignaling({
      roomCode: normalized,
      rtcConfig,
      onChannel: (ch) => {
        if (destroyed || connectedOnce) {
          ch.close();
          return;
        }
        attachGuestChannel(ch);
      },
      onRoomFull: () => {
        if (destroyed) return;
        clearTimers();
        mqttHandle?.destroy();
        mqttHandle = null;
        callbacks.onStatusChange('error');
        callbacks.onError('Комната уже заполнена.', 'room-full');
      },
      options: options.mqttOptions,
    })
      .then((handle) => {
        if (destroyed || connectedOnce) {
          handle.destroy();
          return;
        }
        mqttHandle = handle;
        callbacks.onSignalingChange?.({
          transport: 'wss_mqtt',
          label: `WSS Relay (${handle.broker.label}, без VPN)`,
          brokerLabel: handle.broker.label,
        });
      })
      .catch(() => {
        if (destroyed || connectedOnce || versionRejected) return;
        clearTimers();
        callbacks.onStatusChange('error');
        callbacks.onError(
          'Не удалось подключиться к комнате ни через PeerJS, ни через резервный WSS Relay. Проверьте код и интернет.',
          'network'
        );
      });
  };

  const startGuestPeer = (rtcConfig: RTCConfiguration) => {
    if (destroyed) return;

    totalConnectTimer = window.setTimeout(() => {
      if (destroyed || connectedOnce || versionRejected) return;
      destroyed = true;
      clearTimers();
      try {
        activeChannel?.close();
        mqttHandle?.destroy();
        peer?.destroy();
      } catch {
        // ignore
      }
      callbacks.onStatusChange('error');
      callbacks.onError(formatPeerErrorMessage('timeout'), 'timeout');
    }, GUEST_TOTAL_CONNECT_TIMEOUT_MS);

    if (options.skipPeerJs) {
      switchGuestToMqtt(rtcConfig);
      return;
    }

    let guestPeer: Peer;
    try {
      guestPeer = new Peer(createPeerOptions(rtcConfig));
    } catch {
      switchGuestToMqtt(rtcConfig);
      return;
    }
    peer = guestPeer;

    // Fast 3.2s fallback timer covering both PeerJS open AND host connect!
    peerFastTimer = window.setTimeout(() => {
      if (destroyed || connectedOnce || versionRejected || fellBackToMqtt) return;
      if (activeChannel?.open) return;
      switchGuestToMqtt(rtcConfig);
    }, peerTimeoutMs);

    guestPeer.on('open', () => {
      if (destroyed || peer !== guestPeer || fellBackToMqtt) return;
      callbacks.onSignalingChange?.({
        transport: 'peerjs',
        label: 'PeerJS',
      });
      const hostPeerId = toPeerId(normalized);
      const dataConn = guestPeer.connect(hostPeerId, {
        reliable: true,
        serialization: 'json',
      });
      attachGuestChannel(wrapPeerJsConnection(dataConn));
    });

    guestPeer.on('error', (err) => {
      if (destroyed || peer !== guestPeer || versionRejected || fellBackToMqtt) return;
      const errType = (err as { type?: string })?.type;
      if (!connectedOnce) {
        // Silent automatic fallback to WSS-MQTT (covers blocked PeerJS OR host listening on WSS-MQTT!)
        switchGuestToMqtt(rtcConfig);
        return;
      }
      clearTimers();
      handlePeerLost(formatPeerErrorMessage(errType, err.message));
    });

    guestPeer.on('disconnected', () => {
      if (destroyed || peer !== guestPeer || versionRejected || fellBackToMqtt) return;
      if (!connectedOnce) {
        switchGuestToMqtt(rtcConfig);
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
        activeChannel?.close();
      } catch {
        // ignore
      }
      activeChannel = null;
      try {
        mqttHandle?.destroy();
      } catch {
        // ignore
      }
      mqttHandle = null;
      try {
        peer?.destroy();
      } catch {
        // ignore
      }
      peer = null;
    },
  };
}

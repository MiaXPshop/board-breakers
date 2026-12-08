/**
 * Zero-dependency browser MQTT 3.1.1 over WSS signaling transport for WebRTC DataChannels.
 *
 * Implements OASIS MQTT v3.1.1 (§3.1 CONNECT, §3.2 CONNACK, §3.3 PUBLISH QoS 0,
 * §3.8 SUBSCRIBE, §3.9 SUBACK, §3.12 PINGREQ, §3.13 PINGRESP, §3.14 DISCONNECT,
 * §6.0 WebSocket binary transport with subprotocol 'mqtt' and stream reassembly).
 *
 * Used as an automatic VPN-free fallback (and parallel Host listener for mixed networks)
 * when `0.peerjs.com` is blocked or slow on mobile networks without VPN.
 */

export interface MqttBrokerSpec {
  url: string;
  label: string;
}

export const DEFAULT_MQTT_BROKERS: readonly MqttBrokerSpec[] = [
  { url: 'wss://broker.emqx.io:8084/mqtt', label: 'EMQX WSS' },
  { url: 'wss://broker.hivemq.com:8884/mqtt', label: 'HiveMQ WSS' },
];

export const MQTT_TOPIC_PREFIX = 'board-breakers/v5/room';
export const MQTT_PRESENCE_TOPIC_PREFIX = 'board-breakers/v5/presence';
export const MQTT_BROKER_CONNECT_TIMEOUT_MS = 2_800;
export const MQTT_KEEPALIVE_SEC = 25;
export const MQTT_PING_INTERVAL_MS = 18_000;
export const MQTT_GUEST_JOIN_RETRY_MS = 1_200;

const utf8Encoder = new TextEncoder();
const utf8Decoder = new TextDecoder();

export function toMqttRoomTopic(roomCode: string): string {
  return `${MQTT_TOPIC_PREFIX}/${roomCode.trim().toUpperCase()}`;
}

export function toMqttPresenceTopic(profileId: string): string {
  const clean = profileId.trim().toUpperCase().replace(/[^A-Z0-9-]/g, '');
  return `${MQTT_PRESENCE_TOPIC_PREFIX}/${clean}`;
}

export function toMqttPresenceReplyTopic(token: string): string {
  const clean = token.trim().replace(/[^a-zA-Z0-9_-]/g, '');
  return `${MQTT_PRESENCE_TOPIC_PREFIX}/reply/${clean}`;
}

export function encodeRemainingLength(length: number): number[] {
  const bytes: number[] = [];
  let x = Math.max(0, Math.floor(length));
  do {
    let encodedByte = x % 128;
    x = Math.floor(x / 128);
    if (x > 0) {
      encodedByte |= 128;
    }
    bytes.push(encodedByte);
  } while (x > 0);
  return bytes;
}

function encodeUtf8Field(str: string): Uint8Array {
  const payload = utf8Encoder.encode(str);
  const out = new Uint8Array(2 + payload.length);
  out[0] = (payload.length >> 8) & 0xff;
  out[1] = payload.length & 0xff;
  out.set(payload, 2);
  return out;
}

function concatBytes(parts: readonly Uint8Array[]): Uint8Array {
  let total = 0;
  for (const p of parts) total += p.length;
  const out = new Uint8Array(total);
  let offset = 0;
  for (const p of parts) {
    out.set(p, offset);
    offset += p.length;
  }
  return out;
}

export function encodeMqttConnect(
  clientId: string,
  keepAliveSec: number = MQTT_KEEPALIVE_SEC
): Uint8Array {
  const protocolName = encodeUtf8Field('MQTT');
  const variableHeader = new Uint8Array(protocolName.length + 4);
  variableHeader.set(protocolName, 0);
  variableHeader[protocolName.length] = 0x04; // Protocol Level 4 (MQTT 3.1.1)
  variableHeader[protocolName.length + 1] = 0x02; // Connect Flags: Clean Session = 1
  variableHeader[protocolName.length + 2] = (keepAliveSec >> 8) & 0xff;
  variableHeader[protocolName.length + 3] = keepAliveSec & 0xff;

  const clientIdField = encodeUtf8Field(clientId);
  const remaining = encodeRemainingLength(variableHeader.length + clientIdField.length);
  const fixedHeader = new Uint8Array([0x10, ...remaining]);
  return concatBytes([fixedHeader, variableHeader, clientIdField]);
}

export function encodeMqttSubscribe(packetId: number, topicFilter: string): Uint8Array {
  const safeId = (packetId & 0xffff) || 1;
  const varHeader = new Uint8Array([(safeId >> 8) & 0xff, safeId & 0xff]);
  const topicField = encodeUtf8Field(topicFilter);
  const qosByte = new Uint8Array([0x00]); // Requested QoS 0
  const remaining = encodeRemainingLength(varHeader.length + topicField.length + qosByte.length);
  // Fixed header for SUBSCRIBE MUST have reserved bits 0010 -> 0x82
  const fixedHeader = new Uint8Array([0x82, ...remaining]);
  return concatBytes([fixedHeader, varHeader, topicField, qosByte]);
}

export function encodeMqttPublish(topic: string, payloadText: string): Uint8Array {
  const topicField = encodeUtf8Field(topic);
  const payloadBytes = utf8Encoder.encode(payloadText);
  const remaining = encodeRemainingLength(topicField.length + payloadBytes.length);
  // PUBLISH QoS 0, DUP 0, RETAIN 0 -> 0x30 (no Packet Identifier for QoS 0)
  const fixedHeader = new Uint8Array([0x30, ...remaining]);
  return concatBytes([fixedHeader, topicField, payloadBytes]);
}

export function encodeMqttPingReq(): Uint8Array {
  return new Uint8Array([0xc0, 0x00]);
}

export function encodeMqttDisconnect(): Uint8Array {
  return new Uint8Array([0xe0, 0x00]);
}

export type DecodedMqttPacket =
  | { type: 'connack'; returnCode: number }
  | { type: 'suback'; packetId: number }
  | { type: 'publish'; topic: string; payload: string }
  | { type: 'pingresp' }
  | { type: 'other'; packetType: number };

/**
 * Decodes zero or more complete MQTT 3.1.1 packets from a streaming byte buffer
 * (handles multi-packet frames and partial frames per MQTT-6.0.0-2).
 */
export function decodeMqttPackets(buffer: Uint8Array): {
  packets: DecodedMqttPacket[];
  remainder: Uint8Array;
} {
  const packets: DecodedMqttPacket[] = [];
  let offset = 0;

  while (offset < buffer.length) {
    if (offset + 2 > buffer.length) break;

    const firstByte = buffer[offset];
    const packetType = (firstByte >> 4) & 0x0f;
    const qos = (firstByte >> 1) & 0x03;

    // Decode variable Remaining Length (1..4 bytes)
    let multiplier = 1;
    let remainingLength = 0;
    let lenBytes = 0;
    let completeHeader = false;
    while (offset + 1 + lenBytes < buffer.length && lenBytes < 4) {
      const encodedByte = buffer[offset + 1 + lenBytes];
      remainingLength += (encodedByte & 127) * multiplier;
      lenBytes += 1;
      if ((encodedByte & 128) === 0) {
        completeHeader = true;
        break;
      }
      multiplier *= 128;
    }

    if (!completeHeader) break;
    const totalLength = 1 + lenBytes + remainingLength;
    if (offset + totalLength > buffer.length) break;

    const bodyStart = offset + 1 + lenBytes;
    const bodyEnd = offset + totalLength;

    if (packetType === 2 && remainingLength >= 2) {
      // CONNACK
      packets.push({ type: 'connack', returnCode: buffer[bodyStart + 1] });
    } else if (packetType === 9 && remainingLength >= 2) {
      // SUBACK
      const packetId = (buffer[bodyStart] << 8) | buffer[bodyStart + 1];
      packets.push({ type: 'suback', packetId });
    } else if (packetType === 13) {
      // PINGRESP
      packets.push({ type: 'pingresp' });
    } else if (packetType === 3 && remainingLength >= 2) {
      // PUBLISH
      const topicLen = (buffer[bodyStart] << 8) | buffer[bodyStart + 1];
      const topicStart = bodyStart + 2;
      const topicEnd = topicStart + topicLen;
      if (topicEnd <= bodyEnd) {
        const topic = utf8Decoder.decode(buffer.subarray(topicStart, topicEnd));
        const payloadStart = qos > 0 ? topicEnd + 2 : topicEnd;
        const payload =
          payloadStart <= bodyEnd
            ? utf8Decoder.decode(buffer.subarray(payloadStart, bodyEnd))
            : '';
        packets.push({ type: 'publish', topic, payload });
      }
    } else {
      packets.push({ type: 'other', packetType });
    }

    offset = bodyEnd;
  }

  return {
    packets,
    remainder: offset < buffer.length ? buffer.slice(offset) : new Uint8Array(0),
  };
}

export interface WebSocketLike {
  binaryType: string;
  readonly readyState: number;
  send: (data: Uint8Array | ArrayBuffer) => void;
  close: () => void;
  onopen: ((ev?: unknown) => void) | null;
  onmessage: ((ev: { data: unknown }) => void) | null;
  onerror: ((ev?: unknown) => void) | null;
  onclose: ((ev?: unknown) => void) | null;
}

export type WebSocketFactory = (url: string, protocols: string[]) => WebSocketLike;

export interface MqttRoomConnection {
  broker: MqttBrokerSpec;
  topic: string;
  publish: (payloadObj: Record<string, unknown>) => boolean;
  onMessage: (listener: (payloadObj: Record<string, unknown>) => void) => () => void;
  onClose: (listener: () => void) => () => void;
  close: () => void;
}

export interface ConnectMqttRoomOptions {
  brokers?: readonly MqttBrokerSpec[];
  connectTimeoutMs?: number;
  webSocketFactory?: WebSocketFactory;
  clientIdPrefix?: string;
}

function defaultWebSocketFactory(url: string, protocols: string[]): WebSocketLike {
  return new WebSocket(url, protocols) as unknown as WebSocketLike;
}

function makeClientId(prefix = 'bb'): string {
  const rand = Math.random().toString(36).slice(2, 10);
  const ts = Date.now().toString(36).slice(-4);
  return `${prefix}_${ts}_${rand}`.slice(0, 23);
}

function connectSingleBroker(
  broker: MqttBrokerSpec,
  topic: string,
  timeoutMs: number,
  wsFactory: WebSocketFactory,
  clientIdPrefix?: string
): Promise<MqttRoomConnection> {
  return new Promise((resolve, reject) => {
    let ws: WebSocketLike | null = null;
    let settled = false;
    let closed = false;
    let readBuffer: Uint8Array = new Uint8Array(0);
    let pingTimer: ReturnType<typeof globalThis.setInterval> | null = null;
    const msgListeners = new Set<(payload: Record<string, unknown>) => void>();
    const closeListeners = new Set<() => void>();

    const cleanupSocket = (sendDisconnect: boolean) => {
      if (closed) return;
      closed = true;
      if (pingTimer !== null) {
        globalThis.clearInterval(pingTimer);
        pingTimer = null;
      }
      if (ws) {
        try {
          if (sendDisconnect && ws.readyState === 1) {
            ws.send(encodeMqttDisconnect());
          }
        } catch {
          // ignore
        }
        try {
          ws.onopen = null;
          ws.onmessage = null;
          ws.onerror = null;
          ws.onclose = null;
          ws.close();
        } catch {
          // ignore
        }
        ws = null;
      }
      for (const fn of closeListeners) {
        try {
          fn();
        } catch {
          // ignore
        }
      }
    };

    const timer = globalThis.setTimeout(() => {
      if (settled) return;
      settled = true;
      cleanupSocket(false);
      reject(new Error(`MQTT broker timeout: ${broker.url}`));
    }, timeoutMs);

    const failInit = (reason: string) => {
      if (settled) return;
      settled = true;
      globalThis.clearTimeout(timer);
      cleanupSocket(false);
      reject(new Error(reason));
    };

    try {
      ws = wsFactory(broker.url, ['mqtt']);
      ws.binaryType = 'arraybuffer';
    } catch {
      failInit('WebSocket constructor failed');
      return;
    }

    const handleBytes = (chunk: Uint8Array) => {
      if (closed) return;
      readBuffer = readBuffer.length > 0 ? concatBytes([readBuffer, chunk]) : chunk;
      const decoded = decodeMqttPackets(readBuffer);
      readBuffer = decoded.remainder;

      for (const pkt of decoded.packets) {
        if (pkt.type === 'connack') {
          if (pkt.returnCode !== 0) {
            failInit(`MQTT CONNACK rejected: ${pkt.returnCode}`);
            return;
          }
          try {
            ws?.send(encodeMqttSubscribe(1, topic));
          } catch {
            failInit('MQTT SUBSCRIBE send failed');
            return;
          }
        } else if (pkt.type === 'suback') {
          if (!settled) {
            settled = true;
            globalThis.clearTimeout(timer);
            pingTimer = globalThis.setInterval(() => {
              if (!closed && ws && ws.readyState === 1) {
                try {
                  ws.send(encodeMqttPingReq());
                } catch {
                  // ignore
                }
              }
            }, MQTT_PING_INTERVAL_MS);

            const conn: MqttRoomConnection = {
              broker,
              topic,
              publish: (payloadObj) => {
                if (closed || !ws || ws.readyState !== 1) return false;
                try {
                  ws.send(encodeMqttPublish(topic, JSON.stringify(payloadObj)));
                  return true;
                } catch {
                  return false;
                }
              },
              onMessage: (listener) => {
                msgListeners.add(listener);
                return () => msgListeners.delete(listener);
              },
              onClose: (listener) => {
                closeListeners.add(listener);
                return () => closeListeners.delete(listener);
              },
              close: () => cleanupSocket(true),
            };
            resolve(conn);
          }
        } else if (pkt.type === 'publish' && pkt.topic === topic) {
          try {
            const parsed = JSON.parse(pkt.payload) as unknown;
            if (parsed && typeof parsed === 'object' && !Array.isArray(parsed)) {
              for (const fn of msgListeners) {
                try {
                  fn(parsed as Record<string, unknown>);
                } catch {
                  // ignore listener errors
                }
              }
            }
          } catch {
            // ignore non-JSON traffic
          }
        }
      }
    };

    ws.onopen = () => {
      if (closed || !ws) return;
      try {
        ws.send(encodeMqttConnect(makeClientId(clientIdPrefix), MQTT_KEEPALIVE_SEC));
      } catch {
        failInit('MQTT CONNECT send failed');
      }
    };

    ws.onmessage = (ev) => {
      if (closed) return;
      const data = ev?.data;
      if (data instanceof ArrayBuffer) {
        handleBytes(new Uint8Array(data));
      } else if (data instanceof Uint8Array) {
        handleBytes(data);
      } else if (typeof Blob !== 'undefined' && data instanceof Blob) {
        void data
          .arrayBuffer()
          .then((ab) => handleBytes(new Uint8Array(ab)))
          .catch(() => {
            // ignore
          });
      }
    };

    ws.onerror = () => {
      if (!settled) {
        failInit(`MQTT WebSocket error: ${broker.url}`);
      }
    };

    ws.onclose = () => {
      if (!settled) {
        failInit(`MQTT WebSocket closed: ${broker.url}`);
      } else {
        cleanupSocket(false);
      }
    };
  });
}

/**
 * Connects silently through the broker list (`emqx -> hivemq`) and subscribes to the room topic.
 * Never logs console errors/warnings; rejects cleanly only if all brokers fail.
 */
export async function connectMqttRoom(
  roomCode: string,
  options: ConnectMqttRoomOptions = {}
): Promise<MqttRoomConnection> {
  const brokers = options.brokers ?? DEFAULT_MQTT_BROKERS;
  const timeoutMs = options.connectTimeoutMs ?? MQTT_BROKER_CONNECT_TIMEOUT_MS;
  const wsFactory = options.webSocketFactory ?? defaultWebSocketFactory;
  const topic = toMqttRoomTopic(roomCode);

  for (const broker of brokers) {
    try {
      return await connectSingleBroker(
        broker,
        topic,
        timeoutMs,
        wsFactory,
        options.clientIdPrefix
      );
    } catch {
      // Silent fallback to next broker
    }
  }

  throw new Error('Все резервные WSS-MQTT реле недоступны.');
}

/**
 * Unified DataChannel abstraction shared by both PeerJS DataConnection and native RTCPeerConnection.
 */
export interface UnifiedDataChannel {
  readonly open: boolean;
  readonly transport: 'peerjs' | 'wss_mqtt';
  readonly peerConnection?: RTCPeerConnection;
  send: (payload: unknown) => boolean;
  close: () => void;
  onOpen: (cb: () => void) => void;
  onData: (cb: (raw: unknown) => void) => void;
  onClose: (cb: () => void) => void;
  onError: (cb: () => void) => void;
}

export function wrapNativeDataChannel(
  pc: RTCPeerConnection,
  dc: RTCDataChannel
): UnifiedDataChannel {
  const openCbs: Array<() => void> = [];
  const dataCbs: Array<(raw: unknown) => void> = [];
  const closeCbs: Array<() => void> = [];
  const errCbs: Array<() => void> = [];

  dc.onopen = () => {
    for (const cb of openCbs) cb();
  };
  dc.onmessage = (ev) => {
    for (const cb of dataCbs) cb(ev.data);
  };
  dc.onclose = () => {
    for (const cb of closeCbs) cb();
  };
  dc.onerror = () => {
    for (const cb of errCbs) cb();
  };

  return {
    get open() {
      return dc.readyState === 'open';
    },
    transport: 'wss_mqtt',
    peerConnection: pc,
    send: (payload) => {
      if (dc.readyState !== 'open') return false;
      try {
        dc.send(typeof payload === 'string' ? payload : JSON.stringify(payload));
        return true;
      } catch {
        return false;
      }
    },
    close: () => {
      try {
        dc.close();
      } catch {
        // ignore
      }
      try {
        pc.close();
      } catch {
        // ignore
      }
    },
    onOpen: (cb) => {
      openCbs.push(cb);
    },
    onData: (cb) => {
      dataCbs.push(cb);
    },
    onClose: (cb) => {
      closeCbs.push(cb);
    },
    onError: (cb) => {
      errCbs.push(cb);
    },
  };
}

export interface MqttSignalingHandle {
  broker: MqttBrokerSpec;
  closeSignalingOnly: () => void;
  destroy: () => void;
}

/**
 * Starts a Host WebRTC signaling listener on `board-breakers/v5/room/<ROOM_CODE>`.
 * Responds to incoming Guest `{ kind: 'join' }` with SDP offer + trickle ICE and delivers
 * a ready `UnifiedDataChannel` once the Guest completes the WebRTC answer.
 */
export async function startMqttHostSignaling(params: {
  roomCode: string;
  rtcConfig: RTCConfiguration;
  isRoomOccupied: () => boolean;
  onChannel: (channel: UnifiedDataChannel) => void;
  options?: ConnectMqttRoomOptions;
}): Promise<MqttSignalingHandle> {
  const { roomCode, rtcConfig, isRoomOccupied, onChannel, options } = params;
  const hostId = makeClientId('h');
  const mqtt = await connectMqttRoom(roomCode, { ...options, clientIdPrefix: 'bbh' });

  let destroyed = false;
  let activeGuestId: string | null = null;
  let activePc: RTCPeerConnection | null = null;
  let remoteDescSet = false;
  let pendingIce: RTCIceCandidateInit[] = [];

  const resetPendingPc = () => {
    if (activePc) {
      try {
        activePc.close();
      } catch {
        // ignore
      }
      activePc = null;
    }
    activeGuestId = null;
    remoteDescSet = false;
    pendingIce = [];
  };

  mqtt.onMessage((msg) => {
    if (destroyed) return;
    if (msg.from === hostId) return;
    const from = typeof msg.from === 'string' ? msg.from : null;
    const kind = typeof msg.kind === 'string' ? msg.kind : null;
    if (!from || !kind) return;

    if (kind === 'join') {
      if (isRoomOccupied()) {
        mqtt.publish({ kind: 'room_full', from: hostId, to: from });
        return;
      }

      // If same guest re-sent join (QoS 0 retry) while offer is in flight, resend localDescription!
      if (activeGuestId === from && activePc && activePc.localDescription) {
        mqtt.publish({
          kind: 'offer',
          from: hostId,
          to: from,
          sdp: activePc.localDescription.toJSON
            ? activePc.localDescription.toJSON()
            : { type: activePc.localDescription.type, sdp: activePc.localDescription.sdp },
        });
        return;
      }

      if (activeGuestId && activeGuestId !== from) {
        resetPendingPc();
      }

      activeGuestId = from;
      remoteDescSet = false;
      pendingIce = [];

      try {
        const pc = new RTCPeerConnection(rtcConfig);
        activePc = pc;
        const dc = pc.createDataChannel('bb-v5', { ordered: true });
        const wrapped = wrapNativeDataChannel(pc, dc);

        pc.onicecandidate = (ev) => {
          if (destroyed || !ev.candidate || activeGuestId !== from) return;
          mqtt.publish({
            kind: 'ice',
            from: hostId,
            to: from,
            candidate: ev.candidate.toJSON ? ev.candidate.toJSON() : ev.candidate,
          });
        };

        onChannel(wrapped);

        void pc
          .createOffer()
          .then((offer) => pc.setLocalDescription(offer).then(() => offer))
          .then((offer) => {
            if (destroyed || activePc !== pc) return;
            mqtt.publish({
              kind: 'offer',
              from: hostId,
              to: from,
              sdp: { type: offer.type, sdp: offer.sdp },
            });
          })
          .catch(() => {
            // silent failure
          });
      } catch {
        resetPendingPc();
      }
      return;
    }

    if (msg.to !== hostId || from !== activeGuestId || !activePc) return;

    if (kind === 'answer' && msg.sdp && typeof msg.sdp === 'object') {
      const pc = activePc;
      void pc
        .setRemoteDescription(new RTCSessionDescription(msg.sdp as RTCSessionDescriptionInit))
        .then(async () => {
          if (destroyed || activePc !== pc) return;
          remoteDescSet = true;
          const queued = pendingIce;
          pendingIce = [];
          for (const cand of queued) {
            try {
              await pc.addIceCandidate(new RTCIceCandidate(cand));
            } catch {
              // ignore bad candidate
            }
          }
        })
        .catch(() => {
          // silent failure
        });
      return;
    }

    if (kind === 'ice' && msg.candidate && typeof msg.candidate === 'object') {
      const cand = msg.candidate as RTCIceCandidateInit;
      if (remoteDescSet) {
        void activePc.addIceCandidate(new RTCIceCandidate(cand)).catch(() => {
          // ignore
        });
      } else {
        pendingIce.push(cand);
      }
    }
  });

  return {
    broker: mqtt.broker,
    closeSignalingOnly: () => {
      mqtt.close();
    },
    destroy: () => {
      if (destroyed) return;
      destroyed = true;
      mqtt.close();
      resetPendingPc();
    },
  };
}

/**
 * Connects as a Guest via WSS-MQTT signaling on `board-breakers/v5/room/<ROOM_CODE>`.
 * Periodically re-publishes `{ kind: 'join' }` every 1.2s (QoS 0 race protection) until Host's offer arrives.
 */
export async function startMqttGuestSignaling(params: {
  roomCode: string;
  rtcConfig: RTCConfiguration;
  onChannel: (channel: UnifiedDataChannel) => void;
  onRoomFull?: () => void;
  options?: ConnectMqttRoomOptions;
}): Promise<MqttSignalingHandle> {
  const { roomCode, rtcConfig, onChannel, onRoomFull, options } = params;
  const guestId = makeClientId('g');
  const mqtt = await connectMqttRoom(roomCode, { ...options, clientIdPrefix: 'bbg' });

  let destroyed = false;
  let hostId: string | null = null;
  let pc: RTCPeerConnection | null = null;
  let remoteDescSet = false;
  let pendingIce: RTCIceCandidateInit[] = [];
  let joinRetryTimer: ReturnType<typeof globalThis.setInterval> | null = null;

  const stopJoinRetries = () => {
    if (joinRetryTimer !== null) {
      globalThis.clearInterval(joinRetryTimer);
      joinRetryTimer = null;
    }
  };

  const sendJoin = () => {
    if (destroyed || hostId) return;
    mqtt.publish({ kind: 'join', from: guestId });
  };

  mqtt.onMessage((msg) => {
    if (destroyed) return;
    if (msg.from === guestId) return;
    const from = typeof msg.from === 'string' ? msg.from : null;
    const kind = typeof msg.kind === 'string' ? msg.kind : null;
    if (!from || !kind) return;
    if (msg.to && msg.to !== guestId) return;

    if (kind === 'room_full') {
      stopJoinRetries();
      onRoomFull?.();
      return;
    }

    if (kind === 'offer' && msg.sdp && typeof msg.sdp === 'object') {
      if (hostId && hostId !== from) return;
      if (pc) return; // already answering this offer
      hostId = from;
      stopJoinRetries();

      try {
        const peerConn = new RTCPeerConnection(rtcConfig);
        pc = peerConn;

        peerConn.ondatachannel = (ev) => {
          if (destroyed) return;
          const wrapped = wrapNativeDataChannel(peerConn, ev.channel);
          onChannel(wrapped);
        };

        peerConn.onicecandidate = (ev) => {
          if (destroyed || !ev.candidate || !hostId) return;
          mqtt.publish({
            kind: 'ice',
            from: guestId,
            to: hostId,
            candidate: ev.candidate.toJSON ? ev.candidate.toJSON() : ev.candidate,
          });
        };

        void peerConn
          .setRemoteDescription(new RTCSessionDescription(msg.sdp as RTCSessionDescriptionInit))
          .then(async () => {
            if (destroyed || pc !== peerConn) return;
            remoteDescSet = true;
            const queued = pendingIce;
            pendingIce = [];
            for (const cand of queued) {
              try {
                await peerConn.addIceCandidate(new RTCIceCandidate(cand));
              } catch {
                // ignore
              }
            }
            const answer = await peerConn.createAnswer();
            await peerConn.setLocalDescription(answer);
            if (destroyed || pc !== peerConn || !hostId) return;
            mqtt.publish({
              kind: 'answer',
              from: guestId,
              to: hostId,
              sdp: { type: answer.type, sdp: answer.sdp },
            });
          })
          .catch(() => {
            // silent failure
          });
      } catch {
        // silent failure
      }
      return;
    }

    if (kind === 'ice' && from === hostId && msg.candidate && typeof msg.candidate === 'object') {
      const cand = msg.candidate as RTCIceCandidateInit;
      if (pc && remoteDescSet) {
        void pc.addIceCandidate(new RTCIceCandidate(cand)).catch(() => {
          // ignore
        });
      } else {
        pendingIce.push(cand);
      }
    }
  });

  // Immediate join + QoS 0 retry every 1.2s until Host answers with offer
  sendJoin();
  joinRetryTimer = globalThis.setInterval(sendJoin, MQTT_GUEST_JOIN_RETRY_MS);

  return {
    broker: mqtt.broker,
    closeSignalingOnly: () => {
      stopJoinRetries();
      mqtt.close();
    },
    destroy: () => {
      if (destroyed) return;
      destroyed = true;
      stopJoinRetries();
      mqtt.close();
      if (pc) {
        try {
          pc.close();
        } catch {
          // ignore
        }
        pc = null;
      }
      pendingIce = [];
    },
  };
}

/**
 * Multi-topic MQTT 3.1.1 over WSS session used by FriendPresenceManager for VPN-free
 * online status pings (`friend_ping`/`friend_pong`) and `room_invite` delivery.
 */
export interface MqttBrokerSession {
  readonly broker: MqttBrokerSpec;
  readonly open: boolean;
  subscribe: (topicFilter: string) => Promise<boolean>;
  publish: (topic: string, payloadObj: Record<string, unknown>) => boolean;
  onMessage: (listener: (topic: string, payloadObj: Record<string, unknown>) => void) => () => void;
  onClose: (listener: () => void) => () => void;
  close: () => void;
}

function connectSingleBrokerSession(
  broker: MqttBrokerSpec,
  timeoutMs: number,
  wsFactory: WebSocketFactory,
  clientIdPrefix?: string
): Promise<MqttBrokerSession> {
  return new Promise((resolve, reject) => {
    let ws: WebSocketLike | null = null;
    let settled = false;
    let closed = false;
    let nextPacketId = 1;
    let readBuffer: Uint8Array = new Uint8Array(0);
    let pingTimer: ReturnType<typeof globalThis.setInterval> | null = null;
    const msgListeners = new Set<(topic: string, payload: Record<string, unknown>) => void>();
    const closeListeners = new Set<() => void>();
    const pendingSubs = new Map<
      number,
      { resolve: (ok: boolean) => void; timer: ReturnType<typeof globalThis.setTimeout> }
    >();

    const cleanupSocket = (sendDisconnect: boolean) => {
      if (closed) return;
      closed = true;
      if (pingTimer !== null) {
        globalThis.clearInterval(pingTimer);
        pingTimer = null;
      }
      for (const [, pending] of pendingSubs) {
        globalThis.clearTimeout(pending.timer);
        pending.resolve(false);
      }
      pendingSubs.clear();
      if (ws) {
        try {
          if (sendDisconnect && ws.readyState === 1) {
            ws.send(encodeMqttDisconnect());
          }
        } catch {
          // ignore
        }
        try {
          ws.onopen = null;
          ws.onmessage = null;
          ws.onerror = null;
          ws.onclose = null;
          ws.close();
        } catch {
          // ignore
        }
        ws = null;
      }
      for (const fn of closeListeners) {
        try {
          fn();
        } catch {
          // ignore
        }
      }
    };

    const timer = globalThis.setTimeout(() => {
      if (settled) return;
      settled = true;
      cleanupSocket(false);
      reject(new Error(`MQTT broker session timeout: ${broker.url}`));
    }, timeoutMs);

    const failInit = (reason: string) => {
      if (settled) return;
      settled = true;
      globalThis.clearTimeout(timer);
      cleanupSocket(false);
      reject(new Error(reason));
    };

    try {
      ws = wsFactory(broker.url, ['mqtt']);
      ws.binaryType = 'arraybuffer';
    } catch {
      failInit('WebSocket constructor failed');
      return;
    }

    const handleBytes = (chunk: Uint8Array) => {
      if (closed) return;
      readBuffer = readBuffer.length > 0 ? concatBytes([readBuffer, chunk]) : chunk;
      const decoded = decodeMqttPackets(readBuffer);
      readBuffer = decoded.remainder;

      for (const pkt of decoded.packets) {
        if (pkt.type === 'connack') {
          if (pkt.returnCode !== 0) {
            failInit(`MQTT CONNACK rejected: ${pkt.returnCode}`);
            return;
          }
          if (!settled) {
            settled = true;
            globalThis.clearTimeout(timer);
            pingTimer = globalThis.setInterval(() => {
              if (!closed && ws && ws.readyState === 1) {
                try {
                  ws.send(encodeMqttPingReq());
                } catch {
                  // ignore
                }
              }
            }, MQTT_PING_INTERVAL_MS);

            const session: MqttBrokerSession = {
              broker,
              get open() {
                return !closed && Boolean(ws && ws.readyState === 1);
              },
              subscribe: (topicFilter: string) => {
                if (closed || !ws || ws.readyState !== 1) return Promise.resolve(false);
                const pid = nextPacketId;
                nextPacketId = nextPacketId >= 0xfffe ? 1 : nextPacketId + 1;
                return new Promise<boolean>((resSub) => {
                  const subTimer = globalThis.setTimeout(() => {
                    pendingSubs.delete(pid);
                    resSub(false);
                  }, 2_200);
                  pendingSubs.set(pid, { resolve: resSub, timer: subTimer });
                  try {
                    ws?.send(encodeMqttSubscribe(pid, topicFilter));
                  } catch {
                    globalThis.clearTimeout(subTimer);
                    pendingSubs.delete(pid);
                    resSub(false);
                  }
                });
              },
              publish: (topic: string, payloadObj: Record<string, unknown>) => {
                if (closed || !ws || ws.readyState !== 1) return false;
                try {
                  ws.send(encodeMqttPublish(topic, JSON.stringify(payloadObj)));
                  return true;
                } catch {
                  return false;
                }
              },
              onMessage: (listener) => {
                msgListeners.add(listener);
                return () => msgListeners.delete(listener);
              },
              onClose: (listener) => {
                closeListeners.add(listener);
                return () => closeListeners.delete(listener);
              },
              close: () => cleanupSocket(true),
            };
            resolve(session);
          }
        } else if (pkt.type === 'suback') {
          const pending = pendingSubs.get(pkt.packetId);
          if (pending) {
            globalThis.clearTimeout(pending.timer);
            pendingSubs.delete(pkt.packetId);
            pending.resolve(true);
          }
        } else if (pkt.type === 'publish') {
          try {
            const parsed = JSON.parse(pkt.payload) as unknown;
            if (parsed && typeof parsed === 'object' && !Array.isArray(parsed)) {
              for (const fn of msgListeners) {
                try {
                  fn(pkt.topic, parsed as Record<string, unknown>);
                } catch {
                  // ignore listener errors
                }
              }
            }
          } catch {
            // ignore non-JSON traffic
          }
        }
      }
    };

    ws.onopen = () => {
      if (closed || !ws) return;
      try {
        ws.send(encodeMqttConnect(makeClientId(clientIdPrefix), MQTT_KEEPALIVE_SEC));
      } catch {
        failInit('MQTT CONNECT send failed');
      }
    };

    ws.onmessage = (ev) => {
      if (closed) return;
      const data = ev?.data;
      if (data instanceof ArrayBuffer) {
        handleBytes(new Uint8Array(data));
      } else if (data instanceof Uint8Array) {
        handleBytes(data);
      } else if (typeof Blob !== 'undefined' && data instanceof Blob) {
        void data
          .arrayBuffer()
          .then((ab) => handleBytes(new Uint8Array(ab)))
          .catch(() => {
            // ignore
          });
      }
    };

    ws.onerror = () => {
      if (!settled) failInit(`MQTT WebSocket error: ${broker.url}`);
    };

    ws.onclose = () => {
      if (!settled) failInit(`MQTT WebSocket closed: ${broker.url}`);
      else cleanupSocket(false);
    };
  });
}

/**
 * Connects silently through `emqx -> hivemq` and returns a multi-topic WSS-MQTT session.
 */
export async function connectMqttBrokerSession(
  options: ConnectMqttRoomOptions = {}
): Promise<MqttBrokerSession> {
  const brokers = options.brokers ?? DEFAULT_MQTT_BROKERS;
  const timeoutMs = options.connectTimeoutMs ?? MQTT_BROKER_CONNECT_TIMEOUT_MS;
  const wsFactory = options.webSocketFactory ?? defaultWebSocketFactory;

  for (const broker of brokers) {
    try {
      return await connectSingleBrokerSession(
        broker,
        timeoutMs,
        wsFactory,
        options.clientIdPrefix ?? 'bbp'
      );
    } catch {
      // silent fallback to next broker
    }
  }
  throw new Error('Все резервные WSS-MQTT реле недоступны.');
}

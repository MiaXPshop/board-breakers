import { afterEach, describe, expect, it, vi } from 'vitest';
import {
  TURN_FETCH_TIMEOUT_MS,
  resetIceConfigCacheForTests,
  resolveRtcConfiguration,
} from '../iceConfig';
import {
  DEFAULT_MQTT_BROKERS,
  WebSocketLike,
  connectMqttRoom,
  decodeMqttPackets,
  encodeMqttConnect,
  encodeMqttDisconnect,
  encodeMqttPingReq,
  encodeMqttPublish,
  encodeMqttSubscribe,
  toMqttRoomTopic,
} from '../mqttSignaling';

function concat(parts: Uint8Array[]): Uint8Array {
  const len = parts.reduce((acc, p) => acc + p.length, 0);
  const out = new Uint8Array(len);
  let off = 0;
  for (const p of parts) {
    out.set(p, off);
    off += p.length;
  }
  return out;
}

class MockMqttWebSocket implements WebSocketLike {
  binaryType = 'arraybuffer';
  readyState = 0;
  sent: Uint8Array[] = [];
  closed = false;
  onopen: ((ev?: unknown) => void) | null = null;
  onmessage: ((ev: { data: unknown }) => void) | null = null;
  onerror: ((ev?: unknown) => void) | null = null;
  onclose: ((ev?: unknown) => void) | null = null;

  constructor(
    public url: string,
    public protocols: string[],
    private behavior: 'ok' | 'fail'
  ) {
    queueMicrotask(() => {
      if (this.closed) return;
      if (this.behavior === 'fail') {
        this.readyState = 3;
        this.onerror?.(new Error('blocked'));
        this.onclose?.();
        return;
      }
      this.readyState = 1;
      this.onopen?.();
    });
  }

  send(data: Uint8Array | ArrayBuffer): void {
    const bytes = data instanceof Uint8Array ? data : new Uint8Array(data);
    this.sent.push(bytes);
    const type = (bytes[0] >> 4) & 0x0f;
    if (type === 1) {
      // Respond to CONNECT with CONNACK (0x20 0x02 0x00 0x00)
      queueMicrotask(() => {
        if (!this.closed) {
          this.onmessage?.({ data: new Uint8Array([0x20, 0x02, 0x00, 0x00]).buffer });
        }
      });
    } else if (type === 8) {
      // Respond to SUBSCRIBE with SUBACK (0x90 0x03 <pktIdHi> <pktIdLo> 0x00)
      const hi = bytes[2];
      const lo = bytes[3];
      queueMicrotask(() => {
        if (!this.closed) {
          this.onmessage?.({ data: new Uint8Array([0x90, 0x03, hi, lo, 0x00]).buffer });
        }
      });
    }
  }

  emitIncoming(bytes: Uint8Array): void {
    this.onmessage?.({ data: bytes.buffer.slice(bytes.byteOffset, bytes.byteOffset + bytes.byteLength) });
  }

  close(): void {
    this.closed = true;
    this.readyState = 3;
  }
}

describe('WSS-MQTT 3.1.1 Signaling & Reactive TURN Diagnostics (Wave 3 v1.5.0)', () => {
  afterEach(() => {
    resetIceConfigCacheForTests();
    vi.restoreAllMocks();
  });

  it('encodes & decodes MQTT 3.1.1 packets (including multi-packet & fragmented WS frames)', () => {
    const conn = encodeMqttConnect('bb_test_client', 25);
    expect(conn[0]).toBe(0x10);
    // Protocol name 'MQTT', level 4, clean session 0x02
    expect(String.fromCharCode(conn[4], conn[5], conn[6], conn[7])).toBe('MQTT');
    expect(conn[8]).toBe(0x04);
    expect(conn[9]).toBe(0x02);

    const sub = encodeMqttSubscribe(7, toMqttRoomTopic('K7M9X'));
    expect(sub[0]).toBe(0x82);
    expect(toMqttRoomTopic('k7m9x')).toBe('board-breakers/v5/room/K7M9X');

    const pub1 = encodeMqttPublish('board-breakers/v5/room/K7M9X', JSON.stringify({ kind: 'join', from: 'g1' }));
    const pub2 = encodeMqttPublish('board-breakers/v5/room/K7M9X', JSON.stringify({ kind: 'offer', from: 'h1', sdp: { type: 'offer', sdp: 'v=0' } }));
    const connack = new Uint8Array([0x20, 0x02, 0x00, 0x00]);
    const suback = new Uint8Array([0x90, 0x03, 0x00, 0x07, 0x00]);
    const pingresp = new Uint8Array([0xd0, 0x00]);

    // Combine 5 packets and split mid-frame to verify MQTT-6.0.0-2 stream reassembly
    const combined = concat([connack, suback, pub1, pingresp, pub2]);
    const splitAt = combined.length - 10;
    const firstPass = decodeMqttPackets(combined.subarray(0, splitAt));
    expect(firstPass.packets).toHaveLength(4);
    expect(firstPass.packets[0]).toEqual({ type: 'connack', returnCode: 0 });
    expect(firstPass.packets[1]).toEqual({ type: 'suback', packetId: 7 });
    expect(firstPass.packets[2]).toEqual({
      type: 'publish',
      topic: 'board-breakers/v5/room/K7M9X',
      payload: JSON.stringify({ kind: 'join', from: 'g1' }),
    });
    expect(firstPass.packets[3]).toEqual({ type: 'pingresp' });
    expect(firstPass.remainder.length).toBeGreaterThan(0);

    const secondPass = decodeMqttPackets(concat([firstPass.remainder, combined.subarray(splitAt)]));
    expect(secondPass.packets).toHaveLength(1);
    expect(secondPass.packets[0].type).toBe('publish');
    expect(secondPass.remainder.length).toBe(0);

    expect(Array.from(encodeMqttPingReq())).toEqual([0xc0, 0x00]);
    expect(Array.from(encodeMqttDisconnect())).toEqual([0xe0, 0x00]);
  });

  it('silently falls back from EMQX to HiveMQ broker and sends DISCONNECT + closes socket on teardown', async () => {
    const errSpy = vi.spyOn(console, 'error').mockImplementation(() => {});
    const warnSpy = vi.spyOn(console, 'warn').mockImplementation(() => {});

    const createdSockets: MockMqttWebSocket[] = [];
    const conn = await connectMqttRoom('AB34C', {
      brokers: DEFAULT_MQTT_BROKERS,
      connectTimeoutMs: 500,
      webSocketFactory: (url, protocols) => {
        expect(protocols).toEqual(['mqtt']);
        const ws = new MockMqttWebSocket(
          url,
          protocols,
          url.includes('emqx') ? 'fail' : 'ok'
        );
        createdSockets.push(ws);
        return ws;
      },
    });

    expect(createdSockets).toHaveLength(2);
    expect(conn.broker.label).toBe('HiveMQ WSS');
    expect(conn.topic).toBe('board-breakers/v5/room/AB34C');

    const received: Record<string, unknown>[] = [];
    conn.onMessage((payload) => received.push(payload));

    // Simulate incoming PUBLISH from remote peer
    const incomingPub = encodeMqttPublish(
      'board-breakers/v5/room/AB34C',
      JSON.stringify({ kind: 'join', from: 'guest-9' })
    );
    createdSockets[1].emitIncoming(incomingPub);
    expect(received).toEqual([{ kind: 'join', from: 'guest-9' }]);

    // Publish message and close cleanly -> must emit DISCONNECT (0xE0 0x00) and close WebSocket!
    expect(conn.publish({ kind: 'offer', from: 'host-1' })).toBe(true);
    conn.close();
    const lastSent = createdSockets[1].sent[createdSockets[1].sent.length - 1];
    expect(Array.from(lastSent)).toEqual([0xe0, 0x00]);
    expect(createdSockets[1].closed).toBe(true);

    expect(errSpy).not.toHaveBeenCalled();
    expect(warnSpy).not.toHaveBeenCalled();
  });

  it('reports structured TURN diagnostics with 6-second timeout budget', async () => {
    expect(TURN_FETCH_TIMEOUT_MS).toBe(6_000);

    const noKey = await resolveRtcConfiguration({
      env: { turnApiUrl: '', turnUrls: '', turnUsername: '', turnCredential: '' },
      forceRefresh: true,
    });
    expect(noKey.turnStatus).toBe('api_not_configured');
    expect(noKey.turnDiagnostic).toContain('ключ не задан');

    const active = await resolveRtcConfiguration({
      env: {
        turnApiUrl: 'https://relay.example.test/turn',
        turnUrls: '',
        turnUsername: '',
        turnCredential: '',
      },
      fetchImpl: (async () => ({
        ok: true,
        json: async () => [
          { urls: 'turn:relay1.example.test:80', username: 'u', credential: 'p' },
          { urls: 'turns:relay2.example.test:443', username: 'u', credential: 'p' },
        ],
      })) as unknown as typeof fetch,
      forceRefresh: true,
    });
    expect(active.hasTurn).toBe(true);
    expect(active.turnStatus).toBe('api_active');
    expect(active.turnDiagnostic).toContain('2 сервера активны');
  });
});

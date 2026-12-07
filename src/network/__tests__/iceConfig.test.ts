import { afterEach, describe, expect, it, vi } from 'vitest';
import {
  FALLBACK_STUN_SERVERS,
  ICE_CANDIDATE_POOL_SIZE,
  getCachedRtcConfiguration,
  parseIceServersArray,
  resetIceConfigCacheForTests,
  resolveRtcConfiguration,
} from '../iceConfig';

describe('iceConfig — Shared STUN/TURN WebRTC configuration', () => {
  afterEach(() => {
    resetIceConfigCacheForTests();
    vi.restoreAllMocks();
  });

  it('returns resilient STUN-only fallback with 4 public STUN servers and pool size 4', async () => {
    const res = await resolveRtcConfiguration({
      env: { turnApiUrl: '', turnUrls: '', turnUsername: '', turnCredential: '' },
    });

    expect(res.mode).toBe('stun_only');
    expect(res.hasTurn).toBe(false);
    expect(res.turnCount).toBe(0);
    expect(res.stunCount).toBeGreaterThanOrEqual(FALLBACK_STUN_SERVERS.length);
    expect(res.label).toBe('Только STUN');
    expect(res.config.iceCandidatePoolSize).toBe(ICE_CANDIDATE_POOL_SIZE);

    const urls = (res.config.iceServers ?? []).flatMap((s) =>
      Array.isArray(s.urls) ? s.urls : [s.urls]
    );
    expect(urls).toContain('stun:stun.l.google.com:19302');
    expect(urls).toContain('stun:stun1.l.google.com:19302');
    expect(urls).toContain('stun:stun.cloudflare.com:3478');
    expect(urls).toContain('stun:global.stun.twilio.com:3478');
  });

  it('fetches dynamic TURN credentials from VITE_TURN_API_URL and caches them in memory', async () => {
    let fetchCalls = 0;
    const mockFetch = vi.fn(async () => {
      fetchCalls += 1;
      return {
        ok: true,
        json: async () => [
          { urls: 'stun:stun.relay.metered.ca:80' },
          {
            urls: 'turn:global.relay.metered.ca:80',
            username: 'u1',
            credential: 'p1',
          },
          {
            urls: ['turns:global.relay.metered.ca:443?transport=tcp'],
            username: 'u1',
            credential: 'p1',
          },
        ],
      } as unknown as Response;
    }) as unknown as typeof fetch;

    const first = await resolveRtcConfiguration({
      env: { turnApiUrl: 'https://relay.example.test/turn', turnUrls: '', turnUsername: '', turnCredential: '' },
      fetchImpl: mockFetch,
    });

    expect(first.mode).toBe('turn_api');
    expect(first.hasTurn).toBe(true);
    expect(first.turnCount).toBe(2);
    expect(first.label).toBe('STUN + TURN Relay');
    expect(fetchCalls).toBe(1);

    // Subsequent call within TTL uses cache without calling fetch again
    const second = await resolveRtcConfiguration({
      env: { turnApiUrl: 'https://relay.example.test/turn', turnUrls: '', turnUsername: '', turnCredential: '' },
      fetchImpl: mockFetch,
    });
    expect(second.hasTurn).toBe(true);
    expect(fetchCalls).toBe(1);

    // Synchronous cached getter also reflects TURN config
    const cached = getCachedRtcConfiguration();
    expect(cached.hasTurn).toBe(true);
    expect(cached.mode).toBe('turn_api');
  });

  it('falls back silently to STUN on TURN API failure or timeout with ZERO console errors/warnings', async () => {
    const warnSpy = vi.spyOn(console, 'warn').mockImplementation(() => {});
    const errSpy = vi.spyOn(console, 'error').mockImplementation(() => {});

    const failingFetch = vi.fn(async () => {
      throw new Error('Network unreachable');
    }) as unknown as typeof fetch;

    const res = await resolveRtcConfiguration({
      env: { turnApiUrl: 'https://offline.example.test/turn', turnUrls: '', turnUsername: '', turnCredential: '' },
      fetchImpl: failingFetch,
      timeoutMs: 50,
    });

    expect(res.mode).toBe('stun_only');
    expect(res.hasTurn).toBe(false);
    expect(res.stunCount).toBeGreaterThanOrEqual(4);
    expect(warnSpy).not.toHaveBeenCalled();
    expect(errSpy).not.toHaveBeenCalled();
  });

  it('parses static VITE_TURN_URLS + credentials while preserving fallback STUN servers', async () => {
    const res = await resolveRtcConfiguration({
      env: {
        turnApiUrl: '',
        turnUrls: 'turn:turn1.example.com:3478, turns:turn2.example.com:443?transport=tcp',
        turnUsername: 'bb_user',
        turnCredential: 'bb_secret',
      },
    });

    expect(res.mode).toBe('turn_static');
    expect(res.hasTurn).toBe(true);
    expect(res.turnCount).toBe(2);
    expect(res.stunCount).toBeGreaterThanOrEqual(4);
    expect(res.label).toBe('STUN + TURN Relay');

    const turnEntries = (res.config.iceServers ?? []).filter((s) =>
      typeof s.urls === 'string' && s.urls.startsWith('turn')
    );
    expect(turnEntries).toHaveLength(2);
    expect(turnEntries[0].username).toBe('bb_user');
    expect(turnEntries[0].credential).toBe('bb_secret');
  });

  it('filters invalid URLs out of raw API payloads cleanly', () => {
    const parsed = parseIceServersArray([
      null,
      42,
      { urls: 'http://not-ice.example.com' },
      { urls: 'turn:valid.example.com:3478', username: 'a', credential: 'b' },
      { urls: ['invalid://foo', 'stun:valid.stun.org:19302'] },
    ]);
    expect(parsed).toHaveLength(2);
    expect(parsed[0].urls).toBe('turn:valid.example.com:3478');
    expect(parsed[1].urls).toBe('stun:valid.stun.org:19302');
  });
});

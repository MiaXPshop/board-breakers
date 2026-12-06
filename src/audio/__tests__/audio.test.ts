import { describe, expect, it } from 'vitest';
import {
  AUDIO_ASSET_CACHE_VERSION,
  AUDIO_SETTINGS_VERSION,
  AUDIO_STORAGE_KEY,
  DEFAULT_AUDIO_SETTINGS,
  LEGACY_MUTE_KEY,
  StorageLike,
  appendAudioCacheVersion,
  clampVolume,
  loadAudioSettings,
  resolveAudioAssetUrl,
} from '../audioSettings';
import {
  MAX_CUSTOM_TRACK_BYTES,
  createMemoryCustomTracksStore,
  stripAudioFileExtension,
  validateCustomAudioFile,
} from '../customTracksDb';
import {
  ALL_MUSIC_TRACK_PATHS,
  ALL_SFX_ASSET_PATHS,
  ArcadeSoundEngine,
  AudioElementLike,
  MUSIC_TRACK_CATALOG,
  MUSIC_TRACK_PATHS,
  PREVIEW_SHOWCASE_SFX,
  SFX_SAMPLE_PATHS,
  SFX_VARIANT_LAYER_PATHS,
  SFX_VARIANT_PATHS,
  detectLeadingSilenceOffset,
} from '../soundEngine';

function createMemoryStorage(initial: Record<string, string> = {}): StorageLike & {
  dump: () => Record<string, string>;
} {
  const map = new Map<string, string>(Object.entries(initial));
  return {
    getItem: (k: string) => map.get(k) ?? null,
    setItem: (k: string, v: string) => {
      map.set(k, v);
    },
    dump: () => Object.fromEntries(map.entries()),
  };
}

describe('Audio System — v2 Defaults, Migration & BASE_URL Portability', () => {
  it('defaults to version 2, epic pack, random tracks per mode, random SFX variants, and persists all settings', () => {
    const store = createMemoryStorage();
    const engine = new ArcadeSoundEngine({ storage: store });

    expect(engine.getSettings()).toEqual(DEFAULT_AUDIO_SETTINGS);
    expect(engine.getSettings().version).toBe(AUDIO_SETTINGS_VERSION);
    expect(engine.getSettings().soundPack).toBe('epic');
    expect(engine.getSettings().trackSelection).toEqual({
      menu: 'random',
      chess: 'random',
      boss: 'random',
    });
    expect(engine.getSettings().sfxVariantMode).toBe('random');

    engine.setSoundPack('classic');
    engine.setMusicMuted(true);
    engine.setSfxMuted(false);
    engine.setMusicVolume(0.25);
    engine.setSfxVolume(0.9);
    engine.setTrackChoice('menu', 2);
    engine.setTrackChoice('chess', 0);
    engine.setTrackChoice('boss', 1);
    engine.setSfxVariantMode(2);

    const reloaded = new ArcadeSoundEngine({ storage: store });
    expect(reloaded.getSettings()).toEqual({
      version: AUDIO_SETTINGS_VERSION,
      musicMuted: true,
      sfxMuted: false,
      musicVolume: 0.25,
      sfxVolume: 0.9,
      soundPack: 'classic',
      trackSelection: {
        menu: 2,
        chess: 0,
        boss: 1,
      },
      sfxVariantMode: 2,
      playlistSource: 'builtin',
    });
    expect(reloaded.getActiveTrackMeta('menu').path).toBe('audio/music/menu_3.mp3');
    expect(reloaded.getActiveTrackMeta('chess').title).toBe('Brute Force');
    expect(reloaded.getActiveTrackMeta('boss').path).toBe('audio/music/boss_2.mp3');
  });

  it('migrates ANY v1 localStorage record (version < 2) to random tracks while preserving volume, mute and soundPack', () => {
    // v1 record where user had already clicked specific tracks during testing
    const v1Store = createMemoryStorage({
      [AUDIO_STORAGE_KEY]: JSON.stringify({
        musicMuted: false,
        sfxMuted: true,
        musicVolume: 0.63,
        sfxVolume: 0.71,
        soundPack: 'classic',
        trackSelection: { menu: 2, chess: 1, boss: 0 },
      }),
    });

    const migrated = loadAudioSettings(v1Store);
    expect(migrated).toEqual({
      version: AUDIO_SETTINGS_VERSION,
      musicMuted: false,
      sfxMuted: true,
      musicVolume: 0.63,
      sfxVolume: 0.71,
      soundPack: 'classic',
      trackSelection: { menu: 'random', chess: 'random', boss: 'random' },
      sfxVariantMode: 'random',
      playlistSource: 'builtin',
    });

    // Engine constructor persists the migrated v2 schema immediately so future v2 picks stick
    const engine = new ArcadeSoundEngine({ storage: v1Store });
    const persisted = JSON.parse(v1Store.getItem(AUDIO_STORAGE_KEY) || '{}');
    expect(persisted.version).toBe(AUDIO_SETTINGS_VERSION);
    expect(persisted.trackSelection).toEqual({ menu: 'random', chess: 'random', boss: 'random' });

    engine.setTrackChoice('chess', 1);
    const reloaded = new ArcadeSoundEngine({ storage: v1Store });
    expect(reloaded.getSettings().trackSelection).toEqual({
      menu: 'random',
      chess: 1,
      boss: 'random',
    });
  });

  it('keeps music and SFX mute/volume independent and recovers from legacy key & corrupt JSON', () => {
    const store = createMemoryStorage();
    const engine = new ArcadeSoundEngine({ storage: store });

    engine.toggleMusicMuted();
    expect(engine.getSettings().musicMuted).toBe(true);
    expect(engine.getSettings().sfxMuted).toBe(false);
    expect(engine.isMuted()).toBe(false);

    engine.setMusicVolume(1.8);
    engine.setSfxVolume(-0.4);
    expect(engine.getSettings().musicVolume).toBe(1);
    expect(engine.getSettings().sfxVolume).toBe(0);
    expect(clampVolume(Number.NaN)).toBe(0.5);

    const legacyStore = createMemoryStorage({ [LEGACY_MUTE_KEY]: '1' });
    const legacyMigrated = loadAudioSettings(legacyStore);
    expect(legacyMigrated.musicMuted).toBe(true);
    expect(legacyMigrated.sfxMuted).toBe(true);
    expect(legacyMigrated.trackSelection).toEqual({
      menu: 'random',
      chess: 'random',
      boss: 'random',
    });

    const brokenStore = createMemoryStorage({ [AUDIO_STORAGE_KEY]: '{broken-json' });
    expect(loadAudioSettings(brokenStore)).toEqual(DEFAULT_AUDIO_SETTINGS);
  });

  it('catalogs all 18 music tracks (6 per mood incl. Brute Force & v1.2.1 Trace Agent / Subspace) & 86 studio SFX and resolves BASE_URL cleanly', () => {
    expect(ALL_MUSIC_TRACK_PATHS).toHaveLength(18);
    expect(MUSIC_TRACK_CATALOG.menu).toHaveLength(6);
    expect(MUSIC_TRACK_CATALOG.chess).toHaveLength(6);
    expect(MUSIC_TRACK_CATALOG.boss).toHaveLength(6);
    expect(MUSIC_TRACK_CATALOG.chess[0].title).toBe('Brute Force');
    expect(MUSIC_TRACK_CATALOG.chess[0].artist).toBe('Vitalezzz');
    expect(MUSIC_TRACK_CATALOG.menu[3].path).toBe('audio/music/menu_4.mp3');
    expect(MUSIC_TRACK_CATALOG.menu[3].title).toBe('Trace Agent');
    expect(MUSIC_TRACK_CATALOG.menu[4].title).toBe('Subspace');
    expect(MUSIC_TRACK_CATALOG.menu[4].artist).toBe('Vitalezzz');
    expect(MUSIC_TRACK_CATALOG.menu[5].path).toBe('audio/music/menu_6.mp3');
    expect(MUSIC_TRACK_CATALOG.chess[4].path).toBe('audio/music/chess_5.mp3');
    expect(MUSIC_TRACK_CATALOG.boss[5].path).toBe('audio/music/boss_6.mp3');
    expect(Object.keys(SFX_VARIANT_PATHS)).toHaveLength(29);
    expect(Object.values(SFX_VARIANT_PATHS).every((arr) => arr.length === 3)).toBe(true);
    expect(ALL_SFX_ASSET_PATHS).toHaveLength(89);

    expect(resolveAudioAssetUrl(MUSIC_TRACK_PATHS.chess, '/')).toBe('/audio/music/chess_1.mp3');
    expect(resolveAudioAssetUrl(MUSIC_TRACK_CATALOG.boss[0].path, '/board-breakers')).toBe(
      '/board-breakers/audio/music/boss_1.mp3'
    );
    expect(resolveAudioAssetUrl(MUSIC_TRACK_CATALOG.boss[0].path, '/board-breakers/')).toBe(
      '/board-breakers/audio/music/boss_1.mp3'
    );
    expect(resolveAudioAssetUrl(MUSIC_TRACK_PATHS.menu, './')).toBe('./audio/music/menu_1.mp3');
    expect(resolveAudioAssetUrl(MUSIC_TRACK_PATHS.menu, '')).toBe('./audio/music/menu_1.mp3');
    expect(resolveAudioAssetUrl(SFX_VARIANT_PATHS.sandevistan[2], '/app/')).toBe(
      '/app/audio/sfx/sandevistan_3.mp3'
    );
    expect(resolveAudioAssetUrl(SFX_SAMPLE_PATHS.move, '/app/')).toBe('/app/audio/sfx/move_1.mp3');
    expect(resolveAudioAssetUrl(SFX_VARIANT_LAYER_PATHS.harpoon![0]!, '/app/')).toBe(
      '/app/audio/sfx/harpoon_1_layer.mp3'
    );

    expect(appendAudioCacheVersion('/board-breakers/audio/music/menu_5.mp3')).toBe(
      `/board-breakers/audio/music/menu_5.mp3?v=${AUDIO_ASSET_CACHE_VERSION}`
    );
    expect(appendAudioCacheVersion('./audio/sfx/minigun_1.mp3', '1.2.1-2')).toBe(
      './audio/sfx/minigun_1.mp3?v=1.2.1-2'
    );
    expect(appendAudioCacheVersion('./audio/sfx/minigun_1.mp3?v=1.2.1-2', '1.2.1-2')).toBe(
      './audio/sfx/minigun_1.mp3?v=1.2.1-2'
    );
  });
});

describe('Audio System — 3x SFX Variants, Non-Repeating Random, Trim & Fallback', () => {
  it('never repeats the same SFX variant twice in a row in random mode and locks variant in 0/1/2 mode', () => {
    let tick = 0;
    const seq = [0.1, 0.2, 0.85, 0.4, 0.95, 0.05, 0.6];
    const engine = new ArcadeSoundEngine({
      storage: createMemoryStorage(),
      randomFn: () => seq[tick++ % seq.length],
    });

    const picks: number[] = [];
    for (let i = 0; i < 20; i++) {
      picks.push(engine.pickVariantIndexFor('sandevistan'));
    }
    for (let i = 1; i < picks.length; i++) {
      expect(picks[i]).not.toBe(picks[i - 1]);
    }
    expect(new Set(picks).size).toBe(3);

    // Fixed variant selection (0 / 1 / 2) + instant preview audition
    engine.setSfxVariantMode(1, true);
    expect(engine.getSfxVariantMode()).toBe(1);
    expect(engine.getLastPreviewedSfx()).toBe('sandevistan');
    expect(engine.getLastSfxVariantIndex()).toBe(1);
    expect(engine.pickVariantIndexFor('move')).toBe(1);
    expect(engine.pickVariantIndexFor('move')).toBe(1);

    engine.setSfxVariantMode(2, true);
    expect(engine.getLastSfxVariantIndex()).toBe(2);
    expect(engine.pickVariantIndexFor('laser')).toBe(2);
  });

  it('switches per-mode tracks (1..6 / random) and avoids repeating current track on random roll across all 6', () => {
    const store = createMemoryStorage();
    let rollIdx = 0;
    const rolls = [0.0, 0.99, 0.55, 0.35, 0.78, 0.15];
    const engine = new ArcadeSoundEngine({
      storage: store,
      randomFn: () => rolls[rollIdx++ % rolls.length],
    });

    engine.setTrackChoice('menu', 1);
    expect(engine.getActiveTrackMeta('menu').title).toBe('Undead Cyborg');
    expect(engine.getTrackChoice('menu')).toBe(1);

    // Explicitly select new tracks 4..6 (indices 3..5) and verify persistence
    engine.setTrackChoice('menu', 5);
    expect(engine.getActiveTrackMeta('menu').title).toBe('Dark Things');
    const reloaded = new ArcadeSoundEngine({ storage: store });
    expect(reloaded.getTrackChoice('menu')).toBe(5);
    expect(reloaded.getActiveTrackMeta('menu').path).toBe('audio/music/menu_6.mp3');

    // Random rolls never repeat the previous track and span indices 0..5
    let prev = engine.getActiveTrackMeta('menu').index;
    const seen = new Set<number>([prev]);
    for (let i = 0; i < 12; i++) {
      const meta = engine.setTrackChoice('menu', 'random');
      expect(engine.getTrackChoice('menu')).toBe('random');
      expect(meta.index).not.toBe(prev);
      prev = meta.index;
      seen.add(meta.index);
    }
    expect(seen.size).toBeGreaterThanOrEqual(4);
  });

  it('cycles showcase SFX through sandevistan -> silentSlash -> laser -> bossHit and supports direct Sandevistan preview', () => {
    const store = createMemoryStorage();
    const engine = new ArcadeSoundEngine({ storage: store });

    const played = [
      engine.playNextShowcaseSfx(),
      engine.playNextShowcaseSfx(),
      engine.playNextShowcaseSfx(),
      engine.playNextShowcaseSfx(),
      engine.playNextShowcaseSfx(),
    ];
    expect(played).toEqual([...PREVIEW_SHOWCASE_SFX, PREVIEW_SHOWCASE_SFX[0]]);

    engine.playShowcaseSfx('sandevistan');
    expect(engine.getLastPreviewedSfx()).toBe('sandevistan');

    engine.setSoundPack('classic', true);
    expect(engine.getSettings().soundPack).toBe('classic');
    expect(engine.getLastPreviewedSfx()).toBe('silentSlash');
  });

  it('detects leading silence offset accurately while preserving a 2ms pre-roll', () => {
    const sampleRate = 1000;
    const data = new Float32Array(500);
    for (let i = 0; i < 50; i++) data[i] = 0.002;
    data[50] = 0.65;

    expect(
      detectLeadingSilenceOffset(
        { numberOfChannels: 1, sampleRate, length: data.length, getChannelData: () => data },
        0.015,
        0.002
      )
    ).toBeCloseTo(0.048, 4);

    const instant = new Float32Array(100);
    instant[0] = 0.9;
    expect(
      detectLeadingSilenceOffset(
        { numberOfChannels: 1, sampleRate, length: instant.length, getChannelData: () => instant },
        0.015,
        0.002
      )
    ).toBe(0);
  });

  it('reports 89 SFX in diagnostics and silently falls back on 404 or network error', async () => {
    const fallbacks: Array<{ kind: string; key: string }> = [];
    const failingFetch404 = (async () => ({ ok: false, status: 404 })) as unknown as typeof fetch;

    const engine404 = new ArcadeSoundEngine({
      storage: createMemoryStorage(),
      baseUrl: '/game/',
      fetchImpl: failingFetch404,
      onFallback: (kind, key) => fallbacks.push({ kind, key }),
    });

    expect(engine404.getDiagnostics().totalSfxCount).toBe(89);
    const loaded = await engine404.loadSfxSampleForTest('sandevistan', 2);
    expect(loaded).toBe(false);
    expect(engine404.isSfxFallbackActive('sandevistan', 2)).toBe(true);
    expect(fallbacks).toContainEqual({ kind: 'sfx', key: 'sandevistan' });
    expect(engine404.getDiagnostics().failedSfxCount).toBe(1);

    const throwingFetch = (async () => {
      throw new Error('Network offline');
    }) as unknown as typeof fetch;

    const engineOffline = new ArcadeSoundEngine({
      storage: createMemoryStorage(),
      fetchImpl: throwingFetch,
      onFallback: (kind, key) => fallbacks.push({ kind, key }),
    });

    await expect(engineOffline.loadSfxSampleForTest('silentSlash', 1)).resolves.toBe(false);
    expect(() => engineOffline.play('silentSlash')).not.toThrow();
  });

  it('auto-pauses on app background without mutating musicMuted and resumes cleanly on foreground', () => {
    let triggerBg: (() => void) | null = null;
    let triggerFg: (() => void) | null = null;
    let disposed = false;

    const engine = new ArcadeSoundEngine({
      storage: createMemoryStorage(),
      lifecycleSubscribe: (onBg, onFg) => {
        triggerBg = onBg;
        triggerFg = onFg;
        return () => {
          disposed = true;
        };
      },
    });

    expect(engine.isPausedForBackground()).toBe(false);
    expect(engine.getSettings().musicMuted).toBe(false);

    // Simulate switching app / locking phone screen
    triggerBg!();
    expect(engine.isPausedForBackground()).toBe(true);
    // User's explicit mute preference MUST remain untouched!
    expect(engine.getSettings().musicMuted).toBe(false);

    // Simulate returning to app
    triggerFg!();
    expect(engine.isPausedForBackground()).toBe(false);
    expect(engine.getSettings().musicMuted).toBe(false);

    // If user muted music explicitly, background/foreground cycle keeps it muted
    engine.setMusicMuted(true);
    triggerBg!();
    triggerFg!();
    expect(engine.getSettings().musicMuted).toBe(true);

    engine.disposeLifecycle();
    expect(disposed).toBe(true);
  });
});

interface MockAudioDeck extends AudioElementLike {
  duration: number;
  playCalls: string[];
  pauseCount: number;
  loadCount: number;
  setNextPlayOutcome: (outcome: 'resolve' | 'NotAllowedError' | 'AbortError' | 'NotSupportedError') => void;
  emitMediaError: (code: number) => void;
  emitEnded: () => void;
  emitTimeUpdate: () => void;
}

function createMockAudioDeck(): MockAudioDeck {
  let paused = true;
  let mediaError: { code: number } | null = null;
  let nextOutcome: 'resolve' | 'NotAllowedError' | 'AbortError' | 'NotSupportedError' = 'resolve';
  const listeners = new Map<string, Set<() => void>>();

  const deck: MockAudioDeck = {
    src: '',
    loop: false,
    preload: 'none',
    volume: 1,
    playbackRate: 1,
    currentTime: 0,
    duration: Number.NaN,
    playsInline: false,
    get paused() {
      return paused;
    },
    get error() {
      return mediaError;
    },
    playCalls: [],
    pauseCount: 0,
    loadCount: 0,
    setNextPlayOutcome(outcome) {
      nextOutcome = outcome;
    },
    emitMediaError(code) {
      mediaError = { code };
      paused = true;
      for (const fn of listeners.get('error') ?? []) fn();
    },
    emitEnded() {
      paused = true;
      for (const fn of listeners.get('ended') ?? []) fn();
    },
    emitTimeUpdate() {
      for (const fn of listeners.get('timeupdate') ?? []) fn();
    },
    play() {
      deck.playCalls.push(deck.src);
      const outcome = nextOutcome;
      nextOutcome = 'resolve';
      if (outcome === 'resolve') {
        mediaError = null;
        paused = false;
        return Promise.resolve();
      }
      paused = true;
      const err = new Error(outcome);
      err.name = outcome;
      return Promise.reject(err);
    },
    pause() {
      paused = true;
      deck.pauseCount += 1;
    },
    load() {
      deck.loadCount += 1;
    },
    addEventListener(type: string, listener: () => void) {
      if (!listeners.has(type)) listeners.set(type, new Set());
      listeners.get(type)!.add(listener);
    },
    removeEventListener(type: string, listener: () => void) {
      listeners.get(type)?.delete(listener);
    },
  };

  return deck;
}

const flushMicrotasks = () => new Promise<void>((resolve) => setTimeout(resolve, 0));

describe('Audio System — Mobile Autoplay Recovery & Persistent Music Deck', () => {
  it('NEVER falls back to sequencer on NotAllowedError or AbortError and plays real menu_1.mp3 on next gesture', async () => {
    const decks: MockAudioDeck[] = [];
    const fallbacks: Array<{ kind: string; key: string }> = [];
    const store = createMemoryStorage({
      [AUDIO_STORAGE_KEY]: JSON.stringify({
        version: AUDIO_SETTINGS_VERSION,
        musicMuted: false,
        sfxMuted: false,
        musicVolume: 0.42,
        sfxVolume: 0.82,
        soundPack: 'epic',
        trackSelection: { menu: 0, chess: 'random', boss: 'random' },
        sfxVariantMode: 'random',
      }),
    });

    const engine = new ArcadeSoundEngine({
      storage: store,
      baseUrl: '/board-breakers/',
      crossfadeDurationMs: 0,
      createAudioElement: () => {
        const d = createMockAudioDeck();
        decks.push(d);
        return d;
      },
      onFallback: (kind, key) => fallbacks.push({ kind, key }),
    });

    expect(decks).toHaveLength(2); // 2 pre-created reusable decks for dual-deck crossfade
    const deck = decks[0];

    // 1. Mobile browser rejects pointerdown gesture with NotAllowedError
    deck.setNextPlayOutcome('NotAllowedError');
    engine.unlockAudio();
    await flushMicrotasks();

    expect(fallbacks).toEqual([]);
    expect(engine.isMusicFallbackActive('menu')).toBe(false);
    expect(engine.getMusicPlaybackMode()).toBe('stopped');
    expect(engine.isPendingMusicUnlock()).toBe(true);

    // 2. Transient AbortError also must NOT blacklist menu_1.mp3 or launch sequencer
    deck.setNextPlayOutcome('AbortError');
    engine.unlockAudio();
    await flushMicrotasks();

    expect(fallbacks).toEqual([]);
    expect(engine.isMusicFallbackActive('menu')).toBe(false);
    expect(engine.getMusicPlaybackMode()).toBe('stopped');

    // 3. Subsequent valid mobile touchend/click gesture resolves -> plays real menu_1.mp3!
    deck.setNextPlayOutcome('resolve');
    engine.unlockAudio();
    await flushMicrotasks();

    const diag = engine.getDiagnostics();
    expect(diag.musicPlaybackMode).toBe('audio');
    expect(diag.pendingMusicUnlock).toBe(false);
    expect(diag.activeTrackPath).toBe('audio/music/menu_1.mp3');
    expect(diag.activeTrackTitle).toBe('Space City');
    expect(diag.activeTrackArtist).toBe('MintoDog');
    expect(diag.activeAudioSrc).toBe(
      `/board-breakers/audio/music/menu_1.mp3?v=${AUDIO_ASSET_CACHE_VERSION}`
    );
    expect(decks).toHaveLength(2); // strictly 2 pre-created decks reused across all retries
    expect(fallbacks).toEqual([]);
    engine.disposeLifecycle();
  });

  it('switching from random (menu_4) to Track 1 smoothly crossfades to menu_1.mp3 (Space City) with cache-busting query', async () => {
    const decks: MockAudioDeck[] = [];
    const engine = new ArcadeSoundEngine({
      storage: createMemoryStorage(),
      baseUrl: '/board-breakers/',
      randomFn: () => 0.5, // selects index 3 (menu_4.mp3 = Trace Agent) across 6 tracks initially
      crossfadeDurationMs: 0,
      createAudioElement: () => {
        const d = createMockAudioDeck();
        decks.push(d);
        return d;
      },
    });

    const deck = decks[0];
    engine.unlockAudio();
    await flushMicrotasks();

    expect(engine.getActiveTrackMeta('menu').path).toBe('audio/music/menu_4.mp3');
    expect(deck.src).toBe(`/board-breakers/audio/music/menu_4.mp3?v=${AUDIO_ASSET_CACHE_VERSION}`);
    expect(engine.getMusicPlaybackMode()).toBe('audio');

    // Simulate track partway through playback, then user clicks "Трек 1"
    deck.currentTime = 37.5;
    const prevPauses = deck.pauseCount;

    const chosen = engine.setTrackChoice('menu', 0);
    await flushMicrotasks();

    expect(chosen.path).toBe('audio/music/menu_1.mp3');
    expect(chosen.title).toBe('Space City');
    expect(chosen.artist).toBe('MintoDog');
    expect(deck.pauseCount).toBeGreaterThan(prevPauses);
    expect(deck.currentTime).toBe(0);
    expect(engine.getDiagnostics().activeAudioSrc).toBe(
      `/board-breakers/audio/music/menu_1.mp3?v=${AUDIO_ASSET_CACHE_VERSION}`
    );
    expect(engine.getDiagnostics().activeTrackPath).toBe('audio/music/menu_1.mp3');
    expect(engine.getMusicPlaybackMode()).toBe('audio');
    expect(decks).toHaveLength(2); // strictly 2 reusable decks

    // Switching to menu Track 5 loads Subspace (Vitalezzz) with ?v= cache-busting query
    const track5 = engine.setTrackChoice('menu', 4);
    await flushMicrotasks();
    expect(track5.title).toBe('Subspace');
    expect(track5.artist).toBe('Vitalezzz');
    expect(engine.getDiagnostics().activeAudioSrc).toBe(
      `/board-breakers/audio/music/menu_5.mp3?v=${AUDIO_ASSET_CACHE_VERSION}`
    );
    engine.disposeLifecycle();
  });

  it('appends cache-busting ?v= query when fetching SFX studio MP3 samples', async () => {
    const requestedUrls: string[] = [];
    const spyingFetch = (async (input: RequestInfo | URL) => {
      requestedUrls.push(String(input));
      return { ok: false, status: 404 } as Response;
    }) as unknown as typeof fetch;

    const engine = new ArcadeSoundEngine({
      storage: createMemoryStorage(),
      baseUrl: '/board-breakers/',
      fetchImpl: spyingFetch,
    });

    await engine.loadSfxSampleForTest('minigun', 0);
    await engine.loadSfxSampleForTest('sniperShot', 1);
    await engine.loadSfxSampleForTest('armCannon', 2);

    expect(requestedUrls).toEqual([
      `/board-breakers/audio/sfx/minigun_1.mp3?v=${AUDIO_ASSET_CACHE_VERSION}`,
      `/board-breakers/audio/sfx/sniperShot_2.mp3?v=${AUDIO_ASSET_CACHE_VERSION}`,
      `/board-breakers/audio/sfx/armCannon_3.mp3?v=${AUDIO_ASSET_CACHE_VERSION}`,
    ]);
  });

  it('ignores MEDIA_ERR_ABORTED (code 1) and only activates fallback on genuine media load errors (code 4)', async () => {
    const decks: MockAudioDeck[] = [];
    const fallbacks: Array<{ kind: string; key: string }> = [];
    const engine = new ArcadeSoundEngine({
      storage: createMemoryStorage(),
      baseUrl: '/board-breakers/',
      randomFn: () => 0.0, // index 0 = menu_1.mp3
      createAudioElement: () => {
        const d = createMockAudioDeck();
        decks.push(d);
        return d;
      },
      onFallback: (kind, key) => fallbacks.push({ kind, key }),
    });

    const deck = decks[0];
    engine.unlockAudio();
    await flushMicrotasks();

    // Code 1 (MEDIA_ERR_ABORTED) -> ignored!
    deck.emitMediaError(1);
    expect(fallbacks).toEqual([]);
    expect(engine.isMusicFallbackActive('menu')).toBe(false);

    // Code 4 (MEDIA_ERR_SRC_NOT_SUPPORTED / 404) -> genuine fallback recorded!
    deck.emitMediaError(4);
    expect(fallbacks).toEqual([{ kind: 'music', key: 'audio/music/menu_1.mp3' }]);
    expect(engine.isMusicFallbackActive('menu')).toBe(true);

    // Explicit user click on Track 1 clears blacklist so user can retry real MP3
    engine.setTrackChoice('menu', 0);
    await flushMicrotasks();
    expect(engine.isMusicFallbackActive('menu')).toBe(false);
    expect(engine.getMusicPlaybackMode()).toBe('audio');
  });

  it('honest Random mode sets loop=false, auto-advances on ended without repeat, preserves Boss Phase 2 playbackRate 1.08x, and notifies UI', async () => {
    const decks: MockAudioDeck[] = [];
    let randStep = 0;
    const randSeq = [0.0, 0.0, 0.5, 0.8];
    const engine = new ArcadeSoundEngine({
      storage: createMemoryStorage(),
      baseUrl: '/board-breakers/',
      randomFn: () => randSeq[randStep++ % randSeq.length],
      crossfadeDurationMs: 0,
      createAudioElement: () => {
        const d = createMockAudioDeck();
        decks.push(d);
        return d;
      },
    });
    const getActiveMockDeck = () =>
      decks.find((d) => d.src === engine.getDiagnostics().activeAudioSrc) ?? decks[0];
    let notifyCount = 0;
    const unsub = engine.subscribe(() => {
      notifyCount += 1;
    });

    // Switch to Boss mood with Phase 2 intensity in default 'random' mode
    engine.setMusicMood('boss');
    engine.setBossIntensity(true);
    engine.unlockAudio();
    await flushMicrotasks();

    const firstDeck = getActiveMockDeck();
    expect(firstDeck.loop).toBe(false);
    expect(firstDeck.playbackRate).toBe(1.08);
    const firstPath = engine.getActiveTrackMeta('boss').path;
    const prevNotify = notifyCount;

    // Track ends -> auto-advances to a DIFFERENT track, preserving 1.08x speed & notifying UI!
    firstDeck.emitEnded();
    await flushMicrotasks();

    const secondDeck = getActiveMockDeck();
    const secondPath = engine.getActiveTrackMeta('boss').path;
    expect(secondPath).not.toBe(firstPath);
    expect(secondDeck.loop).toBe(false);
    expect(secondDeck.playbackRate).toBe(1.08);
    expect(notifyCount).toBeGreaterThan(prevNotify);

    // Selecting a fixed track (Track 2) sets loop=true and ignores ended auto-advance
    engine.setTrackChoice('boss', 1);
    await flushMicrotasks();
    const fixedDeck = getActiveMockDeck();
    expect(fixedDeck.loop).toBe(true);
    const fixedPath = engine.getActiveTrackMeta('boss').path;
    fixedDeck.emitEnded();
    await flushMicrotasks();
    expect(engine.getActiveTrackMeta('boss').path).toBe(fixedPath);

    unsub();
    engine.disposeLifecycle();
  });

  it('manages custom tracks (validation, builtin/mixed/custom sources, auto-switch on first track, ObjectURL revoke hygiene)', async () => {
    expect(stripAudioFileExtension('Boss_Theme.mp3')).toBe('Boss_Theme');
    expect(validateCustomAudioFile({ name: 'notes.txt', size: 100, type: 'text/plain' }).ok).toBe(false);
    expect(
      validateCustomAudioFile({ name: 'huge.mp3', size: MAX_CUSTOM_TRACK_BYTES + 1, type: 'audio/mpeg' }).ok
    ).toBe(false);
    expect(validateCustomAudioFile({ name: 'song.m4a', size: 2048, type: 'audio/mp4' }).ok).toBe(true);

    const customStore = createMemoryCustomTracksStore();
    const createdUrls: string[] = [];
    const revokedUrls: string[] = [];
    let urlCounter = 1;
    const decks: MockAudioDeck[] = [];

    const engine = new ArcadeSoundEngine({
      storage: createMemoryStorage(),
      baseUrl: '/board-breakers/',
      crossfadeDurationMs: 0,
      customTracksStore: customStore,
      createObjectUrl: () => {
        const u = `blob:test-track-${urlCounter++}`;
        createdUrls.push(u);
        return u;
      },
      revokeObjectUrl: (u) => {
        revokedUrls.push(u);
      },
      createAudioElement: () => {
        const d = createMockAudioDeck();
        decks.push(d);
        return d;
      },
    });
    engine.unlockAudio();
    await flushMicrotasks();

    // Switch to 'custom' with 0 custom tracks -> graceful fallback to built-in music
    engine.setPlaylistSource('custom');
    await flushMicrotasks();
    expect(engine.isCustomFallbackActive('menu')).toBe(true);
    expect(engine.getActiveTrackMeta('menu').source).toBe('builtin');

    // Add first custom track -> immediately auto-switches playback to new custom track!
    const blob1 = new Blob([new Uint8Array([1, 2, 3, 4])], { type: 'audio/mpeg' });
    const addRes = await engine.addCustomTracks([{ name: 'My_Cyber_Loop.mp3', blob: blob1 }], 'all');
    await flushMicrotasks();

    expect(addRes.added).toHaveLength(1);
    expect(addRes.errors).toEqual([]);
    expect(engine.isCustomFallbackActive('menu')).toBe(false);
    expect(engine.getActiveTrackMeta('menu').source).toBe('custom');
    expect(engine.getActiveTrackMeta('menu').title).toBe('My_Cyber_Loop');
    expect(engine.getDiagnostics().activeAudioSrc).toBe('blob:test-track-1');
    expect(createdUrls).toEqual(['blob:test-track-1']);

    // Selecting this specific custom track sets loop=true without recreating URL
    const trackId = addRes.added[0].id;
    engine.setTrackChoice('menu', `custom:${trackId}`);
    await flushMicrotasks();
    expect(engine.getDiagnostics().deckLoop).toBe(true);

    // Switching back to 'builtin' revokes the custom ObjectURL cleanly!
    engine.setPlaylistSource('builtin');
    await flushMicrotasks();
    expect(engine.getActiveTrackMeta('menu').source).toBe('builtin');
    expect(revokedUrls).toEqual(['blob:test-track-1']);

    // Switch to 'custom' again, then delete the active track -> revokes URL & falls back cleanly
    engine.setPlaylistSource('custom');
    await flushMicrotasks();
    expect(createdUrls).toEqual(['blob:test-track-1', 'blob:test-track-2']);

    await engine.deleteCustomTrack(trackId);
    await flushMicrotasks();
    expect(engine.getCustomTracks()).toHaveLength(0);
    expect(engine.isCustomFallbackActive('menu')).toBe(true);
    expect(revokedUrls).toEqual(createdUrls); // 100% zero leaked ObjectURLs!

    engine.disposeLifecycle();
  });

  it('performs smooth dual-deck crossfade across modes/tracks, early random transition via timeupdate, ignores outgoing ended, defers custom ObjectURL revoke, and cancels cleanly on mute/background', async () => {
    const customStore = createMemoryCustomTracksStore();
    const createdUrls: string[] = [];
    const revokedUrls: string[] = [];
    let urlCounter = 1;
    const decks: MockAudioDeck[] = [];
    let triggerBg: (() => void) | null = null;
    let triggerFg: (() => void) | null = null;

    const waitMs = (ms: number) => new Promise<void>((resolve) => setTimeout(resolve, ms));

    const engine = new ArcadeSoundEngine({
      storage: createMemoryStorage({
        [AUDIO_STORAGE_KEY]: JSON.stringify({
          version: AUDIO_SETTINGS_VERSION,
          musicMuted: false,
          sfxMuted: false,
          musicVolume: 0.5,
          sfxVolume: 0.8,
          soundPack: 'epic',
          trackSelection: { menu: 'random', chess: 'random', boss: 'random' },
          sfxVariantMode: 'random',
          playlistSource: 'builtin',
        }),
      }),
      baseUrl: '/board-breakers/',
      crossfadeDurationMs: 120,
      randomFn: () => 0.0,
      customTracksStore: customStore,
      createObjectUrl: () => {
        const u = `blob:xfade-${urlCounter++}`;
        createdUrls.push(u);
        return u;
      },
      revokeObjectUrl: (u) => {
        revokedUrls.push(u);
      },
      lifecycleSubscribe: (onBg, onFg) => {
        triggerBg = onBg;
        triggerFg = onFg;
        return () => {};
      },
      createAudioElement: () => {
        const d = createMockAudioDeck();
        decks.push(d);
        return d;
      },
    });

    expect(decks).toHaveLength(2);
    const [deckA, deckB] = decks;

    // 1. Initial unlock fades in Deck A smoothly from 0 -> 0.5
    engine.unlockAudio();
    await flushMicrotasks();
    expect(deckA.paused).toBe(false);
    expect(deckA.volume).toBeLessThan(0.5);
    await waitMs(170);
    expect(deckA.volume).toBeCloseTo(0.5, 2);

    // 2. Switching mode (Menu -> Boss Phase 2) crossfades Deck A out while Deck B fades in with 1.08x rate!
    engine.setMusicMood('boss');
    engine.setBossIntensity(true);
    await flushMicrotasks();

    expect(deckA.paused).toBe(false); // outgoing deck still fading out
    expect(deckB.paused).toBe(false); // incoming deck simultaneously fading in
    expect(deckB.playbackRate).toBe(1.08);
    expect(deckB.volume).toBeLessThan(0.5);

    // Mid-crossfade: both decks active with smooth intermediate volumes
    await waitMs(55);
    expect(deckA.volume).toBeLessThan(0.5);
    expect(deckB.volume).toBeGreaterThan(0);

    // Outgoing Deck A firing 'ended' mid-fade MUST be strictly ignored (must NOT skip Deck B!)
    const bossTrackOnB = engine.getActiveTrackMeta('boss').path;
    deckA.emitEnded();
    await flushMicrotasks();
    expect(engine.getActiveTrackMeta('boss').path).toBe(bossTrackOnB);
    expect(deckA.paused).toBe(true);
    expect(deckA.volume).toBe(0);

    // Finish Deck B fade-in
    await waitMs(120);
    expect(deckB.volume).toBeCloseTo(0.5, 2);

    // 3. Early 'random' crossfade via timeupdate (~1.9s before end when duration > 6s)
    // Short tracks (<= 6s) do NOT trigger early crossfade
    deckB.duration = 5.0;
    deckB.currentTime = 4.0;
    deckB.emitTimeUpdate();
    await flushMicrotasks();
    expect(engine.getActiveTrackMeta('boss').path).toBe(bossTrackOnB);

    // Normal track (> 6s) at 1.5s remaining triggers seamless early crossfade onto Deck A!
    deckB.duration = 120;
    deckB.currentTime = 118.4;
    deckB.emitTimeUpdate();
    await flushMicrotasks();

    const nextBossTrackOnA = engine.getActiveTrackMeta('boss').path;
    expect(nextBossTrackOnA).not.toBe(bossTrackOnB);
    expect(deckA.paused).toBe(false);
    expect(deckA.playbackRate).toBe(1.08);
    expect(deckB.paused).toBe(false); // fading out smoothly
    await waitMs(180);
    expect(deckB.paused).toBe(true);
    expect(deckB.volume).toBe(0);
    expect(deckA.volume).toBeCloseTo(0.5, 2);

    // 4. Custom track ObjectURL stays alive during fade-out and is revoked ONLY after fade-out finishes
    const blob = new Blob([new Uint8Array([9, 8, 7, 6])], { type: 'audio/mpeg' });
    await engine.addCustomTracks([{ name: 'Fade_Test.mp3', blob }], 'all');
    engine.setPlaylistSource('custom');
    await flushMicrotasks();
    await waitMs(180);
    expect(createdUrls).toEqual(['blob:xfade-1']);
    expect(revokedUrls).toEqual([]);

    // Switch back to builtin -> crossfade begins; custom ObjectURL must NOT be revoked immediately!
    engine.setPlaylistSource('builtin');
    await flushMicrotasks();
    expect(revokedUrls).toEqual([]);

    // Once fade-out finishes, custom ObjectURL IS revoked (0 leaks!)
    await waitMs(180);
    expect(revokedUrls).toEqual(['blob:xfade-1']);

    // 5. Immediate mute mid-crossfade halts both decks at volume=0 with ZERO volume pop-up afterwards
    engine.setMusicMood('chess');
    await flushMicrotasks();
    engine.setMusicMuted(true);
    expect(deckA.paused).toBe(true);
    expect(deckB.paused).toBe(true);
    expect(deckA.volume).toBe(0);
    expect(deckB.volume).toBe(0);
    await waitMs(180);
    expect(deckA.volume).toBe(0);
    expect(deckB.volume).toBe(0);

    // 6. Unmute + background pause mid-crossfade also stops cleanly with zero pop-up
    engine.setMusicMuted(false);
    await flushMicrotasks();
    await waitMs(160);
    engine.setMusicMood('menu');
    await flushMicrotasks();
    triggerBg!();
    expect(deckA.paused).toBe(true);
    expect(deckB.paused).toBe(true);
    expect(deckA.volume).toBe(0);
    expect(deckB.volume).toBe(0);
    await waitMs(180);
    expect(deckA.volume).toBe(0);
    expect(deckB.volume).toBe(0);

    triggerFg!();
    await flushMicrotasks();
    expect(revokedUrls).toEqual(createdUrls);
    engine.disposeLifecycle();
  });
});

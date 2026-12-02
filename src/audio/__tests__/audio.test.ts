import { describe, expect, it } from 'vitest';
import {
  AUDIO_SETTINGS_VERSION,
  AUDIO_STORAGE_KEY,
  DEFAULT_AUDIO_SETTINGS,
  LEGACY_MUTE_KEY,
  StorageLike,
  clampVolume,
  loadAudioSettings,
  resolveAudioAssetUrl,
} from '../audioSettings';
import {
  ALL_MUSIC_TRACK_PATHS,
  ALL_SFX_ASSET_PATHS,
  ArcadeSoundEngine,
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

  it('catalogs all 9 music tracks (incl. Brute Force) & 53 studio SFX and resolves BASE_URL cleanly', () => {
    expect(ALL_MUSIC_TRACK_PATHS).toHaveLength(9);
    expect(MUSIC_TRACK_CATALOG.chess[0].title).toBe('Brute Force');
    expect(MUSIC_TRACK_CATALOG.chess[0].artist).toBe('Vitalezzz');
    expect(Object.keys(SFX_VARIANT_PATHS)).toHaveLength(17);
    expect(Object.values(SFX_VARIANT_PATHS).every((arr) => arr.length === 3)).toBe(true);
    expect(ALL_SFX_ASSET_PATHS).toHaveLength(53);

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

  it('switches per-mode tracks (1 / 2 / 3 / random) and avoids repeating current track on random roll', () => {
    const store = createMemoryStorage();
    const engine = new ArcadeSoundEngine({ storage: store, randomFn: () => 0.0 });

    engine.setTrackChoice('menu', 1);
    expect(engine.getActiveTrackMeta('menu').title).toBe('Undead Cyborg');
    expect(engine.getTrackChoice('menu')).toBe(1);

    const rolled1 = engine.setTrackChoice('menu', 'random');
    expect(engine.getTrackChoice('menu')).toBe('random');
    expect(rolled1.index).toBe(0);

    const rolled2 = engine.setTrackChoice('menu', 'random');
    expect(rolled2.index).toBe(1);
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

  it('reports 53 SFX in diagnostics and silently falls back on 404 or network error', async () => {
    const fallbacks: Array<{ kind: string; key: string }> = [];
    const failingFetch404 = (async () => ({ ok: false, status: 404 })) as unknown as typeof fetch;

    const engine404 = new ArcadeSoundEngine({
      storage: createMemoryStorage(),
      baseUrl: '/game/',
      fetchImpl: failingFetch404,
      onFallback: (kind, key) => fallbacks.push({ kind, key }),
    });

    expect(engine404.getDiagnostics().totalSfxCount).toBe(53);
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

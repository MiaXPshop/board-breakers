export type SoundPack = 'epic' | 'classic';
export type MusicMood = 'menu' | 'chess' | 'boss';
export type TrackIndex = 0 | 1 | 2 | 3 | 4 | 5;
export type SfxVariantIndex = 0 | 1 | 2;
export type PlaylistSource = 'builtin' | 'mixed' | 'custom';
export type CustomTrackChoice = `custom:${string}`;
export type TrackChoice = TrackIndex | 'random' | CustomTrackChoice;
export type TrackPreferences = Record<MusicMood, TrackChoice>;
export type SfxVariantMode = 'random' | SfxVariantIndex;

export const AUDIO_SETTINGS_VERSION = 2;
export const AUDIO_ASSET_CACHE_VERSION = '1.5.0-1';

export interface AudioSettings {
  version: number;
  musicMuted: boolean;
  sfxMuted: boolean;
  musicVolume: number; // 0..1
  sfxVolume: number; // 0..1
  soundPack: SoundPack;
  playlistSource: PlaylistSource;
  trackSelection: TrackPreferences;
  sfxVariantMode: SfxVariantMode;
}

export const AUDIO_STORAGE_KEY = 'board_breakers_audio_settings';
export const LEGACY_MUTE_KEY = 'board_breakers_muted';

export const DEFAULT_TRACK_PREFERENCES: TrackPreferences = {
  menu: 'random',
  chess: 'random',
  boss: 'random',
};

export const DEFAULT_AUDIO_SETTINGS: AudioSettings = {
  version: AUDIO_SETTINGS_VERSION,
  musicMuted: false,
  sfxMuted: false,
  musicVolume: 0.42,
  sfxVolume: 0.82,
  soundPack: 'epic',
  playlistSource: 'builtin',
  trackSelection: { ...DEFAULT_TRACK_PREFERENCES },
  sfxVariantMode: 'random',
};

export function clampVolume(value: number): number {
  if (!Number.isFinite(value)) return 0.5;
  return Math.max(0, Math.min(1, Math.round(value * 100) / 100));
}

export function isCustomTrackChoice(value: unknown): value is CustomTrackChoice {
  return typeof value === 'string' && value.startsWith('custom:') && value.length > 7;
}

export function isValidPlaylistSource(value: unknown): value is PlaylistSource {
  return value === 'builtin' || value === 'mixed' || value === 'custom';
}

export function isValidTrackChoice(value: unknown): value is TrackChoice {
  return (
    value === 0 ||
    value === 1 ||
    value === 2 ||
    value === 3 ||
    value === 4 ||
    value === 5 ||
    value === 'random' ||
    isCustomTrackChoice(value)
  );
}

export function isValidSfxVariantMode(value: unknown): value is SfxVariantMode {
  return value === 0 || value === 1 || value === 2 || value === 'random';
}

export function cloneAudioSettings(settings: AudioSettings): AudioSettings {
  return {
    ...settings,
    trackSelection: { ...settings.trackSelection },
  };
}

export interface StorageLike {
  getItem(key: string): string | null;
  setItem(key: string, value: string): void;
}

export function loadAudioSettings(storage?: StorageLike | null): AudioSettings {
  const store = storage ?? (typeof window !== 'undefined' ? safeGetLocalStorage() : null);
  if (!store) return cloneAudioSettings(DEFAULT_AUDIO_SETTINGS);

  try {
    const raw = store.getItem(AUDIO_STORAGE_KEY);
    if (raw) {
      const parsed = JSON.parse(raw) as Partial<AudioSettings>;
      const storedVersion = typeof parsed.version === 'number' ? parsed.version : 1;
      const needsV2TrackReset = storedVersion < AUDIO_SETTINGS_VERSION;

      const rawTracks =
        !needsV2TrackReset && parsed.trackSelection && typeof parsed.trackSelection === 'object'
          ? (parsed.trackSelection as Partial<Record<MusicMood, unknown>>)
          : {};

      return {
        version: AUDIO_SETTINGS_VERSION,
        musicMuted:
          typeof parsed.musicMuted === 'boolean'
            ? parsed.musicMuted
            : DEFAULT_AUDIO_SETTINGS.musicMuted,
        sfxMuted:
          typeof parsed.sfxMuted === 'boolean'
            ? parsed.sfxMuted
            : DEFAULT_AUDIO_SETTINGS.sfxMuted,
        musicVolume:
          typeof parsed.musicVolume === 'number'
            ? clampVolume(parsed.musicVolume)
            : DEFAULT_AUDIO_SETTINGS.musicVolume,
        sfxVolume:
          typeof parsed.sfxVolume === 'number'
            ? clampVolume(parsed.sfxVolume)
            : DEFAULT_AUDIO_SETTINGS.sfxVolume,
        soundPack:
          parsed.soundPack === 'classic' || parsed.soundPack === 'epic'
            ? parsed.soundPack
            : DEFAULT_AUDIO_SETTINGS.soundPack,
        playlistSource: isValidPlaylistSource(parsed.playlistSource)
          ? parsed.playlistSource
          : DEFAULT_AUDIO_SETTINGS.playlistSource,
        trackSelection: {
          menu: isValidTrackChoice(rawTracks.menu)
            ? rawTracks.menu
            : DEFAULT_TRACK_PREFERENCES.menu,
          chess: isValidTrackChoice(rawTracks.chess)
            ? rawTracks.chess
            : DEFAULT_TRACK_PREFERENCES.chess,
          boss: isValidTrackChoice(rawTracks.boss)
            ? rawTracks.boss
            : DEFAULT_TRACK_PREFERENCES.boss,
        },
        sfxVariantMode: isValidSfxVariantMode(parsed.sfxVariantMode)
          ? parsed.sfxVariantMode
          : DEFAULT_AUDIO_SETTINGS.sfxVariantMode,
      };
    }

    // Smooth migration from legacy single-button mute key
    if (store.getItem(LEGACY_MUTE_KEY) === '1') {
      return {
        ...cloneAudioSettings(DEFAULT_AUDIO_SETTINGS),
        musicMuted: true,
        sfxMuted: true,
      };
    }
  } catch {
    // Corrupted JSON or blocked storage -> safe defaults
  }

  return cloneAudioSettings(DEFAULT_AUDIO_SETTINGS);
}

export function saveAudioSettings(
  settings: AudioSettings,
  storage?: StorageLike | null
): void {
  const store = storage ?? (typeof window !== 'undefined' ? safeGetLocalStorage() : null);
  if (!store) return;
  try {
    store.setItem(
      AUDIO_STORAGE_KEY,
      JSON.stringify({
        ...settings,
        version: AUDIO_SETTINGS_VERSION,
      })
    );
  } catch {
    // Ignore quota / privacy mode restrictions
  }
}

export function resolveAudioAssetUrl(relativePath: string, baseUrl?: string): string {
  const base = (baseUrl ?? import.meta.env.BASE_URL) || './';
  const cleanBase = base.endsWith('/') ? base : `${base}/`;
  const cleanPath = relativePath.replace(/^\/+/, '');
  return `${cleanBase}${cleanPath}`;
}

/**
 * Appends a lightweight cache-busting query string (`?v=...`) to runtime audio URLs
 * without mutating clean catalog paths or breaking Vite BASE_URL / Capacitor WebView paths.
 */
export function appendAudioCacheVersion(
  url: string,
  version: string | null = AUDIO_ASSET_CACHE_VERSION
): string {
  if (!version) return url;
  if (/[?&]v=/.test(url)) return url;
  const sep = url.includes('?') ? '&' : '?';
  return `${url}${sep}v=${encodeURIComponent(version)}`;
}

function safeGetLocalStorage(): StorageLike | null {
  try {
    return window.localStorage;
  } catch {
    return null;
  }
}

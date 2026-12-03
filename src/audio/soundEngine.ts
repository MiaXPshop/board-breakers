import { SfxName } from '../engine/types';
import {
  AUDIO_ASSET_CACHE_VERSION,
  AUDIO_SETTINGS_VERSION,
  AUDIO_STORAGE_KEY,
  AudioSettings,
  MusicMood,
  SfxVariantIndex,
  SfxVariantMode,
  SoundPack,
  StorageLike,
  TrackChoice,
  TrackIndex,
  appendAudioCacheVersion,
  clampVolume,
  cloneAudioSettings,
  loadAudioSettings,
  resolveAudioAssetUrl,
  saveAudioSettings,
} from './audioSettings';
import { playClassicSfx } from './classicSynth';
import { DarksynthSequencer } from './darksynthSequencer';
import { EpicSynthEngine } from './epicSynth';
import { subscribeAppLifecycle } from '../platform/device';

export interface MusicTrackMeta {
  index: TrackIndex;
  path: string;
  title: string;
  artist: string;
  bpm?: number;
}

export const MUSIC_TRACK_CATALOG: Record<MusicMood, readonly MusicTrackMeta[]> = {
  menu: [
    {
      index: 0,
      path: 'audio/music/menu_1.mp3',
      title: 'Space City',
      artist: 'MintoDog',
      bpm: 115,
    },
    {
      index: 1,
      path: 'audio/music/menu_2.mp3',
      title: 'Undead Cyborg',
      artist: 'Alexandr Zhelanov',
    },
    {
      index: 2,
      path: 'audio/music/menu_3.mp3',
      title: 'Set Fire to Reality',
      artist: 'ColdOneK',
    },
    {
      index: 3,
      path: 'audio/music/menu_4.mp3',
      title: 'Trace Agent',
      artist: 'Vitalezzz',
    },
    {
      index: 4,
      path: 'audio/music/menu_5.mp3',
      title: 'Subspace',
      artist: 'Vitalezzz',
    },
    {
      index: 5,
      path: 'audio/music/menu_6.mp3',
      title: 'Dark Things',
      artist: 'iamoneabe',
    },
  ],
  chess: [
    {
      index: 0,
      path: 'audio/music/chess_1.mp3',
      title: 'Brute Force',
      artist: 'Vitalezzz',
    },
    {
      index: 1,
      path: 'audio/music/chess_2.mp3',
      title: 'Cyber Power',
      artist: 'Bogart VGM',
    },
    {
      index: 2,
      path: 'audio/music/chess_3.mp3',
      title: 'Cyberpunk Beauty',
      artist: 'Tarush Singhal',
    },
    {
      index: 3,
      path: 'audio/music/chess_4.mp3',
      title: 'Virtual Rush',
      artist: 'Vitalezzz',
    },
    {
      index: 4,
      path: 'audio/music/chess_5.mp3',
      title: 'Urban Battle',
      artist: 'MintoDog',
      bpm: 135,
    },
    {
      index: 5,
      path: 'audio/music/chess_6.mp3',
      title: 'Trance Battle',
      artist: 'MintoDog',
      bpm: 140,
    },
  ],
  boss: [
    {
      index: 0,
      path: 'audio/music/boss_1.mp3',
      title: 'Trance Boss Battle',
      artist: 'MintoDog',
      bpm: 150,
    },
    {
      index: 1,
      path: 'audio/music/boss_2.mp3',
      title: 'Heat Boss Battle',
      artist: 'MintoDog',
      bpm: 165,
    },
    {
      index: 2,
      path: 'audio/music/boss_3.mp3',
      title: 'Industrial Overdrive',
      artist: 'Alexandr Zhelanov',
    },
    {
      index: 3,
      path: 'audio/music/boss_4.mp3',
      title: 'Urban Boss Battle',
      artist: 'MintoDog',
      bpm: 135,
    },
    {
      index: 4,
      path: 'audio/music/boss_5.mp3',
      title: 'Heavy Boss Battle',
      artist: 'MintoDog',
      bpm: 200,
    },
    {
      index: 5,
      path: 'audio/music/boss_6.mp3',
      title: 'Hard Boss Battle',
      artist: 'MintoDog',
      bpm: 210,
    },
  ],
};

/** Default track path per mood (track 1 of 6) */
export const MUSIC_TRACK_PATHS: Record<MusicMood, string> = {
  menu: MUSIC_TRACK_CATALOG.menu[0].path,
  chess: MUSIC_TRACK_CATALOG.chess[0].path,
  boss: MUSIC_TRACK_CATALOG.boss[0].path,
};

export const ALL_MUSIC_TRACK_PATHS: readonly string[] = [
  ...MUSIC_TRACK_CATALOG.menu.map((t) => t.path),
  ...MUSIC_TRACK_CATALOG.chess.map((t) => t.path),
  ...MUSIC_TRACK_CATALOG.boss.map((t) => t.path),
];

/** 3 distinct studio-grade variants for every one of the 28 SfxName events (84 primary variants + 2 v1 layers = 86 files) */
export const SFX_VARIANT_PATHS: Record<SfxName, readonly [string, string, string]> = {
  sandevistan: [
    'audio/sfx/sandevistan_1.mp3',
    'audio/sfx/sandevistan_2.mp3',
    'audio/sfx/sandevistan_3.mp3',
  ],
  move: ['audio/sfx/move_1.mp3', 'audio/sfx/move_2.mp3', 'audio/sfx/move_3.mp3'],
  capture: ['audio/sfx/capture_1.mp3', 'audio/sfx/capture_2.mp3', 'audio/sfx/capture_3.mp3'],
  bossHit: ['audio/sfx/bossHit_1.mp3', 'audio/sfx/bossHit_2.mp3', 'audio/sfx/bossHit_3.mp3'],
  laser: ['audio/sfx/laser_1.mp3', 'audio/sfx/laser_2.mp3', 'audio/sfx/laser_3.mp3'],
  bossLaser: ['audio/sfx/bossLaser_1.mp3', 'audio/sfx/bossLaser_2.mp3', 'audio/sfx/bossLaser_3.mp3'],
  silentSlash: [
    'audio/sfx/silentSlash_1.mp3',
    'audio/sfx/silentSlash_2.mp3',
    'audio/sfx/silentSlash_3.mp3',
  ],
  shadowStep: [
    'audio/sfx/shadowStep_1.mp3',
    'audio/sfx/shadowStep_2.mp3',
    'audio/sfx/shadowStep_3.mp3',
  ],
  harpoon: ['audio/sfx/harpoon_1.mp3', 'audio/sfx/harpoon_2.mp3', 'audio/sfx/harpoon_3.mp3'],
  obsidian: ['audio/sfx/obsidian_1.mp3', 'audio/sfx/obsidian_2.mp3', 'audio/sfx/obsidian_3.mp3'],
  choke: ['audio/sfx/choke_1.mp3', 'audio/sfx/choke_2.mp3', 'audio/sfx/choke_3.mp3'],
  bossRoar: ['audio/sfx/bossRoar_1.mp3', 'audio/sfx/bossRoar_2.mp3', 'audio/sfx/bossRoar_3.mp3'],
  revive: ['audio/sfx/revive_1.mp3', 'audio/sfx/revive_2.mp3', 'audio/sfx/revive_3.mp3'],
  dodge: ['audio/sfx/dodge_1.mp3', 'audio/sfx/dodge_2.mp3', 'audio/sfx/dodge_3.mp3'],
  victory: ['audio/sfx/victory_1.mp3', 'audio/sfx/victory_2.mp3', 'audio/sfx/victory_3.mp3'],
  defeat: ['audio/sfx/defeat_1.mp3', 'audio/sfx/defeat_2.mp3', 'audio/sfx/defeat_3.mp3'],
  uiClick: ['audio/sfx/uiClick_1.mp3', 'audio/sfx/uiClick_2.mp3', 'audio/sfx/uiClick_3.mp3'],
  iceFreeze: ['audio/sfx/iceFreeze_1.mp3', 'audio/sfx/iceFreeze_2.mp3', 'audio/sfx/iceFreeze_3.mp3'],
  explosion: ['audio/sfx/explosion_1.mp3', 'audio/sfx/explosion_2.mp3', 'audio/sfx/explosion_3.mp3'],
  sniperShot: [
    'audio/sfx/sniperShot_1.mp3',
    'audio/sfx/sniperShot_2.mp3',
    'audio/sfx/sniperShot_3.mp3',
  ],
  minigun: ['audio/sfx/minigun_1.mp3', 'audio/sfx/minigun_2.mp3', 'audio/sfx/minigun_3.mp3'],
  lightning: ['audio/sfx/lightning_1.mp3', 'audio/sfx/lightning_2.mp3', 'audio/sfx/lightning_3.mp3'],
  webSnap: ['audio/sfx/webSnap_1.mp3', 'audio/sfx/webSnap_2.mp3', 'audio/sfx/webSnap_3.mp3'],
  disguise: ['audio/sfx/disguise_1.mp3', 'audio/sfx/disguise_2.mp3', 'audio/sfx/disguise_3.mp3'],
  hypnosis: ['audio/sfx/hypnosis_1.mp3', 'audio/sfx/hypnosis_2.mp3', 'audio/sfx/hypnosis_3.mp3'],
  waterWind: ['audio/sfx/waterWind_1.mp3', 'audio/sfx/waterWind_2.mp3', 'audio/sfx/waterWind_3.mp3'],
  buffFestive: [
    'audio/sfx/buffFestive_1.mp3',
    'audio/sfx/buffFestive_2.mp3',
    'audio/sfx/buffFestive_3.mp3',
  ],
  corpseBite: [
    'audio/sfx/corpseBite_1.mp3',
    'audio/sfx/corpseBite_2.mp3',
    'audio/sfx/corpseBite_3.mp3',
  ],
};

/** Optional secondary studio MP3 layer per variant (preserved for Variant 1 of harpoon & bossRoar) */
export const SFX_VARIANT_LAYER_PATHS: Partial<
  Record<SfxName, readonly [string | null, string | null, string | null]>
> = {
  harpoon: ['audio/sfx/harpoon_1_layer.mp3', null, null],
  bossRoar: ['audio/sfx/bossRoar_1_layer.mp3', null, null],
};

/** Backward-compatible Variant 1 map */
export const SFX_SAMPLE_PATHS: Record<SfxName, string> = {
  move: SFX_VARIANT_PATHS.move[0],
  capture: SFX_VARIANT_PATHS.capture[0],
  bossHit: SFX_VARIANT_PATHS.bossHit[0],
  sandevistan: SFX_VARIANT_PATHS.sandevistan[0],
  laser: SFX_VARIANT_PATHS.laser[0],
  bossLaser: SFX_VARIANT_PATHS.bossLaser[0],
  silentSlash: SFX_VARIANT_PATHS.silentSlash[0],
  shadowStep: SFX_VARIANT_PATHS.shadowStep[0],
  harpoon: SFX_VARIANT_PATHS.harpoon[0],
  obsidian: SFX_VARIANT_PATHS.obsidian[0],
  choke: SFX_VARIANT_PATHS.choke[0],
  bossRoar: SFX_VARIANT_PATHS.bossRoar[0],
  revive: SFX_VARIANT_PATHS.revive[0],
  dodge: SFX_VARIANT_PATHS.dodge[0],
  victory: SFX_VARIANT_PATHS.victory[0],
  defeat: SFX_VARIANT_PATHS.defeat[0],
  uiClick: SFX_VARIANT_PATHS.uiClick[0],
  iceFreeze: SFX_VARIANT_PATHS.iceFreeze[0],
  explosion: SFX_VARIANT_PATHS.explosion[0],
  sniperShot: SFX_VARIANT_PATHS.sniperShot[0],
  minigun: SFX_VARIANT_PATHS.minigun[0],
  lightning: SFX_VARIANT_PATHS.lightning[0],
  webSnap: SFX_VARIANT_PATHS.webSnap[0],
  disguise: SFX_VARIANT_PATHS.disguise[0],
  hypnosis: SFX_VARIANT_PATHS.hypnosis[0],
  waterWind: SFX_VARIANT_PATHS.waterWind[0],
  buffFestive: SFX_VARIANT_PATHS.buffFestive[0],
  corpseBite: SFX_VARIANT_PATHS.corpseBite[0],
};

export const ALL_SFX_ASSET_PATHS: readonly string[] = [
  ...Object.values(SFX_VARIANT_PATHS).flat(),
  ...Object.values(SFX_VARIANT_LAYER_PATHS)
    .flat()
    .filter((p): p is string => Boolean(p)),
];

export const PREVIEW_SHOWCASE_SFX: readonly SfxName[] = [
  'sandevistan',
  'silentSlash',
  'laser',
  'bossHit',
];

const TIER1_PRELOAD_SFX: readonly SfxName[] = [
  'sandevistan',
  'move',
  'uiClick',
  'capture',
  'silentSlash',
  'laser',
  'bossHit',
];

const PRELOAD_CONCURRENCY = 6;

interface SfxMixProfile {
  gain: number;
  reverbSend: number;
  lowBoostDb: number;
  highBoostDb?: number;
  maxDurationSec?: number;
  fadeInSec?: number;
  fadeOutSec?: number;
  silenceThreshold: number;
  layerDelaySec?: number;
  layerGain?: number;
}

const SFX_MIX_PROFILES: Record<SfxName, SfxMixProfile> = {
  uiClick: {
    gain: 0.62,
    reverbSend: 0,
    lowBoostDb: 0,
    maxDurationSec: 0.28,
    fadeOutSec: 0.04,
    silenceThreshold: 0.015,
  },
  move: {
    gain: 0.85,
    reverbSend: 0.03,
    lowBoostDb: 3.0,
    maxDurationSec: 0.55,
    fadeOutSec: 0.14,
    silenceThreshold: 0.015,
  },
  capture: {
    gain: 1.0,
    reverbSend: 0.18,
    lowBoostDb: 3.2,
    maxDurationSec: 1.9,
    fadeOutSec: 0.35,
    silenceThreshold: 0.015,
  },
  bossHit: {
    gain: 1.08,
    reverbSend: 0.22,
    lowBoostDb: 4.0,
    maxDurationSec: 2.25,
    fadeOutSec: 0.4,
    silenceThreshold: 0.015,
  },
  sandevistan: {
    gain: 1.06,
    reverbSend: 0.22,
    lowBoostDb: 3.5,
    maxDurationSec: 2.05,
    fadeOutSec: 0.35,
    silenceThreshold: 0.014,
  },
  laser: {
    gain: 0.96,
    reverbSend: 0.2,
    lowBoostDb: 3.0,
    maxDurationSec: 2.25,
    fadeOutSec: 0.38,
    silenceThreshold: 0.015,
  },
  bossLaser: {
    gain: 1.05,
    reverbSend: 0.25,
    lowBoostDb: 4.0,
    maxDurationSec: 2.65,
    fadeOutSec: 0.45,
    silenceThreshold: 0.014,
  },
  silentSlash: {
    gain: 1.02,
    reverbSend: 0.16,
    lowBoostDb: 2.0,
    highBoostDb: 2.2,
    maxDurationSec: 2.05,
    fadeOutSec: 0.25,
    silenceThreshold: 0.015,
  },
  shadowStep: {
    gain: 0.98,
    reverbSend: 0.3,
    lowBoostDb: 3.0,
    maxDurationSec: 2.3,
    fadeOutSec: 0.45,
    silenceThreshold: 0.008,
  },
  harpoon: {
    gain: 0.96,
    reverbSend: 0.18,
    lowBoostDb: 1.5,
    highBoostDb: 2.0,
    maxDurationSec: 1.75,
    fadeOutSec: 0.3,
    silenceThreshold: 0.014,
    layerDelaySec: 0.02,
    layerGain: 0.78,
  },
  obsidian: {
    gain: 1.02,
    reverbSend: 0.22,
    lowBoostDb: 3.5,
    maxDurationSec: 2.15,
    fadeOutSec: 0.42,
    silenceThreshold: 0.014,
  },
  choke: {
    gain: 0.95,
    reverbSend: 0.24,
    lowBoostDb: 3.5,
    maxDurationSec: 2.2,
    fadeInSec: 0.04,
    fadeOutSec: 0.48,
    silenceThreshold: 0.006,
  },
  bossRoar: {
    gain: 1.04,
    reverbSend: 0.28,
    lowBoostDb: 3.2,
    maxDurationSec: 3.2,
    fadeOutSec: 0.55,
    silenceThreshold: 0.008,
    layerDelaySec: 0.08,
    layerGain: 0.55,
  },
  revive: {
    gain: 0.94,
    reverbSend: 0.28,
    lowBoostDb: 1.5,
    maxDurationSec: 2.6,
    fadeOutSec: 0.5,
    silenceThreshold: 0.006,
  },
  dodge: {
    gain: 0.88,
    reverbSend: 0.14,
    lowBoostDb: 0,
    maxDurationSec: 1.15,
    fadeOutSec: 0.22,
    silenceThreshold: 0.014,
  },
  victory: {
    gain: 0.96,
    reverbSend: 0.25,
    lowBoostDb: 1.5,
    maxDurationSec: 4.8,
    fadeOutSec: 0.5,
    silenceThreshold: 0.006,
  },
  defeat: {
    gain: 0.96,
    reverbSend: 0.28,
    lowBoostDb: 2.5,
    maxDurationSec: 5.2,
    fadeOutSec: 0.55,
    silenceThreshold: 0.006,
  },
  iceFreeze: {
    gain: 0.94,
    reverbSend: 0.24,
    lowBoostDb: 1.0,
    highBoostDb: 2.5,
    maxDurationSec: 2.0,
    fadeOutSec: 0.28,
    silenceThreshold: 0.01,
  },
  explosion: {
    gain: 1.06,
    reverbSend: 0.22,
    lowBoostDb: 4.0,
    maxDurationSec: 2.2,
    fadeOutSec: 0.32,
    silenceThreshold: 0.014,
  },
  sniperShot: {
    gain: 1.22,
    reverbSend: 0.22,
    lowBoostDb: 3.6,
    highBoostDb: 2.6,
    maxDurationSec: 1.65,
    fadeOutSec: 0.22,
    silenceThreshold: 0.016,
  },
  minigun: {
    gain: 1.24,
    reverbSend: 0.16,
    lowBoostDb: 3.8,
    highBoostDb: 2.2,
    maxDurationSec: 1.85,
    fadeOutSec: 0.18,
    silenceThreshold: 0.012,
  },
  lightning: {
    gain: 0.98,
    reverbSend: 0.24,
    lowBoostDb: 2.0,
    highBoostDb: 2.4,
    maxDurationSec: 2.0,
    fadeOutSec: 0.28,
    silenceThreshold: 0.012,
  },
  webSnap: {
    gain: 0.92,
    reverbSend: 0.14,
    lowBoostDb: 1.0,
    highBoostDb: 1.8,
    maxDurationSec: 1.6,
    fadeOutSec: 0.2,
    silenceThreshold: 0.012,
  },
  disguise: {
    gain: 0.9,
    reverbSend: 0.26,
    lowBoostDb: 1.5,
    maxDurationSec: 1.8,
    fadeOutSec: 0.26,
    silenceThreshold: 0.01,
  },
  hypnosis: {
    gain: 0.92,
    reverbSend: 0.3,
    lowBoostDb: 2.0,
    maxDurationSec: 2.0,
    fadeOutSec: 0.32,
    silenceThreshold: 0.01,
  },
  waterWind: {
    gain: 0.94,
    reverbSend: 0.24,
    lowBoostDb: 2.2,
    maxDurationSec: 2.0,
    fadeOutSec: 0.3,
    silenceThreshold: 0.01,
  },
  buffFestive: {
    gain: 0.94,
    reverbSend: 0.28,
    lowBoostDb: 1.0,
    highBoostDb: 2.0,
    maxDurationSec: 2.0,
    fadeOutSec: 0.32,
    silenceThreshold: 0.008,
  },
  corpseBite: {
    gain: 0.96,
    reverbSend: 0.16,
    lowBoostDb: 2.5,
    maxDurationSec: 1.6,
    fadeOutSec: 0.2,
    silenceThreshold: 0.012,
  },
};

export interface DecodedSfxSample {
  buffer: AudioBuffer;
  trimOffsetSec: number;
}

interface ActiveSfxVoice {
  sources: AudioBufferSourceNode[];
  voiceGain: GainNode;
  cleanupTimer?: number;
}

export interface AudioElementLike {
  src: string;
  loop: boolean;
  preload: string;
  volume: number;
  playbackRate: number;
  currentTime: number;
  readonly paused: boolean;
  readonly error: { code: number } | null;
  playsInline?: boolean;
  play(): Promise<void> | void;
  pause(): void;
  load?(): void;
  addEventListener(type: string, listener: () => void): void;
  removeEventListener?(type: string, listener: () => void): void;
}

export interface AudioDiagnostics {
  soundPack: SoundPack;
  mood: MusicMood;
  activeTrackChoice: TrackChoice;
  activeTrackIndex: TrackIndex;
  activeTrackTitle: string;
  activeTrackArtist: string;
  activeTrackPath: string;
  activeAudioSrc: string | null;
  musicPlaybackMode: 'audio' | 'sequencer' | 'stopped';
  pendingMusicUnlock: boolean;
  sfxVariantMode: SfxVariantMode;
  lastSfxName: SfxName | null;
  lastSfxVariantIndex: SfxVariantIndex | null;
  lastSfxSource: 'sample' | 'classic' | 'fallback' | null;
  loadedSfxCount: number;
  totalSfxCount: number;
  failedSfxCount: number;
  activeSfxVoiceCount: number;
  sfxTrimOffsetsMs: Record<string, number>;
}

type SettingsListener = (settings: AudioSettings) => void;

export interface SoundEngineDeps {
  storage?: StorageLike | null;
  baseUrl?: string;
  cacheVersion?: string | null;
  fetchImpl?: typeof fetch;
  randomFn?: () => number;
  onFallback?: (kind: 'sfx' | 'music', key: string) => void;
  lifecycleSubscribe?: (onBackground: () => void, onForeground: () => void) => () => void;
  createAudioElement?: () => AudioElementLike;
}

const VOICE_STEAL_FADE_SEC = 0.05; // 50 ms smooth fade-out for overlapping tails of same SFX
const INFLIGHT_WAIT_MS = 500;

/**
 * Automatically detects leading silence at the beginning of a decoded AudioBuffer
 * so attacks (clicks, piece moves, impacts, slashes, lasers, Sandevistan) fire instantaneously.
 * Keeps a tiny pre-roll (default 2 ms) before the transient so the attack is never clipped.
 */
export function detectLeadingSilenceOffset(
  buffer: Pick<AudioBuffer, 'numberOfChannels' | 'sampleRate' | 'length' | 'getChannelData'>,
  threshold = 0.015,
  preRollSec = 0.002,
  maxScanSec = 0.6
): number {
  const channels = buffer.numberOfChannels;
  if (channels <= 0 || buffer.length <= 0 || buffer.sampleRate <= 0) return 0;

  const maxSamples = Math.min(buffer.length, Math.floor(buffer.sampleRate * maxScanSec));
  const channelArrays: Float32Array[] = [];
  for (let c = 0; c < channels; c++) {
    channelArrays.push(buffer.getChannelData(c));
  }

  for (let i = 0; i < maxSamples; i++) {
    for (let c = 0; c < channels; c++) {
      if (Math.abs(channelArrays[c][i]) >= threshold) {
        const hitSec = i / buffer.sampleRate;
        const offset = Math.max(0, hitSec - preRollSec);
        return Math.round(offset * 10000) / 10000;
      }
    }
  }
  return 0;
}

export class ArcadeSoundEngine {
  private ctx: AudioContext | null = null;
  private sfxMasterGain: GainNode | null = null;
  private sfxCompressor: AudioNode | null = null;
  private sfxReverbNode: ConvolverNode | null = null;
  private sfxReverbReturn: GainNode | null = null;
  private musicMasterGain: GainNode | null = null;

  private epicSynth = new EpicSynthEngine();
  private sequencer = new DarksynthSequencer();

  private settings: AudioSettings;
  private listeners = new Set<SettingsListener>();
  private lastPlayedAt = new Map<SfxName, number>();

  // Decoded local studio SFX cache (keyed by relative path, covering all 53 files)
  private decodedSamples = new Map<string, DecodedSfxSample>();
  private sampleInFlight = new Map<string, Promise<DecodedSfxSample | null>>();
  private failedSamples = new Set<string>();
  private allSfxPreloadPromise: Promise<void> | null = null;

  // Per-SFX variant tracking (prevents consecutive repeats in 'random' mode) & active voices
  private lastVariantBySfx = new Map<SfxName, SfxVariantIndex>();
  private activeSfxVoices = new Map<SfxName, ActiveSfxVoice[]>();

  // Showcase SFX preview state
  private showcaseCursor = 0;
  private lastPreviewedSfx: SfxName | null = null;

  // Diagnostics state
  private lastSfxName: SfxName | null = null;
  private lastSfxVariantIndex: SfxVariantIndex | null = null;
  private lastSfxSource: 'sample' | 'classic' | 'fallback' | null = null;

  // Single persistent pre-created HTMLAudioElement deck (lazy preload="none", reused across all
  // tracks so iOS Safari / Android Chrome per-element gesture blessing persists & tracks never overlap!)
  private unlocked = false;
  private musicDeckUnlocked = false;
  private pendingMusicRetry = false;
  private unlockListenersAttached = false;
  private gestureHandler: (() => void) | null = null;
  private isBackgroundPaused = false;
  private unsubscribeLifecycle: (() => void) | null = null;
  private desiredMood: MusicMood = 'menu';
  private activeMood: MusicMood | null = null;
  private activeTrackPath: string | null = null;
  private resolvedTrackIndex: Record<MusicMood, TrackIndex>;
  private bossIntense = false;
  private musicDeck: AudioElementLike | null = null;
  private deckTrackPath: string | null = null;
  private deckTrackUrl: string | null = null;
  private activeAudio: AudioElementLike | null = null;
  private musicPlayToken = 0;
  private musicFailed = new Set<string>();
  private fadeTimers = new WeakMap<AudioElementLike, number>();

  private storage?: StorageLike | null;
  private baseUrl?: string;
  private cacheVersion: string | null;
  private fetchImpl?: typeof fetch;
  private randomFn: () => number;
  private onFallback?: (kind: 'sfx' | 'music', key: string) => void;
  private createAudioElement?: () => AudioElementLike;

  constructor(deps: SoundEngineDeps = {}) {
    this.storage = deps.storage;
    this.baseUrl = deps.baseUrl;
    this.cacheVersion =
      deps.cacheVersion === undefined ? AUDIO_ASSET_CACHE_VERSION : deps.cacheVersion;
    this.fetchImpl = deps.fetchImpl;
    this.randomFn = deps.randomFn ?? Math.random;
    this.onFallback = deps.onFallback;
    this.createAudioElement = deps.createAudioElement;
    this.settings = loadAudioSettings(this.storage);
    this.persistMigratedSchemaIfNeeded();
    this.resolvedTrackIndex = {
      menu: this.resolveInitialIndex('menu'),
      chess: this.resolveInitialIndex('chess'),
      boss: this.resolveInitialIndex('boss'),
    };
    this.ensureMusicDeck();
    this.attachAutoplayUnlockListeners();
    const subLifecycle = deps.lifecycleSubscribe ?? subscribeAppLifecycle;
    this.unsubscribeLifecycle = subLifecycle(
      () => this.pauseForBackground(),
      () => this.resumeFromBackground()
    );
  }

  public isPausedForBackground(): boolean {
    return this.isBackgroundPaused;
  }

  public isPendingMusicUnlock(): boolean {
    return this.pendingMusicRetry && !this.settings.musicMuted && this.settings.musicVolume > 0;
  }

  public getMusicPlaybackMode(): 'audio' | 'sequencer' | 'stopped' {
    if (this.sequencer.isRunning()) return 'sequencer';
    if (this.activeAudio && !this.activeAudio.paused) return 'audio';
    return 'stopped';
  }

  /**
   * Automatically pauses music & suspends Web Audio when the app/tab goes to background
   * or the phone screen locks, WITHOUT mutating the user's musicMuted preference.
   */
  public pauseForBackground(): void {
    if (this.isBackgroundPaused) return;
    this.isBackgroundPaused = true;
    this.musicPlayToken += 1;

    this.sequencer.stop();
    if (this.musicDeck) {
      this.clearFadeFor(this.musicDeck);
      try {
        this.musicDeck.pause();
      } catch {
        // ignore pause errors in headless env
      }
    }
    if (this.ctx && typeof this.ctx.suspend === 'function' && this.ctx.state === 'running') {
      this.ctx.suspend().catch(() => {});
    }
  }

  /**
   * Gently resumes Web Audio (handling both 'suspended' and iOS Safari 'interrupted')
   * and resumes the active track when returning to foreground (only if not muted by user).
   * If mobile OS blocks auto-resume with NotAllowedError, queues clean retry on next tap.
   */
  public resumeFromBackground(): void {
    if (!this.isBackgroundPaused) return;
    this.isBackgroundPaused = false;

    if (this.ctx && this.ctx.state !== 'running') {
      this.ctx.resume().catch(() => {});
    }

    if (this.settings.musicMuted || this.settings.musicVolume <= 0 || !this.unlocked) {
      return;
    }

    this.syncMusicPlayback(true);
  }

  public disposeLifecycle(): void {
    if (this.unsubscribeLifecycle) {
      this.unsubscribeLifecycle();
      this.unsubscribeLifecycle = null;
    }
    this.detachAutoplayUnlockListeners();
  }

  public getSettings(): AudioSettings {
    return cloneAudioSettings(this.settings);
  }

  public subscribe(listener: SettingsListener): () => void {
    this.listeners.add(listener);
    return () => {
      this.listeners.delete(listener);
    };
  }

  public getCurrentMood(): MusicMood {
    return this.desiredMood;
  }

  public isBossIntense(): boolean {
    return this.bossIntense;
  }

  public getTrackCatalog(mood: MusicMood): readonly MusicTrackMeta[] {
    return MUSIC_TRACK_CATALOG[mood];
  }

  public getTrackChoice(mood: MusicMood): TrackChoice {
    return this.settings.trackSelection[mood];
  }

  public getActiveTrackMeta(mood: MusicMood = this.desiredMood): MusicTrackMeta {
    const idx = this.resolvedTrackIndex[mood];
    return MUSIC_TRACK_CATALOG[mood][idx] ?? MUSIC_TRACK_CATALOG[mood][0];
  }

  public setTrackChoice(mood: MusicMood, choice: TrackChoice): MusicTrackMeta {
    const prevResolved = this.resolvedTrackIndex[mood];
    const nextResolved: TrackIndex =
      choice === 'random' ? this.pickRandomTrackIndex(prevResolved) : choice;

    this.resolvedTrackIndex[mood] = nextResolved;
    const nextMeta = this.getActiveTrackMeta(mood);

    // Explicit user click -> unlock Web Audio and allow retrying this track cleanly in gesture stack
    this.unlocked = true;
    this.ensureContext();
    if (this.settings.soundPack === 'epic') {
      void this.preloadAllEpicSfx();
    }
    this.musicFailed.delete(nextMeta.path);

    this.updateSettings({
      trackSelection: {
        ...this.settings.trackSelection,
        [mood]: choice,
      },
    });

    if (mood === this.desiredMood) {
      this.syncMusicPlayback(true);
    }

    return nextMeta;
  }

  public getSfxVariantMode(): SfxVariantMode {
    return this.settings.sfxVariantMode;
  }

  public setSfxVariantMode(mode: SfxVariantMode, playPreview = false): void {
    const changed = this.settings.sfxVariantMode !== mode;
    if (changed) {
      this.updateSettings({ sfxVariantMode: mode });
    }
    if (playPreview && !this.settings.sfxMuted) {
      const targetSfx = this.lastPreviewedSfx ?? 'sandevistan';
      this.playShowcaseSfx(targetSfx);
    }
  }

  public getLastPreviewedSfx(): SfxName | null {
    return this.lastPreviewedSfx;
  }

  public getLastSfxVariantIndex(): SfxVariantIndex | null {
    return this.lastSfxVariantIndex;
  }

  /**
   * Immediately plays a specific SFX as a live preview (e.g. clicking the quick Sandevistan button
   * or switching between SFX variants 1 / 2 / 3).
   */
  public playShowcaseSfx(name: SfxName): SfxName {
    this.lastPreviewedSfx = name;
    this.lastPlayedAt.delete(name);
    this.play(name);
    this.notifyListeners();
    return name;
  }

  /**
   * Cycles through the 4 signature showcase sounds (Sandevistan -> Silent Slash -> Laser -> Boss Hit)
   * so switching Epic <-> Classic or clicking "Test SFX" makes the difference unmistakable.
   */
  public playNextShowcaseSfx(): SfxName {
    const sfx = PREVIEW_SHOWCASE_SFX[this.showcaseCursor % PREVIEW_SHOWCASE_SFX.length];
    this.showcaseCursor = (this.showcaseCursor + 1) % PREVIEW_SHOWCASE_SFX.length;
    return this.playShowcaseSfx(sfx);
  }

  // Backward-compatible helpers
  public isMuted(): boolean {
    return this.settings.sfxMuted && this.settings.musicMuted;
  }

  public setMusicMuted(muted: boolean): void {
    if (this.settings.musicMuted === muted) return;
    if (!muted) {
      this.unlocked = true;
      this.ensureContext();
    }
    this.updateSettings({ musicMuted: muted });
    this.syncMusicPlayback(!muted);
  }

  public toggleMusicMuted(): boolean {
    const next = !this.settings.musicMuted;
    this.setMusicMuted(next);
    return next;
  }

  public setSfxMuted(muted: boolean): void {
    if (this.settings.sfxMuted === muted) return;
    this.updateSettings({ sfxMuted: muted });
    this.applySfxMasterVolume();
  }

  public toggleSfxMuted(): boolean {
    const next = !this.settings.sfxMuted;
    this.setSfxMuted(next);
    if (!next) {
      this.play('uiClick');
    }
    return next;
  }

  public setMusicVolume(volume: number): void {
    const clamped = clampVolume(volume);
    const prev = this.settings.musicVolume;
    if (prev === clamped) return;
    this.updateSettings({ musicVolume: clamped });
    if (prev === 0 || clamped === 0) {
      this.syncMusicPlayback(clamped > 0);
    } else {
      this.applyLiveMusicVolume();
    }
  }

  public setSfxVolume(volume: number): void {
    const clamped = clampVolume(volume);
    if (this.settings.sfxVolume === clamped) return;
    this.updateSettings({ sfxVolume: clamped });
    this.applySfxMasterVolume();
  }

  public setSoundPack(pack: SoundPack, playPreview = false): void {
    const changed = this.settings.soundPack !== pack;
    if (changed) {
      this.updateSettings({ soundPack: pack });
    }
    if (pack === 'epic' && this.unlocked) {
      void this.preloadAllEpicSfx();
    }
    if (playPreview && !this.settings.sfxMuted) {
      this.playNextShowcaseSfx();
    }
  }

  public setMusicMood(mood: MusicMood): void {
    const moodChanged = this.desiredMood !== mood;
    this.desiredMood = mood;

    if (mood !== 'boss') {
      this.bossIntense = false;
    }

    // Roll a fresh random track whenever entering a mood configured to 'random'
    if (moodChanged && this.settings.trackSelection[mood] === 'random') {
      this.resolvedTrackIndex[mood] = this.pickRandomTrackIndex(this.resolvedTrackIndex[mood]);
    }

    this.syncMusicPlayback();
    if (moodChanged) {
      this.notifyListeners();
    }
  }

  public setBossIntensity(intense: boolean): void {
    if (this.bossIntense === intense) return;
    this.bossIntense = intense;
    if (this.activeAudio && this.activeMood === 'boss') {
      try {
        this.activeAudio.playbackRate = intense ? 1.08 : 1.0;
      } catch {
        // ignore unsupported playbackRate changes
      }
    }
    if (this.sequencer.isRunning()) {
      this.sequencer.setMood(this.desiredMood, this.bossIntense);
    }
    this.notifyListeners();
  }

  /**
   * Unlocks Web Audio & HTMLAudio music cleanly synchronously inside a real user gesture.
   * Safe to call repeatedly: if an earlier gesture (e.g. pointerdown on iOS Safari) was rejected
   * with NotAllowedError, calling unlockAudio() on the next touchend/click retries the exact MP3.
   */
  public unlockAudio(): void {
    const firstUnlock = !this.unlocked;
    this.unlocked = true;
    this.ensureContext();
    if (this.settings.soundPack === 'epic') {
      void this.preloadAllEpicSfx();
    }
    if (firstUnlock || this.pendingMusicRetry || !this.musicDeckUnlocked) {
      this.syncMusicPlayback(true);
    }
  }

  /**
   * Priority-tiered concurrent background preload of all 53 studio SFX files (concurrency = 6):
   * - Tier 1 (loaded first): sandevistan, move, uiClick, capture, silentSlash, laser, bossHit
   * - Tier 2 (streamed cleanly afterward): remaining 10 SFX categories
   */
  public preloadAllEpicSfx(): Promise<void> {
    if (this.allSfxPreloadPromise) return this.allSfxPreloadPromise;
    const ctx = this.ensureContext();
    if (!ctx) return Promise.resolve();

    const tier1Set = new Set<SfxName>(TIER1_PRELOAD_SFX);
    const allNames = Object.keys(SFX_VARIANT_PATHS) as SfxName[];
    const orderedNames: SfxName[] = [
      ...TIER1_PRELOAD_SFX,
      ...allNames.filter((n) => !tier1Set.has(n)),
    ];

    const queue: Array<{ path: string; threshold: number }> = [];
    for (const sfxName of orderedNames) {
      const profile = SFX_MIX_PROFILES[sfxName];
      const variants = SFX_VARIANT_PATHS[sfxName];
      const layers = SFX_VARIANT_LAYER_PATHS[sfxName];
      for (let i = 0; i < variants.length; i++) {
        queue.push({ path: variants[i], threshold: profile.silenceThreshold });
        const layerPath = layers?.[i];
        if (layerPath) {
          queue.push({ path: layerPath, threshold: profile.silenceThreshold });
        }
      }
    }

    let cursor = 0;
    const runWorker = async (): Promise<void> => {
      while (cursor < queue.length) {
        const item = queue[cursor++];
        if (!item) break;
        await this.loadSample(ctx, item.path, item.threshold);
      }
    };

    const workers = Array.from(
      { length: Math.min(PRELOAD_CONCURRENCY, queue.length) },
      () => runWorker()
    );

    this.allSfxPreloadPromise = Promise.all(workers).then(() => {});
    return this.allSfxPreloadPromise;
  }

  /**
   * Picks the variant index (0 | 1 | 2) for a given SFX according to sfxVariantMode.
   * In 'random' mode, never picks the same variant twice in a row for that SfxName.
   */
  public pickVariantIndexFor(name: SfxName): SfxVariantIndex {
    const mode = this.settings.sfxVariantMode;
    const chosen: SfxVariantIndex =
      mode === 'random' ? this.pickRandomSfxVariantIndex(this.lastVariantBySfx.get(name)) : mode;
    this.lastVariantBySfx.set(name, chosen);
    return chosen;
  }

  /**
   * Plays a sound effect using either 'classic' (100% preserved synth) or 'epic'
   * (pure local studio MP3 samples — 3 variants per SFX — through mastering bus, zero synth overlays!).
   */
  public play(name: SfxName): void {
    if (this.settings.sfxMuted || this.settings.sfxVolume <= 0) return;

    const nowMs = Date.now();
    const prev = this.lastPlayedAt.get(name) ?? 0;
    if (nowMs - prev < 35) return;
    this.lastPlayedAt.set(name, nowMs);

    const ctx = this.ensureContext();
    if (!ctx || !this.sfxMasterGain) {
      if (this.settings.soundPack === 'epic') {
        const chosen = this.pickVariantIndexFor(name);
        this.lastSfxName = name;
        this.lastSfxVariantIndex = chosen;
        this.lastSfxSource = 'fallback';
        this.onFallback?.('sfx', name);
      } else {
        this.lastSfxName = name;
        this.lastSfxVariantIndex = null;
        this.lastSfxSource = 'classic';
      }
      return;
    }

    if (this.settings.soundPack === 'classic') {
      this.lastSfxName = name;
      this.lastSfxVariantIndex = null;
      this.lastSfxSource = 'classic';
      playClassicSfx(ctx, this.sfxMasterGain, name);
      return;
    }

    // Epic profile: ensure background preloader is running
    if (!this.allSfxPreloadPromise) {
      void this.preloadAllEpicSfx();
    }

    const variantIdx = this.pickVariantIndexFor(name);
    const samplePath = SFX_VARIANT_PATHS[name][variantIdx];
    const layerPath = SFX_VARIANT_LAYER_PATHS[name]?.[variantIdx] ?? null;
    const profile = SFX_MIX_PROFILES[name];

    // Fast path: selected variant is already decoded in memory -> fire instantaneously!
    const cached = this.decodedSamples.get(samplePath);
    if (cached) {
      const layerCached = layerPath ? this.decodedSamples.get(layerPath) ?? null : null;
      this.playMasteredSample(ctx, name, variantIdx, cached, layerCached);
      return;
    }

    // If selected variant permanently failed -> try any other healthy cached variant before fallback
    if (this.failedSamples.has(samplePath)) {
      const variants = SFX_VARIANT_PATHS[name];
      for (let i = 0; i < variants.length; i++) {
        const alt = this.decodedSamples.get(variants[i]);
        if (alt) {
          const altIdx = i as SfxVariantIndex;
          const altLayerPath = SFX_VARIANT_LAYER_PATHS[name]?.[altIdx] ?? null;
          const altLayer = altLayerPath ? this.decodedSamples.get(altLayerPath) ?? null : null;
          this.playMasteredSample(ctx, name, altIdx, alt, altLayer);
          return;
        }
      }
      this.lastSfxName = name;
      this.lastSfxVariantIndex = variantIdx;
      this.lastSfxSource = 'fallback';
      this.onFallback?.('sfx', name);
      this.epicSynth.play(ctx, this.sfxMasterGain, name, false);
      return;
    }

    // On-demand priority fetch+decode for the requested variant (never prematurely drops to synth!)
    const primaryPromise = this.loadSample(ctx, samplePath, profile.silenceThreshold);
    const layerPromise = layerPath
      ? this.loadSample(ctx, layerPath, profile.silenceThreshold)
      : Promise.resolve(null);

    let settled = false;
    const timeoutId =
      typeof window !== 'undefined'
        ? window.setTimeout(() => {
            if (settled) return;
            settled = true;
            if (!this.settings.sfxMuted && this.settings.soundPack === 'epic' && this.sfxMasterGain) {
              this.lastSfxName = name;
              this.lastSfxVariantIndex = variantIdx;
              this.lastSfxSource = 'fallback';
              this.onFallback?.('sfx', name);
              this.epicSynth.play(ctx, this.sfxMasterGain, name, false);
            }
          }, INFLIGHT_WAIT_MS)
        : undefined;

    Promise.all([primaryPromise, layerPromise]).then(([decoded, layerDecoded]) => {
      if (timeoutId !== undefined && typeof window !== 'undefined') {
        window.clearTimeout(timeoutId);
      }
      if (settled) return;
      settled = true;
      if (this.settings.sfxMuted || this.settings.soundPack !== 'epic') return;

      if (decoded) {
        this.playMasteredSample(ctx, name, variantIdx, decoded, layerDecoded);
      } else if (this.sfxMasterGain) {
        this.lastSfxName = name;
        this.lastSfxVariantIndex = variantIdx;
        this.lastSfxSource = 'fallback';
        this.onFallback?.('sfx', name);
        this.epicSynth.play(ctx, this.sfxMasterGain, name, false);
      }
    });
  }

  /**
   * Exposed async sample loader for unit-testing fallback resilience without real network.
   */
  public async loadSfxSampleForTest(name: SfxName, variant: SfxVariantIndex = 0): Promise<boolean> {
    const samplePath = SFX_VARIANT_PATHS[name][variant];
    if (!samplePath) return false;
    const fetcher = this.fetchImpl ?? (typeof fetch !== 'undefined' ? fetch : undefined);
    if (!fetcher) {
      this.failedSamples.add(samplePath);
      this.onFallback?.('sfx', name);
      return false;
    }
    try {
      const url = this.resolveRuntimeAssetUrl(samplePath);
      const res = await fetcher(url);
      if (!res.ok) {
        this.failedSamples.add(samplePath);
        this.onFallback?.('sfx', name);
        return false;
      }
      return true;
    } catch {
      this.failedSamples.add(samplePath);
      this.onFallback?.('sfx', name);
      return false;
    }
  }

  public isSfxFallbackActive(name: SfxName, variant: SfxVariantIndex = 0): boolean {
    const samplePath = SFX_VARIANT_PATHS[name][variant];
    return this.failedSamples.has(samplePath);
  }

  public isMusicFallbackActive(mood: MusicMood): boolean {
    const meta = this.getActiveTrackMeta(mood);
    return this.musicFailed.has(meta.path);
  }

  public getAssetUrl(relativePath: string): string {
    return resolveAudioAssetUrl(relativePath, this.baseUrl);
  }

  private resolveRuntimeAssetUrl(relativePath: string): string {
    return appendAudioCacheVersion(
      resolveAudioAssetUrl(relativePath, this.baseUrl),
      this.cacheVersion
    );
  }

  public getDiagnostics(): AudioDiagnostics {
    const meta = this.getActiveTrackMeta(this.desiredMood);
    let activeVoices = 0;
    for (const voices of this.activeSfxVoices.values()) {
      activeVoices += voices.length;
    }

    const trimOffsetsMs: Record<string, number> = {};
    for (const [path, decoded] of this.decodedSamples.entries()) {
      const key = path.replace(/^audio\/sfx\//, '').replace(/\.mp3$/, '');
      trimOffsetsMs[key] = Math.round(decoded.trimOffsetSec * 10000) / 10;
    }

    const musicPlaybackMode = this.getMusicPlaybackMode();

    return {
      soundPack: this.settings.soundPack,
      mood: this.desiredMood,
      activeTrackChoice: this.settings.trackSelection[this.desiredMood],
      activeTrackIndex: meta.index,
      activeTrackTitle: meta.title,
      activeTrackArtist: meta.artist,
      activeTrackPath: meta.path,
      activeAudioSrc: this.activeAudio?.src || null,
      musicPlaybackMode,
      pendingMusicUnlock: this.isPendingMusicUnlock(),
      sfxVariantMode: this.settings.sfxVariantMode,
      lastSfxName: this.lastSfxName,
      lastSfxVariantIndex: this.lastSfxVariantIndex,
      lastSfxSource: this.lastSfxSource,
      loadedSfxCount: this.decodedSamples.size,
      totalSfxCount: ALL_SFX_ASSET_PATHS.length,
      failedSfxCount: this.failedSamples.size,
      activeSfxVoiceCount: activeVoices,
      sfxTrimOffsetsMs: trimOffsetsMs,
    };
  }

  private persistMigratedSchemaIfNeeded(): void {
    const store =
      this.storage ??
      (typeof window !== 'undefined'
        ? (() => {
            try {
              return window.localStorage;
            } catch {
              return null;
            }
          })()
        : null);
    if (!store) return;
    try {
      const raw = store.getItem(AUDIO_STORAGE_KEY);
      if (!raw) return;
      const parsed = JSON.parse(raw) as Partial<AudioSettings>;
      if (typeof parsed.version !== 'number' || parsed.version < AUDIO_SETTINGS_VERSION) {
        saveAudioSettings(this.settings, store);
      }
    } catch {
      // Ignore storage errors
    }
  }

  private resolveInitialIndex(mood: MusicMood): TrackIndex {
    const choice = this.settings.trackSelection[mood];
    if (choice === 'random') {
      return this.pickRandomTrackIndex();
    }
    return choice;
  }

  private pickRandomTrackIndex(avoid?: TrackIndex): TrackIndex {
    const all: TrackIndex[] = [0, 1, 2, 3, 4, 5];
    const choices: TrackIndex[] = avoid !== undefined ? all.filter((i) => i !== avoid) : all;
    const r = Math.max(0, Math.min(0.999999, this.randomFn()));
    return choices[Math.floor(r * choices.length)] ?? 0;
  }

  private pickRandomSfxVariantIndex(avoid?: SfxVariantIndex): SfxVariantIndex {
    const choices: SfxVariantIndex[] =
      avoid !== undefined
        ? ([0, 1, 2] as SfxVariantIndex[]).filter((i) => i !== avoid)
        : [0, 1, 2];
    const r = Math.max(0, Math.min(0.999999, this.randomFn()));
    return choices[Math.floor(r * choices.length)] ?? 0;
  }

  private notifyListeners(): void {
    const snapshot = this.getSettings();
    for (const listener of this.listeners) {
      listener(snapshot);
    }
  }

  private updateSettings(patch: Partial<AudioSettings>): void {
    this.settings = cloneAudioSettings({
      ...this.settings,
      ...patch,
      version: AUDIO_SETTINGS_VERSION,
    });
    saveAudioSettings(this.settings, this.storage);
    this.notifyListeners();
  }

  private attachAutoplayUnlockListeners(): void {
    if (typeof window === 'undefined' || this.unlockListenersAttached) return;
    const onGesture = () => {
      // Do NOT detach listeners before play() actually succeeds!
      // On iOS Safari / Android Chrome, pointerdown may fire before touchend/click and reject
      // HTMLAudioElement.play() with NotAllowedError; keeping listeners attached ensures the
      // immediately following touchend/click unlocks the real MP3 synchronously.
      this.unlockAudio();
      if (
        this.unlocked &&
        (this.musicDeckUnlocked || this.settings.musicMuted || this.settings.musicVolume <= 0)
      ) {
        this.detachAutoplayUnlockListeners();
      }
    };
    this.gestureHandler = onGesture;
    this.unlockListenersAttached = true;
    window.addEventListener('pointerdown', onGesture, true);
    window.addEventListener('touchend', onGesture, true);
    window.addEventListener('click', onGesture, true);
    window.addEventListener('keydown', onGesture, true);
  }

  private detachAutoplayUnlockListeners(): void {
    if (typeof window === 'undefined' || !this.unlockListenersAttached || !this.gestureHandler) {
      return;
    }
    window.removeEventListener('pointerdown', this.gestureHandler, true);
    window.removeEventListener('touchend', this.gestureHandler, true);
    window.removeEventListener('click', this.gestureHandler, true);
    window.removeEventListener('keydown', this.gestureHandler, true);
    this.unlockListenersAttached = false;
    this.gestureHandler = null;
  }

  private ensureContext(): AudioContext | null {
    if (typeof window === 'undefined') return null;
    if (!this.ctx) {
      const AudioCtx =
        window.AudioContext ||
        (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
      if (!AudioCtx) return null;

      this.ctx = new AudioCtx();

      // Master SFX DynamicsCompressor / Limiter prevents clipping while keeping hits huge
      const compressor =
        typeof this.ctx.createDynamicsCompressor === 'function'
          ? this.ctx.createDynamicsCompressor()
          : null;
      if (compressor) {
        compressor.threshold.value = -8;
        compressor.knee.value = 14;
        compressor.ratio.value = 4.5;
        compressor.attack.value = 0.004;
        compressor.release.value = 0.14;
      }

      this.sfxMasterGain = this.ctx.createGain();
      this.sfxMasterGain.connect(this.ctx.destination);
      this.applySfxMasterVolume();

      if (compressor) {
        compressor.connect(this.sfxMasterGain);
        this.sfxCompressor = compressor;
      } else {
        this.sfxCompressor = this.sfxMasterGain;
      }

      // Parallel stereo studio hall convolution reverb bus for cinematic space
      if (typeof this.ctx.createConvolver === 'function') {
        try {
          const convolver = this.ctx.createConvolver();
          convolver.buffer = this.createStereoHallImpulse(this.ctx, 1.35, 2.7);
          const reverbReturn = this.ctx.createGain();
          reverbReturn.gain.value = 0.85;
          convolver.connect(reverbReturn);
          reverbReturn.connect(this.sfxCompressor);
          this.sfxReverbNode = convolver;
          this.sfxReverbReturn = reverbReturn;
        } catch {
          this.sfxReverbNode = null;
          this.sfxReverbReturn = null;
        }
      }

      this.musicMasterGain = this.ctx.createGain();
      this.musicMasterGain.connect(this.ctx.destination);
      this.musicMasterGain.gain.value = this.settings.musicMuted ? 0 : this.settings.musicVolume;
    }
    // Handles both 'suspended' and iOS Safari's 'interrupted' state after screen lock
    if (this.ctx.state !== 'running') {
      this.ctx.resume().catch(() => {});
    }
    return this.ctx;
  }

  /**
   * Generates a warm, silky true-stereo studio hall impulse response (uncorrelated L/R
   * with gentle one-pole high-frequency air absorption so reverb tails never sound metallic).
   */
  private createStereoHallImpulse(
    ctx: AudioContext,
    durationSec: number,
    decayRate: number
  ): AudioBuffer {
    const sampleRate = ctx.sampleRate;
    const length = Math.max(1, Math.floor(sampleRate * durationSec));
    const impulse = ctx.createBuffer(2, length, sampleRate);
    const preDelaySamples = Math.floor(sampleRate * 0.012);

    let seed = 0x51a7c3f1;
    const nextRand = () => {
      seed = (seed * 1664525 + 1013904223) >>> 0;
      return (seed / 0xffffffff) * 2 - 1;
    };

    for (let ch = 0; ch < 2; ch++) {
      const data = impulse.getChannelData(ch);
      let lpState = 0;
      const alpha = 0.28;
      for (let i = 0; i < length; i++) {
        if (i < preDelaySamples) {
          data[i] = 0;
          continue;
        }
        const progress = (i - preDelaySamples) / (length - preDelaySamples);
        const env = Math.pow(1 - progress, decayRate);
        const white = nextRand();
        lpState = lpState + alpha * (white - lpState);
        data[i] = lpState * env * 0.55;
      }
    }
    return impulse;
  }

  private applySfxMasterVolume(): void {
    if (!this.sfxMasterGain) return;
    this.sfxMasterGain.gain.value = this.settings.sfxMuted ? 0 : this.settings.sfxVolume;
  }

  private safeSetVolume(audio: AudioElementLike, value: number): void {
    try {
      audio.volume = Math.max(0, Math.min(1, value));
    } catch {
      // iOS Safari treats HTMLAudioElement.volume as read-only
    }
  }

  private safeSetPlaybackRate(audio: AudioElementLike, rate: number): void {
    try {
      audio.playbackRate = rate;
    } catch {
      // ignore unsupported playbackRate changes
    }
  }

  private applyLiveMusicVolume(): void {
    const targetVol = this.settings.musicMuted ? 0 : this.settings.musicVolume;
    if (this.activeAudio) {
      this.safeSetVolume(this.activeAudio, targetVol);
    }
    if (this.musicMasterGain) {
      this.musicMasterGain.gain.value = targetVol;
    }
  }

  private loadSample(
    ctx: AudioContext,
    relativePath: string,
    silenceThreshold: number
  ): Promise<DecodedSfxSample | null> {
    const existing = this.decodedSamples.get(relativePath);
    if (existing) return Promise.resolve(existing);
    if (this.failedSamples.has(relativePath)) return Promise.resolve(null);

    const inflight = this.sampleInFlight.get(relativePath);
    if (inflight) return inflight;

    const fetcher = this.fetchImpl ?? (typeof fetch !== 'undefined' ? fetch : undefined);
    if (!fetcher) {
      this.failedSamples.add(relativePath);
      return Promise.resolve(null);
    }

    const promise = (async (): Promise<DecodedSfxSample | null> => {
      try {
        const url = this.resolveRuntimeAssetUrl(relativePath);
        const res = await fetcher(url);
        if (!res.ok) {
          this.failedSamples.add(relativePath);
          return null;
        }
        const arrayBuf = await res.arrayBuffer();
        const decoded = await ctx.decodeAudioData(arrayBuf.slice(0));
        const trimOffsetSec = detectLeadingSilenceOffset(decoded, silenceThreshold, 0.002, 0.6);
        const sample: DecodedSfxSample = { buffer: decoded, trimOffsetSec };
        this.decodedSamples.set(relativePath, sample);
        return sample;
      } catch {
        this.failedSamples.add(relativePath);
        return null;
      } finally {
        this.sampleInFlight.delete(relativePath);
      }
    })();

    this.sampleInFlight.set(relativePath, promise);
    return promise;
  }

  /**
   * Smoothly ducks (50 ms linear fade-out) any currently ringing tails of the same SfxName
   * so rapid combos (e.g. Sandevistan double-move/capture) stay razor-clean without mud or pumping.
   */
  private duckPreviousVoices(ctx: AudioContext, name: SfxName): void {
    const existing = this.activeSfxVoices.get(name);
    if (!existing || existing.length === 0) return;

    const now = ctx.currentTime;
    for (const voice of existing) {
      if (voice.cleanupTimer !== undefined && typeof window !== 'undefined') {
        window.clearTimeout(voice.cleanupTimer);
      }
      try {
        const g = voice.voiceGain.gain;
        const current = Math.max(0.0001, g.value);
        g.cancelScheduledValues(now);
        g.setValueAtTime(current, now);
        g.linearRampToValueAtTime(0.0001, now + VOICE_STEAL_FADE_SEC);
      } catch {
        // ignore audio param race
      }
      for (const src of voice.sources) {
        try {
          src.stop(now + VOICE_STEAL_FADE_SEC + 0.008);
        } catch {
          // already stopped
        }
      }
    }
    this.activeSfxVoices.set(name, []);
  }

  /**
   * Plays a real decoded studio MP3 sample (plus optional synced secondary MP3 layer)
   * through the Web Audio Mastering Bus:
   *   Sample(offset=trimOffset) -> VoiceGain(envelope) -> LowShelf/HighShelf EQ
   *     -> [Dry -> Compressor] + [ReverbSend -> StereoHallIR -> Compressor] -> sfxMasterGain
   * ZERO synthetic oscillators are layered on top!
   */
  private playMasteredSample(
    ctx: AudioContext,
    name: SfxName,
    variantIdx: SfxVariantIndex,
    primary: DecodedSfxSample,
    layer: DecodedSfxSample | null
  ): void {
    const masterBus = this.sfxCompressor ?? this.sfxMasterGain;
    if (!masterBus) return;

    this.duckPreviousVoices(ctx, name);

    const profile = SFX_MIX_PROFILES[name];
    const now = ctx.currentTime;
    const sources: AudioBufferSourceNode[] = [];

    try {
      const voiceGain = ctx.createGain();

      const primaryAvailSec = Math.max(0.05, primary.buffer.duration - primary.trimOffsetSec);
      const effectiveDur = profile.maxDurationSec
        ? Math.min(primaryAvailSec, profile.maxDurationSec)
        : primaryAvailSec;

      const fadeIn = profile.fadeInSec ?? 0.002;
      const fadeOut = Math.min(profile.fadeOutSec ?? 0.18, effectiveDur * 0.45);
      voiceGain.gain.setValueAtTime(0.0001, now);
      voiceGain.gain.linearRampToValueAtTime(profile.gain, now + fadeIn);

      const fadeOutStart = Math.max(now + fadeIn + 0.01, now + effectiveDur - fadeOut);
      voiceGain.gain.setValueAtTime(profile.gain, fadeOutStart);
      voiceGain.gain.linearRampToValueAtTime(0.0001, now + effectiveDur);

      // Tone-shaping EQ chain (pure mastering EQ, zero synth oscillators)
      let busNode: AudioNode = voiceGain;
      if (profile.lowBoostDb > 0 && typeof ctx.createBiquadFilter === 'function') {
        const lowShelf = ctx.createBiquadFilter();
        lowShelf.type = 'lowshelf';
        lowShelf.frequency.value = 75;
        lowShelf.gain.value = profile.lowBoostDb;
        busNode.connect(lowShelf);
        busNode = lowShelf;
      }
      if (
        profile.highBoostDb &&
        profile.highBoostDb > 0 &&
        typeof ctx.createBiquadFilter === 'function'
      ) {
        const highShelf = ctx.createBiquadFilter();
        highShelf.type = 'highshelf';
        highShelf.frequency.value = 4400;
        highShelf.gain.value = profile.highBoostDb;
        busNode.connect(highShelf);
        busNode = highShelf;
      }

      busNode.connect(masterBus);

      if (profile.reverbSend > 0 && this.sfxReverbNode && this.sfxReverbReturn) {
        const sendGain = ctx.createGain();
        sendGain.gain.value = profile.reverbSend;
        busNode.connect(sendGain);
        sendGain.connect(this.sfxReverbNode);
      }

      const primarySrc = ctx.createBufferSource();
      primarySrc.buffer = primary.buffer;
      primarySrc.connect(voiceGain);
      primarySrc.start(now, primary.trimOffsetSec, effectiveDur + 0.02);
      sources.push(primarySrc);

      if (layer && profile.layerGain && profile.layerGain > 0) {
        const layerDelay = profile.layerDelaySec ?? 0;
        const layerSrc = ctx.createBufferSource();
        layerSrc.buffer = layer.buffer;
        const layerGain = ctx.createGain();
        layerGain.gain.value = profile.layerGain;
        layerSrc.connect(layerGain);
        layerGain.connect(voiceGain);

        const layerAvail = Math.max(0.05, layer.buffer.duration - layer.trimOffsetSec);
        const layerDur = Math.min(layerAvail, Math.max(0.15, effectiveDur - layerDelay));
        layerSrc.start(now + layerDelay, layer.trimOffsetSec, layerDur + 0.02);
        sources.push(layerSrc);
      }

      const voice: ActiveSfxVoice = { sources, voiceGain };
      const list = this.activeSfxVoices.get(name) ?? [];
      list.push(voice);
      this.activeSfxVoices.set(name, list);

      const removeVoice = () => {
        const current = this.activeSfxVoices.get(name);
        if (!current) return;
        const idx = current.indexOf(voice);
        if (idx >= 0) current.splice(idx, 1);
      };

      primarySrc.onended = removeVoice;
      if (typeof window !== 'undefined') {
        voice.cleanupTimer = window.setTimeout(
          removeVoice,
          Math.ceil((effectiveDur + 0.15) * 1000)
        );
      }

      this.lastSfxName = name;
      this.lastSfxVariantIndex = variantIdx;
      this.lastSfxSource = 'sample';
    } catch {
      // Ignore Web Audio scheduling race
    }
  }

  private stopMusicDeckImmediately(): void {
    const deck = this.musicDeck;
    if (!deck) return;
    this.clearFadeFor(deck);
    try {
      deck.pause();
      deck.currentTime = 0;
    } catch {
      // ignore in headless/stub environments
    }
  }

  private ensureMusicDeck(): AudioElementLike | null {
    if (this.musicDeck) return this.musicDeck;

    let deck: AudioElementLike | null = null;
    if (this.createAudioElement) {
      deck = this.createAudioElement();
    } else if (typeof Audio !== 'undefined') {
      deck = new Audio() as unknown as AudioElementLike;
    }
    if (!deck) return null;

    deck.loop = true;
    deck.preload = 'none';
    if ('playsInline' in deck) {
      try {
        deck.playsInline = true;
      } catch {
        // ignore read-only playsInline
      }
    }

    deck.addEventListener('error', () => {
      // MEDIA_ERR_ABORTED (code 1) occurs naturally during src swap -> never fallback!
      const errCode = deck?.error?.code;
      if (errCode === 1) return;

      const failedPath = this.deckTrackPath;
      if (!failedPath || !deck?.src) return;
      if (this.activeTrackPath !== failedPath || this.settings.musicMuted) return;

      this.musicFailed.add(failedPath);
      this.activeAudio = null;
      this.pendingMusicRetry = false;
      this.onFallback?.('music', failedPath);
      this.startSequencerFallback(this.desiredMood);
      this.notifyListeners();
    });

    this.musicDeck = deck;
    return deck;
  }

  private syncMusicPlayback(forceRetry = false): void {
    if (typeof window === 'undefined' && !this.createAudioElement) return;

    if (this.settings.musicMuted || this.settings.musicVolume <= 0) {
      this.musicPlayToken += 1;
      this.sequencer.stop();
      this.stopMusicDeckImmediately();
      this.activeAudio = null;
      this.activeMood = null;
      this.activeTrackPath = null;
      this.pendingMusicRetry = false;
      return;
    }

    if (!this.unlocked || this.isBackgroundPaused) return;

    const mood = this.desiredMood;
    const trackMeta = this.getActiveTrackMeta(mood);
    const targetPath = trackMeta.path;
    const targetUrl = this.resolveRuntimeAssetUrl(targetPath);

    const deck = this.ensureMusicDeck();

    // Already actively playing the exact target MP3 on the persistent deck
    if (
      !forceRetry &&
      deck &&
      this.activeAudio === deck &&
      this.activeMood === mood &&
      this.activeTrackPath === targetPath &&
      this.deckTrackPath === targetPath &&
      this.deckTrackUrl === targetUrl &&
      !deck.paused &&
      !this.pendingMusicRetry
    ) {
      this.applyLiveMusicVolume();
      if (mood === 'boss') {
        this.safeSetPlaybackRate(deck, this.bossIntense ? 1.08 : 1.0);
      }
      return;
    }

    // Already running true media-error fallback for this track
    if (
      !forceRetry &&
      this.activeMood === mood &&
      this.activeTrackPath === targetPath &&
      this.musicFailed.has(targetPath) &&
      this.sequencer.isRunning()
    ) {
      this.sequencer.setMood(mood, this.bossIntense);
      return;
    }

    // Real permanent media load error for this specific file -> fallback to sequencer
    if (this.musicFailed.has(targetPath)) {
      this.musicPlayToken += 1;
      this.stopMusicDeckImmediately();
      this.activeAudio = null;
      this.activeMood = mood;
      this.activeTrackPath = targetPath;
      this.pendingMusicRetry = false;
      this.startSequencerFallback(mood);
      this.notifyListeners();
      return;
    }

    if (!deck) {
      this.activeAudio = null;
      this.activeMood = mood;
      this.activeTrackPath = targetPath;
      this.startSequencerFallback(mood);
      this.notifyListeners();
      return;
    }

    const token = ++this.musicPlayToken;
    this.sequencer.stop();
    this.clearFadeFor(deck);

    // Guarantee previous track is immediately halted & reset before swapping src
    // (critical on iOS Safari where audio.volume is read-only and crossfade cannot silence old deck)
    const needsTrackSwap = this.deckTrackPath !== targetPath || this.deckTrackUrl !== targetUrl;
    if (needsTrackSwap) {
      if (this.deckTrackPath !== null) {
        try {
          deck.pause();
          deck.currentTime = 0;
        } catch {
          // ignore
        }
      }
      deck.src = targetUrl;
      this.deckTrackPath = targetPath;
      this.deckTrackUrl = targetUrl;
      if (typeof deck.load === 'function') {
        try {
          deck.load();
        } catch {
          // ignore
        }
      }
    }

    this.activeMood = mood;
    this.activeTrackPath = targetPath;
    this.activeAudio = deck;
    this.pendingMusicRetry = false;

    this.safeSetVolume(deck, this.settings.musicVolume);
    this.safeSetPlaybackRate(deck, mood === 'boss' && this.bossIntense ? 1.08 : 1.0);

    // Invoke play() synchronously inside the current user gesture stack!
    const playPromise = deck.play();
    if (playPromise && typeof playPromise.then === 'function') {
      playPromise
        .then(() => {
          if (this.musicPlayToken !== token) return;
          if (this.settings.musicMuted || this.isBackgroundPaused) {
            try {
              deck.pause();
            } catch {
              // ignore
            }
            return;
          }
          this.musicDeckUnlocked = true;
          this.pendingMusicRetry = false;
          this.detachAutoplayUnlockListeners();
          this.safeSetVolume(deck, this.settings.musicVolume);
          this.notifyListeners();
        })
        .catch((err: unknown) => {
          if (this.musicPlayToken !== token) return; // superseded by newer track selection

          const errName =
            err && typeof err === 'object' && 'name' in err
              ? String((err as { name?: unknown }).name ?? '')
              : '';

          // Autoplay restriction (e.g. pointerdown on iOS Safari / initial mobile lock):
          // NEVER blacklist track and NEVER start darksynthSequencer — retry exact MP3 on next tap!
          if (errName === 'NotAllowedError') {
            this.pendingMusicRetry = true;
            this.musicDeckUnlocked = false;
            this.activeAudio = null;
            this.activeTrackPath = null;
            this.attachAutoplayUnlockListeners();
            this.notifyListeners();
            return;
          }

          // Play interrupted mid-load (AbortError): NEVER fallback or blacklist; retry on next tap
          if (errName === 'AbortError') {
            this.pendingMusicRetry = true;
            this.activeAudio = null;
            this.activeTrackPath = null;
            this.attachAutoplayUnlockListeners();
            this.notifyListeners();
            return;
          }

          // Genuine unsupported media / decode / network failure -> fallback to procedural darksynth
          this.activeAudio = null;
          this.pendingMusicRetry = false;
          this.musicFailed.add(targetPath);
          this.onFallback?.('music', targetPath);
          this.startSequencerFallback(mood);
          this.notifyListeners();
        });
    } else {
      this.musicDeckUnlocked = true;
      this.pendingMusicRetry = false;
      this.detachAutoplayUnlockListeners();
      this.notifyListeners();
    }
  }

  private startSequencerFallback(mood: MusicMood): void {
    if (this.settings.musicMuted || this.settings.musicVolume <= 0) return;
    const ctx = this.ensureContext();
    if (!ctx || !this.musicMasterGain) return;
    this.musicMasterGain.gain.value = this.settings.musicVolume;
    this.sequencer.start(ctx, this.musicMasterGain, mood, this.bossIntense);
  }

  private clearFadeFor(audio: AudioElementLike): void {
    const existing = this.fadeTimers.get(audio);
    if (existing !== undefined && typeof window !== 'undefined') {
      window.clearInterval(existing);
      this.fadeTimers.delete(audio);
    }
  }
}

export const soundEngine = new ArcadeSoundEngine();

// Expose read-only diagnostics handle in browser for QA verification
if (typeof window !== 'undefined') {
  (window as unknown as { __BOARD_BREAKERS_AUDIO__?: ArcadeSoundEngine }).__BOARD_BREAKERS_AUDIO__ =
    soundEngine;
}

import {
  AUDIO_ASSET_CACHE_VERSION,
  appendAudioCacheVersion,
  resolveAudioAssetUrl,
} from './audioSettings';
import { AudioElementLike, soundEngine } from './soundEngine';
import { subscribeAppLifecycle } from '../platform/device';

export const CHANGELOG_MUSIC_PATH = 'audio/changelog_150.mp3';
export const CHANGELOG_RAIN_PATH = 'audio/ambient/changelog_rain.mp3';

export type ChangelogAudioStatus =
  | 'idle'
  | 'playing_both'
  | 'rain_only'
  | 'paused_background'
  | 'closing'
  | 'muted';

export interface ChangelogAudioSnapshot {
  isOpen: boolean;
  isMuted: boolean;
  musicEnded: boolean;
  rainSource: 'mp3' | 'procedural' | 'none';
  status: ChangelogAudioStatus;
}

export interface ChangelogSoundEngineAdapter {
  pauseMusicForOverlay(reason: string): void;
  resumeMusicAfterOverlay(reason: string): void;
  getSettings(): { musicMuted: boolean; musicVolume: number };
}

export interface ChangelogAudioDeps {
  soundEngine?: ChangelogSoundEngineAdapter;
  baseUrl?: string;
  cacheVersion?: string | null;
  fetchImpl?: typeof fetch;
  createAudioElement?: () => AudioElementLike;
  createAudioContext?: () => AudioContext | null;
  lifecycleSubscribe?: (onBackground: () => void, onForeground: () => void) => () => void;
  musicFadeInSec?: number;
  musicFadeOutSec?: number;
  closeFadeOutMs?: number;
  tickIntervalMs?: number;
}

const DEFAULT_MUSIC_FADE_IN_SEC = 3.0;
const DEFAULT_MUSIC_FADE_OUT_SEC = 3.5;
const DEFAULT_CLOSE_FADE_OUT_MS = 1500;
const DEFAULT_RAIN_FADE_IN_SEC = 1.8;
const DEFAULT_TICK_MS = 40;
const EOF_SILENCE_MARGIN_SEC = 0.15;

/**
 * Smooth cosine S-curve in [0..1].
 */
function smoothCosine(t: number): number {
  const clamped = Math.max(0, Math.min(1, t));
  return 0.5 * (1 - Math.cos(Math.PI * clamped));
}

/**
 * Computes the normalized gain [0..1] for the one-shot changelog soundtrack:
 * - Smooth fade-in over `fadeInSec` (~3.0s)
 * - Steady plateau at `1.0`
 * - Smooth fade-out over `fadeOutSec` (~3.5s) reaching exact `0.0` shortly before EOF
 */
export function computeChangelogMusicEnvelopeGain(
  currentTimeSec: number,
  durationSec: number,
  fadeInSec = DEFAULT_MUSIC_FADE_IN_SEC,
  fadeOutSec = DEFAULT_MUSIC_FADE_OUT_SEC
): number {
  if (!Number.isFinite(currentTimeSec) || currentTimeSec < 0) return 0;

  // Before duration metadata is known, apply only the gentle fade-in curve
  if (!Number.isFinite(durationSec) || durationSec <= 0) {
    if (fadeInSec <= 0) return 1;
    return smoothCosine(currentTimeSec / fadeInSec);
  }

  const effectiveEnd = Math.max(0.05, durationSec - EOF_SILENCE_MARGIN_SEC);
  if (currentTimeSec >= effectiveEnd) return 0;

  let actualFadeIn = Math.max(0, fadeInSec);
  let actualFadeOut = Math.max(0, fadeOutSec);

  // If the audio clip is shorter than fadeIn + fadeOut, scale both proportionally
  const totalFade = actualFadeIn + actualFadeOut;
  if (totalFade > effectiveEnd && totalFade > 0) {
    const ratio = effectiveEnd / totalFade;
    actualFadeIn *= ratio;
    actualFadeOut *= ratio;
  }

  let gain = 1;
  if (actualFadeIn > 0 && currentTimeSec < actualFadeIn) {
    gain = Math.min(gain, smoothCosine(currentTimeSec / actualFadeIn));
  }

  const fadeOutStart = effectiveEnd - actualFadeOut;
  if (actualFadeOut > 0 && currentTimeSec > fadeOutStart) {
    const remaining = (effectiveEnd - currentTimeSec) / actualFadeOut;
    gain = Math.min(gain, smoothCosine(remaining));
  }

  return Math.max(0, Math.min(1, gain));
}

/**
 * Generates a seamless 4-second stereo soft rain AudioBuffer fallback
 * using filtered pink/brown noise with gentle stereo decorrelation.
 */
function createProceduralRainBuffer(ctx: AudioContext): AudioBuffer {
  const sampleRate = ctx.sampleRate || 44100;
  const durationSec = 4;
  const length = Math.floor(sampleRate * durationSec);
  const buffer = ctx.createBuffer(2, length, sampleRate);
  const fadeSamples = Math.floor(sampleRate * 0.15);

  for (let ch = 0; ch < 2; ch++) {
    const data = buffer.getChannelData(ch);
    let b0 = 0;
    let b1 = 0;
    let b2 = 0;
    let b3 = 0;
    let b4 = 0;
    let b5 = 0;
    let b6 = 0;
    let seed = ch === 0 ? 1337 : 7919;

    const nextRand = () => {
      seed = (seed * 1664525 + 1013904223) >>> 0;
      return (seed / 0xffffffff) * 2 - 1;
    };

    for (let i = 0; i < length; i++) {
      const white = nextRand();
      b0 = 0.99886 * b0 + white * 0.0555179;
      b1 = 0.99332 * b1 + white * 0.0750759;
      b2 = 0.969 * b2 + white * 0.153852;
      b3 = 0.8665 * b3 + white * 0.3104856;
      b4 = 0.55 * b4 + white * 0.5329522;
      b5 = -0.7616 * b5 - white * 0.016898;
      const pink = (b0 + b1 + b2 + b3 + b4 + b5 + b6 + white * 0.5362) * 0.055;
      b6 = white * 0.115926;

      // Occasional soft raindrop micro-patter
      const drop = Math.abs(white) > 0.985 ? white * 0.09 : 0;
      data[i] = Math.max(-0.5, Math.min(0.5, pink + drop));
    }

    // Crossfade end into start for a click-free loop seam
    for (let i = 0; i < fadeSamples; i++) {
      const t = i / fadeSamples;
      const tailIdx = length - fadeSamples + i;
      data[i] = data[i] * t + data[tailIdx] * (1 - t);
    }
  }

  return buffer;
}

export class ChangelogAudioController {
  private readonly engine: ChangelogSoundEngineAdapter;
  private readonly baseUrl?: string;
  private readonly cacheVersion: string | null;
  private readonly fetchImpl?: typeof fetch;
  private readonly createAudioElementFn?: () => AudioElementLike;
  private readonly createAudioContextFn?: () => AudioContext | null;
  private readonly lifecycleSubscribe: (
    onBackground: () => void,
    onForeground: () => void
  ) => () => void;
  private readonly musicFadeInSec: number;
  private readonly musicFadeOutSec: number;
  private readonly closeFadeOutMs: number;
  private readonly tickIntervalMs: number;

  private sessionToken = 0;
  private isOpen = false;
  private isClosing = false;
  private isBackgrounded = false;
  private isMuted = false;
  private musicEnded = false;
  private rainSourceKind: 'mp3' | 'procedural' | 'none' = 'none';

  private musicAudio: AudioElementLike | null = null;
  private musicEndedListener: (() => void) | null = null;
  private musicErrorListener: (() => void) | null = null;
  private envelopeTimer: ReturnType<typeof setInterval> | null = null;
  private closeTimer: ReturnType<typeof setInterval> | null = null;

  private rainCtx: AudioContext | null = null;
  private rainBufferCache: AudioBuffer | null = null;
  private rainSourceNode: AudioBufferSourceNode | null = null;
  private rainGainNode: GainNode | null = null;
  private currentRainGain = 0;

  private unsubscribeLifecycle: (() => void) | null = null;
  private listeners = new Set<(snapshot: ChangelogAudioSnapshot) => void>();

  constructor(deps: ChangelogAudioDeps = {}) {
    this.engine = deps.soundEngine ?? soundEngine;
    this.baseUrl = deps.baseUrl;
    this.cacheVersion =
      deps.cacheVersion === undefined ? AUDIO_ASSET_CACHE_VERSION : deps.cacheVersion;
    this.fetchImpl = deps.fetchImpl;
    this.createAudioElementFn = deps.createAudioElement;
    this.createAudioContextFn = deps.createAudioContext;
    this.lifecycleSubscribe = deps.lifecycleSubscribe ?? subscribeAppLifecycle;
    this.musicFadeInSec = deps.musicFadeInSec ?? DEFAULT_MUSIC_FADE_IN_SEC;
    this.musicFadeOutSec = deps.musicFadeOutSec ?? DEFAULT_MUSIC_FADE_OUT_SEC;
    this.closeFadeOutMs = deps.closeFadeOutMs ?? DEFAULT_CLOSE_FADE_OUT_MS;
    this.tickIntervalMs = deps.tickIntervalMs ?? DEFAULT_TICK_MS;
  }

  public getSnapshot(): ChangelogAudioSnapshot {
    let status: ChangelogAudioStatus = 'idle';
    if (this.isClosing) {
      status = 'closing';
    } else if (this.isOpen) {
      if (this.isBackgrounded) {
        status = 'paused_background';
      } else if (this.isMuted) {
        status = 'muted';
      } else if (this.musicEnded) {
        status = 'rain_only';
      } else {
        status = 'playing_both';
      }
    }
    return {
      isOpen: this.isOpen,
      isMuted: this.isMuted,
      musicEnded: this.musicEnded,
      rainSource: this.rainSourceKind,
      status,
    };
  }

  public subscribe(listener: (snapshot: ChangelogAudioSnapshot) => void): () => void {
    this.listeners.add(listener);
    return () => {
      this.listeners.delete(listener);
    };
  }

  private notify(): void {
    const snap = this.getSnapshot();
    for (const listener of this.listeners) {
      listener(snap);
    }
  }

  private getTargetMusicVolume(): number {
    const settings = this.engine.getSettings();
    const base = Math.max(0.28, Math.min(0.85, settings.musicVolume * 1.15));
    return this.isMuted || this.isBackgrounded ? 0 : base;
  }

  private getTargetRainVolume(): number {
    const settings = this.engine.getSettings();
    const scaled = Math.max(0.16, Math.min(0.34, settings.musicVolume * 0.58));
    return this.isMuted || this.isBackgrounded ? 0 : scaled;
  }

  private createAudioElement(): AudioElementLike | null {
    if (this.createAudioElementFn) {
      return this.createAudioElementFn();
    }
    if (typeof Audio === 'undefined') return null;
    const el = new Audio();
    el.preload = 'auto';
    return el as unknown as AudioElementLike;
  }

  private ensureRainContext(): AudioContext | null {
    if (this.rainCtx) return this.rainCtx;
    if (this.createAudioContextFn) {
      this.rainCtx = this.createAudioContextFn();
      return this.rainCtx;
    }
    if (typeof window === 'undefined') return null;
    const Ctor =
      window.AudioContext ??
      (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
    if (!Ctor) return null;
    try {
      this.rainCtx = new Ctor();
      return this.rainCtx;
    } catch {
      return null;
    }
  }

  private clearTimers(): void {
    if (this.envelopeTimer !== null) {
      clearInterval(this.envelopeTimer);
      this.envelopeTimer = null;
    }
    if (this.closeTimer !== null) {
      clearInterval(this.closeTimer);
      this.closeTimer = null;
    }
  }

  private detachLifecycle(): void {
    if (this.unsubscribeLifecycle) {
      this.unsubscribeLifecycle();
      this.unsubscribeLifecycle = null;
    }
  }

  private stopMusicImmediately(): void {
    const el = this.musicAudio;
    this.musicAudio = null;
    if (!el) return;
    if (this.musicEndedListener) {
      el.removeEventListener?.('ended', this.musicEndedListener);
      this.musicEndedListener = null;
    }
    if (this.musicErrorListener) {
      el.removeEventListener?.('error', this.musicErrorListener);
      this.musicErrorListener = null;
    }
    try {
      el.pause();
      el.currentTime = 0;
    } catch {
      // ignore media teardown quirks
    }
  }

  private stopRainImmediately(): void {
    const src = this.rainSourceNode;
    const gain = this.rainGainNode;
    this.rainSourceNode = null;
    this.rainGainNode = null;
    this.currentRainGain = 0;
    this.rainSourceKind = 'none';
    if (src) {
      try {
        src.stop();
      } catch {
        // already stopped
      }
      try {
        src.disconnect();
      } catch {
        // ignore
      }
    }
    if (gain) {
      try {
        gain.disconnect();
      } catch {
        // ignore
      }
    }
  }

  private applyRainGain(targetGain: number, rampSec = 0.25): void {
    const clamped = Math.max(0, Math.min(1, targetGain));
    this.currentRainGain = clamped;
    const gainNode = this.rainGainNode;
    const ctx = this.rainCtx;
    if (!gainNode || !ctx) return;
    try {
      const now = ctx.currentTime;
      if (typeof gainNode.gain.cancelScheduledValues === 'function') {
        gainNode.gain.cancelScheduledValues(now);
      }
      if (typeof gainNode.gain.setValueAtTime === 'function') {
        gainNode.gain.setValueAtTime(gainNode.gain.value, now);
      }
      if (rampSec > 0 && typeof gainNode.gain.linearRampToValueAtTime === 'function') {
        gainNode.gain.linearRampToValueAtTime(clamped, now + rampSec);
      } else {
        gainNode.gain.value = clamped;
      }
    } catch {
      try {
        gainNode.gain.value = clamped;
      } catch {
        // ignore
      }
    }
  }

  private updateMusicEnvelopeTick(): void {
    const el = this.musicAudio;
    if (!el || this.musicEnded || this.isClosing || !this.isOpen) return;
    if (this.isBackgrounded) {
      this.safeSetAudioVolume(el, 0);
      return;
    }

    const duration = typeof el.duration === 'number' ? el.duration : NaN;
    const envelope = computeChangelogMusicEnvelopeGain(
      el.currentTime,
      duration,
      this.musicFadeInSec,
      this.musicFadeOutSec
    );

    const target = this.getTargetMusicVolume() * envelope;
    this.safeSetAudioVolume(el, target);

    if (Number.isFinite(duration) && duration > 0 && el.currentTime >= duration - EOF_SILENCE_MARGIN_SEC) {
      this.handleMusicCompleted();
    }
  }

  private safeSetAudioVolume(el: AudioElementLike, value: number): void {
    try {
      el.volume = Math.max(0, Math.min(1, value));
    } catch {
      // iOS Safari may make HTMLAudioElement.volume read-only
    }
  }

  private handleMusicCompleted(): void {
    if (this.musicEnded) return;
    this.musicEnded = true;
    if (this.envelopeTimer !== null) {
      clearInterval(this.envelopeTimer);
      this.envelopeTimer = null;
    }
    this.stopMusicImmediately();
    // Rain intentionally continues playing calmly until the user closes ChangelogModal!
    this.notify();
  }

  private handleEnterBackground(): void {
    if (!this.isOpen || this.isClosing || this.isBackgrounded) return;
    this.isBackgrounded = true;
    if (this.musicAudio && !this.musicEnded) {
      try {
        this.musicAudio.pause();
      } catch {
        // ignore
      }
    }
    this.applyRainGain(0, 0.15);
    if (this.rainCtx && this.rainCtx.state === 'running' && typeof this.rainCtx.suspend === 'function') {
      void this.rainCtx.suspend().catch(() => {});
    }
    this.notify();
  }

  private handleEnterForeground(): void {
    if (!this.isOpen || this.isClosing || !this.isBackgrounded) return;
    this.isBackgrounded = false;
    if (this.rainCtx && this.rainCtx.state === 'suspended' && typeof this.rainCtx.resume === 'function') {
      void this.rainCtx.resume().catch(() => {});
    }
    if (!this.isMuted) {
      this.applyRainGain(this.getTargetRainVolume(), 0.45);
      if (this.musicAudio && !this.musicEnded) {
        try {
          const playRes = this.musicAudio.play();
          if (playRes && typeof (playRes as Promise<void>).catch === 'function') {
            (playRes as Promise<void>).catch(() => {});
          }
        } catch {
          // ignore
        }
      }
    }
    this.notify();
  }

  private async startRainLoop(token: number): Promise<void> {
    const ctx = this.ensureRainContext();
    if (!ctx) return;
    if (ctx.state === 'suspended' && typeof ctx.resume === 'function') {
      await ctx.resume().catch(() => {});
    }
    if (token !== this.sessionToken || !this.isOpen || this.isClosing) return;

    let buffer: AudioBuffer | null = this.rainBufferCache;
    let sourceKind: 'mp3' | 'procedural' = buffer ? 'mp3' : 'procedural';

    if (!buffer) {
      const fetcher = this.fetchImpl ?? (typeof fetch !== 'undefined' ? fetch : undefined);
      if (fetcher) {
        try {
          const url = appendAudioCacheVersion(
            resolveAudioAssetUrl(CHANGELOG_RAIN_PATH, this.baseUrl),
            this.cacheVersion
          );
          const response = await fetcher(url);
          if (response && response.ok) {
            const arrayBuf = await response.arrayBuffer();
            if (token !== this.sessionToken || !this.isOpen || this.isClosing) return;
            const decoded = await ctx.decodeAudioData(arrayBuf.slice(0));
            if (decoded && decoded.length > 0) {
              this.rainBufferCache = decoded;
              buffer = decoded;
              sourceKind = 'mp3';
            }
          }
        } catch {
          // Silently fall back to procedural stereo rain buffer
        }
      }
    }

    if (token !== this.sessionToken || !this.isOpen || this.isClosing) return;

    if (!buffer) {
      try {
        buffer = createProceduralRainBuffer(ctx);
        sourceKind = 'procedural';
      } catch {
        return;
      }
    }

    if (token !== this.sessionToken || !this.isOpen || this.isClosing) return;

    try {
      const src = ctx.createBufferSource();
      src.buffer = buffer;
      src.loop = true;

      const gain = ctx.createGain();
      gain.gain.value = 0;

      src.connect(gain);
      gain.connect(ctx.destination);
      src.start(0);

      this.rainSourceNode = src;
      this.rainGainNode = gain;
      this.rainSourceKind = sourceKind;

      if (!this.isBackgrounded && !this.isMuted) {
        this.applyRainGain(this.getTargetRainVolume(), DEFAULT_RAIN_FADE_IN_SEC);
      }
      this.notify();
    } catch {
      // Ignore Web Audio node start failures in headless/restricted environments
    }
  }

  private startOneShotMusic(token: number): void {
    const el = this.createAudioElement();
    if (!el) {
      this.musicEnded = true;
      this.notify();
      return;
    }

    const url = appendAudioCacheVersion(
      resolveAudioAssetUrl(CHANGELOG_MUSIC_PATH, this.baseUrl),
      this.cacheVersion
    );

    el.loop = false;
    el.preload = 'auto';
    el.src = url;
    this.safeSetAudioVolume(el, 0);

    const onEnded = () => {
      if (token !== this.sessionToken) return;
      this.handleMusicCompleted();
    };
    const onError = () => {
      if (token !== this.sessionToken) return;
      this.handleMusicCompleted();
    };

    this.musicAudio = el;
    this.musicEndedListener = onEnded;
    this.musicErrorListener = onError;
    el.addEventListener('ended', onEnded);
    el.addEventListener('error', onError);

    try {
      const playResult = el.play();
      if (playResult && typeof (playResult as Promise<void>).catch === 'function') {
        (playResult as Promise<void>).catch(() => {
          if (token === this.sessionToken) {
            this.handleMusicCompleted();
          }
        });
      }
    } catch {
      this.handleMusicCompleted();
      return;
    }

    this.envelopeTimer = setInterval(() => {
      if (token !== this.sessionToken) return;
      this.updateMusicEnvelopeTick();
    }, this.tickIntervalMs);
  }

  /**
   * Opens the exclusive Changelog audio scene:
   * - Pauses menu/game music via `soundEngine.pauseMusicForOverlay('changelog')`
   * - Plays `changelog_150.mp3` once with smooth ~3.0s fade-in & ~3.5s fade-out
   * - Loops seamless CC0 stereo rain (with procedural fallback) even after music ends
   * - Subscribes to app lifecycle so backgrounding/minimizing pauses both tracks cleanly
   */
  public open(): void {
    const token = ++this.sessionToken;
    this.clearTimers();
    this.stopMusicImmediately();
    this.stopRainImmediately();
    this.detachLifecycle();

    this.isOpen = true;
    this.isClosing = false;
    this.isBackgrounded = false;
    this.musicEnded = false;
    this.isMuted = this.engine.getSettings().musicMuted;

    this.engine.pauseMusicForOverlay('changelog');

    this.unsubscribeLifecycle = this.lifecycleSubscribe(
      () => this.handleEnterBackground(),
      () => this.handleEnterForeground()
    );

    this.startOneShotMusic(token);
    void this.startRainLoop(token);
    this.notify();
  }

  public setMuted(muted: boolean): void {
    if (this.isMuted === muted) return;
    this.isMuted = muted;
    if (!this.isOpen || this.isClosing) {
      this.notify();
      return;
    }
    if (muted) {
      this.applyRainGain(0, 0.2);
      if (this.musicAudio && !this.musicEnded) {
        this.safeSetAudioVolume(this.musicAudio, 0);
      }
    } else if (!this.isBackgrounded) {
      this.applyRainGain(this.getTargetRainVolume(), 0.35);
      this.updateMusicEnvelopeTick();
    }
    this.notify();
  }

  public toggleMuted(): boolean {
    this.setMuted(!this.isMuted);
    return this.isMuted;
  }

  /**
   * Smoothly fades out both rain and active music (~1.5s) on modal close,
   * cleans up all nodes, and restores menu music.
   */
  public close(): void {
    if (!this.isOpen && !this.isClosing) return;
    const token = ++this.sessionToken;
    this.isOpen = false;
    this.isClosing = true;
    this.detachLifecycle();
    if (this.envelopeTimer !== null) {
      clearInterval(this.envelopeTimer);
      this.envelopeTimer = null;
    }
    if (this.closeTimer !== null) {
      clearInterval(this.closeTimer);
      this.closeTimer = null;
    }

    const finalize = () => {
      if (token !== this.sessionToken) return;
      this.clearTimers();
      this.stopMusicImmediately();
      this.stopRainImmediately();
      this.isClosing = false;
      this.isBackgrounded = false;
      this.engine.resumeMusicAfterOverlay('changelog');
      this.notify();
    };

    if (this.closeFadeOutMs <= 0 || this.isMuted || this.isBackgrounded) {
      finalize();
      return;
    }

    const startRain = this.currentRainGain;
    const startMusic = this.musicAudio ? this.musicAudio.volume : 0;
    const startAt = Date.now();
    const durationMs = this.closeFadeOutMs;

    // Schedule Web Audio linear ramp on rain gain directly for butter-smooth fade
    this.applyRainGain(0, durationMs / 1000);

    this.notify();

    this.closeTimer = setInterval(() => {
      if (token !== this.sessionToken) {
        this.clearTimers();
        return;
      }
      const elapsed = Date.now() - startAt;
      const progress = Math.min(1, elapsed / durationMs);
      const factor = 1 - smoothCosine(progress);
      if (this.musicAudio && startMusic > 0) {
        this.safeSetAudioVolume(this.musicAudio, startMusic * factor);
      }
      this.currentRainGain = startRain * factor;
      if (progress >= 1) {
        finalize();
      }
    }, this.tickIntervalMs);
  }

  /**
   * Immediate synchronous teardown (for unmount or tests).
   */
  public dispose(): void {
    this.sessionToken += 1;
    const wasActive = this.isOpen || this.isClosing;
    this.isOpen = false;
    this.isClosing = false;
    this.isBackgrounded = false;
    this.clearTimers();
    this.detachLifecycle();
    this.stopMusicImmediately();
    this.stopRainImmediately();
    if (wasActive) {
      this.engine.resumeMusicAfterOverlay('changelog');
    }
    this.notify();
  }
}

export const changelogAudio = new ChangelogAudioController();

import { afterEach, describe, expect, it, vi } from 'vitest';
import {
  ChangelogAudioController,
  computeChangelogMusicEnvelopeGain,
} from '../changelogAudio';
import { AudioElementLike } from '../soundEngine';

function createMockAudioElement(durationSec = 30): {
  el: AudioElementLike;
  emit: (event: string) => void;
} {
  const listeners = new Map<string, Set<() => void>>();
  const el: AudioElementLike = {
    src: '',
    loop: true,
    preload: 'none',
    volume: 1,
    playbackRate: 1,
    currentTime: 0,
    duration: durationSec,
    paused: true,
    error: null,
    play: vi.fn(() => {
      (el as { paused: boolean }).paused = false;
      return Promise.resolve();
    }),
    pause: vi.fn(() => {
      (el as { paused: boolean }).paused = true;
    }),
    addEventListener(type, listener) {
      if (!listeners.has(type)) listeners.set(type, new Set());
      listeners.get(type)!.add(listener);
    },
    removeEventListener(type, listener) {
      listeners.get(type)?.delete(listener);
    },
  };
  return {
    el,
    emit(event: string) {
      for (const cb of listeners.get(event) ?? []) cb();
    },
  };
}

function createMockAudioContext() {
  const createdSources: Array<{
    buffer: unknown;
    loop: boolean;
    started: boolean;
    stopped: boolean;
    connect: ReturnType<typeof vi.fn>;
    start: ReturnType<typeof vi.fn>;
    stop: ReturnType<typeof vi.fn>;
    disconnect: ReturnType<typeof vi.fn>;
  }> = [];

  const createdGains: Array<{
    gain: {
      value: number;
      cancelScheduledValues: ReturnType<typeof vi.fn>;
      setValueAtTime: ReturnType<typeof vi.fn>;
      linearRampToValueAtTime: ReturnType<typeof vi.fn>;
    };
    connect: ReturnType<typeof vi.fn>;
    disconnect: ReturnType<typeof vi.fn>;
  }> = [];

  const ctx = {
    state: 'running' as AudioContextState,
    sampleRate: 44100,
    currentTime: 0,
    destination: {},
    resume: vi.fn(async () => {
      ctx.state = 'running';
    }),
    suspend: vi.fn(async () => {
      ctx.state = 'suspended';
    }),
    createBuffer: vi.fn((channels: number, length: number, sampleRate: number) => ({
      numberOfChannels: channels,
      length,
      sampleRate,
      getChannelData: () => new Float32Array(length),
    })),
    decodeAudioData: vi.fn(async () => ({
      numberOfChannels: 2,
      length: 44100,
      sampleRate: 44100,
      getChannelData: () => new Float32Array(44100),
    })),
    createBufferSource: vi.fn(() => {
      const node = {
        buffer: null as unknown,
        loop: false,
        started: false,
        stopped: false,
        connect: vi.fn(),
        start: vi.fn(() => {
          node.started = true;
        }),
        stop: vi.fn(() => {
          node.stopped = true;
        }),
        disconnect: vi.fn(),
      };
      createdSources.push(node);
      return node;
    }),
    createGain: vi.fn(() => {
      const g = {
        gain: {
          value: 0,
          cancelScheduledValues: vi.fn(),
          setValueAtTime: vi.fn(),
          linearRampToValueAtTime: vi.fn((target: number) => {
            g.gain.value = target;
          }),
        },
        connect: vi.fn(),
        disconnect: vi.fn(),
      };
      createdGains.push(g);
      return g;
    }),
  };

  return { ctx: ctx as unknown as AudioContext, rawCtx: ctx, createdSources, createdGains };
}

describe('changelogAudio — Exclusive v1.5.0 track + rain loop & lifecycle', () => {
  afterEach(() => {
    vi.useRealTimers();
    vi.restoreAllMocks();
  });

  it('computes smooth fade-in (3.0s), plateau (1.0), and fade-out (3.5s) to exact 0 before EOF', () => {
    expect(computeChangelogMusicEnvelopeGain(0, 30, 3.0, 3.5)).toBe(0);
    const midFadeIn = computeChangelogMusicEnvelopeGain(1.5, 30, 3.0, 3.5);
    expect(midFadeIn).toBeGreaterThan(0.45);
    expect(midFadeIn).toBeLessThan(0.55);

    expect(computeChangelogMusicEnvelopeGain(10, 30, 3.0, 3.5)).toBe(1);

    const midFadeOut = computeChangelogMusicEnvelopeGain(28.1, 30, 3.0, 3.5);
    expect(midFadeOut).toBeGreaterThan(0.35);
    expect(midFadeOut).toBeLessThan(0.65);

    expect(computeChangelogMusicEnvelopeGain(29.86, 30, 3.0, 3.5)).toBe(0);
    expect(computeChangelogMusicEnvelopeGain(30, 30, 3.0, 3.5)).toBe(0);

    // Very short clip still scales proportionally and hits 0 before EOF
    expect(computeChangelogMusicEnvelopeGain(1.0, 2.0, 3.0, 3.5)).toBeGreaterThan(0.5);
    expect(computeChangelogMusicEnvelopeGain(1.9, 2.0, 3.0, 3.5)).toBe(0);
  });

  it('plays changelog_150.mp3 once (loop=false), keeps rain looping after music ends, and fades out on close', async () => {
    vi.useFakeTimers();
    const { el, emit } = createMockAudioElement(24);
    const { ctx, createdSources } = createMockAudioContext();
    const pauseOverlay = vi.fn();
    const resumeOverlay = vi.fn();

    const mockFetch = vi.fn(async () => ({
      ok: true,
      arrayBuffer: async () => new ArrayBuffer(128),
    })) as unknown as typeof fetch;

    const controller = new ChangelogAudioController({
      soundEngine: {
        pauseMusicForOverlay: pauseOverlay,
        resumeMusicAfterOverlay: resumeOverlay,
        getSettings: () => ({ musicMuted: false, musicVolume: 0.5 }),
      },
      createAudioElement: () => el,
      createAudioContext: () => ctx,
      fetchImpl: mockFetch,
      lifecycleSubscribe: () => () => {},
      closeFadeOutMs: 600,
      tickIntervalMs: 50,
    });

    controller.open();
    await Promise.resolve();
    await Promise.resolve();
    await Promise.resolve();

    expect(pauseOverlay).toHaveBeenCalledWith('changelog');
    expect(el.loop).toBe(false);
    expect(el.src).toContain('audio/changelog_150.mp3');
    expect(createdSources).toHaveLength(1);
    expect(createdSources[0].loop).toBe(true);
    expect(controller.getSnapshot().status).toBe('playing_both');
    expect(controller.getSnapshot().rainSource).toBe('mp3');

    // Music finishes -> rain keeps playing!
    emit('ended');
    expect(controller.getSnapshot().musicEnded).toBe(true);
    expect(controller.getSnapshot().status).toBe('rain_only');
    expect(createdSources[0].stopped).toBe(false);
    expect(resumeOverlay).not.toHaveBeenCalled();

    // Close modal -> smooth fade out then cleanup & resume menu music
    controller.close();
    expect(controller.getSnapshot().status).toBe('closing');
    vi.advanceTimersByTime(650);

    expect(createdSources[0].stopped).toBe(true);
    expect(resumeOverlay).toHaveBeenCalledWith('changelog');
    expect(controller.getSnapshot().status).toBe('idle');
  });

  it('pauses both music and rain on background lifecycle and resumes on foreground return', async () => {
    const { el } = createMockAudioElement(30);
    const { ctx, rawCtx } = createMockAudioContext();
    let triggerBg: () => void = () => {};
    let triggerFg: () => void = () => {};

    const controller = new ChangelogAudioController({
      soundEngine: {
        pauseMusicForOverlay: vi.fn(),
        resumeMusicAfterOverlay: vi.fn(),
        getSettings: () => ({ musicMuted: false, musicVolume: 0.5 }),
      },
      createAudioElement: () => el,
      createAudioContext: () => ctx,
      fetchImpl: vi.fn(async () => ({ ok: false })) as unknown as typeof fetch,
      lifecycleSubscribe: (onBg, onFg) => {
        triggerBg = onBg;
        triggerFg = onFg;
        return () => {};
      },
      closeFadeOutMs: 0,
    });

    controller.open();
    await Promise.resolve();
    await Promise.resolve();

    // Failed MP3 fetch silently falls back to procedural stereo rain buffer
    expect(controller.getSnapshot().rainSource).toBe('procedural');

    triggerBg();
    expect(controller.getSnapshot().status).toBe('paused_background');
    expect(el.pause).toHaveBeenCalled();
    expect(rawCtx.suspend).toHaveBeenCalled();

    triggerFg();
    expect(controller.getSnapshot().status).toBe('playing_both');
    expect(rawCtx.resume).toHaveBeenCalled();
    expect(el.play).toHaveBeenCalledTimes(2);

    controller.dispose();
  });
});

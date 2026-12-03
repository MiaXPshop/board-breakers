import { afterEach, describe, expect, it, vi } from 'vitest';
import { StorageLike } from '../../audio/audioSettings';
import {
  HAPTICS_STORAGE_KEY,
  HAPTIC_PATTERNS,
  LifecycleEnv,
  NavigatorLike,
  WakeLockSentinelLike,
  canNativeShare,
  clearBackHandlers,
  createScreenWakeLockController,
  dispatchBackNavigation,
  hapticFeedback,
  isHapticsEnabled,
  isHapticsSupported,
  registerBackHandler,
  setHapticsEnabled,
  shareOrCopy,
  subscribeAppLifecycle,
  subscribeHapticsPreference,
} from '../device';

function createMemoryStorage(initial: Record<string, string> = {}): StorageLike {
  const map = new Map<string, string>(Object.entries(initial));
  return {
    getItem: (k: string) => map.get(k) ?? null,
    setItem: (k: string, v: string) => {
      map.set(k, v);
    },
  };
}

function createMockLifecycleEnv(initiallyHidden = false): {
  env: LifecycleEnv;
  setHidden: (hidden: boolean) => void;
  emitDoc: (event: string) => void;
  emitWin: (event: string) => void;
  listenerCounts: () => { doc: number; win: number };
} {
  const docListeners = new Map<string, Set<() => void>>();
  const winListeners = new Map<string, Set<() => void>>();

  const doc = {
    hidden: initiallyHidden,
    visibilityState: initiallyHidden ? 'hidden' : 'visible',
    addEventListener(type: string, fn: () => void) {
      if (!docListeners.has(type)) docListeners.set(type, new Set());
      docListeners.get(type)!.add(fn);
    },
    removeEventListener(type: string, fn: () => void) {
      docListeners.get(type)?.delete(fn);
    },
  };

  const win = {
    addEventListener(type: string, fn: () => void) {
      if (!winListeners.has(type)) winListeners.set(type, new Set());
      winListeners.get(type)!.add(fn);
    },
    removeEventListener(type: string, fn: () => void) {
      winListeners.get(type)?.delete(fn);
    },
  };

  return {
    env: { doc, win },
    setHidden(hidden: boolean) {
      doc.hidden = hidden;
      doc.visibilityState = hidden ? 'hidden' : 'visible';
    },
    emitDoc(event: string) {
      for (const fn of docListeners.get(event) ?? []) fn();
    },
    emitWin(event: string) {
      for (const fn of winListeners.get(event) ?? []) fn();
    },
    listenerCounts() {
      let d = 0;
      let w = 0;
      for (const s of docListeners.values()) d += s.size;
      for (const s of winListeners.values()) w += s.size;
      return { doc: d, win: w };
    },
  };
}

afterEach(() => {
  clearBackHandlers();
});

describe('Platform Layer — shareOrCopy', () => {
  it('uses native navigator.share when available and returns "shared"', async () => {
    const share = vi.fn(async () => undefined);
    const writeText = vi.fn(async () => undefined);
    const nav: NavigatorLike = { share, clipboard: { writeText } };

    expect(canNativeShare(nav)).toBe(true);
    const result = await shareOrCopy(
      { title: 'Board Breakers', text: 'Код K7M9X', url: 'https://example.test/?room=K7M9X' },
      { nav }
    );

    expect(result).toBe('shared');
    expect(share).toHaveBeenCalledTimes(1);
    expect(writeText).not.toHaveBeenCalled();
  });

  it('returns "cancelled" on AbortError without overwriting clipboard', async () => {
    const abortErr = Object.assign(new Error('User cancelled'), { name: 'AbortError' });
    const share = vi.fn(async () => {
      throw abortErr;
    });
    const writeText = vi.fn(async () => undefined);
    const nav: NavigatorLike = { share, clipboard: { writeText } };

    const result = await shareOrCopy({ url: 'https://example.test/?room=K7M9X' }, { nav });
    expect(result).toBe('cancelled');
    expect(writeText).not.toHaveBeenCalled();
  });

  it('falls back to clipboard.writeText when native share is unavailable or bypassed', async () => {
    const writeText = vi.fn(async () => undefined);
    const navNoShare: NavigatorLike = { clipboard: { writeText } };

    expect(canNativeShare(navNoShare)).toBe(false);
    const res1 = await shareOrCopy({ url: 'https://example.test/?room=ABCDE' }, { nav: navNoShare });
    expect(res1).toBe('copied');
    expect(writeText).toHaveBeenCalledWith('https://example.test/?room=ABCDE');

    const share = vi.fn(async () => undefined);
    const navBoth: NavigatorLike = { share, clipboard: { writeText } };
    const res2 = await shareOrCopy(
      { text: 'ABCDE' },
      { nav: navBoth, preferNativeShare: false }
    );
    expect(res2).toBe('copied');
    expect(share).not.toHaveBeenCalled();
    expect(writeText).toHaveBeenLastCalledWith('ABCDE');
  });

  it('returns "failed" gracefully when neither share nor clipboard is available', async () => {
    const result = await shareOrCopy({ text: 'ABCDE' }, { nav: {} });
    expect(result).toBe('failed');
  });

  it('uses native Capacitor Share adapter in native APK mode and handles cancel without clipboard write', async () => {
    const nativeShare = vi.fn(async () => undefined);
    const writeText = vi.fn(async () => undefined);

    expect(canNativeShare(undefined, true)).toBe(true);
    const ok = await shareOrCopy(
      { title: 'Board Breakers', url: 'https://miaxpshop.github.io/board-breakers/?room=K7M9X' },
      { nav: { clipboard: { writeText } }, native: { isNative: true, nativeShare } }
    );
    expect(ok).toBe('shared');
    expect(nativeShare).toHaveBeenCalledTimes(1);
    expect(writeText).not.toHaveBeenCalled();

    const cancelledShare = vi.fn(async () => {
      throw new Error('Share canceled');
    });
    const cancelled = await shareOrCopy(
      { url: 'https://miaxpshop.github.io/board-breakers/?room=K7M9X' },
      { nav: { clipboard: { writeText } }, native: { isNative: true, nativeShare: cancelledShare } }
    );
    expect(cancelled).toBe('cancelled');
    expect(writeText).not.toHaveBeenCalled();
  });
});

describe('Platform Layer — Haptics (Web Vibration API & Native Capacitor)', () => {
  it('maps HapticKind to Capacitor ImpactStyle (light/medium/heavy) in native mode and respects preference toggle', () => {
    const storage = createMemoryStorage();
    const hapticsImpact = vi.fn();

    expect(isHapticsSupported(undefined, true)).toBe(true);
    expect(hapticFeedback('tap', { storage, native: { isNative: true, hapticsImpact } })).toBe(true);
    expect(hapticsImpact).toHaveBeenLastCalledWith('light');

    expect(hapticFeedback('hit', { storage, native: { isNative: true, hapticsImpact } })).toBe(true);
    expect(hapticsImpact).toHaveBeenLastCalledWith('medium');

    expect(hapticFeedback('ability', { storage, native: { isNative: true, hapticsImpact } })).toBe(true);
    expect(hapticsImpact).toHaveBeenLastCalledWith('medium');

    expect(hapticFeedback('heavy', { storage, native: { isNative: true, hapticsImpact } })).toBe(true);
    expect(hapticsImpact).toHaveBeenLastCalledWith('heavy');

    setHapticsEnabled(false, storage);
    expect(hapticFeedback('heavy', { storage, native: { isNative: true, hapticsImpact } })).toBe(false);
    expect(hapticsImpact).toHaveBeenCalledTimes(4);
  });
  it('detects support strictly from navigator.vibrate and triggers exact patterns', () => {
    const vibrate = vi.fn(() => true);
    const storage = createMemoryStorage();
    const supportedNav: NavigatorLike = { vibrate };
    const unsupportedNav: NavigatorLike = {};

    expect(isHapticsSupported(supportedNav)).toBe(true);
    expect(isHapticsSupported(unsupportedNav)).toBe(false);

    expect(hapticFeedback('tap', { nav: supportedNav, storage })).toBe(true);
    expect(vibrate).toHaveBeenLastCalledWith(HAPTIC_PATTERNS.tap);

    expect(hapticFeedback('heavy', { nav: supportedNav, storage })).toBe(true);
    expect(vibrate).toHaveBeenLastCalledWith(HAPTIC_PATTERNS.heavy);

    // Safe no-op on iOS Safari / desktop without navigator.vibrate
    expect(hapticFeedback('hit', { nav: unsupportedNav, storage })).toBe(false);
  });

  it('persists haptics preference and notifies subscribers', () => {
    const storage = createMemoryStorage();
    const vibrate = vi.fn(() => true);
    const listener = vi.fn();
    const unsub = subscribeHapticsPreference(listener);

    expect(isHapticsEnabled(storage)).toBe(true);
    setHapticsEnabled(false, storage);
    expect(storage.getItem(HAPTICS_STORAGE_KEY)).toBe('0');
    expect(isHapticsEnabled(storage)).toBe(false);
    expect(listener).toHaveBeenCalledWith(false);
    expect(hapticFeedback('ability', { nav: { vibrate }, storage })).toBe(false);
    expect(vibrate).not.toHaveBeenCalled();

    setHapticsEnabled(true, storage);
    expect(storage.getItem(HAPTICS_STORAGE_KEY)).toBe('1');
    expect(isHapticsEnabled(storage)).toBe(true);
    expect(hapticFeedback('ability', { nav: { vibrate }, storage })).toBe(true);
    expect(vibrate).toHaveBeenCalledWith(HAPTIC_PATTERNS.ability);

    unsub();
  });
});

describe('Platform Layer — App Background/Foreground Lifecycle', () => {
  it('deduplicates background/foreground transitions across visibilitychange, pagehide, pageshow and focus', () => {
    const mock = createMockLifecycleEnv(false);
    const onBg = vi.fn();
    const onFg = vi.fn();

    const unsub = subscribeAppLifecycle(onBg, onFg, mock.env);
    expect(mock.listenerCounts()).toEqual({ doc: 1, win: 3 });

    // Going to background via visibilitychange + pagehide fires onBg only ONCE
    mock.setHidden(true);
    mock.emitDoc('visibilitychange');
    mock.emitWin('pagehide');
    expect(onBg).toHaveBeenCalledTimes(1);
    expect(onFg).toHaveBeenCalledTimes(0);

    // Focus while still hidden does NOT prematurely trigger foreground
    mock.emitWin('focus');
    expect(onFg).toHaveBeenCalledTimes(0);

    // Returning to foreground via visibilitychange + pageshow + focus fires onFg only ONCE
    mock.setHidden(false);
    mock.emitDoc('visibilitychange');
    mock.emitWin('pageshow');
    mock.emitWin('focus');
    expect(onFg).toHaveBeenCalledTimes(1);

    // Unsubscribe removes all listeners
    unsub();
    expect(mock.listenerCounts()).toEqual({ doc: 0, win: 0 });
    mock.setHidden(true);
    mock.emitDoc('visibilitychange');
    expect(onBg).toHaveBeenCalledTimes(1);
  });
});

describe('Platform Layer — Unified LIFO Back-Button Stack', () => {
  it('dispatches handlers in priority order and LIFO order within equal priority', () => {
    const calls: string[] = [];

    const unsubLow = registerBackHandler(() => {
      calls.push('selection');
      return true;
    }, 10);
    const unsubMid1 = registerBackHandler(() => {
      calls.push('modal-1');
      return true;
    }, 30);
    const unsubMid2 = registerBackHandler(() => {
      calls.push('modal-2');
      return true;
    }, 30);
    const unsubHigh = registerBackHandler(() => {
      calls.push('audio-panel');
      return true;
    }, 50);

    expect(dispatchBackNavigation()).toBe(true);
    expect(calls).toEqual(['audio-panel']);

    unsubHigh();
    expect(dispatchBackNavigation()).toBe(true);
    expect(calls).toEqual(['audio-panel', 'modal-2']);

    unsubMid2();
    expect(dispatchBackNavigation()).toBe(true);
    expect(calls).toEqual(['audio-panel', 'modal-2', 'modal-1']);

    unsubMid1();
    expect(dispatchBackNavigation()).toBe(true);
    expect(calls).toEqual(['audio-panel', 'modal-2', 'modal-1', 'selection']);

    unsubLow();
    expect(dispatchBackNavigation()).toBe(false);
  });

  it('falls through to lower-priority handler when a handler returns false', () => {
    const calls: string[] = [];
    registerBackHandler(() => {
      calls.push('fallback');
      return true;
    }, 10);
    registerBackHandler(() => {
      calls.push('skipped');
      return false;
    }, 40);

    expect(dispatchBackNavigation()).toBe(true);
    expect(calls).toEqual(['skipped', 'fallback']);
  });
});

describe('Platform Layer — Screen Wake Lock API', () => {
  it('behaves as a safe no-op when navigator.wakeLock is unsupported', async () => {
    const ctrl = createScreenWakeLockController({ nav: {} });
    expect(ctrl.isSupported()).toBe(false);
    expect(await ctrl.acquire()).toBe(false);
    expect(ctrl.isActive()).toBe(false);
    await expect(ctrl.release()).resolves.toBeUndefined();
    ctrl.dispose();
  });

  it('acquires screen wake lock, releases on background, and automatically re-acquires on foreground', async () => {
    let onBg: (() => void) | null = null;
    let onFg: (() => void) | null = null;
    const sentinels: Array<{ released: boolean; release: ReturnType<typeof vi.fn> }> = [];

    const request = vi.fn(async () => {
      const s = {
        released: false,
        release: vi.fn(async () => {
          s.released = true;
        }),
        addEventListener: vi.fn(),
        removeEventListener: vi.fn(),
      };
      sentinels.push(s);
      return s as unknown as WakeLockSentinelLike;
    });

    const ctrl = createScreenWakeLockController({
      nav: { wakeLock: { request } },
      doc: { hidden: false, visibilityState: 'visible' },
      lifecycleSubscribe: (bg, fg) => {
        onBg = bg;
        onFg = fg;
        return () => {
          onBg = null;
          onFg = null;
        };
      },
    });

    expect(ctrl.isSupported()).toBe(true);
    expect(await ctrl.acquire()).toBe(true);
    expect(ctrl.isActive()).toBe(true);
    expect(request).toHaveBeenCalledWith('screen');

    // Background releases the sentinel
    onBg!();
    await Promise.resolve();
    expect(sentinels[0].release).toHaveBeenCalledTimes(1);
    expect(ctrl.isActive()).toBe(false);

    // Foreground re-acquires automatically
    onFg!();
    await Promise.resolve();
    await Promise.resolve();
    expect(request).toHaveBeenCalledTimes(2);
    expect(ctrl.isActive()).toBe(true);

    ctrl.dispose();
    await Promise.resolve();
    expect(sentinels[1].release).toHaveBeenCalledTimes(1);
  });
});

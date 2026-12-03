import { Capacitor } from '@capacitor/core';
import { App as CapApp } from '@capacitor/app';
import { Haptics, ImpactStyle } from '@capacitor/haptics';
import { Share as CapShare } from '@capacitor/share';
import { StatusBar, Style } from '@capacitor/status-bar';
import { useEffect, useState } from 'react';
import { StorageLike } from '../audio/audioSettings';

export type HapticKind = 'tap' | 'hit' | 'ability' | 'heavy';

export const HAPTICS_STORAGE_KEY = 'board_breakers_haptics_enabled';

export const HAPTIC_PATTERNS: Record<HapticKind, number | number[]> = {
  tap: 12,
  hit: [22, 20, 35],
  ability: [18, 25, 28],
  heavy: [45, 30, 65],
};

export interface SharePayload {
  title?: string;
  text?: string;
  url?: string;
}

export type ShareResult = 'shared' | 'copied' | 'cancelled' | 'failed';

export interface WakeLockSentinelLike {
  readonly released?: boolean;
  release: () => Promise<void>;
  addEventListener?: (type: 'release', listener: () => void) => void;
  removeEventListener?: (type: 'release', listener: () => void) => void;
}

export interface NavigatorLike {
  share?: (data: SharePayload) => Promise<void>;
  clipboard?: { writeText: (text: string) => Promise<void> };
  vibrate?: (pattern: number | number[]) => boolean;
  wakeLock?: {
    request: (type: 'screen') => Promise<WakeLockSentinelLike>;
  };
}

export interface NativePlatformAdapters {
  isNative?: boolean;
  hapticsImpact?: (style: 'light' | 'medium' | 'heavy') => Promise<void> | void;
  nativeShare?: (payload: SharePayload) => Promise<void>;
}

export interface LifecycleEnv {
  doc?: {
    hidden?: boolean;
    visibilityState?: string;
    addEventListener: (type: string, listener: () => void) => void;
    removeEventListener: (type: string, listener: () => void) => void;
  };
  win?: {
    addEventListener: (type: string, listener: () => void) => void;
    removeEventListener: (type: string, listener: () => void) => void;
  };
}

const hapticsListeners = new Set<(enabled: boolean) => void>();
let nativeShellInitialized = false;

function safeLocalStorage(): StorageLike | null {
  try {
    return typeof window !== 'undefined' ? window.localStorage : null;
  } catch {
    return null;
  }
}

function defaultNavigator(): NavigatorLike | undefined {
  return typeof navigator !== 'undefined' ? (navigator as unknown as NavigatorLike) : undefined;
}

/**
 * Returns true when running inside the native Capacitor Android/iOS shell, false in web browsers.
 */
export function isNativeApp(): boolean {
  try {
    return Capacitor.isNativePlatform();
  } catch {
    return false;
  }
}

/**
 * Returns true when tactile feedback is supported:
 * - Always true inside native Capacitor APK (via @capacitor/haptics)
 * - In web browsers, true ONLY when navigator.vibrate is exposed (false on iOS Safari / desktop).
 */
export function isHapticsSupported(
  nav?: NavigatorLike,
  isNative?: boolean
): boolean {
  const native = isNative ?? (nav === undefined && isNativeApp());
  if (native) return true;
  const resolvedNav = nav ?? defaultNavigator();
  return Boolean(resolvedNav && typeof resolvedNav.vibrate === 'function');
}

export function isHapticsEnabled(storage?: StorageLike | null): boolean {
  const store = storage ?? safeLocalStorage();
  if (!store) return true;
  try {
    const raw = store.getItem(HAPTICS_STORAGE_KEY);
    if (raw === '0' || raw === 'false') return false;
    return true;
  } catch {
    return true;
  }
}

export function setHapticsEnabled(enabled: boolean, storage?: StorageLike | null): void {
  const store = storage ?? safeLocalStorage();
  if (store) {
    try {
      store.setItem(HAPTICS_STORAGE_KEY, enabled ? '1' : '0');
    } catch {
      // ignore privacy mode / quota errors
    }
  }
  for (const listener of hapticsListeners) {
    listener(enabled);
  }
}

export function subscribeHapticsPreference(listener: (enabled: boolean) => void): () => void {
  hapticsListeners.add(listener);
  return () => {
    hapticsListeners.delete(listener);
  };
}

function mapHapticToImpact(kind: HapticKind): { label: 'light' | 'medium' | 'heavy'; style: ImpactStyle } {
  switch (kind) {
    case 'tap':
      return { label: 'light', style: ImpactStyle.Light };
    case 'heavy':
      return { label: 'heavy', style: ImpactStyle.Heavy };
    case 'hit':
    case 'ability':
    default:
      return { label: 'medium', style: ImpactStyle.Medium };
  }
}

/**
 * Triggers tactile vibration via @capacitor/haptics in native APK, or Web Vibration API in browsers.
 * Safe no-op whenever disabled or unsupported.
 */
export function hapticFeedback(
  kind: HapticKind,
  deps?: { nav?: NavigatorLike; storage?: StorageLike | null; native?: NativePlatformAdapters }
): boolean {
  if (!isHapticsEnabled(deps?.storage)) return false;

  const useNative = deps?.native?.isNative ?? (deps?.nav === undefined && isNativeApp());
  if (useNative) {
    const { label, style } = mapHapticToImpact(kind);
    try {
      if (deps?.native?.hapticsImpact) {
        void Promise.resolve(deps.native.hapticsImpact(label)).catch(() => {});
      } else {
        void Haptics.impact({ style }).catch(() => {});
      }
      return true;
    } catch {
      return false;
    }
  }

  const nav = deps?.nav ?? defaultNavigator();
  if (!isHapticsSupported(nav, false)) return false;
  try {
    nav!.vibrate!(HAPTIC_PATTERNS[kind]);
    return true;
  } catch {
    return false;
  }
}

export function canNativeShare(nav?: NavigatorLike, isNative?: boolean): boolean {
  const native = isNative ?? (nav === undefined && isNativeApp());
  if (native) return true;
  const resolvedNav = nav ?? defaultNavigator();
  return Boolean(resolvedNav && typeof resolvedNav.share === 'function');
}

function isShareCancelledError(err: unknown): boolean {
  if (!err || typeof err !== 'object') return false;
  const name = String((err as { name?: unknown }).name ?? '');
  if (name === 'AbortError') return true;
  const msg = String((err as { message?: unknown }).message ?? '');
  return /cancel/i.test(msg);
}

/**
 * Shares an invite link via @capacitor/share (native APK) or Web navigator.share,
 * with graceful fallback to clipboard copy.
 */
export async function shareOrCopy(
  payload: SharePayload,
  deps?: {
    nav?: NavigatorLike;
    preferNativeShare?: boolean;
    native?: NativePlatformAdapters;
  }
): Promise<ShareResult> {
  const preferNative = deps?.preferNativeShare ?? true;
  const useNative = deps?.native?.isNative ?? (deps?.nav === undefined && isNativeApp());

  if (preferNative && useNative) {
    try {
      if (deps?.native?.nativeShare) {
        await deps.native.nativeShare(payload);
      } else {
        await CapShare.share({
          title: payload.title,
          text: payload.text,
          url: payload.url,
          dialogTitle: payload.title,
        });
      }
      return 'shared';
    } catch (err) {
      if (isShareCancelledError(err)) {
        return 'cancelled';
      }
      // Fall through to clipboard fallback if native share failed unexpectedly
    }
  }

  const nav = deps?.nav ?? defaultNavigator();
  if (preferNative && !useNative && nav && typeof nav.share === 'function') {
    try {
      await nav.share(payload);
      return 'shared';
    } catch (err) {
      if (isShareCancelledError(err)) {
        return 'cancelled';
      }
      // Fall through to clipboard copy if share failed for non-cancel reason
    }
  }

  const copyValue = payload.url ?? payload.text ?? '';
  if (!copyValue) return 'failed';

  if (nav?.clipboard && typeof nav.clipboard.writeText === 'function') {
    try {
      await nav.clipboard.writeText(copyValue);
      return 'copied';
    } catch {
      // Fall through to legacy textarea copy fallback in browser
    }
  }

  if (typeof document !== 'undefined' && typeof document.execCommand === 'function') {
    try {
      const ta = document.createElement('textarea');
      ta.value = copyValue;
      ta.style.position = 'fixed';
      ta.style.opacity = '0';
      document.body.appendChild(ta);
      ta.select();
      const ok = document.execCommand('copy');
      document.body.removeChild(ta);
      if (ok) return 'copied';
    } catch {
      // ignore
    }
  }

  return 'failed';
}

/**
 * Subscribes to app background/foreground transitions:
 * - Browser events: visibilitychange, pagehide, pageshow, focus
 * - Native Android/iOS APK: @capacitor/app `appStateChange`
 * Deduplicated so rapid combined events only fire once per transition.
 */
export function subscribeAppLifecycle(
  onBackground: () => void,
  onForeground: () => void,
  env?: LifecycleEnv
): () => void {
  const doc = env?.doc ?? (typeof document !== 'undefined' ? document : undefined);
  const win = env?.win ?? (typeof window !== 'undefined' ? window : undefined);
  const attachNative = !env && isNativeApp();

  if (!doc && !win && !attachNative) return () => {};

  let isInBackground = Boolean(doc && (doc.hidden || doc.visibilityState === 'hidden'));
  let disposed = false;

  const enterBackground = () => {
    if (disposed || isInBackground) return;
    isInBackground = true;
    onBackground();
  };

  const enterForeground = () => {
    if (disposed || !isInBackground) return;
    isInBackground = false;
    onForeground();
  };

  const handleVisibilityChange = () => {
    if (!doc) return;
    if (doc.hidden || doc.visibilityState === 'hidden') {
      enterBackground();
    } else {
      enterForeground();
    }
  };

  const handlePageHide = () => {
    enterBackground();
  };

  const handleForegroundHint = () => {
    if (doc && (doc.hidden || doc.visibilityState === 'hidden')) return;
    enterForeground();
  };

  doc?.addEventListener('visibilitychange', handleVisibilityChange);
  win?.addEventListener('pagehide', handlePageHide);
  win?.addEventListener('pageshow', handleForegroundHint);
  win?.addEventListener('focus', handleForegroundHint);

  let nativeHandle: { remove: () => Promise<void> } | null = null;
  if (attachNative) {
    CapApp.addListener('appStateChange', ({ isActive }) => {
      if (isActive) {
        enterForeground();
      } else {
        enterBackground();
      }
    })
      .then((handle) => {
        if (disposed) {
          void handle.remove().catch(() => {});
        } else {
          nativeHandle = handle;
        }
      })
      .catch(() => {});
  }

  return () => {
    disposed = true;
    doc?.removeEventListener('visibilitychange', handleVisibilityChange);
    win?.removeEventListener('pagehide', handlePageHide);
    win?.removeEventListener('pageshow', handleForegroundHint);
    win?.removeEventListener('focus', handleForegroundHint);
    if (nativeHandle) {
      void nativeHandle.remove().catch(() => {});
      nativeHandle = null;
    }
  };
}

/**
 * Initializes native Android shell integrations once at startup (strict no-op on web):
 * - Dark obsidian status bar (#070913) with light icons (Style.Dark)
 * - Android hardware Back button routed through the unified LIFO Back stack, minimizing
 *   the app when no modal/sheet/targeting/selection is open.
 */
export function setNativeStatusBarColor(hexColor: string): void {
  if (!isNativeApp()) return;
  void StatusBar.setStyle({ style: Style.Dark }).catch(() => {});
  void StatusBar.setBackgroundColor({ color: hexColor }).catch(() => {});
}

export function initNativeAppShell(): void {
  if (nativeShellInitialized || !isNativeApp()) return;
  nativeShellInitialized = true;

  void StatusBar.setStyle({ style: Style.Dark }).catch(() => {});
  void StatusBar.setBackgroundColor({ color: '#16181d' }).catch(() => {});

  void CapApp.addListener('backButton', () => {
    if (!dispatchBackNavigation()) {
      void CapApp.minimizeApp().catch(() => {});
    }
  }).catch(() => {});
}

/**
 * Detects coarse pointer / touch-primary screens (smartphones & tablets without mouse hover).
 */
export function isTouchDevice(): boolean {
  if (isNativeApp()) return true;
  if (typeof window === 'undefined' || typeof window.matchMedia !== 'function') {
    return false;
  }
  return window.matchMedia('(pointer: coarse), (hover: none)').matches;
}

export function useIsTouchDevice(): boolean {
  const [touch, setTouch] = useState<boolean>(() => isTouchDevice());

  useEffect(() => {
    if (isNativeApp()) {
      setTouch(true);
      return;
    }
    if (typeof window === 'undefined' || typeof window.matchMedia !== 'function') return;
    const mq = window.matchMedia('(pointer: coarse), (hover: none)');
    const update = () => setTouch(mq.matches);
    update();
    if (typeof mq.addEventListener === 'function') {
      mq.addEventListener('change', update);
      return () => mq.removeEventListener('change', update);
    }
    return undefined;
  }, []);

  return touch;
}

// ---------------------------------------------------------------------------
// Unified LIFO Back-Button Stack (Escape on Web + Android hardware Back in APK)
// ---------------------------------------------------------------------------

interface BackHandlerEntry {
  id: number;
  priority: number;
  handler: () => boolean | void;
}

let nextBackId = 1;
const backStack: BackHandlerEntry[] = [];

export function registerBackHandler(
  handler: () => boolean | void,
  priority = 0
): () => void {
  const id = nextBackId++;
  backStack.push({ id, priority, handler });
  return () => {
    const idx = backStack.findIndex((e) => e.id === id);
    if (idx >= 0) backStack.splice(idx, 1);
  };
}

/**
 * Invokes the highest-priority (and most recently registered) back handler.
 * Returns true if a handler consumed the navigation event.
 */
export function dispatchBackNavigation(): boolean {
  if (backStack.length === 0) return false;
  const sorted = [...backStack].sort((a, b) =>
    a.priority !== b.priority ? b.priority - a.priority : b.id - a.id
  );
  for (const entry of sorted) {
    const res = entry.handler();
    if (res !== false) {
      return true;
    }
  }
  return false;
}

export function clearBackHandlers(): void {
  backStack.length = 0;
}

/**
 * React hook for registering a modal/drawer/targeting state on the unified Back stack.
 * Priority guide: AudioControl (50) > BottomSheet (40) > Modals/Confirm (30) > Inspect (25) > Targeting (20) > Selection (10).
 */
export function useBackHandler(
  active: boolean,
  onBack: () => void,
  priority = 20
): void {
  useEffect(() => {
    if (!active) return;
    return registerBackHandler(() => {
      onBack();
      return true;
    }, priority);
  }, [active, onBack, priority]);
}

// ---------------------------------------------------------------------------
// Screen Wake Lock API (keeps screen awake in Web browsers + WebView fallback)
// ---------------------------------------------------------------------------

export interface ScreenWakeLockController {
  isSupported: () => boolean;
  isActive: () => boolean;
  acquire: () => Promise<boolean>;
  release: () => Promise<void>;
  dispose: () => void;
}

export interface ScreenWakeLockDeps {
  nav?: NavigatorLike;
  doc?: { hidden?: boolean; visibilityState?: string };
  win?: {
    addEventListener: (type: string, listener: () => void, options?: boolean | AddEventListenerOptions) => void;
    removeEventListener: (type: string, listener: () => void, options?: boolean | EventListenerOptions) => void;
  };
  lifecycleSubscribe?: (onBackground: () => void, onForeground: () => void) => () => void;
}

export function createScreenWakeLockController(
  deps?: ScreenWakeLockDeps
): ScreenWakeLockController {
  const nav = deps && 'nav' in deps ? deps.nav : defaultNavigator();
  const doc = deps && 'doc' in deps ? deps.doc : typeof document !== 'undefined' ? document : undefined;
  const win = deps && 'win' in deps ? deps.win : typeof window !== 'undefined' ? window : undefined;

  let sentinel: WakeLockSentinelLike | null = null;
  let pendingRequest: Promise<boolean> | null = null;
  let disposed = false;
  let inBackground = Boolean(doc && (doc.hidden || doc.visibilityState === 'hidden'));
  let gestureAttached = false;

  const isSupported = (): boolean =>
    Boolean(nav?.wakeLock && typeof nav.wakeLock.request === 'function');

  const isActive = (): boolean => Boolean(sentinel && !sentinel.released);

  const onSentinelRelease = () => {
    sentinel = null;
  };

  const detachGestureRetry = () => {
    if (!gestureAttached || !win) return;
    gestureAttached = false;
    win.removeEventListener('pointerdown', handleGestureRetry, true);
    win.removeEventListener('touchend', handleGestureRetry, true);
    win.removeEventListener('keydown', handleGestureRetry, true);
  };

  const handleGestureRetry = () => {
    if (disposed || inBackground || isActive()) {
      detachGestureRetry();
      return;
    }
    void acquire();
  };

  const attachGestureRetry = () => {
    if (gestureAttached || disposed || !win || !isSupported()) return;
    gestureAttached = true;
    win.addEventListener('pointerdown', handleGestureRetry, true);
    win.addEventListener('touchend', handleGestureRetry, true);
    win.addEventListener('keydown', handleGestureRetry, true);
  };

  const acquire = async (): Promise<boolean> => {
    if (disposed || !isSupported() || inBackground) return false;
    if (doc && (doc.hidden || doc.visibilityState === 'hidden')) return false;
    if (isActive()) {
      detachGestureRetry();
      return true;
    }
    if (pendingRequest) return pendingRequest;

    pendingRequest = (async () => {
      try {
        const next = await nav!.wakeLock!.request('screen');
        if (disposed || inBackground) {
          await next.release().catch(() => {});
          return false;
        }
        sentinel = next;
        next.addEventListener?.('release', onSentinelRelease);
        detachGestureRetry();
        return true;
      } catch {
        // Browser may require user gesture or block wake lock on low battery -> retry on next gesture
        attachGestureRetry();
        return false;
      } finally {
        pendingRequest = null;
      }
    })();

    return pendingRequest;
  };

  const release = async (): Promise<void> => {
    const current = sentinel;
    sentinel = null;
    if (!current) return;
    try {
      current.removeEventListener?.('release', onSentinelRelease);
      if (!current.released) {
        await current.release();
      }
    } catch {
      // Ignore release errors when browser already dropped wake lock
    }
  };

  const subscribe = deps?.lifecycleSubscribe ?? subscribeAppLifecycle;
  const unsubscribeLifecycle = isSupported()
    ? subscribe(
        () => {
          inBackground = true;
          void release();
        },
        () => {
          inBackground = false;
          void acquire();
        }
      )
    : () => {};

  const dispose = () => {
    if (disposed) return;
    disposed = true;
    detachGestureRetry();
    unsubscribeLifecycle();
    void release();
  };

  return {
    isSupported,
    isActive,
    acquire,
    release,
    dispose,
  };
}

let globalWakeLockController: ScreenWakeLockController | null = null;

/**
 * Idempotently initializes Screen Wake Lock so the display stays awake during matches
 * on both Web (mobile/desktop browsers) and WebView, re-acquiring automatically on foreground.
 */
export function initScreenWakeLock(): ScreenWakeLockController {
  if (!globalWakeLockController) {
    globalWakeLockController = createScreenWakeLockController();
    void globalWakeLockController.acquire();
  }
  return globalWakeLockController;
}

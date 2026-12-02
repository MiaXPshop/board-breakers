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

export interface NavigatorLike {
  share?: (data: SharePayload) => Promise<void>;
  clipboard?: { writeText: (text: string) => Promise<void> };
  vibrate?: (pattern: number | number[]) => boolean;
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
 * Returns true ONLY when the runtime actually exposes navigator.vibrate
 * (false on iOS Safari and unsupported desktop browsers).
 */
export function isHapticsSupported(nav: NavigatorLike | undefined = defaultNavigator()): boolean {
  return Boolean(nav && typeof nav.vibrate === 'function');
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

/**
 * Triggers short tactile vibration via Web Vibration API (or future Capacitor Haptics plugin).
 * Safe no-op whenever disabled or unsupported.
 */
export function hapticFeedback(
  kind: HapticKind,
  deps?: { nav?: NavigatorLike; storage?: StorageLike | null }
): boolean {
  const nav = deps?.nav ?? defaultNavigator();
  if (!isHapticsSupported(nav)) return false;
  if (!isHapticsEnabled(deps?.storage)) return false;
  try {
    nav!.vibrate!(HAPTIC_PATTERNS[kind]);
    return true;
  } catch {
    return false;
  }
}

export function canNativeShare(nav: NavigatorLike | undefined = defaultNavigator()): boolean {
  return Boolean(nav && typeof nav.share === 'function');
}

/**
 * Uses native navigator.share (great for sharing P2P invite links on phones)
 * with graceful fallback to clipboard copy. Ready to swap for @capacitor/share.
 */
export async function shareOrCopy(
  payload: SharePayload,
  deps?: { nav?: NavigatorLike; preferNativeShare?: boolean }
): Promise<ShareResult> {
  const nav = deps?.nav ?? defaultNavigator();
  const preferNative = deps?.preferNativeShare ?? true;

  if (preferNative && nav && typeof nav.share === 'function') {
    try {
      await nav.share(payload);
      return 'shared';
    } catch (err) {
      if (err && typeof err === 'object' && (err as { name?: string }).name === 'AbortError') {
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
 * Subscribes to app background/foreground transitions (visibilitychange, pagehide, pageshow, focus)
 * with state deduplication. Ready to swap for @capacitor/app appStateChange listener.
 */
export function subscribeAppLifecycle(
  onBackground: () => void,
  onForeground: () => void,
  env?: LifecycleEnv
): () => void {
  const doc = env?.doc ?? (typeof document !== 'undefined' ? document : undefined);
  const win = env?.win ?? (typeof window !== 'undefined' ? window : undefined);
  if (!doc && !win) return () => {};

  let isInBackground = Boolean(doc && (doc.hidden || doc.visibilityState === 'hidden'));

  const enterBackground = () => {
    if (isInBackground) return;
    isInBackground = true;
    onBackground();
  };

  const enterForeground = () => {
    if (!isInBackground) return;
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

  return () => {
    doc?.removeEventListener('visibilitychange', handleVisibilityChange);
    win?.removeEventListener('pagehide', handlePageHide);
    win?.removeEventListener('pageshow', handleForegroundHint);
    win?.removeEventListener('focus', handleForegroundHint);
  };
}

/**
 * Detects coarse pointer / touch-primary screens (smartphones & tablets without mouse hover).
 */
export function isTouchDevice(): boolean {
  if (typeof window === 'undefined' || typeof window.matchMedia !== 'function') {
    return false;
  }
  return window.matchMedia('(pointer: coarse), (hover: none)').matches;
}

export function useIsTouchDevice(): boolean {
  const [touch, setTouch] = useState<boolean>(() => isTouchDevice());

  useEffect(() => {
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
// Unified LIFO Back-Button Stack (Escape now, Capacitor hardware Back later)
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
 * Priority guide: AudioControl (50) > BottomSheet (40) > Modals/Confirm (30) > Targeting (20) > Selection (10).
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

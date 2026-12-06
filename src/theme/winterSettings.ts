import { useEffect, useState } from 'react';
import { StorageLike } from '../audio/audioSettings';

export const WINTER_STORAGE_KEY = 'board_breakers_winter_settings';

export type SeasonQueryOverride = 'normal' | 'winter' | 'holiday';

export interface StoredWinterSettings {
  manualWinter: boolean;
  dismissedHolidaySeason: string | null;
}

export interface WinterVisualState {
  winterEnabled: boolean;
  newYearDecor: boolean;
  isHolidayCalendar: boolean;
  seasonKey: string | null;
}

const DEFAULT_STORED: StoredWinterSettings = {
  manualWinter: false,
  dismissedHolidaySeason: null,
};

type WinterListener = (state: WinterVisualState) => void;
const listeners = new Set<WinterListener>();

/**
 * Returns true for December 24 through January 10 inclusive (local device clock).
 */
export function isNewYearSeason(date: Date = new Date()): boolean {
  const month = date.getMonth(); // 0 = Jan, 11 = Dec
  const day = date.getDate();
  return (month === 11 && day >= 24) || (month === 0 && day <= 10);
}

/**
 * Returns a stable cross-year season identifier (e.g. '2026-2027' for Dec 24, 2026 .. Jan 10, 2027)
 * or null outside the New Year window.
 */
export function getNewYearSeasonKey(date: Date = new Date()): string | null {
  if (!isNewYearSeason(date)) return null;
  const year = date.getFullYear();
  const month = date.getMonth();
  return month === 11 ? `${year}-${year + 1}` : `${year - 1}-${year}`;
}

/**
 * Parses optional URL test override (`?season=holiday|newyear|winter|normal`) for Playwright QA.
 */
export function parseSeasonQueryOverride(search?: string): SeasonQueryOverride | null {
  const rawSearch =
    search !== undefined
      ? search
      : typeof window !== 'undefined'
        ? window.location.search
        : '';
  if (!rawSearch) return null;
  try {
    const params = new URLSearchParams(rawSearch);
    const val = (params.get('season') || '').trim().toLowerCase();
    if (val === 'holiday' || val === 'newyear' || val === 'new_year') return 'holiday';
    if (val === 'winter') return 'winter';
    if (val === 'normal' || val === 'off') return 'normal';
    return null;
  } catch {
    return null;
  }
}

function safeLocalStorage(): StorageLike | null {
  try {
    return typeof window !== 'undefined' ? window.localStorage : null;
  } catch {
    return null;
  }
}

export function loadStoredWinterSettings(storage?: StorageLike | null): StoredWinterSettings {
  const store = storage ?? safeLocalStorage();
  if (!store) return { ...DEFAULT_STORED };
  try {
    const raw = store.getItem(WINTER_STORAGE_KEY);
    if (!raw) return { ...DEFAULT_STORED };
    const parsed = JSON.parse(raw) as Partial<StoredWinterSettings>;
    return {
      manualWinter: typeof parsed.manualWinter === 'boolean' ? parsed.manualWinter : false,
      dismissedHolidaySeason:
        typeof parsed.dismissedHolidaySeason === 'string' && parsed.dismissedHolidaySeason.length > 0
          ? parsed.dismissedHolidaySeason
          : null,
    };
  } catch {
    return { ...DEFAULT_STORED };
  }
}

export function saveStoredWinterSettings(
  stored: StoredWinterSettings,
  storage?: StorageLike | null
): void {
  const store = storage ?? safeLocalStorage();
  if (!store) return;
  try {
    store.setItem(WINTER_STORAGE_KEY, JSON.stringify(stored));
  } catch {
    // ignore storage errors
  }
}

/**
 * Pure computation of effective Winter + New Year visual state from stored prefs, date, and optional URL override.
 */
export function computeWinterVisualState(
  stored: StoredWinterSettings,
  date: Date = new Date(),
  override: SeasonQueryOverride | null = null
): WinterVisualState {
  if (override === 'holiday') {
    const seasonKey = getNewYearSeasonKey(date) ?? `override-${date.getFullYear()}`;
    const dismissed = stored.dismissedHolidaySeason === seasonKey;
    return {
      winterEnabled: !dismissed,
      newYearDecor: !dismissed,
      isHolidayCalendar: true,
      seasonKey,
    };
  }

  if (override === 'winter') {
    return {
      winterEnabled: true,
      newYearDecor: false,
      isHolidayCalendar: false,
      seasonKey: null,
    };
  }

  if (override === 'normal') {
    return {
      winterEnabled: stored.manualWinter,
      newYearDecor: false,
      isHolidayCalendar: false,
      seasonKey: null,
    };
  }

  const seasonKey = getNewYearSeasonKey(date);
  if (seasonKey) {
    const dismissed = stored.dismissedHolidaySeason === seasonKey;
    return {
      winterEnabled: !dismissed,
      newYearDecor: !dismissed,
      isHolidayCalendar: true,
      seasonKey,
    };
  }

  return {
    winterEnabled: stored.manualWinter,
    newYearDecor: false,
    isHolidayCalendar: false,
    seasonKey: null,
  };
}

let activeOverride: SeasonQueryOverride | null = null;
let currentState: WinterVisualState = computeWinterVisualState(DEFAULT_STORED);

function applyDomAttributes(state: WinterVisualState): void {
  if (typeof document === 'undefined') return;
  document.documentElement.dataset.winter = state.winterEnabled ? 'on' : 'off';
  document.documentElement.dataset.holiday = state.newYearDecor ? 'on' : 'off';
}

function notifyAll(next: WinterVisualState): void {
  currentState = next;
  applyDomAttributes(next);
  for (const listener of listeners) {
    listener(next);
  }
}

export function getWinterVisualState(): WinterVisualState {
  return currentState;
}

export function initWinterMode(options?: {
  date?: Date;
  search?: string;
  storage?: StorageLike | null;
}): WinterVisualState {
  activeOverride = parseSeasonQueryOverride(options?.search);
  const stored = loadStoredWinterSettings(options?.storage);
  const next = computeWinterVisualState(stored, options?.date ?? new Date(), activeOverride);
  notifyAll(next);
  return next;
}

/**
 * Toggles Winter mode cleanly:
 * - During New Year season (Dec 24 – Jan 10), turning OFF saves `dismissedHolidaySeason` for this season only;
 *   turning ON clears the dismissal and restores both Winter + New Year decor.
 * - Outside New Year season, toggles `manualWinter` in localStorage.
 */
export function toggleWinterMode(options?: {
  date?: Date;
  storage?: StorageLike | null;
}): WinterVisualState {
  const date = options?.date ?? new Date();
  const stored = loadStoredWinterSettings(options?.storage);
  const effectiveBefore = computeWinterVisualState(stored, date, activeOverride);
  const nextEnabled = !effectiveBefore.winterEnabled;

  // If URL had ?season=winter, switching off drops the one-shot query override so button always responds
  if (activeOverride === 'winter' && !nextEnabled) {
    activeOverride = 'normal';
  }

  const nextStored: StoredWinterSettings = {
    manualWinter: nextEnabled,
    dismissedHolidaySeason: effectiveBefore.isHolidayCalendar
      ? nextEnabled
        ? null
        : effectiveBefore.seasonKey
      : stored.dismissedHolidaySeason,
  };

  saveStoredWinterSettings(nextStored, options?.storage);
  const next = computeWinterVisualState(nextStored, date, activeOverride);
  notifyAll(next);
  return next;
}

export function subscribeWinter(listener: WinterListener): () => void {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
}

export function useWinterMode(): WinterVisualState {
  const [state, setState] = useState<WinterVisualState>(() => getWinterVisualState());
  useEffect(() => {
    setState(getWinterVisualState());
    return subscribeWinter(setState);
  }, []);
  return state;
}

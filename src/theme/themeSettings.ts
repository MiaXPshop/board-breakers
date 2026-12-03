import { StorageLike } from '../audio/audioSettings';
import { setNativeStatusBarColor } from '../platform/device';

export type ThemeId = 'slate' | 'neon' | 'wood';

export const THEME_STORAGE_KEY = 'board_breakers_theme';
export const DEFAULT_THEME: ThemeId = 'slate';

export interface ThemeMeta {
  id: ThemeId;
  name: string;
  shortName: string;
  description: string;
  statusBarHex: string;
  previewBg: string;
  previewCard: string;
  previewAccent: string;
  previewTileLight: string;
  previewTileDark: string;
}

export const THEME_CATALOG: Record<ThemeId, ThemeMeta> = {
  slate: {
    id: 'slate',
    name: 'Сланец (Rochess)',
    shortName: 'Сланец',
    description: 'Спокойная матовая графитово-сланцевая турнирная палитра с синими акцентами.',
    statusBarHex: '#16181d',
    previewBg: '#16181d',
    previewCard: '#22262e',
    previewAccent: '#3b82f6',
    previewTileLight: '#e8edf2',
    previewTileDark: '#5d7a9c',
  },
  neon: {
    id: 'neon',
    name: 'Киберпанк Неон',
    shortName: 'Неон',
    description: 'Оригинальный неоновый стиль Board Breakers с циан-маджента свечением.',
    statusBarHex: '#070913',
    previewBg: '#070913',
    previewCard: '#0c1021',
    previewAccent: '#22d3ee',
    previewTileLight: '#192445',
    previewTileDark: '#10172d',
  },
  wood: {
    id: 'wood',
    name: 'Классика (Дерево)',
    shortName: 'Дерево',
    description: 'Тёплые деревянные клетки доски (кремовый + орех) и строгий тёмный интерфейс.',
    statusBarHex: '#171412',
    previewBg: '#171412',
    previewCard: '#231f1b',
    previewAccent: '#d97706',
    previewTileLight: '#f0d9b5',
    previewTileDark: '#b58863',
  },
};

export const THEME_ORDER: readonly ThemeId[] = ['slate', 'neon', 'wood'];

type ThemeListener = (theme: ThemeId) => void;
const listeners = new Set<ThemeListener>();

function isValidThemeId(val: unknown): val is ThemeId {
  return val === 'slate' || val === 'neon' || val === 'wood';
}

function safeLocalStorage(): StorageLike | null {
  try {
    return typeof window !== 'undefined' ? window.localStorage : null;
  } catch {
    return null;
  }
}

export function loadSavedTheme(storage?: StorageLike | null): ThemeId {
  const store = storage ?? safeLocalStorage();
  if (!store) return DEFAULT_THEME;
  try {
    const raw = store.getItem(THEME_STORAGE_KEY);
    return isValidThemeId(raw) ? raw : DEFAULT_THEME;
  } catch {
    return DEFAULT_THEME;
  }
}

export function saveTheme(theme: ThemeId, storage?: StorageLike | null): void {
  const store = storage ?? safeLocalStorage();
  if (!store) return;
  try {
    store.setItem(THEME_STORAGE_KEY, theme);
  } catch {
    // ignore storage errors
  }
}

let currentTheme: ThemeId = DEFAULT_THEME;

export function getActiveTheme(): ThemeId {
  return currentTheme;
}

export function applyTheme(theme: ThemeId, persist = true): void {
  const resolved: ThemeId = isValidThemeId(theme) ? theme : DEFAULT_THEME;
  currentTheme = resolved;

  if (persist) {
    saveTheme(resolved);
  }

  const meta = THEME_CATALOG[resolved];

  if (typeof document !== 'undefined') {
    document.documentElement.dataset.theme = resolved;
    const metaThemeColor = document.querySelector('meta[name="theme-color"]');
    if (metaThemeColor) {
      metaThemeColor.setAttribute('content', meta.statusBarHex);
    }
  }

  setNativeStatusBarColor(meta.statusBarHex);

  for (const listener of listeners) {
    listener(resolved);
  }
}

export function initTheme(): ThemeId {
  const saved = loadSavedTheme();
  applyTheme(saved, false);
  return saved;
}

export function subscribeTheme(listener: ThemeListener): () => void {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
}

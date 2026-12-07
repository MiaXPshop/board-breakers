import { StorageLike } from '../audio/audioSettings';
import { BOSS_ORDER } from '../engine/characters';
import { ALL_UNIT_IDS } from '../engine/factions';
import { BossId, UnitId } from '../engine/types';
import { AvatarFrameId, isValidAvatarFrameId } from './avatarFrames';

export const PLAYER_PROFILE_STORAGE_KEY = 'board_breakers_profile';
export const PLAYER_PROFILE_SCHEMA_VERSION = 1;
export const DEFAULT_NICKNAME = 'Игрок';
export const MIN_NICKNAME_LENGTH = 2;
export const MAX_NICKNAME_LENGTH = 20;
export const MAX_AVATAR_SOURCE_BYTES = 10 * 1024 * 1024; // 10 MB upload guard
export const MAX_AVATAR_DATA_URL_BYTES = 30 * 1024; // 30 KB hard limit for localStorage & P2P
export const AVATAR_CANVAS_SIZE = 128;
export const AVATAR_FALLBACK_CANVAS_SIZE = 96;

const PROFILE_ID_ALPHABET = 'ABCDEFGHJKMNPQRSTUVWXYZ23456789';
const PROFILE_ID_REGEX = /^BB-[A-Z0-9]{6}$/;
const ALLOWED_BOSS_IDS = new Set<string>(BOSS_ORDER);
const ALLOWED_UNIT_IDS = new Set<string>(ALL_UNIT_IDS);
const ALLOWED_UPLOAD_MIME_TYPES = new Set([
  'image/jpeg',
  'image/jpg',
  'image/png',
  'image/webp',
  'image/gif',
]);
const SAFE_DATA_URL_REGEX = /^data:image\/(webp|jpeg|png);base64,[A-Za-z0-9+/=]+$/;

export type PlayerAvatarConfig =
  | { kind: 'unit'; unitId: UnitId }
  | { kind: 'boss'; bossId: BossId }
  | { kind: 'photo'; dataUrl: string };

export interface PlayerProfile {
  version: number;
  profileId: string;
  nickname: string;
  avatar: PlayerAvatarConfig;
  frameId: AvatarFrameId;
}

export interface PeerProfileSummary {
  profileId: string;
  nickname: string;
  avatar: PlayerAvatarConfig;
  frameId: AvatarFrameId;
  showChampionCrown?: boolean;
}

export interface AvatarCompressResult {
  ok: boolean;
  dataUrl?: string;
  sizeBytes?: number;
  width?: number;
  height?: number;
  mimeType?: 'image/webp' | 'image/jpeg';
  error?: string;
}

export interface AvatarCanvasLike {
  width: number;
  height: number;
  getContext: (type: '2d') => {
    clearRect: (x: number, y: number, w: number, h: number) => void;
    drawImage: (
      img: unknown,
      sx: number,
      sy: number,
      sw: number,
      sh: number,
      dx: number,
      dy: number,
      dw: number,
      dh: number
    ) => void;
    imageSmoothingEnabled?: boolean;
    imageSmoothingQuality?: string;
  } | null;
  toDataURL: (type?: string, quality?: number) => string;
}

export interface AvatarCompressDeps {
  createCanvas?: (size: number) => AvatarCanvasLike;
  loadImageSource?: (file: Blob) => Promise<{ source: unknown; width: number; height: number; release?: () => void }>;
}

function safeLocalStorage(): StorageLike | null {
  try {
    return typeof window !== 'undefined' ? window.localStorage : null;
  } catch {
    return null;
  }
}

export function utf8ByteLength(str: string): number {
  if (typeof TextEncoder !== 'undefined') {
    return new TextEncoder().encode(str).byteLength;
  }
  return str.length;
}

/**
 * Generates a short human-readable permanent player ID like `BB-7K4M9X`.
 */
export function generateProfileId(rng: () => number = Math.random): string {
  let code = '';
  for (let i = 0; i < 6; i++) {
    const idx = Math.floor(Math.max(0, Math.min(0.999999, rng())) * PROFILE_ID_ALPHABET.length);
    code += PROFILE_ID_ALPHABET[idx] ?? 'X';
  }
  return `BB-${code}`;
}

/**
 * Accepts `BB-7K4M9X`, `bb-7k4m9x`, `7K4M9X`, `bb 7k4m9x` -> canonical `BB-7K4M9X` or null.
 */
export function normalizeProfileId(raw: unknown): string | null {
  if (typeof raw !== 'string') return null;
  let cleaned = raw.trim().toUpperCase().replace(/\s+/g, '');
  if (cleaned.startsWith('BB-')) {
    cleaned = cleaned.slice(3);
  } else if (cleaned.startsWith('BB') && cleaned.length === 8) {
    cleaned = cleaned.slice(2);
  }
  cleaned = cleaned.replace(/-/g, '');
  if (!/^[A-Z0-9]{6}$/.test(cleaned)) {
    return null;
  }
  const formatted = `BB-${cleaned}`;
  return PROFILE_ID_REGEX.test(formatted) ? formatted : null;
}

/**
 * Converts a canonical `BB-7K4M9X` ID to a PeerJS personal presence peer ID (`bb-u-7k4m9x`).
 */
export function toPresencePeerId(profileId: string): string {
  const normalized = normalizeProfileId(profileId);
  if (!normalized) {
    throw new Error(`Invalid profileId: ${profileId}`);
  }
  return `bb-u-${normalized.slice(3).toLowerCase()}`;
}

export function sanitizeNickname(raw: unknown, fallback = DEFAULT_NICKNAME): string {
  if (typeof raw !== 'string') return fallback;
  const cleaned = raw
    .replace(/[\u0000-\u001F\u007F]/g, '')
    .replace(/\s+/g, ' ')
    .trim()
    .slice(0, MAX_NICKNAME_LENGTH);
  if (cleaned.length < MIN_NICKNAME_LENGTH) {
    return fallback;
  }
  return cleaned;
}

export function validateNicknameInput(raw: string): { ok: boolean; value: string; error?: string } {
  const cleaned = raw
    .replace(/[\u0000-\u001F\u007F]/g, '')
    .replace(/\s+/g, ' ')
    .trim();
  if (cleaned.length < MIN_NICKNAME_LENGTH) {
    return {
      ok: false,
      value: cleaned,
      error: `Имя должно содержать минимум ${MIN_NICKNAME_LENGTH} символа.`,
    };
  }
  if (cleaned.length > MAX_NICKNAME_LENGTH) {
    return {
      ok: false,
      value: cleaned.slice(0, MAX_NICKNAME_LENGTH),
      error: `Имя не должно превышать ${MAX_NICKNAME_LENGTH} символов.`,
    };
  }
  return { ok: true, value: cleaned };
}

/**
 * Strict validator for user photo Data URLs (local storage & incoming P2P packets).
 * Enforces safe image MIME whitelist (no SVG/HTML XSS) and hard <= 30 KB limit.
 */
export function isValidAvatarPhotoDataUrl(val: unknown): val is string {
  if (typeof val !== 'string') return false;
  if (val.length < 32 || utf8ByteLength(val) > MAX_AVATAR_DATA_URL_BYTES) {
    return false;
  }
  return SAFE_DATA_URL_REGEX.test(val);
}

export function sanitizeAvatarConfig(raw: unknown): PlayerAvatarConfig {
  if (raw && typeof raw === 'object' && !Array.isArray(raw)) {
    const rec = raw as Record<string, unknown>;
    if (rec.kind === 'unit' && typeof rec.unitId === 'string' && ALLOWED_UNIT_IDS.has(rec.unitId)) {
      return { kind: 'unit', unitId: rec.unitId as UnitId };
    }
    if (rec.kind === 'boss' && typeof rec.bossId === 'string' && ALLOWED_BOSS_IDS.has(rec.bossId)) {
      return { kind: 'boss', bossId: rec.bossId as BossId };
    }
    if (rec.kind === 'photo' && isValidAvatarPhotoDataUrl(rec.dataUrl)) {
      return { kind: 'photo', dataUrl: rec.dataUrl };
    }
  }
  return { kind: 'unit', unitId: 'superman' };
}

export function sanitizePeerProfileSummary(raw: unknown): PeerProfileSummary | null {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return null;
  const rec = raw as Record<string, unknown>;
  const profileId = normalizeProfileId(rec.profileId);
  if (!profileId) return null;
  const summary: PeerProfileSummary = {
    profileId,
    nickname: sanitizeNickname(rec.nickname),
    avatar: sanitizeAvatarConfig(rec.avatar),
    frameId: isValidAvatarFrameId(rec.frameId) ? rec.frameId : 'default',
  };
  if (typeof rec.showChampionCrown === 'boolean') {
    summary.showChampionCrown = rec.showChampionCrown;
  }
  return summary;
}

export function createDefaultProfile(rng: () => number = Math.random): PlayerProfile {
  return {
    version: PLAYER_PROFILE_SCHEMA_VERSION,
    profileId: generateProfileId(rng),
    nickname: DEFAULT_NICKNAME,
    avatar: { kind: 'unit', unitId: 'superman' },
    frameId: 'default',
  };
}

export function clonePlayerProfile(profile: PlayerProfile): PlayerProfile {
  return {
    ...profile,
    avatar: { ...profile.avatar },
  };
}

export function loadPlayerProfile(
  storage?: StorageLike | null,
  rng: () => number = Math.random
): { profile: PlayerProfile; createdNew: boolean } {
  const store = storage ?? safeLocalStorage();
  if (!store) {
    return { profile: createDefaultProfile(rng), createdNew: true };
  }
  try {
    const raw = store.getItem(PLAYER_PROFILE_STORAGE_KEY);
    if (!raw) {
      const fresh = createDefaultProfile(rng);
      savePlayerProfile(fresh, store);
      return { profile: fresh, createdNew: true };
    }
    const parsed = JSON.parse(raw) as Record<string, unknown>;
    if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) {
      const fresh = createDefaultProfile(rng);
      savePlayerProfile(fresh, store);
      return { profile: fresh, createdNew: true };
    }
    const profileId = normalizeProfileId(parsed.profileId) ?? generateProfileId(rng);
    const profile: PlayerProfile = {
      version: PLAYER_PROFILE_SCHEMA_VERSION,
      profileId,
      nickname: sanitizeNickname(parsed.nickname),
      avatar: sanitizeAvatarConfig(parsed.avatar),
      frameId: isValidAvatarFrameId(parsed.frameId) ? parsed.frameId : 'default',
    };
    return { profile, createdNew: false };
  } catch {
    const fresh = createDefaultProfile(rng);
    savePlayerProfile(fresh, store);
    return { profile: fresh, createdNew: true };
  }
}

export function savePlayerProfile(profile: PlayerProfile, storage?: StorageLike | null): void {
  const store = storage ?? safeLocalStorage();
  if (!store) return;
  try {
    store.setItem(
      PLAYER_PROFILE_STORAGE_KEY,
      JSON.stringify({
        ...profile,
        version: PLAYER_PROFILE_SCHEMA_VERSION,
      })
    );
  } catch {
    // ignore storage quota / privacy errors
  }
}

async function defaultLoadImageSource(
  file: Blob
): Promise<{ source: unknown; width: number; height: number; release?: () => void }> {
  if (typeof createImageBitmap === 'function') {
    const bitmap = await createImageBitmap(file);
    return {
      source: bitmap,
      width: bitmap.width,
      height: bitmap.height,
      release: () => {
        try {
          bitmap.close();
        } catch {
          // ignore
        }
      },
    };
  }

  return new Promise((resolve, reject) => {
    if (typeof Image === 'undefined' || typeof URL === 'undefined') {
      reject(new Error('Image decoding is unavailable in this environment.'));
      return;
    }
    const url = URL.createObjectURL(file);
    const img = new Image();
    img.onload = () => {
      resolve({
        source: img,
        width: img.naturalWidth || img.width,
        height: img.naturalHeight || img.height,
        release: () => URL.revokeObjectURL(url),
      });
    };
    img.onerror = () => {
      URL.revokeObjectURL(url);
      reject(new Error('Не удалось декодировать изображение.'));
    };
    img.src = url;
  });
}

function defaultCreateCanvas(size: number): AvatarCanvasLike {
  if (typeof document === 'undefined') {
    throw new Error('Canvas is unavailable in this environment.');
  }
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  return canvas as unknown as AvatarCanvasLike;
}

/**
 * Center-crops any uploaded photo into a 128x128 square via <canvas> and adaptively compresses
 * to WebP (or JPEG fallback) so the resulting Data URL is guaranteed <= 30 KB for localStorage & P2P.
 */
export async function compressAvatarPhoto(
  file: Blob & { name?: string; type?: string },
  deps: AvatarCompressDeps = {}
): Promise<AvatarCompressResult> {
  if (!file || typeof file.size !== 'number' || file.size <= 0) {
    return { ok: false, error: 'Файл изображения пустой или повреждён.' };
  }
  if (file.size > MAX_AVATAR_SOURCE_BYTES) {
    return { ok: false, error: 'Исходный файл слишком большой (максимум 10 МБ).' };
  }

  const mime = (file.type || '').toLowerCase();
  if (mime && !ALLOWED_UPLOAD_MIME_TYPES.has(mime)) {
    return { ok: false, error: 'Поддерживаются только изображения JPG, PNG, WebP или GIF.' };
  }

  const loadImage = deps.loadImageSource ?? defaultLoadImageSource;
  const createCanvas = deps.createCanvas ?? defaultCreateCanvas;

  let loaded: { source: unknown; width: number; height: number; release?: () => void } | null = null;
  try {
    loaded = await loadImage(file);
    const { source, width, height } = loaded;
    if (!width || !height || width <= 0 || height <= 0) {
      return { ok: false, error: 'Некорректные размеры изображения.' };
    }

    const side = Math.min(width, height);
    const sx = Math.floor((width - side) / 2);
    const sy = Math.floor((height - side) / 2);

    const sizesToTry = [AVATAR_CANVAS_SIZE, AVATAR_FALLBACK_CANVAS_SIZE];
    const qualitySteps = [0.82, 0.72, 0.6, 0.48];

    for (const targetSize of sizesToTry) {
      const canvas = createCanvas(targetSize);
      const ctx = canvas.getContext('2d');
      if (!ctx) {
        return { ok: false, error: 'Не удалось инициализировать 2D-контекст для сжатия фото.' };
      }
      ctx.clearRect(0, 0, targetSize, targetSize);
      if ('imageSmoothingEnabled' in ctx) ctx.imageSmoothingEnabled = true;
      if ('imageSmoothingQuality' in ctx) ctx.imageSmoothingQuality = 'high';
      ctx.drawImage(source, sx, sy, side, side, 0, 0, targetSize, targetSize);

      // Prefer WebP if the browser genuinely outputs WebP (some Safari/WebView builds fall back to PNG)
      for (const quality of qualitySteps) {
        const webpCandidate = canvas.toDataURL('image/webp', quality);
        if (
          webpCandidate.startsWith('data:image/webp;base64,') &&
          isValidAvatarPhotoDataUrl(webpCandidate)
        ) {
          return {
            ok: true,
            dataUrl: webpCandidate,
            sizeBytes: utf8ByteLength(webpCandidate),
            width: targetSize,
            height: targetSize,
            mimeType: 'image/webp',
          };
        }

        const jpegCandidate = canvas.toDataURL('image/jpeg', quality);
        if (
          jpegCandidate.startsWith('data:image/jpeg;base64,') &&
          isValidAvatarPhotoDataUrl(jpegCandidate)
        ) {
          return {
            ok: true,
            dataUrl: jpegCandidate,
            sizeBytes: utf8ByteLength(jpegCandidate),
            width: targetSize,
            height: targetSize,
            mimeType: 'image/jpeg',
          };
        }
      }
    }

    return {
      ok: false,
      error: 'Не удалось сжать фото до 30 КБ. Выберите другое изображение.',
    };
  } catch (err) {
    return {
      ok: false,
      error: err instanceof Error ? err.message : 'Не удалось обработать изображение.',
    };
  } finally {
    loaded?.release?.();
  }
}

type ProfileListener = (profile: PlayerProfile) => void;

export class PlayerProfileManager {
  private profile: PlayerProfile;
  private listeners = new Set<ProfileListener>();
  private storage?: StorageLike | null;

  constructor(deps: { storage?: StorageLike | null; rng?: () => number } = {}) {
    this.storage = deps.storage;
    this.profile = loadPlayerProfile(this.storage, deps.rng).profile;
  }

  public getProfile(): PlayerProfile {
    return clonePlayerProfile(this.profile);
  }

  public getPeerSummary(): PeerProfileSummary {
    return {
      profileId: this.profile.profileId,
      nickname: this.profile.nickname,
      avatar: { ...this.profile.avatar },
      frameId: this.profile.frameId,
    };
  }

  public subscribe(listener: ProfileListener): () => void {
    this.listeners.add(listener);
    return () => {
      this.listeners.delete(listener);
    };
  }

  public setNickname(raw: string): { ok: boolean; error?: string } {
    const check = validateNicknameInput(raw);
    if (!check.ok) {
      return { ok: false, error: check.error };
    }
    if (this.profile.nickname === check.value) return { ok: true };
    this.profile = { ...this.profile, nickname: check.value };
    this.persistAndNotify();
    return { ok: true };
  }

  public setAvatar(avatar: PlayerAvatarConfig): boolean {
    const safe = sanitizeAvatarConfig(avatar);
    this.profile = { ...this.profile, avatar: safe };
    this.persistAndNotify();
    return true;
  }

  public setFrame(frameId: AvatarFrameId): boolean {
    if (!isValidAvatarFrameId(frameId)) return false;
    if (this.profile.frameId === frameId) return true;
    this.profile = { ...this.profile, frameId };
    this.persistAndNotify();
    return true;
  }

  public updateProfile(patch: {
    nickname?: string;
    avatar?: PlayerAvatarConfig;
    frameId?: AvatarFrameId;
  }): { ok: boolean; error?: string } {
    let nextNickname = this.profile.nickname;
    if (patch.nickname !== undefined) {
      const check = validateNicknameInput(patch.nickname);
      if (!check.ok) return { ok: false, error: check.error };
      nextNickname = check.value;
    }
    const nextAvatar = patch.avatar ? sanitizeAvatarConfig(patch.avatar) : this.profile.avatar;
    const nextFrame =
      patch.frameId && isValidAvatarFrameId(patch.frameId) ? patch.frameId : this.profile.frameId;

    this.profile = {
      ...this.profile,
      nickname: nextNickname,
      avatar: nextAvatar,
      frameId: nextFrame,
    };
    this.persistAndNotify();
    return { ok: true };
  }

  private persistAndNotify(): void {
    savePlayerProfile(this.profile, this.storage);
    const snapshot = this.getProfile();
    for (const listener of this.listeners) {
      listener(snapshot);
    }
  }
}

export const playerProfile = new PlayerProfileManager();

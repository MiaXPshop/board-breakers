import { MusicMood } from './audioSettings';

export type CustomTrackCategory = 'all' | MusicMood;

export interface CustomTrackMeta {
  id: string;
  name: string;
  category: CustomTrackCategory;
  addedAt: number;
  sizeBytes: number;
  mimeType: string;
}

export interface AddCustomTrackInput {
  name: string;
  blob: Blob;
  mimeType?: string;
}

export interface CustomTracksStore {
  listTracks(): Promise<CustomTrackMeta[]>;
  addTrack(input: AddCustomTrackInput, category: CustomTrackCategory): Promise<CustomTrackMeta>;
  getTrackBlob(id: string): Promise<Blob | null>;
  updateTrackCategory(id: string, category: CustomTrackCategory): Promise<CustomTrackMeta | null>;
  deleteTrack(id: string): Promise<void>;
  clearAll(): Promise<void>;
}

export const CUSTOM_TRACKS_DB_NAME = 'board_breakers_custom_tracks';
export const CUSTOM_TRACKS_DB_VERSION = 1;
export const TRACK_META_STORE = 'track_meta';
export const TRACK_BLOBS_STORE = 'track_blobs';
export const MAX_CUSTOM_TRACK_BYTES = 50 * 1024 * 1024; // 50 MB per track

export const SUPPORTED_AUDIO_EXTENSIONS = ['.mp3', '.wav', '.ogg', '.m4a'] as const;

const SUPPORTED_MIME_BY_EXT: Record<string, string> = {
  '.mp3': 'audio/mpeg',
  '.wav': 'audio/wav',
  '.ogg': 'audio/ogg',
  '.m4a': 'audio/mp4',
};

const SUPPORTED_MIME_SET = new Set<string>([
  'audio/mpeg',
  'audio/mp3',
  'audio/wav',
  'audio/x-wav',
  'audio/wave',
  'audio/ogg',
  'application/ogg',
  'audio/mp4',
  'audio/x-m4a',
  'audio/m4a',
  'audio/aac',
]);

export function isValidCustomTrackCategory(val: unknown): val is CustomTrackCategory {
  return val === 'all' || val === 'menu' || val === 'chess' || val === 'boss';
}

export function stripAudioFileExtension(fileName: string): string {
  const cleaned = fileName.trim().replace(/\.(mp3|wav|ogg|m4a)$/i, '').trim();
  return cleaned.length > 0 ? cleaned : 'Свой трек';
}

export function formatTrackBytes(bytes: number): string {
  if (!Number.isFinite(bytes) || bytes <= 0) return '0 КБ';
  if (bytes < 1024 * 1024) {
    return `${Math.max(1, Math.round(bytes / 1024))} КБ`;
  }
  return `${(bytes / (1024 * 1024)).toFixed(1)} МБ`;
}

export function validateCustomAudioFile(file: {
  name: string;
  size: number;
  type?: string;
}): { ok: true; mimeType: string } | { ok: false; error: string } {
  const lowerName = (file.name || '').trim().toLowerCase();
  const matchedExt = SUPPORTED_AUDIO_EXTENSIONS.find((ext) => lowerName.endsWith(ext));
  const rawMime = (file.type || '').trim().toLowerCase().split(';')[0];

  if (!matchedExt && !SUPPORTED_MIME_SET.has(rawMime)) {
    return {
      ok: false,
      error: `Файл «${file.name || 'без имени'}» не поддерживается. Выберите .mp3, .wav, .ogg или .m4a.`,
    };
  }

  if (!Number.isFinite(file.size) || file.size <= 0) {
    return {
      ok: false,
      error: `Файл «${file.name || 'без имени'}» пустой и не может быть добавлен.`,
    };
  }

  if (file.size > MAX_CUSTOM_TRACK_BYTES) {
    return {
      ok: false,
      error: `Файл «${file.name || 'без имени'}» превышает лимит 50 МБ (${formatTrackBytes(file.size)}).`,
    };
  }

  const mimeType =
    (rawMime && SUPPORTED_MIME_SET.has(rawMime) ? rawMime : undefined) ??
    (matchedExt ? SUPPORTED_MIME_BY_EXT[matchedExt] : 'audio/mpeg');

  return { ok: true, mimeType };
}

function generateTrackId(): string {
  if (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function') {
    return crypto.randomUUID();
  }
  return `ct-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 9)}`;
}

function mapDbError(err: unknown, fallback: string): Error {
  const name =
    err && typeof err === 'object' && 'name' in err
      ? String((err as { name?: unknown }).name ?? '')
      : '';
  if (name === 'QuotaExceededError') {
    return new Error(
      'Недостаточно места в локальном хранилище браузера (IndexedDB). Удалите лишние треки и попробуйте снова.'
    );
  }
  if (err instanceof Error && err.message) {
    return err;
  }
  return new Error(fallback);
}

/**
 * In-memory CustomTracksStore implementation for Node/Vitest tests and fallback when IndexedDB is unavailable.
 */
export function createMemoryCustomTracksStore(
  initial: Array<{ meta: CustomTrackMeta; blob: Blob }> = []
): CustomTracksStore {
  const metas = new Map<string, CustomTrackMeta>();
  const blobs = new Map<string, Blob>();
  for (const item of initial) {
    metas.set(item.meta.id, { ...item.meta });
    blobs.set(item.meta.id, item.blob);
  }

  return {
    async listTracks(): Promise<CustomTrackMeta[]> {
      return Array.from(metas.values())
        .map((m) => ({ ...m }))
        .sort((a, b) => a.addedAt - b.addedAt);
    },

    async addTrack(
      input: AddCustomTrackInput,
      category: CustomTrackCategory
    ): Promise<CustomTrackMeta> {
      const check = validateCustomAudioFile({
        name: input.name,
        size: input.blob.size,
        type: input.mimeType ?? input.blob.type,
      });
      if (!check.ok) {
        throw new Error(check.error);
      }

      const meta: CustomTrackMeta = {
        id: generateTrackId(),
        name: stripAudioFileExtension(input.name),
        category: isValidCustomTrackCategory(category) ? category : 'all',
        addedAt: Date.now(),
        sizeBytes: input.blob.size,
        mimeType: check.mimeType,
      };
      metas.set(meta.id, { ...meta });
      blobs.set(meta.id, input.blob);
      return { ...meta };
    },

    async getTrackBlob(id: string): Promise<Blob | null> {
      return blobs.get(id) ?? null;
    },

    async updateTrackCategory(
      id: string,
      category: CustomTrackCategory
    ): Promise<CustomTrackMeta | null> {
      const existing = metas.get(id);
      if (!existing) return null;
      const updated: CustomTrackMeta = {
        ...existing,
        category: isValidCustomTrackCategory(category) ? category : 'all',
      };
      metas.set(id, updated);
      return { ...updated };
    },

    async deleteTrack(id: string): Promise<void> {
      metas.delete(id);
      blobs.delete(id);
    },

    async clearAll(): Promise<void> {
      metas.clear();
      blobs.clear();
    },
  };
}

/**
 * Production IndexedDB CustomTracksStore using two separate object stores:
 * - `track_meta`: fast metadata listing without touching binary audio data
 * - `track_blobs`: raw Blob storage loaded strictly on demand during playback/preview
 * Commits strictly on `tx.oncomplete` (catches QuotaExceededError cleanly) and auto-recovers
 * from Chromium 132+ `NotReadableError` if external blob files were evicted by OS cleanup.
 */
export function createIndexedDbCustomTracksStore(): CustomTracksStore {
  if (typeof indexedDB === 'undefined') {
    return createMemoryCustomTracksStore();
  }

  let dbPromise: Promise<IDBDatabase> | null = null;

  const openDb = (): Promise<IDBDatabase> => {
    if (dbPromise) return dbPromise;
    dbPromise = new Promise<IDBDatabase>((resolve, reject) => {
      try {
        const req = indexedDB.open(CUSTOM_TRACKS_DB_NAME, CUSTOM_TRACKS_DB_VERSION);
        req.onupgradeneeded = () => {
          const db = req.result;
          if (!db.objectStoreNames.contains(TRACK_META_STORE)) {
            db.createObjectStore(TRACK_META_STORE, { keyPath: 'id' });
          }
          if (!db.objectStoreNames.contains(TRACK_BLOBS_STORE)) {
            db.createObjectStore(TRACK_BLOBS_STORE, { keyPath: 'id' });
          }
        };
        req.onsuccess = () => {
          const db = req.result;
          db.onversionchange = () => {
            db.close();
            dbPromise = null;
          };
          resolve(db);
        };
        req.onerror = () => {
          dbPromise = null;
          reject(mapDbError(req.error, 'Не удалось открыть локальное хранилище треков.'));
        };
      } catch (err) {
        dbPromise = null;
        reject(mapDbError(err, 'IndexedDB недоступен в этом браузере.'));
      }
    });
    return dbPromise;
  };

  const deleteByIdInternal = async (db: IDBDatabase, id: string): Promise<void> => {
    await new Promise<void>((resolve, reject) => {
      const tx = db.transaction([TRACK_META_STORE, TRACK_BLOBS_STORE], 'readwrite');
      tx.objectStore(TRACK_META_STORE).delete(id);
      tx.objectStore(TRACK_BLOBS_STORE).delete(id);
      tx.oncomplete = () => resolve();
      tx.onerror = () => reject(mapDbError(tx.error, 'Не удалось удалить трек.'));
      tx.onabort = () => reject(mapDbError(tx.error, 'Удаление трека было прервано.'));
    });
  };

  return {
    async listTracks(): Promise<CustomTrackMeta[]> {
      const db = await openDb();
      return new Promise<CustomTrackMeta[]>((resolve, reject) => {
        const tx = db.transaction(TRACK_META_STORE, 'readonly');
        const req = tx.objectStore(TRACK_META_STORE).getAll();
        req.onsuccess = () => {
          const rows = Array.isArray(req.result) ? (req.result as CustomTrackMeta[]) : [];
          resolve(rows.sort((a, b) => a.addedAt - b.addedAt));
        };
        req.onerror = () => reject(mapDbError(req.error, 'Не удалось прочитать список треков.'));
      });
    },

    async addTrack(
      input: AddCustomTrackInput,
      category: CustomTrackCategory
    ): Promise<CustomTrackMeta> {
      const check = validateCustomAudioFile({
        name: input.name,
        size: input.blob.size,
        type: input.mimeType ?? input.blob.type,
      });
      if (!check.ok) {
        throw new Error(check.error);
      }

      const db = await openDb();
      const meta: CustomTrackMeta = {
        id: generateTrackId(),
        name: stripAudioFileExtension(input.name),
        category: isValidCustomTrackCategory(category) ? category : 'all',
        addedAt: Date.now(),
        sizeBytes: input.blob.size,
        mimeType: check.mimeType,
      };

      await new Promise<void>((resolve, reject) => {
        const tx = db.transaction([TRACK_META_STORE, TRACK_BLOBS_STORE], 'readwrite');
        tx.objectStore(TRACK_META_STORE).put(meta);
        tx.objectStore(TRACK_BLOBS_STORE).put({ id: meta.id, blob: input.blob });
        tx.oncomplete = () => resolve();
        tx.onerror = () => reject(mapDbError(tx.error, 'Не удалось сохранить аудиофайл.'));
        tx.onabort = () => reject(mapDbError(tx.error, 'Сохранение аудиофайла прервано.'));
      });

      return meta;
    },

    async getTrackBlob(id: string): Promise<Blob | null> {
      const db = await openDb();
      try {
        return await new Promise<Blob | null>((resolve, reject) => {
          const tx = db.transaction(TRACK_BLOBS_STORE, 'readonly');
          const req = tx.objectStore(TRACK_BLOBS_STORE).get(id);
          req.onsuccess = () => {
            const row = req.result as { id: string; blob?: Blob } | undefined;
            resolve(row?.blob instanceof Blob ? row.blob : null);
          };
          req.onerror = () => reject(req.error ?? new Error('Read failed'));
        });
      } catch (err) {
        const errName =
          err && typeof err === 'object' && 'name' in err
            ? String((err as { name?: unknown }).name ?? '')
            : '';
        if (errName === 'NotReadableError' || errName === 'NotFoundError' || errName === 'DataError') {
          await deleteByIdInternal(db, id).catch(() => {});
          return null;
        }
        throw mapDbError(err, 'Не удалось прочитать аудиофайл из локального хранилища.');
      }
    },

    async updateTrackCategory(
      id: string,
      category: CustomTrackCategory
    ): Promise<CustomTrackMeta | null> {
      const db = await openDb();
      const safeCategory: CustomTrackCategory = isValidCustomTrackCategory(category)
        ? category
        : 'all';
      return new Promise<CustomTrackMeta | null>((resolve, reject) => {
        const tx = db.transaction(TRACK_META_STORE, 'readwrite');
        const store = tx.objectStore(TRACK_META_STORE);
        let updated: CustomTrackMeta | null = null;
        const getReq = store.get(id);
        getReq.onsuccess = () => {
          const existing = getReq.result as CustomTrackMeta | undefined;
          if (!existing) return;
          updated = { ...existing, category: safeCategory };
          store.put(updated);
        };
        tx.oncomplete = () => resolve(updated);
        tx.onerror = () => reject(mapDbError(tx.error, 'Не удалось обновить категорию трека.'));
        tx.onabort = () => reject(mapDbError(tx.error, 'Обновление категории прервано.'));
      });
    },

    async deleteTrack(id: string): Promise<void> {
      const db = await openDb();
      await deleteByIdInternal(db, id);
    },

    async clearAll(): Promise<void> {
      const db = await openDb();
      await new Promise<void>((resolve, reject) => {
        const tx = db.transaction([TRACK_META_STORE, TRACK_BLOBS_STORE], 'readwrite');
        tx.objectStore(TRACK_META_STORE).clear();
        tx.objectStore(TRACK_BLOBS_STORE).clear();
        tx.oncomplete = () => resolve();
        tx.onerror = () => reject(mapDbError(tx.error, 'Не удалось очистить хранилище треков.'));
        tx.onabort = () => reject(mapDbError(tx.error, 'Очистка хранилища прервана.'));
      });
    },
  };
}

import { ALL_ABILITY_IDS, getAbilityDef } from '../engine/characters';
import { applyGameAction } from '../engine/gameReducer';
import { AbilityId, GameAction, GameEvent, GameState, Pos, Team } from '../engine/types';

export const ROOM_PREFIX = 'bb-';
export const PROTOCOL_VERSION = 1 as const;
export const PUBLIC_GAME_URL = 'https://miaxpshop.github.io/board-breakers/';
const ROOM_ALPHABET = 'ABCDEFGHJKMNPQRSTUVWXYZ23456789';

export type PeerRole = 'host' | 'guest';

export type P2PMessage =
  | { type: 'hello'; version: typeof PROTOCOL_VERSION }
  | {
      type: 'sync_state';
      state: GameState;
      events: GameEvent[];
      hostTeam: Team;
      guestTeam: Team;
      seq: number;
    }
  | { type: 'action'; action: GameAction }
  | { type: 'action_rejected'; reason: string }
  | { type: 'resign' }
  | { type: 'rematch_offer'; swapColors: boolean }
  | { type: 'rematch_accept'; swapColors: boolean }
  | { type: 'rematch_decline' }
  | { type: 'ping'; ts: number }
  | { type: 'pong'; ts: number }
  | { type: 'leave'; reason?: string };

export interface GuestActionValidationResult {
  ok: boolean;
  state: GameState;
  events: GameEvent[];
  reason?: string;
}

/**
 * Generates a short human-readable 5-char room code without ambiguous 0/O/1/I/L characters.
 */
export function generateRoomCode(length = 5, rng: () => number = Math.random): string {
  const safeLen = Math.max(4, Math.min(5, Math.floor(length)));
  let out = '';
  for (let i = 0; i < safeLen; i++) {
    const idx = Math.floor(rng() * ROOM_ALPHABET.length);
    out += ROOM_ALPHABET[Math.min(idx, ROOM_ALPHABET.length - 1)];
  }
  return out;
}

/**
 * Cleans and validates a user-entered room code (accepts 4–5 alphanumeric chars,
 * optionally stripping a pasted `bb-` prefix and whitespace).
 */
export function normalizeRoomCode(raw: string): string | null {
  if (typeof raw !== 'string') return null;
  let cleaned = raw.trim().toUpperCase();
  if (cleaned.startsWith('BB-')) {
    cleaned = cleaned.slice(3);
  }
  cleaned = cleaned.replace(/[\s-]+/g, '');
  if (!/^[A-Z0-9]{4,5}$/.test(cleaned)) {
    return null;
  }
  return cleaned;
}

/**
 * Converts a normalized room code into a namespaced PeerJS peer ID (`bb-xxxxx`).
 */
export function toPeerId(roomCode: string): string {
  const normalized = normalizeRoomCode(roomCode);
  if (!normalized) {
    throw new Error(`Invalid room code: ${roomCode}`);
  }
  return `${ROOM_PREFIX}${normalized.toLowerCase()}`;
}

/**
 * Builds a shareable invite URL containing `?room=CODE`:
 * - In native Capacitor APK (or capacitor:// / ionic:// origin), uses the public GitHub Pages URL
 *   (`https://miaxpshop.github.io/board-breakers/?room=K7M9X`) so friends can open it from messengers.
 * - In web browsers, preserves subpath deployments (`https://user.github.io/board-breakers/?room=K7M9X`).
 */
export function buildRoomInviteUrl(
  origin: string,
  pathname: string,
  roomCode: string,
  options?: { isNative?: boolean }
): string {
  const normalized = normalizeRoomCode(roomCode) ?? roomCode.trim().toUpperCase();
  const trimmedOrigin = origin.trim();
  const isCapacitorOrigin =
    /^capacitor:\/\//i.test(trimmedOrigin) || /^ionic:\/\//i.test(trimmedOrigin);

  if (options?.isNative || isCapacitorOrigin) {
    const publicBase = PUBLIC_GAME_URL.endsWith('/') ? PUBLIC_GAME_URL : `${PUBLIC_GAME_URL}/`;
    return `${publicBase}?room=${encodeURIComponent(normalized)}`;
  }

  const cleanOrigin = trimmedOrigin.replace(/\/+$/, '');
  let basePath = (pathname || '/').replace(/\/index\.html$/i, '/');
  if (!basePath.startsWith('/')) {
    basePath = `/${basePath}`;
  }
  if (!basePath.endsWith('/')) {
    basePath = `${basePath}/`;
  }
  return `${cleanOrigin}${basePath}?room=${encodeURIComponent(normalized)}`;
}

/**
 * Extracts and validates `?room=...` from a URL query string (e.g. `window.location.search`).
 */
export function extractRoomCodeFromSearch(search: string): string | null {
  if (!search) return null;
  try {
    const params = new URLSearchParams(search);
    const raw = params.get('room');
    if (!raw) return null;
    return normalizeRoomCode(raw);
  } catch {
    return null;
  }
}

export function serializeP2PMessage(message: P2PMessage): string {
  return JSON.stringify(message);
}

function isRecord(val: unknown): val is Record<string, unknown> {
  return typeof val === 'object' && val !== null && !Array.isArray(val);
}

function isValidTeam(val: unknown): val is Team {
  return val === 'white' || val === 'black';
}

function isValidPos(val: unknown): val is Pos {
  if (!isRecord(val)) return false;
  const { row, col } = val;
  return (
    typeof row === 'number' &&
    typeof col === 'number' &&
    Number.isInteger(row) &&
    Number.isInteger(col) &&
    row >= 0 &&
    row < 8 &&
    col >= 0 &&
    col < 8
  );
}

function isValidAbilityId(val: unknown): val is AbilityId {
  return typeof val === 'string' && (ALL_ABILITY_IDS as readonly string[]).includes(val);
}

export function isValidGameAction(val: unknown): val is GameAction {
  if (!isRecord(val) || typeof val.type !== 'string') return false;

  if (val.type === 'END_TURN') {
    return true;
  }
  if (val.type === 'MOVE_PIECE') {
    return (
      typeof val.pieceId === 'string' &&
      val.pieceId.trim().length > 0 &&
      isValidPos(val.to)
    );
  }
  if (val.type === 'USE_ABILITY') {
    if (typeof val.pieceId !== 'string' || val.pieceId.trim().length === 0) {
      return false;
    }
    if (!isValidAbilityId(val.abilityId)) {
      return false;
    }
    if (val.target !== undefined && !isValidPos(val.target)) {
      return false;
    }
    return true;
  }
  return false;
}

function isValidGameStateShape(val: unknown): val is GameState {
  if (!isRecord(val)) return false;
  return (
    (val.mode === 'chess_online' ||
      val.mode === 'chess_pvp' ||
      val.mode === 'chess_ai' ||
      val.mode === 'boss_raid') &&
    typeof val.turnNumber === 'number' &&
    Number.isInteger(val.turnNumber) &&
    val.turnNumber >= 1 &&
    isValidTeam(val.activeTeam) &&
    Array.isArray(val.pieces) &&
    Array.isArray(val.obstacles) &&
    Array.isArray(val.log) &&
    isRecord(val.stats)
  );
}

/**
 * Safely parses and strictly validates incoming P2P DataChannel messages (JSON string or parsed object).
 * Returns `null` for any malformed, unknown, or tampered payload without throwing.
 */
export function parseP2PMessage(raw: unknown): P2PMessage | null {
  let obj: unknown = raw;
  if (typeof raw === 'string') {
    try {
      obj = JSON.parse(raw);
    } catch {
      return null;
    }
  }

  if (!isRecord(obj) || typeof obj.type !== 'string') {
    return null;
  }

  switch (obj.type) {
    case 'hello':
      if (obj.version !== PROTOCOL_VERSION) return null;
      return { type: 'hello', version: PROTOCOL_VERSION };

    case 'sync_state':
      if (
        !isValidGameStateShape(obj.state) ||
        !Array.isArray(obj.events) ||
        !isValidTeam(obj.hostTeam) ||
        !isValidTeam(obj.guestTeam) ||
        obj.hostTeam === obj.guestTeam ||
        typeof obj.seq !== 'number' ||
        !Number.isInteger(obj.seq) ||
        obj.seq < 0
      ) {
        return null;
      }
      return {
        type: 'sync_state',
        state: obj.state,
        events: obj.events as GameEvent[],
        hostTeam: obj.hostTeam,
        guestTeam: obj.guestTeam,
        seq: obj.seq,
      };

    case 'action':
      if (!isValidGameAction(obj.action)) return null;
      return { type: 'action', action: obj.action };

    case 'action_rejected':
      if (typeof obj.reason !== 'string' || obj.reason.length === 0) return null;
      return { type: 'action_rejected', reason: obj.reason };

    case 'resign':
      return { type: 'resign' };

    case 'rematch_offer':
      if (typeof obj.swapColors !== 'boolean') return null;
      return { type: 'rematch_offer', swapColors: obj.swapColors };

    case 'rematch_accept':
      if (typeof obj.swapColors !== 'boolean') return null;
      return { type: 'rematch_accept', swapColors: obj.swapColors };

    case 'rematch_decline':
      return { type: 'rematch_decline' };

    case 'ping':
      if (typeof obj.ts !== 'number' || !Number.isFinite(obj.ts)) return null;
      return { type: 'ping', ts: obj.ts };

    case 'pong':
      if (typeof obj.ts !== 'number' || !Number.isFinite(obj.ts)) return null;
      return { type: 'pong', ts: obj.ts };

    case 'leave':
      if (obj.reason !== undefined && typeof obj.reason !== 'string') return null;
      return { type: 'leave', reason: obj.reason };

    default:
      return null;
  }
}

/**
 * Host-Authoritative validator for incoming Guest actions:
 * - Verifies match is active and it is strictly `guestTeam`'s turn (supporting multi-step Sandevistan!).
 * - Verifies Guest only commands their own pieces and respects `lockedPieceId` during Sandevistan.
 * - Executes through pure `applyGameAction` and returns updated `state` + `events` to broadcast.
 */
export function validateAndApplyGuestAction(
  state: GameState,
  guestTeam: Team,
  action: GameAction
): GuestActionValidationResult {
  if (state.winner) {
    return { ok: false, state, events: [], reason: 'Партия уже завершена.' };
  }

  if (state.activeTeam !== guestTeam) {
    return { ok: false, state, events: [], reason: 'Сейчас не ваш ход.' };
  }

  if (action.type === 'MOVE_PIECE' || action.type === 'USE_ABILITY') {
    const piece = state.pieces.find((p) => p.id === action.pieceId);
    if (!piece) {
      return { ok: false, state, events: [], reason: 'Фигура не найдена на доске.' };
    }
    if (piece.team !== guestTeam) {
      return { ok: false, state, events: [], reason: 'Нельзя управлять фигурой соперника.' };
    }
    if (state.lockedPieceId && state.lockedPieceId !== action.pieceId) {
      return {
        ok: false,
        state,
        events: [],
        reason: 'Завершите серию ускорения Сандевистана Дэвида.',
      };
    }
    if (action.type === 'USE_ABILITY') {
      const abDef = getAbilityDef(piece.type, action.abilityId);
      if (!abDef || abDef.type !== 'active') {
        return {
          ok: false,
          state,
          events: [],
          reason: 'Эта способность недоступна выбранной фигуре.',
        };
      }
    }
  } else if (action.type === 'END_TURN') {
    if (!state.lockedPieceId) {
      return {
        ok: false,
        state,
        events: [],
        reason: 'В шахматах нельзя пропустить ход без активного Сандевистана.',
      };
    }
  }

  const res = applyGameAction(state, action);
  if (!res.valid) {
    return {
      ok: false,
      state,
      events: [],
      reason: 'Недопустимый ход или способность.',
    };
  }

  return {
    ok: true,
    state: res.state,
    events: res.events,
  };
}

/**
 * Translates PeerJS / connection error codes into clear Russian messages for the player.
 */
export function formatPeerErrorMessage(errType?: string, fallback?: string): string {
  switch (errType) {
    case 'peer-unavailable':
      return 'Комната с таким кодом не найдена. Проверьте код у Хоста.';
    case 'unavailable-id':
      return 'Код комнаты уже занят. Попробуйте создать комнату ещё раз.';
    case 'invalid-id':
      return 'Некорректный код комнаты. Используйте 4–5 латинских букв или цифр.';
    case 'network':
      return 'Нет связи с сигнальным сервером PeerJS. Проверьте интернет-подключение.';
    case 'server-error':
    case 'socket-error':
    case 'socket-closed':
      return 'Сигнальный сервер PeerJS временно недоступен. Попробуйте чуть позже.';
    case 'disconnected':
      return 'Соединение с сервером потеряно.';
    case 'browser-incompatible':
      return 'Ваш браузер не поддерживает WebRTC для P2P-игры.';
    case 'webrtc':
      return 'Ошибка WebRTC P2P-канала (возможно, строгий NAT или брандмауэр).';
    case 'timeout':
      return 'Превышено время ожидания подключения (12 сек). Проверьте код или сеть.';
    default:
      return fallback || 'Не удалось установить P2P-соединение.';
  }
}

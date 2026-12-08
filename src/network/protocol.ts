import { getBoardSize, inBounds } from '../engine/board';
import { ALL_ABILITY_IDS, getAbilityDef } from '../engine/characters';
import { ALL_UNIT_IDS, FACTION_ORDER } from '../engine/factions';
import { applyGameAction, hasAnyLegalAction } from '../engine/gameReducer';
import { AbilityId, GameAction, GameEvent, GameState, Pos, Team, UnitId } from '../engine/types';
import { PeerProfileSummary, sanitizePeerProfileSummary } from '../profile/playerProfile';

export const ROOM_PREFIX = 'bb-';
export const PROTOCOL_VERSION = 5 as const;
export const PUBLIC_GAME_URL = 'https://miaxpshop.github.io/board-breakers/';
const ROOM_ALPHABET = 'ABCDEFGHJKMNPQRSTUVWXYZ23456789';

export type PeerRole = 'host' | 'guest';

export type P2PMessage =
  | { type: 'hello'; version: number | null; appVersion?: string; profile?: PeerProfileSummary }
  | {
      type: 'version_mismatch';
      protocolVersion: number;
      appVersion: string;
      peerProtocolVersion: number | null;
      peerAppVersion?: string;
      reason: string;
    }
  | {
      type: 'sync_state';
      protocolVersion?: number;
      rngSeed?: number;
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

export interface VersionCompatibilityResult {
  compatible: boolean;
  reason?: string;
}

/**
 * Generates a deterministic-safe 32-bit PRNG seed for a P2P match.
 */
export function generateMatchSeed(rng: () => number = Math.random): number {
  return (Math.floor(rng() * 0xffffffff) >>> 0) || 0x9e3779b9;
}

/**
 * Checks P2P protocol version compatibility during handshake.
 * Rejects missing or mismatched protocol versions with a clear Russian message naming BOTH sides' versions.
 */
export function checkProtocolCompatibility(
  localProtocol: number,
  localAppVersion: string,
  peerProtocol: number | null | undefined,
  peerAppVersion?: string
): VersionCompatibilityResult {
  if (peerProtocol === localProtocol) {
    return { compatible: true };
  }

  const peerAppLabel =
    peerAppVersion && peerAppVersion.trim().length > 0
      ? `v${peerAppVersion.trim()}`
      : 'v1.1.0 или старее';
  const peerProtoLabel =
    typeof peerProtocol === 'number' && Number.isFinite(peerProtocol)
      ? `протокол v${peerProtocol}`
      : 'без версии протокола';

  return {
    compatible: false,
    reason: `Несовместимые версии игры: у вас v${localAppVersion} (протокол v${localProtocol}), у соперника ${peerAppLabel} (${peerProtoLabel}). Обновите игру до одной версии.`,
  };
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
 * Builds a shareable invite URL containing `?room=CODE`.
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

function isValidPos(val: unknown, maxSize = 12): val is Pos {
  if (!isRecord(val)) return false;
  const { row, col } = val;
  return (
    typeof row === 'number' &&
    typeof col === 'number' &&
    Number.isInteger(row) &&
    Number.isInteger(col) &&
    row >= 0 &&
    row < maxSize &&
    col >= 0 &&
    col < maxSize
  );
}

function isValidAbilityId(val: unknown): val is AbilityId {
  return typeof val === 'string' && (ALL_ABILITY_IDS as readonly string[]).includes(val);
}

function isValidUnitId(val: unknown): val is UnitId {
  return typeof val === 'string' && (ALL_UNIT_IDS as readonly string[]).includes(val);
}

export function isValidGameAction(val: unknown): val is GameAction {
  if (!isRecord(val) || typeof val.type !== 'string') return false;

  if (val.type === 'END_TURN') {
    return true;
  }
  if (val.type === 'MOVE_PIECE') {
    if (
      typeof val.pieceId !== 'string' ||
      val.pieceId.trim().length === 0 ||
      !isValidPos(val.to)
    ) {
      return false;
    }
    if (val.promotionUnitId !== undefined && !isValidUnitId(val.promotionUnitId)) {
      return false;
    }
    return true;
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
    if (val.secondaryTarget !== undefined && !isValidPos(val.secondaryTarget)) {
      return false;
    }
    return true;
  }
  if (val.type === 'LURE_CORPSE') {
    return (
      typeof val.neutralId === 'string' &&
      val.neutralId.trim().length > 0 &&
      isValidPos(val.to)
    );
  }
  return false;
}

const VALID_EXTRA_ACTION_SOURCES = new Set([
  'sandevistan',
  'event_double_turn',
  'event_holiday',
  'madness_rage',
]);

const VALID_PIECE_EXTRA_MOVE_SOURCES = new Set(['event_holiday', 'madness_rage']);

function isValidExtraActionSource(val: unknown): boolean {
  return val === undefined || val === null || (typeof val === 'string' && VALID_EXTRA_ACTION_SOURCES.has(val));
}

function isValidPieceExtraFields(piece: unknown): boolean {
  if (!isRecord(piece)) return false;
  if (
    piece.extraMovesLeft !== undefined &&
    (typeof piece.extraMovesLeft !== 'number' ||
      !Number.isInteger(piece.extraMovesLeft) ||
      piece.extraMovesLeft < 0)
  ) {
    return false;
  }
  if (
    piece.extraMoveSource !== undefined &&
    piece.extraMoveSource !== null &&
    (typeof piece.extraMoveSource !== 'string' ||
      !VALID_PIECE_EXTRA_MOVE_SOURCES.has(piece.extraMoveSource))
  ) {
    return false;
  }
  if (
    piece.menacingShieldCd !== undefined &&
    (typeof piece.menacingShieldCd !== 'number' ||
      !Number.isInteger(piece.menacingShieldCd) ||
      piece.menacingShieldCd < 0)
  ) {
    return false;
  }
  if (
    piece.catMutationTurns !== undefined &&
    (typeof piece.catMutationTurns !== 'number' ||
      !Number.isInteger(piece.catMutationTurns) ||
      piece.catMutationTurns < 0)
  ) {
    return false;
  }
  if (
    piece.karmaDamage !== undefined &&
    (typeof piece.karmaDamage !== 'number' ||
      !Number.isInteger(piece.karmaDamage) ||
      piece.karmaDamage < 0)
  ) {
    return false;
  }
  if (piece.catShieldActive !== undefined && typeof piece.catShieldActive !== 'boolean') {
    return false;
  }
  if (piece.isBossAlly !== undefined && typeof piece.isBossAlly !== 'boolean') {
    return false;
  }
  if (piece.isPlayerAlly !== undefined && typeof piece.isPlayerAlly !== 'boolean') {
    return false;
  }
  if (piece.glaiveReviveUsed !== undefined && typeof piece.glaiveReviveUsed !== 'boolean') {
    return false;
  }
  if (piece.quantumEmpowered !== undefined && typeof piece.quantumEmpowered !== 'boolean') {
    return false;
  }
  for (const dimField of ['width', 'height'] as const) {
    const dim = piece[dimField];
    if (dim !== undefined && (typeof dim !== 'number' || !Number.isInteger(dim) || dim < 1 || dim > 2)) {
      return false;
    }
  }
  for (const cdField of [
    'imperialDrillCd',
    'soresuCd',
    'damageShieldTurns',
    'matrixCharge',
    'spiderSenseCd',
    'mysticShieldCd',
    'vehiconShieldCd',
    'beeDodgeCd',
    'apeStealthCd',
    'glitchDodgeCd',
    'caesarRallyTurns',
    'forceReflectTurns',
    'glaiveCurseTurns',
    'quantumRealmTurns',
    'eagleMarkTurns',
    'kobaCounterTurns',
    'packOnslaughtTurns',
  ] as const) {
    const val = piece[cdField];
    if (val !== undefined && (typeof val !== 'number' || !Number.isInteger(val) || val < 0)) {
      return false;
    }
  }
  if (piece.unitId !== undefined && !isValidUnitId(piece.unitId)) {
    return false;
  }
  if (
    piece.faction !== undefined &&
    (typeof piece.faction !== 'string' || !(FACTION_ORDER as readonly string[]).includes(piece.faction))
  ) {
    return false;
  }
  return true;
}

function isValidTeamMatchStats(val: unknown): boolean {
  if (!isRecord(val)) return false;
  return (
    typeof val.captures === 'number' &&
    val.captures >= 0 &&
    typeof val.abilitiesUsed === 'number' &&
    val.abilitiesUsed >= 0 &&
    typeof val.livesLost === 'number' &&
    val.livesLost >= 0 &&
    typeof val.furyTriggers === 'number' &&
    val.furyTriggers >= 0 &&
    typeof val.kingSaves === 'number' &&
    val.kingSaves >= 0 &&
    isRecord(val.abilityCounts)
  );
}

function isValidMatchStats(val: unknown): boolean {
  if (val === undefined) return true;
  if (!isRecord(val)) return false;
  return (
    typeof val.startedAt === 'number' &&
    Number.isFinite(val.startedAt) &&
    (val.endedAt === null || (typeof val.endedAt === 'number' && Number.isFinite(val.endedAt))) &&
    typeof val.randomEventsTriggered === 'number' &&
    val.randomEventsTriggered >= 0 &&
    isRecord(val.eventCounts) &&
    isRecord(val.byTeam) &&
    isValidTeamMatchStats(val.byTeam.white) &&
    isValidTeamMatchStats(val.byTeam.black)
  );
}

function isValidNeutralEntity(val: unknown): boolean {
  if (!isRecord(val)) return false;
  if (typeof val.id !== 'string' || val.id.length === 0) return false;
  if (val.kind !== 'corpse' && val.kind !== 'chicken') return false;
  if (!isValidPos(val.pos)) return false;
  if (val.tamedThisTurn !== undefined && typeof val.tamedThisTurn !== 'boolean') return false;
  if (val.justSpawned !== undefined && typeof val.justSpawned !== 'boolean') return false;
  if (
    val.tamedByTeam !== undefined &&
    val.tamedByTeam !== null &&
    !isValidTeam(val.tamedByTeam)
  ) {
    return false;
  }
  return true;
}

const VALID_RANDOM_EVENT_FREQUENCIES = new Set(['off', 'every_3', 'every_2']);

function isValidMatchModifiers(val: unknown): boolean {
  if (val === undefined) return true;
  if (!isRecord(val)) return false;
  if (typeof val.randomEvents !== 'string' || !VALID_RANDOM_EVENT_FREQUENCIES.has(val.randomEvents)) {
    return false;
  }
  if (typeof val.twoLives !== 'boolean' || typeof val.madnessRules !== 'boolean') {
    return false;
  }
  if (val.corpsesEnabled !== undefined && typeof val.corpsesEnabled !== 'boolean') {
    return false;
  }
  return true;
}

function isValidFactionsField(val: unknown): boolean {
  if (val === undefined) return true;
  if (!isRecord(val)) return false;
  return (
    typeof val.white === 'string' &&
    typeof val.black === 'string' &&
    (FACTION_ORDER as readonly string[]).includes(val.white) &&
    (FACTION_ORDER as readonly string[]).includes(val.black)
  );
}

const VALID_BOARD_ZONE_KINDS = new Set([
  'hellfire',
  'web',
  'mine',
  'blood',
  'portal',
  'fire_telegraph',
  'fire_active',
  'ice',
  'black_hole',
  'gift',
  'turret_crate',
  'sniper_sight',
  'scorched_lava',
  'electrified_tile',
  'emp_zone',
  'radiation_zone',
  'core_burn_zone',
  'overwatch_sector',
  'strange_portal',
  'spider_web',
  'shattered_ground',
  'airstrike_telegraph',
  'logic_mine',
  'laserbeak_drone',
  'glitch_hologram',
  'acid_pool',
  'saw_bleed_strip',
]);

function isValidBoardZone(val: unknown): boolean {
  if (!isRecord(val)) return false;
  if (typeof val.id !== 'string' || val.id.length === 0) return false;
  if (typeof val.kind !== 'string' || !VALID_BOARD_ZONE_KINDS.has(val.kind)) return false;
  if (!isValidPos(val.pos)) return false;
  if (typeof val.turnsRemaining !== 'number' || !Number.isInteger(val.turnsRemaining) || val.turnsRemaining < 0) {
    return false;
  }
  if (val.damage !== undefined && (typeof val.damage !== 'number' || !Number.isFinite(val.damage) || val.damage < 0)) {
    return false;
  }
  return true;
}

function isValidGameStateShape(val: unknown): val is GameState {
  if (!isRecord(val)) return false;
  return (
    (val.mode === 'chess_online' ||
      val.mode === 'chess_pvp' ||
      val.mode === 'chess_ai' ||
      val.mode === 'boss_raid') &&
    (val.bossDifficulty === undefined ||
      val.bossDifficulty === 'normal' ||
      val.bossDifficulty === 'nightmare') &&
    isValidFactionsField(val.factions) &&
    typeof val.turnNumber === 'number' &&
    Number.isInteger(val.turnNumber) &&
    val.turnNumber >= 1 &&
    isValidTeam(val.activeTeam) &&
    isValidMatchModifiers(val.modifiers) &&
    Array.isArray(val.pieces) &&
    val.pieces.every(isValidPieceExtraFields) &&
    Array.isArray(val.obstacles) &&
    (val.zones === undefined || (Array.isArray(val.zones) && val.zones.every(isValidBoardZone))) &&
    (val.neutrals === undefined || (Array.isArray(val.neutrals) && val.neutrals.every(isValidNeutralEntity))) &&
    Array.isArray(val.log) &&
    isRecord(val.stats) &&
    isValidMatchStats(val.matchStats) &&
    isValidExtraActionSource(val.extraActionSource)
  );
}

/**
 * Safely parses and validates incoming P2P DataChannel messages.
 * Note: `hello` intentionally preserves any missing or mismatched `version` so the session
 * layer can emit a clear version-mismatch error to both sides instead of silently dropping it!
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
    case 'hello': {
      const version =
        typeof obj.version === 'number' && Number.isInteger(obj.version) ? obj.version : null;
      const appVersion = typeof obj.appVersion === 'string' ? obj.appVersion : undefined;
      const profile =
        obj.profile !== undefined ? (sanitizePeerProfileSummary(obj.profile) ?? undefined) : undefined;
      return {
        type: 'hello',
        version,
        appVersion,
        ...(profile ? { profile } : {}),
      };
    }

    case 'version_mismatch':
      if (typeof obj.reason !== 'string' || obj.reason.length === 0) return null;
      return {
        type: 'version_mismatch',
        protocolVersion:
          typeof obj.protocolVersion === 'number' ? obj.protocolVersion : PROTOCOL_VERSION,
        appVersion: typeof obj.appVersion === 'string' ? obj.appVersion : 'unknown',
        peerProtocolVersion:
          typeof obj.peerProtocolVersion === 'number' ? obj.peerProtocolVersion : null,
        peerAppVersion: typeof obj.peerAppVersion === 'string' ? obj.peerAppVersion : undefined,
        reason: obj.reason,
      };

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
        protocolVersion:
          typeof obj.protocolVersion === 'number' ? obj.protocolVersion : undefined,
        rngSeed: typeof obj.rngSeed === 'number' ? obj.rngSeed : undefined,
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
 * Host-Authoritative validator for incoming Guest actions (supports NxN, all factions, Corpse Lure & softlock END_TURN).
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

  const boardSize = getBoardSize(state);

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
        reason: 'Завершите серию ускоренных действий.',
      };
    }
    if (action.type === 'MOVE_PIECE' && !inBounds(action.to, boardSize)) {
      return { ok: false, state, events: [], reason: 'Клетка за пределами доски.' };
    }
    if (action.type === 'USE_ABILITY') {
      if (action.target && !inBounds(action.target, boardSize)) {
        return { ok: false, state, events: [], reason: 'Цель за пределами доски.' };
      }
      if (action.secondaryTarget && !inBounds(action.secondaryTarget, boardSize)) {
        return { ok: false, state, events: [], reason: 'Вторая цель за пределами доски.' };
      }
      const abDef = getAbilityDef(piece, action.abilityId);
      if (!abDef || abDef.type !== 'active') {
        return {
          ok: false,
          state,
          events: [],
          reason: 'Эта способность недоступна выбранной фигуре.',
        };
      }
    }
  } else if (action.type === 'LURE_CORPSE') {
    if (!inBounds(action.to, boardSize)) {
      return { ok: false, state, events: [], reason: 'Цель приманки за пределами доски.' };
    }
  } else if (action.type === 'END_TURN') {
    if (!state.lockedPieceId && hasAnyLegalAction(state, guestTeam)) {
      return {
        ok: false,
        state,
        events: [],
        reason: 'Нельзя пропустить ход, пока есть доступные действия.',
      };
    }
  }

  const res = applyGameAction(state, action);
  if (!res.valid) {
    return {
      ok: false,
      state,
      events: [],
      reason: 'Ход отклонён правилами игры.',
    };
  }

  return {
    ok: true,
    state: res.state,
    events: res.events,
  };
}

export function formatPeerErrorMessage(errorType?: string, fallbackMessage?: string): string {
  switch (errorType) {
    case 'version-mismatch':
      return fallbackMessage || 'Несовместимые версии игры. Обновите клиент до одной версии.';
    case 'peer-unavailable':
      return 'Комната с таким кодом не найдена или Хост уже закрыл её.';
    case 'unavailable-id':
      return 'Этот код комнаты уже занят. Попробуйте создать комнату снова.';
    case 'network':
    case 'disconnected':
    case 'server-error':
    case 'socket-error':
    case 'socket-closed':
      return 'Нет связи с сигнальным сервером PeerJS. Проверьте интернет и попробуйте снова.';
    case 'browser-incompatible':
      return 'Ваш браузер не поддерживает WebRTC для P2P-игры. Используйте современный Chrome, Firefox, Edge или Safari.';
    case 'webrtc':
      return 'Не удалось установить WebRTC-соединение (возможен строгий NAT, мобильная сеть или VPN). Попробуйте отключить VPN или сменить сеть.';
    case 'invalid-id':
      return 'Некорректный формат кода комнаты.';
    case 'timeout':
      return 'Превышено время ожидания подключения к комнате (12 сек). Проверьте код, интернет или отключите VPN и попробуйте снова.';
    default:
      return fallbackMessage && fallbackMessage.trim().length > 0
        ? fallbackMessage
        : 'Не удалось подключиться по P2P. Попробуйте создать новую комнату.';
  }
}

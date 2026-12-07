/**
 * Shared WebRTC ICE / STUN / TURN configuration module for both P2P gameplay (`p2p.ts`)
 * and Friends Presence / Invites (`presence.ts`).
 *
 * Supports:
 * 1. Dynamic TURN credentials fetched from `VITE_TURN_API_URL` (Metered Open Relay JSON RTCIceServer[]),
 *    cached in memory with a soft 4-second timeout and completely silent fallback (zero console noise).
 * 2. Static TURN credentials via `VITE_TURN_URLS` (comma-separated), `VITE_TURN_USERNAME`, `VITE_TURN_CREDENTIAL`.
 * 3. Always includes resilient public STUN fallback servers + `iceCandidatePoolSize: 4`.
 */

export const FALLBACK_STUN_SERVERS: readonly RTCIceServer[] = [
  { urls: 'stun:stun.l.google.com:19302' },
  { urls: 'stun:stun1.l.google.com:19302' },
  { urls: 'stun:stun.cloudflare.com:3478' },
  { urls: 'stun:global.stun.twilio.com:3478' },
];

export const ICE_CANDIDATE_POOL_SIZE = 4;
export const TURN_FETCH_TIMEOUT_MS = 6_000;
export const TURN_CACHE_TTL_MS = 10 * 60_000;

export type IceTransportMode = 'turn_api' | 'turn_static' | 'stun_only';

export type TurnDiagnosticStatus =
  | 'api_active'
  | 'static_active'
  | 'api_not_configured'
  | 'api_timeout'
  | 'api_http_error'
  | 'api_empty'
  | 'offline';

export interface IceEnvConfig {
  turnApiUrl: string;
  turnUrls: string;
  turnUsername: string;
  turnCredential: string;
}

export interface ResolvedIceConfig {
  config: RTCConfiguration;
  mode: IceTransportMode;
  hasTurn: boolean;
  turnCount: number;
  stunCount: number;
  label: string;
  turnStatus: TurnDiagnosticStatus;
  turnDiagnostic: string;
  fetchedAt: number;
}

export interface ResolveIceDeps {
  env?: Partial<IceEnvConfig>;
  fetchImpl?: typeof fetch;
  timeoutMs?: number;
  now?: () => number;
  forceRefresh?: boolean;
}

const VALID_ICE_URL_REGEX = /^(stuns?|turns?):[^\s]+$/i;

function isRecord(val: unknown): val is Record<string, unknown> {
  return typeof val === 'object' && val !== null && !Array.isArray(val);
}

function isTurnUrl(url: string): boolean {
  return /^turns?:/i.test(url.trim());
}

function isStunUrl(url: string): boolean {
  return /^stuns?:/i.test(url.trim());
}

export function getIceEnvConfig(overrides?: Partial<IceEnvConfig>): IceEnvConfig {
  const env = (import.meta.env ?? {}) as Record<string, string | undefined>;
  return {
    turnApiUrl: (overrides?.turnApiUrl ?? env.VITE_TURN_API_URL ?? '').trim(),
    turnUrls: (overrides?.turnUrls ?? env.VITE_TURN_URLS ?? '').trim(),
    turnUsername: (overrides?.turnUsername ?? env.VITE_TURN_USERNAME ?? '').trim(),
    turnCredential: (overrides?.turnCredential ?? env.VITE_TURN_CREDENTIAL ?? '').trim(),
  };
}

/**
 * Validates and normalizes an array of raw JSON items (e.g. Metered Open Relay API response)
 * into clean `RTCIceServer[]` entries.
 */
export function parseIceServersArray(raw: unknown): RTCIceServer[] {
  if (!Array.isArray(raw)) return [];
  const out: RTCIceServer[] = [];

  for (const item of raw) {
    if (!isRecord(item)) continue;

    let urls: string | string[] | null = null;
    if (typeof item.urls === 'string') {
      const cleaned = item.urls.trim();
      if (VALID_ICE_URL_REGEX.test(cleaned)) {
        urls = cleaned;
      }
    } else if (Array.isArray(item.urls)) {
      const validList = item.urls
        .filter((u): u is string => typeof u === 'string')
        .map((u) => u.trim())
        .filter((u) => VALID_ICE_URL_REGEX.test(u));
      if (validList.length === 1) {
        urls = validList[0];
      } else if (validList.length > 1) {
        urls = validList;
      }
    }

    if (!urls) continue;

    const entry: RTCIceServer = { urls };
    if (typeof item.username === 'string' && item.username.trim().length > 0) {
      entry.username = item.username.trim();
    }
    if (typeof item.credential === 'string' && item.credential.trim().length > 0) {
      entry.credential = item.credential.trim();
    }
    out.push(entry);
  }

  return out;
}

/**
 * Parses static `VITE_TURN_URLS` (comma-separated) + optional username/credential into `RTCIceServer[]`.
 */
export function buildStaticTurnServers(env: IceEnvConfig): RTCIceServer[] {
  if (!env.turnUrls) return [];
  const urls = env.turnUrls
    .split(',')
    .map((u) => u.trim())
    .filter((u) => VALID_ICE_URL_REGEX.test(u));

  if (urls.length === 0) return [];

  return urls.map((url) => {
    const server: RTCIceServer = { urls: url };
    if (isTurnUrl(url)) {
      if (env.turnUsername) server.username = env.turnUsername;
      if (env.turnCredential) server.credential = env.turnCredential;
    }
    return server;
  });
}

function mergeWithFallbackStun(primaryServers: readonly RTCIceServer[]): RTCIceServer[] {
  const seenUrls = new Set<string>();
  const merged: RTCIceServer[] = [];

  const pushServer = (srv: RTCIceServer) => {
    const rawList = Array.isArray(srv.urls) ? srv.urls : [srv.urls];
    const uniqueUrls = rawList
      .map((u) => u.trim())
      .filter((u) => u.length > 0 && !seenUrls.has(u.toLowerCase()));
    if (uniqueUrls.length === 0) return;

    for (const u of uniqueUrls) {
      seenUrls.add(u.toLowerCase());
    }
    const normalized: RTCIceServer = {
      urls: uniqueUrls.length === 1 ? uniqueUrls[0] : uniqueUrls,
    };
    if (srv.username) normalized.username = srv.username;
    if (srv.credential) normalized.credential = srv.credential;
    merged.push(normalized);
  };

  for (const s of primaryServers) {
    pushServer(s);
  }
  for (const stun of FALLBACK_STUN_SERVERS) {
    pushServer(stun);
  }

  return merged;
}

function formatTurnCountRu(count: number): string {
  const mod10 = count % 10;
  const mod100 = count % 100;
  if (mod10 === 1 && mod100 !== 11) return `${count} сервер активен`;
  if (mod10 >= 2 && mod10 <= 4 && (mod100 < 12 || mod100 > 14)) {
    return `${count} сервера активны`;
  }
  return `${count} серверов активны`;
}

function buildTurnDiagnosticText(status: TurnDiagnosticStatus, turnCount: number): string {
  switch (status) {
    case 'api_active':
      return formatTurnCountRu(turnCount);
    case 'static_active':
      return `статический TURN (${formatTurnCountRu(turnCount)})`;
    case 'api_timeout':
      return 'таймаут (6с)';
    case 'api_http_error':
      return 'ошибка ответа';
    case 'api_empty':
      return 'пустой список серверов';
    case 'offline':
      return 'нет сети (офлайн)';
    case 'api_not_configured':
    default:
      return 'ключ не задан';
  }
}

function summarizeIceConfig(
  servers: RTCIceServer[],
  mode: IceTransportMode,
  fetchedAt: number,
  turnStatusOverride?: TurnDiagnosticStatus
): ResolvedIceConfig {
  let turnCount = 0;
  let stunCount = 0;

  for (const srv of servers) {
    const list = Array.isArray(srv.urls) ? srv.urls : [srv.urls];
    for (const url of list) {
      if (isTurnUrl(url)) turnCount += 1;
      else if (isStunUrl(url)) stunCount += 1;
    }
  }

  const hasTurn = turnCount > 0;
  const resolvedMode: IceTransportMode = hasTurn ? mode : 'stun_only';
  const turnStatus: TurnDiagnosticStatus =
    turnStatusOverride ??
    (hasTurn
      ? resolvedMode === 'turn_api'
        ? 'api_active'
        : 'static_active'
      : 'api_not_configured');
  return {
    config: {
      iceServers: servers,
      iceCandidatePoolSize: ICE_CANDIDATE_POOL_SIZE,
    },
    mode: resolvedMode,
    hasTurn,
    turnCount,
    stunCount,
    label: hasTurn ? 'STUN + TURN Relay' : 'Только STUN',
    turnStatus,
    turnDiagnostic: buildTurnDiagnosticText(turnStatus, turnCount),
    fetchedAt,
  };
}

let cachedResolution: ResolvedIceConfig | null = null;
let cachedEnvKey: string | null = null;
let inFlightPromise: Promise<ResolvedIceConfig> | null = null;
let inFlightEnvKey: string | null = null;

/**
 * Synchronous instant snapshot for immediate Peer creation (falls back to static TURN or public STUN).
 */
export function getCachedRtcConfiguration(overrides?: Partial<IceEnvConfig>): ResolvedIceConfig {
  if (!overrides && cachedResolution) {
    return cachedResolution;
  }
  const env = getIceEnvConfig(overrides);
  const envKey = JSON.stringify(env);
  if (cachedResolution && cachedEnvKey === envKey) {
    return cachedResolution;
  }
  const staticServers = buildStaticTurnServers(env);
  const merged = mergeWithFallbackStun(staticServers);
  const hasStaticTurn = staticServers.some((s) =>
    (Array.isArray(s.urls) ? s.urls : [s.urls]).some(isTurnUrl)
  );
  return summarizeIceConfig(merged, hasStaticTurn ? 'turn_static' : 'stun_only', 0);
}

/**
 * Resolves full WebRTC `RTCConfiguration` asynchronously:
 * - Tries `VITE_TURN_API_URL` (with 4s soft timeout and 10-min in-memory cache);
 * - Falls back SILENTLY (zero console.warn / console.error) to static `VITE_TURN_URLS` or public STUN.
 */
export async function resolveRtcConfiguration(
  deps: ResolveIceDeps = {}
): Promise<ResolvedIceConfig> {
  const nowFn = deps.now ?? Date.now;
  const env = getIceEnvConfig(deps.env);
  const envKey = JSON.stringify(env);

  if (
    !deps.forceRefresh &&
    cachedResolution &&
    cachedEnvKey === envKey &&
    cachedResolution.fetchedAt > 0 &&
    nowFn() - cachedResolution.fetchedAt < TURN_CACHE_TTL_MS
  ) {
    return cachedResolution;
  }

  if (!deps.forceRefresh && inFlightPromise && inFlightEnvKey === envKey) {
    return inFlightPromise;
  }

  const run = async (): Promise<ResolvedIceConfig> => {
    const staticServers = buildStaticTurnServers(env);
    const hasStaticTurn = staticServers.some((s) =>
      (Array.isArray(s.urls) ? s.urls : [s.urls]).some(isTurnUrl)
    );

    // 1. Dynamic TURN REST API (Metered Open Relay RTCIceServer[] JSON format)
    const isOffline =
      typeof navigator !== 'undefined' && navigator.onLine === false && !deps.fetchImpl;
    const fetchFn =
      deps.fetchImpl ??
      (typeof globalThis.fetch === 'function' ? globalThis.fetch.bind(globalThis) : null);

    let fallbackTurnStatus: TurnDiagnosticStatus = hasStaticTurn
      ? 'static_active'
      : !env.turnApiUrl
        ? 'api_not_configured'
        : isOffline
          ? 'offline'
          : 'api_http_error';

    if (env.turnApiUrl && fetchFn && !isOffline) {
      const timeoutMs = Math.max(100, deps.timeoutMs ?? TURN_FETCH_TIMEOUT_MS);
      const controller = typeof AbortController !== 'undefined' ? new AbortController() : null;
      let timedOut = false;
      const timer = globalThis.setTimeout(() => {
        timedOut = true;
        try {
          controller?.abort();
        } catch {
          // silent abort
        }
      }, timeoutMs);

      try {
        const res = await fetchFn(env.turnApiUrl, {
          method: 'GET',
          headers: { Accept: 'application/json' },
          ...(controller ? { signal: controller.signal } : {}),
        });
        if (res.ok) {
          const json: unknown = await res.json().catch(() => null);
          const apiServers = parseIceServersArray(json);
          const hasApiTurn = apiServers.some((s) =>
            (Array.isArray(s.urls) ? s.urls : [s.urls]).some(isTurnUrl)
          );
          if (hasApiTurn) {
            const merged = mergeWithFallbackStun([...apiServers, ...staticServers]);
            const resolved = summarizeIceConfig(merged, 'turn_api', nowFn(), 'api_active');
            cachedResolution = resolved;
            cachedEnvKey = envKey;
            return resolved;
          }
          if (!hasStaticTurn) fallbackTurnStatus = 'api_empty';
        } else if (!hasStaticTurn) {
          fallbackTurnStatus = 'api_http_error';
        }
      } catch {
        // Strictly silent fallback to static TURN or public STUN (zero console errors/warnings!)
        if (!hasStaticTurn) {
          fallbackTurnStatus = timedOut ? 'api_timeout' : 'api_http_error';
        }
      } finally {
        globalThis.clearTimeout(timer);
      }
    }

    // 2. Static TURN or Public STUN fallback
    const merged = mergeWithFallbackStun(staticServers);
    const resolved = summarizeIceConfig(
      merged,
      hasStaticTurn ? 'turn_static' : 'stun_only',
      nowFn(),
      fallbackTurnStatus
    );
    cachedResolution = resolved;
    cachedEnvKey = envKey;
    return resolved;
  };

  const p = run().finally(() => {
    if (inFlightPromise === p) {
      inFlightPromise = null;
      inFlightEnvKey = null;
    }
  });
  inFlightPromise = p;
  inFlightEnvKey = envKey;
  return p;
}

/**
 * Triggers non-blocking background warm-up of TURN credentials (e.g. when opening Lobby or Presence).
 */
export function warmUpIceConfig(): Promise<ResolvedIceConfig> {
  return resolveRtcConfiguration();
}

export function resetIceConfigCacheForTests(): void {
  cachedResolution = null;
  cachedEnvKey = null;
  inFlightPromise = null;
  inFlightEnvKey = null;
}

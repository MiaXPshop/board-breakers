import { StorageLike } from '../audio/audioSettings';
import { GameState } from '../engine/types';
import { playerProfile } from '../profile/playerProfile';
import { APP_VERSION } from '../stats/playerStats';
import { getActiveTheme } from '../theme/themeSettings';
import { isNativeApp } from './device';
import { RecordedMatchClip } from './matchRecorder';

export const BUG_REPORT_COOLDOWN_MS = 45_000;
export const BUG_REPORT_COOLDOWN_KEY = 'board_breakers_last_bug_report_at';
export const BUG_REPORT_PREFIX = 'БАГ';

export interface BugReportEnvConfig {
  tgBotToken: string;
  tgChatId: string;
  web3formsKey: string;
}

export interface BugReportFormatInput {
  description: string;
  appVersion?: string;
  platform?: string;
  screenSize?: string;
  theme?: string;
  playerNickname?: string;
  playerProfileId?: string;
  gameState?: GameState | null;
  includeLog?: boolean;
}

export interface BugReportSubmissionInput extends BugReportFormatInput {
  clip?: RecordedMatchClip | null;
  attachVideo?: boolean;
}

export interface BugReportSubmissionResult {
  ok: boolean;
  channel: 'telegram' | 'web3forms' | 'none';
  messageText: string;
  videoAttached: boolean;
  videoFallbackNotice?: boolean;
  cooldownRemainingSec?: number;
  error?: string;
}

export interface BugReportDeps {
  env?: Partial<BugReportEnvConfig>;
  fetchImpl?: typeof fetch;
  storage?: StorageLike | null;
  now?: () => number;
  timeoutMs?: number;
}

function safeLocalStorage(): StorageLike | null {
  try {
    return typeof window !== 'undefined' ? window.localStorage : null;
  } catch {
    return null;
  }
}

export function getBugReportEnvConfig(overrides?: Partial<BugReportEnvConfig>): BugReportEnvConfig {
  const env = (import.meta.env ?? {}) as Record<string, string | undefined>;
  return {
    tgBotToken: (overrides?.tgBotToken ?? env.VITE_TG_BOT_TOKEN ?? '').trim(),
    tgChatId: (overrides?.tgChatId ?? env.VITE_TG_CHAT_ID ?? '').trim(),
    web3formsKey: (overrides?.web3formsKey ?? env.VITE_WEB3FORMS_KEY ?? '').trim(),
  };
}

export function getBugReportCooldownRemainingMs(
  storage?: StorageLike | null,
  now: () => number = Date.now
): number {
  const store = storage ?? safeLocalStorage();
  if (!store) return 0;
  try {
    const raw = store.getItem(BUG_REPORT_COOLDOWN_KEY);
    if (!raw) return 0;
    const lastSent = Number(raw);
    if (!Number.isFinite(lastSent) || lastSent <= 0) return 0;
    const elapsed = now() - lastSent;
    return elapsed < BUG_REPORT_COOLDOWN_MS ? Math.max(0, BUG_REPORT_COOLDOWN_MS - elapsed) : 0;
  } catch {
    return 0;
  }
}

export function markBugReportSent(
  storage?: StorageLike | null,
  now: () => number = Date.now
): void {
  const store = storage ?? safeLocalStorage();
  if (!store) return;
  try {
    store.setItem(BUG_REPORT_COOLDOWN_KEY, String(now()));
  } catch {
    // ignore quota/privacy restrictions
  }
}

/**
 * Formats outgoing bug report strictly starting with `БАГ` on line 1,
 * followed by player description, tech diagnostics, and optional recent turn log.
 */
export function formatBugReportMessage(input: BugReportFormatInput): string {
  const cleanDesc = input.description.trim();
  const bodyWithoutDuplicatePrefix =
    cleanDesc.replace(/^БАГ(?=$|[\s:.,!\-–—])[\s:.,!\-–—]*/i, '').trim() || '(без описания)';

  const version = input.appVersion ?? APP_VERSION;
  const platform = input.platform ?? (isNativeApp() ? 'Android APK' : 'Web');
  const screenSize =
    input.screenSize ??
    (typeof window !== 'undefined' ? `${window.innerWidth}×${window.innerHeight}` : 'unknown');
  const theme = input.theme ?? getActiveTheme();
  const activeProfile = playerProfile.getProfile();
  const playerNickname = input.playerNickname ?? activeProfile.nickname;
  const playerProfileId = input.playerProfileId ?? activeProfile.profileId;

  const gs = input.gameState;
  let modeInfo = 'Главное меню';
  if (gs) {
    const mods: string[] = [];
    if (gs.modifiers.twoLives) mods.push('2 жизни');
    if (gs.modifiers.madnessRules) mods.push('Маднесс');
    if (gs.modifiers.corpsesEnabled) mods.push('Трупы:Вкл');
    else if (gs.factions.white === 'madness' || gs.factions.black === 'madness' || gs.modifiers.madnessRules) {
      mods.push('Трупы:Выкл');
    }
    if (gs.modifiers.randomEvents !== 'off') mods.push(`События:${gs.modifiers.randomEvents}`);
    if (gs.mode === 'boss_raid' && gs.bossDifficulty === 'nightmare') mods.push('Кошмар');
    modeInfo = `${gs.mode} (${gs.boardSize}×${gs.boardSize}, ход ${gs.turnNumber}, ${gs.factions.white} vs ${gs.factions.black}${
      mods.length > 0 ? `, ${mods.join('/')}` : ''
    })`;
  }

  const lines: string[] = [
    BUG_REPORT_PREFIX,
    '',
    bodyWithoutDuplicatePrefix,
    '',
    '--- Инфо ---',
    `Игрок: ${playerNickname} (${playerProfileId})`,
    `Версия: v${version} | Платформа: ${platform} | Экран: ${screenSize}`,
    `Тема: ${theme} | Режим: ${modeInfo}`,
  ];

  if (input.includeLog && gs && gs.log.length > 0) {
    lines.push('', '--- Последние ходы ---');
    const recent = gs.log.slice(0, 12).reverse();
    for (const entry of recent) {
      lines.push(`[${entry.turn}] ${entry.text}`);
    }
  }

  return lines.join('\n');
}

async function fetchWithTimeout(
  fetchImpl: typeof fetch,
  url: string,
  init: RequestInit,
  timeoutMs: number
): Promise<Response> {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  try {
    return await fetchImpl(url, { ...init, signal: controller.signal });
  } finally {
    clearTimeout(timer);
  }
}

async function sendViaTelegram(
  config: BugReportEnvConfig,
  messageText: string,
  clip: RecordedMatchClip | null,
  fetchImpl: typeof fetch,
  timeoutMs: number
): Promise<boolean> {
  const base = `https://api.telegram.org/bot${config.tgBotToken}`;

  const sendTextOnly = async (text: string): Promise<boolean> => {
    const res = await fetchWithTimeout(
      fetchImpl,
      `${base}/sendMessage`,
      {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          chat_id: config.tgChatId,
          text: text.slice(0, 4096),
        }),
      },
      timeoutMs
    );
    if (!res.ok) return false;
    const json = (await res.json().catch(() => null)) as { ok?: boolean } | null;
    return Boolean(json?.ok);
  };

  if (!clip) {
    return sendTextOnly(messageText);
  }

  const uploadMedia = async (endpoint: 'sendVideo' | 'sendDocument', caption: string): Promise<boolean> => {
    const fd = new FormData();
    fd.append('chat_id', config.tgChatId);
    fd.append('caption', caption.slice(0, 1024));
    const fieldName = endpoint === 'sendVideo' ? 'video' : 'document';
    fd.append(fieldName, clip.blob, clip.filename);

    const res = await fetchWithTimeout(
      fetchImpl,
      `${base}/${endpoint}`,
      {
        method: 'POST',
        body: fd,
      },
      Math.max(timeoutMs, 45_000)
    );
    if (!res.ok) return false;
    const json = (await res.json().catch(() => null)) as { ok?: boolean } | null;
    return Boolean(json?.ok);
  };

  // Telegram caption limit is 1024 chars -> split into full text + media if longer than 1000 chars!
  let caption = messageText;
  if (messageText.length > 1000) {
    const textOk = await sendTextOnly(messageText);
    if (!textOk) return false;
    caption = `${BUG_REPORT_PREFIX}\nВидеозапись партии (${clip.filename})`;
  }

  // Use sendDocument for .webm (100% reliable in Telegram) or sendVideo for .mp4 with sendDocument fallback
  if (clip.fileExt === 'mp4') {
    const okVideo = await uploadMedia('sendVideo', caption);
    if (okVideo) return true;
    return uploadMedia('sendDocument', caption);
  }
  return uploadMedia('sendDocument', caption);
}

async function sendViaWeb3Forms(
  config: BugReportEnvConfig,
  messageText: string,
  fetchImpl: typeof fetch,
  timeoutMs: number
): Promise<boolean> {
  const res = await fetchWithTimeout(
    fetchImpl,
    'https://api.web3forms.com/submit',
    {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Accept: 'application/json',
      },
      body: JSON.stringify({
        access_key: config.web3formsKey,
        subject: `${BUG_REPORT_PREFIX} — Board Breakers v${APP_VERSION}`,
        from_name: 'Board Breakers Player',
        message: messageText,
      }),
    },
    timeoutMs
  );
  if (!res.ok) return false;
  const json = (await res.json().catch(() => null)) as { success?: boolean } | null;
  return Boolean(json?.success);
}

/**
 * Submits a bug report with automatic `БАГ` prefix:
 * 1. Enforces 45-second anti-spam cooldown.
 * 2. Primary channel: Telegram Bot API (text + optional video recording).
 * 3. Automatic fallback: Web3Forms (text + tech info, with download-video hint if recording existed).
 */
export async function submitBugReport(
  input: BugReportSubmissionInput,
  deps: BugReportDeps = {}
): Promise<BugReportSubmissionResult> {
  const now = deps.now ?? Date.now;
  const messageText = formatBugReportMessage(input);
  const clipToAttach = input.attachVideo && input.clip ? input.clip : null;

  const remainingMs = getBugReportCooldownRemainingMs(deps.storage, now);
  if (remainingMs > 0) {
    const sec = Math.ceil(remainingMs / 1000);
    return {
      ok: false,
      channel: 'none',
      messageText,
      videoAttached: false,
      cooldownRemainingSec: sec,
      error: `Подождите ${sec} сек. перед повторной отправкой репорта (защита от спама).`,
    };
  }

  const env = getBugReportEnvConfig(deps.env);
  const fetchImpl = deps.fetchImpl ?? globalThis.fetch.bind(globalThis);
  const timeoutMs = deps.timeoutMs ?? 15_000;

  const hasTelegram = Boolean(env.tgBotToken && env.tgChatId);
  const hasWeb3Forms = Boolean(env.web3formsKey);

  if (!hasTelegram && !hasWeb3Forms) {
    return {
      ok: false,
      channel: 'none',
      messageText,
      videoAttached: false,
      error:
        'Каналы отправки не настроены в этой сборке (нет env-ключей). Вы можете скопировать готовый текст репорта и скачать видео вручную.',
    };
  }

  // 1. Primary: Telegram Bot API
  if (hasTelegram) {
    try {
      const ok = await sendViaTelegram(env, messageText, clipToAttach, fetchImpl, timeoutMs);
      if (ok) {
        markBugReportSent(deps.storage, now);
        return {
          ok: true,
          channel: 'telegram',
          messageText,
          videoAttached: Boolean(clipToAttach),
        };
      }
    } catch {
      // Fall through cleanly to Web3Forms backup!
    }
  }

  // 2. Fallback: Web3Forms (text + diagnostics)
  if (hasWeb3Forms) {
    try {
      const fallbackMessage = clipToAttach
        ? `${messageText}\n\n[Примечание: прикреплена видеозапись ${clipToAttach.filename}, но основной канал Telegram был недоступен.]`
        : messageText;
      const ok = await sendViaWeb3Forms(env, fallbackMessage, fetchImpl, timeoutMs);
      if (ok) {
        markBugReportSent(deps.storage, now);
        return {
          ok: true,
          channel: 'web3forms',
          messageText,
          videoAttached: false,
          videoFallbackNotice: Boolean(clipToAttach),
        };
      }
    } catch {
      // Both channels failed
    }
  }

  return {
    ok: false,
    channel: 'none',
    messageText,
    videoAttached: false,
    error:
      'Не удалось отправить репорт (проверьте интернет или блокировку Telegram). Вы можете скопировать текст и скачать видео ниже.',
  };
}

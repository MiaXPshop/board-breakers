import { registerPlugin } from '@capacitor/core';
import React from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { BossSprite, RealityDebrisIcon } from '../components/svg/BossIcons';
import {
  BloodDropIcon,
  CharacterIcon,
  ObsidianBlockIcon,
  ServantIcon,
} from '../components/svg/CharacterIcons';
import { getBoardSize, getFileLabels, getRankLabels, samePos } from '../engine/board';
import { getPieceDef } from '../engine/characters';
import { isKingUnit, resolvePieceUnitId } from '../engine/factions';
import { BossId, GameState, Piece, PieceType } from '../engine/types';
import { APP_VERSION } from '../stats/playerStats';
import { ThemeId, getActiveTheme } from '../theme/themeSettings';
import { isNativeApp } from './device';

export type RecordingCaptureMode = 'display' | 'pixelcopy' | 'canvas';

export interface RecordedMatchClip {
  blob: Blob;
  mimeType: string;
  fileExt: 'webm' | 'mp4';
  durationMs: number;
  sizeBytes: number;
  createdAt: number;
  filename: string;
  replayLogJson: string;
  captureMode?: RecordingCaptureMode;
}

export interface ScreenCaptureNativePlugin {
  isSupported(): Promise<{ supported: boolean }>;
  captureFrame(options?: {
    maxWidth?: number;
    quality?: number;
  }): Promise<{ dataUrl: string; width: number; height: number }>;
}

const ScreenCapture = registerPlugin<ScreenCaptureNativePlugin>('ScreenCapture');

export const RECORDER_FPS = 15;
export const RECORDER_PIXELCOPY_FPS = 10;
export const RECORDER_VIDEO_BITRATE = 700_000; // 700 kbps: crisp SVG-Canvas fallback
export const RECORDER_PIXELCOPY_BITRATE = 900_000; // 900 kbps: real Android PixelCopy capture
export const RECORDER_DISPLAY_BITRATE = 1_200_000; // 1.2 Mbps: real Desktop tab/window capture
export const RECORDER_MAX_DURATION_MS = 5 * 60 * 1000; // 5 min safety cap

const THEME_PALETTES: Record<
  ThemeId,
  {
    bg: string;
    card: string;
    border: string;
    lightTile: string;
    darkTile: string;
    lastFrom: string;
    lastTo: string;
    text: string;
    muted: string;
    accent: string;
  }
> = {
  slate: {
    bg: '#16181d',
    card: '#22262e',
    border: '#323844',
    lightTile: '#e8edf2',
    darkTile: '#5d7a9c',
    lastFrom: 'rgba(59, 130, 246, 0.34)',
    lastTo: 'rgba(59, 130, 246, 0.54)',
    text: '#f3f4f6',
    muted: '#9ca3af',
    accent: '#3b82f6',
  },
  neon: {
    bg: '#070913',
    card: '#0f1428',
    border: '#1e2948',
    lightTile: '#192445',
    darkTile: '#10172d',
    lastFrom: 'rgba(250, 204, 21, 0.25)',
    lastTo: 'rgba(34, 211, 238, 0.36)',
    text: '#f8fafc',
    muted: '#94a3b8',
    accent: '#22d3ee',
  },
  wood: {
    bg: '#171412',
    card: '#231f1b',
    border: '#3a322b',
    lightTile: '#f0d9b5',
    darkTile: '#b58863',
    lastFrom: 'rgba(245, 198, 68, 0.42)',
    lastTo: 'rgba(234, 179, 8, 0.62)',
    text: '#f5efe6',
    muted: '#b8aa99',
    accent: '#d97706',
  },
};

const ROLE_GLYPH: Record<PieceType, string> = {
  king: '♔',
  queen: '♕',
  rook: '♖',
  bishop: '♗',
  knight: '♘',
  pawn: '♙',
};

/* -------------------------------------------------------------------------- */
/* Real SVG -> HTMLImageElement Sprite Cache (Tier 2 Enhanced Canvas)         */
/* -------------------------------------------------------------------------- */

const readySpriteCache = new Map<string, HTMLImageElement>();
const loadingSpriteKeys = new Set<string>();

/**
 * Ensures the root `<svg>` element always has explicit numeric `width`, `height`,
 * and `xmlns="http://www.w3.org/2000/svg"` so `ctx.drawImage(img, ...)` renders
 * cleanly across Chromium, Firefox, Safari, and Android WebView without Tailwind CSS!
 */
export function normalizeSvgForCanvas(rawMarkup: string, widthPx: number, heightPx = widthPx): string {
  const trimmed = rawMarkup.trim();
  const svgTagMatch = trimmed.match(/^<svg\b([^>]*)>/i);
  if (!svgTagMatch) return trimmed;

  let attrs = svgTagMatch[1]
    .replace(/\s+(?:width|height)\s*=\s*(?:"[^"]*"|'[^']*')/gi, '')
    .trim();

  if (!/\bxmlns\s*=/i.test(attrs)) {
    attrs = `${attrs} xmlns="http://www.w3.org/2000/svg"`.trim();
  }

  const normalizedOpen = `<svg ${attrs} width="${Math.round(widthPx)}" height="${Math.round(heightPx)}">`;
  return normalizedOpen + trimmed.slice(svgTagMatch[0].length);
}

function getOrLoadSvgSprite(
  cacheKey: string,
  buildElement: () => React.ReactElement,
  widthPx = 128,
  heightPx = widthPx
): HTMLImageElement | null {
  const cached = readySpriteCache.get(cacheKey);
  if (cached) return cached;
  if (loadingSpriteKeys.has(cacheKey) || typeof Image === 'undefined') return null;

  loadingSpriteKeys.add(cacheKey);
  try {
    const rawSvg = renderToStaticMarkup(buildElement());
    const normalized = normalizeSvgForCanvas(rawSvg, widthPx, heightPx);
    const dataUrl = `data:image/svg+xml;charset=utf-8,${encodeURIComponent(normalized)}`;
    const img = new Image();
    img.onload = () => {
      readySpriteCache.set(cacheKey, img);
      loadingSpriteKeys.delete(cacheKey);
    };
    img.onerror = () => {
      loadingSpriteKeys.delete(cacheKey);
    };
    img.src = dataUrl;
  } catch {
    loadingSpriteKeys.delete(cacheKey);
  }
  return null;
}

function getPieceSprite(piece: Piece, isBossMode: boolean): HTMLImageElement | null {
  const unitId = resolvePieceUnitId(piece);
  const showCrown = isBossMode && isKingUnit(piece);
  const key = `piece:${unitId}:${piece.type}:${piece.team}:${piece.trickyPhase ?? ''}:${showCrown ? 'k' : ''}`;
  return getOrLoadSvgSprite(
    key,
    () =>
      React.createElement(CharacterIcon, {
        type: piece.type,
        unitId,
        trickyPhase: piece.trickyPhase,
        team: piece.team,
        showRaidCrown: showCrown,
      }),
    128,
    128
  );
}

function getBossSpriteImg(bossId: BossId, phase: 1 | 2): HTMLImageElement | null {
  const key = `boss:${bossId}:${phase}`;
  const isWall = bossId === 'wall_of_flesh';
  return getOrLoadSvgSprite(
    key,
    () => React.createElement(BossSprite, { bossId, phase, compact: false }),
    isWall ? 512 : 160,
    isWall ? 80 : 160
  );
}

function getObsidianSpriteImg(): HTMLImageElement | null {
  return getOrLoadSvgSprite('obsidian', () => React.createElement(ObsidianBlockIcon, {}), 96, 96);
}

function getRealityDebrisSpriteImg(): HTMLImageElement | null {
  return getOrLoadSvgSprite('reality_debris', () => React.createElement(RealityDebrisIcon, {}), 96, 96);
}

function getServantSpriteImg(): HTMLImageElement | null {
  return getOrLoadSvgSprite('servant', () => React.createElement(ServantIcon, {}), 96, 96);
}

function getBloodDropSpriteImg(): HTMLImageElement | null {
  return getOrLoadSvgSprite('blood_drop', () => React.createElement(BloodDropIcon, {}), 96, 96);
}

/* -------------------------------------------------------------------------- */
/* Helpers & Support Detection                                                */
/* -------------------------------------------------------------------------- */

export function formatBytes(bytes: number): string {
  if (!Number.isFinite(bytes) || bytes <= 0) return '0 КБ';
  if (bytes < 1024 * 1024) {
    return `${Math.max(1, Math.round(bytes / 1024))} КБ`;
  }
  return `${(bytes / (1024 * 1024)).toFixed(1)} МБ`;
}

export function formatRecordingClock(ms: number): string {
  const totalSec = Math.max(0, Math.floor(ms / 1000));
  const mins = Math.floor(totalSec / 60);
  const secs = totalSec % 60;
  return `${mins}:${secs.toString().padStart(2, '0')}`;
}

export function pickSupportedRecorderMimeType(): string {
  if (typeof MediaRecorder === 'undefined' || typeof MediaRecorder.isTypeSupported !== 'function') {
    return '';
  }
  const candidates = [
    'video/webm;codecs=vp8',
    'video/webm;codecs=vp9',
    'video/webm',
    'video/mp4;codecs=avc1.42E01E',
    'video/mp4',
  ];
  for (const mime of candidates) {
    try {
      if (MediaRecorder.isTypeSupported(mime)) return mime;
    } catch {
      // ignore
    }
  }
  return '';
}

export function isDisplayCaptureSupported(): boolean {
  if (isNativeApp()) return false;
  if (typeof navigator === 'undefined' || typeof MediaRecorder === 'undefined') return false;
  return typeof navigator.mediaDevices?.getDisplayMedia === 'function';
}

export function isCanvasRecordingSupported(): boolean {
  if (typeof document === 'undefined' || typeof MediaRecorder === 'undefined') return false;
  try {
    const canvas = document.createElement('canvas');
    return typeof canvas.captureStream === 'function';
  } catch {
    return false;
  }
}

export function isRecordingSupported(): boolean {
  return isCanvasRecordingSupported() || isDisplayCaptureSupported();
}

function shortUnitLabel(piece: Piece): string {
  const def = getPieceDef(piece);
  const name = def.name.replace(/\s*\([^)]*\)/g, '').trim();
  if (name.length <= 6) return name;
  return name.slice(0, 5) + '.';
}

function drawRoundedRect(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  r: number
): void {
  const radius = Math.min(r, w / 2, h / 2);
  ctx.beginPath();
  ctx.moveTo(x + radius, y);
  ctx.arcTo(x + w, y, x + w, y + h, radius);
  ctx.arcTo(x + w, y + h, x, y + h, radius);
  ctx.arcTo(x, y + h, x, y, radius);
  ctx.arcTo(x, y, x + w, y, radius);
  ctx.closePath();
}

function loadImageFromDataUrl(dataUrl: string): Promise<HTMLImageElement | null> {
  return new Promise((resolve) => {
    if (typeof Image === 'undefined') {
      resolve(null);
      return;
    }
    const img = new Image();
    img.onload = () => resolve(img);
    img.onerror = () => resolve(null);
    img.src = dataUrl;
  });
}

export interface StartRecorderOptions {
  preferCanvasOnly?: boolean;
}

/**
 * 3-Tier Real Match Video Recorder:
 * - Tier 1A (Desktop Web): Real tab/screen video via `navigator.mediaDevices.getDisplayMedia`.
 * - Tier 1B (Android APK): Real WebView capture via local Capacitor `ScreenCapture` (`PixelCopy` API 26+).
 * - Tier 2 (Universal Fallback): Enhanced 720×800 SVG-Canvas drawing REAL React SVG character portraits!
 */
export class MatchCanvasRecorder {
  private canvas: HTMLCanvasElement | null = null;
  private ctx: CanvasRenderingContext2D | null = null;
  private stream: MediaStream | null = null;
  private recorder: MediaRecorder | null = null;
  private chunks: Blob[] = [];
  private renderTimer: number | null = null;
  private pixelCopyLoopActive = false;
  private startedAt = 0;
  private latestState: GameState | null = null;
  private flipped = false;
  private captureMode: RecordingCaptureMode = 'canvas';
  private replaySnapshots: Array<{ turn: number; activeTeam: string; logTop: string; ts: number }> = [];
  private stopPromise: Promise<RecordedMatchClip | null> | null = null;
  private onAutoStop?: (clip: RecordedMatchClip | null) => void;
  private active = false;
  private starting = false;

  public isRecording(): boolean {
    return this.active;
  }

  public getCaptureMode(): RecordingCaptureMode {
    return this.captureMode;
  }

  public getElapsedMs(): number {
    if (!this.active || this.startedAt <= 0) return 0;
    return Math.max(0, Date.now() - this.startedAt);
  }

  public updateState(state: GameState, flipped = false): void {
    const prevLogId = this.latestState?.log[0]?.id;
    this.latestState = state;
    this.flipped = flipped;
    const nextLogTop = state.log[0];
    if (this.active && nextLogTop && nextLogTop.id !== prevLogId) {
      this.replaySnapshots.push({
        turn: state.turnNumber,
        activeTeam: state.activeTeam,
        logTop: nextLogTop.text,
        ts: Math.max(0, Date.now() - this.startedAt),
      });
      if (this.replaySnapshots.length > 160) {
        this.replaySnapshots.shift();
      }
    }
  }

  public async start(
    initialState: GameState,
    flipped = false,
    onAutoStop?: (clip: RecordedMatchClip | null) => void,
    options?: StartRecorderOptions
  ): Promise<boolean> {
    if (this.active) return true;
    if (this.starting) return false;
    if (!isRecordingSupported()) return false;

    this.starting = true;
    this.disposeInternal(false);
    this.latestState = initialState;
    this.flipped = flipped;
    this.onAutoStop = onAutoStop;
    this.chunks = [];
    this.replaySnapshots = [];

    try {
      if (!options?.preferCanvasOnly) {
        // Tier 1B: Android Capacitor APK -> real WebView capture via PixelCopy (API 26+)
        if (isNativeApp() && isCanvasRecordingSupported()) {
          const okPixelCopy = await this.tryStartPixelCopyCapture();
          if (okPixelCopy) return true;
        }

        // Tier 1A: Desktop Web -> real tab/window capture via getDisplayMedia
        if (!isNativeApp() && isDisplayCaptureSupported()) {
          const okDisplay = await this.tryStartDisplayCapture();
          if (okDisplay) return true;
        }
      }

      // Tier 2: Enhanced SVG-Canvas fallback (real SVG character portraits + zones + telegraphs!)
      return this.startEnhancedCanvasCapture();
    } finally {
      this.starting = false;
    }
  }

  private async tryStartDisplayCapture(): Promise<boolean> {
    try {
      const constraints: Record<string, unknown> = {
        video: { frameRate: { ideal: 24, max: 30 } },
        audio: false,
        preferCurrentTab: true,
        selfBrowserSurface: 'include',
      };
      const stream = await navigator.mediaDevices.getDisplayMedia(
        constraints as DisplayMediaStreamOptions
      );
      if (!stream || stream.getVideoTracks().length === 0) {
        return false;
      }

      const mimeType = pickSupportedRecorderMimeType();
      const recOpts: MediaRecorderOptions = { videoBitsPerSecond: RECORDER_DISPLAY_BITRATE };
      if (mimeType) recOpts.mimeType = mimeType;

      const recorder = new MediaRecorder(stream, recOpts);
      recorder.ondataavailable = (ev) => {
        if (ev.data && ev.data.size > 0) this.chunks.push(ev.data);
      };

      this.stream = stream;
      this.recorder = recorder;
      this.captureMode = 'display';
      this.startedAt = Date.now();
      this.active = true;

      // Auto-finalize cleanly if user clicks the browser's native "Stop sharing" banner
      const videoTrack = stream.getVideoTracks()[0];
      videoTrack?.addEventListener('ended', () => {
        if (this.active) {
          void this.stop().then((clip) => this.onAutoStop?.(clip));
        }
      });

      recorder.start(1000);
      this.renderTimer = window.setInterval(() => {
        if (!this.active) return;
        if (Date.now() - this.startedAt >= RECORDER_MAX_DURATION_MS) {
          void this.stop().then((clip) => this.onAutoStop?.(clip));
        }
      }, 1000);

      return true;
    } catch {
      // User cancelled share dialog or browser blocked display capture -> silently fall back to Tier 2
      this.disposeInternal(false);
      return false;
    }
  }

  private async tryStartPixelCopyCapture(): Promise<boolean> {
    try {
      const support = await ScreenCapture.isSupported();
      if (!support?.supported) return false;

      const firstFrame = await ScreenCapture.captureFrame({ maxWidth: 480, quality: 72 });
      if (!firstFrame?.dataUrl || firstFrame.width <= 0 || firstFrame.height <= 0) {
        return false;
      }

      const firstImg = await loadImageFromDataUrl(firstFrame.dataUrl);
      if (!firstImg) return false;

      const canvas = document.createElement('canvas');
      canvas.width = firstFrame.width;
      canvas.height = firstFrame.height;
      const ctx = canvas.getContext('2d');
      if (!ctx) return false;

      ctx.drawImage(firstImg, 0, 0, canvas.width, canvas.height);

      const stream = canvas.captureStream(RECORDER_PIXELCOPY_FPS);
      const mimeType = pickSupportedRecorderMimeType();
      const recOpts: MediaRecorderOptions = { videoBitsPerSecond: RECORDER_PIXELCOPY_BITRATE };
      if (mimeType) recOpts.mimeType = mimeType;

      const recorder = new MediaRecorder(stream, recOpts);
      recorder.ondataavailable = (ev) => {
        if (ev.data && ev.data.size > 0) this.chunks.push(ev.data);
      };

      this.canvas = canvas;
      this.ctx = ctx;
      this.stream = stream;
      this.recorder = recorder;
      this.captureMode = 'pixelcopy';
      this.startedAt = Date.now();
      this.active = true;
      this.pixelCopyLoopActive = true;

      recorder.start(1000);
      void this.runPixelCopyLoop();
      return true;
    } catch {
      this.disposeInternal(false);
      return false;
    }
  }

  private async runPixelCopyLoop(): Promise<void> {
    const frameIntervalMs = Math.round(1000 / RECORDER_PIXELCOPY_FPS);
    let consecutiveErrors = 0;

    while (this.active && this.pixelCopyLoopActive) {
      const loopStart = Date.now();
      if (loopStart - this.startedAt >= RECORDER_MAX_DURATION_MS) {
        void this.stop().then((clip) => this.onAutoStop?.(clip));
        return;
      }

      try {
        const frame = await ScreenCapture.captureFrame({ maxWidth: 480, quality: 72 });
        if (!this.active || !this.pixelCopyLoopActive) return;

        if (frame?.dataUrl && this.ctx && this.canvas) {
          const img = await loadImageFromDataUrl(frame.dataUrl);
          if (img && this.active && this.ctx && this.canvas) {
            this.ctx.drawImage(img, 0, 0, this.canvas.width, this.canvas.height);
            consecutiveErrors = 0;
          }
        }
      } catch {
        consecutiveErrors += 1;
        if (consecutiveErrors >= 5) {
          // Stop cleanly on repeated native failures
          void this.stop().then((clip) => this.onAutoStop?.(clip));
          return;
        }
      }

      const elapsed = Date.now() - loopStart;
      const waitMs = Math.max(16, frameIntervalMs - elapsed);
      await new Promise<void>((resolve) => window.setTimeout(resolve, waitMs));
    }
  }

  private startEnhancedCanvasCapture(): boolean {
    if (!isCanvasRecordingSupported()) return false;

    const canvas = document.createElement('canvas');
    canvas.width = 720;
    canvas.height = 800;
    const ctx = canvas.getContext('2d');
    if (!ctx) return false;

    this.canvas = canvas;
    this.ctx = ctx;
    this.captureMode = 'canvas';
    this.startedAt = Date.now();
    this.active = true;

    // Kick off sprite preloading + draw frame 0
    this.drawFrame();

    try {
      const stream = canvas.captureStream(RECORDER_FPS);
      const mimeType = pickSupportedRecorderMimeType();
      const options: MediaRecorderOptions = {
        videoBitsPerSecond: RECORDER_VIDEO_BITRATE,
      };
      if (mimeType) {
        options.mimeType = mimeType;
      }
      const recorder = new MediaRecorder(stream, options);
      recorder.ondataavailable = (ev) => {
        if (ev.data && ev.data.size > 0) {
          this.chunks.push(ev.data);
        }
      };

      this.stream = stream;
      this.recorder = recorder;
      recorder.start(1000);

      this.renderTimer = window.setInterval(() => {
        if (!this.active) return;
        this.drawFrame();
        if (Date.now() - this.startedAt >= RECORDER_MAX_DURATION_MS) {
          void this.stop().then((clip) => {
            this.onAutoStop?.(clip);
          });
        }
      }, Math.round(1000 / RECORDER_FPS));

      return true;
    } catch {
      this.disposeInternal(true);
      return false;
    }
  }

  public stop(): Promise<RecordedMatchClip | null> {
    if (this.stopPromise) return this.stopPromise;
    if (!this.active || !this.recorder) {
      this.disposeInternal(true);
      return Promise.resolve(null);
    }

    if (this.captureMode === 'canvas') {
      this.drawFrame();
    }
    this.active = false;
    this.pixelCopyLoopActive = false;
    if (this.renderTimer !== null) {
      window.clearInterval(this.renderTimer);
      this.renderTimer = null;
    }

    const recorder = this.recorder;
    const captureMode = this.captureMode;
    const durationMs = Math.max(0, Date.now() - this.startedAt);
    const replayLogJson = JSON.stringify(
      {
        version: APP_VERSION,
        captureMode,
        mode: this.latestState?.mode ?? 'unknown',
        boardSize: this.latestState?.boardSize ?? 8,
        factions: this.latestState?.factions,
        modifiers: this.latestState?.modifiers,
        turns: this.latestState?.turnNumber ?? 1,
        winner: this.latestState?.winner ?? null,
        events: this.replaySnapshots,
      },
      null,
      2
    );

    this.stopPromise = new Promise<RecordedMatchClip | null>((resolve) => {
      const finalize = () => {
        const mimeType = recorder.mimeType || 'video/webm';
        const blob = new Blob(this.chunks, { type: mimeType });
        const fileExt: 'webm' | 'mp4' = mimeType.includes('mp4') ? 'mp4' : 'webm';
        const stamp = new Date().toISOString().replace(/[:.]/g, '-').slice(0, 19);
        const clip: RecordedMatchClip | null =
          blob.size > 0
            ? {
                blob,
                mimeType,
                fileExt,
                durationMs,
                sizeBytes: blob.size,
                createdAt: Date.now(),
                filename: `board-breakers-${stamp}.${fileExt}`,
                replayLogJson,
                captureMode,
              }
            : null;
        this.disposeInternal(true);
        resolve(clip);
      };

      if (recorder.state === 'inactive') {
        finalize();
        return;
      }

      recorder.onstop = finalize;
      recorder.onerror = () => {
        this.disposeInternal(true);
        resolve(null);
      };
      try {
        recorder.stop();
      } catch {
        finalize();
      }
    });

    return this.stopPromise;
  }

  public dispose(): void {
    this.disposeInternal(true);
  }

  private disposeInternal(resetStopPromise: boolean): void {
    this.active = false;
    this.pixelCopyLoopActive = false;
    if (this.renderTimer !== null) {
      window.clearInterval(this.renderTimer);
      this.renderTimer = null;
    }
    if (this.recorder && this.recorder.state !== 'inactive') {
      try {
        this.recorder.ondataavailable = null;
        this.recorder.onstop = null;
        this.recorder.stop();
      } catch {
        // ignore
      }
    }
    if (this.stream) {
      for (const track of this.stream.getTracks()) {
        try {
          track.stop();
        } catch {
          // ignore
        }
      }
      this.stream = null;
    }
    this.recorder = null;
    this.canvas = null;
    this.ctx = null;
    this.chunks = [];
    if (resetStopPromise) {
      this.stopPromise = null;
    }
  }

  private drawFrame(): void {
    const ctx = this.ctx;
    const canvas = this.canvas;
    const state = this.latestState;
    if (!ctx || !canvas || !state) return;

    const palette = THEME_PALETTES[getActiveTheme()] ?? THEME_PALETTES.slate;
    const W = canvas.width;
    const H = canvas.height;
    const boardSize = getBoardSize(state);
    const isBossMode = state.mode === 'boss_raid';

    // Background
    ctx.fillStyle = palette.bg;
    ctx.fillRect(0, 0, W, H);

    // Top HUD bar
    ctx.fillStyle = palette.card;
    drawRoundedRect(ctx, 18, 14, W - 36, 48, 12);
    ctx.fill();
    ctx.strokeStyle = palette.border;
    ctx.lineWidth = 1.5;
    ctx.stroke();

    // REC dot & timer
    const elapsed = formatRecordingClock(this.getElapsedMs());
    ctx.fillStyle = '#ef4444';
    ctx.beginPath();
    ctx.arc(38, 38, 6, 0, Math.PI * 2);
    ctx.fill();

    ctx.fillStyle = '#fca5a5';
    ctx.font = 'bold 14px system-ui, sans-serif';
    ctx.textAlign = 'left';
    ctx.textBaseline = 'middle';
    ctx.fillText(`REC ${elapsed}`, 52, 38);

    // Turn & Team status
    const turnStr = isBossMode
      ? `Босс-рейд • Ход ${state.turnNumber} • ОД ${state.actionPoints}/${state.maxActionPoints}`
      : `Ход ${state.turnNumber} • ${state.activeTeam === 'white' ? 'Белые' : 'Чёрные'}`;
    ctx.fillStyle = palette.text;
    ctx.font = 'bold 15px system-ui, sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText(turnStr, W / 2 + 10, 38);

    // Active modifiers pill on right
    const mods: string[] = [];
    if (state.modifiers.twoLives) mods.push('♥2');
    if (state.modifiers.madnessRules) mods.push('🩸');
    if (state.modifiers.corpsesEnabled) mods.push('💀');
    if (state.modifiers.randomEvents !== 'off') mods.push(`⚡${state.turnsUntilNextEvent}х`);
    ctx.fillStyle = palette.muted;
    ctx.font = 'bold 13px system-ui, sans-serif';
    ctx.textAlign = 'right';
    ctx.fillText(mods.length > 0 ? mods.join(' ') : `${boardSize}×${boardSize}`, W - 32, 38);

    // Board area
    const boardPadLeft = 36;
    const boardTop = 76;
    const boardPx = 648;
    const cell = boardPx / boardSize;

    ctx.save();
    drawRoundedRect(ctx, boardPadLeft - 2, boardTop - 2, boardPx + 4, boardPx + 4, 12);
    ctx.fillStyle = palette.border;
    ctx.fill();
    ctx.restore();

    const toVisual = (row: number, col: number) => ({
      vRow: this.flipped ? boardSize - 1 - row : row,
      vCol: this.flipped ? boardSize - 1 - col : col,
    });

    // 1. Tiles & last-move highlight
    for (let r = 0; r < boardSize; r++) {
      for (let c = 0; c < boardSize; c++) {
        const { vRow, vCol } = toVisual(r, c);
        const x = boardPadLeft + vCol * cell;
        const y = boardTop + vRow * cell;
        ctx.fillStyle = (r + c) % 2 === 1 ? palette.darkTile : palette.lightTile;
        ctx.fillRect(x, y, cell, cell);

        if (state.lastMove && samePos(state.lastMove.from, { row: r, col: c })) {
          ctx.fillStyle = palette.lastFrom;
          ctx.fillRect(x, y, cell, cell);
        } else if (state.lastMove && samePos(state.lastMove.to, { row: r, col: c })) {
          ctx.fillStyle = palette.lastTo;
          ctx.fillRect(x, y, cell, cell);
        }
      }
    }

    // Coordinates
    const files = getFileLabels(boardSize);
    const ranks = getRankLabels(boardSize);
    ctx.fillStyle = palette.muted;
    ctx.font = 'bold 11px monospace';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    for (let i = 0; i < boardSize; i++) {
      const fileIdx = this.flipped ? boardSize - 1 - i : i;
      const rankIdx = this.flipped ? boardSize - 1 - i : i;
      ctx.fillText(files[fileIdx] ?? '', boardPadLeft + i * cell + cell / 2, boardTop + boardPx + 14);
      ctx.fillText(ranks[rankIdx] ?? '', boardPadLeft - 14, boardTop + i * cell + cell / 2);
    }

    // 2. Boss Telegraphs
    if (state.boss) {
      for (const tg of state.boss.telegraphs) {
        ctx.fillStyle = 'rgba(239, 68, 68, 0.38)';
        for (const pos of tg.cells) {
          const { vRow, vCol } = toVisual(pos.row, pos.col);
          ctx.fillRect(boardPadLeft + vCol * cell, boardTop + vRow * cell, cell, cell);
        }
      }
    }

    // 3. Board Zones
    const zoneVisual: Record<string, { bg: string; icon: string }> = {
      hellfire: { bg: 'rgba(249, 115, 22, 0.42)', icon: '🔥' },
      fire_active: { bg: 'rgba(239, 68, 68, 0.48)', icon: '🔥' },
      fire_telegraph: { bg: 'rgba(239, 68, 68, 0.34)', icon: '⚠' },
      blood: { bg: 'rgba(185, 28, 28, 0.42)', icon: '🩸' },
      web: { bg: 'rgba(203, 213, 225, 0.36)', icon: '🕸' },
      mine: { bg: 'rgba(239, 68, 68, 0.34)', icon: '💣' },
      portal: { bg: 'rgba(139, 92, 246, 0.42)', icon: '🌀' },
      gift: { bg: 'rgba(245, 158, 11, 0.38)', icon: '🎁' },
      black_hole: { bg: 'rgba(88, 28, 135, 0.55)', icon: '🕳' },
      turret_crate: { bg: 'rgba(217, 119, 6, 0.38)', icon: '📦' },
      sniper_sight: { bg: 'rgba(239, 68, 68, 0.30)', icon: '🎯' },
      scorched_lava: { bg: 'rgba(234, 88, 12, 0.55)', icon: '🌋' },
      electrified_tile: { bg: 'rgba(14, 165, 233, 0.42)', icon: '⚡' },
    };
    const bloodImg = getBloodDropSpriteImg();
    const isCellOccupied = (row: number, col: number): boolean =>
      state.pieces.some((p) => p.pos.row === row && p.pos.col === col) ||
      state.obstacles.some((o) => o.pos.row === row && o.pos.col === col) ||
      state.minions.some((m) => m.pos.row === row && m.pos.col === col) ||
      (state.neutrals ?? []).some((n) => n.pos.row === row && n.pos.col === col);

    for (const z of state.zones ?? []) {
      const zv = zoneVisual[z.kind];
      if (!zv) continue;
      const { vRow, vCol } = toVisual(z.pos.row, z.pos.col);
      const x = boardPadLeft + vCol * cell;
      const y = boardTop + vRow * cell;
      if (z.kind === 'blood') {
        const occupied = isCellOccupied(z.pos.row, z.pos.col);
        ctx.fillStyle = occupied ? 'rgba(190, 18, 60, 0.44)' : 'rgba(220, 38, 38, 0.48)';
        ctx.fillRect(x, y, cell, cell);
        ctx.strokeStyle = 'rgba(244, 63, 94, 0.9)';
        ctx.lineWidth = 2;
        ctx.strokeRect(x + 1, y + 1, cell - 2, cell - 2);
        if (!occupied) {
          if (bloodImg) {
            const bsz = cell * 0.64;
            ctx.drawImage(bloodImg, x + (cell - bsz) / 2, y + (cell - bsz) / 2, bsz, bsz);
          } else {
            ctx.font = `${Math.max(12, Math.round(cell * 0.42))}px system-ui, sans-serif`;
            ctx.textAlign = 'center';
            ctx.textBaseline = 'middle';
            ctx.fillText('🩸', x + cell / 2, y + cell / 2);
          }
          // Remaining turns badge in bottom-right
          const bw = Math.max(18, cell * 0.32);
          const bh = Math.max(12, cell * 0.2);
          ctx.fillStyle = 'rgba(76, 5, 25, 0.94)';
          drawRoundedRect(ctx, x + cell - bw - 2, y + cell - bh - 2, bw, bh, 4);
          ctx.fill();
          ctx.strokeStyle = '#fb7185';
          ctx.lineWidth = 1;
          ctx.stroke();
          ctx.fillStyle = '#ffe4e6';
          ctx.font = `bold ${Math.max(8, Math.round(cell * 0.14))}px system-ui, sans-serif`;
          ctx.textAlign = 'center';
          ctx.textBaseline = 'middle';
          ctx.fillText(`${z.turnsRemaining}х`, x + cell - bw / 2 - 2, y + cell - bh / 2 - 2);
        }
        continue;
      }
      ctx.fillStyle = zv.bg;
      ctx.fillRect(x, y, cell, cell);
      ctx.font = `${Math.max(12, Math.round(cell * 0.34))}px system-ui, sans-serif`;
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText(zv.icon, x + cell / 2, y + cell / 2);
    }

    // 4. Obstacles (Real Obsidian SVG / Reality Debris / Styled Turret)
    const obsidianImg = getObsidianSpriteImg();
    const realityDebrisImg = getRealityDebrisSpriteImg();
    for (const obs of state.obstacles) {
      const { vRow, vCol } = toVisual(obs.pos.row, obs.pos.col);
      const x = boardPadLeft + vCol * cell + cell * 0.08;
      const y = boardTop + vRow * cell + cell * 0.08;
      const sz = cell * 0.84;
      if (obs.kind === 'reality_debris' && realityDebrisImg) {
        ctx.drawImage(realityDebrisImg, x, y, sz, sz);
      } else if (obs.kind !== 'turret' && obs.kind !== 'reality_debris' && obsidianImg) {
        ctx.drawImage(obsidianImg, x, y, sz, sz);
      } else {
        ctx.fillStyle =
          obs.kind === 'turret'
            ? '#1e293b'
            : obs.kind === 'reality_debris'
              ? '#4c0519'
              : '#3b0764';
        drawRoundedRect(ctx, x, y, sz, sz, 8);
        ctx.fill();
        ctx.strokeStyle =
          obs.kind === 'turret'
            ? obs.owner === 'white'
              ? '#60a5fa'
              : '#fb7185'
            : obs.kind === 'reality_debris'
              ? '#f43f5e'
              : '#a855f7';
        ctx.lineWidth = 2.5;
        ctx.stroke();
        ctx.fillStyle = '#ffffff';
        ctx.font = `bold ${Math.max(11, Math.round(cell * 0.32))}px system-ui, sans-serif`;
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.fillText(obs.kind === 'turret' ? 'Т' : obs.kind === 'reality_debris' ? '◈' : '⬛', x + sz / 2, y + sz / 2);
      }
    }

    // 5. Boss multi-tile block (with REAL BossSprite SVG!)
    if (state.boss) {
      const b = state.boss;
      const x = boardPadLeft + b.pos.col * cell + 3;
      const y = boardTop + b.pos.row * cell + 3;
      const bw = b.width * cell - 6;
      const bh = b.height * cell - 6;
      const bossImg = getBossSpriteImg(b.id, b.phase);
      if (bossImg) {
        ctx.drawImage(bossImg, x, y, bw, bh);
      } else {
        ctx.fillStyle = b.phase === 2 ? '#7f1d1d' : '#4c0519';
        drawRoundedRect(ctx, x, y, bw, bh, 12);
        ctx.fill();
        ctx.strokeStyle = '#fb7185';
        ctx.lineWidth = 3;
        ctx.stroke();
      }
      // Crisp HP / dodge badge bar at bottom of boss sprite
      const badgeW = Math.min(bw - 8, 170);
      const badgeX = x + (bw - badgeW) / 2;
      const badgeY = y + bh - 20;
      ctx.fillStyle = 'rgba(2, 6, 23, 0.86)';
      drawRoundedRect(ctx, badgeX, badgeY, badgeW, 18, 6);
      ctx.fill();
      ctx.fillStyle = '#fff1f2';
      ctx.font = 'bold 11px system-ui, sans-serif';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      const hpText =
        b.id === 'sans' ? `${b.name} (${b.dodgeCharges} ув.)` : `${b.name} (${b.hp}/${b.maxHp})`;
      ctx.fillText(hpText, badgeX + badgeW / 2, badgeY + 9);
    }

    // 6. Minions (with REAL ServantIcon SVG!)
    const servantImg = getServantSpriteImg();
    for (const m of state.minions) {
      const { vRow, vCol } = toVisual(m.pos.row, m.pos.col);
      const x = boardPadLeft + vCol * cell + cell * 0.08;
      const y = boardTop + vRow * cell + cell * 0.08;
      const sz = cell * 0.84;
      if (servantImg) {
        ctx.drawImage(servantImg, x, y, sz, sz);
      } else {
        ctx.fillStyle = '#9f1239';
        ctx.beginPath();
        ctx.arc(x + sz / 2, y + sz / 2, sz * 0.44, 0, Math.PI * 2);
        ctx.fill();
      }
      // HP bar
      const barW = sz * 0.8;
      const barX = x + (sz - barW) / 2;
      const barY = y + sz - 5;
      ctx.fillStyle = '#09090b';
      ctx.fillRect(barX, barY, barW, 4);
      ctx.fillStyle = '#f43f5e';
      ctx.fillRect(barX, barY, barW * Math.max(0, m.hp / m.maxHp), 4);
    }

    // 7. Neutrals (Corpse / Chicken)
    for (const n of state.neutrals ?? []) {
      const { vRow, vCol } = toVisual(n.pos.row, n.pos.col);
      const cx = boardPadLeft + vCol * cell + cell / 2;
      const cy = boardTop + vRow * cell + cell / 2;
      ctx.fillStyle = n.kind === 'corpse' ? '#292524' : '#78350f';
      ctx.beginPath();
      ctx.arc(cx, cy, cell * 0.38, 0, Math.PI * 2);
      ctx.fill();
      ctx.strokeStyle = n.tamedThisTurn ? '#34d399' : '#f59e0b';
      ctx.lineWidth = 2.5;
      ctx.stroke();
      ctx.fillStyle = '#fde68a';
      ctx.font = `bold ${Math.max(11, Math.round(cell * 0.30))}px system-ui, sans-serif`;
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText(n.kind === 'corpse' ? '💀' : '🐔', cx, cy - 2);
      ctx.font = `bold ${Math.max(8, Math.round(cell * 0.16))}px monospace`;
      ctx.fillText(`${n.turnsRemaining}х`, cx, cy + cell * 0.24);
    }

    // 8. Playable Pieces (with REAL rasterized CharacterIcon SVG portraits!)
    for (const piece of state.pieces) {
      const { vRow, vCol } = toVisual(piece.pos.row, piece.pos.col);
      const cx = boardPadLeft + vCol * cell + cell / 2;
      const cy = boardTop + vRow * cell + cell / 2;
      const spriteSize = cell * 0.86;
      const spriteImg = getPieceSprite(piece, isBossMode);

      if (spriteImg) {
        ctx.save();
        if (piece.disguisedTurns && piece.disguisedTurns > 0) {
          ctx.globalAlpha = 0.72;
        }
        ctx.drawImage(spriteImg, cx - spriteSize / 2, cy - spriteSize / 2, spriteSize, spriteSize);
        ctx.restore();

        // Active aura ring (Sandevistan / Holiday / Rage)
        if (piece.sandevistanActive || piece.furyActive || (piece.extraMovesLeft ?? 0) > 0) {
          ctx.strokeStyle = piece.sandevistanActive
            ? '#a3e635'
            : piece.extraMoveSource === 'event_holiday'
              ? '#fbbf24'
              : '#fb7185';
          ctx.lineWidth = 3;
          ctx.beginPath();
          ctx.arc(cx, cy, spriteSize * 0.48, 0, Math.PI * 2);
          ctx.stroke();
        }
      } else {
        // Instant fallback while SVG Image finishes decoding on frame 0
        const r = cell * 0.39;
        ctx.fillStyle = piece.team === 'white' ? '#1e293b' : '#18181b';
        ctx.beginPath();
        ctx.arc(cx, cy, r, 0, Math.PI * 2);
        ctx.fill();
        ctx.strokeStyle = piece.team === 'white' ? '#38bdf8' : '#f43f5e';
        ctx.lineWidth = piece.type === 'king' ? 3.5 : 2.5;
        ctx.stroke();

        ctx.fillStyle = piece.team === 'white' ? '#e0f2fe' : '#ffe4e6';
        ctx.font = `bold ${Math.max(12, Math.round(cell * 0.34))}px system-ui, sans-serif`;
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.fillText(ROLE_GLYPH[piece.type] ?? '●', cx, cy - cell * 0.08);
        ctx.fillStyle = '#cbd5e1';
        ctx.font = `bold ${Math.max(8, Math.round(cell * 0.15))}px system-ui, sans-serif`;
        ctx.fillText(shortUnitLabel(piece), cx, cy + cell * 0.2);
      }

      // Boss Raid Hero HP bar
      if (isBossMode && piece.maxHp > 0) {
        const barW = cell * 0.74;
        const barX = cx - barW / 2;
        const barY = cy + cell * 0.38;
        const ratio = Math.max(0, Math.min(1, piece.hp / piece.maxHp));
        ctx.fillStyle = '#09090b';
        ctx.fillRect(barX, barY, barW, 4);
        ctx.fillStyle = ratio > 0.5 ? '#34d399' : ratio > 0.25 ? '#fbbf24' : '#f43f5e';
        ctx.fillRect(barX, barY, barW * ratio, 4);
      }

      // 2-Lives hearts
      if (!isBossMode && piece.maxLives && piece.maxLives > 1) {
        ctx.fillStyle = '#fb7185';
        ctx.font = `bold ${Math.max(8, Math.round(cell * 0.15))}px system-ui, sans-serif`;
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.fillText('♥'.repeat(piece.lives ?? 0), cx, cy + cell * 0.4);
      }

      // Frozen / stunned ring
      if (piece.frozenTurns > 0 || (piece.stunnedTurns ?? 0) > 0) {
        ctx.strokeStyle = '#38bdf8';
        ctx.lineWidth = 2.5;
        ctx.beginPath();
        ctx.arc(cx, cy, cell * 0.42, 0, Math.PI * 2);
        ctx.stroke();
      }
    }

    // 8B. Occupied Blood Cell Corner Badges (deduplicated per cell, drawn ABOVE pieces)
    const occupiedBloodByCell = new Map<string, (typeof state.zones)[number]>();
    for (const z of state.zones ?? []) {
      if (z.kind !== 'blood' || !isCellOccupied(z.pos.row, z.pos.col)) continue;
      const key = `${z.pos.row},${z.pos.col}`;
      const prev = occupiedBloodByCell.get(key);
      if (!prev || z.turnsRemaining > prev.turnsRemaining) {
        occupiedBloodByCell.set(key, z);
      }
    }
    for (const z of occupiedBloodByCell.values()) {
      const { vRow, vCol } = toVisual(z.pos.row, z.pos.col);
      const x = boardPadLeft + vCol * cell;
      const y = boardTop + vRow * cell;
      const isDenseBoard = boardSize >= 10;
      const pillW = isDenseBoard ? Math.max(14, cell * 0.28) : Math.max(26, cell * 0.42);
      const pillH = Math.max(13, cell * 0.22);
      const px = x + cell - pillW - 2;
      const py = y + cell - pillH - 2;

      ctx.fillStyle = 'rgba(76, 5, 25, 0.96)';
      drawRoundedRect(ctx, px, py, pillW, pillH, pillH / 2);
      ctx.fill();
      ctx.strokeStyle = '#fb7185';
      ctx.lineWidth = 1.2;
      ctx.stroke();

      const iconSz = pillH * 0.78;
      if (bloodImg) {
        ctx.drawImage(
          bloodImg,
          isDenseBoard ? px + (pillW - iconSz) / 2 : px + 3,
          py + (pillH - iconSz) / 2,
          iconSz,
          iconSz
        );
      }
      if (!isDenseBoard) {
        ctx.fillStyle = '#ffe4e6';
        ctx.font = `bold ${Math.max(8, Math.round(cell * 0.13))}px system-ui, sans-serif`;
        ctx.textAlign = 'right';
        ctx.textBaseline = 'middle';
        ctx.fillText(`${z.turnsRemaining}х`, px + pillW - 3, py + pillH / 2);
      }
    }

    // Bottom ticker: latest combat log entry
    ctx.fillStyle = palette.card;
    drawRoundedRect(ctx, 18, H - 52, W - 36, 38, 10);
    ctx.fill();
    ctx.strokeStyle = palette.border;
    ctx.lineWidth = 1.5;
    ctx.stroke();

    const latestLog = state.log[0]?.text ?? `Board Breakers v${APP_VERSION}`;
    ctx.fillStyle = palette.text;
    ctx.font = '600 12.5px system-ui, sans-serif';
    ctx.textAlign = 'left';
    ctx.textBaseline = 'middle';
    const clipped = latestLog.length > 78 ? `${latestLog.slice(0, 77)}…` : latestLog;
    ctx.fillText(clipped, 32, H - 33);
  }
}

export function downloadRecordedClip(clip: RecordedMatchClip): boolean {
  if (typeof document === 'undefined' || typeof URL === 'undefined') return false;
  try {
    const url = URL.createObjectURL(clip.blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = clip.filename;
    a.style.display = 'none';
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    window.setTimeout(() => URL.revokeObjectURL(url), 4000);
    return true;
  } catch {
    return false;
  }
}

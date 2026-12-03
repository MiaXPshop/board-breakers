import { getBoardSize, getFileLabels, getRankLabels, samePos } from '../engine/board';
import { getPieceDef } from '../engine/characters';
import { GameState, Piece, PieceType } from '../engine/types';
import { ThemeId, getActiveTheme } from '../theme/themeSettings';

export interface RecordedMatchClip {
  blob: Blob;
  mimeType: string;
  fileExt: 'webm' | 'mp4';
  durationMs: number;
  sizeBytes: number;
  createdAt: number;
  filename: string;
  replayLogJson: string;
}

export const RECORDER_FPS = 15;
export const RECORDER_VIDEO_BITRATE = 700_000; // 700 kbps: crisp board video & light Telegram upload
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

export function isCanvasRecordingSupported(): boolean {
  if (typeof document === 'undefined' || typeof MediaRecorder === 'undefined') return false;
  try {
    const canvas = document.createElement('canvas');
    return typeof canvas.captureStream === 'function';
  } catch {
    return false;
  }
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

/**
 * Universal Match Canvas Recorder:
 * Renders live GameState onto an offscreen 720×800 canvas and encodes it via
 * `canvas.captureStream(15)` + `MediaRecorder` (works on Desktop AND Android APK WebView!).
 */
export class MatchCanvasRecorder {
  private canvas: HTMLCanvasElement | null = null;
  private ctx: CanvasRenderingContext2D | null = null;
  private stream: MediaStream | null = null;
  private recorder: MediaRecorder | null = null;
  private chunks: Blob[] = [];
  private renderTimer: number | null = null;
  private startedAt = 0;
  private latestState: GameState | null = null;
  private flipped = false;
  private replaySnapshots: Array<{ turn: number; activeTeam: string; logTop: string; ts: number }> = [];
  private stopPromise: Promise<RecordedMatchClip | null> | null = null;
  private onAutoStop?: (clip: RecordedMatchClip | null) => void;
  private active = false;

  public isRecording(): boolean {
    return this.active;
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

  public start(
    initialState: GameState,
    flipped = false,
    onAutoStop?: (clip: RecordedMatchClip | null) => void
  ): boolean {
    if (this.active) return true;
    if (!isCanvasRecordingSupported()) return false;

    this.disposeInternal(false);
    this.latestState = initialState;
    this.flipped = flipped;
    this.onAutoStop = onAutoStop;
    this.chunks = [];
    this.replaySnapshots = [];

    const canvas = document.createElement('canvas');
    canvas.width = 720;
    canvas.height = 800;
    const ctx = canvas.getContext('2d');
    if (!ctx) return false;

    this.canvas = canvas;
    this.ctx = ctx;
    this.startedAt = Date.now();
    this.active = true;

    // Draw initial frame before starting captureStream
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

    // Draw one final crisp frame before stopping
    this.drawFrame();
    this.active = false;
    if (this.renderTimer !== null) {
      window.clearInterval(this.renderTimer);
      this.renderTimer = null;
    }

    const recorder = this.recorder;
    const durationMs = Math.max(0, Date.now() - this.startedAt);
    const replayLogJson = JSON.stringify(
      {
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
    const turnStr =
      state.mode === 'boss_raid'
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

    // 3. Board Zones (Fire, Blood, Web, Mine, Portal, Gift, Black Hole, Turret Crate, Sniper Sight)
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
    };
    for (const z of state.zones ?? []) {
      const zv = zoneVisual[z.kind];
      if (!zv) continue;
      const { vRow, vCol } = toVisual(z.pos.row, z.pos.col);
      const x = boardPadLeft + vCol * cell;
      const y = boardTop + vRow * cell;
      ctx.fillStyle = zv.bg;
      ctx.fillRect(x, y, cell, cell);
      ctx.font = `${Math.max(12, Math.round(cell * 0.34))}px system-ui, sans-serif`;
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText(zv.icon, x + cell / 2, y + cell / 2);
    }

    // 4. Obstacles (Obsidian / Turrets)
    for (const obs of state.obstacles) {
      const { vRow, vCol } = toVisual(obs.pos.row, obs.pos.col);
      const x = boardPadLeft + vCol * cell + cell * 0.12;
      const y = boardTop + vRow * cell + cell * 0.12;
      const sz = cell * 0.76;
      ctx.fillStyle = obs.kind === 'turret' ? '#92400e' : '#3b0764';
      drawRoundedRect(ctx, x, y, sz, sz, 8);
      ctx.fill();
      ctx.strokeStyle = obs.kind === 'turret' ? '#fbbf24' : '#a855f7';
      ctx.lineWidth = 2;
      ctx.stroke();
      ctx.fillStyle = '#ffffff';
      ctx.font = `bold ${Math.max(11, Math.round(cell * 0.32))}px system-ui, sans-serif`;
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText(obs.kind === 'turret' ? '⚙' : '⬛', x + sz / 2, y + sz / 2);
    }

    // 5. Boss multi-tile block
    if (state.boss) {
      const b = state.boss;
      const x = boardPadLeft + b.pos.col * cell + 4;
      const y = boardTop + b.pos.row * cell + 4;
      const bw = b.width * cell - 8;
      const bh = b.height * cell - 8;
      ctx.fillStyle = b.phase === 2 ? '#7f1d1d' : '#4c0519';
      drawRoundedRect(ctx, x, y, bw, bh, 12);
      ctx.fill();
      ctx.strokeStyle = '#fb7185';
      ctx.lineWidth = 3;
      ctx.stroke();
      ctx.fillStyle = '#fff1f2';
      ctx.font = 'bold 16px system-ui, sans-serif';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      const hpText =
        b.id === 'sans' ? `${b.name} (${b.dodgeCharges} ув.)` : `${b.name} (${b.hp}/${b.maxHp})`;
      ctx.fillText(hpText, x + bw / 2, y + bh / 2);
    }

    // 6. Minions
    for (const m of state.minions) {
      const { vRow, vCol } = toVisual(m.pos.row, m.pos.col);
      const cx = boardPadLeft + vCol * cell + cell / 2;
      const cy = boardTop + vRow * cell + cell / 2;
      ctx.fillStyle = '#9f1239';
      ctx.beginPath();
      ctx.arc(cx, cy, cell * 0.36, 0, Math.PI * 2);
      ctx.fill();
      ctx.strokeStyle = '#fda4af';
      ctx.lineWidth = 2;
      ctx.stroke();
      ctx.fillStyle = '#ffffff';
      ctx.font = `bold ${Math.max(10, Math.round(cell * 0.24))}px system-ui, sans-serif`;
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText(`👁 ${m.hp}`, cx, cy);
    }

    // 7. Neutrals (Corpse / Chicken)
    for (const n of state.neutrals ?? []) {
      const { vRow, vCol } = toVisual(n.pos.row, n.pos.col);
      const cx = boardPadLeft + vCol * cell + cell / 2;
      const cy = boardTop + vRow * cell + cell / 2;
      ctx.fillStyle = n.kind === 'corpse' ? '#292524' : '#78350f';
      ctx.beginPath();
      ctx.arc(cx, cy, cell * 0.36, 0, Math.PI * 2);
      ctx.fill();
      ctx.strokeStyle = '#f59e0b';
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

    // 8. Playable Pieces
    for (const piece of state.pieces) {
      const { vRow, vCol } = toVisual(piece.pos.row, piece.pos.col);
      const cx = boardPadLeft + vCol * cell + cell / 2;
      const cy = boardTop + vRow * cell + cell / 2;
      const r = cell * 0.39;

      ctx.fillStyle = piece.team === 'white' ? '#1e293b' : '#18181b';
      ctx.beginPath();
      ctx.arc(cx, cy, r, 0, Math.PI * 2);
      ctx.fill();

      ctx.strokeStyle = piece.sandevistanActive
        ? '#a3e635'
        : piece.furyActive || (piece.extraMovesLeft ?? 0) > 0
          ? piece.extraMoveSource === 'event_holiday'
            ? '#fbbf24'
            : '#fb7185'
          : piece.team === 'white'
            ? '#38bdf8'
            : '#f43f5e';
      ctx.lineWidth = piece.type === 'king' ? 3.5 : 2.5;
      ctx.stroke();

      // Chess symbol + short unit tag
      ctx.fillStyle = piece.team === 'white' ? '#e0f2fe' : '#ffe4e6';
      ctx.font = `bold ${Math.max(12, Math.round(cell * 0.34))}px system-ui, sans-serif`;
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText(ROLE_GLYPH[piece.type] ?? '●', cx, cy - cell * 0.08);

      ctx.fillStyle = '#cbd5e1';
      ctx.font = `bold ${Math.max(8, Math.round(cell * 0.15))}px system-ui, sans-serif`;
      ctx.fillText(shortUnitLabel(piece), cx, cy + cell * 0.2);

      // 2-Lives hearts
      if (piece.maxLives && piece.maxLives > 1) {
        ctx.fillStyle = '#fb7185';
        ctx.font = `bold ${Math.max(7, Math.round(cell * 0.14))}px system-ui, sans-serif`;
        ctx.fillText('♥'.repeat(piece.lives ?? 0), cx, cy + r - 3);
      }
      // Frozen / stunned marker
      if (piece.frozenTurns > 0 || (piece.stunnedTurns ?? 0) > 0) {
        ctx.strokeStyle = '#38bdf8';
        ctx.lineWidth = 2;
        ctx.beginPath();
        ctx.arc(cx, cy, r + 2, 0, Math.PI * 2);
        ctx.stroke();
      }
    }

    // Bottom ticker: latest combat log entry
    ctx.fillStyle = palette.card;
    drawRoundedRect(ctx, 18, H - 52, W - 36, 38, 10);
    ctx.fill();
    ctx.strokeStyle = palette.border;
    ctx.lineWidth = 1.5;
    ctx.stroke();

    const latestLog = state.log[0]?.text ?? 'Board Breakers v1.2.0';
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

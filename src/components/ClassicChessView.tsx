import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { soundEngine } from '../audio/soundEngine';
import {
  ClassicAiDifficulty,
  ClassicChessState,
  ClassicColor,
  ClassicMove,
  ClassicPieceKind,
  ClassicPos,
  PromotionPieceKind,
  applyClassicMove,
  chooseClassicAiMove,
  createInitialClassicChessState,
  getClassicMaterialDelta,
  getLegalClassicMoves,
} from '../engine/classicChess';
import { hapticFeedback, useBackHandler } from '../platform/device';
import { ArrowLeft, Bot, RotateCcw, Undo2, Users } from 'lucide-react';
import { ClassicStauntonIcon } from './svg/ClassicStauntonIcons';
import { ThemeControl } from './ThemeControl';

interface ClassicChessViewProps {
  onBackToMenu: () => void;
}

const FILES = ['a', 'b', 'c', 'd', 'e', 'f', 'g', 'h'] as const;
const RANKS = ['8', '7', '6', '5', '4', '3', '2', '1'] as const;
const PROMO_OPTIONS: ReadonlyArray<{ kind: PromotionPieceKind; label: string }> = [
  { kind: 'queen', label: 'Ферзь' },
  { kind: 'rook', label: 'Ладья' },
  { kind: 'bishop', label: 'Слон' },
  { kind: 'knight', label: 'Конь' },
];
const DIFFICULTY_OPTIONS: ReadonlyArray<{ id: ClassicAiDifficulty; label: string }> = [
  { id: 'easy', label: 'Лёгкий' },
  { id: 'medium', label: 'Средний' },
  { id: 'strong', label: 'Сильный' },
];
const CAPTURED_SORT_ORDER: Record<ClassicPieceKind, number> = {
  queen: 0,
  rook: 1,
  bishop: 2,
  knight: 3,
  pawn: 4,
  king: 5,
};

function sortCaptured(pieces: readonly ClassicPieceKind[]): ClassicPieceKind[] {
  return [...pieces].sort((a, b) => CAPTURED_SORT_ORDER[a] - CAPTURED_SORT_ORDER[b]);
}

/**
 * Synthesizes a subtle, dry wooden chess piece tap using Web Audio (zero arcade SFX).
 */
function playWoodenTap(isCapture: boolean): void {
  if (typeof window === 'undefined') return;
  const settings = soundEngine.getSettings();
  if (settings.sfxMuted || settings.sfxVolume <= 0) return;

  try {
    const AudioCtx =
      window.AudioContext ||
      (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
    if (!AudioCtx) return;
    const ctx = new AudioCtx();
    const now = ctx.currentTime;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    const filter = ctx.createBiquadFilter();

    osc.type = 'triangle';
    osc.frequency.setValueAtTime(isCapture ? 210 : 165, now);
    osc.frequency.exponentialRampToValueAtTime(isCapture ? 72 : 58, now + 0.065);

    filter.type = 'lowpass';
    filter.frequency.setValueAtTime(isCapture ? 950 : 620, now);

    const vol = Math.max(0.05, Math.min(0.45, settings.sfxVolume * (isCapture ? 0.36 : 0.24)));
    gain.gain.setValueAtTime(vol, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.075);

    osc.connect(filter);
    filter.connect(gain);
    gain.connect(ctx.destination);

    osc.start(now);
    osc.stop(now + 0.08);
    osc.onended = () => {
      void ctx.close().catch(() => {});
    };
  } catch {
    // Silent fallback in headless environments
  }
}

export const ClassicChessView: React.FC<ClassicChessViewProps> = ({ onBackToMenu }) => {
  const [vsAi, setVsAi] = useState(true);
  const [playerColor, setPlayerColor] = useState<ClassicColor>('white');
  const [difficulty, setDifficulty] = useState<ClassicAiDifficulty>('medium');
  const [state, setState] = useState<ClassicChessState>(() => createInitialClassicChessState());
  const [historyStack, setHistoryStack] = useState<ClassicChessState[]>([]);
  const [selected, setSelected] = useState<ClassicPos | null>(null);
  const [pendingPromo, setPendingPromo] = useState<{ from: ClassicPos; to: ClassicPos } | null>(
    null
  );
  const [aiThinking, setAiThinking] = useState(false);

  // Safeguard #1: cancel pending AI timers & validate generation epoch on every Undo/Restart/switch/exit
  const aiTimerRef = useRef<number | null>(null);
  const gameEpochRef = useRef<number>(0);
  const moveLogRef = useRef<HTMLDivElement | null>(null);

  const cancelPendingAi = useCallback(() => {
    gameEpochRef.current += 1;
    if (aiTimerRef.current !== null) {
      window.clearTimeout(aiTimerRef.current);
      aiTimerRef.current = null;
    }
    setAiThinking(false);
  }, []);

  const handleExitMenu = useCallback(() => {
    cancelPendingAi();
    onBackToMenu();
  }, [cancelPendingAi, onBackToMenu]);

  useBackHandler(
    true,
    () => {
      if (pendingPromo) {
        setPendingPromo(null);
        return;
      }
      handleExitMenu();
    },
    28
  );

  // Pure silence (pause arcade soundtrack while in Classic Chess, restore upon exit)
  useEffect(() => {
    soundEngine.pauseMusicForOverlay('classic_chess');
    return () => {
      cancelPendingAi();
      soundEngine.resumeMusicAfterOverlay('classic_chess');
    };
  }, [cancelPendingAi]);

  // Auto-scroll move notation to latest ply
  useEffect(() => {
    if (moveLogRef.current) {
      moveLogRef.current.scrollTop = moveLogRef.current.scrollHeight;
    }
  }, [state.moveHistory.length]);

  const flipped = vsAi && playerColor === 'black';

  const legalMovesForSelected = useMemo<ClassicMove[]>(() => {
    if (!selected || state.winner !== null || aiThinking) return [];
    return getLegalClassicMoves(state, selected);
  }, [state, selected, aiThinking]);

  const commitMove = useCallback(
    (move: Pick<ClassicMove, 'from' | 'to' | 'promotion'>) => {
      const next = applyClassicMove(state, move);
      if (!next) return;
      setHistoryStack((prev) => [...prev, state]);
      setState(next);
      setSelected(null);
      setPendingPromo(null);
      hapticFeedback(next.lastMove?.captured ? 'hit' : 'tap');
      playWoodenTap(Boolean(next.lastMove?.captured));
    },
    [state]
  );

  // Classical AI driver with natural 280–340ms readability delay + strict generation epoch guard
  useEffect(() => {
    if (aiTimerRef.current !== null) {
      window.clearTimeout(aiTimerRef.current);
      aiTimerRef.current = null;
    }
    if (!vsAi || state.winner !== null) {
      setAiThinking(false);
      return;
    }
    const aiColor: ClassicColor = playerColor === 'white' ? 'black' : 'white';
    if (state.turn !== aiColor) {
      setAiThinking(false);
      return;
    }

    const scheduledEpoch = gameEpochRef.current;
    const snapshotState = state;
    setAiThinking(true);

    // Wait briefly so the player's own move renders cleanly before AI computation
    aiTimerRef.current = window.setTimeout(() => {
      if (gameEpochRef.current !== scheduledEpoch) return;
      const t0 = Date.now();
      const move = chooseClassicAiMove(snapshotState, difficulty);
      const elapsed = Date.now() - t0;
      const targetPause = 290 + (snapshotState.moveHistory.length % 3) * 20; // 290..330ms
      const remainingMs = Math.max(0, targetPause - elapsed);

      const applyAiResult = () => {
        aiTimerRef.current = null;
        if (gameEpochRef.current !== scheduledEpoch) return;
        setAiThinking(false);
        if (move) {
          const next = applyClassicMove(snapshotState, move);
          if (next) {
            setHistoryStack((prev) => [...prev, snapshotState]);
            setState(next);
            playWoodenTap(Boolean(next.lastMove?.captured));
          }
        }
      };

      if (remainingMs > 12) {
        aiTimerRef.current = window.setTimeout(applyAiResult, remainingMs);
      } else {
        applyAiResult();
      }
    }, 55);

    return () => {
      if (aiTimerRef.current !== null) {
        window.clearTimeout(aiTimerRef.current);
        aiTimerRef.current = null;
      }
    };
  }, [vsAi, playerColor, difficulty, state]);

  const handleRestart = (
    nextVsAi = vsAi,
    nextColor = playerColor,
    nextDiff = difficulty
  ) => {
    cancelPendingAi();
    setVsAi(nextVsAi);
    setPlayerColor(nextColor);
    setDifficulty(nextDiff);
    setState(createInitialClassicChessState());
    setHistoryStack([]);
    setSelected(null);
    setPendingPromo(null);
    playWoodenTap(false);
  };

  const handleChangeDifficulty = (nextDiff: ClassicAiDifficulty) => {
    if (nextDiff === difficulty) return;
    cancelPendingAi();
    hapticFeedback('tap');
    setDifficulty(nextDiff);
  };

  const handleUndo = () => {
    if (historyStack.length === 0) return;
    cancelPendingAi();
    const stepsBack =
      vsAi && historyStack.length >= 2 && state.turn === playerColor ? 2 : 1;
    const targetIdx = Math.max(0, historyStack.length - stepsBack);
    setState(historyStack[targetIdx]);
    setHistoryStack(historyStack.slice(0, targetIdx));
    setSelected(null);
    setPendingPromo(null);
    playWoodenTap(false);
  };

  const handleSquareClick = (row: number, col: number) => {
    if (state.winner !== null || aiThinking) return;
    if (vsAi && state.turn !== playerColor) return;

    const clickedPiece = state.board[row][col];

    if (selected) {
      const matching = legalMovesForSelected.filter(
        (m) => m.to.row === row && m.to.col === col
      );
      if (matching.length > 0) {
        if (matching.some((m) => m.promotion)) {
          setPendingPromo({ from: selected, to: { row, col } });
          return;
        }
        commitMove({ from: selected, to: { row, col } });
        return;
      }
    }

    if (clickedPiece && clickedPiece.color === state.turn) {
      if (selected && selected.row === row && selected.col === col) {
        setSelected(null);
      } else {
        setSelected({ row, col });
      }
      return;
    }

    setSelected(null);
  };

  const materialDelta = useMemo(() => getClassicMaterialDelta(state), [state]);

  const topColor: ClassicColor = flipped ? 'white' : 'black';
  const bottomColor: ClassicColor = flipped ? 'black' : 'white';
  const topCaptured = useMemo(
    () => sortCaptured(topColor === 'white' ? state.capturedByWhite : state.capturedByBlack),
    [topColor, state.capturedByWhite, state.capturedByBlack]
  );
  const bottomCaptured = useMemo(
    () => sortCaptured(bottomColor === 'white' ? state.capturedByWhite : state.capturedByBlack),
    [bottomColor, state.capturedByWhite, state.capturedByBlack]
  );
  const topAdvantage = topColor === 'white' ? Math.max(0, materialDelta) : Math.max(0, -materialDelta);
  const bottomAdvantage = bottomColor === 'white' ? Math.max(0, materialDelta) : Math.max(0, -materialDelta);

  const statusText = useMemo(() => {
    switch (state.status) {
      case 'checkmate':
        return state.winner === 'white' ? 'Мат. Победа белых.' : 'Мат. Победа чёрных.';
      case 'stalemate':
        return 'Пат. Ничья.';
      case 'draw_insufficient':
        return 'Ничья (недостаточно материала).';
      case 'draw_fifty_move':
        return 'Ничья (правило 50 ходов).';
      case 'draw_threefold':
        return 'Ничья (троекратное повторение).';
      case 'check':
        return state.turn === 'white' ? 'Шах белым!' : 'Шах чёрным!';
      default:
        return aiThinking
          ? 'Компьютер обдумывает ход…'
          : state.turn === 'white'
            ? 'Ход белых'
            : 'Ход чёрных';
    }
  }, [state.status, state.winner, state.turn, aiThinking]);

  const displayRows = flipped ? [7, 6, 5, 4, 3, 2, 1, 0] : [0, 1, 2, 3, 4, 5, 6, 7];
  const displayCols = flipped ? [7, 6, 5, 4, 3, 2, 1, 0] : [0, 1, 2, 3, 4, 5, 6, 7];

  const renderCapturedStrip = (
    sideColor: ClassicColor,
    capturedList: ClassicPieceKind[],
    advantage: number,
    isTurn: boolean,
    testId: string
  ) => {
    const capturedColor: ClassicColor = sideColor === 'white' ? 'black' : 'white';
    const sideLabel =
      vsAi && sideColor !== playerColor
        ? `ИИ (${DIFFICULTY_OPTIONS.find((d) => d.id === difficulty)?.label ?? 'Средний'})`
        : sideColor === 'white'
          ? 'Белые'
          : 'Чёрные';

    return (
      <div
        data-testid={testId}
        className={`flex min-h-[34px] items-center justify-between gap-2 rounded-xl border px-2.5 py-1 transition ${
          isTurn && state.winner === null
            ? 'border-bb-accent/60 bg-bb-card shadow-sm'
            : 'border-bb-border bg-bb-card/75'
        }`}
      >
        <div className="flex min-w-0 items-center gap-2">
          <span
            className={`h-2.5 w-2.5 shrink-0 rounded-full border ${
              sideColor === 'white'
                ? 'border-slate-500 bg-stone-100'
                : 'border-slate-300 bg-slate-900'
            }`}
          />
          <span className="truncate text-xs font-black text-bb-text">{sideLabel}</span>
          {isTurn && state.winner === null && (
            <span className="shrink-0 rounded-full bg-bb-accent/15 px-1.5 py-0.5 text-[9.5px] font-bold text-bb-accent">
              Ход
            </span>
          )}
        </div>

        <div className="flex min-w-0 items-center gap-1">
          {capturedList.length > 0 && (
            <div className="flex max-w-[160px] flex-wrap items-center justify-end -space-x-1 sm:max-w-[260px]">
              {capturedList.map((kind, i) => (
                <span key={`${kind}-${i}`} className="inline-block h-4 w-4 sm:h-4.5 sm:w-4.5">
                  <ClassicStauntonIcon kind={kind} color={capturedColor} />
                </span>
              ))}
            </div>
          )}
          {advantage > 0 && (
            <span
              data-testid={`${testId}-advantage`}
              className="shrink-0 rounded-md bg-bb-inset px-1.5 py-0.5 font-mono text-[10.5px] font-black text-bb-text ring-1 ring-bb-border"
            >
              +{advantage}
            </span>
          )}
        </div>
      </div>
    );
  };

  return (
    <div
      data-testid="classic-chess-view"
      className="safe-app-shell relative z-10 mx-auto flex min-h-dvh w-full max-w-5xl flex-col"
    >
      {/* Dignified Minimalist Header */}
      <header className="mb-3 flex flex-wrap items-center justify-between gap-2 rounded-2xl border border-bb-border bg-bb-card px-3 py-2.5 sm:px-4">
        <div className="flex min-w-0 items-center gap-2">
          <button
            type="button"
            data-testid="classic-back-menu-btn"
            onClick={handleExitMenu}
            className="inline-flex min-h-[36px] shrink-0 items-center gap-1.5 rounded-xl border border-bb-border bg-bb-inset px-2.5 py-1.5 text-xs font-bold text-bb-text transition hover:border-bb-text/50 cursor-pointer"
          >
            <ArrowLeft className="h-3.5 w-3.5" />
            <span>Меню</span>
          </button>
          <div className="min-w-0">
            <h1 className="truncate text-sm font-black tracking-wide text-bb-text sm:text-base">
              Обычные шахматы
            </h1>
            <p className="truncate text-[10.5px] text-bb-muted">
              Правила FIDE • Тишина и классическая доска
            </p>
          </div>
        </div>

        <div className="flex shrink-0 items-center gap-1.5">
          <ThemeControl />
          <button
            type="button"
            data-testid="classic-undo-btn"
            disabled={historyStack.length === 0}
            onClick={handleUndo}
            aria-label="Отменить ход"
            className="inline-flex min-h-[36px] items-center gap-1 rounded-xl border border-bb-border bg-bb-inset px-2 py-1 text-xs font-bold text-bb-text transition hover:border-bb-text/50 disabled:opacity-40 sm:px-2.5 cursor-pointer"
          >
            <Undo2 className="h-3.5 w-3.5" />
            <span className="hidden sm:inline">Отмена</span>
          </button>
          <button
            type="button"
            data-testid="classic-restart-btn"
            onClick={() => handleRestart(vsAi, playerColor, difficulty)}
            aria-label="Новая партия"
            className="inline-flex min-h-[36px] items-center gap-1 rounded-xl border border-bb-border bg-bb-inset px-2 py-1 text-xs font-bold text-bb-text transition hover:border-bb-text/50 sm:px-2.5 cursor-pointer"
          >
            <RotateCcw className="h-3.5 w-3.5" />
            <span className="hidden sm:inline">Заново</span>
          </button>
        </div>
      </header>

      {/* Main Content */}
      <main className="grid flex-1 items-start gap-4 lg:grid-cols-[minmax(0,1fr)_310px]">
        {/* Pure 8x8 Board Column */}
        <div className="flex min-w-0 flex-col items-center">
          <div className="w-full max-w-[560px] space-y-2">
            {/* Top Player & Captured Strip */}
            {renderCapturedStrip(
              topColor,
              topCaptured,
              topAdvantage,
              state.turn === topColor,
              'classic-top-strip'
            )}

            {/* Status Strip */}
            <div className="flex items-center justify-between gap-2 px-1 text-xs">
              <span
                data-testid="classic-status-text"
                className={`truncate font-black ${
                  state.status === 'check' || state.status === 'checkmate'
                    ? 'text-rose-400'
                    : 'text-bb-text'
                }`}
              >
                {statusText}
              </span>
              <span className="shrink-0 font-mono text-[11px] font-semibold text-bb-muted">
                Ход {state.fullMoveNumber}
              </span>
            </div>

            {/* Chessboard with Coordinates */}
            <div className="relative pl-4 pb-4">
              <div className="pointer-events-none absolute top-0 bottom-4 left-0 flex w-4 flex-col justify-around text-center">
                {(flipped ? [...RANKS].reverse() : RANKS).map((rk) => (
                  <span key={rk} className="bb-coord-label font-mono text-[10px] font-bold">
                    {rk}
                  </span>
                ))}
              </div>
              <div className="pointer-events-none absolute right-0 bottom-0 left-4 flex h-4 items-center justify-around">
                {(flipped ? [...FILES].reverse() : FILES).map((fl) => (
                  <span key={fl} className="bb-coord-label font-mono text-[10px] font-bold">
                    {fl}
                  </span>
                ))}
              </div>

              <div
                data-testid="classic-chess-board"
                className="bb-board-frame grid aspect-square w-full grid-cols-8 grid-rows-8 overflow-hidden rounded-xl border-2 shadow-xl"
              >
                {displayRows.map((row) =>
                  displayCols.map((col) => {
                    const isDark = (row + col) % 2 === 1;
                    const piece = state.board[row][col];
                    const isSelected = Boolean(
                      selected && selected.row === row && selected.col === col
                    );
                    const matchingLegal = legalMovesForSelected.find(
                      (m) => m.to.row === row && m.to.col === col
                    );
                    const isLegalTarget = Boolean(matchingLegal);
                    const isCaptureTarget = Boolean(
                      matchingLegal && (matchingLegal.captured || matchingLegal.isEnPassant)
                    );
                    const isLastFrom =
                      state.lastMove &&
                      state.lastMove.from.row === row &&
                      state.lastMove.from.col === col;
                    const isLastTo =
                      state.lastMove &&
                      state.lastMove.to.row === row &&
                      state.lastMove.to.col === col;
                    const isKingChecked =
                      piece?.kind === 'king' && piece.color === state.inCheckColor;

                    return (
                      <button
                        key={`${row}-${col}`}
                        type="button"
                        data-testid={`classic-cell-${row}-${col}`}
                        onClick={() => handleSquareClick(row, col)}
                        className={`relative flex h-full w-full items-center justify-center transition-colors cursor-pointer ${
                          isDark ? 'bb-tile-dark' : 'bb-tile-light'
                        }`}
                      >
                        {(isLastFrom || isLastTo) && (
                          <span className="pointer-events-none absolute inset-0 bg-amber-400/32" />
                        )}
                        {isSelected && (
                          <span className="pointer-events-none absolute inset-0 bg-emerald-500/25 ring-2 ring-inset ring-emerald-400" />
                        )}
                        {isKingChecked && (
                          <span
                            className="pointer-events-none absolute inset-0 ring-2 ring-inset ring-rose-500"
                            style={{
                              background:
                                'radial-gradient(circle, rgba(244,63,94,0.62) 15%, rgba(225,29,72,0.18) 78%)',
                            }}
                          />
                        )}
                        {piece && (
                          <div className="relative z-10 h-[88%] w-[88%] transition-transform duration-150">
                            <ClassicStauntonIcon kind={piece.kind} color={piece.color} />
                          </div>
                        )}
                        {isLegalTarget && (
                          <span
                            className={`pointer-events-none absolute z-20 rounded-full ${
                              isCaptureTarget
                                ? 'inset-[6%] border-[3.5px] border-emerald-500/85 shadow-[inset_0_0_6px_rgba(16,185,129,0.4)]'
                                : 'h-[26%] w-[26%] bg-emerald-600/75 ring-2 ring-black/15'
                            }`}
                          />
                        )}
                      </button>
                    );
                  })
                )}
              </div>
            </div>

            {/* Bottom Player & Captured Strip */}
            {renderCapturedStrip(
              bottomColor,
              bottomCaptured,
              bottomAdvantage,
              state.turn === bottomColor,
              'classic-bottom-strip'
            )}
          </div>
        </div>

        {/* Classic Side Panel */}
        <aside className="flex min-w-0 flex-col gap-3 rounded-2xl border border-bb-border bg-bb-card p-3.5">
          {/* Mode, Side & AI Difficulty Controls */}
          <div className="space-y-2">
            <div className="grid grid-cols-2 gap-1.5 rounded-xl border border-bb-border bg-bb-inset p-1">
              <button
                type="button"
                data-testid="classic-mode-ai"
                onClick={() => handleRestart(true, playerColor, difficulty)}
                className={`inline-flex min-h-[34px] items-center justify-center gap-1.5 rounded-lg text-xs font-bold transition cursor-pointer ${
                  vsAi ? 'bg-bb-accent text-white shadow-sm' : 'text-bb-muted hover:text-bb-text'
                }`}
              >
                <Bot className="h-3.5 w-3.5" />
                <span>Против ИИ</span>
              </button>
              <button
                type="button"
                data-testid="classic-mode-pvp"
                onClick={() => handleRestart(false, 'white', difficulty)}
                className={`inline-flex min-h-[34px] items-center justify-center gap-1.5 rounded-lg text-xs font-bold transition cursor-pointer ${
                  !vsAi ? 'bg-bb-accent text-white shadow-sm' : 'text-bb-muted hover:text-bb-text'
                }`}
              >
                <Users className="h-3.5 w-3.5" />
                <span>2 игрока</span>
              </button>
            </div>

            {vsAi && (
              <>
                <div className="flex items-center justify-between gap-2 rounded-xl border border-bb-border bg-bb-inset px-2.5 py-1.5 text-xs">
                  <span className="shrink-0 text-bb-muted">Цвет:</span>
                  <div className="flex gap-1">
                    {(['white', 'black'] as const).map((col) => (
                      <button
                        key={col}
                        type="button"
                        data-testid={`classic-side-${col}`}
                        onClick={() => handleRestart(true, col, difficulty)}
                        className={`rounded-lg px-2.5 py-1 text-[11px] font-bold transition cursor-pointer ${
                          playerColor === col
                            ? 'bg-bb-accent text-white'
                            : 'bg-bb-card text-bb-muted hover:text-bb-text'
                        }`}
                      >
                        {col === 'white' ? 'Белые' : 'Чёрные'}
                      </button>
                    ))}
                  </div>
                </div>

                {/* AI Strength Selector: Easy / Medium / Strong */}
                <div
                  data-testid="classic-difficulty-bar"
                  className="space-y-1 rounded-xl border border-bb-border bg-bb-inset p-2"
                >
                  <div className="text-[10px] font-bold uppercase tracking-wider text-bb-muted">
                    Сила ИИ
                  </div>
                  <div className="grid grid-cols-3 gap-1">
                    {DIFFICULTY_OPTIONS.map((opt) => (
                      <button
                        key={opt.id}
                        type="button"
                        data-testid={`classic-diff-${opt.id}`}
                        onClick={() => handleChangeDifficulty(opt.id)}
                        className={`min-h-[30px] rounded-lg px-1.5 py-1 text-[11px] font-bold transition cursor-pointer ${
                          difficulty === opt.id
                            ? 'bg-bb-accent text-white shadow-sm'
                            : 'bg-bb-card text-bb-muted hover:text-bb-text'
                        }`}
                      >
                        {opt.label}
                      </button>
                    ))}
                  </div>
                </div>
              </>
            )}
          </div>

          {/* Game Over Banner */}
          {state.winner !== null && (
            <div
              data-testid="classic-gameover-banner"
              className="rounded-xl border border-bb-accent/50 bg-bb-inset p-3 text-center"
            >
              <div className="text-sm font-black text-bb-text">{statusText}</div>
              <button
                type="button"
                onClick={() => handleRestart(vsAi, playerColor, difficulty)}
                className="bb-btn-primary mt-2.5 min-h-[36px] w-full rounded-xl px-3 py-1.5 text-xs font-bold cursor-pointer"
              >
                Новая партия
              </button>
            </div>
          )}

          {/* Scrollable SAN Move Notation */}
          <div className="rounded-xl border border-bb-border bg-bb-inset p-2.5">
            <div className="mb-1.5 flex items-center justify-between text-[10.5px] font-bold uppercase tracking-wider text-bb-muted">
              <span>Запись партии (SAN)</span>
              <span className="font-mono">{state.moveHistory.length} полух.</span>
            </div>
            {state.moveHistory.length === 0 ? (
              <p className="text-[11px] text-bb-muted">Сделайте первый ход на доске.</p>
            ) : (
              <div
                ref={moveLogRef}
                className="arcade-scroll max-h-52 space-y-0.5 overflow-y-auto font-mono text-[11.5px]"
              >
                {Array.from({ length: Math.ceil(state.moveHistory.length / 2) }).map((_, idx) => {
                  const wIdx = idx * 2;
                  const bIdx = idx * 2 + 1;
                  const wMove = state.moveHistory[wIdx];
                  const bMove = state.moveHistory[bIdx];
                  const lastIdx = state.moveHistory.length - 1;
                  return (
                    <div
                      key={idx}
                      className="grid grid-cols-[28px_1fr_1fr] items-center gap-1 rounded px-1 py-0.5 odd:bg-bb-card/40"
                    >
                      <span className="text-bb-muted">{idx + 1}.</span>
                      <span
                        className={`rounded px-1 ${
                          wIdx === lastIdx ? 'bg-bb-accent/20 font-black text-bb-accent' : 'text-bb-text'
                        }`}
                      >
                        {wMove?.san ?? ''}
                      </span>
                      <span
                        className={`rounded px-1 ${
                          bIdx === lastIdx ? 'bg-bb-accent/20 font-black text-bb-accent' : 'text-bb-text'
                        }`}
                      >
                        {bMove?.san ?? ''}
                      </span>
                    </div>
                  );
                })}
              </div>
            )}
          </div>

          <p className="text-[10.5px] leading-relaxed text-bb-muted">
            Полные правила FIDE: рокировка, взятие на проходе, превращение пешки, шах, мат, пат и
            ничьи.
          </p>
        </aside>
      </main>

      {/* Pawn Promotion Choice Modal */}
      {pendingPromo && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 p-4 backdrop-blur-sm">
          <div
            data-testid="classic-promotion-modal"
            className="w-full max-w-xs rounded-2xl border border-bb-border bg-bb-card p-4 text-center shadow-2xl"
          >
            <h3 className="text-sm font-black text-bb-text">Превращение пешки</h3>
            <p className="mt-1 text-[11px] text-bb-muted">Выберите фигуру:</p>
            <div className="mt-3 grid grid-cols-2 gap-2">
              {PROMO_OPTIONS.map((opt) => (
                <button
                  key={opt.kind}
                  type="button"
                  data-testid={`classic-promo-${opt.kind}`}
                  onClick={() =>
                    commitMove({
                      from: pendingPromo.from,
                      to: pendingPromo.to,
                      promotion: opt.kind,
                    })
                  }
                  className="flex flex-col items-center gap-1 rounded-xl border border-bb-border bg-bb-inset p-2.5 text-xs font-bold text-bb-text transition hover:border-bb-accent cursor-pointer"
                >
                  <div className="h-11 w-11">
                    <ClassicStauntonIcon kind={opt.kind} color={state.turn} />
                  </div>
                  <span>{opt.label}</span>
                </button>
              ))}
            </div>
          </div>
        </div>
      )}
    </div>
  );
};

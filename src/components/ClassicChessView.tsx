import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { soundEngine } from '../audio/soundEngine';
import {
  ClassicChessState,
  ClassicColor,
  ClassicMove,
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
  const [state, setState] = useState<ClassicChessState>(() => createInitialClassicChessState());
  const [historyStack, setHistoryStack] = useState<ClassicChessState[]>([]);
  const [selected, setSelected] = useState<ClassicPos | null>(null);
  const [pendingPromo, setPendingPromo] = useState<{ from: ClassicPos; to: ClassicPos } | null>(
    null
  );
  const [aiThinking, setAiThinking] = useState(false);
  const aiTimerRef = useRef<number | null>(null);

  useBackHandler(true, () => {
    if (pendingPromo) {
      setPendingPromo(null);
      return;
    }
    onBackToMenu();
  }, 28);

  // Pure silence (pause arcade soundtrack while in Classic Chess, restore upon exit)
  useEffect(() => {
    soundEngine.pauseMusicForOverlay('classic_chess');
    return () => {
      soundEngine.resumeMusicAfterOverlay('classic_chess');
    };
  }, []);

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

  // Classical AI driver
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

    setAiThinking(true);
    aiTimerRef.current = window.setTimeout(() => {
      aiTimerRef.current = null;
      const move = chooseClassicAiMove(state, 3);
      setAiThinking(false);
      if (move) {
        setHistoryStack((prev) => [...prev, state]);
        const next = applyClassicMove(state, move);
        if (next) {
          setState(next);
          playWoodenTap(Boolean(next.lastMove?.captured));
        }
      }
    }, 260);

    return () => {
      if (aiTimerRef.current !== null) {
        window.clearTimeout(aiTimerRef.current);
        aiTimerRef.current = null;
      }
    };
  }, [vsAi, playerColor, state]);

  const handleRestart = (nextVsAi = vsAi, nextColor = playerColor) => {
    setVsAi(nextVsAi);
    setPlayerColor(nextColor);
    setState(createInitialClassicChessState());
    setHistoryStack([]);
    setSelected(null);
    setPendingPromo(null);
    setAiThinking(false);
    playWoodenTap(false);
  };

  const handleUndo = () => {
    if (historyStack.length === 0 || aiThinking) return;
    const stepsBack = vsAi && historyStack.length >= 2 && state.turn === playerColor ? 2 : 1;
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
      const matching = legalMovesForSelected.filter((m) => m.to.row === row && m.to.col === col);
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

  const statusText = useMemo(() => {
    switch (state.status) {
      case 'checkmate':
        return state.winner === 'white'
          ? 'Мат. Победа белых.'
          : 'Мат. Победа чёрных.';
      case 'stalemate':
        return 'Пат. Ничья.';
      case 'draw_insufficient':
        return 'Ничья (недостаточно материала).';
      case 'draw_fifty_move':
        return 'Ничья (правило 50 ходов).';
      case 'draw_threefold':
        return 'Ничья (троекратное повторение).';
      case 'check':
        return state.turn === 'white' ? 'Шах белым.' : 'Шах чёрным.';
      default:
        return aiThinking
          ? 'ИИ рассчитывает ход...'
          : state.turn === 'white'
            ? 'Ход белых.'
            : 'Ход чёрных.';
    }
  }, [state.status, state.winner, state.turn, aiThinking]);

  const displayRows = flipped ? [7, 6, 5, 4, 3, 2, 1, 0] : [0, 1, 2, 3, 4, 5, 6, 7];
  const displayCols = flipped ? [7, 6, 5, 4, 3, 2, 1, 0] : [0, 1, 2, 3, 4, 5, 6, 7];

  return (
    <div
      data-testid="classic-chess-view"
      className="safe-app-shell relative z-10 mx-auto flex min-h-dvh w-full max-w-5xl flex-col"
    >
      {/* Understated Header */}
      <header className="mb-3 flex flex-wrap items-center justify-between gap-2 rounded-2xl border border-bb-border bg-bb-card px-3 py-2.5 sm:px-4">
        <div className="flex min-w-0 items-center gap-2.5">
          <button
            type="button"
            data-testid="classic-back-menu-btn"
            onClick={onBackToMenu}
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
              Без способностей. Без боссов. Без мультивселенных. Просто шахматы.
            </p>
          </div>
        </div>

        <div className="flex shrink-0 items-center gap-1.5">
          <button
            type="button"
            data-testid="classic-undo-btn"
            disabled={historyStack.length === 0 || aiThinking}
            onClick={handleUndo}
            className="inline-flex min-h-[34px] items-center gap-1 rounded-xl border border-bb-border bg-bb-inset px-2.5 py-1 text-xs font-bold text-bb-text transition hover:border-bb-text/50 disabled:opacity-40 cursor-pointer"
          >
            <Undo2 className="h-3.5 w-3.5" />
            <span className="hidden sm:inline">Отмена</span>
          </button>
          <button
            type="button"
            data-testid="classic-restart-btn"
            onClick={() => handleRestart(vsAi, playerColor)}
            className="inline-flex min-h-[34px] items-center gap-1 rounded-xl border border-bb-border bg-bb-inset px-2.5 py-1 text-xs font-bold text-bb-text transition hover:border-bb-text/50 cursor-pointer"
          >
            <RotateCcw className="h-3.5 w-3.5" />
            <span className="hidden sm:inline">Заново</span>
          </button>
        </div>
      </header>

      {/* Main Content */}
      <main className="grid flex-1 items-start gap-4 lg:grid-cols-[minmax(0,1fr)_300px]">
        {/* Pure 8x8 Board */}
        <div className="flex flex-col items-center">
          <div className="w-full max-w-[560px]">
            <div className="mb-2 flex items-center justify-between text-xs font-semibold text-bb-muted">
              <span data-testid="classic-status-text" className="font-bold text-bb-text">
                {statusText}
              </span>
              <span className="font-mono text-[11px]">
                Ход {state.fullMoveNumber}
                {materialDelta !== 0 && (
                  <span className="ml-2 text-bb-text">
                    {materialDelta > 0 ? `+${materialDelta} Б` : `+${Math.abs(materialDelta)} Ч`}
                  </span>
                )}
              </span>
            </div>

            <div className="relative pl-4 pb-4">
              {/* Rank coordinates */}
              <div className="pointer-events-none absolute top-0 bottom-4 left-0 flex w-4 flex-col justify-around text-center">
                {(flipped ? [...RANKS].reverse() : RANKS).map((rk) => (
                  <span key={rk} className="bb-coord-label font-mono text-[10px] font-bold">
                    {rk}
                  </span>
                ))}
              </div>
              {/* File coordinates */}
              <div className="pointer-events-none absolute right-0 bottom-0 left-4 flex h-4 items-center justify-around">
                {(flipped ? [...FILES].reverse() : FILES).map((fl) => (
                  <span key={fl} className="bb-coord-label font-mono text-[10px] font-bold">
                    {fl}
                  </span>
                ))}
              </div>

              <div
                data-testid="classic-chess-board"
                className="bb-board-frame grid aspect-square w-full grid-cols-8 grid-rows-8 overflow-hidden rounded-xl border-2"
              >
                {displayRows.map((row) =>
                  displayCols.map((col) => {
                    const isDark = (row + col) % 2 === 1;
                    const piece = state.board[row][col];
                    const isSelected = Boolean(selected && selected.row === row && selected.col === col);
                    const isLegalTarget = legalMovesForSelected.some(
                      (m) => m.to.row === row && m.to.col === col
                    );
                    const isLastFrom =
                      state.lastMove && state.lastMove.from.row === row && state.lastMove.from.col === col;
                    const isLastTo =
                      state.lastMove && state.lastMove.to.row === row && state.lastMove.to.col === col;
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
                          <span className="pointer-events-none absolute inset-0 bg-amber-400/28" />
                        )}
                        {isSelected && (
                          <span className="pointer-events-none absolute inset-0 ring-2 ring-inset ring-sky-400 bg-sky-400/20" />
                        )}
                        {isKingChecked && (
                          <span className="pointer-events-none absolute inset-0 bg-rose-600/45 ring-2 ring-inset ring-rose-400" />
                        )}
                        {piece && (
                          <div className="relative z-10 h-[86%] w-[86%] drop-shadow-[0_1px_2px_rgba(0,0,0,0.35)]">
                            <ClassicStauntonIcon kind={piece.kind} color={piece.color} />
                          </div>
                        )}
                        {isLegalTarget && (
                          <span
                            className={`pointer-events-none absolute z-20 rounded-full ${
                              piece
                                ? 'inset-1 border-[3px] border-emerald-500/80'
                                : 'h-3 w-3 bg-emerald-500/70'
                            }`}
                          />
                        )}
                      </button>
                    );
                  })
                )}
              </div>
            </div>
          </div>
        </div>

        {/* Minimalist Side Panel */}
        <aside className="flex flex-col gap-3 rounded-2xl border border-bb-border bg-bb-card p-3.5">
          {/* Mode & Color Controls */}
          <div className="space-y-2">
            <div className="grid grid-cols-2 gap-1.5 rounded-xl border border-bb-border bg-bb-inset p-1">
              <button
                type="button"
                data-testid="classic-mode-ai"
                onClick={() => handleRestart(true, playerColor)}
                className={`inline-flex min-h-[34px] items-center justify-center gap-1.5 rounded-lg text-xs font-bold transition cursor-pointer ${
                  vsAi ? 'bg-bb-accent text-white' : 'text-bb-muted hover:text-bb-text'
                }`}
              >
                <Bot className="h-3.5 w-3.5" />
                <span>Против ИИ</span>
              </button>
              <button
                type="button"
                data-testid="classic-mode-pvp"
                onClick={() => handleRestart(false, 'white')}
                className={`inline-flex min-h-[34px] items-center justify-center gap-1.5 rounded-lg text-xs font-bold transition cursor-pointer ${
                  !vsAi ? 'bg-bb-accent text-white' : 'text-bb-muted hover:text-bb-text'
                }`}
              >
                <Users className="h-3.5 w-3.5" />
                <span>2 игрока</span>
              </button>
            </div>

            {vsAi && (
              <div className="flex items-center justify-between gap-2 rounded-xl border border-bb-border bg-bb-inset px-2.5 py-1.5 text-xs">
                <span className="text-bb-muted">Ваши фигуры:</span>
                <div className="flex gap-1">
                  {(['white', 'black'] as const).map((col) => (
                    <button
                      key={col}
                      type="button"
                      onClick={() => handleRestart(true, col)}
                      className={`rounded-lg px-2 py-0.5 text-[11px] font-bold transition cursor-pointer ${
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
            )}
          </div>

          {/* Game Over Banner */}
          {state.winner !== null && (
            <div
              data-testid="classic-gameover-banner"
              className="rounded-xl border border-bb-border bg-bb-inset p-3 text-center"
            >
              <div className="text-sm font-black text-bb-text">{statusText}</div>
              <button
                type="button"
                onClick={() => handleRestart(vsAi, playerColor)}
                className="bb-btn-primary mt-2.5 min-h-[36px] w-full rounded-xl px-3 py-1.5 text-xs font-bold cursor-pointer"
              >
                Новая партия
              </button>
            </div>
          )}

          {/* Move Notation History */}
          <div className="rounded-xl border border-bb-border bg-bb-inset p-2.5">
            <div className="mb-1.5 text-[10.5px] font-bold uppercase tracking-wider text-bb-muted">
              Запись партии ({state.moveHistory.length})
            </div>
            {state.moveHistory.length === 0 ? (
              <p className="text-[11px] text-bb-muted">Партия не начата.</p>
            ) : (
              <div className="arcade-scroll max-h-48 space-y-1 overflow-y-auto font-mono text-[11px]">
                {Array.from({ length: Math.ceil(state.moveHistory.length / 2) }).map((_, idx) => {
                  const wMove = state.moveHistory[idx * 2];
                  const bMove = state.moveHistory[idx * 2 + 1];
                  return (
                    <div key={idx} className="grid grid-cols-[28px_1fr_1fr] gap-1 text-bb-text">
                      <span className="text-bb-muted">{idx + 1}.</span>
                      <span>{wMove?.san ?? ''}</span>
                      <span>{bMove?.san ?? ''}</span>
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
                  <div className="h-10 w-10">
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

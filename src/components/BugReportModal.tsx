import React, { useEffect, useState } from 'react';
import { GameState } from '../engine/types';
import {
  BugReportSubmissionResult,
  formatBugReportMessage,
  getBugReportCooldownRemainingMs,
  submitBugReport,
} from '../platform/bugReport';
import { hapticFeedback, shareOrCopy, useBackHandler } from '../platform/device';
import {
  RecordedMatchClip,
  downloadRecordedClip,
  formatBytes,
  formatRecordingClock,
} from '../platform/matchRecorder';
import {
  AlertCircle,
  Bug,
  Check,
  CheckCircle2,
  Copy,
  Download,
  Loader2,
  Send,
  Video,
  X,
} from 'lucide-react';

interface BugReportModalProps {
  open: boolean;
  gameState: GameState | null;
  recordedClip: RecordedMatchClip | null;
  onClose: () => void;
}

export const BugReportModal: React.FC<BugReportModalProps> = ({
  open,
  gameState,
  recordedClip,
  onClose,
}) => {
  const [description, setDescription] = useState('');
  const [attachVideo, setAttachVideo] = useState(Boolean(recordedClip));
  const [includeLog, setIncludeLog] = useState(true);
  const [submitting, setSubmitting] = useState(false);
  const [result, setResult] = useState<BugReportSubmissionResult | null>(null);
  const [cooldownSec, setCooldownSec] = useState(0);
  const [copiedReport, setCopiedReport] = useState(false);

  useBackHandler(open, onClose, 45);

  useEffect(() => {
    if (!open) return;
    setAttachVideo(Boolean(recordedClip));
    setResult(null);
    setCopiedReport(false);
    const updateCd = () => {
      const rem = getBugReportCooldownRemainingMs();
      setCooldownSec(Math.ceil(rem / 1000));
    };
    updateCd();
    const timer = window.setInterval(updateCd, 1000);
    return () => window.clearInterval(timer);
  }, [open, recordedClip]);

  if (!open) return null;

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (submitting || description.trim().length < 3 || cooldownSec > 0) return;

    hapticFeedback('tap');
    setSubmitting(true);
    setResult(null);
    try {
      const res = await submitBugReport({
        description,
        gameState,
        includeLog,
        clip: recordedClip,
        attachVideo: Boolean(recordedClip && attachVideo),
      });
      setResult(res);
      if (res.ok) {
        hapticFeedback('ability');
        setDescription('');
        setCooldownSec(45);
      } else if (res.cooldownRemainingSec) {
        setCooldownSec(res.cooldownRemainingSec);
      }
    } finally {
      setSubmitting(false);
    }
  };

  const handleCopyManual = async () => {
    const text = formatBugReportMessage({
      description: description.trim() || '(опишите проблему)',
      gameState,
      includeLog,
    });
    const res = await shareOrCopy({ text }, { preferNativeShare: false });
    if (res === 'copied') {
      hapticFeedback('tap');
      setCopiedReport(true);
      window.setTimeout(() => setCopiedReport(false), 2000);
    }
  };

  const handleDownloadVideo = () => {
    if (!recordedClip) return;
    hapticFeedback('tap');
    downloadRecordedClip(recordedClip);
  };

  return (
    <div
      className="fixed inset-0 z-[60] flex items-center justify-center bg-slate-950/85 p-2.5 backdrop-blur-md sm:p-4"
      onClick={(e) => {
        if (e.target === e.currentTarget) {
          hapticFeedback('tap');
          onClose();
        }
      }}
    >
      <div
        data-testid="bug-report-modal"
        role="dialog"
        aria-modal="true"
        aria-label="Сообщить о баге"
        className="arcade-scroll max-h-[calc(100dvh-1.5rem)] w-full max-w-lg overflow-y-auto rounded-3xl border border-bb-border bg-bb-card p-4 shadow-2xl sm:p-6"
      >
        {/* Header */}
        <div className="flex items-center justify-between gap-2 border-b border-bb-border pb-3">
          <div className="flex items-center gap-2.5">
            <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-rose-500/15 text-rose-400 ring-1 ring-rose-400/40">
              <Bug className="h-5 w-5" />
            </div>
            <div>
              <h2 className="text-base font-black text-bb-text sm:text-lg">Сообщить о баге</h2>
              <p className="text-[11px] text-bb-muted">
                Слово <strong className="text-rose-300">БАГ</strong> и тех-инфо подставляются автоматически
              </p>
            </div>
          </div>
          <button
            type="button"
            data-testid="close-bug-report-btn"
            aria-label="Закрыть форму бага"
            onClick={() => {
              hapticFeedback('tap');
              onClose();
            }}
            className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl border border-bb-border bg-bb-inset text-bb-muted transition hover:border-bb-accent hover:text-bb-text cursor-pointer"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="mt-4 space-y-3.5">
          <div>
            <label
              htmlFor="bug-description-input"
              className="mb-1.5 flex items-center justify-between text-xs font-bold text-bb-text"
            >
              <span>Опишите, что произошло</span>
              <span className="rounded bg-rose-500/15 px-1.5 py-0.5 font-mono text-[10px] font-black text-rose-300">
                Префикс: БАГ
              </span>
            </label>
            <textarea
              id="bug-description-input"
              data-testid="bug-report-textarea"
              rows={4}
              maxLength={1800}
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              placeholder="Например: после события «Праздник» при ходе Снайпером кнопка способности не сбросилась..."
              className="w-full rounded-xl border border-bb-border bg-bb-inset p-3 text-xs leading-relaxed text-bb-text placeholder:text-bb-muted/70 focus:border-bb-accent focus:outline-none"
            />
          </div>

          {/* Attachments */}
          <div className="space-y-2 rounded-2xl border border-bb-border bg-bb-inset p-3">
            {recordedClip ? (
              <div className="flex flex-wrap items-center justify-between gap-2">
                <label className="flex items-center gap-2 text-xs font-semibold text-bb-text cursor-pointer">
                  <input
                    type="checkbox"
                    data-testid="bug-attach-video-checkbox"
                    checked={attachVideo}
                    onChange={(e) => setAttachVideo(e.target.checked)}
                    className="h-4 w-4 rounded accent-rose-500"
                  />
                  <Video className="h-4 w-4 shrink-0 text-emerald-400" />
                  <span>
                    Прикрепить запись ({formatRecordingClock(recordedClip.durationMs)} •{' '}
                    {formatBytes(recordedClip.sizeBytes)})
                  </span>
                </label>
                <button
                  type="button"
                  data-testid="bug-download-video-btn"
                  onClick={handleDownloadVideo}
                  className="inline-flex items-center gap-1 rounded-lg border border-bb-border bg-bb-card px-2 py-1 text-[10.5px] font-bold text-bb-text transition hover:border-bb-accent cursor-pointer"
                >
                  <Download className="h-3 w-3" />
                  Скачать
                </button>
              </div>
            ) : (
              <div className="flex items-center gap-2 text-[11px] text-bb-muted">
                <Video className="h-3.5 w-3.5 shrink-0" />
                <span>
                  Видеозаписи партии нет. Во время матча нажмите кнопку <strong className="text-rose-300">REC</strong> в шапке, чтобы записать баг.
                </span>
              </div>
            )}

            <label className="flex items-center gap-2 text-xs font-semibold text-bb-text cursor-pointer">
              <input
                type="checkbox"
                data-testid="bug-attach-log-checkbox"
                checked={includeLog}
                onChange={(e) => setIncludeLog(e.target.checked)}
                className="h-4 w-4 rounded accent-bb-accent"
              />
              <span>Прикрепить лог последних ходов и настройки матча</span>
            </label>
          </div>

          {/* Status Feedback */}
          {result && (
            <div
              data-testid="bug-report-result"
              className={`rounded-2xl border p-3 text-xs leading-relaxed ${
                result.ok
                  ? 'border-emerald-500/45 bg-emerald-950/30 text-emerald-200'
                  : 'border-amber-500/45 bg-amber-950/30 text-amber-200'
              }`}
            >
              <div className="flex items-start gap-2">
                {result.ok ? (
                  <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-emerald-400" />
                ) : (
                  <AlertCircle className="mt-0.5 h-4 w-4 shrink-0 text-amber-400" />
                )}
                <div className="space-y-1.5">
                  {result.ok ? (
                    <>
                      <div className="font-black">
                        Репорт отправлен (
                        {result.channel === 'telegram' ? 'Telegram' : 'Web3Forms'})!
                      </div>
                      {result.videoAttached && (
                        <div>Видеозапись партии успешно прикреплена.</div>
                      )}
                      {result.videoFallbackNotice && recordedClip && (
                        <div className="space-y-1.5">
                          <div>
                            Текст и тех-данные доставлены через резервный канал Web3Forms, но видео
                            не удалось отправить в Telegram. Скачайте запись, чтобы прислать её вручную:
                          </div>
                          <button
                            type="button"
                            onClick={handleDownloadVideo}
                            className="inline-flex items-center gap-1 rounded-lg bg-emerald-500 px-2.5 py-1 text-[11px] font-black text-slate-950 cursor-pointer"
                          >
                            <Download className="h-3.5 w-3.5" />
                            Скачать видео ({formatBytes(recordedClip.sizeBytes)})
                          </button>
                        </div>
                      )}
                    </>
                  ) : (
                    <div>{result.error}</div>
                  )}
                </div>
              </div>
            </div>
          )}

          {/* Action Buttons */}
          <div className="flex flex-wrap items-center gap-2 pt-1">
            <button
              type="submit"
              data-testid="bug-report-submit-btn"
              disabled={submitting || description.trim().length < 3 || cooldownSec > 0}
              className="bb-btn-primary inline-flex min-h-[42px] flex-1 items-center justify-center gap-1.5 rounded-xl px-4 py-2 text-xs font-black uppercase tracking-wider transition disabled:cursor-not-allowed disabled:opacity-45 cursor-pointer"
            >
              {submitting ? (
                <>
                  <Loader2 className="h-4 w-4 animate-spin" />
                  Отправка...
                </>
              ) : cooldownSec > 0 ? (
                <>Подождите {cooldownSec}с</>
              ) : (
                <>
                  <Send className="h-3.5 w-3.5" />
                  Отправить баг
                </>
              )}
            </button>

            <button
              type="button"
              data-testid="bug-report-copy-btn"
              onClick={handleCopyManual}
              className="inline-flex min-h-[42px] items-center justify-center gap-1.5 rounded-xl border border-bb-border bg-bb-inset px-3 py-2 text-xs font-bold text-bb-text transition hover:border-bb-accent cursor-pointer"
            >
              {copiedReport ? (
                <>
                  <Check className="h-3.5 w-3.5 text-emerald-400" />
                  Скопировано
                </>
              ) : (
                <>
                  <Copy className="h-3.5 w-3.5" />
                  Копировать
                </>
              )}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
};

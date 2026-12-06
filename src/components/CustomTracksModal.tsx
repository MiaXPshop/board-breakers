import React, { useCallback, useEffect, useRef, useState } from 'react';
import {
  CustomTrackCategory,
  CustomTrackMeta,
  formatTrackBytes,
} from '../audio/customTracksDb';
import { soundEngine } from '../audio/soundEngine';
import { hapticFeedback, useBackHandler } from '../platform/device';
import {
  AlertCircle,
  FolderPlus,
  HardDrive,
  Music,
  Play,
  Square,
  Trash2,
  X,
} from 'lucide-react';

interface CustomTracksModalProps {
  open: boolean;
  onClose: () => void;
}

const CATEGORY_OPTIONS: ReadonlyArray<{ id: CustomTrackCategory; label: string }> = [
  { id: 'all', label: 'Все режимы' },
  { id: 'menu', label: 'Меню' },
  { id: 'chess', label: 'Шахматы' },
  { id: 'boss', label: 'Босс-рейд' },
];

export const CustomTracksModal: React.FC<CustomTracksModalProps> = ({ open, onClose }) => {
  const [tracks, setTracks] = useState<CustomTrackMeta[]>(() => [...soundEngine.getCustomTracks()]);
  const [uploadCategory, setUploadCategory] = useState<CustomTrackCategory>('all');
  const [busy, setBusy] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [previewTrackId, setPreviewTrackId] = useState<string | null>(null);

  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const previewAudioRef = useRef<HTMLAudioElement | null>(null);
  const previewUrlRef = useRef<string | null>(null);

  const stopPreview = useCallback((resumeBgm = true) => {
    if (previewAudioRef.current) {
      try {
        previewAudioRef.current.pause();
        previewAudioRef.current.src = '';
      } catch {
        // ignore
      }
      previewAudioRef.current = null;
    }
    if (previewUrlRef.current) {
      try {
        URL.revokeObjectURL(previewUrlRef.current);
      } catch {
        // ignore
      }
      previewUrlRef.current = null;
    }
    setPreviewTrackId(null);
    if (resumeBgm) {
      soundEngine.resumeMusicAfterPreview();
    }
  }, []);

  const handleClose = useCallback(() => {
    stopPreview(true);
    onClose();
  }, [onClose, stopPreview]);

  useBackHandler(open, handleClose, 55);

  useEffect(() => {
    if (!open) {
      stopPreview(true);
      return;
    }
    setTracks([...soundEngine.getCustomTracks()]);
    void soundEngine.refreshCustomTracks().then((list) => setTracks([...list]));
    const unsub = soundEngine.subscribe(() => {
      setTracks([...soundEngine.getCustomTracks()]);
    });
    return () => {
      unsub();
    };
  }, [open, stopPreview]);

  useEffect(() => {
    return () => {
      stopPreview(true);
    };
  }, [stopPreview]);

  const handleFilesSelected = async (fileList: FileList | null) => {
    if (!fileList || fileList.length === 0) return;
    setBusy(true);
    setErrorMsg(null);
    try {
      const inputs = Array.from(fileList).map((f) => ({
        name: f.name,
        blob: f,
        mimeType: f.type,
      }));
      const res = await soundEngine.addCustomTracks(inputs, uploadCategory);
      setTracks([...soundEngine.getCustomTracks()]);
      if (res.errors.length > 0) {
        setErrorMsg(res.errors[0]);
      }
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Не удалось добавить треки.');
    } finally {
      setBusy(false);
      if (fileInputRef.current) {
        fileInputRef.current.value = '';
      }
    }
  };

  const handleTogglePreview = async (track: CustomTrackMeta) => {
    hapticFeedback('tap');
    if (previewTrackId === track.id) {
      stopPreview(true);
      return;
    }
    stopPreview(false);
    setErrorMsg(null);

    try {
      const blob = await soundEngine.getCustomTrackBlob(track.id);
      if (!blob) {
        setErrorMsg('Файл недоступен в хранилище — возможно, он был удалён браузером.');
        await soundEngine.refreshCustomTracks();
        soundEngine.resumeMusicAfterPreview();
        return;
      }

      soundEngine.pauseMusicForPreview();
      const url = URL.createObjectURL(blob);
      const audio = new Audio(url);
      audio.volume = Math.max(0.2, soundEngine.getSettings().musicVolume);
      previewUrlRef.current = url;
      previewAudioRef.current = audio;
      setPreviewTrackId(track.id);

      audio.addEventListener('ended', () => {
        stopPreview(true);
      });
      audio.addEventListener('error', () => {
        setErrorMsg(`Не удалось воспроизвести «${track.name}». Проверьте формат аудиофайла.`);
        stopPreview(true);
      });

      await audio.play();
    } catch {
      setErrorMsg(`Не удалось воспроизвести превью «${track.name}».`);
      stopPreview(true);
    }
  };

  const handleDelete = async (id: string) => {
    hapticFeedback('tap');
    if (previewTrackId === id) {
      stopPreview(true);
    }
    await soundEngine.deleteCustomTrack(id);
    setTracks([...soundEngine.getCustomTracks()]);
  };

  const handleCategoryChange = async (id: string, category: CustomTrackCategory) => {
    hapticFeedback('tap');
    await soundEngine.updateCustomTrackCategory(id, category);
    setTracks([...soundEngine.getCustomTracks()]);
  };

  const handleClearAll = async () => {
    hapticFeedback('tap');
    stopPreview(true);
    await soundEngine.clearCustomTracks();
    setTracks([]);
  };

  if (!open) return null;

  const totalBytes = tracks.reduce((sum, t) => sum + (t.sizeBytes || 0), 0);

  return (
    <div
      data-testid="custom-tracks-modal"
      role="dialog"
      aria-modal="true"
      aria-label="Мои треки"
      className="fixed inset-0 z-[60] flex items-center justify-center bg-black/80 p-2.5 backdrop-blur-sm sm:p-4"
      onClick={(e) => {
        if (e.target === e.currentTarget) handleClose();
      }}
    >
      <div className="arcade-scroll flex max-h-[calc(100dvh-1.5rem)] w-full max-w-lg flex-col overflow-hidden rounded-3xl border border-cyan-500/45 bg-bb-card shadow-2xl">
        {/* Header */}
        <div className="flex items-center justify-between gap-2 border-b border-bb-border px-4 py-3">
          <div className="flex min-w-0 items-center gap-2">
            <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-fuchsia-500/20 text-fuchsia-300 ring-1 ring-fuchsia-400/40">
              <Music className="h-4 w-4" />
            </div>
            <div className="min-w-0">
              <h2 className="truncate text-sm font-black text-bb-text sm:text-base">
                Мои треки ({tracks.length})
              </h2>
              <p className="truncate text-[10.5px] text-bb-muted">
                .mp3, .wav, .ogg, .m4a • Локально (не в P2P)
              </p>
            </div>
          </div>
          <button
            type="button"
            data-testid="custom-tracks-close-btn"
            aria-label="Закрыть «Мои треки»"
            onClick={handleClose}
            className="flex h-8 w-8 shrink-0 items-center justify-center rounded-xl border border-bb-border bg-bb-inset text-bb-muted transition hover:border-cyan-400 hover:text-bb-text cursor-pointer"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        {/* Upload Bar */}
        <div className="border-b border-bb-border bg-bb-inset/75 p-3.5 space-y-2.5">
          <div className="flex flex-wrap items-center justify-between gap-1.5">
            <span className="text-[11px] font-bold text-bb-muted">Категория загрузки:</span>
            <div className="flex flex-wrap gap-1">
              {CATEGORY_OPTIONS.map((opt) => (
                <button
                  key={opt.id}
                  type="button"
                  data-testid={`upload-cat-${opt.id}`}
                  onClick={() => {
                    hapticFeedback('tap');
                    setUploadCategory(opt.id);
                  }}
                  className={`min-h-[28px] rounded-lg px-2 py-0.5 text-[10.5px] font-bold transition cursor-pointer ${
                    uploadCategory === opt.id
                      ? 'bg-fuchsia-500 text-white'
                      : 'border border-bb-border bg-bb-card text-bb-muted hover:text-bb-text'
                  }`}
                >
                  {opt.label}
                </button>
              ))}
            </div>
          </div>

          <input
            ref={fileInputRef}
            data-testid="custom-tracks-file-input"
            type="file"
            multiple
            accept=".mp3,.wav,.ogg,.m4a,audio/mpeg,audio/wav,audio/ogg,audio/mp4,audio/x-m4a"
            onChange={(e) => void handleFilesSelected(e.target.files)}
            className="hidden"
          />
          <button
            type="button"
            data-testid="custom-tracks-upload-btn"
            disabled={busy}
            onClick={() => {
              hapticFeedback('tap');
              fileInputRef.current?.click();
            }}
            className="bb-btn-primary inline-flex min-h-[40px] w-full items-center justify-center gap-2 rounded-xl px-3 py-2 text-xs font-black transition disabled:opacity-60 cursor-pointer"
          >
            <FolderPlus className="h-4 w-4 shrink-0" />
            <span>{busy ? 'Сохранение в IndexedDB...' : 'Добавить аудиофайлы (до 50 МБ)'}</span>
          </button>

          {errorMsg && (
            <div
              role="alert"
              data-testid="custom-tracks-error"
              className="flex items-start gap-2 rounded-xl border border-rose-500/45 bg-rose-950/40 px-2.5 py-2 text-[11px] text-rose-200"
            >
              <AlertCircle className="mt-0.5 h-3.5 w-3.5 shrink-0 text-rose-400" />
              <span>{errorMsg}</span>
            </div>
          )}
        </div>

        {/* Track List */}
        <div className="arcade-scroll flex-1 space-y-2 overflow-y-auto p-3.5">
          {tracks.length === 0 ? (
            <div className="rounded-2xl border border-dashed border-bb-border bg-bb-inset/60 px-4 py-6 text-center">
              <Music className="mx-auto h-7 w-7 text-bb-muted/60" />
              <p className="mt-2 text-xs font-bold text-bb-text">Пока нет своих треков</p>
              <p className="mt-1 text-[11px] leading-relaxed text-bb-muted">
                Добавьте любимую музыку (.mp3, .wav, .ogg, .m4a), выберите режим «Общий» или «Свои»
                в меню Аудио — и играйте под свой саундтрек.
              </p>
            </div>
          ) : (
            tracks.map((track) => {
              const isPreviewing = previewTrackId === track.id;
              return (
                <div
                  key={track.id}
                  data-testid={`custom-track-row-${track.id}`}
                  className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-bb-border bg-bb-inset px-2.5 py-2"
                >
                  <div className="flex min-w-0 flex-1 items-center gap-2">
                    <button
                      type="button"
                      data-testid={`preview-track-${track.id}`}
                      aria-label={isPreviewing ? `Остановить ${track.name}` : `Прослушать ${track.name}`}
                      onClick={() => void handleTogglePreview(track)}
                      className={`flex h-8 w-8 shrink-0 items-center justify-center rounded-lg border transition cursor-pointer ${
                        isPreviewing
                          ? 'border-fuchsia-400 bg-fuchsia-500/25 text-fuchsia-200'
                          : 'border-bb-border bg-bb-card text-bb-accent hover:border-bb-accent'
                      }`}
                    >
                      {isPreviewing ? (
                        <Square className="h-3 w-3 fill-current" />
                      ) : (
                        <Play className="h-3.5 w-3.5 fill-current" />
                      )}
                    </button>
                    <div className="min-w-0 flex-1">
                      <div className="truncate text-xs font-bold text-bb-text" title={track.name}>
                        {track.name}
                      </div>
                      <div className="text-[10px] text-bb-muted">
                        {formatTrackBytes(track.sizeBytes)}
                      </div>
                    </div>
                  </div>

                  <div className="flex shrink-0 items-center gap-1.5">
                    <select
                      aria-label={`Категория для ${track.name}`}
                      value={track.category}
                      onChange={(e) =>
                        void handleCategoryChange(track.id, e.target.value as CustomTrackCategory)
                      }
                      className="min-h-[30px] rounded-lg border border-bb-border bg-bb-card px-1.5 py-0.5 text-[10.5px] font-bold text-bb-text focus:border-cyan-400 focus:outline-none cursor-pointer"
                    >
                      {CATEGORY_OPTIONS.map((opt) => (
                        <option key={opt.id} value={opt.id}>
                          {opt.label}
                        </option>
                      ))}
                    </select>

                    <button
                      type="button"
                      data-testid={`delete-track-${track.id}`}
                      aria-label={`Удалить ${track.name}`}
                      onClick={() => void handleDelete(track.id)}
                      className="flex h-8 w-8 items-center justify-center rounded-lg border border-rose-500/35 bg-rose-950/30 text-rose-300 transition hover:border-rose-400 hover:bg-rose-900/40 cursor-pointer"
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                    </button>
                  </div>
                </div>
              );
            })
          )}
        </div>

        {/* Footer Storage Info */}
        <div className="flex flex-wrap items-center justify-between gap-2 border-t border-bb-border bg-bb-inset/70 px-4 py-2.5 text-[10.5px] text-bb-muted">
          <span className="inline-flex items-center gap-1.5">
            <HardDrive className="h-3.5 w-3.5 text-cyan-400" />
            <span>
              IndexedDB: {tracks.length} трек(а) · {formatTrackBytes(totalBytes)}
            </span>
          </span>
          {tracks.length >= 2 && (
            <button
              type="button"
              data-testid="custom-tracks-clear-all"
              onClick={() => void handleClearAll()}
              className="font-bold text-rose-400 underline underline-offset-2 hover:text-rose-300 cursor-pointer"
            >
              Удалить все
            </button>
          )}
        </div>
      </div>
    </div>
  );
};

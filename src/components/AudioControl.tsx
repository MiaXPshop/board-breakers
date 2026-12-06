import React, { useEffect, useRef, useState } from 'react';
import {
  AudioSettings,
  MusicMood,
  PlaylistSource,
  SfxVariantIndex,
  SfxVariantMode,
  SoundPack,
  TrackChoice,
  TrackIndex,
} from '../audio/audioSettings';
import { soundEngine } from '../audio/soundEngine';
import { SfxName } from '../engine/types';
import {
  hapticFeedback,
  isHapticsEnabled,
  isHapticsSupported,
  setHapticsEnabled,
  subscribeHapticsPreference,
  useBackHandler,
} from '../platform/device';
import { CustomTracksModal } from './CustomTracksModal';
import {
  ChevronDown,
  Disc3,
  FileMusic,
  Flame,
  Music,
  Play,
  Shuffle,
  Sliders,
  Sparkles,
  Vibrate,
  Volume2,
  VolumeX,
  X,
  Zap,
} from 'lucide-react';

const MOOD_LABELS: Record<MusicMood, string> = {
  menu: 'Меню',
  chess: 'Шахматы',
  boss: 'Босс-файт',
};

const SHOWCASE_LABELS: Partial<Record<SfxName, string>> = {
  sandevistan: 'Сандевистан',
  silentSlash: 'Тихий удар',
  laser: 'Лазер',
  bossHit: 'Удар по боссу',
};

const TRACK_INDICES: readonly TrackIndex[] = [0, 1, 2, 3, 4, 5];
const SFX_VARIANT_INDICES: readonly SfxVariantIndex[] = [0, 1, 2];

/**
 * Compact header audio trigger opening a responsive neon panel:
 * - Desktop (>= sm): anchored dropdown below button (sm:w-80 sm:right-0)
 * - Mobile (< sm): centered floating dialog within viewport + dimming backdrop (zero horizontal overflow!)
 * - Independent Music mute + volume slider + track switcher (1 / 2 / 3 / Random)
 * - Independent SFX mute + volume slider + Sound Pack toggle + Variant selector (Случ. | 1 | 2 | 3)
 * - Optional Haptics toggle (ONLY shown when navigator.vibrate is genuinely supported!)
 * Closes cleanly on outside click, Escape key, or unified Back stack.
 */
const PLAYLIST_SOURCES: ReadonlyArray<{ id: PlaylistSource; label: string; title: string }> = [
  { id: 'builtin', label: 'Игра', title: 'Только 6 встроенных треков' },
  { id: 'mixed', label: 'Общий', title: 'Встроенные треки вперемешку со своими' },
  { id: 'custom', label: 'Свои', title: 'Только добавленные пользовательские треки' },
];

export const AudioControl: React.FC = () => {
  const [open, setOpen] = useState(false);
  const [customModalOpen, setCustomModalOpen] = useState(false);
  const [settings, setSettings] = useState<AudioSettings>(() => soundEngine.getSettings());
  const [hapticsOn, setHapticsOn] = useState<boolean>(() => isHapticsEnabled());
  const [, setSyncTick] = useState(0);
  const containerRef = useRef<HTMLDivElement | null>(null);
  const hapticsSupported = isHapticsSupported();

  useEffect(() => {
    const unsubAudio = soundEngine.subscribe((next) => {
      setSettings(next);
      setSyncTick((n) => n + 1);
    });
    const unsubHaptics = subscribeHapticsPreference(setHapticsOn);
    return () => {
      unsubAudio();
      unsubHaptics();
    };
  }, []);

  // Unified Back stack (Escape now / hardware Back in future Capacitor app)
  useBackHandler(open, () => setOpen(false), 50);

  // Close popover on outside click (keep open when CustomTracksModal is active)
  useEffect(() => {
    if (!open || customModalOpen) return;

    const handleMouseDown = (e: MouseEvent) => {
      if (containerRef.current && !containerRef.current.contains(e.target as Node)) {
        setOpen(false);
      }
    };

    document.addEventListener('mousedown', handleMouseDown);
    return () => {
      document.removeEventListener('mousedown', handleMouseDown);
    };
  }, [open, customModalOpen]);

  const allMuted = settings.musicMuted && settings.sfxMuted;
  const mood = soundEngine.getCurrentMood();
  const bossIntense = soundEngine.isBossIntense();
  const trackCatalog = soundEngine.getTrackCatalog(mood);
  const activeTrack = soundEngine.getActiveTrackMeta(mood);
  const playlistSource = settings.playlistSource;
  const allCustomTracks = soundEngine.getCustomTracks();
  const moodCustomTracks = soundEngine.getCustomTracksForMood(mood);
  const customFallbackActive = soundEngine.isCustomFallbackActive(mood);
  const musicPlaybackMode = soundEngine.getMusicPlaybackMode();
  const isSequencerFallback = musicPlaybackMode === 'sequencer';
  const trackChoice: TrackChoice = settings.trackSelection[mood];
  const sfxVariantMode: SfxVariantMode = settings.sfxVariantMode;
  const lastPreview = soundEngine.getLastPreviewedSfx();
  const lastVariantIdx = soundEngine.getLastSfxVariantIndex();

  const handleToggleOpen = () => {
    soundEngine.unlockAudio();
    hapticFeedback('tap');
    setOpen((prev) => !prev);
  };

  const handleSelectPack = (pack: SoundPack) => {
    soundEngine.unlockAudio();
    hapticFeedback('tap');
    soundEngine.setSoundPack(pack, true);
  };

  const handleSelectTrack = (choice: TrackChoice) => {
    // Call setTrackChoice directly so deck.play() runs synchronously once for the exact chosen MP3
    // inside this click gesture (without first starting & aborting the previous random track!)
    hapticFeedback('tap');
    soundEngine.setTrackChoice(mood, choice);
  };

  const handleSelectSfxVariant = (mode: SfxVariantMode) => {
    soundEngine.unlockAudio();
    hapticFeedback('tap');
    const shouldPreview = mode !== 'random' && !settings.sfxMuted;
    soundEngine.setSfxVariantMode(mode, shouldPreview);
  };

  const handleTestSfx = () => {
    soundEngine.unlockAudio();
    hapticFeedback('ability');
    if (settings.sfxMuted) {
      soundEngine.setSfxMuted(false);
    }
    soundEngine.playNextShowcaseSfx();
  };

  const handleTestSandevistan = () => {
    soundEngine.unlockAudio();
    hapticFeedback('heavy');
    if (settings.sfxMuted) {
      soundEngine.setSfxMuted(false);
    }
    soundEngine.playShowcaseSfx('sandevistan');
  };

  const handleToggleHaptics = () => {
    const next = !hapticsOn;
    setHapticsEnabled(next);
    if (next) hapticFeedback('tap');
  };

  return (
    <div ref={containerRef} className="relative">
      <button
        type="button"
        data-testid="audio-menu-btn"
        aria-expanded={open}
        aria-haspopup="dialog"
        aria-label="Настройки аудио"
        onClick={handleToggleOpen}
        className={`inline-flex min-h-[36px] items-center gap-1 rounded-xl border px-2 py-1.5 text-xs font-bold transition sm:min-h-[38px] sm:gap-2 sm:px-3 cursor-pointer ${
          open
            ? 'border-cyan-400/75 bg-obsidian-900 bg-gradient-to-br from-cyan-950/60 to-cyan-950/40 text-cyan-200 shadow-[0_0_16px_rgba(34,211,238,0.22)]'
            : 'border-slate-700 bg-obsidian-900 text-slate-200 hover:border-cyan-400/60 hover:text-cyan-200'
        }`}
      >
        {allMuted ? (
          <VolumeX className="h-4 w-4 shrink-0 text-rose-400" />
        ) : (
          <Volume2 className="h-4 w-4 shrink-0 text-cyan-400" />
        )}
        <span className="hidden sm:inline">Аудио</span>
        <span
          className={`hidden rounded px-1.5 py-0.5 text-[10px] font-black uppercase sm:inline ${
            settings.soundPack === 'epic'
              ? 'bg-fuchsia-500/20 text-fuchsia-300 ring-1 ring-fuchsia-400/35'
              : 'bg-amber-500/20 text-amber-300 ring-1 ring-amber-400/35'
          }`}
        >
          {settings.soundPack === 'epic' ? 'Эпик' : 'Классика'}
        </span>
        <ChevronDown
          className={`hidden h-3.5 w-3.5 text-slate-400 transition-transform min-[400px]:inline ${open ? 'rotate-180' : ''}`}
        />
      </button>

      {open && (
        <>
          {/* Mobile dimming backdrop (< sm) */}
          <div
            className="fixed inset-0 z-40 bg-slate-950/65 backdrop-blur-[2px] sm:hidden"
            onClick={() => setOpen(false)}
            aria-hidden="true"
          />

          <div
            data-testid="audio-dropdown"
            role="dialog"
            aria-label="Настройки аудио"
            className="arcade-scroll fixed inset-x-3 top-[max(3.5rem,calc(env(safe-area-inset-top)+3rem))] z-50 mx-auto max-h-[calc(100dvh-4.75rem)] w-auto max-w-[360px] overflow-y-auto rounded-2xl border border-cyan-500/40 bg-obsidian-900/98 p-4 shadow-[0_12px_45px_rgba(0,0,0,0.8),0_0_25px_rgba(34,211,238,0.18)] backdrop-blur-md sm:absolute sm:inset-auto sm:top-auto sm:right-0 sm:mx-0 sm:mt-2 sm:max-h-none sm:w-80 sm:overflow-visible"
          >
            {/* Header */}
            <div className="flex items-center justify-between gap-2 border-b border-slate-800 pb-2.5">
              <span className="inline-flex items-center gap-1.5 text-xs font-black uppercase tracking-wider text-cyan-300">
                <Sliders className="h-3.5 w-3.5" />
                Настройки звука
              </span>
              <div className="flex items-center gap-1.5">
                <span
                  data-testid="audio-mood-badge"
                  className="inline-flex items-center gap-1 rounded-full bg-slate-950 px-2 py-0.5 text-[10px] font-bold text-slate-300 ring-1 ring-slate-700"
                >
                  {bossIntense && <Flame className="h-3 w-3 text-rose-400" />}
                  {MOOD_LABELS[mood]}
                </span>
                <button
                  type="button"
                  aria-label="Закрыть настройки звука"
                  onClick={() => setOpen(false)}
                  className="flex h-7 w-7 items-center justify-center rounded-lg border border-slate-700 bg-slate-900 text-slate-300 sm:hidden cursor-pointer"
                >
                  <X className="h-3.5 w-3.5" />
                </button>
              </div>
            </div>

            {/* Music Control */}
            <div className="mt-3 space-y-2.5">
              <div className="flex items-center justify-between">
                <div className="flex items-center gap-1.5 text-xs font-bold text-slate-200">
                  <Music className="h-3.5 w-3.5 text-fuchsia-400" />
                  <span>Музыка</span>
                </div>
                <div className="flex items-center gap-2">
                  <span className="font-mono text-[11px] text-slate-400">
                    {settings.musicMuted ? 'Выкл' : `${Math.round(settings.musicVolume * 100)}%`}
                  </span>
                  <button
                    type="button"
                    data-testid="music-mute-btn"
                    onClick={() => {
                      hapticFeedback('tap');
                      soundEngine.toggleMusicMuted();
                    }}
                    className={`min-h-[28px] rounded-lg px-2.5 py-0.5 text-[10px] font-black uppercase transition cursor-pointer ${
                      settings.musicMuted
                        ? 'bg-rose-500/20 text-rose-300 ring-1 ring-rose-500/45 hover:bg-rose-500/30'
                        : 'bg-emerald-500/20 text-emerald-300 ring-1 ring-emerald-400/45 hover:bg-emerald-500/30'
                    }`}
                  >
                    {settings.musicMuted ? 'Выкл' : 'Вкл'}
                  </button>
                </div>
              </div>

              <input
                type="range"
                data-testid="music-volume-slider"
                aria-label="Громкость музыки"
                min={0}
                max={100}
                value={Math.round(settings.musicVolume * 100)}
                onChange={(e) => {
                  soundEngine.unlockAudio();
                  const val = Number(e.target.value) / 100;
                  if (val > 0 && settings.musicMuted) {
                    soundEngine.setMusicMuted(false);
                  }
                  soundEngine.setMusicVolume(val);
                }}
                className="arcade-slider h-1.5 w-full cursor-pointer appearance-none rounded-lg bg-slate-800 accent-fuchsia-400"
              />

              {/* Playlist Source Switch (Игра | Общий | Свои) + "Мои треки" */}
              <div className="flex items-center justify-between gap-1.5">
                <div
                  data-testid="playlist-source-switch"
                  className="grid flex-1 grid-cols-3 gap-1 rounded-xl border border-slate-800 bg-slate-950/90 p-0.5"
                >
                  {PLAYLIST_SOURCES.map((src) => (
                    <button
                      key={src.id}
                      type="button"
                      data-testid={`playlist-source-${src.id}`}
                      title={src.title}
                      onClick={() => {
                        soundEngine.unlockAudio();
                        hapticFeedback('tap');
                        soundEngine.setPlaylistSource(src.id);
                      }}
                      className={`min-h-[28px] rounded-lg px-1.5 py-0.5 text-[10px] font-black transition cursor-pointer ${
                        playlistSource === src.id
                          ? 'bg-fuchsia-500/30 text-fuchsia-100 ring-1 ring-fuchsia-400/65'
                          : 'text-slate-400 hover:text-slate-200'
                      }`}
                    >
                      {src.label}
                    </button>
                  ))}
                </div>
                <button
                  type="button"
                  data-testid="open-custom-tracks-btn"
                  onClick={() => {
                    soundEngine.unlockAudio();
                    hapticFeedback('tap');
                    setCustomModalOpen(true);
                  }}
                  className="inline-flex min-h-[30px] shrink-0 items-center gap-1 rounded-xl border border-cyan-500/45 bg-cyan-950/45 px-2 py-1 text-[10px] font-black text-cyan-200 transition hover:border-cyan-400 hover:bg-cyan-900/55 cursor-pointer"
                >
                  <FileMusic className="h-3 w-3 shrink-0" />
                  <span>Мои ({allCustomTracks.length})</span>
                </button>
              </div>

              {customFallbackActive && (
                <div
                  data-testid="custom-fallback-hint"
                  className="rounded-lg border border-amber-400/40 bg-amber-950/35 px-2 py-1 text-[10px] leading-snug text-amber-200"
                >
                  Нет своих треков для «{MOOD_LABELS[mood]}» — играет встроенная музыка. Добавьте
                  треки в «Мои».
                </div>
              )}

              {/* Per-mode Track Selector + Active Track Title */}
              <div className="rounded-xl border border-slate-800/90 bg-slate-950/75 p-2">
                <div className="mb-1.5 flex items-center justify-between gap-2">
                  <span
                    data-testid="active-track-title"
                    title={
                      isSequencerFallback
                        ? 'Резервный синтезатор (MP3 не загрузился)'
                        : `${activeTrack.title} — ${activeTrack.artist}`
                    }
                    className={`inline-flex min-w-0 items-center gap-1.5 truncate text-[11px] font-semibold ${
                      isSequencerFallback ? 'text-amber-300' : 'text-fuchsia-200'
                    }`}
                  >
                    <Disc3
                      className={`h-3.5 w-3.5 shrink-0 ${
                        isSequencerFallback ? 'text-amber-400' : 'text-fuchsia-400'
                      } ${
                        !settings.musicMuted &&
                        settings.musicVolume > 0 &&
                        musicPlaybackMode !== 'stopped'
                          ? 'animate-spin'
                          : ''
                      }`}
                      style={{ animationDuration: '6s' }}
                    />
                    <span className="truncate">
                      {isSequencerFallback ? (
                        <>
                          Синтезатор
                          <span className="text-amber-200/75"> · резерв</span>
                        </>
                      ) : (
                        <>
                          {activeTrack.title}
                          <span className="text-slate-400"> · {activeTrack.artist}</span>
                        </>
                      )}
                    </span>
                  </span>
                  {isSequencerFallback ? (
                    <span
                      data-testid="music-fallback-badge"
                      className="shrink-0 rounded bg-amber-950/75 px-1.5 py-0.5 font-mono text-[9px] font-bold text-amber-300 ring-1 ring-amber-500/35"
                    >
                      SYNTH
                    </span>
                  ) : activeTrack.source === 'custom' ? (
                    <span
                      data-testid="custom-track-active-badge"
                      className="shrink-0 rounded bg-cyan-950/70 px-1.5 py-0.5 font-mono text-[9px] font-bold text-cyan-300 ring-1 ring-cyan-500/30"
                    >
                      СВОЙ
                    </span>
                  ) : (
                    activeTrack.bpm && (
                      <span className="shrink-0 rounded bg-fuchsia-950/70 px-1.5 py-0.5 font-mono text-[9px] font-bold text-fuchsia-300 ring-1 ring-fuchsia-500/25">
                        {activeTrack.bpm} BPM
                      </span>
                    )
                  )}
                </div>

                <div className="grid grid-cols-4 gap-1">
                  {(playlistSource !== 'custom' || customFallbackActive) &&
                    TRACK_INDICES.map((idx) => {
                      const meta = trackCatalog[idx];
                      const isSelected = trackChoice === idx;
                      const isActiveRandom =
                        trackChoice === 'random' &&
                        activeTrack.source !== 'custom' &&
                        activeTrack.index === idx;
                      return (
                        <button
                          key={idx}
                          type="button"
                          data-testid={`track-choice-${idx}`}
                          title={`${meta.title} — ${meta.artist}`}
                          onClick={() => handleSelectTrack(idx)}
                          className={`min-h-[32px] rounded-lg px-1.5 py-1 text-[10px] font-black transition cursor-pointer ${
                            isSelected
                              ? 'bg-fuchsia-500/30 text-fuchsia-100 ring-1 ring-fuchsia-400/70 shadow-[0_0_10px_rgba(217,70,239,0.28)]'
                              : isActiveRandom
                                ? 'bg-slate-800/90 text-fuchsia-300 ring-1 ring-fuchsia-500/35 hover:bg-slate-800'
                                : 'bg-slate-900/80 text-slate-400 hover:bg-slate-800 hover:text-slate-200'
                          }`}
                        >
                          Трек {idx + 1}
                        </button>
                      );
                    })}
                  <button
                    type="button"
                    data-testid="track-choice-random"
                    title="Случайный трек с автосменой после завершения (нажмите повторно для смены)"
                    onClick={() => handleSelectTrack('random')}
                    className={`${
                      playlistSource === 'custom' && !customFallbackActive ? 'col-span-4' : 'col-span-2'
                    } inline-flex min-h-[32px] items-center justify-center gap-1 rounded-lg px-1.5 py-1 text-[10px] font-black transition cursor-pointer ${
                      trackChoice === 'random'
                        ? 'bg-cyan-500/25 text-cyan-200 ring-1 ring-cyan-400/70 shadow-[0_0_10px_rgba(34,211,238,0.25)]'
                        : 'bg-slate-900/80 text-slate-400 hover:bg-slate-800 hover:text-slate-200'
                    }`}
                  >
                    <Shuffle className="h-3 w-3 shrink-0" />
                    <span>Случайный</span>
                  </button>
                </div>

                {/* Custom track quick chips when in 'mixed' or 'custom' mode */}
                {playlistSource !== 'builtin' && moodCustomTracks.length > 0 && (
                  <div className="mt-1.5 max-h-24 space-y-1 overflow-y-auto arcade-scroll border-t border-slate-800/80 pt-1.5">
                    {moodCustomTracks.map((ct) => {
                      const choiceKey = `custom:${ct.id}` as const;
                      const isSelected = trackChoice === choiceKey;
                      const isActiveRandom =
                        trackChoice === 'random' && activeTrack.customId === ct.id;
                      return (
                        <button
                          key={ct.id}
                          type="button"
                          data-testid={`custom-track-choice-${ct.id}`}
                          onClick={() => handleSelectTrack(choiceKey)}
                          className={`flex w-full items-center justify-between gap-2 rounded-lg px-2 py-1 text-left text-[10px] font-bold transition cursor-pointer ${
                            isSelected
                              ? 'bg-cyan-500/25 text-cyan-100 ring-1 ring-cyan-400/70'
                              : isActiveRandom
                                ? 'bg-slate-800/90 text-cyan-300 ring-1 ring-cyan-500/35'
                                : 'bg-slate-900/80 text-slate-300 hover:bg-slate-800'
                          }`}
                        >
                          <span className="truncate">♪ {ct.name}</span>
                          {isSelected && <span className="shrink-0 text-[9px] text-cyan-300">LOOP</span>}
                        </button>
                      );
                    })}
                  </div>
                )}
              </div>
            </div>

            {/* SFX Control */}
            <div className="mt-3.5 space-y-2">
              <div className="flex items-center justify-between">
                <div className="flex items-center gap-1.5 text-xs font-bold text-slate-200">
                  <Volume2 className="h-3.5 w-3.5 text-cyan-400" />
                  <span>Звуки (SFX)</span>
                </div>
                <div className="flex items-center gap-2">
                  <span className="font-mono text-[11px] text-slate-400">
                    {settings.sfxMuted ? 'Выкл' : `${Math.round(settings.sfxVolume * 100)}%`}
                  </span>
                  <button
                    type="button"
                    data-testid="sfx-mute-btn"
                    onClick={() => {
                      soundEngine.unlockAudio();
                      hapticFeedback('tap');
                      soundEngine.toggleSfxMuted();
                    }}
                    className={`min-h-[28px] rounded-lg px-2.5 py-0.5 text-[10px] font-black uppercase transition cursor-pointer ${
                      settings.sfxMuted
                        ? 'bg-rose-500/20 text-rose-300 ring-1 ring-rose-500/45 hover:bg-rose-500/30'
                        : 'bg-emerald-500/20 text-emerald-300 ring-1 ring-emerald-400/45 hover:bg-emerald-500/30'
                    }`}
                  >
                    {settings.sfxMuted ? 'Выкл' : 'Вкл'}
                  </button>
                </div>
              </div>
              <input
                type="range"
                data-testid="sfx-volume-slider"
                aria-label="Громкость звуков"
                min={0}
                max={100}
                value={Math.round(settings.sfxVolume * 100)}
                onChange={(e) => {
                  soundEngine.unlockAudio();
                  const val = Number(e.target.value) / 100;
                  if (val > 0 && settings.sfxMuted) {
                    soundEngine.setSfxMuted(false);
                  }
                  soundEngine.setSfxVolume(val);
                }}
                className="arcade-slider h-1.5 w-full cursor-pointer appearance-none rounded-lg bg-slate-800 accent-cyan-400"
              />
            </div>

            {/* Sound Pack Switch: Epic vs Classic + Variant Selector + Showcase SFX Test */}
            <div className="mt-4 border-t border-slate-800 pt-3">
              <div className="mb-2 flex items-center justify-between gap-2">
                <span className="inline-flex items-center gap-1.5 text-xs font-bold text-slate-200">
                  <Sparkles className="h-3.5 w-3.5 text-amber-400" />
                  Стиль звуков
                </span>
                <div className="flex items-center gap-1">
                  <button
                    type="button"
                    data-testid="sfx-test-sandevistan-btn"
                    title="Быстрый тест: Сандевистан"
                    onClick={handleTestSandevistan}
                    className="inline-flex min-h-[28px] items-center justify-center rounded-lg border border-amber-400/45 bg-amber-950/40 px-2 py-0.5 text-[10px] font-bold text-amber-300 transition hover:border-amber-300 hover:bg-amber-900/50 cursor-pointer"
                  >
                    <Zap className="h-3 w-3" />
                  </button>
                  <button
                    type="button"
                    data-testid="sfx-test-btn"
                    onClick={handleTestSfx}
                    className="inline-flex min-h-[28px] items-center gap-1 rounded-lg border border-cyan-500/45 bg-cyan-950/50 px-2 py-0.5 text-[10px] font-bold text-cyan-200 transition hover:border-cyan-400 hover:bg-cyan-900/60 cursor-pointer"
                  >
                    <Play className="h-2.5 w-2.5 fill-current" />
                    <span>Тест SFX</span>
                  </button>
                </div>
              </div>

              <div className="grid grid-cols-2 gap-1.5 rounded-xl border border-slate-800 bg-slate-950/90 p-1">
                <button
                  type="button"
                  data-testid="pack-epic-btn"
                  onClick={() => handleSelectPack('epic')}
                  className={`min-h-[36px] rounded-lg px-2.5 py-2 text-xs font-black uppercase tracking-wider transition cursor-pointer ${
                    settings.soundPack === 'epic'
                      ? 'bg-gradient-to-r from-fuchsia-600 to-cyan-500 text-white shadow-[0_0_14px_rgba(217,70,239,0.35)]'
                      : 'text-slate-400 hover:text-slate-200'
                  }`}
                >
                  Эпик
                </button>
                <button
                  type="button"
                  data-testid="pack-classic-btn"
                  onClick={() => handleSelectPack('classic')}
                  className={`min-h-[36px] rounded-lg px-2.5 py-2 text-xs font-black uppercase tracking-wider transition cursor-pointer ${
                    settings.soundPack === 'classic'
                      ? 'bg-gradient-to-r from-amber-500 to-orange-500 text-slate-950 shadow-[0_0_14px_rgba(245,158,11,0.35)]'
                      : 'text-slate-400 hover:text-slate-200'
                  }`}
                >
                  Классика
                </button>
              </div>

              {/* Epic SFX Variant Row (Случ. | 1 | 2 | 3) */}
              {settings.soundPack === 'epic' && (
                <div
                  data-testid="sfx-variant-row"
                  className="mt-2.5 flex items-center justify-between gap-2 rounded-xl border border-slate-800/90 bg-slate-950/75 px-2 py-1.5"
                >
                  <span className="shrink-0 text-[10px] font-bold text-slate-300">Вариант SFX</span>
                  <div className="grid grid-cols-4 gap-1">
                    <button
                      type="button"
                      data-testid="sfx-variant-random"
                      title="Случайный из 3 вариантов без повтора подряд"
                      onClick={() => handleSelectSfxVariant('random')}
                      className={`min-h-[28px] rounded-md px-1.5 py-0.5 text-[10px] font-black transition cursor-pointer ${
                        sfxVariantMode === 'random'
                          ? 'bg-cyan-500/25 text-cyan-200 ring-1 ring-cyan-400/70'
                          : 'bg-slate-900 text-slate-400 hover:bg-slate-800 hover:text-slate-200'
                      }`}
                    >
                      Случ.
                    </button>
                    {SFX_VARIANT_INDICES.map((idx) => (
                      <button
                        key={idx}
                        type="button"
                        data-testid={`sfx-variant-${idx}`}
                        title={`Всегда вариант ${idx + 1} (клик воспроизводит превью)`}
                        onClick={() => handleSelectSfxVariant(idx)}
                        className={`min-h-[28px] min-w-[26px] rounded-md px-1.5 py-0.5 text-[10px] font-black transition cursor-pointer ${
                          sfxVariantMode === idx
                            ? 'bg-fuchsia-500/30 text-fuchsia-100 ring-1 ring-fuchsia-400/70'
                            : 'bg-slate-900 text-slate-400 hover:bg-slate-800 hover:text-slate-200'
                        }`}
                      >
                        {idx + 1}
                      </button>
                    ))}
                  </div>
                </div>
              )}

              <div className="mt-2 flex items-center justify-between gap-2 text-[10px] leading-snug text-slate-400">
                <span>
                  {settings.soundPack === 'epic'
                    ? '89 студийных SFX (×3 на эффект) + мастеринг.'
                    : 'Исходный ретро-синтезатор без сэмплов.'}
                </span>
                {lastPreview && SHOWCASE_LABELS[lastPreview] && (
                  <span
                    data-testid="last-preview-badge"
                    className="shrink-0 rounded bg-slate-800/90 px-1.5 py-0.5 font-mono text-[9px] text-cyan-300"
                  >
                    {SHOWCASE_LABELS[lastPreview]}
                    {settings.soundPack === 'epic' && lastVariantIdx !== null
                      ? ` #${lastVariantIdx + 1}`
                      : ''}
                  </span>
                )}
              </div>
            </div>

            {/* Haptics toggle — ONLY rendered when browser genuinely supports navigator.vibrate */}
            {hapticsSupported && (
              <div
                data-testid="haptics-toggle-row"
                className="mt-3 flex items-center justify-between border-t border-slate-800 pt-2.5"
              >
                <div className="flex items-center gap-1.5 text-xs font-bold text-slate-200">
                  <Vibrate className="h-3.5 w-3.5 text-emerald-400" />
                  <span>Вибрация</span>
                </div>
                <button
                  type="button"
                  data-testid="haptics-toggle-btn"
                  onClick={handleToggleHaptics}
                  className={`min-h-[28px] rounded-lg px-2.5 py-0.5 text-[10px] font-black uppercase transition cursor-pointer ${
                    hapticsOn
                      ? 'bg-emerald-500/20 text-emerald-300 ring-1 ring-emerald-400/45 hover:bg-emerald-500/30'
                      : 'bg-slate-800 text-slate-400 ring-1 ring-slate-700 hover:text-slate-200'
                  }`}
                >
                  {hapticsOn ? 'Вкл' : 'Выкл'}
                </button>
              </div>
            )}
          </div>
        </>
      )}

      <CustomTracksModal open={customModalOpen} onClose={() => setCustomModalOpen(false)} />
    </div>
  );
};

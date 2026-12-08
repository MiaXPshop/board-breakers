import React, { useEffect, useState } from 'react';
import {
  CloudRain,
  Music,
  Sparkles,
  Volume2,
  VolumeX,
  X,
  Wifi,
  Skull,
  Cat,
  Trophy,
  Swords,
} from 'lucide-react';
import { StorageLike } from '../audio/audioSettings';
import { changelogAudio, ChangelogAudioSnapshot } from '../audio/changelogAudio';
import { soundEngine } from '../audio/soundEngine';
import { useBackHandler } from '../platform/device';
import { IneffableLogo } from './svg/IneffableLogo';

export const CHANGELOG_STORAGE_KEY = 'board_breakers_last_seen_changelog';
export const CURRENT_CHANGELOG_VERSION = '1.5.0';

function getSafeStorage(storage?: StorageLike | null): StorageLike | null {
  if (storage !== undefined) return storage;
  try {
    return typeof window !== 'undefined' ? window.localStorage : null;
  } catch {
    return null;
  }
}

export function hasSeenChangelog(
  version: string = CURRENT_CHANGELOG_VERSION,
  storage?: StorageLike | null
): boolean {
  const store = getSafeStorage(storage);
  if (!store) return true;
  try {
    return store.getItem(CHANGELOG_STORAGE_KEY) === version;
  } catch {
    return true;
  }
}

export function markChangelogSeen(
  version: string = CURRENT_CHANGELOG_VERSION,
  storage?: StorageLike | null
): void {
  const store = getSafeStorage(storage);
  if (!store) return;
  try {
    store.setItem(CHANGELOG_STORAGE_KEY, version);
  } catch {
    // ignore privacy / quota errors
  }
}

export interface ChangelogWelcomeOverlayProps {
  isOpen: boolean;
  onOpenChangelog: () => void;
  onDismiss: () => void;
}

/**
 * First-entry welcome prompt shown on v1.5.0 launch before audio unlock,
 * guaranteeing that opening the Changelog happens inside a real user gesture
 * so both the exclusive track and rain ambience start smoothly without browser autoplay blocks.
 */
export const ChangelogWelcomeOverlay: React.FC<ChangelogWelcomeOverlayProps> = ({
  isOpen,
  onOpenChangelog,
  onDismiss,
}) => {
  useBackHandler(isOpen, onDismiss, 40);

  if (!isOpen) return null;

  return (
    <div
      className="fixed inset-0 z-[72] flex items-center justify-center bg-black/70 backdrop-blur-sm p-3"
      role="dialog"
      aria-modal="true"
      aria-labelledby="changelog-welcome-title"
      data-testid="changelog-welcome-overlay"
    >
      <div className="w-full max-w-sm rounded-2xl border border-indigo-400/35 bg-gradient-to-b from-slate-900/95 via-slate-950/95 to-slate-950/98 p-5 shadow-2xl text-center space-y-4">
        <div className="flex justify-center">
          <div className="inline-flex items-center gap-2 rounded-full border border-indigo-400/30 bg-indigo-500/15 px-3 py-1 text-[11px] font-semibold uppercase tracking-wider text-indigo-200">
            <CloudRain className="w-3.5 h-3.5 text-sky-300" />
            Крупное обновление v1.5.0
          </div>
        </div>

        <div className="space-y-1.5">
          <h2
            id="changelog-welcome-title"
            className="text-lg font-extrabold text-white tracking-tight"
          >
            Добро пожаловать в Board Breakers 1.5.0
          </h2>
          <p className="text-xs text-slate-300 leading-relaxed">
            9 уникальных фракций, 9 эпичных боссов и режим «Кошмар», онлайн с друзьями без VPN, обновлённый арт, живые звуки, десятки новых достижений и скрытые секреты!
          </p>
        </div>

        <div className="flex flex-col gap-2 pt-1">
          <button
            type="button"
            onClick={() => {
              soundEngine.unlockAudio();
              onOpenChangelog();
            }}
            data-testid="changelog-welcome-open-btn"
            className="w-full flex items-center justify-center gap-2 rounded-xl bg-indigo-500 hover:bg-indigo-400 text-white font-bold text-sm py-2.5 px-4 shadow-lg shadow-indigo-950/50 transition-colors"
          >
            <Sparkles className="w-4 h-4" />
            Открыть чейнджлог со звуком
          </button>
          <button
            type="button"
            onClick={() => {
              markChangelogSeen(CURRENT_CHANGELOG_VERSION);
              onDismiss();
            }}
            data-testid="changelog-welcome-dismiss-btn"
            className="w-full rounded-xl border border-slate-700/80 bg-slate-900/80 hover:bg-slate-800 text-slate-300 font-medium text-xs py-2 px-4 transition-colors"
          >
            Позже (можно открыть кнопкой v1.5.0 в меню)
          </button>
        </div>
      </div>
    </div>
  );
};

interface RainDropSpec {
  leftPct: number;
  delaySec: number;
  durationSec: number;
  opacity: number;
  heightPx: number;
}

const RAIN_DROPS: readonly RainDropSpec[] = [
  { leftPct: 4, delaySec: 0.1, durationSec: 1.45, opacity: 0.28, heightPx: 36 },
  { leftPct: 11, delaySec: 0.85, durationSec: 1.25, opacity: 0.22, heightPx: 28 },
  { leftPct: 18, delaySec: 0.4, durationSec: 1.6, opacity: 0.3, heightPx: 42 },
  { leftPct: 26, delaySec: 1.15, durationSec: 1.35, opacity: 0.2, heightPx: 32 },
  { leftPct: 33, delaySec: 0.25, durationSec: 1.5, opacity: 0.26, heightPx: 38 },
  { leftPct: 41, delaySec: 0.95, durationSec: 1.2, opacity: 0.22, heightPx: 26 },
  { leftPct: 49, delaySec: 0.55, durationSec: 1.65, opacity: 0.32, heightPx: 44 },
  { leftPct: 57, delaySec: 0.05, durationSec: 1.3, opacity: 0.24, heightPx: 30 },
  { leftPct: 64, delaySec: 0.72, durationSec: 1.55, opacity: 0.28, heightPx: 40 },
  { leftPct: 72, delaySec: 1.3, durationSec: 1.28, opacity: 0.2, heightPx: 28 },
  { leftPct: 79, delaySec: 0.35, durationSec: 1.48, opacity: 0.26, heightPx: 36 },
  { leftPct: 86, delaySec: 1.05, durationSec: 1.35, opacity: 0.24, heightPx: 34 },
  { leftPct: 93, delaySec: 0.62, durationSec: 1.58, opacity: 0.3, heightPx: 40 },
];

interface ChangelogEntry {
  icon: React.ReactNode;
  accentClass: string;
  title: string;
  tag: string;
  items: string[];
}

const RELEASE_150_ENTRIES: readonly ChangelogEntry[] = [
  {
    icon: <Swords className="w-4 h-4 text-sky-300" />,
    accentClass: 'border-sky-500/40 bg-sky-950/25',
    title: '6 новых фракций — всего 9 на выбор!',
    tag: 'Фракции',
    items: [
      'К Кроссоверу, TF2 и Madness Combat присоединились: «Звёздные войны», «Чёрный Орден», «Мстители», «Кибертрон», «Планета обезьян» и «Скибиди Туалеты».',
      'У каждой фракции — собственные тактические механики и визуальные эффекты: рунические порталы, цепные молнии, телекинез, автономный дрон Лазербик, ковровая бомбардировка, метка орла, голограммы и перехват миньонов.',
      'Симметричная сетка 3×3 во всех меню и новые пресеты Конструктора доски.',
    ],
  },
  {
    icon: <Skull className="w-4 h-4 text-rose-300" />,
    accentClass: 'border-rose-500/40 bg-rose-950/25',
    title: '6 новых боссов, сложность «Кошмар» и союзники',
    tag: 'Босс-рейд',
    items: [
      'В Босс-рейде теперь 9 гигантов: добавлены Дарт Сидиус, Танос, Мегатрон, Кинг Конг, Годзилла и Титан Камерамен с каноничными союзниками и уникальными фазами.',
      'В бою против Мегатрона на вашей стороне сражается огромный автономный 2×2 Босс-союзник Оптимус Прайм с Ударом Матрицы Лидерства!',
      'Новая элитная сложность «Кошмар» для всех 9 боссов с особыми усиленными механиками и отдельной таблицей рекордов.',
    ],
  },
  {
    icon: <Cat className="w-4 h-4 text-violet-300" />,
    accentClass: 'border-violet-500/35 bg-violet-950/25',
    title: 'Джотаро в Кроссовере и «Кошачья мутация»',
    tag: 'Геймплей',
    items: [
      'Дарт Вейдер переехал в родную фракцию «Звёздные войны», а его слот Слона в Кроссовере занял Джотаро Кудзё со Star Platinum и Остановкой времени!',
      'Добавлено 15-е случайное событие «Кошачья мутация»: случайная фигура получает щит выживания и дикий прыжок на 2 хода.',
    ],
  },
  {
    icon: <Wifi className="w-4 h-4 text-emerald-300" />,
    accentClass: 'border-emerald-500/40 bg-emerald-950/25',
    title: 'Онлайн по коду и друзья без VPN',
    tag: 'Онлайн',
    items: [
      'Матчи с друзьями по коду комнаты теперь стабильно работают в мобильных и домашних сетях без VPN благодаря автоматическому резервному каналу связи.',
      'Проверка онлайна друзей и мгновенные приглашения в комнату тоже работают без VPN, а в лобби появилась удобная диагностика сети.',
    ],
  },
  {
    icon: <Sparkles className="w-4 h-4 text-indigo-300" />,
    accentClass: 'border-indigo-500/35 bg-indigo-950/25',
    title: 'Живые звуки, обновлённый арт и Ineffable Interactive',
    tag: 'Арт и звук',
    items: [
      'Перерисованы портреты Мстителей, Кибертрона, Планеты обезьян, а также крупные спрайты Таноса, Мегатрона и Оптимуса в едином стиле игры.',
      'Герои и боссы получили индивидуальную озвучку из живых сэмплов (световые мечи, молнии, трансформации, рёв кайдзю и др.), а звук Пулемётчика стал чистым и сочным.',
      'Новый фирменный знак студии Ineffable Interactive и атмосферный ночной чейнджлог со своим саундтреком и шумом дождя.',
    ],
  },
  {
    icon: <Trophy className="w-4 h-4 text-amber-300" />,
    accentClass: 'border-amber-400/45 bg-amber-950/25',
    title: 'Десятки новых достижений, рамок и скрытых тайн',
    tag: 'Награды',
    items: [
      'Коллекция расширена до 50+ достижений с уникальными иконками, фильтрами по категориям и пометкой «НОВОЕ» на свежеполученных наградах.',
      'Новые анимированные рамки профиля («Камни Бесконечности», «Матрица Лидерства», «Угрожающе», «Аура Кошмара», «Властелин Кошмара»)... и тайные награды для самых упорных стратегов!',
    ],
  },
];

export interface ChangelogModalProps {
  isOpen: boolean;
  onClose: () => void;
}

export const ChangelogModal: React.FC<ChangelogModalProps> = ({ isOpen, onClose }) => {
  const [audioSnap, setAudioSnap] = useState<ChangelogAudioSnapshot>(() =>
    changelogAudio.getSnapshot()
  );

  useBackHandler(isOpen, onClose, 38);

  useEffect(() => {
    const unsub = changelogAudio.subscribe(setAudioSnap);
    if (isOpen) {
      markChangelogSeen(CURRENT_CHANGELOG_VERSION);
      changelogAudio.open();
    } else {
      changelogAudio.close();
    }
    return () => {
      unsub();
    };
  }, [isOpen]);

  // Ensure teardown if modal unmounts while open
  useEffect(() => {
    return () => {
      changelogAudio.close();
    };
  }, []);

  if (!isOpen) return null;

  const statusLabel = audioSnap.isMuted
    ? 'Без звука'
    : audioSnap.status === 'paused_background'
    ? 'Пауза (фон)'
    : audioSnap.musicEnded
    ? 'Шум дождя'
    : 'Трек v1.5.0 + дождь';

  return (
    <div
      className="fixed inset-0 z-[75] flex items-center justify-center bg-slate-950/85 backdrop-blur-md p-2 sm:p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby="changelog-modal-title"
      data-testid="changelog-modal"
      onClick={onClose}
    >
      <div
        className="relative flex flex-col w-full max-w-2xl max-h-[90vh] rounded-2xl border border-slate-700/80 bg-gradient-to-b from-[#0b1120] via-[#0e1526] to-[#090d18] shadow-2xl overflow-hidden text-slate-100"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Subtle GPU-accelerated rain ambience layer */}
        <div
          className="pointer-events-none absolute inset-0 overflow-hidden z-0"
          aria-hidden="true"
        >
          {RAIN_DROPS.map((drop, idx) => (
            <span
              key={idx}
              className="bb-rain-drop absolute top-0 w-px rounded-full bg-gradient-to-b from-transparent via-sky-300/60 to-sky-100/20"
              style={{
                left: `${drop.leftPct}%`,
                height: `${drop.heightPx}px`,
                opacity: drop.opacity,
                animationDelay: `${drop.delaySec}s`,
                animationDuration: `${drop.durationSec}s`,
              }}
            />
          ))}
          <div className="absolute inset-0 bg-gradient-to-b from-slate-950/30 via-transparent to-slate-950/75" />
        </div>

        {/* Header */}
        <div className="relative z-10 flex flex-col gap-2 px-3.5 sm:px-5 py-3 border-b border-slate-800/90 bg-slate-950/60 backdrop-blur-sm shrink-0 sm:flex-row sm:items-center sm:justify-between">
          <div className="flex items-center justify-between gap-2 sm:justify-start sm:gap-2.5 min-w-0">
            <IneffableLogo variant="compact" testId="ineffable-logo-changelog" />
            <div className="h-7 w-px bg-slate-800 hidden sm:block" />
            <div className="hidden sm:block min-w-0">
              <div className="flex items-center gap-1.5 flex-wrap">
                <h2
                  id="changelog-modal-title"
                  className="text-base font-extrabold text-white tracking-tight"
                >
                  Чейнджлог v1.5.0
                </h2>
                <span className="rounded-full border border-indigo-400/40 bg-indigo-500/20 px-2 py-0.5 text-[10px] font-bold text-indigo-200">
                  Релиз v1.5.0
                </span>
              </div>
              <p className="text-[11px] text-slate-400">
                9 фракций, 9 боссов, «Кошмар», онлайн без VPN и живые звуки
              </p>
            </div>

            {/* Mobile right controls */}
            <div className="flex items-center gap-1.5 shrink-0 sm:hidden">
              <button
                type="button"
                onClick={() => changelogAudio.toggleMuted()}
                data-testid="changelog-audio-mute-btn-mobile"
                title={audioSnap.isMuted ? 'Включить звук чейнджлога' : 'Приглушить звук чейнджлога'}
                className="inline-flex items-center gap-1 rounded-lg border border-slate-700/80 bg-slate-900/80 hover:bg-slate-800 px-2 py-1.5 text-[11px] font-medium text-sky-200 transition-colors"
              >
                {audioSnap.isMuted ? (
                  <VolumeX className="w-3.5 h-3.5 text-slate-400" />
                ) : audioSnap.musicEnded ? (
                  <CloudRain className="w-3.5 h-3.5 text-sky-300" />
                ) : (
                  <Music className="w-3.5 h-3.5 text-indigo-300" />
                )}
              </button>
              <button
                type="button"
                onClick={onClose}
                aria-label="Закрыть чейнджлог"
                className="p-1.5 rounded-lg border border-slate-700/80 bg-slate-900/80 hover:bg-slate-800 text-slate-300 hover:text-white transition-colors"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
          </div>

          {/* Mobile unwrapped title row */}
          <div className="sm:hidden">
            <div className="flex items-center gap-1.5 flex-wrap">
              <h2 className="text-sm font-extrabold text-white tracking-tight">
                Чейнджлог v1.5.0
              </h2>
              <span className="rounded-full border border-indigo-400/40 bg-indigo-500/20 px-2 py-0.5 text-[10px] font-bold text-indigo-200">
                Релиз v1.5.0
              </span>
            </div>
            <p className="text-[11px] text-slate-400 leading-snug">
              9 фракций, 9 боссов, «Кошмар», онлайн без VPN и живые звуки
            </p>
          </div>

          {/* Desktop right controls */}
          <div className="hidden sm:flex items-center gap-1.5 shrink-0">
            <button
              type="button"
              onClick={() => changelogAudio.toggleMuted()}
              data-testid="changelog-audio-mute-btn"
              title={audioSnap.isMuted ? 'Включить звук чейнджлога' : 'Приглушить звук чейнджлога'}
              className="inline-flex items-center gap-1.5 rounded-lg border border-slate-700/80 bg-slate-900/80 hover:bg-slate-800 px-2.5 py-1.5 text-[11px] font-medium text-sky-200 transition-colors"
            >
              {audioSnap.isMuted ? (
                <VolumeX className="w-3.5 h-3.5 text-slate-400" />
              ) : audioSnap.musicEnded ? (
                <CloudRain className="w-3.5 h-3.5 text-sky-300" />
              ) : (
                <Music className="w-3.5 h-3.5 text-indigo-300" />
              )}
              <span>{statusLabel}</span>
              {!audioSnap.isMuted && <Volume2 className="w-3 h-3 text-slate-400 hidden md:inline" />}
            </button>

            <button
              type="button"
              onClick={onClose}
              data-testid="changelog-close-btn"
              aria-label="Закрыть чейнджлог"
              className="p-1.5 rounded-lg border border-slate-700/80 bg-slate-900/80 hover:bg-slate-800 text-slate-300 hover:text-white transition-colors"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        </div>

        {/* Scrollable Content */}
        <div className="relative z-10 flex-1 overflow-y-auto px-3.5 sm:px-5 py-3.5 space-y-3">
          <div className="grid grid-cols-1 gap-2.5">
            {RELEASE_150_ENTRIES.map((entry) => (
              <section
                key={entry.title}
                className={`rounded-xl border p-3 sm:p-3.5 backdrop-blur-[1px] ${entry.accentClass}`}
              >
                <div className="flex items-center justify-between gap-2 mb-2">
                  <div className="flex items-center gap-2 min-w-0">
                    <span className="p-1.5 rounded-lg bg-slate-950/70 border border-white/10 shrink-0">
                      {entry.icon}
                    </span>
                    <h3 className="text-xs sm:text-sm font-bold text-white leading-snug">
                      {entry.title}
                    </h3>
                  </div>
                  <span className="shrink-0 rounded-md bg-slate-950/70 border border-white/10 px-2 py-0.5 text-[10px] font-semibold uppercase tracking-wide text-slate-300">
                    {entry.tag}
                  </span>
                </div>
                <ul className="space-y-1.5 pl-1">
                  {entry.items.map((item, idx) => (
                    <li
                      key={idx}
                      className="text-[11.5px] sm:text-xs text-slate-200/90 leading-relaxed flex items-start gap-2"
                    >
                      <span className="mt-1.5 w-1.5 h-1.5 rounded-full bg-slate-400/80 shrink-0" />
                      <span>{item}</span>
                    </li>
                  ))}
                </ul>
              </section>
            ))}
          </div>
        </div>

        {/* Footer */}
        <div className="relative z-10 flex items-center justify-between gap-2.5 px-3.5 sm:px-5 py-3 border-t border-slate-800/90 bg-slate-950/75 backdrop-blur-sm shrink-0">
          <div className="text-[10.5px] sm:text-[11px] text-slate-400 flex items-center gap-1.5 min-w-0 leading-snug">
            <CloudRain className="w-3.5 h-3.5 text-sky-400/80 shrink-0" />
            <span>
              Музыка прозвучит один раз, дождь останется до закрытия
            </span>
          </div>
          <button
            type="button"
            onClick={onClose}
            data-testid="changelog-continue-btn"
            className="shrink-0 rounded-xl bg-indigo-500 hover:bg-indigo-400 text-white font-bold text-xs sm:text-sm px-4 py-2 transition-colors shadow-md shadow-indigo-950/40"
          >
            В игру
          </button>
        </div>
      </div>
    </div>
  );
};

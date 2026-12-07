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
  LayoutGrid,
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
            Обновление v1.5.0 · Финал Титанов (9×9 и 50/50!)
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
            Полная сетка 9 фракций и 9 боссов (Годзилла, Титан Камерамен, Мегатрон, Кинг Конг, Танос, Сидиус), онлайн P2P без VPN, все 50/50 достижений, Корона чемпиона и секретный режим Титана Оптимуса Прайма!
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

const WAVE_1_ENTRIES: readonly ChangelogEntry[] = [
  {
    icon: <Trophy className="w-4 h-4 text-amber-300" />,
    accentClass: 'border-amber-400/50 bg-amber-950/30',
    title: 'Волна 4 (Финал): 50/50 Платина, Корона чемпиона и Режим Титана Оптимуса Прайма!',
    tag: 'Волна 4 • Финал',
    items: [
      'Все 50 из 50 достижений доступны в игре! Новое хардкорное достижение «Абсолютный Кошмар» (победа над всеми 9 боссами на «Кошмаре») открывает легендарную анимированную рамку «Властелин Кошмара».',
      'Награда #1 за 50/50 — «Корона чемпиона» в Профиле: надевается поверх ЛЮБОЙ рамки аватара и даже поверх своего загруженного фото.',
      'Награда #2 за 50/50 — изолированный секретный режим «Оптимус Прайм (Режим Титана)»: управляемый гигант 2×2 (500 HP, 3 ОД, Энергетический топор 3×2, Ионная пушка и Матрица Лидерства) против полной армии любой из 9 фракций или любого из 9 боссов + пасхалка Roblox!',
    ],
  },
  {
    icon: <Swords className="w-4 h-4 text-emerald-300" />,
    accentClass: 'border-emerald-500/40 bg-emerald-950/25',
    title: 'Волна 4: Новые фракции «Планета обезьян» и «Скибиди Туалеты» (9 из 9!)',
    tag: 'Волна 4 • Фракции',
    items: [
      '«Планета обезьян»: Цезарь (аура стаи + спасение Короля), Коба (пробивной автомат), Морис (опека стаи), Ноа с орлом (рокировка и срыв телеграфов), Ракета и Разведчик.',
      '«Скибиди Туалеты»: G-Man Скибиди (двойные лазеры из глаз), Скибиди-Пила (вихрь пил), Броне-Скибиди, Учёный Скибиди (авторемонт + срыв телеграфов), Глитч-Скибиди и Обычный Скибиди.',
      'Симметричная сетка 3×3 (9 фракций) во всех меню и новый пресет Конструктора «Эволюция и Хаос»!',
    ],
  },
  {
    icon: <Skull className="w-4 h-4 text-sky-300" />,
    accentClass: 'border-sky-500/40 bg-sky-950/25',
    title: 'Волна 4: Боссы Годзилла и Титан Камерамен (9 из 9!)',
    tag: 'Волна 4 • Боссы',
    items: [
      'Годзилла (2×2, MonsterVerse): Атомное дыхание по 2 колонкам с Радиоактивным следом, Удар хвостом, Термоядерный импульс во 2-й фазе + «Чешуя Альфы» (-25% непробивного урона) на «Кошмаре».',
      'Титан Камерамен (2×2, Skibidi Universe): Титан-молот, выжигающий Луч из ядра (+ выжженная линия на «Кошмаре»), ослепляющая Вспышка объектива и реактивный рывок во 2-й фазе!',
    ],
  },
  {
    icon: <Wifi className="w-4 h-4 text-emerald-300" />,
    accentClass: 'border-emerald-500/40 bg-emerald-950/25',
    title: 'Волна 3: Онлайн P2P без VPN (PeerJS + WSS-MQTT) и диагностика TURN',
    tag: 'Волна 3 • Сеть',
    items: [
      'Двойной сигналинг: при блокировке 0.peerjs.com (мобильные сети без VPN) игра за 3.2с автоматически и тихо переключается на резервный WSS-MQTT Relay (EMQX / HiveMQ) с тем же протоколом P2P v5.',
      'Кликабельный бейдж «STUN + TURN Relay / Только STUN» в лобби показывает живую диагностику сигналинга и TURN API (таймаут 6с).',
    ],
  },
  {
    icon: <Swords className="w-4 h-4 text-sky-300" />,
    accentClass: 'border-blue-500/40 bg-blue-950/25',
    title: 'Волна 3: Новые фракции «Мстители» и «Кибертрон» (12 героев)',
    tag: 'Волна 3 • Фракции',
    items: [
      '«Мстители»: Человек-муравей, Халк, Человек-паук, Доктор Стрэндж (спасительные порталы!), Тор (Мьёльнир + Громсекира) и Железный человек (Нано-броня + Унилуч).',
      '«Кибертрон»: Вехикон, Айронхайд, Бамблби, Старскрим (срыв телеграфов Нуль-лучами!), Шоквейв (Орбитальный луч) и Саундвейв (Звуковая волна + Лазербик).',
      'Новый пресет Конструктора «Битва за Кибертрон» (Мстители против Кибертрона) — теперь в игре 7 фракций!',
    ],
  },
  {
    icon: <Skull className="w-4 h-4 text-amber-300" />,
    accentClass: 'border-purple-500/40 bg-purple-950/25',
    title: 'Волна 3: Боссы Мегатрон (+ NPC Оптимус Прайм) и Кинг Конг',
    tag: 'Волна 3 • Боссы',
    items: [
      'Мегатрон (2×2): Термоядерная пушка (+ ЭМИ-зоны на «Кошмаре»), Кибер-щит, каноничные Десептиконы и автономный союзник игрока NPC Оптимус Прайм с Ударом Матрицы Лидерства каждые 3 раунда!',
      'Кинг Конг (2×2): Прыжок Титана (с афтершоком на «Кошмаре»), каменные валуны (разбитие валуна рядом с Конгом наносит +18 HP осколками!) и Боевой топор во 2-й фазе.',
      'Достижения расширены до 47 / 50: за выживание Оптимуса Прайма против Мегатрона («Спина к спине») открывается анимированная рамка «Матрица Лидерства»!',
    ],
  },
  {
    icon: <Sparkles className="w-4 h-4 text-sky-300" />,
    accentClass: 'border-sky-500/40 bg-sky-950/25',
    title: 'Волна 2 (Космос): фракции «Звёздные войны» и «Чёрный Орден»',
    tag: 'Волна 2',
    items: [
      'Дарт Вейдер переехал в свою родную фракцию «Звёздные войны» вместе с Штурмовиком, Чубаккой, Дартом Молом, Оби-Ваном Кеноби и Магистром Йодой.',
      'Новая фракция «Чёрный Орден»: Аутрайдер, Кулл Обсидиан, Проксима Миднайт, Супергигант, Корвус Глейв (бессмертная глефа) и Эбони Мо (телекинез).',
      'Обе фракции работают во всех режимах: Шахматы, Босс-рейд, Конструктор (новый пресет «Космос»), P2P и Профиль.',
    ],
  },
  {
    icon: <Skull className="w-4 h-4 text-amber-300" />,
    accentClass: 'border-amber-500/40 bg-amber-950/25',
    title: 'Волна 2: Боссы Дарт Сидиус, Танос и каноничные союзники боссов',
    tag: 'Волна 2',
    items: [
      'Дарт Сидиус (1×1): Цепная молния Силы, телепорт, Приказ 66, проходимые электризованные клетки (-10 HP на Кошмаре) и поддержка ситхов/штурмовиков.',
      'Танос (2×2): цикл Камней Бесконечности (Сила, Пространство, Реальность + Время на Кошмаре), механика «Щелчка» с прерыванием и оглушением на 1 ход, и лейтенанты Чёрного Ордена.',
      '44 из 50 достижений («Да пребудет с тобой Сила», «Дети Таноса», «Повелитель космоса») и новая анимированная рамка «Камни Бесконечности».',
    ],
  },
  {
    icon: <Swords className="w-4 h-4 text-violet-300" />,
    accentClass: 'border-violet-500/35 bg-violet-950/25',
    title: 'Джотаро Кудзё (Star Platinum) в Кроссовере',
    tag: 'Новый герой',
    items: [
      'Занял слот Слона в Кроссовере и Босс-рейде. Дарт Вейдер полностью сохранён в Конструкторе, профиле и режиме «Полный хаос» до Волны 2 (Звёздные войны).',
      'Пассивка «Угрожающе (ゴゴゴ)»: снижает первый входящий удар в Босс-рейде и ускоряет откат на 1 ход после взятия в Шахматах.',
      '«Ора-Ора» пробивает броню и обсидиан, а «Star Platinum: The World» останавливает цель на 1 ход или снимает уворот босса.',
    ],
  },
  {
    icon: <Skull className="w-4 h-4 text-rose-300" />,
    accentClass: 'border-rose-500/35 bg-rose-950/25',
    title: 'Сложность «Кошмар» в Босс-рейде',
    tag: 'Хардкор',
    items: [
      'Переключатель «Обычный | Кошмар» в карточке Босс-рейда с уникальными элитными механиками (+15% урон, Фаза 2 с 60% HP).',
      'Глаз Ктулху (185 HP): 2 Слуги за раз, перекрёстный рывок во 2-й фазе и вампиризм +12 HP без урона. Стена Плоти (210 HP): сдвиг каждый ход во 2-й фазе и выжженная лава. Санс: 6 уворотов, охота на Короля и Карма (KR -6 HP).',
      'Отдельный учёт побед и рекордов ходов «Кошмара» в Статистике + багровый бейдж в HUD.',
    ],
  },
  {
    icon: <Wifi className="w-4 h-4 text-sky-300" />,
    accentClass: 'border-sky-500/35 bg-sky-950/25',
    title: 'P2P-протокол v5 и поддержка TURN Relay',
    tag: 'Сеть',
    items: [
      'Общий модуль ICE/TURN с поддержкой динамических и статических TURN-серверов, расширенным пулом STUN и тихим резервом.',
      'В Онлайн-лобби появился индикатор типа сети («STUN + TURN Relay» или «Только STUN») и подсказка при обрыве из-за VPN/NAT.',
    ],
  },
  {
    icon: <Trophy className="w-4 h-4 text-amber-300" />,
    accentClass: 'border-amber-500/35 bg-amber-950/25',
    title: '41 достижение из 50 и секретный режим «Обычные шахматы»',
    tag: 'Прогресс',
    items: [
      '25 новых достижений, фильтры по категориям и шкала «Путь к Титану (Оптимус Прайм): X / 50».',
      '2 новые эксклюзивные рамки аватара: «Угрожающе (ゴゴゴ)» и «Аура Кошмара».',
      'Достижение «Старая школа» открывает скрытый раздел меню и изолированный режим «Обычные шахматы» по правилам ФИДЕ (ИИ + 2 игрока) в полной тишине со стуком фигур.',
    ],
  },
  {
    icon: <Cat className="w-4 h-4 text-emerald-300" />,
    accentClass: 'border-emerald-500/35 bg-emerald-950/25',
    title: '15-е случайное событие — «Кошачья мутация» (Mewgenics)',
    tag: 'Событие',
    items: [
      'Случайная живая фигура получает мутацию на 2 хода: кошачий щит выживания на 1 удар и дикий прыжок на любую из 8 соседних клеток.',
    ],
  },
  {
    icon: <LayoutGrid className="w-4 h-4 text-indigo-300" />,
    accentClass: 'border-indigo-500/35 bg-indigo-950/25',
    title: 'Масштабируемый интерфейс 9×9 и фирменный стиль студии',
    tag: 'UI',
    items: [
      'Компактный выбор фракций и сетка боссов Master-Detail подготовлены под расширение до 9 фракций и 9 боссов на ПК и смартфонах 360px.',
      'Добавлен минималистичный логотип Ineffable Interactive и эксклюзивный ночной чейнджлог со своим саундтреком и дождём.',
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
                  Волны 1–2 / 4
                </span>
              </div>
              <p className="text-[11px] text-slate-400">
                Космос + Ночной выпуск · 5 фракций, 5 боссов, Кошмар и Секреты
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
                Волны 1–2 / 4
              </span>
            </div>
            <p className="text-[11px] text-slate-400 leading-snug">
              Космос + Ночной выпуск · 5 фракций, 5 боссов, Кошмар и Секреты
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
          <div className="rounded-xl border border-sky-500/25 bg-sky-950/20 px-3.5 py-2.5 flex items-start gap-2 text-xs text-sky-100/90 leading-relaxed">
            <CloudRain className="w-4 h-4 mt-0.5 text-sky-300 shrink-0" />
            <span>
              Волна 2 («Космос») расширяет v1.5.0 до 5 фракций, 5 боссов с каноничными союзниками и 44 достижений. В Волнах 3–4 появятся ещё 4 фракции, 4 босса и Титан Оптимус Прайм!
            </span>
          </div>

          <div className="grid grid-cols-1 gap-2.5">
            {WAVE_1_ENTRIES.map((entry) => (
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

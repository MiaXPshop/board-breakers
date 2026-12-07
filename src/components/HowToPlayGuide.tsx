import React, { useState } from 'react';
import { resolveAudioAssetUrl } from '../audio/audioSettings';
import { RANDOM_EVENT_GUIDE_ITEMS } from '../engine/statusMeta';
import { hapticFeedback, useBackHandler, useIsTouchDevice } from '../platform/device';
import {
  BookOpen,
  Grid3X3,
  Monitor,
  ShieldAlert,
  Skull,
  Smartphone,
  Sparkles,
  Swords,
  Video,
  X,
  Zap,
} from 'lucide-react';
import { IneffableLogo } from './svg/IneffableLogo';

export type GuideTabId = 'basics' | 'factions' | 'events' | 'boss' | 'constructor_p2p';

interface HowToPlayGuideProps {
  initialTab?: GuideTabId;
  compact?: boolean;
}

const GUIDE_TABS: ReadonlyArray<{ id: GuideTabId; label: string; shortLabel: string }> = [
  { id: 'basics', label: 'Основы', shortLabel: 'Основы' },
  { id: 'factions', label: 'Фракции', shortLabel: 'Фракции' },
  { id: 'events', label: 'События (15)', shortLabel: 'События' },
  { id: 'boss', label: 'Босс-рейд', shortLabel: 'Боссы' },
  { id: 'constructor_p2p', label: 'Конструктор и P2P', shortLabel: 'P2P / Ред.' },
];

export const HowToPlayGuide: React.FC<HowToPlayGuideProps> = ({
  initialTab = 'basics',
  compact = false,
}) => {
  const isTouch = useIsTouchDevice();
  const [tab, setTab] = useState<GuideTabId>(initialTab);
  const [corpseVideoVariant, setCorpseVideoVariant] = useState<'pc' | 'mobile'>(() =>
    isTouch ? 'mobile' : 'pc'
  );

  return (
    <div data-testid="how-to-play-guide" className="space-y-3">
      {/* Structured 5-Section Tab Bar */}
      <div className="flex flex-wrap gap-1 rounded-xl border border-bb-border bg-bb-inset p-1">
        {GUIDE_TABS.map((t) => (
          <button
            key={t.id}
            type="button"
            data-testid={`guide-tab-${t.id}`}
            onClick={() => {
              hapticFeedback('tap');
              setTab(t.id);
            }}
            className={`min-h-[30px] flex-1 rounded-lg px-2 py-1 text-[10.5px] font-black transition cursor-pointer whitespace-nowrap ${
              tab === t.id
                ? 'bg-bb-accent text-white shadow-sm'
                : 'text-bb-muted hover:text-bb-text'
            }`}
          >
            {compact ? t.shortLabel : t.label}
          </button>
        ))}
      </div>

      {/* Section 1: Basics & Controls */}
      {tab === 'basics' && (
        <div className="space-y-2.5 text-[11.5px] leading-relaxed text-bb-muted">
          <div className="rounded-xl border border-bb-border bg-bb-inset p-2.5">
            <div className="flex items-center gap-1.5 text-xs font-black text-bb-text">
              <Swords className="h-3.5 w-3.5 text-bb-accent" />
              Цель и ход партии
            </div>
            <p className="mt-1">
              Уничтожьте вражеского <strong className="text-bb-text">Короля</strong> (Майкл Майерс,
              Пулемётчик, Джебус, Магистр Йода, Эбони Мо, Железный человек, Саундвейв, Цезарь или G-Man Скибиди). Вместо обычного хода любая фигура может применить активную
              способность — у каждой свой независимый таймер перезарядки (<strong className="text-bb-text">КД</strong>).
            </p>
          </div>

          <div className="rounded-xl border border-bb-border bg-bb-inset p-2.5">
            <div className="text-xs font-black text-bb-text">Расшифровка цветов подсветки</div>
            <ul className="mt-1.5 space-y-1">
              <li>
                <span className="font-bold text-emerald-400">● Изумрудные точки</span> — доступные
                обычные ходы выбранной фигуры.
              </li>
              <li>
                <span className="font-bold text-rose-400">◎ Алые кольца</span> — клетки, где можно
                взять врага, нейтрала или вражескую турель.
              </li>
              <li>
                <span className="font-bold text-amber-300">✦ Фиолетово-янтарные метки</span> — цели
                выбранной активной способности.
              </li>
              <li>
                <span className="font-bold text-sky-400">■ Подсветка последнего хода</span> — откуда и
                куда пошла последняя фигура соперника.
              </li>
              <li>
                <span className="font-bold text-red-400">▤ Красные штрихованные клетки</span> —
                телеграфы атак босса, линия прицела Снайпера A.T.P. или скорый Пожар.
              </li>
              <li>
                <span className="font-bold text-orange-300">🔥 🕸 🩸 💣 🌀</span> — активные зоны на
                клетках (Адское пламя, Паутина, Кровь, Мина, Портал).
              </li>
            </ul>
          </div>

          <div className="rounded-xl border border-bb-border bg-bb-inset p-2.5 space-y-1">
            <div className="text-xs font-black text-bb-text">Управление и защита от софтлока</div>
            <p>
              <strong className="text-bb-text">На ПК:</strong> наведите на любую фигуру/объект для
              инспектора внизу доски; клавиши <code className="rounded bg-bb-card px-1 text-bb-accent">Q</code>{' '}
              /{' '}
              <code className="rounded bg-bb-card px-1 text-bb-accent">E</code> активируют 1-ю и 2-ю
              способности, <code className="rounded bg-bb-card px-1 text-bb-accent">Esc</code> — отмена.
            </p>
            <p>
              <strong className="text-bb-text">На телефоне / APK:</strong> тап по своей фигуре — ход и
              способности; тап по врагу, боссу или обсидиану — мгновенный осмотр в нижнем слоте без
              сдвига доски.
            </p>
            <p>
              <strong className="text-amber-300">Пропустить ход:</strong> если все ваши фигуры
              обездвижены (паутина, заморозка, оглушение, раскрутка Heavy) и доступных абилок нет,
              появится безопасная кнопка <strong className="text-bb-text">«Пропустить ход»</strong>.
            </p>
          </div>
        </div>
      )}

      {/* Section 2: Factions & Signature Mechanics */}
      {tab === 'factions' && (
        <div className="space-y-2.5 text-[11.5px] leading-relaxed text-bb-muted">
          <div className="rounded-xl border border-bb-border bg-bb-inset p-2.5">
            <div className="flex items-center gap-1.5 text-xs font-black text-sky-400">
              <Sparkles className="h-3.5 w-3.5" />
              1. Кроссовер (1 пассивка + 2 активки у каждого)
            </div>
            <ul className="mt-1 space-y-1">
              <li>
                <strong className="text-bb-text">Супермен:</strong> Криптонская стойкость (блок контроля
                раз в 4х) + Лазер из глаз + Ледяное дыхание.
              </li>
              <li>
                <strong className="text-bb-text">Майкл Майерс:</strong> Неубиваемый (1× спасение) +
                Шаг из тени (телепорт на 2) + Тихий удар.
              </li>
              <li>
                <strong className="text-bb-text">Скорпион:</strong> Адское пламя после убийства +
                Гарпун (притяжение) + Огненный телепорт.
              </li>
              <li>
                <strong className="text-bb-text">Стив:</strong> Алмазная броня (иммунитет к отталкиванию
                и непрямым взрывам) + Блок обсидиана + Взрыв ТНТ.
              </li>
              <li>
                <strong className="text-bb-text">Джотаро Кудзё (Star Platinum):</strong> Угрожающе
                (ゴゴゴ — первый удар по нему в Босс-рейде ослаблен, а взятие в Шахматах ускоряет КД) +
                Ора-Ора (серия ударов с пробитием брони и обсидиана) + Star Platinum: The World
                (остановка цели на 1 ход / сбитие уворота босса). <em>Дарт Вейдер переехал в свою родную фракцию «Звёздные войны»!</em>
              </li>
              <li>
                <strong className="text-bb-text">Дэвид Мартинес:</strong> Кибер-импланты (иммунитет к
                паутине и крови) + Сандевистан (×2 действия) + Выстрел из пушки (до 2 кл., КД 6).
              </li>
            </ul>
          </div>

          <div className="rounded-xl border border-bb-border bg-bb-inset p-2.5">
            <div className="text-xs font-black text-amber-400">2. Наёмники TF2</div>
            <ul className="mt-1 space-y-1">
              <li>
                <strong className="text-bb-text">Скаут → Шпион:</strong> Скаут ходит на 1 вперёд и делает
                Двойной рывок; на краю становится Шпионом. Шпион бьёт <strong className="text-bb-text">только в спину или бок</strong> (учитывается направление последнего хода цели) и умеет уходить в Маскировку.
              </li>
              <li>
                <strong className="text-bb-text">Инженер:</strong> ставит разрушаемую авто-Турель
                (стреляет на 1 клетку по прямой в конце хода), не проходит сквозь свои турели.
              </li>
              <li>
                <strong className="text-bb-text">Подрывник:</strong> 1×/бой Липучий прыжок (3+1); при
                взятии, гибели или ручном Подрыве взрывает радиус 1 (включая союзников!).
              </li>
              <li>
                <strong className="text-bb-text">Снайпер:</strong> ходит по диагонали, стреляет по
                прямой на 2–4 клетки (не в упор); «Засесть» даёт выстрел до края доски.
              </li>
              <li>
                <strong className="text-bb-text">Медик:</strong> ходит как ферзь без обычного взятия,
                меняет местами 2 союзников (Перестановка) и убивает вплотную Убер-зарядом.
              </li>
              <li>
                <strong className="text-bb-text">Пулемётчик (Король):</strong> не ходит назад; после
                перемещения входит в <strong className="text-bb-text">Раскрутку</strong> (след. ход —
                только атака или Миниган на 2 клетки).
              </li>
            </ul>
          </div>

          <div className="rounded-xl border border-bb-border bg-bb-inset p-2.5">
            <div className="text-xs font-black text-rose-400">
              3. Madness Combat + 9 спецбойцов и Труп
            </div>
            <ul className="mt-1 space-y-1">
              <li>
                <strong className="text-bb-text">Грайндхед:</strong> ходит на 1–2 вперёд, бьёт строго
                прямо вперёд; на краю выбирает превращение — <strong className="text-bb-text">Грайндхед с битой</strong> (бьёт прямо и по диагоналям) или <strong className="text-bb-text">Трики</strong>.
              </li>
              <li>
                <strong className="text-bb-text">Основа:</strong> Танк (таран, не ходит назад, пробивает
                Голиафа), Хэнк (Адреналин +1 к прыжку, оглушает Короля), Сэнфорд (гарпун на 2 + Крюк),
                Деймос (не бьёт в упор, C4, Отскок), Джебус (Спасение, Воскрешение пешки, избегает Хэнка).
              </li>
              <li>
                <strong className="text-bb-text">Спецбойцы (Конструктор):</strong>{' '}
                <em>Трики</em> (бесплатная смена фаз Клоун⇄Демон), <em>Аудитор</em> (Метки долга и
                переманивание), <em>Паук</em> (4 паутины + Схлопнуть сеть), <em>Спарк</em> (Цепная молния
                — замыкание рядом со Спарком не тратит заряд!), <em>Фобос</em> (2-шаговый Гипноз — удар по
                своему даёт контроль), <em>Голиаф GOL3M</em> (пробивают только Танк, Хэнк и взрывы +
                1–3 Брони), <em>Снайпер A.T.P.</em> (красная линия + перезарядка при промахе),{' '}
                <em>Камикадзе</em> (таймер-мины), <em>Клоун-миньон</em> (аура запрета отхода и стан при
                гибели).
              </li>
              <li>
                <strong className="text-bb-text">Нейтральный Труп (100% управление, макс. 2 на доске):</strong>{' '}
                живёт 3 хода (можно отключить модификатором «💀 Трупы»). Клик/тап по Трупу открывает выбор приказа:{' '}
                <span className="font-bold text-emerald-400">зелёная клетка</span> — 100% шаг (Труп остаётся на поле),{' '}
                <span className="font-bold text-rose-400">красная клетка</span> — одноразовая 100% атака врага
                или турели (кроме Королей!), после удара Труп сразу рассыпается. Без приказа дикий Труп
                в конце раунда бродит сам, не трогает Королей и также рассыпается после атаки.
              </li>
            </ul>
          </div>

          <div className="rounded-xl border border-bb-border bg-bb-inset p-2.5">
            <div className="text-xs font-black text-sky-300">4. Звёздные войны</div>
            <ul className="mt-1 space-y-1">
              <li>
                <strong className="text-bb-text">Штурмовик → Оби-Ван:</strong> Имперская выучка (первый
                выстрел не отталкивает, КД 3) + Бластерный залп + Подавляющий огонь.
              </li>
              <li>
                <strong className="text-bb-text">Чубакка:</strong> Шерсть вуки (иммунитет к отталкиванию) +
                Арбалет вуки (прошивает 2 цели на линии) + Ярость вуки (атака + отброс).
              </li>
              <li>
                <strong className="text-bb-text">Дарт Мол:</strong> Двойной клинок (срезает смежную пешку
                при взятии / +5 урона в рейде) + Акробатический рывок + Бросок меча (до 3 кл.).
              </li>
              <li>
                <strong className="text-bb-text">Дарт Вейдер:</strong> Тёмная сторона + Удушение Силой
                + Бросок светового меча.
              </li>
              <li>
                <strong className="text-bb-text">Оби-Ван Кеноби:</strong> Форма III Соресу (блок 1-й
                дистанционной атаки раз в 3х) + Толчок Силой + Защита джедая (-70% урона / блок абилок).
              </li>
              <li>
                <strong className="text-bb-text">Магистр Йода (Король):</strong> Мудрость Силы (1× спасение
                с телепортом и иммунитет к контролю) + Атару-прыжок + Медитация Силы (сброс -1 КД + хил).
              </li>
            </ul>
          </div>

          <div className="rounded-xl border border-bb-border bg-bb-inset p-2.5">
            <div className="text-xs font-black text-purple-300">5. Чёрный Орден</div>
            <ul className="mt-1 space-y-1">
              <li>
                <strong className="text-bb-text">Аутрайдер → Корвус:</strong> Хищный стайный наскок +
                Дикий выпад + Стая (бонус рядом с союзником).
              </li>
              <li>
                <strong className="text-bb-text">Кулл Обсидиан:</strong> Титаническая броня (иммунитет к
                отталкиванию и непрямым взрывам, пробивает Голиафа) + Цепной молот (притяжение) +
                Сокрушение (AoE 3×3).
              </li>
              <li>
                <strong className="text-bb-text">Проксима Миднайт:</strong> Копьё сверхновой (снижает КД
                при взятии) + Бросок копья + Удар с разворота (бьёт 2 смежных врагов).
              </li>
              <li>
                <strong className="text-bb-text">Супергигант:</strong> Паразит разума (запрет абилок) +
                Ментальный взрыв (2 цели) + Подчинение (сдвиг врага на 1 клетку).
              </li>
              <li>
                <strong className="text-bb-text">Корвус Глейв:</strong> Бессмертная глефа (1× возрождение
                на 15 HP / 1 жизнь, пробивает броню) + Рассечение + Теневой рывок.
              </li>
              <li>
                <strong className="text-bb-text">Эбони Мо (Король):</strong> Телекинетический барьер
                (1× спасение) + Телекинез (переброс фигуры/обсидиана) + Гравитационный захват (стан).
              </li>
            </ul>
          </div>

          <div className="rounded-xl border border-bb-border bg-bb-inset p-2.5">
            <div className="text-xs font-black text-blue-300">6–7. Мстители и Кибертрон</div>
            <ul className="mt-1 space-y-1">
              <li>
                <strong className="text-bb-text">Мстители:</strong> Железный человек (Нано-броня + Унилуч),
                Тор (пробивной Мьёльнир + Громсекира), Халк (Гамма-ярость), Доктор Стрэндж (спасительные
                порталы!), Человек-паук и Человек-муравей.
              </li>
              <li>
                <strong className="text-bb-text">Кибертрон:</strong> Саундвейв (Звуковая волна + Лазербик),
                Шоквейв (пробивной Орбитальный луч), Айронхайд (Бастион), Старскрим (срыв телеграфов),
                Бамблби и Вехикон.
              </li>
            </ul>
          </div>

          <div className="rounded-xl border border-bb-border bg-bb-inset p-2.5">
            <div className="text-xs font-black text-emerald-300">8. Планета обезьян</div>
            <ul className="mt-1 space-y-1">
              <li>
                <strong className="text-bb-text">Цезарь (Король):</strong> «Обезьяны вместе — сила!» (1×
                спасение + аура соседям) + Боевой клич стаи (-1 КД союзникам) + Удар вожака.
              </li>
              <li>
                <strong className="text-bb-text">Коба, Морис, Ноа, Ракета, Разведчик:</strong> пробивной
                Трофейный автомат, Опека стаи (+12 HP и щит), орёл Сан-ди (срыв телеграфа сквозь стены) и
                тактическая рокировка с Королём!
              </li>
            </ul>
          </div>

          <div className="rounded-xl border border-bb-border bg-bb-inset p-2.5">
            <div className="text-xs font-black text-amber-300">9. Скибиди Туалеты</div>
            <ul className="mt-1 space-y-1">
              <li>
                <strong className="text-bb-text">G-Man Скибиди (Король):</strong> Титановая живучесть (1×
                спасение) + Двойной лазер из глаз + Командный рёв (-1 КД и срыв до 2 клеток телеграфа).
              </li>
              <li>
                <strong className="text-bb-text">Скибиди-Пила, Броне-Скибиди, Учёный, Глитч, Обычный:</strong>{' '}
                пробивной Вихрь пил, авторемонт Учёного (+5 HP/ход), Глитч-телепорт сквозь преграды и
                Молниеносный рикошет (сбивает 2 уворота Санса!).
              </li>
            </ul>
          </div>

          {/* Embedded Neutral Corpse Video Guide (PC + Mobile) */}
          <div
            data-testid="corpse-video-guide-card"
            className="rounded-xl border border-rose-500/35 bg-rose-950/15 p-2.5 space-y-2"
          >
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-1.5 text-xs font-black text-rose-300">
                <Video className="h-3.5 w-3.5 shrink-0" />
                <span>Видео-гайд: Нейтральный Труп</span>
              </div>
              <div className="inline-flex rounded-lg border border-bb-border bg-bb-card p-0.5">
                <button
                  type="button"
                  data-testid="corpse-video-pc-btn"
                  onClick={() => {
                    hapticFeedback('tap');
                    setCorpseVideoVariant('pc');
                  }}
                  className={`inline-flex min-h-[26px] items-center gap-1 rounded-md px-2 py-0.5 text-[10px] font-black transition cursor-pointer ${
                    corpseVideoVariant === 'pc'
                      ? 'bg-bb-accent text-white'
                      : 'text-bb-muted hover:text-bb-text'
                  }`}
                >
                  <Monitor className="h-3 w-3" />
                  <span>ПК версия</span>
                </button>
                <button
                  type="button"
                  data-testid="corpse-video-mobile-btn"
                  onClick={() => {
                    hapticFeedback('tap');
                    setCorpseVideoVariant('mobile');
                  }}
                  className={`inline-flex min-h-[26px] items-center gap-1 rounded-md px-2 py-0.5 text-[10px] font-black transition cursor-pointer ${
                    corpseVideoVariant === 'mobile'
                      ? 'bg-bb-accent text-white'
                      : 'text-bb-muted hover:text-bb-text'
                  }`}
                >
                  <Smartphone className="h-3 w-3" />
                  <span>Телефон</span>
                </button>
              </div>
            </div>

            <p className="text-[11px] leading-snug text-bb-muted">
              Наглядная демонстрация: появление Трупа (3 хода) после взятия в режиме Маднесса →
              выбор Трупа кликом/тапом → <span className="font-bold text-emerald-400">зелёные</span>{' '}
              клетки (100% шаг) и <span className="font-bold text-rose-400">красные</span> (100%
              натравить на врага) → гарантированное срабатывание!
            </p>

            <div className="overflow-hidden rounded-xl border border-bb-border bg-slate-950/90 p-1">
              <video
                key={corpseVideoVariant}
                data-testid="corpse-guide-video"
                controls
                playsInline
                muted
                loop
                preload="none"
                poster={resolveAudioAssetUrl(
                  corpseVideoVariant === 'mobile'
                    ? 'videos/corpse-guide-mobile-poster.jpg'
                    : 'videos/corpse-guide-pc-poster.jpg'
                )}
                src={resolveAudioAssetUrl(
                  corpseVideoVariant === 'mobile'
                    ? 'videos/corpse-guide-mobile.mp4'
                    : 'videos/corpse-guide-pc.mp4'
                )}
                className={
                  corpseVideoVariant === 'mobile'
                    ? 'mx-auto max-h-[380px] w-auto max-w-full rounded-lg bg-black'
                    : 'w-full rounded-lg bg-black'
                }
              />
            </div>
          </div>
        </div>
      )}

      {/* Section 3: Modifiers & 14 Random Events */}
      {tab === 'events' && (
        <div className="space-y-2.5 text-[11.5px] leading-relaxed text-bb-muted">
          <div className="grid gap-2 sm:grid-cols-2">
            <div className="rounded-xl border border-rose-500/35 bg-rose-950/15 p-2.5">
              <div className="text-xs font-black text-rose-300">♥ Модификатор «2 жизни»</div>
              <p className="mt-1">
                Каждая фигура выходит на доску с <strong className="text-bb-text">2 сердцами</strong>.
                1-й удар снимает 1 жизнь и отбрасывает атакующего обратно; 2-й удар уничтожает фигуру.
              </p>
            </div>
            <div className="rounded-xl border border-red-500/35 bg-red-950/15 p-2.5">
              <div className="text-xs font-black text-red-300">🩸 «Правила Маднесса»</div>
              <p className="mt-1">
                Павшие оставляют <strong className="text-bb-text">пятна крови</strong> (запрещают
                отступать 1 ход) и поднимают <strong className="text-bb-text">Нейтральный Труп</strong>.
                После <strong className="text-bb-text">3+ потерь подряд</strong> ваш Конь или Хэнк
                получает <strong className="text-rose-300">Ярость Маднесса</strong> (2 хода подряд!).
              </p>
            </div>
          </div>

          <div className="rounded-xl border border-bb-border bg-bb-inset p-2.5">
            <div className="mb-2 flex items-center gap-1.5 text-xs font-black text-amber-300">
              <Zap className="h-3.5 w-3.5" />
              Все 15 случайных событий (каждые 3 или 2 раунда)
            </div>
            <div className="grid gap-1.5 sm:grid-cols-2">
              {RANDOM_EVENT_GUIDE_ITEMS.map((ev) => (
                <div
                  key={ev.id}
                  className="rounded-lg border border-bb-border/80 bg-bb-card px-2 py-1.5"
                >
                  <div className="text-[11px] font-black text-bb-text">
                    {ev.icon} {ev.name}
                  </div>
                  <div className="mt-0.5 text-[10.5px] leading-snug text-bb-muted">{ev.desc}</div>
                </div>
              ))}
            </div>
          </div>
        </div>
      )}

      {/* Section 4: Boss Raid */}
      {tab === 'boss' && (
        <div className="space-y-2.5 text-[11.5px] leading-relaxed text-bb-muted">
          <div className="rounded-xl border border-amber-500/35 bg-amber-950/15 p-2.5">
            <div className="flex items-center gap-1.5 text-xs font-black text-amber-300">
              <ShieldAlert className="h-3.5 w-3.5" />
              Правила Босс-рейда
            </div>
            <ul className="mt-1 space-y-1">
              <li>
                Выберите фракцию отряда прямо перед боем:{' '}
                <strong className="text-bb-text">Кроссовер</strong>,{' '}
                <strong className="text-amber-300">Наёмники TF2</strong>,{' '}
                <strong className="text-rose-300">Madness Combat</strong>,{' '}
                <strong className="text-sky-300">Звёздные войны</strong> или{' '}
                <strong className="text-purple-300">Чёрный Орден</strong>! У отряда из 7 героев{' '}
                <strong className="text-bb-text">2 ОД за раунд</strong> (макс. 1 действие на героя,
                кроме Сандевистана Дэвида — 2-е действие бесплатно!).
              </li>
              <li>
                При атаке босса герой наносит урон и <strong className="text-bb-text">отскакивает назад</strong>{' '}
                на свою клетку. Все активки, пассивки, турели Инженера (блок рывка Глаза!) и
                воскрешение Джебуса работают против боссов и их <strong className="text-rose-300">каноничных союзников</strong>!
              </li>
              <li>
                <strong className="text-rose-300">Каноничные союзники боссов:</strong> Дарт Сидиус
                выходит с бойцами «Звёздных войн» (Штурмовик, Дарт Мол, Дарт Вейдер), а Танос — с
                лейтенантами «Чёрного Ордена» (Проксима, Кулл, Корвус, Эбони Мо). Они дерутся на стороне
                босса, но победа засчитывается сразу, как только падает сам Босс!
              </li>
              <li>
                <strong className="text-rose-300">Сложность «Кошмар»:</strong> переключается в карточке
                Босс-рейда — динамичные элитные механики вместо раздутого HP (+15% урон, Фаза 2 с 60% HP)
                для всех 9 боссов. Победа над всеми 9 на «Кошмаре» открывает рамку «Властелин Кошмара»!
              </li>
              <li>
                <strong className="text-amber-300">Защищай Короля!</strong> Если погибает ваш Король
                (любой из 9 Королей фракций) — немедленное поражение.
              </li>
            </ul>
          </div>

          <div className="grid gap-2">
            <div className="rounded-xl border border-bb-border bg-bb-inset p-2.5">
              <div className="flex items-center gap-1.5 text-xs font-black text-rose-300">
                <Skull className="h-3.5 w-3.5" /> Глаз Ктулху (2×2 • 160 HP)
              </div>
              <p className="mt-1">
                Призывает Слуг (15 HP), на ≤50% HP переходит в Фазу 2 и совершает смертельный рывок по
                всей линии — его останавливает <strong className="text-bb-text">Обсидиан Стива</strong>!
              </p>
            </div>
            <div className="rounded-xl border border-bb-border bg-bb-inset p-2.5">
              <div className="text-xs font-black text-orange-300">Стена Плоти (8×1 • 190 HP)</div>
              <p className="mt-1">
                Сдвигается вниз на 1 ряд каждые 2 хода (8-й ряд = поражение) и бьёт лазерами. Стив с{' '}
                <strong className="text-bb-text">Алмазной бронёй</strong> игнорирует отталкивание Стены.
              </p>
            </div>
            <div className="rounded-xl border border-bb-border bg-bb-inset p-2.5">
              <div className="text-xs font-black text-sky-300">Санс (1×1 • 1 HP • 5 Уворотов)</div>
              <p className="mt-1">
                Первые 5 попаданий сбивают заряды Уворота, 6-й удар побеждает. Телеграфирует перекрёстные
                Гастер-бластеры; <strong className="text-bb-text">Сандевистан</strong> и{' '}
                <strong className="text-bb-text">Тихий удар</strong> отлично сбивают увороты.
              </p>
            </div>
            <div className="rounded-xl border border-bb-border bg-bb-inset p-2.5">
              <div className="text-xs font-black text-indigo-300">Дарт Сидиус (1×1 • 155 HP)</div>
              <p className="mt-1">
                Бьёт <strong className="text-bb-text">Цепной молнией Силы</strong> (перепрыгивает на
                соседних героев — держите дистанцию!) и телепортируется после залпа. На «Кошмаре» оставляет
                проходимые <strong className="text-sky-300">⚡ электризованные клетки (-10 HP)</strong> и
                вызывает подмогу ситхов (Мол, Вейдер, Штурмовики).
              </p>
            </div>
            <div className="rounded-xl border border-bb-border bg-bb-inset p-2.5">
              <div className="text-xs font-black text-amber-300">Танос (2×2 • 200 HP)</div>
              <p className="mt-1">
                Чередует <strong className="text-bb-text">Камни Бесконечности</strong> (Силы, Пространства,
                Реальности + Времени на Кошмаре) и сражается с лейтенантами Чёрного Ордена. Во 2-й фазе
                заряжает <strong className="text-amber-300">🫰 Щелчок</strong>: за 2 хода нужно влить 45+
                (50+ на Кошмаре) урона, чтобы прервать Щелчок и оглушить Таноса на ход!
              </p>
            </div>
            <div className="rounded-xl border border-bb-border bg-bb-inset p-2.5">
              <div className="text-xs font-black text-purple-300">Мегатрон (2×2 • 210 HP) + NPC Оптимус Прайм</div>
              <p className="mt-1">
                На вашей стороне автономно сражается <strong className="text-sky-300">NPC Оптимус Прайм</strong>{' '}
                (Удар Матрицы каждые 3 хода сбивает Кибер-щит!). На Кошмаре пушка оставляет ЭМИ-зоны (+1 КД).
              </p>
            </div>
            <div className="rounded-xl border border-bb-border bg-bb-inset p-2.5">
              <div className="text-xs font-black text-amber-400">Кинг Конг (2×2 • 195 HP)</div>
              <p className="mt-1">
                Прыжок Титана, бросок каменных глыб (на Кошмаре разбитие валуна вплотную к Конгу бьёт ему{' '}
                <strong className="text-amber-300">+18 HP осколками!</strong>) и Боевой топор во 2-й фазе.
              </p>
            </div>
            <div className="rounded-xl border border-bb-border bg-bb-inset p-2.5">
              <div className="text-xs font-black text-sky-400">Годзилла (2×2 • 215 HP)</div>
              <p className="mt-1">
                <strong className="text-sky-300">Атомное дыхание</strong> по 2 колонкам оставляет проходимый{' '}
                <strong className="text-cyan-300">☢ Радиоактивный след</strong>. На Кошмаре во время зарядки
                активна <strong className="text-bb-text">Чешуя Альфы (-25% непробивного урона)</strong>!
              </p>
            </div>
            <div className="rounded-xl border border-bb-border bg-bb-inset p-2.5">
              <div className="text-xs font-black text-blue-400">Титан Камерамен (2×2 • 210 HP)</div>
              <p className="mt-1">
                <strong className="text-bb-text">Титан-молот</strong>, выжигающий <strong className="text-sky-300">Луч из ядра</strong>{' '}
                (+ выжженная линия на Кошмаре) и ослепляющая <strong className="text-cyan-200">Вспышка объектива</strong>.
              </p>
            </div>
            <div className="rounded-xl border border-amber-400/40 bg-amber-950/20 p-2.5">
              <div className="text-xs font-black text-amber-300">👑 Платина 50/50 — Титан Оптимус Прайм и Корона</div>
              <p className="mt-1">
                Соберите все 50 достижений, чтобы открыть <strong className="text-amber-200">Корону чемпиона</strong>{' '}
                в Профиле и секретный локальный режим <strong className="text-sky-300">Оптимус Прайм (Режим Титана 2×2, 500 HP, 3 ОД)</strong>!
              </p>
            </div>
          </div>
        </div>
      )}

      {/* Section 5: Constructor & Online P2P v2 */}
      {tab === 'constructor_p2p' && (
        <div className="space-y-2.5 text-[11.5px] leading-relaxed text-bb-muted">
          <div className="rounded-xl border border-bb-border bg-bb-inset p-2.5">
            <div className="flex items-center gap-1.5 text-xs font-black text-amber-300">
              <Grid3X3 className="h-3.5 w-3.5" />
              Открытый Конструктор доски (6×6 – 12×12)
            </div>
            <ul className="mt-1 space-y-1">
              <li>
                Выберите размер поля (<strong className="text-bb-text">6×6, 8×8, 10×10 или 12×12</strong>),
                смешивайте любые фракции, 9 спецбойцов Madness и нейтралов (Труп, Курица).
              </li>
              <li>
                Доступны 3 готовых пресета: <strong className="text-bb-text">«Классика»</strong>,{' '}
                <strong className="text-bb-text">«TF2 vs Madness»</strong> и{' '}
                <strong className="text-bb-text">«Полный хаос» (10×10)</strong>.
              </li>
              <li>
                Для запуска на доске должен стоять хотя бы <strong className="text-bb-text">1 Король Белых</strong>{' '}
                и <strong className="text-bb-text">1 Король Чёрных</strong> (Майерс, Пулемётчик или Джебус).
              </li>
            </ul>
          </div>

          <div className="rounded-xl border border-emerald-500/35 bg-emerald-950/15 p-2.5">
            <div className="text-xs font-black text-emerald-300">Онлайн P2P v5 + TURN Relay</div>
            <ul className="mt-1 space-y-1">
              <li>
                Хост создаёт комнату и отправляет другу 5-значный код или пригласительную ссылку{' '}
                <code className="rounded bg-bb-card px-1 text-emerald-300">?room=КОД</code>.
              </li>
              <li>
                <strong className="text-bb-text">Проверка версий и TURN:</strong> протокол v5 сверяет
                версии клиентов и поддерживает TURN Relay + расширенный пул STUN для стабильной связи
                через VPN и мобильные сети.
              </li>
              <li>
                <strong className="text-bb-text">Общий PRNG:</strong> Хост передаёт единый{' '}
                <code className="rounded bg-bb-card px-1 text-bb-text">rngSeed</code> — все 15 событий,
                действия дикого Трупа и телепорты на обоих устройствах совпадают на 100%. Поддерживаются
                Конструктор и реванш со сменой цветов!
              </li>
            </ul>
          </div>
        </div>
      )}
    </div>
  );
};

interface HowToPlayModalProps {
  open: boolean;
  initialTab?: GuideTabId;
  onClose: () => void;
}

export const HowToPlayModal: React.FC<HowToPlayModalProps> = ({
  open,
  initialTab = 'basics',
  onClose,
}) => {
  useBackHandler(open, onClose, 35);

  if (!open) return null;

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/85 p-2.5 backdrop-blur-md sm:p-4"
      onClick={(e) => {
        if (e.target === e.currentTarget) {
          hapticFeedback('tap');
          onClose();
        }
      }}
    >
      <div
        data-testid="how-to-play-modal"
        role="dialog"
        aria-modal="true"
        aria-label="Справочник: Как играть"
        className="arcade-scroll max-h-[calc(100dvh-1.5rem)] w-full max-w-2xl overflow-y-auto rounded-3xl border border-bb-border bg-bb-card p-4 shadow-2xl sm:p-6"
      >
        <div className="mb-4 flex items-center justify-between gap-2 border-b border-bb-border pb-3">
          <div className="flex items-center gap-2.5">
            <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-bb-accent/15 text-bb-accent ring-1 ring-bb-accent/40">
              <BookOpen className="h-5 w-5" />
            </div>
            <div>
              <h2 className="text-base font-black text-bb-text sm:text-lg">
                Как играть в Board Breakers
              </h2>
              <p className="text-[11px] text-bb-muted">
                Полный справочник механик, фракций, 15 событий, боссов и P2P v5
              </p>
            </div>
          </div>
          <button
            type="button"
            data-testid="close-how-to-play-btn"
            aria-label="Закрыть справочник"
            onClick={() => {
              hapticFeedback('tap');
              onClose();
            }}
            className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl border border-bb-border bg-bb-inset text-bb-muted transition hover:border-bb-accent hover:text-bb-text cursor-pointer"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <HowToPlayGuide initialTab={initialTab} />

        <div className="mt-4 flex items-center justify-center border-t border-bb-border pt-3">
          <IneffableLogo variant="footer" testId="ineffable-logo-guide" />
        </div>
      </div>
    </div>
  );
};

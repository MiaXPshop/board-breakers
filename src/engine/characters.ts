import {
  ALL_ABILITY_IDS,
  AbilityDefinition,
  CROSSOVER_BY_PIECE_TYPE,
  UnitDefinition,
  getUnitAbilityDef,
  getUnitActiveAbilities,
  getUnitDef,
  getUnitPassiveAbilities,
} from './factions';
import { AbilityId, BossDifficulty, BossId, Piece, PieceType, UnitId } from './types';

export { ALL_ABILITY_IDS };
export type { AbilityDefinition };

export type CharacterDefinition = UnitDefinition;

export const CHARACTER_CATALOG: Record<PieceType, CharacterDefinition> = CROSSOVER_BY_PIECE_TYPE;

export function getPieceDef(pieceOrType: Pick<Piece, 'type' | 'unitId' | 'faction'> | PieceType | UnitId): UnitDefinition {
  if (typeof pieceOrType === 'string') {
    if (pieceOrType in CHARACTER_CATALOG) {
      return CHARACTER_CATALOG[pieceOrType as PieceType];
    }
    return getUnitDef(pieceOrType as UnitId);
  }
  return getUnitDef(pieceOrType);
}

export function getActiveAbilities(
  pieceOrType: Pick<Piece, 'type' | 'unitId' | 'faction'> | PieceType | UnitId
): AbilityDefinition[] {
  if (typeof pieceOrType === 'string') {
    if (pieceOrType in CHARACTER_CATALOG) {
      return CHARACTER_CATALOG[pieceOrType as PieceType].abilities.filter((a) => a.type === 'active');
    }
    return getUnitActiveAbilities(pieceOrType as UnitId);
  }
  return getUnitActiveAbilities(pieceOrType);
}

export function getPassiveAbilities(
  pieceOrType: Pick<Piece, 'type' | 'unitId' | 'faction'> | PieceType | UnitId
): AbilityDefinition[] {
  if (typeof pieceOrType === 'string') {
    if (pieceOrType in CHARACTER_CATALOG) {
      return CHARACTER_CATALOG[pieceOrType as PieceType].abilities.filter((a) => a.type === 'passive');
    }
    return getUnitPassiveAbilities(pieceOrType as UnitId);
  }
  return getUnitPassiveAbilities(pieceOrType);
}

export function getAbilityDef(
  pieceOrType: Pick<Piece, 'type' | 'unitId' | 'faction'> | PieceType | UnitId,
  abilityId: AbilityId
): AbilityDefinition | undefined {
  if (typeof pieceOrType === 'string') {
    if (pieceOrType in CHARACTER_CATALOG) {
      return CHARACTER_CATALOG[pieceOrType as PieceType].abilities.find((a) => a.id === abilityId);
    }
    return getUnitAbilityDef(pieceOrType as UnitId, abilityId);
  }
  return getUnitAbilityDef(pieceOrType, abilityId);
}

export function getAbilityCooldown(piece: Piece, abilityId: AbilityId): number {
  return piece.cooldowns[abilityId] ?? 0;
}

export function getPrimaryActiveAbility(
  pieceOrType: Pick<Piece, 'type' | 'unitId' | 'faction'> | PieceType | UnitId
): AbilityDefinition | undefined {
  return getActiveAbilities(pieceOrType)[0];
}

export interface BossPreviewInfo {
  id: BossId;
  name: string;
  universe: string;
  sizeLabel: string;
  hpLabel: string;
  phaseRuleBadge?: string;
  difficulty: string;
  accentHex: string;
  summary: string;
  mechanics: string[];
}

export const BOSS_ORDER: readonly BossId[] = [
  'eye_of_cthulhu',
  'wall_of_flesh',
  'sans',
  'sidious',
  'thanos',
  'megatron',
  'king_kong',
];

export const BOSS_CATALOG: Record<BossId, BossPreviewInfo> = {
  eye_of_cthulhu: {
    id: 'eye_of_cthulhu',
    name: 'Глаз Ктулху',
    universe: 'Terraria',
    sizeLabel: '2×2 клетки',
    hpLabel: '160 HP',
    phaseRuleBadge: 'Фаза 2 с ≤50% HP',
    difficulty: 'Средний',
    accentHex: '#ef4444',
    summary: 'Гигантское всевидящее око с двумя боевыми фазами и роем Слуг.',
    mechanics: [
      'Фаза 1: перемещается и призывает Слуг Ктулху (15 HP)',
      'Фаза 2 (≤50% HP): яростный облик и рывок через всю линию/колонку',
      'Обсидиан Стива способен остановить смертельный рывок',
    ],
  },
  wall_of_flesh: {
    id: 'wall_of_flesh',
    name: 'Стена Плоти',
    universe: 'Terraria',
    sizeLabel: '8×1 (весь ряд)',
    hpLabel: '190 HP',
    phaseRuleBadge: 'Сдвиг каждые 2 хода',
    difficulty: 'Сложный',
    accentHex: '#f97316',
    summary: 'Неумолимая стена во всю ширину поля, сдвигающаяся вниз каждые 2 хода.',
    mechanics: [
      'Сдвигается вниз на 1 ряд каждые 2 хода (8-й ряд = поражение)',
      'Отталкивает героев на ряд вниз с 20 урона при столкновении',
      'Телеграфирует лазерные залпы по 3–4 клеткам каждый ход',
    ],
  },
  sans: {
    id: 'sans',
    name: 'Санс',
    universe: 'Undertale',
    sizeLabel: '1×1 клетка',
    hpLabel: '1 HP • 5 Уворотов',
    phaseRuleBadge: '3 луча с ≤2 уворотов',
    difficulty: 'Эксперт',
    accentHex: '#22d3ee',
    summary: 'Легчайший враг с 1 HP — но сначала нужно сбить все 5 зарядов Уворота.',
    mechanics: [
      'Первые 5 попаданий сбивают Увороты, 6-й удар приносит победу',
      'Телеграфирует перекрёстные лучи Гастер-бластеров по рядам и столбцам',
      'При ≤2 уворотах включает усиленный залп из 3 Гастер-бластеров',
      'Сандевистан Дэвида позволяет сбить 2 уворота за один раунд!',
    ],
  },
  sidious: {
    id: 'sidious',
    name: 'Дарт Сидиус',
    universe: 'Star Wars',
    sizeLabel: '1×1 клетка',
    hpLabel: '155 HP',
    phaseRuleBadge: 'Фаза 2 с ≤50% HP',
    difficulty: 'Сложный',
    accentHex: '#8b5cf6',
    summary: 'Неуловимый Владыка ситхов: телепортируется после ударов, бьёт Цепной молнией и ведёт бойцов Империи.',
    mechanics: [
      'Цепная молния Силы: перескакивает с цели на соседнюю союзную фигуру (держите строй врассыпную!)',
      'Телепортируется в безопасную клетку после каждого хода; в Фазе 2 (≤50%) бьёт двойной молнией',
      'Каноничные союзники: начинает со Штурмовиком (бластер), во 2-й фазе вызывает Дарта Вейдера или Мола',
      'Уход с красного телеграфа полностью гасит цепной разряд молнии',
    ],
  },
  thanos: {
    id: 'thanos',
    name: 'Танос',
    universe: 'Marvel',
    sizeLabel: '2×2 клетки',
    hpLabel: '200 HP',
    phaseRuleBadge: 'Щелчок в Фазе 2 (≤50%)',
    difficulty: 'Эксперт',
    accentHex: '#eab308',
    summary: 'Безумный Титан с Перчаткой Бесконечности и лейтенантами Чёрного Ордена. Сорвите Щелчок во 2-й фазе!',
    mechanics: [
      'Камни Бесконечности: чередует Камень Силы (AoE), Пространства (притяжение) и Реальности (обломки)',
      'Щелчок (Фаза 2, ≤50% HP): нанесите ≥45 урона за 2 хода, чтобы СОРВАТЬ каст и оглушить Таноса на 1 ход!',
      'Каноничные союзники: Проксима Миднайт и Кулл Обсидиан со старта + подкрепление Корвуса во 2-й фазе',
      'Провал срыва Щелчка стирает половину отряда и тяжело ранит Короля',
    ],
  },
  megatron: {
    id: 'megatron',
    name: 'Мегатрон',
    universe: 'Cybertron',
    sizeLabel: '2×2 клетки',
    hpLabel: '210 HP',
    phaseRuleBadge: 'NPC Оптимус Прайм • Фаза 2 ≤50%',
    difficulty: 'Эксперт',
    accentHex: '#a855f7',
    summary:
      'Предводитель Десептиконов с Термоядерной пушкой и Кибер-щитом. На вашей стороне автономно сражается NPC Оптимус Прайм!',
    mechanics: [
      'Союзник NPC Оптимус Прайм (72 HP): действует сам в конце хода (не тратит ОД), каждые 3 раунда бьёт Матрицей Лидерства (-30 ур., сбивает Кибер-щит и 2 кл. телеграфа!)',
      'Кибер-щит: снижает непробивной урон на 45% до Удара Матрицы или пробивной атаки',
      'Каноничные союзники Десептиконы: Вехикон и Старскрим со старта + Шоквейв во 2-й фазе',
      'Сохраните Оптимуса живым до победы ради достижения «Спина к спине» и рамки «Матрица Лидерства»!',
    ],
  },
  king_kong: {
    id: 'king_kong',
    name: 'Кинг Конг',
    universe: 'MonsterVerse',
    sizeLabel: '2×2 клетки',
    hpLabel: '195 HP',
    phaseRuleBadge: 'Валуны • Топор в Фазе 2',
    difficulty: 'Сложный',
    accentHex: '#d97706',
    summary:
      'Могучий Титан Острова Черепа: прыгает с ударной волной, швыряет каменные глыбы и берёт Боевой топор во 2-й фазе.',
    mechanics: [
      'Прыжок Титана: меняет позицию 2×2 с ударной волной и отталкиванием героев без иммунитета',
      'Бросок валунов: ставит каменные глыбы на 2 хода (разбиваются пробивными/взрывными атаками)',
      'Фаза 2 (≤50% HP): Боевой топор — рубящий удар по 2 вертикалям, пробивающий временные щиты!',
      'Соло-босс без союзной фракции — держите отряд мобильным и разбивайте валуны',
    ],
  },
};

/**
 * Dynamically generates contradiction-free Boss briefing text, badges, and mechanics
 * for the selected Boss Raid difficulty (`normal` or `nightmare`).
 */
export function getBossPreviewInfo(
  bossId: BossId,
  difficulty: BossDifficulty = 'normal'
): BossPreviewInfo {
  const base = BOSS_CATALOG[bossId];
  if (difficulty !== 'nightmare') {
    return base;
  }

  switch (bossId) {
    case 'eye_of_cthulhu':
      return {
        ...base,
        hpLabel: '185 HP',
        phaseRuleBadge: 'Фаза 2 с ≤60% • +15% урон',
        difficulty: 'Кошмар',
        summary:
          'Агрессивное око с 185 HP, бешеным роем, перекрёстными рывками и вампиризмом при простое отряда.',
        mechanics: [
          'Бешеный рой: призывает сразу 2 Слуги Ктулху с разных флангов (макс. 4 на поле)',
          'Фаза 2 (≤60% HP): Перекрёстный рывок — линия рывка + смежная зона (+15% урон)',
          'Вампиризм ярости: без урона по Глазу за раунд босс лечится на +12 HP',
          'Обсидиан Стива и турель Инженера всё ещё останавливают рывок',
        ],
      };
    case 'wall_of_flesh':
      return {
        ...base,
        hpLabel: '210 HP',
        phaseRuleBadge: 'Фаза 2 с ≤60% • +15% урон',
        difficulty: 'Кошмар',
        summary:
          'Ускоренная стена с 210 HP, выжигающая поле непроходимой лавой и давящая каждый ход во 2-й фазе.',
        mechanics: [
          'Неумолимый пресс: с ≤60% HP (Фаза 2) сдвигается вниз КАЖДЫЙ раунд (1 ход)',
          'Выжженная лава: пустые клетки после лазеров становятся непроходимой лавой на 1 ход',
          'Усиленные лазеры и отталкивание (+15% урона; 8-й ряд = поражение)',
          'Алмазная броня Стива поглощает урон от столкновения со Стеной',
        ],
      };
    case 'sans':
      return {
        ...base,
        hpLabel: '1 HP • 6 Уворотов',
        phaseRuleBadge: '3 луча с ≤3 уворотов • +15% урон',
        difficulty: 'Кошмар',
        summary:
          'Беспощадный хранитель с 1 HP и 6 уворотами: охотится на Короля и накладывает ядовитую Карму (KR).',
        mechanics: [
          'Первые 6 попаданий сбивают Увороты, 7-й удар приносит победу',
          'Охота на Короля: минимум 1 Гастер-бластер каждый ход бьёт в ряд или колонку Короля',
          'Карма (KR): попадание луча накладывает -6 HP урона в начале следующего хода отряда',
          'Усиленный залп из 3 Гастер-бластеров включается уже с ≤3 уворотов (+15% урон)',
        ],
      };
    case 'sidious':
      return {
        ...base,
        hpLabel: '175 HP',
        phaseRuleBadge: 'Фаза 2 с ≤60% • +15% урон',
        difficulty: 'Кошмар',
        summary:
          'Император в полной мощи (175 HP): Шторм Силы с 2 перескоками, электризующий поле, и Приказ 66 с элитными ситхами.',
        mechanics: [
          'Шторм Силы: Цепная молния делает до 2 перескоков по соседям и оставляет клетки ⚡ ТОК (-10 HP при заходе)',
          'Приказ 66 (Фаза 2, ≤60%): вызывает подкрепление ситхов (до 3 союзников) или притягивает героя Силой',
          'Каноничные союзники: Штурмовик + Дарт Мол со старта, Дарт Вейдер во 2-й фазе',
          'Двойная телеграфируемая молния во 2-й фазе (+15% урон) и телепорт после атаки',
        ],
      };
    case 'thanos':
      return {
        ...base,
        hpLabel: '225 HP',
        phaseRuleBadge: 'Щелчок 50 ур. с ≤60% • +15% урон',
        difficulty: 'Кошмар',
        summary:
          'Титан Кошмара (225 HP): усиленный порог срыва Щелчка, искажение времени Камнем Времени и полный натиск Чёрного Ордена.',
        mechanics: [
          'Усиленный Щелчок (Фаза 2, ≤60% HP): требуется ≥50 урона за 2 хода для срыва и оглушения Таноса',
          'Камень Времени (Фаза 2): раз в 3 раунда добавляет +1 к КД ближайших героев',
          'Каноничные союзники: Проксима + Кулл со старта, Корвус Глейв и Эбони Мо / Аутрайдер во 2-й фазе (до 3)',
          'Камни Силы, Пространства и Реальности с усиленным уроном (+15%) и обломками на поле',
        ],
      };
    case 'megatron':
      return {
        ...base,
        hpLabel: '235 HP',
        phaseRuleBadge: 'Фаза 2 с ≤60% • ЭМИ +15% урон',
        difficulty: 'Кошмар',
        summary:
          'Мегатрон в полной ярости (235 HP): Перегрузка термоядра с ЭМИ-зонами, частый Кибер-щит и Десептиконы, охотящиеся на Оптимуса Прайма!',
        mechanics: [
          'Перегрузка термоядра: Термоядерная пушка оставляет проходимые ⚡ ЭМИ-зоны (+1 КД способностей при заходе)',
          'Охота на Прайма: Десептиконы (до 3 на поле) фокусят союзного NPC Оптимуса — прикрывайте и лечите его!',
          'Ускоренный Кибер-щит во 2-й фазе (≤60% HP): сбивайте Ударом Матрицы Оптимуса или пробитием',
          'Выживание Оптимуса Прайма до победы открывает достижение «Спина к спине» и рамку «Матрица Лидерства»',
        ],
      };
    case 'king_kong':
      return {
        ...base,
        hpLabel: '220 HP',
        phaseRuleBadge: 'Фаза 2 с ≤60% • +15% урон',
        difficulty: 'Кошмар',
        summary:
          'Альфа-Титан Кошмара (220 HP): Сейсмический афтершок, ускоренный Боевой топор и взрывные осколки валунов!',
        mechanics: [
          'Сейсмический афтершок: Прыжок Титана накрывает дополнительный сектор ударных трещин (+15% урона)',
          'Ярость Альфы (Фаза 2, ≤60%): Боевой топор (пробивает щиты!) заряжается через ход',
          'Контр-тактика «Осколки»: разрушение валуна вплотную к Конгу наносит ему +18 HP бонусного урона!',
          'Мобильный соло-босс — используйте пробивные способности для разбития валунов рядом с Конгом',
        ],
      };
  }
}

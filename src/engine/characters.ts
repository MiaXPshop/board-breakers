import { AbilityId, BossId, Piece, PieceType } from './types';

export const ALL_ABILITY_IDS: readonly AbilityId[] = [
  'heat_vision',
  'undying',
  'shadow_step',
  'silent_slash',
  'get_over_here',
  'obsidian_block',
  'force_choke',
  'sandevistan',
] as const;

export interface AbilityDefinition {
  id: AbilityId;
  name: string;
  type: 'active' | 'passive';
  selfCast?: boolean;
  cooldown: number;
  range: number;
  accentHex: string;
  shortDesc: string;
  chessDesc: string;
  bossDesc: string;
  bossDamage: number;
  raidHeal?: number;
}

export interface CharacterDefinition {
  pieceType: PieceType;
  chessRoleRu: string;
  name: string;
  universe: string;
  accentHex: string;
  abilities: AbilityDefinition[];
  raidHp: number;
  raidAttack: number;
  aiValue: number;
}

export const CHARACTER_CATALOG: Record<PieceType, CharacterDefinition> = {
  queen: {
    pieceType: 'queen',
    chessRoleRu: 'Ферзь',
    name: 'Супермен',
    universe: 'DC Comics',
    accentHex: '#ef4444',
    abilities: [
      {
        id: 'heat_vision',
        name: 'Лазер из глаз',
        type: 'active',
        cooldown: 3,
        range: 3,
        accentHex: '#ef4444',
        shortDesc: 'Уничтожает цель по прямой в радиусе 3 без перемещения.',
        chessDesc:
          'Выжигает вражескую фигуру по прямой (8 направлений, до 3 клеток, блокируется препятствиями) без перемещения. КД: 3 хода.',
        bossDesc:
          'Выпускает тепловой луч (до 3 клеток по прямой): 25 урона боссу или мгновенно сжигает Слугу Ктулху. КД: 3 хода.',
        bossDamage: 25,
      },
    ],
    raidHp: 45,
    raidAttack: 22,
    aiValue: 900,
  },
  king: {
    pieceType: 'king',
    chessRoleRu: 'Король',
    name: 'Майкл Майерс',
    universe: 'Halloween',
    accentHex: '#f59e0b',
    abilities: [
      {
        id: 'undying',
        name: 'Неубиваемый',
        type: 'passive',
        cooldown: 0,
        range: 1,
        accentHex: '#f59e0b',
        shortDesc: '1 раз за партию переживает смертельный удар и телепортируется.',
        chessDesc:
          'Пассивка: 1 раз за партию переживает смертельный удар и телепортируется на свободную соседнюю клетку.',
        bossDesc:
          'Пассивка: 1 раз за бой переживает смертельный удар (остаётся 15 HP) и телепортируется на свободную безопасную клетку вне телеграфа. Защищай Короля!',
        bossDamage: 0,
      },
      {
        id: 'shadow_step',
        name: 'Шаг из тени',
        type: 'active',
        cooldown: 4,
        range: 2,
        accentHex: '#8b5cf6',
        shortDesc: 'Телепорт на свободную клетку в радиусе 2 сквозь фигуры и обсидиан.',
        chessDesc:
          'Мгновенно телепортируется на любую свободную клетку в радиусе 2 клеток (игнорируя фигуры и обсидиан). Можно уйти из-под шаха! КД: 4 хода.',
        bossDesc:
          'Телепортируется на любую свободную клетку в радиусе 2 клеток сквозь препятствия — идеально для выхода из красных телеграфов. КД: 4 хода.',
        bossDamage: 0,
      },
      {
        id: 'silent_slash',
        name: 'Тихий удар',
        type: 'active',
        cooldown: 3,
        range: 1,
        accentHex: '#ef4444',
        shortDesc: 'Удар клинком в радиусе 1 без перемещения (+10 HP в босс-файте).',
        chessDesc:
          'Наносит смертельный удар клинком по соседнему врагу (радиус 1) БЕЗ перемещения на его клетку (проверяет пассивку вражеского Короля). КД: 3 хода.',
        bossDesc:
          'Удар клинком в радиусе 1 без перемещения: 24 урона боссу или миньону (сбивает 1 уворот Сансу) и лечит Майерса на +10 HP. КД: 3 хода.',
        bossDamage: 24,
        raidHeal: 10,
      },
    ],
    raidHp: 50,
    raidAttack: 18,
    aiValue: 10000,
  },
  knight: {
    pieceType: 'knight',
    chessRoleRu: 'Конь',
    name: 'Скорпион',
    universe: 'Mortal Kombat',
    accentHex: '#f97316',
    abilities: [
      {
        id: 'get_over_here',
        name: 'Get Over Here',
        type: 'active',
        cooldown: 3,
        range: 3,
        accentHex: '#f97316',
        shortDesc: 'Притягивает врага по прямой в радиусе 3 на клетку перед собой.',
        chessDesc:
          'Гарпун по прямой на 2–3 клетки: притягивает вражескую фигуру на свободную клетку прямо перед Скорпионом. КД: 3 хода.',
        bossDesc:
          'Гарпун по прямой (1–3 клетки): 18 урона (включая удар в упор!) по боссу или миньону, притягивая выживших миньонов к себе. КД: 3 хода.',
        bossDamage: 18,
      },
    ],
    raidHp: 45,
    raidAttack: 20,
    aiValue: 330,
  },
  rook: {
    pieceType: 'rook',
    chessRoleRu: 'Ладья',
    name: 'Стив',
    universe: 'Minecraft',
    accentHex: '#a855f7',
    abilities: [
      {
        id: 'obsidian_block',
        name: 'Блок обсидиана',
        type: 'active',
        cooldown: 3,
        range: 2,
        accentHex: '#a855f7',
        shortDesc: 'Ставит непроходимый обсидиан в радиусе 2 на 2 хода.',
        chessDesc:
          'Устанавливает непроходимый блок обсидиана на свободную клетку в радиусе 2 на 2 хода. Блокирует ход, лазеры и гарпун. КД: 3 хода.',
        bossDesc:
          'Ставит блок обсидиана в радиусе 2 на 2 хода: останавливает рывок Глаза Ктулху, блокирует Слуг и поглощает выстрелы. КД: 3 хода.',
        bossDamage: 0,
      },
    ],
    raidHp: 55,
    raidAttack: 18,
    aiValue: 500,
  },
  bishop: {
    pieceType: 'bishop',
    chessRoleRu: 'Слон',
    name: 'Дарт Вейдер',
    universe: 'Star Wars',
    accentHex: '#ec4899',
    abilities: [
      {
        id: 'force_choke',
        name: 'Удушье Силой',
        type: 'active',
        cooldown: 3,
        range: 3,
        accentHex: '#ec4899',
        shortDesc: 'Замораживает врага в радиусе 3 на 1 ход.',
        chessDesc:
          'Замораживает вражескую фигуру в радиусе 3 клеток на 1 ход (не может ходить и применять способности). КД: 3 хода.',
        bossDesc:
          'В радиусе 3 клеток: 16 урона миньону (или заморозка) / 16 урона боссу и срыв 1 опасной клетки телеграфа (или сбитие уворота Санса). КД: 3 хода.',
        bossDamage: 16,
      },
    ],
    raidHp: 40,
    raidAttack: 18,
    aiValue: 340,
  },
  pawn: {
    pieceType: 'pawn',
    chessRoleRu: 'Пешка',
    name: 'Дэвид Мартинес',
    universe: 'Cyberpunk: Edgerunners',
    accentHex: '#facc15',
    abilities: [
      {
        id: 'sandevistan',
        name: 'Сандевистан',
        type: 'active',
        selfCast: true,
        cooldown: 4,
        range: 0,
        accentHex: '#facc15',
        shortDesc: 'Даёт 2 действия подряд в этом ходу с неоновым шлейфом.',
        chessDesc:
          'Имплант Сандевистан: мгновенная активация даёт Дэвиду 2 хода/взятия подряд за этот ход без передачи очереди. КД: 4 хода.',
        bossDesc:
          'Мгновенно активирует ускорение: Дэвид совершает 2 хода/атаки подряд (второе действие бесплатное, не тратит ОД!). КД: 4 хода.',
        bossDamage: 0,
      },
    ],
    raidHp: 32,
    raidAttack: 14,
    aiValue: 110,
  },
};

export function getActiveAbilities(pieceType: PieceType): AbilityDefinition[] {
  return CHARACTER_CATALOG[pieceType].abilities.filter((a) => a.type === 'active');
}

export function getPassiveAbilities(pieceType: PieceType): AbilityDefinition[] {
  return CHARACTER_CATALOG[pieceType].abilities.filter((a) => a.type === 'passive');
}

export function getAbilityDef(
  pieceType: PieceType,
  abilityId: AbilityId
): AbilityDefinition | undefined {
  return CHARACTER_CATALOG[pieceType].abilities.find((a) => a.id === abilityId);
}

export function getAbilityCooldown(piece: Piece, abilityId: AbilityId): number {
  return piece.cooldowns[abilityId] ?? 0;
}

export function getPrimaryActiveAbility(pieceType: PieceType): AbilityDefinition | undefined {
  return getActiveAbilities(pieceType)[0];
}

export interface BossPreviewInfo {
  id: BossId;
  name: string;
  universe: string;
  sizeLabel: string;
  hpLabel: string;
  difficulty: string;
  accentHex: string;
  summary: string;
  mechanics: string[];
}

export const BOSS_CATALOG: Record<BossId, BossPreviewInfo> = {
  eye_of_cthulhu: {
    id: 'eye_of_cthulhu',
    name: 'Глаз Ктулху',
    universe: 'Terraria',
    sizeLabel: '2×2 клетки',
    hpLabel: '160 HP',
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
    difficulty: 'Эксперт',
    accentHex: '#22d3ee',
    summary: 'Легчайший враг с 1 HP — но сначала нужно сбить все 5 зарядов Уворота.',
    mechanics: [
      'Первые 5 попаданий сбивают Увороты, 6-й удар приносит победу',
      'Телеграфирует перекрёстные лучи Гастер-бластеров по рядам и столбцам',
      'Сандевистан Дэвида позволяет сбить 2 уворота за один раунд!',
    ],
  },
};

import { AbilityId, FactionId, PieceType, UnitId } from '../types';

export interface AbilityDefinition {
  id: AbilityId;
  name: string;
  type: 'active' | 'passive';
  selfCast?: boolean;
  twoStepTarget?: boolean; // e.g. Medic Swap (pick ally 1 -> pick ally 2)
  cooldown: number;
  range: number;
  accentHex: string;
  shortDesc: string;
  chessDesc: string;
  bossDesc: string;
  bossDamage: number;
  raidHeal?: number;
}

export interface UnitDefinition {
  unitId: UnitId;
  faction: FactionId;
  pieceType: PieceType;
  isKingRole?: boolean;
  isSpecial?: boolean;
  chessRoleRu: string;
  name: string;
  universe: string;
  accentHex: string;
  movementNote?: string;
  abilities: AbilityDefinition[];
  raidHp: number;
  raidAttack: number;
  aiValue: number;
}

export const CROSSOVER_UNITS: Record<
  'superman' | 'myers' | 'scorpion' | 'steve' | 'jotaro' | 'vader' | 'david',
  UnitDefinition
> = {
  superman: {
    unitId: 'superman',
    faction: 'crossover',
    pieceType: 'queen',
    chessRoleRu: 'Ферзь',
    name: 'Супермен',
    universe: 'DC Comics',
    accentHex: '#ef4444',
    abilities: [
      {
        id: 'kryptonian_resilience',
        name: 'Криптонская стойкость',
        type: 'passive',
        cooldown: 4,
        range: 0,
        accentHex: '#60a5fa',
        shortDesc: 'Раз в 4 хода блокирует заморозку/оглушение и снижает урон босса на 40%.',
        chessDesc:
          'Пассивка: раз в 4 хода автоматически блокирует попытку заморозить или оглушить Супермена.',
        bossDesc:
          'Пассивка: раз в 4 хода снижает входящий урон босса на 40% и блокирует эффекты контроля.',
        bossDamage: 0,
      },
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
      {
        id: 'frost_breath',
        name: 'Ледяное дыхание',
        type: 'active',
        cooldown: 3,
        range: 2,
        accentHex: '#38bdf8',
        shortDesc: 'Замораживает врага в радиусе 2 на 1 ход.',
        chessDesc:
          'Ледяной вихрь замораживает вражескую фигуру в радиусе 2 клеток на 1 ход. КД: 3 хода.',
        bossDesc:
          'Замораживает Слугу Ктулху и наносит 12 урона боссу или миньону в радиусе 2 клеток. КД: 3 хода.',
        bossDamage: 12,
      },
    ],
    raidHp: 45,
    raidAttack: 22,
    aiValue: 900,
  },
  myers: {
    unitId: 'myers',
    faction: 'crossover',
    pieceType: 'king',
    isKingRole: true,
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
  scorpion: {
    unitId: 'scorpion',
    faction: 'crossover',
    pieceType: 'knight',
    chessRoleRu: 'Конь',
    name: 'Скорпион',
    universe: 'Mortal Kombat',
    accentHex: '#f97316',
    abilities: [
      {
        id: 'hellfire_trail',
        name: 'Адское пламя',
        type: 'passive',
        cooldown: 0,
        range: 1,
        accentHex: '#ea580c',
        shortDesc: 'Клетка, с которой он убил врага, 1 ход горит и блокирует вход врагов.',
        chessDesc:
          'Пассивка: при уничтожении врага клетка, с которой атаковал Скорпион, на 1 ход вспыхивает пламенем (непроходима для врагов).',
        bossDesc:
          'Пассивка: после убийства миньона оставляет огненную клетку на 1 ход, обжигающую врагов.',
        bossDamage: 8,
      },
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
      {
        id: 'fire_teleport',
        name: 'Огненный телепорт',
        type: 'active',
        cooldown: 4,
        range: 3,
        accentHex: '#fb923c',
        shortDesc: 'Перенос на свободную клетку рядом с врагом в радиусе 3.',
        chessDesc:
          'Вспышка адского пламени переносит Скорпиона на свободную клетку, соседнюю с врагом в радиусе 3. КД: 4 хода.',
        bossDesc:
          'Телепортируется на свободную клетку рядом с боссом или миньоном в радиусе 3 — идеально для обхода телеграфов. КД: 4 хода.',
        bossDamage: 0,
      },
    ],
    raidHp: 45,
    raidAttack: 20,
    aiValue: 340,
  },
  steve: {
    unitId: 'steve',
    faction: 'crossover',
    pieceType: 'rook',
    chessRoleRu: 'Ладья',
    name: 'Стив',
    universe: 'Minecraft',
    accentHex: '#a855f7',
    abilities: [
      {
        id: 'diamond_armor',
        name: 'Алмазная броня',
        type: 'passive',
        cooldown: 0,
        range: 0,
        accentHex: '#22d3ee',
        shortDesc: 'Иммунитет к отталкиванию и непрямым взрывам.',
        chessDesc:
          'Пассивка: Стив не подвержен отталкиванию (Гарпун, Вихрь, Потоп, Голиаф) и непрямым взрывам (мины, ТНТ, Подрывник).',
        bossDesc:
          'Пассивка: Стив не отбрасывается Стеной Плоти и защищён от непрямых взрывов.',
        bossDamage: 0,
      },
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
      {
        id: 'tnt_blast',
        name: 'Взрыв ТНТ',
        type: 'active',
        selfCast: true,
        cooldown: 4,
        range: 1,
        accentHex: '#ef4444',
        shortDesc: 'Подрывает препятствия, турели и врагов в радиусе 1 без движения.',
        chessDesc:
          'Детонирует блок ТНТ: уничтожает вражеские фигуры, препятствия и турели в радиусе 1 клетки вокруг Стива без перемещения (не задевает союзников). КД: 4 хода.',
        bossDesc:
          'Подрывает ТНТ вокруг себя (радиус 1): 22 урона боссу/миньонам и очищает мешающие препятствия. КД: 4 хода.',
        bossDamage: 22,
      },
    ],
    raidHp: 55,
    raidAttack: 18,
    aiValue: 510,
  },
  jotaro: {
    unitId: 'jotaro',
    faction: 'crossover',
    pieceType: 'bishop',
    chessRoleRu: 'Слон',
    name: 'Джотаро Кудзё',
    universe: "JoJo's Bizarre Adventure",
    accentHex: '#a855f7',
    abilities: [
      {
        id: 'menacing_aura',
        name: 'Угрожающе (ゴゴゴ)',
        type: 'passive',
        cooldown: 3,
        range: 0,
        accentHex: '#c084fc',
        shortDesc: 'Аура ゴゴゴ: раз в 3 хода ослабляет первый удар (-45% в рейде / щит в шахматах), а взятия сокращают КД на 1.',
        chessDesc:
          'Пассивка: при атаках окружает цель аурой ゴゴゴ; раз в 3 хода поглощает первый нелетальный/непрямой удар, а каждое взятие сокращает КД способностей Джотаро на 1 ход.',
        bossDesc:
          'Пассивка: Star Platinum раз в 3 хода снижает первый входящий удар босса или миньона на 45% с аурой ゴゴゴ.',
        bossDamage: 0,
      },
      {
        id: 'ora_rush',
        name: 'Ора-Ора',
        type: 'active',
        cooldown: 3,
        range: 2,
        accentHex: '#a855f7',
        shortDesc: 'Шквал ударов Star Platinum (1–2 клетки): пробивает броню/обсидиан или наносит 24 урона боссу.',
        chessDesc:
          'Молниеносная серия ударов Star Platinum по прямой (8 направлений, 1–2 клетки) без перемещения: пробивает броню и разбивает блоки обсидиана и турели! КД: 3 хода.',
        bossDesc:
          'Обрушивает шквал ударов Star Platinum в радиусе 1–2 клеток: 24 урона боссу или миньону (сбивает уворот Сансу). КД: 3 хода.',
        bossDamage: 24,
      },
      {
        id: 'star_platinum_the_world',
        name: 'Star Platinum: The World',
        type: 'active',
        cooldown: 4,
        range: 3,
        accentHex: '#e879f9',
        shortDesc: 'Остановка времени (радиус 3): замораживает врага на 1 ход; в рейде не тратит ОД и срывает телеграф.',
        chessDesc:
          'Останавливает время для вражеской фигуры в радиусе 3 клеток — цель заморожена на 1 ход (проверяет стойкость Супермена). КД: 4 хода.',
        bossDesc:
          'Останавливает время в радиусе 3 клеток: 14 урона боссу/миньону (заморозка миньона, сбитие 1 уворота Санса, срыв 1 клетки телеграфа) и не тратит ОД отряда (союзник получает +1 действие)! КД: 4 хода.',
        bossDamage: 14,
      },
    ],
    raidHp: 44,
    raidAttack: 19,
    aiValue: 365,
  },
  vader: {
    unitId: 'vader',
    faction: 'crossover',
    pieceType: 'bishop',
    isSpecial: true,
    chessRoleRu: 'Слон',
    name: 'Дарт Вейдер',
    universe: 'Star Wars • скоро фракция',
    accentHex: '#ec4899',
    abilities: [
      {
        id: 'sith_armor',
        name: 'Броня ситха',
        type: 'passive',
        cooldown: 3,
        range: 0,
        accentHex: '#a855f7',
        shortDesc: 'Раз в 3 хода поглощает первый нелетальный удар / снижает урон босса на 50%.',
        chessDesc:
          'Пассивка: раз в 3 хода поглощает первый нелетальный урон (в т.ч. потерю 1-й жизни в режиме «2 жизни» или непрямой урон).',
        bossDesc:
          'Пассивка: раз в 3 хода снижает входящий урон от босса или миньона на 50%.',
        bossDamage: 0,
      },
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
      {
        id: 'saber_throw',
        name: 'Бросок светового меча',
        type: 'active',
        cooldown: 3,
        range: 3,
        accentHex: '#f43f5e',
        shortDesc: 'Удар световым мечом по прямой до 3 клеток.',
        chessDesc:
          'Бросает световой меч по прямой (8 направлений, до 3 клеток), поражая врага без перемещения. КД: 3 хода.',
        bossDesc:
          'Бросает световой меч по прямой (до 3 клеток): 20 урона боссу или миньону. КД: 3 хода.',
        bossDamage: 20,
      },
    ],
    raidHp: 40,
    raidAttack: 18,
    aiValue: 350,
  },
  david: {
    unitId: 'david',
    faction: 'crossover',
    pieceType: 'pawn',
    chessRoleRu: 'Пешка',
    name: 'Дэвид Мартинес',
    universe: 'Cyberpunk: Edgerunners',
    accentHex: '#facc15',
    abilities: [
      {
        id: 'cyber_implants',
        name: 'Кибер-импланты',
        type: 'passive',
        cooldown: 0,
        range: 0,
        accentHex: '#84cc16',
        shortDesc: 'Иммунитет к паутине, пятнам крови и замедлениям.',
        chessDesc:
          'Пассивка: импланты дают полный иммунитет к паутине Паука, пятнам крови и эффектам замедления.',
        bossDesc:
          'Пассивка: иммунитет к замедлениям и дебаффам передвижения.',
        bossDamage: 0,
      },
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
      {
        id: 'arm_cannon',
        name: 'Выстрел из пушки',
        type: 'active',
        cooldown: 6,
        range: 2,
        accentHex: '#22d3ee',
        shortDesc: 'Выстрел по прямой до 2 клеток без перемещения.',
        chessDesc:
          'Стреляет из наручной пушки по прямой (8 направлений, до 2 клеток) без перемещения. КД: 6 ходов.',
        bossDesc:
          'Наносит 16 урона боссу или миньону по прямой в радиусе 2 клеток без перемещения. КД: 6 ходов.',
        bossDamage: 16,
      },
    ],
    raidHp: 32,
    raidAttack: 14,
    aiValue: 120,
  },
};

export const CROSSOVER_BY_PIECE_TYPE: Record<PieceType, UnitDefinition> = {
  queen: CROSSOVER_UNITS.superman,
  king: CROSSOVER_UNITS.myers,
  knight: CROSSOVER_UNITS.scorpion,
  rook: CROSSOVER_UNITS.steve,
  bishop: CROSSOVER_UNITS.jotaro,
  pawn: CROSSOVER_UNITS.david,
};

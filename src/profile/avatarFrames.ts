export type AvatarFrameId =
  | 'default'
  | 'steel'
  | 'cobalt'
  | 'neon_pulse'
  | 'raid_gold'
  | 'blood_madness'
  | 'frost_crystal'
  | 'dj_vinyl'
  | 'grand_tactician'
  | 'menacing_jojo'
  | 'nightmare_aura'
  | 'infinity_stones'
  | 'cybertron_matrix'
  | 'nightmare_crown_aura';

export type FrameUnlockAchievementId =
  | 'ability_master_50'
  | 'boss_slayer_all'
  | 'boss_madness'
  | 'winter_match'
  | 'custom_dj'
  | 'constructor_12x12_win'
  | 'yare_yare'
  | 'nightmare_first'
  | 'cosmic_conqueror'
  | 'back_to_back'
  | 'absolute_nightmare';

export interface AvatarFrameDef {
  id: AvatarFrameId;
  name: string;
  description: string;
  rarity: 'basic' | 'rare' | 'epic' | 'legendary';
  /** Achievement ID that unlocks this frame, or null if unlocked from the start */
  unlockAchievementId: FrameUnlockAchievementId | null;
  unlockHint: string;
  animated?: boolean;
}

export const AVATAR_FRAMES: readonly AvatarFrameDef[] = [
  {
    id: 'default',
    name: 'Классика',
    description: 'Аккуратный базовый контур в палитре текущей темы.',
    rarity: 'basic',
    unlockAchievementId: null,
    unlockHint: 'Доступна сразу',
  },
  {
    id: 'steel',
    name: 'Тактическая сталь',
    description: 'Двойной металлический обод с холодной фаской.',
    rarity: 'basic',
    unlockAchievementId: null,
    unlockHint: 'Доступна сразу',
  },
  {
    id: 'cobalt',
    name: 'Кобальтовый контур',
    description: 'Строгое синее свечение тактического визора.',
    rarity: 'basic',
    unlockAchievementId: null,
    unlockHint: 'Доступна сразу',
  },
  {
    id: 'neon_pulse',
    name: 'Неоновый импульс',
    description: 'Переливающееся циан-фуксия кольцо с кибер-свечением.',
    rarity: 'rare',
    unlockAchievementId: 'ability_master_50',
    unlockHint: 'Достижение «Мастер способностей» (применить 50 способностей)',
    animated: true,
  },
  {
    id: 'raid_gold',
    name: 'Золото рейда',
    description: 'Золотой ореол победителя с короной над аватаром.',
    rarity: 'legendary',
    unlockAchievementId: 'boss_slayer_all',
    unlockHint: 'Достижение «Покоритель боссов» (победить всех 9 боссов)',
    animated: true,
  },
  {
    id: 'blood_madness',
    name: 'Кровавый Маднесс',
    description: 'Тёмно-алое кольцо Невады с багровыми зубцами.',
    rarity: 'epic',
    unlockAchievementId: 'boss_madness',
    unlockHint: 'Достижение «Невада в огне» (победить босса за Madness Combat)',
    animated: true,
  },
  {
    id: 'frost_crystal',
    name: 'Морозный кристалл',
    description: 'Ледяная оправа с искрами инея и зимним сиянием.',
    rarity: 'rare',
    unlockAchievementId: 'winter_match',
    unlockHint: 'Достижение «Зимний стратег» (сыграть партию в Зимнем режиме)',
    animated: true,
  },
  {
    id: 'dj_vinyl',
    name: 'Диджей',
    description: 'Виниловый обод с неоновыми дугами эквалайзера.',
    rarity: 'rare',
    unlockAchievementId: 'custom_dj',
    unlockHint: 'Достижение «Симфония по-своему» (добавить свой первый трек)',
    animated: true,
  },
  {
    id: 'grand_tactician',
    name: 'Гранд-архитектор',
    description: 'Призматический изумрудно-золотой венец мастера 12×12.',
    rarity: 'legendary',
    unlockAchievementId: 'constructor_12x12_win',
    unlockHint: 'Достижение «Властелин 12×12» (победить на доске 12×12)',
    animated: true,
  },
  {
    id: 'menacing_jojo',
    name: 'Угрожающе (ゴゴゴ)',
    description: 'Фиолетово-золотая аура Star Platinum с парящими глифами ゴゴゴ.',
    rarity: 'epic',
    unlockAchievementId: 'yare_yare',
    unlockHint: 'Достижение «Yare Yare Daze» (победить с Остановкой времени Джотаро)',
    animated: true,
  },
  {
    id: 'nightmare_aura',
    name: 'Аура Кошмара',
    description: 'Пылающий багрово-обсидиановый венец покорителя сложности «Кошмар».',
    rarity: 'legendary',
    unlockAchievementId: 'nightmare_first',
    unlockHint: 'Достижение «Первый Кошмар» (победить любого босса на «Кошмаре»)',
    animated: true,
  },
  {
    id: 'infinity_stones',
    name: 'Камни Бесконечности',
    description: 'Золотая оправа Перчатки с шестью сияющими Камнями Бесконечности.',
    rarity: 'rare',
    unlockAchievementId: 'cosmic_conqueror',
    unlockHint: 'Достижение «Повелитель космоса» (победить Дарта Сидиуса и Таноса)',
    animated: true,
  },
  {
    id: 'cybertron_matrix',
    name: 'Матрица Лидерства',
    description: 'Сияющее ядро Кибертрона в золотой оправе Автоботов — символ союза с Оптимусом Праймом.',
    rarity: 'rare',
    unlockAchievementId: 'back_to_back',
    unlockHint: 'Достижение «Спина к спине» (победить Мегатрона, сохранив NPC Оптимуса живым)',
    animated: true,
  },
  {
    id: 'nightmare_crown_aura',
    name: 'Властелин Кошмара',
    description: 'Имперская багрово-золотая аура с пламенными лучами за победу над всеми 9 боссами на «Кошмаре».',
    rarity: 'legendary',
    unlockAchievementId: 'absolute_nightmare',
    unlockHint: 'Достижение «Абсолютный Кошмар» (победить всех 9 боссов на сложности «Кошмар»)',
    animated: true,
  },
];

export const AVATAR_FRAME_MAP: Record<AvatarFrameId, AvatarFrameDef> = Object.fromEntries(
  AVATAR_FRAMES.map((f) => [f.id, f])
) as Record<AvatarFrameId, AvatarFrameDef>;

export const ALL_AVATAR_FRAME_IDS: readonly AvatarFrameId[] = AVATAR_FRAMES.map((f) => f.id);

export function isValidAvatarFrameId(val: unknown): val is AvatarFrameId {
  return typeof val === 'string' && val in AVATAR_FRAME_MAP;
}

export function isFrameUnlocked(
  frameId: AvatarFrameId,
  unlockedAchievements: ReadonlySet<string>
): boolean {
  const def = AVATAR_FRAME_MAP[frameId];
  if (!def) return false;
  if (!def.unlockAchievementId) return true;
  return unlockedAchievements.has(def.unlockAchievementId);
}

import { StorageLike } from '../audio/audioSettings';
import type { AchievementIconId } from '../components/AchievementIcon';
import { BOSS_ORDER } from '../engine/characters';
import { isKingUnit } from '../engine/factions';
import { GameMode, GameState, Team } from '../engine/types';
import { AVATAR_FRAME_MAP, AvatarFrameId } from '../profile/avatarFrames';
import { PlayerStats, playerStats } from './playerStats';

export const ACHIEVEMENTS_STORAGE_KEY = 'board_breakers_achievements';
export const ACHIEVEMENTS_SCHEMA_VERSION = 2;
export const PLATINUM_ACHIEVEMENTS_TARGET = 50;
export const PLATINUM_ACHIEVEMENT_ID: AchievementId = 'platinum_secret';

export const MIGRATION_KING_DUEL_FAIRNESS = 'king_duel_fairness_v150';
export const MIGRATION_BOSS_SLAYER_9 = 'boss_slayer_all_9_v150';
export const KING_DUEL_MIGRATION_FLAG_KEY = 'board_breakers_mig_king_duel_fairness_v150';
export const BOSS_SLAYER_MIGRATION_FLAG_KEY = 'board_breakers_mig_boss_slayer_all_9_v150';

export type AchievementId =
  // Original 16
  | 'first_victory'
  | 'veteran_10'
  | 'hour_played'
  | 'win_streak_3'
  | 'boss_slayer_all'
  | 'ability_master_50'
  | 'piece_collector_50'
  | 'online_debut'
  | 'boss_tf2'
  | 'boss_madness'
  | 'corpse_finisher'
  | 'king_clutch_win'
  | 'constructor_12x12_win'
  | 'winter_match'
  | 'custom_dj'
  | 'allnote_focus'
  // Progress (4)
  | 'veteran_50'
  | 'wins_25'
  | 'win_streak_5'
  | 'piece_collector_200'
  // Hardcore (7)
  | 'nightmare_first'
  | 'perfect_raid'
  | 'thin_ice_boss'
  | 'old_school'
  | 'blitzkrieg'
  | 'last_man_standing'
  | 'absolute_chaos'
  // Special & Easter Eggs (9)
  | 'yare_yare'
  | 'roster_swap'
  | 'surgical_strike'
  | 'mewgenics_breeder'
  | 'king_duel'
  | 'theme_indecisive'
  | 'dj_panic'
  | 'david_goliath'
  | 'deep_thinker'
  // Secret (5)
  | 'roblox_267'
  | 'corpse_king_try'
  | 'self_friend'
  | 'silent_maniac'
  | 'night_watch'
  // Factions & Bosses v1.5.0 (9) -> 50 Main Achievements
  | 'faction_star_wars'
  | 'faction_black_order'
  | 'cosmic_conqueror'
  | 'faction_avengers'
  | 'faction_cybertron'
  | 'back_to_back'
  | 'faction_planet_of_apes'
  | 'faction_skibidi'
  | 'absolute_nightmare'
  // 51st Secret Platinum Achievement (spoiler-free until all 50 main achievements are unlocked!)
  | 'platinum_secret';

export type AchievementCategory = 'progress' | 'mastery' | 'hardcore' | 'special';

export type AchievementFilterTab = 'all' | 'progress' | 'hardcore' | 'special' | 'secret';

export interface AchievementDef {
  id: AchievementId;
  title: string;
  description: string;
  category: AchievementCategory;
  icon: AchievementIconId;
  secret?: boolean;
  /** When true, hides BOTH title and description (`???` / `???`) with zero hints while locked. */
  hideHintCompletely?: boolean;
  secretHint?: string;
  rewardFrameId?: AvatarFrameId;
  rewardModeLabel?: string;
  targetValue?: number;
}

export interface AchievementProgress {
  current: number;
  target: number;
}

export interface PersistedAchievementsState {
  version: number;
  unlocked: Partial<Record<AchievementId, string>>;
  seenIds: AchievementId[];
  /** Persistent list of newly unlocked achievements that should display the «НОВОЕ» badge. */
  unseenIds: AchievementId[];
  retroSynced: boolean;
  migrationsApplied: string[];
}

/**
 * 51 achievements (50 main + 1 secret Platinum), each with its OWN unique lucide-react icon (0 duplicates!).
 */
export const ACHIEVEMENT_CATALOG: readonly AchievementDef[] = [
  // 1. Cumulative / Retroactive Progress (13)
  {
    id: 'first_victory',
    title: 'Первая кровь',
    description: 'Одержите свою первую победу в любом соревновательном режиме.',
    category: 'progress',
    icon: 'Trophy',
    targetValue: 1,
  },
  {
    id: 'veteran_10',
    title: 'Закалённый тактик',
    description: 'Сыграйте 10 завершённых партий.',
    category: 'progress',
    icon: 'Swords',
    targetValue: 10,
  },
  {
    id: 'veteran_50',
    title: 'Ветеран арены',
    description: 'Сыграйте 50 завершённых партий в любых режимах.',
    category: 'progress',
    icon: 'Medal',
    targetValue: 50,
  },
  {
    id: 'wins_25',
    title: 'Мастер побед',
    description: 'Одержите 25 побед в соревновательных режимах.',
    category: 'progress',
    icon: 'Award',
    targetValue: 25,
  },
  {
    id: 'hour_played',
    title: 'Час на арене',
    description: 'Проведите в игре суммарно 1 час.',
    category: 'progress',
    icon: 'Clock',
    targetValue: 3600,
  },
  {
    id: 'win_streak_3',
    title: 'Неудержимый',
    description: 'Достигните серии из 3 побед подряд.',
    category: 'progress',
    icon: 'Flame',
    targetValue: 3,
  },
  {
    id: 'win_streak_5',
    title: 'Легендарная серия',
    description: 'Достигните серии из 5 побед подряд.',
    category: 'progress',
    icon: 'Zap',
    targetValue: 5,
  },
  {
    id: 'boss_slayer_all',
    title: 'Покоритель боссов',
    description: 'Победите всех 9 боссов на любой сложности.',
    category: 'progress',
    icon: 'Skull',
    rewardFrameId: 'raid_gold',
    targetValue: 9,
  },
  {
    id: 'cosmic_conqueror',
    title: 'Повелитель космоса',
    description: 'Победите космических боссов: Дарта Сидиуса и Таноса.',
    category: 'progress',
    icon: 'Orbit',
    rewardFrameId: 'infinity_stones',
    targetValue: 2,
  },
  {
    id: 'ability_master_50',
    title: 'Мастер способностей',
    description: 'Примените 50 активных способностей в боях.',
    category: 'progress',
    icon: 'Sparkles',
    rewardFrameId: 'neon_pulse',
    targetValue: 50,
  },
  {
    id: 'piece_collector_50',
    title: 'Гроссмейстер разгрома',
    description: 'Уничтожьте 50 вражеских фигур или миньонов.',
    category: 'progress',
    icon: 'Bomb',
    targetValue: 50,
  },
  {
    id: 'piece_collector_200',
    title: 'Сокрушитель досок',
    description: 'Уничтожьте суммарно 200 вражеских фигур или миньонов.',
    category: 'progress',
    icon: 'Hammer',
    targetValue: 200,
  },
  {
    id: 'online_debut',
    title: 'Связь установлена',
    description: 'Завершите онлайн-матч с другим игроком по P2P.',
    category: 'progress',
    icon: 'Wifi',
    targetValue: 1,
  },

  // 2. Mastery & Hardcore (21)
  {
    id: 'nightmare_first',
    title: 'Первый Кошмар',
    description: 'Победите любого босса на сложности «Кошмар».',
    category: 'hardcore',
    icon: 'Ghost',
    rewardFrameId: 'nightmare_aura',
    targetValue: 1,
  },
  {
    id: 'perfect_raid',
    title: 'Идеальный рейд',
    description: 'Победите любого босса на «Кошмаре» без единой потери героя в отряде.',
    category: 'hardcore',
    icon: 'Gem',
  },
  {
    id: 'thin_ice_boss',
    title: 'На честном слове',
    description: 'Победите босса, когда у вашего Короля осталось ≤5 HP.',
    category: 'hardcore',
    icon: 'HeartPulse',
  },
  {
    id: 'old_school',
    title: 'Старая школа',
    description: 'Победите в стандартной партии 8×8 против ИИ или в P2P без единого применения активных способностей.',
    category: 'hardcore',
    icon: 'Castle',
    rewardModeLabel: 'Режим: Обычные шахматы',
  },
  {
    id: 'blitzkrieg',
    title: 'Блицкриг',
    description: 'Одержите победу в шахматной партии против ИИ или в P2P за ≤10 ходов.',
    category: 'hardcore',
    icon: 'Timer',
  },
  {
    id: 'last_man_standing',
    title: 'Один в поле воин',
    description: 'Победите против ИИ или в P2P одним Королём против ≥2 фигур соперника.',
    category: 'hardcore',
    icon: 'ShieldAlert',
  },
  {
    id: 'absolute_chaos',
    title: 'Абсолютный хаос',
    description: 'Победите против ИИ или в P2P с включёнными: «2 жизни» + «Маднесс» + «Трупы» + «События 2х».',
    category: 'hardcore',
    icon: 'Dices',
  },
  {
    id: 'boss_tf2',
    title: 'Контракт выполнен',
    description: 'Победите любого босса отрядом наёмников TF2.',
    category: 'mastery',
    icon: 'Crosshair',
  },
  {
    id: 'boss_madness',
    title: 'Невада в огне',
    description: 'Победите любого босса отрядом Madness Combat.',
    category: 'mastery',
    icon: 'Droplet',
    rewardFrameId: 'blood_madness',
  },
  {
    id: 'faction_star_wars',
    title: 'Да пребудет с тобой Сила',
    description: 'Одержите победу в шахматах или Босс-рейде за фракцию «Звёздные войны».',
    category: 'mastery',
    icon: 'Sword',
  },
  {
    id: 'faction_black_order',
    title: 'Дети Таноса',
    description: 'Одержите победу в шахматах или Босс-рейде за фракцию «Чёрный Орден».',
    category: 'mastery',
    icon: 'Axe',
  },
  {
    id: 'faction_avengers',
    title: 'Мстители, общий сбор!',
    description: 'Одержите победу в шахматах или Босс-рейде за фракцию «Мстители».',
    category: 'mastery',
    icon: 'Shield',
  },
  {
    id: 'faction_cybertron',
    title: 'Больше, чем кажется',
    description: 'Одержите победу в шахматах или Босс-рейде за фракцию «Кибертрон».',
    category: 'mastery',
    icon: 'Bot',
  },
  {
    id: 'back_to_back',
    title: 'Спина к спине',
    description: 'Победите Мегатрона, сохранив союзного 2×2 Оптимуса Прайма живым до конца боя.',
    category: 'hardcore',
    icon: 'Handshake',
    rewardFrameId: 'cybertron_matrix',
  },
  {
    id: 'faction_planet_of_apes',
    title: 'Обезьяны вместе — сила!',
    description: 'Одержите победу в шахматах или Босс-рейде за фракцию «Планета обезьян».',
    category: 'mastery',
    icon: 'PawPrint',
  },
  {
    id: 'faction_skibidi',
    title: 'Скибиди-доминирование',
    description: 'Одержите победу в шахматах или Босс-рейде за фракцию «Скибиди Туалеты».',
    category: 'mastery',
    icon: 'Tv',
  },
  {
    id: 'absolute_nightmare',
    title: 'Абсолютный Кошмар',
    description: 'Победите всех 9 боссов на сложности «Кошмар».',
    category: 'hardcore',
    icon: 'Biohazard',
    rewardFrameId: 'nightmare_crown_aura',
    targetValue: 9,
  },
  {
    id: 'corpse_finisher',
    title: 'Дирижёр трупов',
    description: 'Уничтожьте вражескую фигуру натравленным Нейтральным Трупом.',
    category: 'mastery',
    icon: 'Bone',
  },
  {
    id: 'king_clutch_win',
    title: 'Второе дыхание',
    description:
      'Выживите благодаря пассивке Короля (Майерс / Джебус / Йода / Эбони Мо / Железный человек / Саундвейв / Цезарь / G-Man) и выиграйте этот же матч.',
    category: 'mastery',
    icon: 'ShieldPlus',
  },
  {
    id: 'constructor_12x12_win',
    title: 'Властелин 12×12',
    description: 'Одержите победу в партии на гигантской доске 12×12 из Конструктора.',
    category: 'mastery',
    icon: 'LayoutGrid',
    rewardFrameId: 'grand_tactician',
  },
  {
    id: 'winter_match',
    title: 'Зимний стратег',
    description: 'Сыграйте партию с включённым Зимним режимом.',
    category: 'mastery',
    icon: 'Snowflake',
    rewardFrameId: 'frost_crystal',
  },

  // 3. Special & Unusual (10)
  {
    id: 'yare_yare',
    title: 'Yare Yare Daze',
    description: 'Победите в матче, применив «Star Platinum: The World» Джотаро Кудзё.',
    category: 'special',
    icon: 'Star',
    rewardFrameId: 'menacing_jojo',
  },
  {
    id: 'roster_swap',
    title: 'Замена состава',
    description: 'Уничтожьте Дарта Вейдера фигурой Джотаро Кудзё.',
    category: 'special',
    icon: 'ArrowLeftRight',
  },
  {
    id: 'surgical_strike',
    title: 'Точечный удар',
    description: 'Победите в шахматах против ИИ или в P2P, сбив за всю партию ≤3 вражеских фигур.',
    category: 'special',
    icon: 'Target',
  },
  {
    id: 'mewgenics_breeder',
    title: 'Селекционер',
    description: 'Победите в Конструкторе отрядом из ≥4 фракций или сбейте врага фигурой под «Кошачьей мутацией».',
    category: 'special',
    icon: 'Cat',
  },
  {
    id: 'king_duel',
    title: 'Королевская разборка',
    description: 'Уничтожьте вражеского Короля собственным Королём в стандартной партии 8×8 против ИИ или в P2P-онлайне.',
    category: 'special',
    icon: 'Crown',
  },
  {
    id: 'theme_indecisive',
    title: 'Не могу определиться',
    description: 'Смените тему оформления 5 раз за один матч.',
    category: 'special',
    icon: 'Palette',
  },
  {
    id: 'dj_panic',
    title: 'Диджей в панике',
    description: 'Переключите музыкальный трек 10 раз за один матч.',
    category: 'special',
    icon: 'Sliders',
  },
  {
    id: 'david_goliath',
    title: 'Давид против Голиафа',
    description: 'В Конструкторе (против ИИ или в P2P) победите, начав партию с ≤50% фигур от числа врага.',
    category: 'special',
    icon: 'Mountain',
  },
  {
    id: 'deep_thinker',
    title: 'Задумчивый гроссмейстер',
    description: 'Продумайте один свой ход более 2 минут и выиграйте этот матч.',
    category: 'special',
    icon: 'Brain',
  },
  {
    id: 'custom_dj',
    title: 'Симфония по-своему',
    description: 'Добавьте свой первый музыкальный трек в раздел «Мои треки».',
    category: 'special',
    icon: 'Headphones',
    rewardFrameId: 'dj_vinyl',
  },

  // 4. Secret Achievements (6 + 1 Secret Platinum = 7)
  {
    id: 'allnote_focus',
    title: 'Взялся за ум',
    description: 'Попробовать перейти к заметкам Allnote из раздела «Продуктивность».',
    category: 'special',
    icon: 'NotebookPen',
    secret: true,
    secretHint: 'Порой даже тактику нужно навести порядок в делах и заметках...',
  },
  {
    id: 'roblox_267',
    title: 'Error Code 267',
    description: 'Кликнуть 7 раз подряд по логотипу Ineffable Interactive и получить классический кик.',
    category: 'special',
    icon: 'Ban',
    secret: true,
    secretHint: 'Некоторые минималистичные логотипы не любят слишком настойчивых кликов...',
  },
  {
    id: 'corpse_king_try',
    title: 'А вдруг сработает?',
    description: 'Выбрать Нейтральный Труп и попытаться натравить его на вражеского Короля.',
    category: 'special',
    icon: 'AlertOctagon',
    secret: true,
    secretHint: 'Попробуй отдать Нейтральному Трупу самый дерзкий приказ на доске...',
  },
  {
    id: 'self_friend',
    title: 'Я сам себе лучший друг',
    description: 'Попытаться добавить собственный profileId в список друзей.',
    category: 'special',
    icon: 'UserCheck',
    secret: true,
    secretHint: 'Иногда самый надёжный напарник прячется в твоём собственном ID...',
  },
  {
    id: 'silent_maniac',
    title: 'Тихий маньяк',
    description: 'Пройти Босс-рейд с полностью выключенной музыкой и звуковыми эффектами.',
    category: 'special',
    icon: 'VolumeX',
    secret: true,
    secretHint: 'Одолей босса в абсолютной тишине от начала и до конца...',
  },
  {
    id: 'night_watch',
    title: 'Ночной дозор',
    description: 'Завершить любую партию между 02:00 и 05:00 по местному времени.',
    category: 'special',
    icon: 'Moon',
    secret: true,
    secretHint: 'Сыграй партию в те часы, когда весь город давно спит...',
  },
  {
    id: 'platinum_secret',
    title: 'Абсолютная Платина',
    description:
      'Вы собрали все 50 достижений! Открыты: секретный режим «Оптимус Прайм (Титан 2×2)» и «Корона чемпиона» в Профиле.',
    category: 'special',
    icon: 'Infinity',
    secret: true,
    hideHintCompletely: true,
    rewardModeLabel: 'Режим Титана + Корона чемпиона',
  },
];

export const MAIN_ACHIEVEMENT_IDS: readonly AchievementId[] = ACHIEVEMENT_CATALOG.filter(
  (a) => a.id !== PLATINUM_ACHIEVEMENT_ID
).map((a) => a.id);

export const ACHIEVEMENT_MAP: Record<AchievementId, AchievementDef> = Object.fromEntries(
  ACHIEVEMENT_CATALOG.map((a) => [a.id, a])
) as Record<AchievementId, AchievementDef>;

const VALID_ACHIEVEMENT_IDS = new Set<string>(ACHIEVEMENT_CATALOG.map((a) => a.id));

/**
 * Pure fairness guard for `king_duel`: strictly allowed ONLY in standard 8×8 matches
 * against AI (`chess_ai`) or online P2P (`chess_online`), NEVER in Constructor or local 2-player PvP.
 */
export function canUnlockKingDuel(params: {
  mode: GameMode;
  boardSize: number;
  isCustomSetup: boolean;
  attackerTeam: Team;
  localTeam: Team;
}): boolean {
  if (params.isCustomSetup) return false;
  if (params.boardSize !== 8) return false;
  if (params.mode !== 'chess_ai' && params.mode !== 'chess_online') return false;
  const expectedActor: Team = params.mode === 'chess_online' ? params.localTeam : 'white';
  return params.attackerTeam === expectedActor;
}

export function matchesAchievementFilter(
  ach: AchievementDef,
  filter: AchievementFilterTab
): boolean {
  switch (filter) {
    case 'all':
      return true;
    case 'progress':
      return ach.category === 'progress';
    case 'hardcore':
      return ach.category === 'hardcore' || ach.category === 'mastery';
    case 'special':
      return ach.category === 'special' && !ach.secret;
    case 'secret':
      return Boolean(ach.secret);
  }
}

export interface MatchEndAchievementContext {
  state: GameState;
  localTeam: Team;
  isCustomSetup: boolean;
  initialAllyCount: number;
  initialEnemyCount: number;
  initialAllyDistinctFactions: number;
  preVictoryAllyPiecesCount: number;
  preVictoryAllyOnlyKing: boolean;
  preVictoryEnemyPiecesCount: number;
  localKingSaved: boolean;
  playedInWinter: boolean;
  usedTheWorld: boolean;
  raidAlwaysSilent: boolean;
  hadDeepThought: boolean;
  nowDate?: Date;
}

/**
 * Pure evaluator returning all situational/hardcore/easter-egg AchievementIds earned upon match end.
 */
export function evaluateMatchEndAchievements(ctx: MatchEndAchievementContext): AchievementId[] {
  const { state, localTeam } = ctx;
  if (!state.winner) return [];

  const unlocked: AchievementId[] = [];
  const push = (id: AchievementId) => {
    if (!unlocked.includes(id)) unlocked.push(id);
  };

  const dt = ctx.nowDate ?? new Date();
  const localHour = dt.getHours();
  if (localHour >= 2 && localHour < 5) {
    push('night_watch');
  }
  if (ctx.playedInWinter) {
    push('winter_match');
  }

  const isCompetitiveChess = state.mode === 'chess_ai' || state.mode === 'chess_online';
  const myTeam: Team = state.mode === 'chess_online' ? localTeam : 'white';
  const didLocalWin =
    state.mode === 'chess_online'
      ? state.winner === localTeam
      : state.mode === 'chess_pvp'
        ? state.winner === 'white' || state.winner === 'black'
        : state.winner === 'white';

  if (!didLocalWin) {
    return unlocked;
  }

  if (ctx.localKingSaved) {
    push('king_clutch_win');
  }
  if (ctx.usedTheWorld) {
    push('yare_yare');
  }
  if (ctx.hadDeepThought && (isCompetitiveChess || state.mode === 'boss_raid')) {
    push('deep_thinker');
  }
  if (state.boardSize === 12) {
    push('constructor_12x12_win');
  }

  if (state.mode === 'boss_raid') {
    if (state.factions.white === 'tf2') {
      push('boss_tf2');
    } else if (state.factions.white === 'madness') {
      push('boss_madness');
    } else if (state.factions.white === 'star_wars') {
      push('faction_star_wars');
    } else if (state.factions.white === 'black_order') {
      push('faction_black_order');
    } else if (state.factions.white === 'avengers') {
      push('faction_avengers');
    } else if (state.factions.white === 'cybertron') {
      push('faction_cybertron');
    } else if (state.factions.white === 'planet_of_apes') {
      push('faction_planet_of_apes');
    } else if (state.factions.white === 'skibidi_toilets') {
      push('faction_skibidi');
    }

    if (
      state.boss?.id === 'megatron' &&
      state.pieces.some((p) => Boolean(p.isPlayerAlly) && p.hp > 0)
    ) {
      push('back_to_back');
    }

    const isNightmare = (state.bossDifficulty ?? state.boss?.difficulty) === 'nightmare';
    if (isNightmare) {
      push('nightmare_first');
      const survivingHeroes = state.pieces.filter((p) => !p.isBossAlly && !p.isPlayerAlly).length;
      if (state.fallenPieces.length === 0 && survivingHeroes >= 7) {
        push('perfect_raid');
      }
    }

    const king = state.pieces.find((p) => isKingUnit(p));
    if (king && king.hp > 0 && king.hp <= 5) {
      push('thin_ice_boss');
    }

    if (ctx.raidAlwaysSilent) {
      push('silent_maniac');
    }
    return unlocked;
  }

  // Chess modes
  const winningTeam: Team = state.winner === 'black' ? 'black' : 'white';
  const myTeamStats = state.matchStats?.byTeam?.[isCompetitiveChess ? myTeam : winningTeam];
  const winnerFaction = state.factions[isCompetitiveChess ? myTeam : winningTeam];
  if (winnerFaction === 'star_wars') {
    push('faction_star_wars');
  } else if (winnerFaction === 'black_order') {
    push('faction_black_order');
  } else if (winnerFaction === 'avengers') {
    push('faction_avengers');
  } else if (winnerFaction === 'cybertron') {
    push('faction_cybertron');
  } else if (winnerFaction === 'planet_of_apes') {
    push('faction_planet_of_apes');
  } else if (winnerFaction === 'skibidi_toilets') {
    push('faction_skibidi');
  }

  if (ctx.isCustomSetup && ctx.initialAllyDistinctFactions >= 4) {
    push('mewgenics_breeder');
  }

  if (isCompetitiveChess) {
    if (
      !ctx.isCustomSetup &&
      state.boardSize === 8 &&
      (myTeamStats?.abilitiesUsed ?? 0) === 0
    ) {
      push('old_school');
    }

    if (state.turnNumber <= 10) {
      push('blitzkrieg');
    }

    if (
      ctx.preVictoryAllyPiecesCount === 1 &&
      ctx.preVictoryAllyOnlyKing &&
      ctx.preVictoryEnemyPiecesCount >= 2
    ) {
      push('last_man_standing');
    }

    if (
      state.modifiers.twoLives &&
      state.modifiers.madnessRules &&
      Boolean(state.modifiers.corpsesEnabled) &&
      state.modifiers.randomEvents === 'every_2'
    ) {
      push('absolute_chaos');
    }

    if (state.boardSize >= 8 && (myTeamStats?.captures ?? 0) <= 3) {
      push('surgical_strike');
    }

    if (
      ctx.isCustomSetup &&
      ctx.initialEnemyCount >= 4 &&
      ctx.initialAllyCount > 0 &&
      ctx.initialAllyCount <= ctx.initialEnemyCount * 0.5
    ) {
      push('david_goliath');
    }
  }

  return unlocked;
}

function safeLocalStorage(): StorageLike | null {
  try {
    return typeof window !== 'undefined' ? window.localStorage : null;
  } catch {
    return null;
  }
}

export function createEmptyAchievementsState(): PersistedAchievementsState {
  return {
    version: ACHIEVEMENTS_SCHEMA_VERSION,
    unlocked: {},
    seenIds: [],
    unseenIds: [],
    retroSynced: false,
    migrationsApplied: [],
  };
}

export function loadAchievementsState(storage?: StorageLike | null): PersistedAchievementsState {
  const store = storage ?? safeLocalStorage();
  if (!store) return createEmptyAchievementsState();
  try {
    const raw = store.getItem(ACHIEVEMENTS_STORAGE_KEY);
    if (!raw) return createEmptyAchievementsState();
    const parsed = JSON.parse(raw) as Record<string, unknown>;
    if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) {
      return createEmptyAchievementsState();
    }
    const unlockedRaw =
      parsed.unlocked && typeof parsed.unlocked === 'object'
        ? (parsed.unlocked as Record<string, unknown>)
        : {};
    const unlocked: Partial<Record<AchievementId, string>> = {};
    for (const [key, val] of Object.entries(unlockedRaw)) {
      if (VALID_ACHIEVEMENT_IDS.has(key) && typeof val === 'string' && val.length > 0) {
        unlocked[key as AchievementId] = val;
      }
    }
    const unlockedIds = Object.keys(unlocked) as AchievementId[];

    // Safeguard #2: When loading a legacy save WITHOUT `unseenIds`, NEVER mark old already-unlocked
    // achievements as "НОВОЕ" — start with `unseenIds: []` and treat existing unlocks as already seen!
    const hasExplicitUnseen = Array.isArray(parsed.unseenIds);
    const unseenIds: AchievementId[] = hasExplicitUnseen
      ? Array.from(
          new Set(
            (parsed.unseenIds as unknown[]).filter(
              (id): id is AchievementId =>
                typeof id === 'string' && VALID_ACHIEVEMENT_IDS.has(id) && Boolean(unlocked[id as AchievementId])
            )
          )
        )
      : [];

    const unseenSet = new Set(unseenIds);
    const seenIds: AchievementId[] = hasExplicitUnseen
      ? unlockedIds.filter((id) => !unseenSet.has(id))
      : [...unlockedIds];

    const migrationsApplied: string[] = Array.isArray(parsed.migrationsApplied)
      ? Array.from(
          new Set(
            (parsed.migrationsApplied as unknown[]).filter(
              (m): m is string => typeof m === 'string' && m.length > 0
            )
          )
        )
      : [];

    // Also honor standalone localStorage migration flags if present
    try {
      if (store.getItem(KING_DUEL_MIGRATION_FLAG_KEY) === '1' && !migrationsApplied.includes(MIGRATION_KING_DUEL_FAIRNESS)) {
        migrationsApplied.push(MIGRATION_KING_DUEL_FAIRNESS);
      }
      if (store.getItem(BOSS_SLAYER_MIGRATION_FLAG_KEY) === '1' && !migrationsApplied.includes(MIGRATION_BOSS_SLAYER_9)) {
        migrationsApplied.push(MIGRATION_BOSS_SLAYER_9);
      }
    } catch {
      // ignore storage read errors
    }

    return {
      version: ACHIEVEMENTS_SCHEMA_VERSION,
      unlocked,
      seenIds,
      unseenIds,
      retroSynced: Boolean(parsed.retroSynced),
      migrationsApplied,
    };
  } catch {
    return createEmptyAchievementsState();
  }
}

export function saveAchievementsState(
  state: PersistedAchievementsState,
  storage?: StorageLike | null
): void {
  const store = storage ?? safeLocalStorage();
  if (!store) return;
  try {
    store.setItem(
      ACHIEVEMENTS_STORAGE_KEY,
      JSON.stringify({
        ...state,
        version: ACHIEVEMENTS_SCHEMA_VERSION,
      })
    );
    if (state.migrationsApplied.includes(MIGRATION_KING_DUEL_FAIRNESS)) {
      store.setItem(KING_DUEL_MIGRATION_FLAG_KEY, '1');
    }
    if (state.migrationsApplied.includes(MIGRATION_BOSS_SLAYER_9)) {
      store.setItem(BOSS_SLAYER_MIGRATION_FLAG_KEY, '1');
    }
  } catch {
    // ignore storage quota errors
  }
}

export function countUniqueBeatenBosses(stats: PlayerStats): number {
  return BOSS_ORDER.reduce(
    (acc, bossId) =>
      acc + (((stats.bosses[bossId]?.wins ?? 0) > 0 || (stats.bosses[bossId]?.nightmareWins ?? 0) > 0) ? 1 : 0),
    0
  );
}

export function getAchievementProgress(
  id: AchievementId,
  stats: PlayerStats,
  livePlaySeconds?: number
): AchievementProgress | null {
  switch (id) {
    case 'first_victory':
      return { current: Math.min(1, stats.wins), target: 1 };
    case 'veteran_10':
      return { current: Math.min(10, stats.totalGames), target: 10 };
    case 'veteran_50':
      return { current: Math.min(50, stats.totalGames), target: 50 };
    case 'wins_25':
      return { current: Math.min(25, stats.wins), target: 25 };
    case 'hour_played': {
      const secs = Math.max(stats.totalPlayTimeSeconds, livePlaySeconds ?? 0);
      return { current: Math.min(3600, secs), target: 3600 };
    }
    case 'win_streak_3':
      return { current: Math.min(3, stats.bestWinStreak), target: 3 };
    case 'win_streak_5':
      return { current: Math.min(5, stats.bestWinStreak), target: 5 };
    case 'boss_slayer_all': {
      return { current: countUniqueBeatenBosses(stats), target: BOSS_ORDER.length };
    }
    case 'cosmic_conqueror': {
      const beaten =
        ((stats.bosses.sidious?.wins ?? 0) > 0 || (stats.bosses.sidious?.nightmareWins ?? 0) > 0 ? 1 : 0) +
        ((stats.bosses.thanos?.wins ?? 0) > 0 || (stats.bosses.thanos?.nightmareWins ?? 0) > 0 ? 1 : 0);
      return { current: beaten, target: 2 };
    }
    case 'nightmare_first': {
      const nmWins = BOSS_ORDER.reduce(
        (acc, bossId) => acc + (stats.bosses[bossId]?.nightmareWins ?? 0),
        0
      );
      return { current: Math.min(1, nmWins), target: 1 };
    }
    case 'absolute_nightmare': {
      const uniqueNightmareBosses = BOSS_ORDER.reduce(
        (acc, bossId) => acc + ((stats.bosses[bossId]?.nightmareWins ?? 0) > 0 ? 1 : 0),
        0
      );
      return { current: uniqueNightmareBosses, target: BOSS_ORDER.length };
    }
    case 'ability_master_50':
      return { current: Math.min(50, stats.abilitiesUsed), target: 50 };
    case 'piece_collector_50':
      return { current: Math.min(50, stats.piecesCaptured), target: 50 };
    case 'piece_collector_200':
      return { current: Math.min(200, stats.piecesCaptured), target: 200 };
    case 'online_debut':
      return { current: Math.min(1, stats.modes.onlineP2p.games), target: 1 };
    default:
      return null;
  }
}

type AchievementsListener = () => void;
type UnlockToastListener = (achievement: AchievementDef) => void;

export class AchievementsManager {
  private state: PersistedAchievementsState;
  private listeners = new Set<AchievementsListener>();
  private unlockListeners = new Set<UnlockToastListener>();
  private storage?: StorageLike | null;
  private now: () => number;

  constructor(deps: { storage?: StorageLike | null; now?: () => number; skipAutoStatsSync?: boolean } = {}) {
    this.storage = deps.storage;
    this.now = deps.now ?? (() => Date.now());
    this.state = loadAchievementsState(this.storage);

    // Run one-time v1.5.0 fairness migration for `king_duel` immediately on load
    this.applyKingDuelFairnessMigration();

    if (!deps.skipAutoStatsSync) {
      const currentStats = playerStats.getStats();
      this.applyBossSlayer9Migration(currentStats);
      // Retroactively credit cumulative achievements from existing playerStats (silent on first boot!)
      this.syncFromStats(currentStats, {
        silent: !this.state.retroSynced,
        livePlaySeconds: playerStats.getLivePlayTimeSeconds(),
      });
      playerStats.subscribe((nextStats) => {
        this.syncFromStats(nextStats, {
          silent: false,
          livePlaySeconds: playerStats.getLivePlayTimeSeconds(),
        });
      });
    }
  }

  /**
   * One-time migration (`king_duel_fairness_v150`): revokes any prior `king_duel` earned before
   * Constructor / 2P PvP restrictions were enforced, and reconciles `platinum_secret` accordingly.
   */
  public applyKingDuelFairnessMigration(): boolean {
    if (this.state.migrationsApplied.includes(MIGRATION_KING_DUEL_FAIRNESS)) {
      return false;
    }
    const nextUnlocked = { ...this.state.unlocked };
    const hadKingDuel = Boolean(nextUnlocked.king_duel);
    if (hadKingDuel) {
      delete nextUnlocked.king_duel;
    }

    const nextMigrations = [...this.state.migrationsApplied, MIGRATION_KING_DUEL_FAIRNESS];
    let nextUnseen = this.state.unseenIds.filter((id) => id !== 'king_duel');
    let nextSeen = this.state.seenIds.filter((id) => id !== 'king_duel');

    // If dropping king_duel brings main unlocked count below 50, revoke platinum_secret too!
    const mainCount = MAIN_ACHIEVEMENT_IDS.filter((id) => Boolean(nextUnlocked[id])).length;
    if (mainCount < PLATINUM_ACHIEVEMENTS_TARGET && nextUnlocked[PLATINUM_ACHIEVEMENT_ID]) {
      delete nextUnlocked[PLATINUM_ACHIEVEMENT_ID];
      nextUnseen = nextUnseen.filter((id) => id !== PLATINUM_ACHIEVEMENT_ID);
      nextSeen = nextSeen.filter((id) => id !== PLATINUM_ACHIEVEMENT_ID);
    }

    this.state = {
      ...this.state,
      unlocked: nextUnlocked,
      seenIds: nextSeen,
      unseenIds: nextUnseen,
      migrationsApplied: nextMigrations,
    };
    this.persistAndNotify();
    return hadKingDuel;
  }

  /**
   * One-time migration (`boss_slayer_all_9_v150`): if player had old 3-boss `boss_slayer_all`
   * unlocked but has beaten fewer than 9 unique bosses in `stats`, revokes it so X/9 progress shows honestly.
   */
  public applyBossSlayer9Migration(stats: PlayerStats): boolean {
    if (this.state.migrationsApplied.includes(MIGRATION_BOSS_SLAYER_9)) {
      return false;
    }
    const nextUnlocked = { ...this.state.unlocked };
    const beaten = countUniqueBeatenBosses(stats);
    let revoked = false;
    if (nextUnlocked.boss_slayer_all && beaten < BOSS_ORDER.length) {
      delete nextUnlocked.boss_slayer_all;
      revoked = true;
    }

    const nextMigrations = [...this.state.migrationsApplied, MIGRATION_BOSS_SLAYER_9];
    let nextUnseen = revoked
      ? this.state.unseenIds.filter((id) => id !== 'boss_slayer_all')
      : [...this.state.unseenIds];
    let nextSeen = revoked
      ? this.state.seenIds.filter((id) => id !== 'boss_slayer_all')
      : [...this.state.seenIds];

    const mainCount = MAIN_ACHIEVEMENT_IDS.filter((id) => Boolean(nextUnlocked[id])).length;
    if (mainCount < PLATINUM_ACHIEVEMENTS_TARGET && nextUnlocked[PLATINUM_ACHIEVEMENT_ID]) {
      delete nextUnlocked[PLATINUM_ACHIEVEMENT_ID];
      nextUnseen = nextUnseen.filter((id) => id !== PLATINUM_ACHIEVEMENT_ID);
      nextSeen = nextSeen.filter((id) => id !== PLATINUM_ACHIEVEMENT_ID);
    }

    this.state = {
      ...this.state,
      unlocked: nextUnlocked,
      seenIds: nextSeen,
      unseenIds: nextUnseen,
      migrationsApplied: nextMigrations,
    };
    this.persistAndNotify();
    return revoked;
  }

  public getState(): PersistedAchievementsState {
    return {
      ...this.state,
      unlocked: { ...this.state.unlocked },
      seenIds: [...this.state.seenIds],
      unseenIds: [...this.state.unseenIds],
      migrationsApplied: [...this.state.migrationsApplied],
    };
  }

  public isUnlocked(id: AchievementId): boolean {
    return Boolean(this.state.unlocked[id]);
  }

  public getUnlockedAt(id: AchievementId): string | null {
    return this.state.unlocked[id] ?? null;
  }

  public getUnlockedIds(): AchievementId[] {
    return Object.keys(this.state.unlocked) as AchievementId[];
  }

  public getUnlockedCount(): number {
    return Object.keys(this.state.unlocked).length;
  }

  public getMainUnlockedCount(): number {
    let count = 0;
    for (const id of MAIN_ACHIEVEMENT_IDS) {
      if (this.state.unlocked[id]) count += 1;
    }
    return count;
  }

  public isPlatinumUnlocked(): boolean {
    return Boolean(this.state.unlocked[PLATINUM_ACHIEVEMENT_ID]);
  }

  public getUnseenIds(): AchievementId[] {
    return [...this.state.unseenIds];
  }

  public isUnseen(id: AchievementId): boolean {
    return this.state.unseenIds.includes(id);
  }

  public getUnseenCount(): number {
    return this.state.unseenIds.length;
  }

  public getUnlockedFrameIds(): AvatarFrameId[] {
    const unlocked = new Set<string>(Object.keys(this.state.unlocked));
    const result: AvatarFrameId[] = [];
    for (const frame of Object.values(AVATAR_FRAME_MAP)) {
      if (!frame.unlockAchievementId || unlocked.has(frame.unlockAchievementId)) {
        result.push(frame.id);
      }
    }
    return result;
  }

  public markAchievementsSeen(): void {
    const unlockedIds = Object.keys(this.state.unlocked) as AchievementId[];
    if (this.state.unseenIds.length === 0 && unlockedIds.length === this.state.seenIds.length) {
      return;
    }
    this.state = {
      ...this.state,
      seenIds: unlockedIds,
      unseenIds: [],
    };
    this.persistAndNotify();
  }

  public markAllSeen(): void {
    this.markAchievementsSeen();
  }

  public unlock(id: AchievementId, options?: { silent?: boolean }): boolean {
    if (!VALID_ACHIEVEMENT_IDS.has(id)) return false;
    if (this.state.unlocked[id]) return false;

    const nowIso = new Date(this.now()).toISOString();
    const nextUnlocked: Partial<Record<AchievementId, string>> = {
      ...this.state.unlocked,
      [id]: nowIso,
    };
    const nextSeen = new Set<AchievementId>(this.state.seenIds);
    const nextUnseen = new Set<AchievementId>(this.state.unseenIds);
    const unlockedThisCall: AchievementId[] = [id];

    if (options?.silent) {
      nextSeen.add(id);
      nextUnseen.delete(id);
    } else {
      nextUnseen.add(id);
    }

    // Automatically unlock 51st secret Platinum achievement once all 50 main achievements are collected!
    if (
      id !== PLATINUM_ACHIEVEMENT_ID &&
      !nextUnlocked[PLATINUM_ACHIEVEMENT_ID] &&
      MAIN_ACHIEVEMENT_IDS.every((mid) => Boolean(nextUnlocked[mid]))
    ) {
      nextUnlocked[PLATINUM_ACHIEVEMENT_ID] = nowIso;
      unlockedThisCall.push(PLATINUM_ACHIEVEMENT_ID);
      if (options?.silent) {
        nextSeen.add(PLATINUM_ACHIEVEMENT_ID);
        nextUnseen.delete(PLATINUM_ACHIEVEMENT_ID);
      } else {
        nextUnseen.add(PLATINUM_ACHIEVEMENT_ID);
      }
    }

    this.state = {
      ...this.state,
      unlocked: nextUnlocked,
      seenIds: Array.from(nextSeen),
      unseenIds: Array.from(nextUnseen),
    };
    this.persistAndNotify();

    if (!options?.silent) {
      for (const uid of unlockedThisCall) {
        const def = ACHIEVEMENT_MAP[uid];
        for (const listener of this.unlockListeners) {
          listener(def);
        }
      }
    }
    return true;
  }

  /**
   * Checks all cumulative achievements against PlayerStats (also applies `boss_slayer_all_9_v150` once).
   * When `silent: true` (first-time retroactive sync), marks newly credited achievements
   * as already seen and does NOT spam toasts or «НОВОЕ» badges.
   */
  public syncFromStats(
    stats: PlayerStats,
    options: { silent?: boolean; livePlaySeconds?: number } = {}
  ): AchievementId[] {
    this.applyBossSlayer9Migration(stats);

    const newlyUnlocked: AchievementId[] = [];
    const cumulativeIds: AchievementId[] = [
      'first_victory',
      'veteran_10',
      'veteran_50',
      'wins_25',
      'hour_played',
      'win_streak_3',
      'win_streak_5',
      'boss_slayer_all',
      'cosmic_conqueror',
      'nightmare_first',
      'absolute_nightmare',
      'ability_master_50',
      'piece_collector_50',
      'piece_collector_200',
      'online_debut',
    ];

    const nowIso = new Date(this.now()).toISOString();
    let changed = !this.state.retroSynced;
    const nextUnlocked = { ...this.state.unlocked };
    const nextSeen = new Set<AchievementId>(this.state.seenIds);
    const nextUnseen = new Set<AchievementId>(this.state.unseenIds);

    for (const id of cumulativeIds) {
      if (nextUnlocked[id]) continue;
      const prog = getAchievementProgress(id, stats, options.livePlaySeconds);
      if (prog && prog.current >= prog.target) {
        nextUnlocked[id] = nowIso;
        if (options.silent) {
          nextSeen.add(id);
          nextUnseen.delete(id);
        } else {
          nextUnseen.add(id);
        }
        newlyUnlocked.push(id);
        changed = true;
      }
    }

    // Auto-unlock 51st Platinum secret if all 50 main achievements are now unlocked!
    if (
      !nextUnlocked[PLATINUM_ACHIEVEMENT_ID] &&
      MAIN_ACHIEVEMENT_IDS.every((mid) => Boolean(nextUnlocked[mid]))
    ) {
      nextUnlocked[PLATINUM_ACHIEVEMENT_ID] = nowIso;
      if (options.silent) {
        nextSeen.add(PLATINUM_ACHIEVEMENT_ID);
        nextUnseen.delete(PLATINUM_ACHIEVEMENT_ID);
      } else {
        nextUnseen.add(PLATINUM_ACHIEVEMENT_ID);
      }
      newlyUnlocked.push(PLATINUM_ACHIEVEMENT_ID);
      changed = true;
    }

    if (!changed) return newlyUnlocked;

    this.state = {
      ...this.state,
      unlocked: nextUnlocked,
      seenIds: Array.from(nextSeen),
      unseenIds: Array.from(nextUnseen),
      retroSynced: true,
    };
    this.persistAndNotify();

    if (!options.silent) {
      for (const id of newlyUnlocked) {
        const def = ACHIEVEMENT_MAP[id];
        for (const listener of this.unlockListeners) {
          listener(def);
        }
      }
    }

    return newlyUnlocked;
  }

  public subscribe(listener: AchievementsListener): () => void {
    this.listeners.add(listener);
    return () => {
      this.listeners.delete(listener);
    };
  }

  public onUnlock(listener: UnlockToastListener): () => void {
    this.unlockListeners.add(listener);
    return () => {
      this.unlockListeners.delete(listener);
    };
  }

  private persistAndNotify(): void {
    saveAchievementsState(this.state, this.storage);
    for (const listener of this.listeners) {
      listener();
    }
  }
}

export const achievementsManager = new AchievementsManager();

export function isOptimusTitanUnlocked(unlockedMainCount?: number): boolean {
  if (typeof unlockedMainCount === 'number') {
    return unlockedMainCount >= PLATINUM_ACHIEVEMENTS_TARGET;
  }
  return achievementsManager.isUnlocked(PLATINUM_ACHIEVEMENT_ID);
}

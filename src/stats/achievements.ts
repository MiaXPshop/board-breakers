import { StorageLike } from '../audio/audioSettings';
import { BOSS_ORDER } from '../engine/characters';
import { isKingUnit } from '../engine/factions';
import { GameState, Team } from '../engine/types';
import { AVATAR_FRAME_MAP, AvatarFrameId } from '../profile/avatarFrames';
import { PlayerStats, playerStats } from './playerStats';

export const ACHIEVEMENTS_STORAGE_KEY = 'board_breakers_achievements';
export const ACHIEVEMENTS_SCHEMA_VERSION = 1;
export const PLATINUM_ACHIEVEMENTS_TARGET = 50;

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
  // Wave 1 v1.5.0 Progress (4)
  | 'veteran_50'
  | 'wins_25'
  | 'win_streak_5'
  | 'piece_collector_200'
  // Wave 1 v1.5.0 Hardcore (7)
  | 'nightmare_first'
  | 'perfect_raid'
  | 'thin_ice_boss'
  | 'old_school'
  | 'blitzkrieg'
  | 'last_man_standing'
  | 'absolute_chaos'
  // Wave 1 v1.5.0 Special & Easter Eggs (9)
  | 'yare_yare'
  | 'roster_swap'
  | 'surgical_strike'
  | 'mewgenics_breeder'
  | 'king_duel'
  | 'theme_indecisive'
  | 'dj_panic'
  | 'david_goliath'
  | 'deep_thinker'
  // Wave 1 v1.5.0 Secret (5)
  | 'roblox_267'
  | 'corpse_king_try'
  | 'self_friend'
  | 'silent_maniac'
  | 'night_watch'
  // Wave 2 v1.5.0 Space (3) -> Total 44 / 50
  | 'faction_star_wars'
  | 'faction_black_order'
  | 'cosmic_conqueror'
  // Wave 3 v1.5.0 Avengers, Cybertron & Titans (3) -> Total 47 / 50
  | 'faction_avengers'
  | 'faction_cybertron'
  | 'back_to_back'
  // Wave 4 v1.5.0 Final Titans & Platinum 50/50 (3) -> Total 50 / 50
  | 'faction_planet_of_apes'
  | 'faction_skibidi'
  | 'absolute_nightmare';

export type AchievementCategory = 'progress' | 'mastery' | 'hardcore' | 'special';

export type AchievementFilterTab = 'all' | 'progress' | 'hardcore' | 'special' | 'secret';

export interface AchievementDef {
  id: AchievementId;
  title: string;
  description: string;
  category: AchievementCategory;
  icon: string;
  secret?: boolean;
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
  retroSynced: boolean;
}

export const ACHIEVEMENT_CATALOG: readonly AchievementDef[] = [
  // 1. Cumulative / Retroactive Progress (12)
  {
    id: 'first_victory',
    title: 'Первая кровь',
    description: 'Одержите свою первую победу в любом соревновательном режиме.',
    category: 'progress',
    icon: '🏆',
    targetValue: 1,
  },
  {
    id: 'veteran_10',
    title: 'Закалённый тактик',
    description: 'Сыграйте 10 завершённых партий.',
    category: 'progress',
    icon: '⚔️',
    targetValue: 10,
  },
  {
    id: 'veteran_50',
    title: 'Ветеран арены',
    description: 'Сыграйте 50 завершённых партий в любых режимах.',
    category: 'progress',
    icon: '🎖️',
    targetValue: 50,
  },
  {
    id: 'wins_25',
    title: 'Мастер побед',
    description: 'Одержите 25 побед в соревновательных режимах.',
    category: 'progress',
    icon: '🥇',
    targetValue: 25,
  },
  {
    id: 'hour_played',
    title: 'Час на арене',
    description: 'Проведите в игре суммарно 1 час.',
    category: 'progress',
    icon: '⏱️',
    targetValue: 3600,
  },
  {
    id: 'win_streak_3',
    title: 'Неудержимый',
    description: 'Достигните серии из 3 побед подряд.',
    category: 'progress',
    icon: '🔥',
    targetValue: 3,
  },
  {
    id: 'win_streak_5',
    title: 'Легендарная серия',
    description: 'Достигните серии из 5 побед подряд.',
    category: 'progress',
    icon: '☄️',
    targetValue: 5,
  },
  {
    id: 'boss_slayer_all',
    title: 'Покоритель боссов',
    description: 'Победите всех трёх боссов: Глаз Ктулху, Стену Плоти и Санса.',
    category: 'progress',
    icon: '👑',
    rewardFrameId: 'raid_gold',
    targetValue: 3,
  },
  {
    id: 'cosmic_conqueror',
    title: 'Повелитель космоса',
    description: 'Победите космических боссов: Дарта Сидиуса и Таноса.',
    category: 'progress',
    icon: '🌌',
    rewardFrameId: 'infinity_stones',
    targetValue: 2,
  },
  {
    id: 'ability_master_50',
    title: 'Мастер способностей',
    description: 'Примените 50 активных способностей в боях.',
    category: 'progress',
    icon: '⚡',
    rewardFrameId: 'neon_pulse',
    targetValue: 50,
  },
  {
    id: 'piece_collector_50',
    title: 'Гроссмейстер разгрома',
    description: 'Уничтожьте 50 вражеских фигур или миньонов.',
    category: 'progress',
    icon: '💥',
    targetValue: 50,
  },
  {
    id: 'piece_collector_200',
    title: 'Сокрушитель досок',
    description: 'Уничтожьте суммарно 200 вражеских фигур или миньонов.',
    category: 'progress',
    icon: '🌋',
    targetValue: 200,
  },
  {
    id: 'online_debut',
    title: 'Связь установлена',
    description: 'Завершите онлайн-матч с другим игроком по P2P.',
    category: 'progress',
    icon: '📡',
    targetValue: 1,
  },

  // 2. Mastery & Hardcore (13)
  {
    id: 'nightmare_first',
    title: 'Первый Кошмар',
    description: 'Победите любого босса на сложности «Кошмар».',
    category: 'hardcore',
    icon: '😈',
    rewardFrameId: 'nightmare_aura',
    targetValue: 1,
  },
  {
    id: 'perfect_raid',
    title: 'Идеальный рейд',
    description: 'Победите любого босса на «Кошмаре» без единой потери героя в отряде.',
    category: 'hardcore',
    icon: '💎',
  },
  {
    id: 'thin_ice_boss',
    title: 'На честном слове',
    description: 'Победите босса, когда у вашего Короля осталось ≤5 HP.',
    category: 'hardcore',
    icon: '🩸',
  },
  {
    id: 'old_school',
    title: 'Старая школа',
    description: 'Победите в стандартной партии 8×8 против ИИ или в P2P без единого применения активных способностей.',
    category: 'hardcore',
    icon: '♟️',
    rewardModeLabel: 'Режим: Обычные шахматы',
  },
  {
    id: 'blitzkrieg',
    title: 'Блицкриг',
    description: 'Одержите победу в шахматной партии против ИИ или в P2P за ≤10 ходов.',
    category: 'hardcore',
    icon: '⚡',
  },
  {
    id: 'last_man_standing',
    title: 'Один в поле воин',
    description: 'Победите против ИИ или в P2P одним Королём против ≥2 фигур соперника.',
    category: 'hardcore',
    icon: '🦁',
  },
  {
    id: 'absolute_chaos',
    title: 'Абсолютный хаос',
    description: 'Победите против ИИ или в P2P с включёнными: «2 жизни» + «Маднесс» + «Трупы» + «События 2х».',
    category: 'hardcore',
    icon: '🌀',
  },
  {
    id: 'boss_tf2',
    title: 'Контракт выполнен',
    description: 'Победите любого босса отрядом наёмников TF2.',
    category: 'mastery',
    icon: '🎯',
  },
  {
    id: 'boss_madness',
    title: 'Невада в огне',
    description: 'Победите любого босса отрядом Madness Combat.',
    category: 'mastery',
    icon: '🩸',
    rewardFrameId: 'blood_madness',
  },
  {
    id: 'faction_star_wars',
    title: 'Да пребудет с тобой Сила',
    description: 'Одержите победу в шахматах или Босс-рейде за фракцию «Звёздные войны».',
    category: 'mastery',
    icon: '⚔️',
  },
  {
    id: 'faction_black_order',
    title: 'Дети Таноса',
    description: 'Одержите победу в шахматах или Босс-рейде за фракцию «Чёрный Орден».',
    category: 'mastery',
    icon: '☄️',
  },
  {
    id: 'faction_avengers',
    title: 'Мстители, общий сбор!',
    description: 'Одержите победу в шахматах или Босс-рейде за фракцию «Мстители».',
    category: 'mastery',
    icon: '🛡️',
  },
  {
    id: 'faction_cybertron',
    title: 'Больше, чем кажется',
    description: 'Одержите победу в шахматах или Босс-рейде за фракцию «Кибертрон».',
    category: 'mastery',
    icon: '🤖',
  },
  {
    id: 'back_to_back',
    title: 'Спина к спине',
    description: 'Победите Мегатрона, сохранив союзного NPC Оптимуса Прайма живым до конца боя.',
    category: 'hardcore',
    icon: '⚡',
    rewardFrameId: 'cybertron_matrix',
  },
  {
    id: 'faction_planet_of_apes',
    title: 'Обезьяны вместе — сила!',
    description: 'Одержите победу в шахматах или Босс-рейде за фракцию «Планета обезьян».',
    category: 'mastery',
    icon: '🦍',
  },
  {
    id: 'faction_skibidi',
    title: 'Скибиди-доминирование',
    description: 'Одержите победу в шахматах или Босс-рейде за фракцию «Скибиди Туалеты».',
    category: 'mastery',
    icon: '🚽',
  },
  {
    id: 'absolute_nightmare',
    title: 'Абсолютный Кошмар',
    description: 'Победите всех 9 боссов на сложности «Кошмар».',
    category: 'hardcore',
    icon: '👑',
    rewardFrameId: 'nightmare_crown_aura',
    targetValue: 9,
  },
  {
    id: 'corpse_finisher',
    title: 'Дирижёр трупов',
    description: 'Уничтожьте вражескую фигуру натравленным Нейтральным Трупом.',
    category: 'mastery',
    icon: '💀',
  },
  {
    id: 'king_clutch_win',
    title: 'Второе дыхание',
    description:
      'Выживите благодаря пассивке Короля (Майерс / Джебус / Йода / Эбони Мо / Железный человек / Саундвейв / Цезарь / G-Man) и выиграйте этот же матч.',
    category: 'mastery',
    icon: '🛡️',
  },
  {
    id: 'constructor_12x12_win',
    title: 'Властелин 12×12',
    description: 'Одержите победу в партии на гигантской доске 12×12 из Конструктора.',
    category: 'mastery',
    icon: '🏰',
    rewardFrameId: 'grand_tactician',
  },
  {
    id: 'winter_match',
    title: 'Зимний стратег',
    description: 'Сыграйте партию с включённым Зимним режимом.',
    category: 'mastery',
    icon: '❄️',
    rewardFrameId: 'frost_crystal',
  },

  // 3. Special & Unusual (10)
  {
    id: 'yare_yare',
    title: 'Yare Yare Daze',
    description: 'Победите в матче, применив «Star Platinum: The World» Джотаро Кудзё.',
    category: 'special',
    icon: '⭐',
    rewardFrameId: 'menacing_jojo',
  },
  {
    id: 'roster_swap',
    title: 'Замена состава',
    description: 'Уничтожьте Дарта Вейдера фигурой Джотаро Кудзё.',
    category: 'special',
    icon: '🔄',
  },
  {
    id: 'surgical_strike',
    title: 'Точечный удар',
    description: 'Победите в шахматах против ИИ или в P2P, сбив за всю партию ≤3 вражеских фигур.',
    category: 'special',
    icon: '🎯',
  },
  {
    id: 'mewgenics_breeder',
    title: 'Селекционер',
    description: 'Победите в Конструкторе отрядом из ≥4 фракций или сбейте врага фигурой под «Кошачьей мутацией».',
    category: 'special',
    icon: '🐱',
  },
  {
    id: 'king_duel',
    title: 'Королевская разборка',
    description: 'Уничтожьте вражеского Короля собственным Королём.',
    category: 'special',
    icon: '👑',
  },
  {
    id: 'theme_indecisive',
    title: 'Не могу определиться',
    description: 'Смените тему оформления 5 раз за один матч.',
    category: 'special',
    icon: '🎨',
  },
  {
    id: 'dj_panic',
    title: 'Диджей в панике',
    description: 'Переключите музыкальный трек 10 раз за один матч.',
    category: 'special',
    icon: '🎛️',
  },
  {
    id: 'david_goliath',
    title: 'Давид против Голиафа',
    description: 'В Конструкторе (против ИИ или в P2P) победите, начав партию с ≤50% фигур от числа врага.',
    category: 'special',
    icon: '🪨',
  },
  {
    id: 'deep_thinker',
    title: 'Задумчивый гроссмейстер',
    description: 'Продумайте один свой ход более 2 минут и выиграйте этот матч.',
    category: 'special',
    icon: '🧠',
  },
  {
    id: 'custom_dj',
    title: 'Симфония по-своему',
    description: 'Добавьте свой первый музыкальный трек в раздел «Мои треки».',
    category: 'special',
    icon: '🎧',
    rewardFrameId: 'dj_vinyl',
  },

  // 4. Secret Achievements (6)
  {
    id: 'allnote_focus',
    title: 'Взялся за ум',
    description: 'Попробовать перейти к заметкам Allnote из раздела «Продуктивность».',
    category: 'special',
    icon: '📝',
    secret: true,
    secretHint: 'Порой даже тактику нужно навести порядок в делах и заметках...',
  },
  {
    id: 'roblox_267',
    title: 'Error Code 267',
    description: 'Кликнуть 7 раз подряд по логотипу Ineffable Interactive и получить классический кик.',
    category: 'special',
    icon: '🚫',
    secret: true,
    secretHint: 'Некоторые минималистичные логотипы не любят слишком настойчивых кликов...',
  },
  {
    id: 'corpse_king_try',
    title: 'А вдруг сработает?',
    description: 'Выбрать Нейтральный Труп и попытаться натравить его на вражеского Короля.',
    category: 'special',
    icon: '👑',
    secret: true,
    secretHint: 'Попробуй отдать Нейтральному Трупу самый дерзкий приказ на доске...',
  },
  {
    id: 'self_friend',
    title: 'Я сам себе лучший друг',
    description: 'Попытаться добавить собственный profileId в список друзей.',
    category: 'special',
    icon: '🪞',
    secret: true,
    secretHint: 'Иногда самый надёжный напарник прячется в твоём собственном ID...',
  },
  {
    id: 'silent_maniac',
    title: 'Тихий маньяк',
    description: 'Пройти Босс-рейд с полностью выключенной музыкой и звуковыми эффектами.',
    category: 'special',
    icon: '🔇',
    secret: true,
    secretHint: 'Одолей босса в абсолютной тишине от начала и до конца...',
  },
  {
    id: 'night_watch',
    title: 'Ночной дозор',
    description: 'Завершить любую партию между 02:00 и 05:00 по местному времени.',
    category: 'special',
    icon: '🌙',
    secret: true,
    secretHint: 'Сыграй партию в те часы, когда весь город давно спит...',
  },
];

export const ACHIEVEMENT_MAP: Record<AchievementId, AchievementDef> = Object.fromEntries(
  ACHIEVEMENT_CATALOG.map((a) => [a.id, a])
) as Record<AchievementId, AchievementDef>;

const VALID_ACHIEVEMENT_IDS = new Set<string>(ACHIEVEMENT_CATALOG.map((a) => a.id));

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

  // Non-outcome achievements (time of day & winter mode)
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
    // Old School: STRICTLY standard 8x8 vs AI/Online (NOT custom Constructor board!) + 0 abilities used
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
    retroSynced: false,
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
    const seenIds: AchievementId[] = Array.isArray(parsed.seenIds)
      ? Array.from(
          new Set(
            parsed.seenIds.filter(
              (id): id is AchievementId =>
                typeof id === 'string' && VALID_ACHIEVEMENT_IDS.has(id) && Boolean(unlocked[id as AchievementId])
            )
          )
        )
      : [];
    return {
      version: ACHIEVEMENTS_SCHEMA_VERSION,
      unlocked,
      seenIds,
      retroSynced: Boolean(parsed.retroSynced),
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
  } catch {
    // ignore storage quota errors
  }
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
      const beaten =
        (stats.bosses.eye_of_cthulhu.wins > 0 ? 1 : 0) +
        (stats.bosses.wall_of_flesh.wins > 0 ? 1 : 0) +
        (stats.bosses.sans.wins > 0 ? 1 : 0);
      return { current: beaten, target: 3 };
    }
    case 'cosmic_conqueror': {
      const beaten =
        (stats.bosses.sidious.wins > 0 ? 1 : 0) +
        (stats.bosses.thanos.wins > 0 ? 1 : 0);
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

    if (!deps.skipAutoStatsSync) {
      // Retroactively credit cumulative achievements from existing playerStats (silent on first boot!)
      this.syncFromStats(playerStats.getStats(), {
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

  public getState(): PersistedAchievementsState {
    return {
      ...this.state,
      unlocked: { ...this.state.unlocked },
      seenIds: [...this.state.seenIds],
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

  public getUnseenCount(): number {
    const seen = new Set(this.state.seenIds);
    let count = 0;
    for (const id of Object.keys(this.state.unlocked) as AchievementId[]) {
      if (!seen.has(id)) count += 1;
    }
    return count;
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

  public markAllSeen(): void {
    const unlockedIds = Object.keys(this.state.unlocked) as AchievementId[];
    if (unlockedIds.length === this.state.seenIds.length) {
      const seenSet = new Set(this.state.seenIds);
      if (unlockedIds.every((id) => seenSet.has(id))) return;
    }
    this.state = {
      ...this.state,
      seenIds: unlockedIds,
    };
    this.persistAndNotify();
  }

  public unlock(id: AchievementId, options?: { silent?: boolean }): boolean {
    if (!VALID_ACHIEVEMENT_IDS.has(id)) return false;
    if (this.state.unlocked[id]) return false;

    const nowIso = new Date(this.now()).toISOString();
    const nextUnlocked = { ...this.state.unlocked, [id]: nowIso };
    const nextSeen = options?.silent
      ? Array.from(new Set([...this.state.seenIds, id]))
      : [...this.state.seenIds];

    this.state = {
      ...this.state,
      unlocked: nextUnlocked,
      seenIds: nextSeen,
    };
    this.persistAndNotify();

    if (!options?.silent) {
      const def = ACHIEVEMENT_MAP[id];
      for (const listener of this.unlockListeners) {
        listener(def);
      }
    }
    return true;
  }

  /**
   * Checks all cumulative achievements against PlayerStats.
   * When `silent: true` (first-time retroactive sync), marks newly credited achievements
   * as already seen and does NOT spam toasts.
   */
  public syncFromStats(
    stats: PlayerStats,
    options: { silent?: boolean; livePlaySeconds?: number } = {}
  ): AchievementId[] {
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

    for (const id of cumulativeIds) {
      if (nextUnlocked[id]) continue;
      const prog = getAchievementProgress(id, stats, options.livePlaySeconds);
      if (prog && prog.current >= prog.target) {
        nextUnlocked[id] = nowIso;
        if (options.silent) {
          nextSeen.add(id);
        }
        newlyUnlocked.push(id);
        changed = true;
      }
    }

    if (!changed) return newlyUnlocked;

    this.state = {
      ...this.state,
      unlocked: nextUnlocked,
      seenIds: Array.from(nextSeen),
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

export function isOptimusTitanUnlocked(unlockedCount?: number): boolean {
  const count = unlockedCount ?? achievementsManager.getUnlockedCount();
  return count >= PLATINUM_ACHIEVEMENTS_TARGET;
}

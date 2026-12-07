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
  }
}

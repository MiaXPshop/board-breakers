import {
  AbilityId,
  BoardSize,
  CustomBoardSetup,
  FactionId,
  Piece,
  PieceType,
  Pos,
  Team,
  UnitId,
} from '../types';
import { AVENGERS_UNITS } from './avengers';
import { BLACK_ORDER_UNITS } from './blackOrder';
import { AbilityDefinition, CROSSOVER_BY_PIECE_TYPE, CROSSOVER_UNITS, UnitDefinition } from './crossover';
import { CYBERTRON_UNITS } from './cybertron';
import { MADNESS_UNITS } from './madness';
import { PLANET_OF_APES_UNITS } from './planetOfApes';
import { SKIBIDI_UNITS } from './skibidi';
import { STAR_WARS_UNITS } from './starWars';
import { TF2_UNITS } from './tf2';

export type { AbilityDefinition, UnitDefinition };
export {
  AVENGERS_UNITS,
  BLACK_ORDER_UNITS,
  CROSSOVER_BY_PIECE_TYPE,
  CROSSOVER_UNITS,
  CYBERTRON_UNITS,
  MADNESS_UNITS,
  PLANET_OF_APES_UNITS,
  SKIBIDI_UNITS,
  STAR_WARS_UNITS,
  TF2_UNITS,
};

export const UNIT_CATALOG: Record<UnitId, UnitDefinition> = {
  ...CROSSOVER_UNITS,
  ...TF2_UNITS,
  ...MADNESS_UNITS,
  ...STAR_WARS_UNITS,
  ...BLACK_ORDER_UNITS,
  ...AVENGERS_UNITS,
  ...CYBERTRON_UNITS,
  ...PLANET_OF_APES_UNITS,
  ...SKIBIDI_UNITS,
};

export interface FactionMeta {
  id: FactionId;
  name: string;
  shortName: string;
  accentHex: string;
  description: string;
  baseUnits: Record<PieceType, UnitId>;
  rosterOrder: UnitId[];
  specialUnits: UnitId[];
}

export const FACTION_CATALOG: Record<FactionId, FactionMeta> = {
  crossover: {
    id: 'crossover',
    name: 'Кроссовер',
    shortName: 'Кроссовер',
    accentHex: '#3b82f6',
    description: '6 легендарных героев мультивселенной (включая Джотаро Кудзё) — у каждого пассивка и 2 активные способности.',
    baseUnits: {
      king: 'myers',
      queen: 'superman',
      rook: 'steve',
      bishop: 'jotaro',
      knight: 'scorpion',
      pawn: 'david',
    },
    rosterOrder: ['superman', 'myers', 'scorpion', 'steve', 'jotaro', 'david'],
    specialUnits: [],
  },
  tf2: {
    id: 'tf2',
    name: 'Наёмники TF2',
    shortName: 'TF2',
    accentHex: '#f59e0b',
    description: 'Скаут → Шпион, Инженер с турелями, Подрывник, Снайпер, Медик и Пулемётчик.',
    baseUnits: {
      king: 'tf2_heavy',
      queen: 'tf2_medic',
      rook: 'tf2_engineer',
      bishop: 'tf2_sniper',
      knight: 'tf2_demoman',
      pawn: 'tf2_scout',
    },
    rosterOrder: [
      'tf2_heavy',
      'tf2_medic',
      'tf2_engineer',
      'tf2_sniper',
      'tf2_demoman',
      'tf2_scout',
      'tf2_spy',
    ],
    specialUnits: ['tf2_spy'],
  },
  madness: {
    id: 'madness',
    name: 'Madness Combat',
    shortName: 'Madness',
    accentHex: '#ef4444',
    description: 'Хэнк, Джебус, Деймос, Сэнфорд, Танк MAG Agent, Грайндхеды и 9 спецбойцов для Конструктора.',
    baseUnits: {
      king: 'mc_jebus',
      queen: 'mc_deimos',
      rook: 'mc_tank',
      bishop: 'mc_sanford',
      knight: 'mc_hank',
      pawn: 'mc_grunt',
    },
    rosterOrder: [
      'mc_jebus',
      'mc_deimos',
      'mc_tank',
      'mc_sanford',
      'mc_hank',
      'mc_grunt',
      'mc_grunt_bat',
    ],
    specialUnits: [
      'mc_tricky',
      'mc_auditor',
      'mc_spider',
      'mc_spark',
      'mc_phobos',
      'mc_gol3m',
      'mc_atp_sniper',
      'mc_bomber',
      'mc_clown',
    ],
  },
  star_wars: {
    id: 'star_wars',
    name: 'Звёздные войны',
    shortName: 'Star Wars',
    accentHex: '#38bdf8',
    description:
      'Йода, Оби-Ван Кеноби, Дарт Вейдер, Дарт Мол, Чубакка и Штурмовик — Сила, световые клинки, контроль и защита.',
    baseUnits: {
      king: 'sw_yoda',
      queen: 'sw_obiwan',
      rook: 'sw_chewbacca',
      bishop: 'vader',
      knight: 'sw_maul',
      pawn: 'sw_stormtrooper',
    },
    rosterOrder: ['sw_yoda', 'sw_obiwan', 'sw_chewbacca', 'vader', 'sw_maul', 'sw_stormtrooper'],
    specialUnits: [],
  },
  black_order: {
    id: 'black_order',
    name: 'Чёрный Орден',
    shortName: 'Ч. Орден',
    accentHex: '#a855f7',
    description:
      'Эбони Мо, Корвус Глейв, Кулл Обсидиан, Супергигант, Проксима Миднайт и Аутрайдер — беспощадная элита Таноса.',
    baseUnits: {
      king: 'bo_ebony_maw',
      queen: 'bo_corvus',
      rook: 'bo_cull',
      bishop: 'bo_supergiant',
      knight: 'bo_proxima',
      pawn: 'bo_outrider',
    },
    rosterOrder: [
      'bo_ebony_maw',
      'bo_corvus',
      'bo_cull',
      'bo_supergiant',
      'bo_proxima',
      'bo_outrider',
    ],
    specialUnits: [],
  },
  avengers: {
    id: 'avengers',
    name: 'Мстители',
    shortName: 'Мстители',
    accentHex: '#2563eb',
    description:
      'Железный человек, Тор, Халк, Доктор Стрэндж, Человек-паук и Человек-муравей — порталы, молнии, гамма-ярость и нано-броня.',
    baseUnits: {
      king: 'av_ironman',
      queen: 'av_thor',
      rook: 'av_hulk',
      bishop: 'av_strange',
      knight: 'av_spiderman',
      pawn: 'av_antman',
    },
    rosterOrder: ['av_ironman', 'av_thor', 'av_hulk', 'av_strange', 'av_spiderman', 'av_antman'],
    specialUnits: [],
  },
  cybertron: {
    id: 'cybertron',
    name: 'Кибертрон',
    shortName: 'Кибертрон',
    accentHex: '#0ea5e9',
    description:
      'Саундвейв, Шоквейв, Айронхайд, Старскрим, Бамблби и Вехикон — Автоботы и Десептиконы с пробитием брони и срывом телеграфов.',
    baseUnits: {
      king: 'cyb_soundwave',
      queen: 'cyb_shockwave',
      rook: 'cyb_ironhide',
      bishop: 'cyb_starscream',
      knight: 'cyb_bumblebee',
      pawn: 'cyb_vehicon',
    },
    rosterOrder: [
      'cyb_soundwave',
      'cyb_shockwave',
      'cyb_ironhide',
      'cyb_starscream',
      'cyb_bumblebee',
      'cyb_vehicon',
    ],
    specialUnits: [],
  },
  planet_of_apes: {
    id: 'planet_of_apes',
    name: 'Планета обезьян',
    shortName: 'Обезьяны',
    accentHex: '#16a34a',
    description:
      'Цезарь, Коба, Морис, Ноа с орлом, Ракета и Разведчик — сплочённость стаи, пробивная ярость, рокировка и срыв телеграфов.',
    baseUnits: {
      king: 'ape_caesar',
      queen: 'ape_koba',
      rook: 'ape_morris',
      bishop: 'ape_noa',
      knight: 'ape_rocket',
      pawn: 'ape_scout',
    },
    rosterOrder: [
      'ape_caesar',
      'ape_koba',
      'ape_morris',
      'ape_noa',
      'ape_rocket',
      'ape_scout',
    ],
    specialUnits: [],
  },
  skibidi_toilets: {
    id: 'skibidi_toilets',
    name: 'Скибиди Туалеты',
    shortName: 'Скибиди',
    accentHex: '#eab308',
    description:
      'G-Man Скибиди, Скибиди-Пила, Броне-Скибиди, Учёный Скибиди, Глитч-Скибиди и Обычный Скибиди — лазеры, гиперскорость и вихрь пил.',
    baseUnits: {
      king: 'sk_gman',
      queen: 'sk_saw',
      rook: 'sk_armored',
      bishop: 'sk_scientist',
      knight: 'sk_glitch',
      pawn: 'sk_regular',
    },
    rosterOrder: [
      'sk_gman',
      'sk_saw',
      'sk_armored',
      'sk_scientist',
      'sk_glitch',
      'sk_regular',
    ],
    specialUnits: [],
  },
};

export const FACTION_ORDER: readonly FactionId[] = [
  'crossover',
  'tf2',
  'madness',
  'star_wars',
  'black_order',
  'avengers',
  'cybertron',
  'planet_of_apes',
  'skibidi_toilets',
];

export const ALL_UNIT_IDS: readonly UnitId[] = Object.keys(UNIT_CATALOG) as UnitId[];

export const ALL_ABILITY_IDS: readonly AbilityId[] = Array.from(
  new Set(
    Object.values(UNIT_CATALOG).flatMap((u) => u.abilities.map((a) => a.id))
  )
) as AbilityId[];

export function defaultUnitIdForPieceType(pieceType: PieceType, faction: FactionId = 'crossover'): UnitId {
  return FACTION_CATALOG[faction].baseUnits[pieceType];
}

export function resolvePieceUnitId(piece: Pick<Piece, 'type' | 'unitId' | 'faction'>): UnitId {
  if (piece.unitId && UNIT_CATALOG[piece.unitId]) {
    return piece.unitId;
  }
  return defaultUnitIdForPieceType(piece.type, piece.faction ?? 'crossover');
}

export function getUnitDef(pieceOrId: Pick<Piece, 'type' | 'unitId' | 'faction'> | UnitId): UnitDefinition {
  if (typeof pieceOrId === 'string') {
    return UNIT_CATALOG[pieceOrId];
  }
  return UNIT_CATALOG[resolvePieceUnitId(pieceOrId)];
}

export function getUnitActiveAbilities(
  pieceOrId: Pick<Piece, 'type' | 'unitId' | 'faction'> | UnitId
): AbilityDefinition[] {
  return getUnitDef(pieceOrId).abilities.filter((a) => a.type === 'active');
}

export function getUnitPassiveAbilities(
  pieceOrId: Pick<Piece, 'type' | 'unitId' | 'faction'> | UnitId
): AbilityDefinition[] {
  return getUnitDef(pieceOrId).abilities.filter((a) => a.type === 'passive');
}

export function getUnitAbilityDef(
  pieceOrId: Pick<Piece, 'type' | 'unitId' | 'faction'> | UnitId,
  abilityId: AbilityId
): AbilityDefinition | undefined {
  return getUnitDef(pieceOrId).abilities.find((a) => a.id === abilityId);
}

export function isKingUnit(
  piece: Pick<Piece, 'type' | 'unitId' | 'faction' | 'isBossAlly' | 'isPlayerAlly'>
): boolean {
  if (piece.isBossAlly || piece.isPlayerAlly) return false;
  const def = getUnitDef(piece);
  return Boolean(def.isKingRole || piece.type === 'king');
}

export function createUnitPiece(params: {
  id: string;
  team: Team;
  unitId: UnitId;
  pos: Pos;
  twoLives?: boolean;
}): Piece {
  const def = UNIT_CATALOG[params.unitId];
  const baseFacing: Pos = { row: params.team === 'white' ? -1 : 1, col: 0 };
  const piece: Piece = {
    id: params.id,
    type: def.pieceType,
    unitId: def.unitId,
    faction: def.faction,
    team: params.team,
    pos: { ...params.pos },
    hp: def.raidHp,
    maxHp: def.raidHp,
    attack: def.raidAttack,
    cooldowns: {},
    frozenTurns: 0,
    passiveUsed: false,
    hasMoved: false,
    hasActedThisTurn: false,
    sandevistanActive: false,
    sandevistanMovesLeft: 0,
    facing: baseFacing,
  };

  if (params.twoLives) {
    piece.lives = 2;
    piece.maxLives = 2;
  }
  if (def.unitId === 'mc_tricky') {
    piece.trickyPhase = 'clown';
    piece.trickyReviveUsed = false;
  }
  if (def.unitId === 'mc_spark') {
    piece.sparkCharges = 2;
  }
  if (def.unitId === 'mc_gol3m') {
    piece.armorStacks = 0;
  }

  return piece;
}

function getBackRankTemplate(boardSize: BoardSize): PieceType[] {
  switch (boardSize) {
    case 6:
      return ['rook', 'knight', 'queen', 'king', 'bishop', 'rook'];
    case 10:
      return ['rook', 'knight', 'bishop', 'queen', 'king', 'queen', 'bishop', 'knight', 'rook', 'bishop'];
    case 12:
      return [
        'rook',
        'knight',
        'bishop',
        'rook',
        'queen',
        'king',
        'queen',
        'bishop',
        'knight',
        'rook',
        'bishop',
        'knight',
      ];
    case 8:
    default:
      return ['rook', 'knight', 'bishop', 'queen', 'king', 'bishop', 'knight', 'rook'];
  }
}

export function createStandardFactionPieces(
  boardSize: BoardSize,
  whiteFaction: FactionId,
  blackFaction: FactionId,
  twoLives = false
): Piece[] {
  const backRank = getBackRankTemplate(boardSize);
  const pieces: Piece[] = [];

  for (let c = 0; c < boardSize; c++) {
    const pieceRole = backRank[c];
    const blackUnit = FACTION_CATALOG[blackFaction].baseUnits[pieceRole];
    const blackPawn = FACTION_CATALOG[blackFaction].baseUnits.pawn;
    const whiteUnit = FACTION_CATALOG[whiteFaction].baseUnits[pieceRole];
    const whitePawn = FACTION_CATALOG[whiteFaction].baseUnits.pawn;

    pieces.push(
      createUnitPiece({
        id: `black-${pieceRole}-${c}`,
        team: 'black',
        unitId: blackUnit,
        pos: { row: 0, col: c },
        twoLives,
      }),
      createUnitPiece({
        id: `black-pawn-${c}`,
        team: 'black',
        unitId: blackPawn,
        pos: { row: 1, col: c },
        twoLives,
      }),
      createUnitPiece({
        id: `white-pawn-${c}`,
        team: 'white',
        unitId: whitePawn,
        pos: { row: boardSize - 2, col: c },
        twoLives,
      }),
      createUnitPiece({
        id: `white-${pieceRole}-${c}`,
        team: 'white',
        unitId: whiteUnit,
        pos: { row: boardSize - 1, col: c },
        twoLives,
      })
    );
  }

  return pieces;
}

export function createConstructorPresets(): Record<
  | 'classic'
  | 'tf2_vs_madness'
  | 'cosmic_clash'
  | 'battle_for_cybertron'
  | 'evolution_vs_chaos'
  | 'total_chaos',
  { label: string; description: string; setup: CustomBoardSetup }
> {
  const classicPieces = createStandardFactionPieces(8, 'crossover', 'crossover').map((p) => ({
    team: p.team,
    unitId: resolvePieceUnitId(p),
    pos: p.pos,
  }));

  const tf2MadnessPieces = createStandardFactionPieces(8, 'tf2', 'madness').map((p) => ({
    team: p.team,
    unitId: resolvePieceUnitId(p),
    pos: p.pos,
  }));

  const cosmicClashPieces = createStandardFactionPieces(8, 'star_wars', 'black_order').map((p) => ({
    team: p.team,
    unitId: resolvePieceUnitId(p),
    pos: p.pos,
  }));

  const cybertronBattlePieces = createStandardFactionPieces(8, 'avengers', 'cybertron').map((p) => ({
    team: p.team,
    unitId: resolvePieceUnitId(p),
    pos: p.pos,
  }));

  const evolutionChaosPieces = createStandardFactionPieces(
    8,
    'planet_of_apes',
    'skibidi_toilets'
  ).map((p) => ({
    team: p.team,
    unitId: resolvePieceUnitId(p),
    pos: p.pos,
  }));

  const chaosPieces: CustomBoardSetup['pieces'] = [
    // Black (Madness Specials + Base + Darth Vader on 10x10)
    { team: 'black', unitId: 'mc_gol3m', pos: { row: 0, col: 0 } },
    { team: 'black', unitId: 'mc_bomber', pos: { row: 0, col: 1 } },
    { team: 'black', unitId: 'vader', pos: { row: 0, col: 2 } },
    { team: 'black', unitId: 'mc_tricky', pos: { row: 0, col: 3 } },
    { team: 'black', unitId: 'mc_jebus', pos: { row: 0, col: 4 } },
    { team: 'black', unitId: 'mc_auditor', pos: { row: 0, col: 5 } },
    { team: 'black', unitId: 'mc_phobos', pos: { row: 0, col: 6 } },
    { team: 'black', unitId: 'mc_atp_sniper', pos: { row: 0, col: 7 } },
    { team: 'black', unitId: 'mc_clown', pos: { row: 0, col: 8 } },
    { team: 'black', unitId: 'mc_spider', pos: { row: 0, col: 9 } },
    ...Array.from({ length: 10 }, (_, c) => ({
      team: 'black' as Team,
      unitId: (c === 4 || c === 5 ? 'mc_hank' : 'mc_grunt') as UnitId,
      pos: { row: 1, col: c },
    })),
    // White (Crossover w/ Jotaro + TF2 All-Stars on 10x10)
    { team: 'white', unitId: 'steve', pos: { row: 9, col: 0 } },
    { team: 'white', unitId: 'tf2_demoman', pos: { row: 9, col: 1 } },
    { team: 'white', unitId: 'jotaro', pos: { row: 9, col: 2 } },
    { team: 'white', unitId: 'superman', pos: { row: 9, col: 3 } },
    { team: 'white', unitId: 'myers', pos: { row: 9, col: 4 } },
    { team: 'white', unitId: 'tf2_medic', pos: { row: 9, col: 5 } },
    { team: 'white', unitId: 'tf2_sniper', pos: { row: 9, col: 6 } },
    { team: 'white', unitId: 'scorpion', pos: { row: 9, col: 7 } },
    { team: 'white', unitId: 'tf2_engineer', pos: { row: 9, col: 8 } },
    { team: 'white', unitId: 'tf2_spy', pos: { row: 9, col: 9 } },
    ...Array.from({ length: 10 }, (_, c) => ({
      team: 'white' as Team,
      unitId: (c % 2 === 0 ? 'david' : 'tf2_scout') as UnitId,
      pos: { row: 8, col: c },
    })),
  ];

  return {
    classic: {
      label: 'Классика (8×8)',
      description: 'Стандартная расстановка Кроссовер vs Кроссовер',
      setup: { boardSize: 8, pieces: classicPieces },
    },
    tf2_vs_madness: {
      label: 'TF2 vs Madness',
      description: 'Наёмники TF2 (Белые) против Madness Combat (Чёрные)',
      setup: { boardSize: 8, pieces: tf2MadnessPieces },
    },
    cosmic_clash: {
      label: 'Космос (8×8)',
      description: 'Звёздные войны (Белые) против Чёрного Ордена (Чёрные)',
      setup: { boardSize: 8, pieces: cosmicClashPieces },
    },
    battle_for_cybertron: {
      label: 'Битва за Кибертрон (8×8)',
      description: 'Мстители (Белые) против Кибертрона (Чёрные)',
      setup: { boardSize: 8, pieces: cybertronBattlePieces },
    },
    evolution_vs_chaos: {
      label: 'Эволюция и Хаос (8×8)',
      description: 'Планета обезьян (Белые) против Скибиди Туалетов (Чёрные)',
      setup: { boardSize: 8, pieces: evolutionChaosPieces },
    },
    total_chaos: {
      label: 'Полный хаос (10×10)',
      description: 'Все спецбойцы Madness против звёзд Кроссовера и TF2 + Нейтральный Труп',
      setup: {
        boardSize: 10,
        pieces: chaosPieces,
        neutrals: [{ kind: 'corpse', pos: { row: 4, col: 4 } }],
      },
    },
  };
}

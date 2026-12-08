import { BOSS_CATALOG } from './characters';
import { createInitialBoss } from './bosses';
import { FACTION_CATALOG, createUnitPiece, resolvePieceUnitId } from './factions';
import {
  BossDifficulty,
  BossId,
  BossState,
  CharacterSfxCue,
  FactionId,
  FloatingColor,
  Piece,
  PieceType,
  Pos,
  SfxName,
  UnitId,
  VfxBeamKind,
  VfxBurstKind,
} from './types';

export const TITAN_BOARD_SIZE = 8;
export const TITAN_MAX_HP = 500;
export const TITAN_MAX_AP = 3;
export const TITAN_REGEN_PER_TURN = 20;
export const TITAN_SHIELD_MULTIPLIER = 0.65; // -35% incoming damage
export const TITAN_ROBLOX_OVERRIDE_KILLS = 10;
export const TITAN_SNAP_INTERRUPT_THRESHOLD = 60;

export type TitanAbilityId = 'titan_energon_axe' | 'titan_ion_cannon' | 'titan_leadership_matrix';

export type TitanScenario =
  | { kind: 'army'; faction: FactionId }
  | { kind: 'boss'; bossId: BossId; difficulty: BossDifficulty };

export interface TitanAbilityDef {
  id: TitanAbilityId;
  name: string;
  apCost: number;
  cooldown: number;
  bossDamage: number;
  shortDesc: string;
}

export const TITAN_ABILITIES: Record<TitanAbilityId, TitanAbilityDef> = {
  titan_energon_axe: {
    id: 'titan_energon_axe',
    name: 'Энергетический топор',
    apCost: 1,
    cooldown: 0,
    bossDamage: 65,
    shortDesc: '1 ОД • КД 0: удар по зоне 3×2 рядом с Титаном — сносит фигуры/валуны и бьёт 65 ур. боссу!',
  },
  titan_ion_cannon: {
    id: 'titan_ion_cannon',
    name: 'Ионная пушка',
    apCost: 1,
    cooldown: 1,
    bossDamage: 55,
    shortDesc: '1 ОД • КД 1: пробивной залп через всю доску — уничтожает линию врагов, 55 ур. боссу (-2 уворота Санса)!',
  },
  titan_leadership_matrix: {
    id: 'titan_leadership_matrix',
    name: 'Матрица Лидерства',
    apCost: 2,
    cooldown: 3,
    bossDamage: 95,
    shortDesc: '2 ОД • КД 3: ульта по половине доски — сметает строй, срывает телеграфы/Щелчок/щиты, оглушает и бьёт 95 ур.!',
  },
};

export interface TitanEnemyUnit {
  id: string;
  unitId: UnitId;
  pieceType: PieceType;
  pos: Pos;
  hp: number;
  maxHp: number;
  attack: number;
  cooldown?: number;
  isBossMinion?: boolean;
  label?: string;
}

export interface TitanObstacle {
  id: string;
  pos: Pos;
  kind: 'boulder' | 'debris';
}

export type TitanHazardKind = 'lava' | 'electric' | 'emp' | 'radiation' | 'scorch';

export interface TitanHazardZone {
  id: string;
  pos: Pos;
  kind: TitanHazardKind;
  turnsLeft: number;
  damage: number;
}

export interface TitanTelegraph {
  id: string;
  cells: Pos[];
  damage: number;
  label: string;
  kind?:
    | 'eye_dash'
    | 'wall_laser'
    | 'gaster'
    | 'sidious_lightning'
    | 'thanos_power'
    | 'thanos_space'
    | 'thanos_reality'
    | 'megatron_fusion'
    | 'kong_leap'
    | 'kong_axe'
    | 'godzilla_breath'
    | 'godzilla_pulse'
    | 'cameraman_hammer'
    | 'cameraman_core';
}

export type TitanVisualEvent =
  | { type: 'beam'; kind: VfxBeamKind; from: Pos; to: Pos; width?: number }
  | { type: 'burst'; kind: VfxBurstKind; pos: Pos }
  | { type: 'float'; pos: Pos; text: string; color: FloatingColor }
  | { type: 'sound'; sfx: SfxName; cue?: CharacterSfxCue; bossId?: BossId; unitId?: UnitId }
  | { type: 'shake'; intensity: 'medium' | 'heavy' }
  | { type: 'flash'; target: 'titan' | 'boss' };

export interface TitanLogEntry {
  id: string;
  turn: number;
  text: string;
  tone: 'titan' | 'enemy' | 'epic' | 'victory';
}

export interface OptimusTitanState {
  scenario: TitanScenario;
  turn: number;
  titan: {
    pos: Pos; // top-left corner of 2x2 footprint
    hp: number;
    maxHp: number;
    ap: number;
    maxAp: number;
    cooldowns: Record<TitanAbilityId, number>;
  };
  enemies: TitanEnemyUnit[];
  boss: BossState | null;
  obstacles: TitanObstacle[];
  hazards: TitanHazardZone[];
  telegraphs: TitanTelegraph[];
  killsThisTurn: number;
  totalKills: number;
  totalDamageDealt: number;
  robloxOverrideTriggered: boolean;
  winner: 'titan' | 'enemy' | null;
  winReason: string | null;
  log: TitanLogEntry[];
  lastEffectCells: Pos[];
  lastEffectKind: 'stomp' | 'axe' | 'cannon' | 'matrix' | 'boss_attack' | null;
  lastEvents: TitanVisualEvent[];
  bossCycle: number;
  rngState: number;
}

const BOSS_CUES: Record<BossId, CharacterSfxCue> = {
  eye_of_cthulhu: 'boss_eye',
  wall_of_flesh: 'boss_wall',
  sans: 'boss_sans',
  sidious: 'boss_sidious',
  thanos: 'boss_thanos_snap',
  megatron: 'boss_megatron',
  king_kong: 'boss_kong',
  godzilla: 'boss_godzilla',
  titan_cameraman: 'boss_titan_cameraman',
};

function getEnemySignatureAttack(unit: TitanEnemyUnit): {
  ranged: boolean;
  range: number;
  beam: VfxBeamKind;
  cue?: CharacterSfxCue;
  sfx: SfxName;
  abilityLabel: string;
} {
  const uid = unit.unitId;
  if (uid.startsWith('sw_')) {
    if (uid === 'sw_stormtrooper' || uid === 'sw_chewbacca') {
      return {
        ranged: true,
        range: 4,
        beam: uid === 'sw_chewbacca' ? 'bowcaster_bolt' : 'blaster_red',
        cue: uid === 'sw_chewbacca' ? 'sw_chewbacca' : 'sw_blaster',
        sfx: 'laser',
        abilityLabel: uid === 'sw_chewbacca' ? 'Арбалет Чубакки' : 'Бластерный залп',
      };
    }
    return {
      ranged: unit.pieceType === 'queen' || unit.pieceType === 'king',
      range: 3,
      beam: uid === 'sw_maul' || uid === 'vader' ? 'saber_red_arc' : 'force_push',
      cue: uid === 'sw_maul' ? 'sw_saber_red' : 'sw_force',
      sfx: 'silentSlash',
      abilityLabel: 'Удар Силы',
    };
  }
  if (uid.startsWith('bo_')) {
    if (uid === 'bo_ebony_maw' || uid === 'bo_supergiant') {
      return {
        ranged: true,
        range: 4,
        beam: uid === 'bo_ebony_maw' ? 'telekinesis_throw' : 'psychic_beam',
        cue: uid === 'bo_ebony_maw' ? 'bo_telekinesis' : 'bo_psychic',
        sfx: 'hypnosis',
        abilityLabel: uid === 'bo_ebony_maw' ? 'Телекинез' : 'Пси-импульс',
      };
    }
    return {
      ranged: uid === 'bo_proxima',
      range: 3,
      beam: uid === 'bo_corvus' ? 'glaive_gold_arc' : 'energy_spear',
      cue: uid === 'bo_corvus' ? 'bo_glaive' : 'bo_spear',
      sfx: 'bossHit',
      abilityLabel: 'Атака Чёрного Ордена',
    };
  }
  if (uid.startsWith('av_')) {
    if (uid === 'av_ironman' || uid === 'av_thor' || uid === 'av_strange') {
      return {
        ranged: true,
        range: 4,
        beam:
          uid === 'av_ironman'
            ? 'ironman_unibeam'
            : uid === 'av_thor'
              ? 'thor_chain_lightning'
              : 'psychic_beam',
        cue:
          uid === 'av_ironman'
            ? 'av_unibeam'
            : uid === 'av_thor'
              ? 'av_thor_thunder'
              : 'av_strange_portal',
        sfx: 'laser',
        abilityLabel:
          uid === 'av_ironman' ? 'Унилуч' : uid === 'av_thor' ? 'Молния Мьёльнира' : 'Зеркальный удар',
      };
    }
    return {
      ranged: uid === 'av_spiderman',
      range: 3,
      beam: 'spider_web_line',
      cue: uid === 'av_hulk' ? 'av_hulk_smash' : 'av_spider_thwip',
      sfx: 'bossHit',
      abilityLabel: 'Атака Мстителя',
    };
  }
  if (uid.startsWith('cyb_')) {
    return {
      ranged: unit.pieceType !== 'knight',
      range: 4,
      beam:
        uid === 'cyb_shockwave'
          ? 'shockwave_orbital'
          : uid === 'cyb_soundwave'
            ? 'soundwave_sonic'
            : uid === 'cyb_ironhide'
              ? 'twin_cannons'
              : 'blaster_purple',
      cue:
        uid === 'cyb_shockwave'
          ? 'cyb_shockwave'
          : uid === 'cyb_soundwave'
            ? 'cyb_soundwave'
            : uid === 'cyb_starscream'
              ? 'cyb_starscream'
              : 'cyb_ironhide',
      sfx: 'laser',
      abilityLabel: 'Кибер-залп',
    };
  }
  if (uid.startsWith('ape_')) {
    const ranged = uid === 'ape_koba' || uid === 'ape_noa' || uid === 'ape_scout';
    return {
      ranged,
      range: uid === 'ape_noa' ? 5 : 4,
      beam:
        uid === 'ape_koba'
          ? 'koba_tracer_burst'
          : uid === 'ape_noa'
            ? 'eagle_dive'
            : 'ape_spear',
      cue:
        uid === 'ape_koba'
          ? 'ape_koba_rifle'
          : uid === 'ape_noa'
            ? 'ape_eagle_screech'
            : 'ape_spear',
      sfx: 'bossHit',
      abilityLabel: uid === 'ape_koba' ? 'Очередь Кобы' : uid === 'ape_noa' ? 'Налёт орла' : 'Бросок копья',
    };
  }
  if (uid.startsWith('sk_')) {
    const ranged = uid === 'sk_gman' || uid === 'sk_scientist';
    return {
      ranged,
      range: 4,
      beam: uid === 'sk_gman' ? 'gman_dual_laser' : 'rgb_glitch_beam',
      cue: uid === 'sk_gman' ? 'sk_gman_laser' : uid === 'sk_saw' ? 'sk_saw' : 'sk_acid',
      sfx: ranged ? 'laser' : 'bossHit',
      abilityLabel: uid === 'sk_gman' ? 'Двойные лазеры G-Мена' : 'Атака Скибиди',
    };
  }
  if (uid.startsWith('tf2_')) {
    const ranged = uid === 'tf2_sniper' || uid === 'tf2_heavy' || uid === 'tf2_engineer' || uid === 'tf2_demoman';
    return {
      ranged,
      range: uid === 'tf2_sniper' ? 5 : 4,
      beam:
        uid === 'tf2_sniper'
          ? 'sniper_shot'
          : uid === 'tf2_heavy'
            ? 'minigun_burst'
            : 'turret_tracer',
      cue: uid === 'tf2_heavy' ? 'heavy_minigun' : uid === 'tf2_engineer' ? 'tf2_turret_fire' : undefined,
      sfx: uid === 'tf2_heavy' ? 'minigun' : 'sniperShot',
      abilityLabel: uid === 'tf2_sniper' ? 'Выстрел Снайпера' : 'Огневой залп TF2',
    };
  }
  // Crossover & Madness
  const ranged =
    uid === 'superman' ||
    uid === 'vader' ||
    uid === 'scorpion' ||
    uid === 'mc_jebus' ||
    uid === 'mc_deimos' ||
    unit.pieceType === 'queen' ||
    unit.pieceType === 'bishop';
  return {
    ranged,
    range: 4,
    beam:
      uid === 'superman'
        ? 'laser'
        : uid === 'scorpion'
          ? 'harpoon'
          : uid === 'jotaro'
            ? 'ora_rush'
            : 'arm_cannon',
    sfx: ranged ? 'laser' : 'bossHit',
    abilityLabel: ranged ? 'Дальний удар' : 'Ближний удар',
  };
}

function nextTitanRand(state: OptimusTitanState): number {
  let x = state.rngState | 0;
  x ^= x << 13;
  x ^= x >>> 17;
  x ^= x << 5;
  state.rngState = x || 0x13579bdf;
  return ((state.rngState >>> 0) % 10000) / 10000;
}

export function getTitanCells(topLeft: Pos): Pos[] {
  return [
    { row: topLeft.row, col: topLeft.col },
    { row: topLeft.row, col: topLeft.col + 1 },
    { row: topLeft.row + 1, col: topLeft.col },
    { row: topLeft.row + 1, col: topLeft.col + 1 },
  ];
}

export function getTitanCenter(topLeft: Pos): Pos {
  return { row: topLeft.row + 0.5, col: topLeft.col + 0.5 };
}

export function getBossCenter(boss: BossState): Pos {
  return {
    row: boss.pos.row + (boss.height - 1) * 0.5,
    col: boss.pos.col + (boss.width - 1) * 0.5,
  };
}

export function isTitanAt(topLeft: Pos, cell: Pos): boolean {
  return (
    cell.row >= topLeft.row &&
    cell.row <= topLeft.row + 1 &&
    cell.col >= topLeft.col &&
    cell.col <= topLeft.col + 1
  );
}

export function getBossRectCells(boss: BossState | null): Pos[] {
  if (!boss) return [];
  const cells: Pos[] = [];
  for (let r = boss.pos.row; r < boss.pos.row + boss.height; r++) {
    for (let c = boss.pos.col; c < boss.pos.col + boss.width; c++) {
      cells.push({ row: r, col: c });
    }
  }
  return cells;
}

export function isBossOccupying(boss: BossState | null, cell: Pos): boolean {
  if (!boss) return false;
  return (
    cell.row >= boss.pos.row &&
    cell.row < boss.pos.row + boss.height &&
    cell.col >= boss.pos.col &&
    cell.col < boss.pos.col + boss.width
  );
}

function rectsOverlap(aTopLeft: Pos, aW: number, aH: number, bTopLeft: Pos, bW: number, bH: number): boolean {
  return !(
    aTopLeft.col + aW <= bTopLeft.col ||
    bTopLeft.col + bW <= aTopLeft.col ||
    aTopLeft.row + aH <= bTopLeft.row ||
    bTopLeft.row + bH <= aTopLeft.row
  );
}

function inTitanBounds(p: Pos): boolean {
  return p.row >= 0 && p.row < TITAN_BOARD_SIZE && p.col >= 0 && p.col < TITAN_BOARD_SIZE;
}

function sameCell(a: Pos, b: Pos): boolean {
  return a.row === b.row && a.col === b.col;
}

function chebyshevToTitan(pos: Pos, titanTopLeft: Pos): number {
  return Math.min(
    ...getTitanCells(titanTopLeft).map((tc) =>
      Math.max(Math.abs(tc.row - pos.row), Math.abs(tc.col - pos.col))
    )
  );
}

function cloneTitanState(s: OptimusTitanState): OptimusTitanState {
  return {
    ...s,
    titan: {
      ...s.titan,
      pos: { ...s.titan.pos },
      cooldowns: { ...s.titan.cooldowns },
    },
    enemies: s.enemies.map((e) => ({ ...e, pos: { ...e.pos } })),
    boss: s.boss
      ? {
          ...s.boss,
          pos: { ...s.boss.pos },
          telegraphs: s.boss.telegraphs.map((t) => ({ ...t, cells: t.cells.map((c) => ({ ...c })) })),
        }
      : null,
    obstacles: s.obstacles.map((o) => ({ ...o, pos: { ...o.pos } })),
    hazards: s.hazards.map((h) => ({ ...h, pos: { ...h.pos } })),
    telegraphs: s.telegraphs.map((t) => ({ ...t, cells: t.cells.map((c) => ({ ...c })) })),
    log: [...s.log],
    lastEffectCells: s.lastEffectCells.map((c) => ({ ...c })),
    lastEvents: [],
  };
}

function pushTitanLog(
  state: OptimusTitanState,
  text: string,
  tone: TitanLogEntry['tone'] = 'titan'
): void {
  state.log = [
    { id: `tlog-${state.turn}-${state.log.length}`, turn: state.turn, text, tone },
    ...state.log,
  ].slice(0, 32);
}

function isCellFreeForSpawn(state: OptimusTitanState, p: Pos): boolean {
  if (!inTitanBounds(p)) return false;
  if (isTitanAt(state.titan.pos, p)) return false;
  if (isBossOccupying(state.boss, p)) return false;
  if (state.enemies.some((e) => sameCell(e.pos, p))) return false;
  if (state.obstacles.some((o) => sameCell(o.pos, p))) return false;
  return true;
}

function findSpawnNear(state: OptimusTitanState, preferred: Pos[]): Pos | null {
  for (const p of preferred) {
    if (isCellFreeForSpawn(state, p)) return p;
  }
  for (let r = 0; r < 5; r++) {
    for (let c = 0; c < TITAN_BOARD_SIZE; c++) {
      const cand = { row: r, col: c };
      if (isCellFreeForSpawn(state, cand)) return cand;
    }
  }
  return null;
}

function spawnCanonicalBossAlly(
  state: OptimusTitanState,
  unitId: UnitId,
  preferred: Pos[],
  label?: string
): void {
  if (state.enemies.length >= 4) return;
  const pos = findSpawnNear(state, preferred);
  if (!pos) return;
  const piece = createUnitPiece({
    id: `boss-ally-${state.turn}-${state.enemies.length}-${unitId}`,
    team: 'black',
    unitId,
    pos,
  });
  state.enemies.push({
    id: piece.id,
    unitId: resolvePieceUnitId(piece),
    pieceType: piece.type,
    pos,
    hp: Math.min(45, piece.hp),
    maxHp: Math.min(45, piece.maxHp),
    attack: Math.max(10, Math.round(piece.attack * 0.72)),
    cooldown: 0,
    isBossMinion: true,
    label,
  });
}

function addHazardTile(
  state: OptimusTitanState,
  pos: Pos,
  kind: TitanHazardKind,
  turnsLeft: number,
  damage: number
): void {
  if (!inTitanBounds(pos) || isBossOccupying(state.boss, pos)) return;
  state.hazards = state.hazards.filter((h) => !sameCell(h.pos, pos));
  state.hazards.push({
    id: `haz-${state.turn}-${pos.row}-${pos.col}-${kind}`,
    pos: { ...pos },
    kind,
    turnsLeft,
    damage,
  });
}

/**
 * Creates a fresh isolated Optimus Prime Titan Mode battle against either a full 16-piece army
 * of any of the 9 factions OR any of the 9 Bosses (Normal or Nightmare).
 */
export function createOptimusTitanState(
  scenario: TitanScenario,
  seed = 202604
): OptimusTitanState {
  const state: OptimusTitanState = {
    scenario,
    turn: 1,
    titan: {
      pos: { row: 5, col: 3 },
      hp: TITAN_MAX_HP,
      maxHp: TITAN_MAX_HP,
      ap: TITAN_MAX_AP,
      maxAp: TITAN_MAX_AP,
      cooldowns: {
        titan_energon_axe: 0,
        titan_ion_cannon: 0,
        titan_leadership_matrix: 0,
      },
    },
    enemies: [],
    boss: null,
    obstacles: [],
    hazards: [],
    telegraphs: [],
    killsThisTurn: 0,
    totalKills: 0,
    totalDamageDealt: 0,
    robloxOverrideTriggered: false,
    winner: null,
    winReason: null,
    log: [],
    lastEffectCells: [],
    lastEffectKind: null,
    lastEvents: [],
    bossCycle: 0,
    rngState: seed || 0x2468ace1,
  };

  if (scenario.kind === 'army') {
    const backRank: PieceType[] = ['rook', 'knight', 'bishop', 'queen', 'king', 'bishop', 'knight', 'rook'];
    const baseUnits = FACTION_CATALOG[scenario.faction].baseUnits;
    for (let c = 0; c < TITAN_BOARD_SIZE; c++) {
      const backRole = backRank[c];
      const backPiece: Piece = createUnitPiece({
        id: `army-back-${c}`,
        team: 'black',
        unitId: baseUnits[backRole],
        pos: { row: 0, col: c },
      });
      const pawnPiece: Piece = createUnitPiece({
        id: `army-pawn-${c}`,
        team: 'black',
        unitId: baseUnits.pawn,
        pos: { row: 1, col: c },
      });
      state.enemies.push(
        {
          id: backPiece.id,
          unitId: resolvePieceUnitId(backPiece),
          pieceType: backPiece.type,
          pos: { row: 0, col: c },
          hp: backPiece.hp,
          maxHp: backPiece.maxHp,
          attack: Math.max(10, Math.round(backPiece.attack * 0.68)),
          cooldown: 0,
        },
        {
          id: pawnPiece.id,
          unitId: resolvePieceUnitId(pawnPiece),
          pieceType: pawnPiece.type,
          pos: { row: 1, col: c },
          hp: pawnPiece.hp,
          maxHp: pawnPiece.maxHp,
          attack: Math.max(7, Math.round(pawnPiece.attack * 0.56)),
          cooldown: 1,
        }
      );
    }
    pushTitanLog(
      state,
      `ТИТАН ОПТИМУС ПРАЙМ (500 HP, 3 ОД) вступает в бой против полной армии «${FACTION_CATALOG[scenario.faction].name}»!`,
      'epic'
    );
  } else {
    const boss = createInitialBoss(scenario.bossId, scenario.difficulty);
    // Guarantee clean initial separation from Optimus (5,3)
    if (boss.id === 'wall_of_flesh') {
      boss.pos = { row: 0, col: 0 };
      boss.turnsUntilAdvance = 2;
    } else {
      boss.pos = { row: 1, col: 3 };
    }
    state.boss = boss;

    // Canonical starting allies / obstacles per boss
    if (boss.id === 'thanos') {
      spawnCanonicalBossAlly(state, 'bo_proxima', [{ row: 2, col: 1 }, { row: 1, col: 1 }]);
      spawnCanonicalBossAlly(state, 'bo_cull', [{ row: 2, col: 6 }, { row: 1, col: 6 }]);
    } else if (boss.id === 'megatron') {
      spawnCanonicalBossAlly(state, 'cyb_vehicon', [{ row: 2, col: 1 }, { row: 1, col: 1 }]);
      spawnCanonicalBossAlly(state, 'cyb_starscream', [{ row: 2, col: 6 }, { row: 1, col: 6 }]);
      boss.cyberShieldTurns = 2;
    } else if (boss.id === 'sidious') {
      spawnCanonicalBossAlly(state, 'sw_stormtrooper', [{ row: 2, col: 2 }, { row: 1, col: 2 }]);
      spawnCanonicalBossAlly(state, 'sw_stormtrooper', [{ row: 2, col: 5 }, { row: 1, col: 5 }]);
    } else if (boss.id === 'king_kong') {
      for (const bp of [{ row: 3, col: 2 }, { row: 3, col: 5 }]) {
        if (isCellFreeForSpawn(state, bp)) {
          state.obstacles.push({ id: `boulder-init-${bp.col}`, pos: bp, kind: 'boulder' });
        }
      }
    } else if (boss.id === 'godzilla' && scenario.difficulty === 'nightmare') {
      boss.alphaScalesActive = true;
    }

    seedTitanBossTelegraph(state);
    pushTitanLog(
      state,
      `БИТВА ТИТАНОВ! Оптимус Прайм (500 HP) против ${BOSS_CATALOG[scenario.bossId].name} (${scenario.difficulty === 'nightmare' ? 'КОШМАР' : 'Обычный'})!`,
      'epic'
    );
  }

  return state;
}

/**
 * Valid top-left 2×2 landing cells Optimus Prime can stride to (up to 2 squares in any of 8 dirs).
 * Strictly forbids overlapping a Boss hitbox; allows stomping enemy army units & obstacles!
 */
export function getTitanMoveTargets(state: OptimusTitanState): Pos[] {
  if (state.winner || state.titan.ap < 1) return [];
  const targets: Pos[] = [];
  for (let dr = -2; dr <= 2; dr++) {
    for (let dc = -2; dc <= 2; dc++) {
      if (dr === 0 && dc === 0) continue;
      if (dr !== 0 && dc !== 0 && Math.abs(dr) !== Math.abs(dc)) continue;
      const nr = state.titan.pos.row + dr;
      const nc = state.titan.pos.col + dc;
      if (nr < 0 || nr > TITAN_BOARD_SIZE - 2 || nc < 0 || nc > TITAN_BOARD_SIZE - 2) continue;
      if (state.boss && rectsOverlap({ row: nr, col: nc }, 2, 2, state.boss.pos, state.boss.width, state.boss.height)) {
        continue;
      }
      targets.push({ row: nr, col: nc });
    }
  }
  return targets;
}

/**
 * Computes the exact affected cells for a Titan ability given a clicked board square.
 */
export function getTitanAbilityZoneCells(
  state: OptimusTitanState,
  abilityId: TitanAbilityId,
  targetCell: Pos
): Pos[] {
  const { row: tr, col: tc } = state.titan.pos;
  const centerR = tr + 0.5;
  const centerC = tc + 0.5;
  const cells: Pos[] = [];

  if (abilityId === 'titan_energon_axe') {
    const dr = targetCell.row - centerR;
    const dc = targetCell.col - centerC;
    if (Math.abs(dr) >= Math.abs(dc)) {
      const startC = Math.max(0, Math.min(TITAN_BOARD_SIZE - 3, tc - 1 + (dc > 0 ? 1 : 0)));
      const startR = dr < 0 ? Math.max(0, tr - 2) : Math.min(TITAN_BOARD_SIZE - 2, tr + 2);
      for (let r = startR; r < startR + 2; r++) {
        for (let c = startC; c < startC + 3; c++) {
          const p = { row: r, col: c };
          if (inTitanBounds(p) && !isTitanAt(state.titan.pos, p)) cells.push(p);
        }
      }
    } else {
      const startR = Math.max(0, Math.min(TITAN_BOARD_SIZE - 3, tr - 1 + (dr > 0 ? 1 : 0)));
      const startC = dc < 0 ? Math.max(0, tc - 2) : Math.min(TITAN_BOARD_SIZE - 2, tc + 2);
      for (let r = startR; r < startR + 3; r++) {
        for (let c = startC; c < startC + 2; c++) {
          const p = { row: r, col: c };
          if (inTitanBounds(p) && !isTitanAt(state.titan.pos, p)) cells.push(p);
        }
      }
    }
    return cells;
  }

  if (abilityId === 'titan_ion_cannon') {
    const dr = Math.round(targetCell.row - centerR);
    const dc = Math.round(targetCell.col - centerC);
    const stepR = dr === 0 ? 0 : Math.sign(dr);
    const stepC = dc === 0 ? 0 : Math.sign(dc);
    if (stepR === 0 && stepC === 0) return [];
    const seen = new Set<string>();
    const pushUnique = (p: Pos) => {
      const k = `${p.row},${p.col}`;
      if (inTitanBounds(p) && !isTitanAt(state.titan.pos, p) && !seen.has(k)) {
        seen.add(k);
        cells.push(p);
      }
    };
    if (stepR !== 0 && stepC === 0) {
      for (let r = stepR < 0 ? tr - 1 : tr + 2; r >= 0 && r < TITAN_BOARD_SIZE; r += stepR) {
        pushUnique({ row: r, col: tc });
        pushUnique({ row: r, col: tc + 1 });
      }
    } else if (stepC !== 0 && stepR === 0) {
      for (let c = stepC < 0 ? tc - 1 : tc + 2; c >= 0 && c < TITAN_BOARD_SIZE; c += stepC) {
        pushUnique({ row: tr, col: c });
        pushUnique({ row: tr + 1, col: c });
      }
    } else {
      const startR = stepR < 0 ? tr : tr + 1;
      const startC = stepC < 0 ? tc : tc + 1;
      for (let step = 1; step < TITAN_BOARD_SIZE; step++) {
        pushUnique({ row: startR + stepR * step, col: startC + stepC * step });
      }
    }
    return cells;
  }

  if (abilityId === 'titan_leadership_matrix') {
    const topHalf = targetCell.row < 4;
    const rStart = topHalf ? 0 : 4;
    const rEnd = topHalf ? 3 : 7;
    for (let r = rStart; r <= rEnd; r++) {
      for (let c = 0; c < TITAN_BOARD_SIZE; c++) {
        const p = { row: r, col: c };
        if (!isTitanAt(state.titan.pos, p)) cells.push(p);
      }
    }
    return cells;
  }

  return cells;
}

function recordKill(state: OptimusTitanState, count: number): void {
  if (count <= 0) return;
  state.killsThisTurn += count;
  state.totalKills += count;
  if (state.killsThisTurn >= TITAN_ROBLOX_OVERRIDE_KILLS && !state.robloxOverrideTriggered) {
    state.robloxOverrideTriggered = true;
    pushTitanLog(
      state,
      `⚡ ERROR CODE 267 OVERRIDE! Оптимус уничтожил ${state.killsThisTurn} врагов за один ход — админ-кик отклонён Матрицей!`,
      'epic'
    );
  }
}

function findSafeSansCellForTitan(state: OptimusTitanState): Pos {
  const candidates: Pos[] = [];
  for (let r = 0; r < 5; r++) {
    for (let c = 0; c < TITAN_BOARD_SIZE; c++) {
      const p = { row: r, col: c };
      if (
        !isTitanAt(state.titan.pos, p) &&
        !(state.boss && sameCell(state.boss.pos, p)) &&
        !state.enemies.some((e) => sameCell(e.pos, p))
      ) {
        candidates.push(p);
      }
    }
  }
  if (candidates.length === 0) return { row: 0, col: 0 };
  const idx = Math.floor(nextTitanRand(state) * candidates.length);
  return candidates[idx];
}

function destroyObstaclesInCells(state: OptimusTitanState, cells: Pos[]): number {
  const broken = state.obstacles.filter((o) => cells.some((c) => sameCell(c, o.pos)));
  if (broken.length === 0) return 0;
  state.obstacles = state.obstacles.filter((o) => !cells.some((c) => sameCell(c, o.pos)));

  let shrapnelHits = 0;
  for (const ob of broken) {
    state.lastEvents.push({ type: 'burst', kind: 'boulder_break', pos: ob.pos });
    if (ob.kind === 'boulder' && state.boss && state.boss.id === 'king_kong' && state.boss.hp > 0) {
      const nearKong = getBossRectCells(state.boss).some(
        (bc) => Math.max(Math.abs(bc.row - ob.pos.row), Math.abs(bc.col - ob.pos.col)) <= 1
      );
      if (nearKong) {
        shrapnelHits += 1;
      }
    }
  }
  if (shrapnelHits > 0 && state.boss && state.boss.id === 'king_kong') {
    const bonus = shrapnelHits * 25;
    state.lastEvents.push({
      type: 'float',
      pos: getBossCenter(state.boss),
      text: `ОСКОЛКИ -${bonus}!`,
      color: 'amber',
    });
    damageBossInTitanMode(state, bonus, 1, 'Осколки валуна', false, true);
  }
  return broken.length;
}

function damageBossInTitanMode(
  state: OptimusTitanState,
  dmg: number,
  dodgeStrips: number,
  sourceLabel: string,
  stunBoss = false,
  piercing = true
): void {
  const boss = state.boss;
  if (!boss || state.winner) return;
  const bossCenter = getBossCenter(boss);

  if (boss.id === 'sans') {
    let remainingHits = Math.max(1, dodgeStrips);
    while (remainingHits > 0 && !state.winner) {
      remainingHits -= 1;
      if (boss.dodgeCharges > 0) {
        boss.dodgeCharges -= 1;
        boss.pos = findSafeSansCellForTitan(state);
        state.lastEvents.push(
          { type: 'burst', kind: 'phase_shift', pos: boss.pos },
          { type: 'float', pos: boss.pos, text: `УВОРОТ (${boss.dodgeCharges})`, color: 'cyan' },
          { type: 'sound', sfx: 'dodge', cue: 'boss_sans', bossId: 'sans' }
        );
        pushTitanLog(
          state,
          `Санс увернулся от «${sourceLabel}»! Осталось уворотов: ${boss.dodgeCharges}/${boss.maxDodgeCharges}.`,
          'titan'
        );
      } else {
        boss.hp = 0;
        state.totalDamageDealt += 1;
        recordKill(state, 1);
        state.winner = 'titan';
        state.winReason = `Титан Оптимус Прайм пробил последний уворот Санса и одержал абсолютную победу!`;
        state.lastEvents.push(
          { type: 'burst', kind: 'matrix_burst', pos: boss.pos },
          { type: 'float', pos: boss.pos, text: 'ПРОБИТО!', color: 'amber' },
          { type: 'shake', intensity: 'heavy' },
          { type: 'sound', sfx: 'victory' }
        );
        pushTitanLog(state, state.winReason, 'victory');
        return;
      }
    }
    return;
  }

  let effectiveDmg = dmg;
  if (!piercing && (boss.cyberShieldTurns ?? 0) > 0) {
    effectiveDmg = Math.max(10, Math.round(effectiveDmg * 0.65));
    state.lastEvents.push({ type: 'burst', kind: 'cyber_shield', pos: bossCenter });
  } else if (!piercing && boss.alphaScalesActive) {
    effectiveDmg = Math.max(10, Math.round(effectiveDmg * 0.75));
  } else {
    if ((boss.cyberShieldTurns ?? 0) > 0) {
      boss.cyberShieldTurns = 0;
      state.lastEvents.push({ type: 'float', pos: bossCenter, text: 'ЩИТ ПРОБИТ!', color: 'cyan' });
    }
    if (boss.alphaScalesActive) {
      boss.alphaScalesActive = false;
    }
  }

  boss.hp = Math.max(0, boss.hp - effectiveDmg);
  state.totalDamageDealt += effectiveDmg;
  state.lastEvents.push(
    { type: 'flash', target: 'boss' },
    { type: 'float', pos: bossCenter, text: `-${effectiveDmg}`, color: 'amber' }
  );

  // Thanos Snap interrupt tracking (also clears Snap bar cleanly if Thanos is defeated!)
  if (boss.id === 'thanos' && (boss.snapTurnsLeft ?? 0) > 0) {
    if (boss.hp <= 0) {
      boss.snapTurnsLeft = 0;
      boss.snapDamageTaken = 0;
      boss.snapState = 'interrupted';
    } else {
      boss.snapDamageTaken = (boss.snapDamageTaken ?? 0) + effectiveDmg;
      if (stunBoss || boss.snapDamageTaken >= TITAN_SNAP_INTERRUPT_THRESHOLD) {
        boss.snapTurnsLeft = 0;
        boss.snapDamageTaken = 0;
        boss.snapState = 'interrupted';
        boss.stunnedTurns = 1;
        state.telegraphs = [];
        state.lastEvents.push(
          { type: 'burst', kind: 'matrix_burst', pos: bossCenter },
          { type: 'float', pos: bossCenter, text: 'ЩЕЛЧОК СОРВАН!', color: 'cyan' }
        );
        pushTitanLog(state, `ТИТАН СОРВАЛ ЩЕЛЧОК ТАНОСА! Безумный Титан оглушён на 1 ход!`, 'epic');
      }
    }
  }

  if (stunBoss && boss.hp > 0) {
    boss.stunnedTurns = 1;
    state.telegraphs = [];
  }

  const ratio = boss.difficulty === 'nightmare' ? 0.6 : 0.5;
  if (boss.phase === 1 && boss.hp > 0 && boss.hp <= Math.floor(boss.maxHp * ratio)) {
    boss.phase = 2;
    state.lastEvents.push(
      { type: 'burst', kind: 'phase2', pos: bossCenter },
      { type: 'float', pos: bossCenter, text: 'ФАЗА 2!', color: 'red' },
      { type: 'shake', intensity: 'heavy' },
      { type: 'sound', sfx: 'bossRoar', cue: BOSS_CUES[boss.id], bossId: boss.id }
    );
    pushTitanLog(state, `${boss.name} переходит в ФАЗУ 2 в отчаянной попытке остановить Титана!`, 'enemy');

    // Canonical Phase 2 boss escalations
    if (boss.id === 'thanos') {
      boss.snapState = 'charging';
      boss.snapTurnsLeft = 2;
      boss.snapDamageRequired = TITAN_SNAP_INTERRUPT_THRESHOLD;
      boss.snapDamageTaken = 0;
      spawnCanonicalBossAlly(state, 'bo_corvus', [{ row: 2, col: 0 }, { row: 2, col: 7 }]);
      pushTitanLog(
        state,
        `⚠️ ТАНОС ЗАРЯЖАЕТ ЩЕЛЧОК (2 хода)! Нанесите ≥${TITAN_SNAP_INTERRUPT_THRESHOLD} урона или ударьте Матрицей Лидерства, чтобы сорвать!`,
        'epic'
      );
    } else if (boss.id === 'megatron') {
      boss.cyberShieldTurns = 2;
      spawnCanonicalBossAlly(state, 'cyb_shockwave', [{ row: 1, col: 0 }, { row: 1, col: 7 }]);
      pushTitanLog(state, `Мегатрон поднял Кибер-щит и вызвал Шоквейва!`, 'enemy');
    } else if (boss.id === 'sidious') {
      spawnCanonicalBossAlly(state, 'vader', [{ row: 2, col: 3 }, { row: 2, col: 4 }]);
      pushTitanLog(state, `Дарт Сидиус призвал Дарта Вейдера на поле боя!`, 'enemy');
    } else if (boss.id === 'godzilla') {
      boss.alphaScalesActive = true;
    }
  }

  pushTitanLog(state, `${sourceLabel} наносит ${effectiveDmg} урона боссу ${boss.name} (${boss.hp}/${boss.maxHp} HP)!`, 'titan');

  if (boss.hp <= 0) {
    recordKill(state, 1);
    state.winner = 'titan';
    state.winReason = `Титан Оптимус Прайм сокрушил босса «${boss.name}» за ${state.turn} ход(а)!`;
    state.lastEvents.push(
      { type: 'burst', kind: 'matrix_burst', pos: bossCenter },
      { type: 'burst', kind: 'explosion', pos: bossCenter },
      { type: 'float', pos: bossCenter, text: 'ПОВЕРЖЕН!', color: 'amber' },
      { type: 'shake', intensity: 'heavy' },
      { type: 'sound', sfx: 'victory' }
    );
    pushTitanLog(state, state.winReason, 'victory');
  }
}

export function moveOptimusTitan(state: OptimusTitanState, newTopLeft: Pos): OptimusTitanState {
  if (state.winner || state.titan.ap < 1) return state;
  const legal = getTitanMoveTargets(state);
  if (!legal.some((p) => sameCell(p, newTopLeft))) return state;

  const next = cloneTitanState(state);
  next.titan.pos = { ...newTopLeft };
  next.titan.ap -= 1;

  const footprint = getTitanCells(newTopLeft);
  next.lastEffectCells = footprint;
  next.lastEffectKind = 'stomp';
  const titanCenter = getTitanCenter(newTopLeft);

  const stompedUnits = next.enemies.filter((e) => footprint.some((c) => sameCell(c, e.pos)));
  next.enemies = next.enemies.filter((e) => !footprint.some((c) => sameCell(c, e.pos)));
  const stomped = stompedUnits.length;
  destroyObstaclesInCells(next, footprint);

  if (stomped > 0) {
    recordKill(next, stomped);
    next.totalDamageDealt += stomped * 45;
    for (const u of stompedUnits) {
      next.lastEvents.push(
        { type: 'burst', kind: 'cull_impact', pos: u.pos },
        { type: 'float', pos: u.pos, text: 'СНЕСЕНО!', color: 'amber' }
      );
    }
    next.lastEvents.push(
      { type: 'shake', intensity: 'medium' },
      { type: 'sound', sfx: 'capture', cue: 'optimus_axe' }
    );
    pushTitanLog(next, `ТОПОТ ТИТАНА! Оптимус раздавил ${stomped} вражеских фигур на пути!`, 'titan');
  } else {
    next.lastEvents.push({ type: 'sound', sfx: 'move' });
    pushTitanLog(next, `Оптимус Прайм занял позицию (${newTopLeft.row + 1}, ${newTopLeft.col + 1}).`, 'titan');
  }

  // Trigger hazard damage if Optimus steps onto active boss hazard tiles (once per move!)
  const steppedHazard = next.hazards.find((h) => footprint.some((c) => sameCell(c, h.pos)));
  if (steppedHazard && !next.winner) {
    applyDamageToTitan(next, steppedHazard.damage, 'Опасная зона');
    next.lastEvents.push({ type: 'burst', kind: 'hit', pos: titanCenter });
  }

  checkArmyVictory(next);
  if (!next.winner && next.titan.ap <= 0) {
    finishTitanTurnInPlace(next);
  }
  return next;
}

export function useOptimusTitanAbility(
  state: OptimusTitanState,
  abilityId: TitanAbilityId,
  targetCell: Pos
): OptimusTitanState {
  if (state.winner) return state;
  const def = TITAN_ABILITIES[abilityId];
  if (state.titan.ap < def.apCost) return state;
  if ((state.titan.cooldowns[abilityId] ?? 0) > 0) return state;

  const zone = getTitanAbilityZoneCells(state, abilityId, targetCell);
  if (zone.length === 0) return state;

  const next = cloneTitanState(state);
  next.titan.ap -= def.apCost;
  next.titan.cooldowns[abilityId] = def.cooldown;
  next.lastEffectCells = zone;
  next.lastEffectKind =
    abilityId === 'titan_energon_axe'
      ? 'axe'
      : abilityId === 'titan_ion_cannon'
        ? 'cannon'
        : 'matrix';

  const titanCenter = getTitanCenter(next.titan.pos);
  const farCell = zone.reduce((best, c) => {
    const db = Math.hypot(best.row - titanCenter.row, best.col - titanCenter.col);
    const dc = Math.hypot(c.row - titanCenter.row, c.col - titanCenter.col);
    return dc > db ? c : best;
  }, zone[0]);

  if (abilityId === 'titan_energon_axe') {
    next.lastEvents.push(
      { type: 'beam', kind: 'glaive_gold_arc', from: titanCenter, to: targetCell, width: 2.2 },
      { type: 'burst', kind: 'gamma_smash', pos: targetCell },
      { type: 'shake', intensity: 'medium' },
      { type: 'sound', sfx: 'bossHit', cue: 'optimus_axe' }
    );
  } else if (abilityId === 'titan_ion_cannon') {
    next.lastEvents.push(
      { type: 'beam', kind: 'orbital_beam', from: titanCenter, to: farCell, width: 2.4 },
      { type: 'burst', kind: 'explosion', pos: farCell },
      { type: 'shake', intensity: 'medium' },
      { type: 'sound', sfx: 'laser', cue: 'cyb_shockwave' }
    );
  } else {
    next.lastEvents.push(
      { type: 'beam', kind: 'matrix_beam', from: titanCenter, to: { row: targetCell.row < 4 ? 1.5 : 5.5, col: 3.5 }, width: 3 },
      { type: 'burst', kind: 'matrix_burst', pos: { row: targetCell.row < 4 ? 1.5 : 5.5, col: 2 } },
      { type: 'burst', kind: 'matrix_burst', pos: { row: targetCell.row < 4 ? 1.5 : 5.5, col: 5 } },
      { type: 'float', pos: titanCenter, text: 'МАТРИЦА ЛИДЕРСТВА!', color: 'amber' },
      { type: 'shake', intensity: 'heavy' },
      { type: 'sound', sfx: 'bossLaser', cue: 'optimus_matrix' }
    );
  }

  // Annihilate enemy pieces & obstacles in zone
  const killedUnits = next.enemies.filter((e) => zone.some((c) => sameCell(c, e.pos)));
  next.enemies = next.enemies.filter((e) => !zone.some((c) => sameCell(c, e.pos)));
  const killed = killedUnits.length;
  destroyObstaclesInCells(next, zone);

  if (killed > 0) {
    recordKill(next, killed);
    next.totalDamageDealt += killed * 50;
    for (const u of killedUnits.slice(0, 6)) {
      next.lastEvents.push(
        { type: 'burst', kind: 'explosion', pos: u.pos },
        { type: 'float', pos: u.pos, text: 'СНЕСЕНО!', color: 'amber' }
      );
    }
    pushTitanLog(next, `${def.name}: уничтожено ${killed} вражеских фигур!`, 'titan');
  }

  // Matrix of Leadership strips ALL telegraphs AND hazards regardless of boss hitbox position!
  if (abilityId === 'titan_leadership_matrix') {
    if (next.telegraphs.length > 0 || next.hazards.length > 0) {
      next.telegraphs = [];
      next.hazards = [];
      pushTitanLog(next, `Матрица Лидерства полностью СОРВАЛА все телеграфы и очистила опасные зоны!`, 'epic');
    }
  }

  // Hit Boss if any cell of the boss intersects the ability zone
  if (next.boss && zone.some((c) => isBossOccupying(next.boss, c))) {
    const dodgeStrips = abilityId === 'titan_energon_axe' ? 1 : 2;
    const isPiercing = abilityId !== 'titan_energon_axe';
    damageBossInTitanMode(
      next,
      def.bossDamage,
      dodgeStrips,
      def.name,
      abilityId === 'titan_leadership_matrix',
      isPiercing
    );
  } else if (killed === 0 && abilityId !== 'titan_leadership_matrix') {
    pushTitanLog(next, `${def.name} пронёсся по пустому сектору!`, 'titan');
  }

  checkArmyVictory(next);
  if (!next.winner && next.titan.ap <= 0) {
    finishTitanTurnInPlace(next);
  }
  return next;
}

export function endOptimusTitanTurn(state: OptimusTitanState): OptimusTitanState {
  if (state.winner) return state;
  const next = cloneTitanState(state);
  finishTitanTurnInPlace(next);
  return next;
}

function checkArmyVictory(state: OptimusTitanState): void {
  if (state.scenario.kind === 'army' && state.enemies.length === 0 && !state.winner) {
    state.winner = 'titan';
    state.winReason = `Армия «${FACTION_CATALOG[state.scenario.faction].name}» полностью сокрушена Титаном Оптимусом за ${state.turn} ход(а)!`;
    state.lastEvents.push({ type: 'sound', sfx: 'victory' });
    pushTitanLog(state, state.winReason, 'victory');
  }
}

function applyDamageToTitan(state: OptimusTitanState, rawDmg: number, source: string): void {
  if (state.winner || rawDmg <= 0) return;
  const reduced = Math.max(1, Math.round(rawDmg * TITAN_SHIELD_MULTIPLIER));
  state.titan.hp = Math.max(0, state.titan.hp - reduced);
  state.lastEvents.push(
    { type: 'flash', target: 'titan' },
    { type: 'float', pos: getTitanCenter(state.titan.pos), text: `-${reduced}`, color: 'red' }
  );
  pushTitanLog(
    state,
    `${source} нанёс ${reduced} урона Титану (Щит Лидера -35%; HP: ${state.titan.hp}/${state.titan.maxHp}).`,
    'enemy'
  );
  if (state.titan.hp <= 0) {
    state.winner = 'enemy';
    state.winReason = `Даже Титан пал под натиском врага...`;
    state.lastEvents.push(
      { type: 'burst', kind: 'explosion', pos: getTitanCenter(state.titan.pos) },
      { type: 'shake', intensity: 'heavy' },
      { type: 'sound', sfx: 'defeat' }
    );
    pushTitanLog(state, state.winReason, 'enemy');
  }
}

function isOnTitanCardinalLine(pos: Pos, titanTopLeft: Pos): boolean {
  const inRowBand = pos.row >= titanTopLeft.row && pos.row <= titanTopLeft.row + 1;
  const inColBand = pos.col >= titanTopLeft.col && pos.col <= titanTopLeft.col + 1;
  return inRowBand || inColBand;
}

function runTacticalEnemyUnitsTurn(state: OptimusTitanState, maxActors: number): void {
  if (state.winner || state.enemies.length === 0) return;
  const titanPos = state.titan.pos;
  const titanCenter = getTitanCenter(titanPos);

  // Decrement enemy cooldowns first
  for (const e of state.enemies) {
    if ((e.cooldown ?? 0) > 0) e.cooldown = (e.cooldown ?? 1) - 1;
  }

  // Score priority: ranged units in firing range > melee adjacent > high-value flankers
  const prioritized = [...state.enemies].sort((a, b) => {
    const sigA = getEnemySignatureAttack(a);
    const sigB = getEnemySignatureAttack(b);
    const distA = chebyshevToTitan(a.pos, titanPos);
    const distB = chebyshevToTitan(b.pos, titanPos);
    const scoreA =
      (sigA.ranged && distA <= sigA.range && (a.cooldown ?? 0) === 0 ? 50 : 0) +
      (distA <= 1 ? 45 : 0) +
      a.attack * 1.4 -
      distA * 4;
    const scoreB =
      (sigB.ranged && distB <= sigB.range && (b.cooldown ?? 0) === 0 ? 50 : 0) +
      (distB <= 1 ? 45 : 0) +
      b.attack * 1.4 -
      distB * 4;
    return scoreB - scoreA;
  });

  // Track quadrant occupancy around Optimus so units spread & surround rather than clumping
  const quadrantCounts = [0, 0, 0, 0]; // top, bottom, left, right
  const getQuad = (p: Pos) => {
    const dr = p.row - titanCenter.row;
    const dc = p.col - titanCenter.col;
    if (Math.abs(dr) >= Math.abs(dc)) return dr < 0 ? 0 : 1;
    return dc < 0 ? 2 : 3;
  };
  for (const e of state.enemies) {
    quadrantCounts[getQuad(e.pos)] += 1;
  }

  for (const enemy of prioritized.slice(0, maxActors)) {
    if (state.winner) break;
    const sig = getEnemySignatureAttack(enemy);
    const dist = chebyshevToTitan(enemy.pos, titanPos);

    // 1. Ranged signature strike if off cooldown & in range
    if (sig.ranged && dist >= 2 && dist <= sig.range && (enemy.cooldown ?? 0) === 0) {
      enemy.cooldown = 2;
      state.lastEvents.push(
        { type: 'beam', kind: sig.beam, from: enemy.pos, to: titanCenter },
        { type: 'burst', kind: 'hit', pos: titanCenter },
        { type: 'sound', sfx: sig.sfx, cue: sig.cue, unitId: enemy.unitId }
      );
      applyDamageToTitan(state, Math.round(enemy.attack * 1.15), sig.abilityLabel);
      // Step off Optimus's Ion Cannon line after firing!
      if (!state.winner && isOnTitanCardinalLine(enemy.pos, titanPos)) {
        moveEnemyTactically(state, enemy, true, quadrantCounts, getQuad);
      }
      continue;
    }

    // 2. Melee strike if adjacent
    if (dist <= 1) {
      state.lastEvents.push(
        { type: 'burst', kind: 'hit', pos: titanCenter },
        { type: 'sound', sfx: sig.sfx, cue: sig.cue, unitId: enemy.unitId }
      );
      applyDamageToTitan(state, enemy.attack, sig.abilityLabel);
      continue;
    }

    // 3. Tactical flank / evade line advance (up to 2 steps for fast pieces)
    const steps = enemy.pieceType === 'pawn' ? 1 : 2;
    for (let s = 0; s < steps; s++) {
      moveEnemyTactically(state, enemy, sig.ranged, quadrantCounts, getQuad);
    }

    // If melee unit reached adjacency after advancing, strike!
    const afterDist = chebyshevToTitan(enemy.pos, titanPos);
    if (!state.winner && afterDist <= 1) {
      state.lastEvents.push(
        { type: 'burst', kind: 'hit', pos: titanCenter },
        { type: 'sound', sfx: sig.sfx, cue: sig.cue, unitId: enemy.unitId }
      );
      applyDamageToTitan(state, enemy.attack, sig.abilityLabel);
    }
  }
}

function moveEnemyTactically(
  state: OptimusTitanState,
  enemy: TitanEnemyUnit,
  preferRanged: boolean,
  quadrantCounts: number[],
  getQuad: (p: Pos) => number
): void {
  const titanPos = state.titan.pos;
  const oldQuad = getQuad(enemy.pos);
  let bestPos: Pos | null = null;
  let bestScore = -Infinity;

  for (let dr = -1; dr <= 1; dr++) {
    for (let dc = -1; dc <= 1; dc++) {
      if (dr === 0 && dc === 0) continue;
      const cand = { row: enemy.pos.row + dr, col: enemy.pos.col + dc };
      if (!inTitanBounds(cand)) continue;
      if (isTitanAt(titanPos, cand) || isBossOccupying(state.boss, cand)) continue;
      if (state.enemies.some((o) => o.id !== enemy.id && sameCell(o.pos, cand))) continue;
      if (state.obstacles.some((o) => sameCell(o.pos, cand))) continue;

      const dist = chebyshevToTitan(cand, titanPos);
      const onLine = isOnTitanCardinalLine(cand, titanPos);
      const quad = getQuad(cand);
      const desiredDist = preferRanged ? 3 : 1;

      let score = -Math.abs(dist - desiredDist) * 14;
      if (onLine) score -= 22; // Dodge Optimus's Ion Cannon line!
      score -= quadrantCounts[quad] * 5; // Spread around Optimus's 4 flanks!
      // Slight preference to not clump directly next to another ally (avoid single 3×2 Axe wipe)
      const nearbyAllies = state.enemies.filter(
        (o) => o.id !== enemy.id && Math.max(Math.abs(o.pos.row - cand.row), Math.abs(o.pos.col - cand.col)) <= 1
      ).length;
      score -= nearbyAllies * 6;

      if (score > bestScore) {
        bestScore = score;
        bestPos = cand;
      }
    }
  }

  if (bestPos) {
    quadrantCounts[oldQuad] = Math.max(0, quadrantCounts[oldQuad] - 1);
    enemy.pos = bestPos;
    quadrantCounts[getQuad(bestPos)] += 1;
  }
}

function seedTitanBossTelegraph(state: OptimusTitanState): void {
  const boss = state.boss;
  if (!boss) return;
  const nightmare = boss.difficulty === 'nightmare';
  const mult = nightmare ? 1.18 : 1;
  const titanCells = getTitanCells(state.titan.pos);
  const anchor = titanCells[Math.floor(nextTitanRand(state) * titanCells.length)];
  const cycle = state.bossCycle;
  state.bossCycle += 1;

  const pushUnique = (arr: Pos[], p: Pos) => {
    if (inTitanBounds(p) && !isBossOccupying(boss, p) && !arr.some((x) => sameCell(x, p))) {
      arr.push(p);
    }
  };

  const cells: Pos[] = [];
  let label = `Удар ${boss.name}`;
  let dmg = Math.round((boss.phase === 2 ? 32 : 24) * mult);
  let kind: TitanTelegraph['kind'] = 'eye_dash';

  switch (boss.id) {
    case 'eye_of_cthulhu': {
      kind = 'eye_dash';
      // Straight high-speed charge column + cross row in Phase 2
      for (let r = 0; r < TITAN_BOARD_SIZE; r++) pushUnique(cells, { row: r, col: anchor.col });
      if (boss.phase === 2) {
        for (let c = 0; c < TITAN_BOARD_SIZE; c++) pushUnique(cells, { row: anchor.row, col: c });
      }
      dmg = Math.round((boss.phase === 2 ? 34 : 26) * mult);
      label = boss.phase === 2 ? `Перекрёстный рывок Ктулху (${dmg} ур.)` : `Рывок Глаза Ктулху (${dmg} ур.)`;
      break;
    }

    case 'wall_of_flesh': {
      kind = 'wall_laser';
      for (let r = Math.min(7, boss.pos.row + 1); r <= Math.min(7, boss.pos.row + 3); r++) {
        for (let c = 0; c < TITAN_BOARD_SIZE; c++) {
          if ((r + c + cycle) % 2 === 0 || c === anchor.col) {
            pushUnique(cells, { row: r, col: c });
          }
        }
      }
      dmg = Math.round((boss.phase === 2 ? 32 : 25) * mult);
      label = `Лазерный шквал Стены (${dmg} ур.)`;
      break;
    }

    case 'sans': {
      kind = 'gaster';
      // Gaster Blasters: full row + full column crossing Optimus!
      for (let c = 0; c < TITAN_BOARD_SIZE; c++) pushUnique(cells, { row: anchor.row, col: c });
      for (let r = 0; r < TITAN_BOARD_SIZE; r++) pushUnique(cells, { row: r, col: anchor.col });
      dmg = Math.round((boss.phase === 2 ? 36 : 28) * mult);
      label = `Гастер-бластеры Санса (${dmg} ур.)`;
      break;
    }

    case 'sidious': {
      kind = 'sidious_lightning';
      // Chain Force Lightning cross/diagonal around Optimus
      for (let dr = -1; dr <= 1; dr++) {
        for (let dc = -1; dc <= 1; dc++) {
          if (Math.abs(dr) + Math.abs(dc) <= 2) {
            pushUnique(cells, { row: anchor.row + dr, col: anchor.col + dc });
          }
        }
      }
      dmg = Math.round((boss.phase === 2 ? 34 : 26) * mult);
      label = `Цепная молния Силы (${dmg} ур.)`;
      break;
    }

    case 'thanos': {
      const stone = cycle % 3;
      if (stone === 0) {
        kind = 'thanos_power';
        for (let dr = -1; dr <= 1; dr++) {
          for (let dc = -1; dc <= 1; dc++) {
            pushUnique(cells, { row: anchor.row + dr, col: anchor.col + dc });
          }
        }
        dmg = Math.round((boss.phase === 2 ? 38 : 28) * mult);
        label = `Камень Силы (${dmg} ур.)`;
      } else if (stone === 1) {
        kind = 'thanos_space';
        for (let r = 0; r < TITAN_BOARD_SIZE; r++) {
          pushUnique(cells, { row: r, col: state.titan.pos.col });
          pushUnique(cells, { row: r, col: state.titan.pos.col + 1 });
        }
        dmg = Math.round((boss.phase === 2 ? 32 : 24) * mult);
        label = `Камень Пространства (${dmg} ур.)`;
      } else {
        kind = 'thanos_reality';
        for (let c = Math.max(0, anchor.col - 2); c <= Math.min(7, anchor.col + 2); c++) {
          pushUnique(cells, { row: anchor.row, col: c });
        }
        dmg = Math.round((boss.phase === 2 ? 34 : 26) * mult);
        label = `Камень Реальности (${dmg} ур.)`;
      }
      break;
    }

    case 'megatron': {
      kind = 'megatron_fusion';
      // 2x3 Fusion Cannon barrage aimed at Optimus
      for (let r = Math.max(0, state.titan.pos.row); r <= Math.min(7, state.titan.pos.row + 1); r++) {
        for (let c = Math.max(0, state.titan.pos.col - 1); c <= Math.min(7, state.titan.pos.col + 1); c++) {
          pushUnique(cells, { row: r, col: c });
        }
      }
      dmg = Math.round((boss.phase === 2 ? 36 : 28) * mult);
      label = `Термоядерная пушка (${dmg} ур.)`;
      break;
    }

    case 'king_kong': {
      kind = boss.phase === 2 && cycle % 2 === 1 ? 'kong_axe' : 'kong_leap';
      for (let dr = -1; dr <= 1; dr++) {
        for (let dc = -1; dc <= 1; dc++) {
          pushUnique(cells, { row: anchor.row + dr, col: anchor.col + dc });
        }
      }
      dmg = Math.round((boss.phase === 2 ? 40 : 30) * mult);
      label = kind === 'kong_axe' ? `Боевой топор Конга (${dmg} ур.)` : `Прыжок Титана Конга (${dmg} ур.)`;
      break;
    }

    case 'godzilla': {
      if (boss.phase === 2 && cycle % 2 === 1) {
        kind = 'godzilla_pulse';
        const bc = getBossCenter(boss);
        for (let r = Math.max(0, Math.floor(bc.row) - 2); r <= Math.min(7, Math.ceil(bc.row) + 2); r++) {
          for (let c = Math.max(0, Math.floor(bc.col) - 2); c <= Math.min(7, Math.ceil(bc.col) + 2); c++) {
            pushUnique(cells, { row: r, col: c });
          }
        }
        dmg = Math.round(42 * mult);
        label = `Термоядерный импульс (${dmg} ур.)`;
      } else {
        kind = 'godzilla_breath';
        const c0 = Math.max(0, Math.min(6, state.titan.pos.col));
        for (let r = boss.pos.row + boss.height; r < TITAN_BOARD_SIZE; r++) {
          pushUnique(cells, { row: r, col: c0 });
          pushUnique(cells, { row: r, col: c0 + 1 });
        }
        dmg = Math.round((boss.phase === 2 ? 38 : 30) * mult);
        label = `Атомное дыхание (${dmg} ур.)`;
      }
      break;
    }

    case 'titan_cameraman': {
      if (cycle % 2 === 0) {
        kind = 'cameraman_core';
        for (let r = boss.pos.row + boss.height; r < TITAN_BOARD_SIZE; r++) {
          pushUnique(cells, { row: r, col: anchor.col });
        }
        for (let c = Math.max(0, anchor.col - 1); c <= Math.min(7, anchor.col + 1); c++) {
          pushUnique(cells, { row: anchor.row, col: c });
        }
        dmg = Math.round((boss.phase === 2 ? 36 : 28) * mult);
        label = `Луч из ядра Титана (${dmg} ур.)`;
      } else {
        kind = 'cameraman_hammer';
        for (let dr = -1; dr <= 1; dr++) {
          for (let dc = -1; dc <= 1; dc++) {
            pushUnique(cells, { row: anchor.row + dr, col: anchor.col + dc });
          }
        }
        dmg = Math.round((boss.phase === 2 ? 38 : 30) * mult);
        label = `Удар Титан-молота (${dmg} ур.)`;
      }
      break;
    }
  }

  state.telegraphs = [
    {
      id: `ttele-${state.turn}-${cycle}`,
      cells,
      damage: dmg,
      label,
      kind,
    },
  ];
}

function resolveBossTelegraphVisuals(state: OptimusTitanState, boss: BossState, tg: TitanTelegraph): void {
  const bossCenter = getBossCenter(boss);
  const targetCenter =
    tg.cells.length > 0 ? tg.cells[Math.floor(tg.cells.length / 2)] : getTitanCenter(state.titan.pos);

  switch (tg.kind) {
    case 'eye_dash':
      state.lastEvents.push(
        { type: 'beam', kind: 'eye_dash', from: bossCenter, to: targetCenter, width: 2 },
        { type: 'sound', sfx: 'bossRoar', cue: 'boss_eye', bossId: 'eye_of_cthulhu' }
      );
      break;
    case 'wall_laser':
      state.lastEvents.push(
        { type: 'beam', kind: 'wall_laser', from: bossCenter, to: targetCenter, width: 2 },
        { type: 'sound', sfx: 'bossLaser', cue: 'boss_wall', bossId: 'wall_of_flesh' }
      );
      for (const c of tg.cells.slice(0, 3)) addHazardTile(state, c, 'lava', 2, 14);
      break;
    case 'gaster':
      state.lastEvents.push(
        { type: 'beam', kind: 'gaster', from: bossCenter, to: targetCenter, width: 2.2 },
        { type: 'sound', sfx: 'bossLaser', cue: 'boss_sans', bossId: 'sans' }
      );
      break;
    case 'sidious_lightning':
      state.lastEvents.push(
        { type: 'beam', kind: 'force_lightning', from: bossCenter, to: targetCenter, width: 2 },
        { type: 'sound', sfx: 'bossLaser', cue: 'boss_sidious', bossId: 'sidious' }
      );
      for (const c of tg.cells.slice(0, 3)) addHazardTile(state, c, 'electric', 2, 12);
      break;
    case 'thanos_power':
    case 'thanos_space':
    case 'thanos_reality':
      state.lastEvents.push(
        { type: 'burst', kind: tg.kind === 'thanos_reality' ? 'reality_warp' : 'explosion', pos: targetCenter },
        { type: 'sound', sfx: 'explosion', cue: 'boss_thanos_snap', bossId: 'thanos' }
      );
      if (tg.kind === 'thanos_reality') {
        const freeCell = tg.cells.find((c) => isCellFreeForSpawn(state, c));
        if (freeCell && state.obstacles.length < 4) {
          state.obstacles.push({ id: `debris-${state.turn}`, pos: freeCell, kind: 'debris' });
        }
      }
      break;
    case 'megatron_fusion':
      state.lastEvents.push(
        { type: 'beam', kind: 'fusion_cannon', from: bossCenter, to: targetCenter, width: 2.4 },
        { type: 'burst', kind: 'emp_pulse', pos: targetCenter },
        { type: 'sound', sfx: 'bossLaser', cue: 'boss_megatron', bossId: 'megatron' }
      );
      for (const c of tg.cells.slice(0, 2)) addHazardTile(state, c, 'emp', 2, 12);
      break;
    case 'kong_leap':
    case 'kong_axe':
      state.lastEvents.push(
        { type: 'burst', kind: 'gamma_smash', pos: targetCenter },
        { type: 'shake', intensity: 'medium' },
        { type: 'sound', sfx: 'bossRoar', cue: 'boss_kong', bossId: 'king_kong' }
      );
      if (state.obstacles.length < 3) {
        const bPos = findSpawnNear(state, [
          { row: Math.min(7, boss.pos.row + 2), col: boss.pos.col },
          { row: Math.min(7, boss.pos.row + 2), col: boss.pos.col + 1 },
        ]);
        if (bPos) state.obstacles.push({ id: `boulder-${state.turn}`, pos: bPos, kind: 'boulder' });
      }
      break;
    case 'godzilla_breath':
      state.lastEvents.push(
        { type: 'beam', kind: 'atomic_breath', from: bossCenter, to: targetCenter, width: 2.6 },
        { type: 'sound', sfx: 'bossLaser', cue: 'boss_godzilla', bossId: 'godzilla' }
      );
      for (const c of tg.cells.slice(0, 4)) addHazardTile(state, c, 'radiation', 2, 14);
      break;
    case 'godzilla_pulse':
      state.lastEvents.push(
        { type: 'burst', kind: 'thermonuclear', pos: bossCenter },
        { type: 'shake', intensity: 'heavy' },
        { type: 'sound', sfx: 'bossRoar', cue: 'boss_godzilla', bossId: 'godzilla' }
      );
      break;
    case 'cameraman_core':
      state.lastEvents.push(
        { type: 'beam', kind: 'core_beam', from: bossCenter, to: targetCenter, width: 2.4 },
        { type: 'burst', kind: 'lens_flash', pos: targetCenter },
        { type: 'sound', sfx: 'bossLaser', cue: 'boss_titan_cameraman', bossId: 'titan_cameraman' }
      );
      for (const c of tg.cells.slice(0, 3)) addHazardTile(state, c, 'scorch', 2, 12);
      break;
    case 'cameraman_hammer':
      state.lastEvents.push(
        { type: 'burst', kind: 'cull_impact', pos: targetCenter },
        { type: 'shake', intensity: 'medium' },
        { type: 'sound', sfx: 'explosion', cue: 'boss_titan_cameraman', bossId: 'titan_cameraman' }
      );
      break;
  }
}

function finishTitanTurnInPlace(state: OptimusTitanState): void {
  if (state.winner) return;

  // Tick active hazards first
  state.hazards = state.hazards
    .map((h) => ({ ...h, turnsLeft: h.turnsLeft - 1 }))
    .filter((h) => h.turnsLeft > 0);

  if (state.scenario.kind === 'army') {
    runTacticalEnemyUnitsTurn(state, 4);
  } else if (state.boss) {
    const boss = state.boss;

    // Canonical boss allies act first (up to 2)
    if (state.enemies.length > 0 && !state.winner) {
      runTacticalEnemyUnitsTurn(state, 2);
    }

    if ((boss.stunnedTurns ?? 0) > 0) {
      boss.stunnedTurns = Math.max(0, (boss.stunnedTurns ?? 1) - 1);
      state.telegraphs = [];
      pushTitanLog(state, `${boss.name} оглушён и пропускает ход!`, 'titan');
    } else if (!state.winner) {
      // Thanos Snap countdown check
      if (boss.id === 'thanos' && (boss.snapTurnsLeft ?? 0) > 0) {
        boss.snapTurnsLeft = (boss.snapTurnsLeft ?? 1) - 1;
        if (boss.snapTurnsLeft <= 0) {
          boss.snapDamageTaken = 0;
          boss.snapState = 'fired';
          state.lastEvents.push(
            { type: 'burst', kind: 'infinity_snap', pos: getBossCenter(boss) },
            { type: 'shake', intensity: 'heavy' },
            { type: 'float', pos: getBossCenter(boss), text: 'ЩЕЛЧОК!', color: 'violet' },
            { type: 'sound', sfx: 'explosion', cue: 'boss_thanos_snap', bossId: 'thanos' }
          );
          applyDamageToTitan(state, 120, 'Щелчок Таноса');
        } else {
          pushTitanLog(
            state,
            `⚠️ Щелчок Таноса сработает через ${boss.snapTurnsLeft} ход! Урон для срыва: ${boss.snapDamageTaken ?? 0}/${TITAN_SNAP_INTERRUPT_THRESHOLD}.`,
            'epic'
          );
        }
      }

      // Resolve telegraphs against Optimus Prime (1x per telegraph!)
      for (const tg of state.telegraphs) {
        if (state.winner) break;
        resolveBossTelegraphVisuals(state, boss, tg);
        const hitTitan = tg.cells.some((c) => isTitanAt(state.titan.pos, c));
        if (hitTitan) {
          state.lastEffectCells = tg.cells;
          state.lastEffectKind = 'boss_attack';
          applyDamageToTitan(state, tg.damage, tg.label);
          if (boss.id === 'eye_of_cthulhu' && boss.hp > 0) {
            const vamp = Math.min(boss.maxHp - boss.hp, 18);
            boss.hp += vamp;
            if (vamp > 0) {
              state.lastEvents.push({
                type: 'float',
                pos: getBossCenter(boss),
                text: `+${vamp} HP`,
                color: 'lime',
              });
            }
          }
        }
      }
      state.telegraphs = [];

      // Periodic boss shield / summon maintenance
      if (!state.winner && state.turn % 3 === 0) {
        if (boss.id === 'megatron') {
          boss.cyberShieldTurns = 2;
        } else if (boss.id === 'sidious' && state.enemies.length < 3) {
          spawnCanonicalBossAlly(state, 'sw_stormtrooper', [{ row: 2, col: 1 }, { row: 2, col: 6 }]);
        } else if (boss.id === 'godzilla' && boss.difficulty === 'nightmare') {
          boss.alphaScalesActive = true;
        }
      }

      // Safe boss movement rules — NEVER overlaps Optimus's 2×2 body!
      if (!state.winner) {
        if (boss.id === 'wall_of_flesh') {
          boss.turnsUntilAdvance = Math.max(0, boss.turnsUntilAdvance - 1);
          if (boss.turnsUntilAdvance <= 0) {
            const nextRow = boss.pos.row + 1;
            const wouldOverlapTitan =
              nextRow >= state.titan.pos.row && nextRow <= state.titan.pos.row + 1;
            if (wouldOverlapTitan) {
              if (state.titan.pos.row + 1 <= TITAN_BOARD_SIZE - 2) {
                state.titan.pos = { row: state.titan.pos.row + 1, col: state.titan.pos.col };
                boss.pos = { row: nextRow, col: 0 };
              }
              applyDamageToTitan(state, 24, 'Натиск Стены Плоти');
            } else if (nextRow < TITAN_BOARD_SIZE - 2) {
              boss.pos = { row: nextRow, col: 0 };
            }
            boss.turnsUntilAdvance = boss.difficulty === 'nightmare' && boss.phase === 2 ? 1 : 2;
          }
        } else if (boss.id === 'sans' || boss.id === 'sidious') {
          boss.pos = findSafeSansCellForTitan(state);
        } else if (boss.width === 2 && boss.height === 2) {
          const candidates: Pos[] = [];
          for (let r = 0; r <= 3; r++) {
            for (let c = 0; c <= TITAN_BOARD_SIZE - 2; c++) {
              const cand = { row: r, col: c };
              if (!rectsOverlap(cand, 2, 2, state.titan.pos, 2, 2)) {
                candidates.push(cand);
              }
            }
          }
          if (candidates.length > 0 && (boss.id === 'king_kong' || boss.id === 'titan_cameraman' || nextTitanRand(state) < 0.55)) {
            boss.pos = candidates[Math.floor(nextTitanRand(state) * candidates.length)];
          }
        }
        seedTitanBossTelegraph(state);
      }
    }
  }

  if (state.winner) return;

  // Start next Optimus Prime turn: +1 turn, restore 3 AP, tick CDs, Leader regen +20 HP, reset killsThisTurn
  state.turn += 1;
  state.killsThisTurn = 0;
  state.titan.ap = state.titan.maxAp;
  const healed = Math.min(state.titan.maxHp - state.titan.hp, TITAN_REGEN_PER_TURN);
  state.titan.hp += healed;
  for (const k of Object.keys(state.titan.cooldowns) as TitanAbilityId[]) {
    if (state.titan.cooldowns[k] > 0) {
      state.titan.cooldowns[k] -= 1;
    }
  }
  if (healed > 0) {
    state.lastEvents.push({
      type: 'float',
      pos: getTitanCenter(state.titan.pos),
      text: `+${healed} HP`,
      color: 'lime',
    });
    pushTitanLog(state, `Лидер Автоботов восстановил +${healed} HP (${state.titan.hp}/${state.titan.maxHp}).`, 'titan');
  }
}

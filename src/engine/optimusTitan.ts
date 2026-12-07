import { BOSS_CATALOG } from './characters';
import { createInitialBoss } from './bosses';
import { FACTION_CATALOG, createUnitPiece, resolvePieceUnitId } from './factions';
import { BossDifficulty, BossId, BossState, FactionId, Piece, PieceType, Pos, UnitId } from './types';

export const TITAN_BOARD_SIZE = 8;
export const TITAN_MAX_HP = 500;
export const TITAN_MAX_AP = 3;
export const TITAN_REGEN_PER_TURN = 20;
export const TITAN_SHIELD_MULTIPLIER = 0.65; // -35% incoming damage
export const TITAN_ROBLOX_OVERRIDE_KILLS = 10;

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
    shortDesc: '1 ОД • КД 0: удар по зоне 3×2 рядом с Титаном — сносит фигуры/преграды и бьёт 65 ур. боссу!',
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
    shortDesc: '2 ОД • КД 3: ульта по половине доски — сметает строй, срывает все телеграфы/щиты, оглушает и бьёт 95 ур.!',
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
}

export interface TitanObstacle {
  id: string;
  pos: Pos;
  kind: 'boulder' | 'debris';
}

export interface TitanTelegraph {
  id: string;
  cells: Pos[];
  damage: number;
  label: string;
}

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
  rngState: number;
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
    telegraphs: s.telegraphs.map((t) => ({ ...t, cells: t.cells.map((c) => ({ ...c })) })),
    log: [...s.log],
    lastEffectCells: s.lastEffectCells.map((c) => ({ ...c })),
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
          attack: Math.max(8, Math.round(backPiece.attack * 0.6)),
        },
        {
          id: pawnPiece.id,
          unitId: resolvePieceUnitId(pawnPiece),
          pieceType: pawnPiece.type,
          pos: { row: 1, col: c },
          hp: pawnPiece.hp,
          maxHp: pawnPiece.maxHp,
          attack: Math.max(6, Math.round(pawnPiece.attack * 0.5)),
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
    } else if (boss.id === 'sans') {
      boss.pos = { row: 1, col: 3 };
    } else {
      boss.pos = { row: 1, col: 3 };
    }
    state.boss = boss;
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
      // Straight or diagonal stride up to 2 cells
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
      // Sweep 3 cols × 2 rows above or below Optimus!
      const startC = Math.max(0, Math.min(TITAN_BOARD_SIZE - 3, tc - 1 + (dc > 0 ? 1 : 0)));
      const startR = dr < 0 ? Math.max(0, tr - 2) : Math.min(TITAN_BOARD_SIZE - 2, tr + 2);
      for (let r = startR; r < startR + 2; r++) {
        for (let c = startC; c < startC + 3; c++) {
          const p = { row: r, col: c };
          if (inTitanBounds(p) && !isTitanAt(state.titan.pos, p)) cells.push(p);
        }
      }
    } else {
      // Sweep 2 cols × 3 rows left or right of Optimus!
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
    // Full-board piercing blast along chosen column or row (or diagonal) from Optimus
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
      // Wide 2-column vertical cannon beam from Optimus's 2×2 barrel
      for (let r = stepR < 0 ? tr - 1 : tr + 2; r >= 0 && r < TITAN_BOARD_SIZE; r += stepR) {
        pushUnique({ row: r, col: tc });
        pushUnique({ row: r, col: tc + 1 });
      }
    } else if (stepC !== 0 && stepR === 0) {
      // Wide 2-row horizontal cannon beam
      for (let c = stepC < 0 ? tc - 1 : tc + 2; c >= 0 && c < TITAN_BOARD_SIZE; c += stepC) {
        pushUnique({ row: tr, col: c });
        pushUnique({ row: tr + 1, col: c });
      }
    } else {
      // Piercing diagonal beam from nearest corner of Optimus
      const startR = stepR < 0 ? tr : tr + 1;
      const startC = stepC < 0 ? tc : tc + 1;
      for (let step = 1; step < TITAN_BOARD_SIZE; step++) {
        pushUnique({ row: startR + stepR * step, col: startC + stepC * step });
      }
    }
    return cells;
  }

  if (abilityId === 'titan_leadership_matrix') {
    // Sweeps an ENTIRE half of the board (rows 0..3 OR rows 4..7)!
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
      if (!isTitanAt(state.titan.pos, p) && !(state.boss && sameCell(state.boss.pos, p))) {
        candidates.push(p);
      }
    }
  }
  if (candidates.length === 0) return { row: 0, col: 0 };
  const idx = Math.floor(nextTitanRand(state) * candidates.length);
  return candidates[idx];
}

function damageBossInTitanMode(
  state: OptimusTitanState,
  dmg: number,
  dodgeStrips: number,
  sourceLabel: string,
  stunBoss = false
): void {
  const boss = state.boss;
  if (!boss || state.winner) return;

  if (boss.id === 'sans') {
    let remainingHits = Math.max(1, dodgeStrips);
    while (remainingHits > 0 && !state.winner) {
      remainingHits -= 1;
      if (boss.dodgeCharges > 0) {
        boss.dodgeCharges -= 1;
        boss.pos = findSafeSansCellForTitan(state);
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
        pushTitanLog(state, state.winReason, 'victory');
        return;
      }
    }
    return;
  }

  // Optimus Titan attacks always pierce Cyber-Shield & Alpha Scales!
  boss.cyberShieldTurns = 0;
  boss.alphaScalesActive = false;
  boss.hp = Math.max(0, boss.hp - dmg);
  state.totalDamageDealt += dmg;

  if (stunBoss && boss.hp > 0) {
    boss.stunnedTurns = 1;
    state.telegraphs = [];
  }

  const ratio = boss.difficulty === 'nightmare' ? 0.6 : 0.5;
  if (boss.phase === 1 && boss.hp > 0 && boss.hp <= Math.floor(boss.maxHp * ratio)) {
    boss.phase = 2;
    pushTitanLog(state, `${boss.name} переходит в ФАЗУ 2 в отчаянной попытке остановить Титана!`, 'enemy');
  }

  pushTitanLog(state, `${sourceLabel} наносит ${dmg} пробивного урона боссу ${boss.name} (${boss.hp}/${boss.maxHp} HP)!`, 'titan');

  if (boss.hp <= 0) {
    recordKill(state, 1);
    state.winner = 'titan';
    state.winReason = `Титан Оптимус Прайм сокрушил босса «${boss.name}» за ${state.turn} ход(а)!`;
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

  // Stomp any enemy army pieces & obstacles under the 2x2 footprint!
  const beforeEnemies = next.enemies.length;
  next.enemies = next.enemies.filter((e) => !footprint.some((c) => sameCell(c, e.pos)));
  const stomped = beforeEnemies - next.enemies.length;
  next.obstacles = next.obstacles.filter((o) => !footprint.some((c) => sameCell(c, o.pos)));

  if (stomped > 0) {
    recordKill(next, stomped);
    next.totalDamageDealt += stomped * 45;
    pushTitanLog(next, `ТОПОТ ТИТАНА! Оптимус раздавил ${stomped} вражеских фигур на пути!`, 'titan');
  } else {
    pushTitanLog(next, `Оптимус Прайм занял позицию (${newTopLeft.row + 1}, ${newTopLeft.col + 1}).`, 'titan');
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

  // Annihilate enemy pieces & obstacles in zone
  const beforeEnemies = next.enemies.length;
  next.enemies = next.enemies.filter((e) => !zone.some((c) => sameCell(c, e.pos)));
  const killed = beforeEnemies - next.enemies.length;
  next.obstacles = next.obstacles.filter((o) => !zone.some((c) => sameCell(c, o.pos)));
  if (killed > 0) {
    recordKill(next, killed);
    next.totalDamageDealt += killed * 50;
    pushTitanLog(next, `${def.name}: уничтожено ${killed} вражеских фигур!`, 'titan');
  }

  // Matrix of Leadership strips ALL telegraphs regardless of boss hitbox position!
  if (abilityId === 'titan_leadership_matrix' && next.telegraphs.length > 0) {
    next.telegraphs = [];
    pushTitanLog(next, `Матрица Лидерства полностью СОРВАЛА все красные телеграфы врага!`, 'epic');
  }

  // Hit Boss if any cell of the boss intersects the ability zone
  if (next.boss && zone.some((c) => isBossOccupying(next.boss, c))) {
    const dodgeStrips =
      abilityId === 'titan_energon_axe' ? 1 : 2;
    damageBossInTitanMode(
      next,
      def.bossDamage,
      dodgeStrips,
      def.name,
      abilityId === 'titan_leadership_matrix'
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
    pushTitanLog(state, state.winReason, 'victory');
  }
}

function applyDamageToTitan(state: OptimusTitanState, rawDmg: number, source: string): void {
  if (state.winner || rawDmg <= 0) return;
  const reduced = Math.max(1, Math.round(rawDmg * TITAN_SHIELD_MULTIPLIER));
  state.titan.hp = Math.max(0, state.titan.hp - reduced);
  pushTitanLog(
    state,
    `${source} нанёс ${reduced} урона Титану (Щит Лидера -35%; HP: ${state.titan.hp}/${state.titan.maxHp}).`,
    'enemy'
  );
  if (state.titan.hp <= 0) {
    state.winner = 'enemy';
    state.winReason = `Даже Титан пал под натиском врага...`;
    pushTitanLog(state, state.winReason, 'enemy');
  }
}

function seedTitanBossTelegraph(state: OptimusTitanState): void {
  const boss = state.boss;
  if (!boss) return;
  const nightmare = boss.difficulty === 'nightmare';
  const mult = nightmare ? 1.15 : 1;
  const titanCells = getTitanCells(state.titan.pos);
  const targetCell = titanCells[Math.floor(nextTitanRand(state) * titanCells.length)];
  const cells: Pos[] = [];
  for (let r = Math.max(0, targetCell.row - 1); r <= Math.min(7, targetCell.row + 1); r++) {
    for (let c = Math.max(0, targetCell.col - 1); c <= Math.min(7, targetCell.col + 1); c++) {
      const p = { row: r, col: c };
      if (!isBossOccupying(boss, p)) cells.push(p);
    }
  }
  const dmg = Math.round((boss.phase === 2 ? 28 : 22) * mult);
  state.telegraphs = [
    {
      id: `ttele-${state.turn}`,
      cells: cells.slice(0, 6),
      damage: dmg,
      label: `Удар ${boss.name} (${dmg} ур.)`,
    },
  ];
}

function finishTitanTurnInPlace(state: OptimusTitanState): void {
  if (state.winner) return;

  if (state.scenario.kind === 'army') {
    // Up to 2 living enemy units advance or attack Optimus Prime
    const sorted = [...state.enemies].sort((a, b) => {
      const da = Math.abs(a.pos.row - state.titan.pos.row) + Math.abs(a.pos.col - state.titan.pos.col);
      const db = Math.abs(b.pos.row - state.titan.pos.row) + Math.abs(b.pos.col - state.titan.pos.col);
      return da - db;
    });
    for (const enemy of sorted.slice(0, 2)) {
      if (state.winner) break;
      const dist = Math.min(
        ...getTitanCells(state.titan.pos).map((tc) =>
          Math.max(Math.abs(tc.row - enemy.pos.row), Math.abs(tc.col - enemy.pos.col))
        )
      );
      if (dist <= 1) {
        applyDamageToTitan(state, enemy.attack, `Атака врага`);
      } else {
        const dr = Math.sign(state.titan.pos.row - enemy.pos.row);
        const dc = Math.sign(state.titan.pos.col - enemy.pos.col);
        const dest = { row: enemy.pos.row + dr, col: enemy.pos.col + dc };
        const occupied =
          isTitanAt(state.titan.pos, dest) ||
          state.enemies.some((o) => o.id !== enemy.id && sameCell(o.pos, dest));
        if (inTitanBounds(dest) && !occupied) {
          enemy.pos = dest;
        }
      }
    }
  } else if (state.boss) {
    const boss = state.boss;
    if ((boss.stunnedTurns ?? 0) > 0) {
      boss.stunnedTurns = Math.max(0, (boss.stunnedTurns ?? 1) - 1);
      state.telegraphs = [];
      pushTitanLog(state, `${boss.name} оглушён Матрицей Лидерства и пропускает ход!`, 'titan');
    } else {
      // Resolve telegraphs against Optimus Prime
      for (const tg of state.telegraphs) {
        if (state.winner) break;
        const hitTitan = tg.cells.some((c) => isTitanAt(state.titan.pos, c));
        if (hitTitan) {
          state.lastEffectCells = tg.cells;
          state.lastEffectKind = 'boss_attack';
          applyDamageToTitan(state, tg.damage, boss.name);
        }
      }
      state.telegraphs = [];

      // Safe boss movement rules — NEVER overlaps Optimus's 2×2 body!
      if (!state.winner) {
        if (boss.id === 'wall_of_flesh') {
          boss.turnsUntilAdvance = Math.max(0, boss.turnsUntilAdvance - 1);
          if (boss.turnsUntilAdvance <= 0) {
            const nextRow = boss.pos.row + 1;
            const wouldOverlapTitan =
              nextRow >= state.titan.pos.row && nextRow <= state.titan.pos.row + 1;
            if (wouldOverlapTitan) {
              // Push Optimus 1 row down if space permits, otherwise slam and stay 1 row above!
              if (state.titan.pos.row + 1 <= TITAN_BOARD_SIZE - 2) {
                state.titan.pos = { row: state.titan.pos.row + 1, col: state.titan.pos.col };
                boss.pos = { row: nextRow, col: 0 };
              }
              applyDamageToTitan(state, 20, 'Натиск Стены Плоти');
            } else if (nextRow < TITAN_BOARD_SIZE - 2) {
              boss.pos = { row: nextRow, col: 0 };
            }
            boss.turnsUntilAdvance = boss.difficulty === 'nightmare' && boss.phase === 2 ? 1 : 2;
          }
        } else if (boss.id === 'sans' || boss.id === 'sidious') {
          boss.pos = findSafeSansCellForTitan(state);
        } else if (boss.width === 2 && boss.height === 2) {
          // 2x2 bosses (King Kong, Titan Cameraman, Godzilla, Thanos, Megatron, Eye) shift safely without overlapping Optimus
          const candidates: Pos[] = [];
          for (let r = 0; r <= 3; r++) {
            for (let c = 0; c <= TITAN_BOARD_SIZE - 2; c++) {
              const cand = { row: r, col: c };
              if (!rectsOverlap(cand, 2, 2, state.titan.pos, 2, 2)) {
                candidates.push(cand);
              }
            }
          }
          if (candidates.length > 0 && (boss.id === 'king_kong' || boss.id === 'titan_cameraman' || nextTitanRand(state) < 0.5)) {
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
    pushTitanLog(state, `Лидер Автоботов восстановил +${healed} HP (${state.titan.hp}/${state.titan.maxHp}).`, 'titan');
  }
}

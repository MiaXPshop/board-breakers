import {
  ALL_EIGHT_DIRS,
  BOARD_SIZE,
  ORTHO_DIRS,
  addLog,
  formatCoord,
  getBossCells,
  getMinionAt,
  getObstacleAt,
  getPieceAt,
  inBounds,
  isBossAt,
  isCellFree,
  manhattanDist,
  nextRandom,
  nextUid,
  pickRandom,
  posKey,
  samePos,
} from './board';
import { CHARACTER_CATALOG } from './characters';
import { damageHeroInRaid, findSansTeleportCell, isImmuneToKnockback } from './combat';
import { FACTION_CATALOG, UNIT_CATALOG, isKingUnit } from './factions';
import { BossDifficulty, BossId, BossState, FactionId, GameEvent, GameState, Piece, PieceType, Pos, TelegraphZone } from './types';

export interface BossDifficultyTuning {
  difficulty: BossDifficulty;
  eyeMaxHp: number;
  wallMaxHp: number;
  hpMultiplier: number;
  phase2ThresholdRatio: number;
  damageMultiplier: number;
  sansDodges: number;
  sansTripleBeamThreshold: number;
  extraTelegraphCount: number;
  eyeVampirismHeal: number;
  eyeMaxMinions: number;
  eyeServantsPerTurn: number;
  sansKarmaDamage: number;
}

export function getBossDifficultyTuning(
  difficulty: BossDifficulty = 'normal'
): BossDifficultyTuning {
  if (difficulty === 'nightmare') {
    return {
      difficulty: 'nightmare',
      eyeMaxHp: 185,
      wallMaxHp: 210,
      hpMultiplier: 1.15,
      phase2ThresholdRatio: 0.6,
      damageMultiplier: 1.15,
      sansDodges: 6,
      sansTripleBeamThreshold: 3,
      extraTelegraphCount: 1,
      eyeVampirismHeal: 12,
      eyeMaxMinions: 4,
      eyeServantsPerTurn: 2,
      sansKarmaDamage: 6,
    };
  }
  return {
    difficulty: 'normal',
    eyeMaxHp: 160,
    wallMaxHp: 190,
    hpMultiplier: 1,
    phase2ThresholdRatio: 0.5,
    damageMultiplier: 1,
    sansDodges: 5,
    sansTripleBeamThreshold: 2,
    extraTelegraphCount: 0,
    eyeVampirismHeal: 0,
    eyeMaxMinions: 2,
    eyeServantsPerTurn: 1,
    sansKarmaDamage: 0,
  };
}

export const getBossDifficultyScaling = getBossDifficultyTuning;

function isNightmareState(state: GameState): boolean {
  return (state.bossDifficulty ?? state.boss?.difficulty ?? 'normal') === 'nightmare';
}

function scaleBossDamage(base: number, stateOrDiff: GameState | BossDifficulty): number {
  const diff: BossDifficulty =
    typeof stateOrDiff === 'string'
      ? stateOrDiff
      : (stateOrDiff.bossDifficulty ?? stateOrDiff.boss?.difficulty ?? 'normal');
  return Math.round(base * getBossDifficultyTuning(diff).damageMultiplier);
}

/**
 * Creates the 7-hero player squad positioned on rows 6 and 7 for the chosen faction.
 * Crossover stats & IDs are preserved 100% identically for existing balance simulations.
 */
export function createBossRaidSquad(faction: FactionId = 'crossover'): Piece[] {
  const layout: Array<{ id: string; type: PieceType; row: number; col: number }> = [
    { id: 'hero-rook', type: 'rook', row: 7, col: 1 },
    { id: 'hero-knight', type: 'knight', row: 7, col: 2 },
    { id: 'hero-queen', type: 'queen', row: 7, col: 3 },
    { id: 'hero-king', type: 'king', row: 7, col: 4 },
    { id: 'hero-bishop', type: 'bishop', row: 7, col: 5 },
    { id: 'hero-pawn-1', type: 'pawn', row: 6, col: 2 },
    { id: 'hero-pawn-2', type: 'pawn', row: 6, col: 5 },
  ];

  const baseUnits = FACTION_CATALOG[faction].baseUnits;

  return layout.map((slot) => {
    const unitId = baseUnits[slot.type];
    const unitDef = UNIT_CATALOG[unitId];
    const fallbackDef = CHARACTER_CATALOG[slot.type];
    const raidHp = faction === 'crossover' ? fallbackDef.raidHp : unitDef.raidHp;
    const raidAttack = faction === 'crossover' ? fallbackDef.raidAttack : unitDef.raidAttack;
    return {
      id: slot.id,
      type: slot.type,
      unitId,
      faction,
      team: 'white',
      pos: { row: slot.row, col: slot.col },
      facing: { row: -1, col: 0 },
      hp: raidHp,
      maxHp: raidHp,
      attack: raidAttack,
      cooldowns: {},
      frozenTurns: 0,
      passiveUsed: false,
      hasMoved: false,
      hasActedThisTurn: false,
      sandevistanActive: false,
      sandevistanMovesLeft: 0,
    };
  });
}

export function createInitialBoss(
  bossId: BossId,
  difficulty: BossDifficulty = 'normal'
): BossState {
  const tuning = getBossDifficultyTuning(difficulty);
  switch (bossId) {
    case 'eye_of_cthulhu': {
      const hp = tuning.eyeMaxHp;
      return {
        id: 'eye_of_cthulhu',
        difficulty,
        name: 'Глаз Ктулху',
        subtitle: difficulty === 'nightmare' ? 'Terraria • 2×2 • КОШМАР' : 'Terraria • 2×2',
        pos: { row: 1, col: 3 },
        width: 2,
        height: 2,
        hp,
        maxHp: hp,
        phase: 1,
        dodgeCharges: 0,
        maxDodgeCharges: 0,
        turnsUntilAdvance: 0,
        nextIntentText:
          difficulty === 'nightmare'
            ? 'Бешеный рой (2 Слуги) и выпад по красным клеткам'
            : 'Призыв Слуги Ктулху и выпад по отмеченным клеткам',
        telegraphs: [],
        turnCounter: 0,
        bossDamagedThisRound: false,
      };
    }
    case 'wall_of_flesh': {
      const hp = tuning.wallMaxHp;
      return {
        id: 'wall_of_flesh',
        difficulty,
        name: 'Стена Плоти',
        subtitle: difficulty === 'nightmare' ? 'Terraria • 8×1 • КОШМАР' : 'Terraria • 8×1',
        pos: { row: 0, col: 0 },
        width: 8,
        height: 1,
        hp,
        maxHp: hp,
        phase: 1,
        dodgeCharges: 0,
        maxDodgeCharges: 0,
        turnsUntilAdvance: 2,
        nextIntentText:
          difficulty === 'nightmare'
            ? 'Лазеры с выжженной лавой (сдвиг через 2 хода; Фаза 2 — каждый ход)'
            : 'Лазерный залп по красным клеткам (сдвиг через 2 хода)',
        telegraphs: [],
        turnCounter: 0,
        bossDamagedThisRound: false,
      };
    }
    case 'sans':
      return {
        id: 'sans',
        difficulty,
        name: 'Санс',
        subtitle: difficulty === 'nightmare' ? 'Undertale • 1×1 • КОШМАР' : 'Undertale • 1×1',
        pos: { row: 1, col: 4 },
        width: 1,
        height: 1,
        hp: 1,
        maxHp: 1,
        phase: 1,
        dodgeCharges: tuning.sansDodges,
        maxDodgeCharges: tuning.sansDodges,
        turnsUntilAdvance: 0,
        nextIntentText:
          difficulty === 'nightmare'
            ? 'Охота на Короля: Гастер-бластеры с Кармой (KR)!'
            : 'Перекрёстный залп Гастер-бластеров по ряду и столбцу!',
        telegraphs: [],
        turnCounter: 0,
        bossDamagedThisRound: false,
      };
  }
}

/**
 * Generates initial telegraphs at the start of a Boss Raid so the player immediately sees danger zones!
 */
export function seedInitialBossTelegraphs(state: GameState): void {
  if (!state.boss) return;
  planNextBossTelegraphs(state);
}

/**
 * Executes the full Boss Turn in Boss Raid:
 * 1. Resolve all active red telegraphs (damage heroes, dash, advance Wall, fire Gaster Blasters).
 * 2. Move/attack with active minions (Servants of Cthulhu).
 * 3. Reposition Boss / summon minions (for Eye Phase 1).
 * 4. Generate fresh red telegraphs for the next round.
 */
export function executeBossTurn(state: GameState, events: GameEvent[]): void {
  const boss = state.boss;
  if (!boss || state.winner) return;

  boss.turnCounter += 1;

  // Eye of Cthulhu Nightmare passive — Vampirism of Fury:
  // If squad dealt ZERO damage to Eye during their round, Eye heals +12 HP!
  const nightmare = isNightmareState(state);
  const tuning = getBossDifficultyTuning(nightmare ? 'nightmare' : 'normal');
  if (
    boss.id === 'eye_of_cthulhu' &&
    nightmare &&
    !boss.bossDamagedThisRound &&
    boss.hp > 0 &&
    boss.hp < boss.maxHp
  ) {
    const healed = Math.min(tuning.eyeVampirismHeal, boss.maxHp - boss.hp);
    if (healed > 0) {
      boss.hp += healed;
      events.push(
        {
          type: 'floating_text',
          pos: { ...boss.pos },
          text: `+${healed} HP ВАМПИРИЗМ!`,
          color: 'red',
        },
        { type: 'vfx_burst', kind: 'phase2', pos: { ...boss.pos } }
      );
      addLog(
        state,
        `Вампиризм ярости: отряд не ранил Глаз Ктулху за раунд — босс восстановил +${healed} HP (${boss.hp}/${boss.maxHp})!`,
        'boss'
      );
    }
  }
  boss.bossDamagedThisRound = false;

  // Step 1: Execute currently telegraphed boss attacks
  const currentTelegraphs = [...boss.telegraphs];
  boss.telegraphs = [];
  let wallAdvancedThisTurn = false;
  // Deduplicate cells across overlapping Gaster Blasters so intersection tiles deal 25 dmg ONCE (not 50!)
  const gasterResolvedCells = new Set<string>();

  for (const zone of currentTelegraphs) {
    if (state.winner) return;
    if (zone.kind === 'wall_advance') {
      wallAdvancedThisTurn = true;
    }
    resolveTelegraphZone(state, zone, events, gasterResolvedCells);
  }

  if (state.winner) return;

  // Step 2: Minions act (Servants of Cthulhu)
  resolveMinionsTurn(state, events);
  if (state.winner) return;

  // Step 3: Boss between-attack actions (movement / summons / Wall advance countdown)
  if (boss.id === 'eye_of_cthulhu') {
    if (boss.phase === 1) {
      moveEyePhase1(state, events);
      spawnServantOfCthulhu(state, events);
    }
  } else if (boss.id === 'wall_of_flesh') {
    // Only tick down on turns when the Wall did NOT just advance (keeps strict 2-turn cadence!)
    if (!wallAdvancedThisTurn && boss.turnsUntilAdvance > 1) {
      boss.turnsUntilAdvance -= 1;
    }
  } else if (boss.id === 'sans') {
    // Sans casually shifts position after firing blasters
    const newPos = findSansTeleportCell(state, boss.pos);
    boss.pos = newPos;
  }

  if (state.winner) return;

  // Step 4: Plan next turn's red telegraphs
  planNextBossTelegraphs(state);
}

function resolveTelegraphZone(
  state: GameState,
  zone: TelegraphZone,
  events: GameEvent[],
  gasterResolvedCells: Set<string>
): void {
  const boss = state.boss;
  if (!boss) return;

  switch (zone.kind) {
    case 'eye_lunge': {
      events.push({ type: 'sound', sfx: 'bossRoar' });
      for (const cell of zone.cells) {
        const obs = getObstacleAt(state, cell);
        if (obs) {
          state.obstacles = state.obstacles.filter((o) => o.id !== obs.id);
          events.push({ type: 'floating_text', pos: cell, text: 'БЛОК!', color: 'violet' });
          continue;
        }
        const hero = getPieceAt(state, cell);
        if (hero) {
          damageHeroInRaid(state, hero, zone.damage, 'Выпад Глаза Ктулху', events);
          if (state.winner) return;
        }
      }
      break;
    }

    case 'eye_dash': {
      resolveEyePhase2Dash(state, zone, events);
      break;
    }

    case 'wall_laser': {
      events.push({ type: 'sound', sfx: 'bossLaser' });
      const nightmare = isNightmareState(state);
      let lavaSpawnedCount = 0;

      for (const cell of zone.cells) {
        const beamOrigin: Pos = { row: boss.pos.row, col: cell.col };
        events.push({
          type: 'vfx_beam',
          kind: 'wall_laser',
          from: beamOrigin,
          to: cell,
        });

        const obs = getObstacleAt(state, cell);
        if (obs) {
          state.obstacles = state.obstacles.filter((o) => o.id !== obs.id);
          events.push({ type: 'floating_text', pos: cell, text: 'ПОГЛОЩЕНО!', color: 'violet' });
          addLog(state, `Обсидиан на ${formatCoord(cell)} поглотил лазер Стены Плоти!`, 'ability');
          continue;
        }
        const hero = getPieceAt(state, cell);
        if (hero) {
          damageHeroInRaid(state, hero, zone.damage, 'Лазер Стены Плоти', events);
          if (state.winner) return;
        }

        // Nightmare Scorched Lava: empty laser cells become impassable lava for 1 full player turn!
        if (
          nightmare &&
          !getPieceAt(state, cell) &&
          !getObstacleAt(state, cell) &&
          !getMinionAt(state, cell) &&
          !isBossAt(boss, cell) &&
          !(state.zones ?? []).some((z) => z.kind === 'scorched_lava' && samePos(z.pos, cell))
        ) {
          state.zones.push({
            id: nextUid(state, 'lava'),
            kind: 'scorched_lava',
            pos: { ...cell },
            owner: 'neutral',
            turnsRemaining: 2, // ticks to 1 at end of finishBossRaidRound -> lasts full squad turn
          });
          lavaSpawnedCount += 1;
        }
      }

      if (lavaSpawnedCount > 0) {
        addLog(
          state,
          `Выжженная лава: ${lavaSpawnedCount} кл. после лазеров стали непроходимой лавой на 1 ход!`,
          'warning'
        );
      }
      break;
    }

    case 'wall_advance': {
      advanceWallOfFlesh(state, events);
      break;
    }

    case 'gaster_beam': {
      events.push({ type: 'sound', sfx: 'bossLaser' });
      if (zone.axis === 'row' && zone.lineIndex !== undefined) {
        events.push({
          type: 'vfx_beam',
          kind: 'gaster',
          from: { row: zone.lineIndex, col: 0 },
          to: { row: zone.lineIndex, col: 7 },
        });
      } else if (zone.axis === 'col' && zone.lineIndex !== undefined) {
        events.push({
          type: 'vfx_beam',
          kind: 'gaster',
          from: { row: 0, col: zone.lineIndex },
          to: { row: 7, col: zone.lineIndex },
        });
      }

      for (const cell of zone.cells) {
        const key = posKey(cell);
        if (gasterResolvedCells.has(key)) continue;
        gasterResolvedCells.add(key);

        const obs = getObstacleAt(state, cell);
        if (obs) {
          state.obstacles = state.obstacles.filter((o) => o.id !== obs.id);
          events.push({ type: 'floating_text', pos: cell, text: 'ЩИТ!', color: 'violet' });
          continue;
        }
        const hero = getPieceAt(state, cell);
        if (hero) {
          const heroId = hero.id;
          damageHeroInRaid(state, hero, zone.damage, 'Гастер-бластер Санса', events);
          if (state.winner) return;

          // Nightmare Sans Karma (KR): surviving hit target takes -6 HP at start of next squad turn!
          if (isNightmareState(state)) {
            const survivor = state.pieces.find((p) => p.id === heroId);
            if (survivor && survivor.hp > 0) {
              const krDmg = getBossDifficultyTuning('nightmare').sansKarmaDamage;
              survivor.karmaDamage = Math.max(survivor.karmaDamage ?? 0, krDmg);
              events.push({
                type: 'floating_text',
                pos: { ...survivor.pos },
                text: 'КАРМА (KR)',
                color: 'violet',
              });
              addLog(
                state,
                `Карма (KR): ${UNIT_CATALOG[survivor.unitId ?? 'david']?.name ?? CHARACTER_CATALOG[survivor.type].name} получит -${krDmg} HP в начале следующего хода!`,
                'warning'
              );
            }
          }
        }
      }
      break;
    }
  }
}

/**
 * Eye of Cthulhu Phase 2: dashes across the entire telegraphed row or column (2 tiles wide).
 * Obsidian blocks on its path stop the dash and shatter!
 */
function resolveEyePhase2Dash(
  state: GameState,
  zone: TelegraphZone,
  events: GameEvent[]
): void {
  const boss = state.boss;
  if (!boss) return;

  events.push({ type: 'sound', sfx: 'bossRoar' });

  const startPos = { ...boss.pos };
  const dir = zone.direction ?? 'right';
  const stepVec: Pos =
    dir === 'right'
      ? { row: 0, col: 1 }
      : dir === 'left'
        ? { row: 0, col: -1 }
        : dir === 'down'
          ? { row: 1, col: 0 }
          : { row: -1, col: 0 };

  let curRow = boss.pos.row;
  let curCol = boss.pos.col;
  const hitHeroIds = new Set<string>();
  let stoppedByObsidian = false;

  for (let i = 0; i < 6; i++) {
    const nextRow = curRow + stepVec.row;
    const nextCol = curCol + stepVec.col;

    if (
      nextRow < 0 ||
      nextRow + boss.height > BOARD_SIZE ||
      nextCol < 0 ||
      nextCol + boss.width > BOARD_SIZE
    ) {
      break;
    }

    // Cells newly entered by the 2x2 boss
    const nextFootprint: Pos[] = [
      { row: nextRow, col: nextCol },
      { row: nextRow, col: nextCol + 1 },
      { row: nextRow + 1, col: nextCol },
      { row: nextRow + 1, col: nextCol + 1 },
    ];

    // Check if Obsidian stops the dash
    const blockingObs = nextFootprint
      .map((c) => getObstacleAt(state, c))
      .filter((o): o is NonNullable<typeof o> => Boolean(o));

    if (blockingObs.length > 0) {
      const hadTurret = blockingObs.some((o) => o.kind === 'turret');
      for (const obs of blockingObs) {
        state.obstacles = state.obstacles.filter((o) => o.id !== obs.id);
        events.push(
          { type: 'vfx_burst', kind: obs.kind === 'turret' ? 'explosion' : 'obsidian', pos: { ...obs.pos } },
          { type: 'floating_text', pos: { ...obs.pos }, text: 'РЫВОК ОСТАНОВЛЕН!', color: 'violet' }
        );
      }
      addLog(
        state,
        hadTurret
          ? 'Турель Инженера остановила смертельный рывок Глаза Ктулху!'
          : 'Блок обсидиана Стива остановил смертельный рывок Глаза Ктулху!',
        'ability'
      );
      stoppedByObsidian = true;
      break;
    }

    curRow = nextRow;
    curCol = nextCol;
    boss.pos = { row: curRow, col: curCol };

    // Damage any hero swept by the dash
    for (const c of nextFootprint) {
      const hero = getPieceAt(state, c);
      if (hero && !hitHeroIds.has(hero.id)) {
        hitHeroIds.add(hero.id);
        damageHeroInRaid(state, hero, zone.damage, 'Рывок Глаза Ктулху', events);
        if (state.winner) return;
      }
      // Clear minions overlapped by boss dash
      const minion = getMinionAt(state, c);
      if (minion) {
        state.minions = state.minions.filter((m) => m.id !== minion.id);
      }
    }
  }

  // Push out any surviving hero still overlapped by Eye's final 2x2 position
  const finalCells = getBossCells(boss);
  for (const c of finalCells) {
    const hero = getPieceAt(state, c);
    if (hero) {
      const safeTile = findNearestFreeTile(state, c);
      if (safeTile) {
        hero.pos = safeTile;
      }
    }
  }

  if (!samePos(startPos, boss.pos)) {
    events.push({
      type: 'vfx_beam',
      kind: 'eye_dash',
      from: { row: startPos.row + 0.5, col: startPos.col + 0.5 },
      to: { row: boss.pos.row + 0.5, col: boss.pos.col + 0.5 },
      width: 2,
    });
  }

  if (!stoppedByObsidian) {
    addLog(state, `Глаз Ктулху пронёсся рывком через доску до ${formatCoord(boss.pos)}!`, 'boss');
  }
}

/**
 * Wall of Flesh advances 1 row downward:
 * - Heroes on the newly crushed row take 20 damage and are pushed 1 row down.
 * - If pushed past row 7 (board edge) -> instant death (checks Michael Myers passive).
 * - If Wall reaches row 7 (8th rank) -> immediate defeat!
 */
export function advanceWallOfFlesh(state: GameState, events: GameEvent[]): void {
  const boss = state.boss;
  if (!boss || boss.id !== 'wall_of_flesh') return;

  const newRow = boss.pos.row + 1;
  boss.pos = { row: newRow, col: 0 };
  boss.turnsUntilAdvance = isNightmareState(state) && boss.phase === 2 ? 1 : 2;

  events.push({ type: 'sound', sfx: 'bossRoar' });
  addLog(state, `Стена Плоти надвинулась на ${8 - newRow}-ю линию (ряд ${newRow + 1})!`, 'warning');

  // Destroy any obstacles or minions on the newly crushed row
  state.obstacles = state.obstacles.filter((o) => o.pos.row !== newRow);
  state.minions = state.minions.filter((m) => m.pos.row !== newRow);

  // Process heroes caught in `newRow`
  const caughtHeroes = state.pieces.filter((p) => p.pos.row === newRow);
  for (const hero of caughtHeroes) {
    if (state.winner) return;
    // Check if hero is still in state (could have been removed)
    const currentHero = state.pieces.find((p) => p.id === hero.id);
    if (!currentHero || currentHero.pos.row !== newRow) continue;

    // 20 crush damage (Steve's Diamond Armor blocks knockback crush damage!)
    if (isImmuneToKnockback(currentHero)) {
      events.push({
        type: 'floating_text',
        pos: { ...currentHero.pos },
        text: 'АЛМАЗНАЯ БРОНЯ!',
        color: 'cyan',
      });
      addLog(state, 'Алмазная броня Стива поглотила урон от надвижения Стены Плоти!', 'ability');
    } else {
      const crushDmg = scaleBossDamage(20, state);
      const died = damageHeroInRaid(state, currentHero, crushDmg, 'Надвижение Стены Плоти', events);
      if (state.winner) return;
      if (died) continue;
    }

    // If Michael Myers survived via Undying passive, he already teleported off `newRow`
    if (currentHero.pos.row !== newRow) continue;

    // Push hero 1 row down (cascading if another hero sits below)
    pushHeroDownOneRow(state, currentHero, events);
    if (state.winner) return;
  }

  // Wall reaching bottom row (row 7 = 8th row from top) = Defeat!
  if (boss.pos.row >= BOARD_SIZE - 1 && !state.winner) {
    state.winner = 'boss';
    if (state.matchStats && state.matchStats.endedAt === null) {
      state.matchStats.endedAt = Date.now();
    }
    state.winReason = 'Стена Плоти дошла до нижнего (8-го) ряда! Поле боя поглощено.';
    events.push(
      { type: 'sound', sfx: 'defeat' },
      { type: 'game_over', winner: 'boss', reason: state.winReason }
    );
    addLog(state, state.winReason, 'defeat');
  }
}

function pushHeroDownOneRow(state: GameState, hero: Piece, events: GameEvent[]): void {
  const dest: Pos = { row: hero.pos.row + 1, col: hero.pos.col };

  // Pushed off the bottom edge of the board -> instant death (checks Myers passive)
  if (dest.row >= BOARD_SIZE) {
    addLog(
      state,
      `${CHARACTER_CATALOG[hero.type].name} прижат к краю доски Стеной Плоти!`,
      'defeat'
    );
    damageHeroInRaid(state, hero, 999, 'Край доски (Стена Плоти)', events, true);
    return;
  }

  // Crush any obsidian block behind the pushed hero
  const obs = getObstacleAt(state, dest);
  if (obs) {
    state.obstacles = state.obstacles.filter((o) => o.id !== obs.id);
  }

  // If another hero is at `dest`, push them down first!
  const occupant = getPieceAt(state, dest);
  if (occupant && occupant.id !== hero.id) {
    pushHeroDownOneRow(state, occupant, events);
    if (state.winner) return;
  }

  // Move hero into dest if it's now clear (otherwise nearest free tile below)
  if (!getPieceAt(state, dest)) {
    const from = { ...hero.pos };
    hero.pos = dest;
    events.push(
      { type: 'move', pieceId: hero.id, from, to: dest },
      { type: 'floating_text', pos: dest, text: 'ОТТОЛКНУТ!', color: 'amber' }
    );
  } else {
    const fallback = findNearestFreeTile(state, dest);
    if (fallback) {
      hero.pos = fallback;
    } else {
      damageHeroInRaid(state, hero, 999, 'Раздавлен Стеной Плоти', events, true);
    }
  }
}

/**
 * Eye of Cthulhu Phase 1 repositioning (2x2 footprint shifts 1 tile without crushing heroes).
 */
function moveEyePhase1(state: GameState, _events: GameEvent[]): void {
  const boss = state.boss;
  if (!boss || boss.id !== 'eye_of_cthulhu') return;

  const validStarts: Pos[] = [];
  for (const d of ALL_EIGHT_DIRS) {
    const nr = boss.pos.row + d.row;
    const nc = boss.pos.col + d.col;
    if (nr < 0 || nr + 2 > BOARD_SIZE - 1 || nc < 0 || nc + 2 > BOARD_SIZE) continue;

    // Check all 4 cells of candidate 2x2 position are free of heroes/obstacles/minions
    let clear = true;
    for (let r = nr; r < nr + 2; r++) {
      for (let c = nc; c < nc + 2; c++) {
        const p = { row: r, col: c };
        if (getPieceAt(state, p) || getObstacleAt(state, p) || getMinionAt(state, p)) {
          clear = false;
          break;
        }
      }
      if (!clear) break;
    }
    if (clear) validStarts.push({ row: nr, col: nc });
  }

  if (validStarts.length > 0) {
    // Prefer positions near middle-upper board close to heroes
    const chosen = pickRandom(state, validStarts);
    boss.pos = chosen;
  }
}

function spawnServantOfCthulhu(state: GameState, events: GameEvent[]): void {
  const boss = state.boss;
  if (!boss || boss.id !== 'eye_of_cthulhu') return;
  const tuning = getBossDifficultyTuning(state.bossDifficulty ?? boss.difficulty ?? 'normal');
  const slotsAvailable = tuning.eyeMaxMinions - state.minions.length;
  if (slotsAvailable <= 0) return;

  const spawnTargetCount = Math.min(tuning.eyeServantsPerTurn, slotsAvailable);
  const bossCells = getBossCells(boss);
  const spawnCandidates: Pos[] = [];
  const seen = new Set<string>();

  for (const bc of bossCells) {
    for (const d of ALL_EIGHT_DIRS) {
      const p = { row: bc.row + d.row, col: bc.col + d.col };
      const k = posKey(p);
      if (seen.has(k)) continue;
      seen.add(k);
      if (isCellFree(state, p)) {
        spawnCandidates.push(p);
      }
    }
  }

  if (spawnCandidates.length === 0) return;

  const pickedPositions: Pos[] = [];
  if (spawnTargetCount >= 2 && spawnCandidates.length >= 2) {
    // Nightmare Furious Swarm: spawn 2 Servants from opposite flanks around the Eye!
    const centerCol = boss.pos.col + 0.5;
    const leftFlank = spawnCandidates
      .filter((p) => p.col <= centerCol)
      .sort((a, b) => b.row - a.row || a.col - b.col);
    const rightFlank = spawnCandidates
      .filter((p) => p.col > centerCol)
      .sort((a, b) => b.row - a.row || b.col - a.col);

    if (leftFlank.length > 0 && rightFlank.length > 0) {
      pickedPositions.push(leftFlank[0], rightFlank[0]);
    } else {
      const sorted = [...spawnCandidates].sort((a, b) => b.row - a.row);
      pickedPositions.push(sorted[0], sorted[1]);
    }
  } else {
    // Prefer cells closer to bottom (toward player)
    spawnCandidates.sort((a, b) => b.row - a.row);
    const topPool = spawnCandidates.slice(0, Math.min(3, spawnCandidates.length));
    pickedPositions.push(pickRandom(state, topPool));
  }

  const servantAtk = scaleBossDamage(12, state);
  for (const pos of pickedPositions) {
    state.minions.push({
      id: nextUid(state, 'servant'),
      name: 'Слуга Ктулху',
      kind: 'servant_of_cthulhu',
      pos,
      hp: 15,
      maxHp: 15,
      attack: servantAtk,
      frozenTurns: 0,
    });
    events.push({ type: 'floating_text', pos, text: 'ПРИЗЫВ!', color: 'red' });
  }

  if (pickedPositions.length >= 2) {
    addLog(
      state,
      `Бешеный рой! Глаз Ктулху призвал сразу 2 Слуг на ${pickedPositions.map((p) => formatCoord(p)).join(' и ')}!`,
      'boss'
    );
  } else {
    addLog(
      state,
      `Глаз Ктулху призвал Слугу Ктулху на ${formatCoord(pickedPositions[0])} (15 HP)!`,
      'boss'
    );
  }
}

function resolveMinionsTurn(state: GameState, events: GameEvent[]): void {
  const minionsSnapshot = [...state.minions];
  for (const m of minionsSnapshot) {
    if (state.winner) return;
    const minion = state.minions.find((x) => x.id === m.id);
    if (!minion) continue;

    if (minion.frozenTurns > 0) {
      minion.frozenTurns -= 1;
      addLog(state, `${minion.name} заморожен Силой и пропускает ход.`, 'info');
      continue;
    }

    if (state.pieces.length === 0) continue;

    // Find nearest hero
    const sortedHeroes = [...state.pieces].sort(
      (a, b) => manhattanDist(minion.pos, a.pos) - manhattanDist(minion.pos, b.pos)
    );
    const targetHero = sortedHeroes[0];
    const dist = manhattanDist(minion.pos, targetHero.pos);

    if (dist === 1) {
      // Adjacent -> bite attack!
      events.push({ type: 'sound', sfx: 'capture' });
      damageHeroInRaid(state, targetHero, minion.attack, minion.name, events);
      if (state.winner) return;
    } else {
      // Move 1 square orthogonally closer to nearest hero
      const stepCandidates = ORTHO_DIRS.map((d) => ({
        row: minion.pos.row + d.row,
        col: minion.pos.col + d.col,
      }))
        .filter((p) => isCellFree(state, p))
        .sort(
          (a, b) => manhattanDist(a, targetHero.pos) - manhattanDist(b, targetHero.pos)
        );

      if (stepCandidates.length > 0) {
        const prev = { ...minion.pos };
        minion.pos = stepCandidates[0];
        events.push({ type: 'move', pieceId: minion.id, from: prev, to: minion.pos });
      }
    }
  }
}

/**
 * Computes red danger telegraphs for the next Boss turn and updates `nextIntentText`.
 */
export function planNextBossTelegraphs(state: GameState): void {
  const boss = state.boss;
  if (!boss) return;

  boss.telegraphs = [];
  const tuning = getBossDifficultyTuning(state.bossDifficulty ?? boss.difficulty ?? 'normal');

  if (boss.id === 'eye_of_cthulhu') {
    if (boss.phase === 1) {
      // Phase 1: telegraph 4 cells (5 on Nightmare) below/around Eye (prioritizing heroes nearby)
      const bossCells = getBossCells(boss);
      const ring: Pos[] = [];
      const seen = new Set<string>();
      for (const bc of bossCells) {
        for (const d of ALL_EIGHT_DIRS) {
          const p = { row: bc.row + d.row, col: bc.col + d.col };
          const k = posKey(p);
          if (!inBounds(p) || isBossAt(boss, p) || seen.has(k)) continue;
          seen.add(k);
          ring.push(p);
        }
      }
      // Prioritize cells containing heroes or lower rows
      ring.sort((a, b) => {
        const aHero = getPieceAt(state, a) ? 1 : 0;
        const bHero = getPieceAt(state, b) ? 1 : 0;
        if (aHero !== bHero) return bHero - aHero;
        return b.row - a.row;
      });
      const lungeDmg = scaleBossDamage(20, state);
      const chosen = ring.slice(0, Math.min(4 + tuning.extraTelegraphCount, ring.length));
      boss.telegraphs.push({
        id: nextUid(state, 'tele'),
        kind: 'eye_lunge',
        cells: chosen,
        damage: lungeDmg,
        label: `Удар Ока (${lungeDmg} урона)`,
      });
      boss.nextIntentText = `Фаза 1: Удар по красным клеткам (${lungeDmg} ур.), смещение и призыв Слуги`;
    } else {
      // Phase 2: full-line or full-column 2-wide dash!
      const useHorizontal = boss.turnCounter % 2 === 0;
      const cells: Pos[] = [];
      let direction: 'left' | 'right' | 'up' | 'down';

      if (useHorizontal) {
        direction = boss.pos.col <= 2 ? 'right' : 'left';
        const colRange =
          direction === 'right'
            ? { start: boss.pos.col + 2, end: 7 }
            : { start: 0, end: boss.pos.col - 1 };
        for (let r = boss.pos.row; r < boss.pos.row + 2; r++) {
          for (let c = colRange.start; c <= colRange.end; c++) {
            if (inBounds({ row: r, col: c })) cells.push({ row: r, col: c });
          }
        }
        // Fallback to vertical if somehow at edge with 0 cells
        if (cells.length === 0) {
          direction = boss.pos.row <= 2 ? 'down' : 'up';
          const rowRange =
            direction === 'down'
              ? { start: boss.pos.row + 2, end: 7 }
              : { start: 0, end: boss.pos.row - 1 };
          for (let r = rowRange.start; r <= rowRange.end; r++) {
            for (let c = boss.pos.col; c < boss.pos.col + 2; c++) {
              if (inBounds({ row: r, col: c })) cells.push({ row: r, col: c });
            }
          }
        }
      } else {
        direction = boss.pos.row <= 2 ? 'down' : 'up';
        const rowRange =
          direction === 'down'
            ? { start: boss.pos.row + 2, end: 7 }
            : { start: 0, end: boss.pos.row - 1 };
        for (let r = rowRange.start; r <= rowRange.end; r++) {
          for (let c = boss.pos.col; c < boss.pos.col + 2; c++) {
            if (inBounds({ row: r, col: c })) cells.push({ row: r, col: c });
          }
        }
      }

      const dirRu =
        direction === 'right'
          ? 'вправо'
          : direction === 'left'
            ? 'влево'
            : direction === 'down'
              ? 'вниз'
              : 'вверх';

      const dashDmg = scaleBossDamage(30, state);
      boss.telegraphs.push({
        id: nextUid(state, 'tele'),
        kind: 'eye_dash',
        cells,
        damage: dashDmg,
        label: `Яростный рывок ${dirRu} (${dashDmg} урона)`,
        axis: direction === 'left' || direction === 'right' ? 'row' : 'col',
        direction,
      });

      // Nightmare Phase 2 Cross-Dash: add a perpendicular/flanking danger band intersecting the dash!
      if (tuning.difficulty === 'nightmare') {
        const dashKeys = new Set(cells.map((c) => posKey(c)));
        const crossCells: Pos[] = [];
        const addCrossCell = (p: Pos) => {
          const k = posKey(p);
          if (inBounds(p) && !isBossAt(boss, p) && !dashKeys.has(k) && !crossCells.some((c) => samePos(c, p))) {
            crossCells.push(p);
          }
        };

        const isHorizDash = direction === 'left' || direction === 'right';
        if (isHorizDash) {
          // Pick a hero column near the dash or midpoint column for a perpendicular vertical slash
          const heroInRange = state.pieces.find((p) => isKingUnit(p)) ?? state.pieces[0];
          const pivotCol = heroInRange ? heroInRange.pos.col : Math.min(6, Math.max(1, boss.pos.col + 1));
          for (let r = Math.max(0, boss.pos.row - 2); r <= Math.min(BOARD_SIZE - 1, boss.pos.row + 3); r++) {
            addCrossCell({ row: r, col: pivotCol });
          }
        } else {
          // Vertical dash -> perpendicular horizontal slash across hero row or mid-board
          const kingOrHero = state.pieces.find((p) => isKingUnit(p)) ?? state.pieces[0];
          const pivotRow = kingOrHero ? kingOrHero.pos.row : Math.min(6, Math.max(1, boss.pos.row + 2));
          for (let c = Math.max(0, boss.pos.col - 2); c <= Math.min(BOARD_SIZE - 1, boss.pos.col + 3); c++) {
            addCrossCell({ row: pivotRow, col: c });
          }
        }

        if (crossCells.length > 0) {
          const crossDmg = scaleBossDamage(22, state);
          boss.telegraphs.push({
            id: nextUid(state, 'tele'),
            kind: 'eye_lunge',
            cells: crossCells,
            damage: crossDmg,
            label: `Перекрёстный удар Ока (${crossDmg} урона)`,
          });
        }
        boss.nextIntentText = `ФАЗА 2: Перекрёстный рывок ${dirRu} (${dashDmg} ур.) + удар по флангу!`;
      } else {
        boss.nextIntentText = `ФАЗА 2: Рывок ${dirRu} через всю доску (${dashDmg} урона)!`;
      }
    }
    return;
  }

  if (boss.id === 'wall_of_flesh') {
    // Telegraph advance row if turnsUntilAdvance === 1
    if (boss.turnsUntilAdvance <= 1 && boss.pos.row + 1 < BOARD_SIZE) {
      const advRow = boss.pos.row + 1;
      const rowCells: Pos[] = [];
      for (let c = 0; c < BOARD_SIZE; c++) {
        rowCells.push({ row: advRow, col: c });
      }
      const crushDmg = scaleBossDamage(20, state);
      boss.telegraphs.push({
        id: nextUid(state, 'tele'),
        kind: 'wall_advance',
        cells: rowCells,
        damage: crushDmg,
        label: `Надвижение Стены (${crushDmg} ур. + отталкивание)`,
      });
    }

    // Telegraph 3–4 laser target tiles below the Wall (4–5 on Nightmare)
    const laserCount = (nextRandom(state) < 0.5 ? 3 : 4) + tuning.extraTelegraphCount;
    const minLaserRow = Math.min(BOARD_SIZE - 1, boss.pos.row + 1);
    const chosen: Pos[] = [];
    const used = new Set<string>();

    // Target 1–2 heroes directly so player has tactical dodging decisions
    const eligibleHeroes = state.pieces.filter((p) => p.pos.row >= minLaserRow);
    const shuffledHeroes = [...eligibleHeroes].sort(() => nextRandom(state) - 0.5);
    for (const h of shuffledHeroes.slice(0, 2)) {
      const k = posKey(h.pos);
      if (!used.has(k)) {
        used.add(k);
        chosen.push({ ...h.pos });
      }
    }

    // Fill remaining laser tiles randomly below the wall
    const allBelow: Pos[] = [];
    for (let r = minLaserRow; r < BOARD_SIZE; r++) {
      for (let c = 0; c < BOARD_SIZE; c++) {
        const p = { row: r, col: c };
        if (!used.has(posKey(p))) allBelow.push(p);
      }
    }
    while (chosen.length < laserCount && allBelow.length > 0) {
      const idx = Math.floor(nextRandom(state) * allBelow.length);
      const picked = allBelow.splice(idx, 1)[0];
      chosen.push(picked);
    }

    const laserDmg = scaleBossDamage(22, state);
    boss.telegraphs.push({
      id: nextUid(state, 'tele'),
      kind: 'wall_laser',
      cells: chosen,
      damage: laserDmg,
      label: `Лазеры из глаз (${chosen.length} клетки, ${laserDmg} ур.)`,
    });

    boss.nextIntentText =
      boss.turnsUntilAdvance <= 1
        ? `СДВИГ ВНИЗ НА СЛЕДУЮЩЕМ ХОДУ + ${chosen.length} лазера!`
        : `Залп ${chosen.length} лазеров (${laserDmg} ур.) • Сдвиг через ${boss.turnsUntilAdvance} хода`;
    return;
  }

  if (boss.id === 'sans') {
    const king = state.pieces.find((p) => isKingUnit(p));
    const otherHeroes = state.pieces.filter((p) => !isKingUnit(p));
    const secondaryHero =
      otherHeroes.length > 0
        ? pickRandom(state, otherHeroes)
        : king ?? { pos: { row: 6, col: 4 } };

    let rowIdx: number;
    let colIdx: number;

    if (tuning.difficulty === 'nightmare' && king) {
      // Nightmare Hunter of the King: at least 1 Gaster Blaster ALWAYS targets the King's current row or column!
      const lockKingRow = boss.turnCounter % 2 === 0;
      if (lockKingRow) {
        rowIdx = king.pos.row;
        colIdx = secondaryHero.pos.col;
      } else {
        rowIdx = secondaryHero.pos.row;
        colIdx = king.pos.col;
      }
    } else {
      // Normal: Cross Gaster Blasters targeting near a random hero
      const targetHero =
        state.pieces.length > 0 ? pickRandom(state, state.pieces) : { pos: { row: 6, col: 4 } };
      rowIdx = targetHero.pos.row;
      colIdx = targetHero.pos.col;
    }

    const rowCells: Pos[] = [];
    for (let c = 0; c < BOARD_SIZE; c++) {
      if (!samePos({ row: rowIdx, col: c }, boss.pos)) {
        rowCells.push({ row: rowIdx, col: c });
      }
    }

    const colCells: Pos[] = [];
    for (let r = 0; r < BOARD_SIZE; r++) {
      if (!samePos({ row: r, col: colIdx }, boss.pos)) {
        colCells.push({ row: r, col: colIdx });
      }
    }

    const gasterDmg = scaleBossDamage(25, state);
    boss.telegraphs.push(
      {
        id: nextUid(state, 'tele'),
        kind: 'gaster_beam',
        cells: rowCells,
        damage: gasterDmg,
        label: `Гастер-бластер: линия ${8 - rowIdx} (${gasterDmg} ур.)`,
        axis: 'row',
        lineIndex: rowIdx,
      },
      {
        id: nextUid(state, 'tele'),
        kind: 'gaster_beam',
        cells: colCells,
        damage: gasterDmg,
        label: `Гастер-бластер: колонка ${String.fromCharCode(97 + colIdx)} (${gasterDmg} ур.)`,
        axis: 'col',
        lineIndex: colIdx,
      }
    );

    // If <= threshold dodges left (2 on Normal, 3 on Nightmare), Sans gets serious and adds a 3rd beam!
    if (boss.dodgeCharges <= tuning.sansTripleBeamThreshold) {
      const altCol = (colIdx + 3) % BOARD_SIZE;
      const extraCells: Pos[] = [];
      for (let r = 0; r < BOARD_SIZE; r++) {
        if (!samePos({ row: r, col: altCol }, boss.pos)) {
          extraCells.push({ row: r, col: altCol });
        }
      }
      boss.telegraphs.push({
        id: nextUid(state, 'tele'),
        kind: 'gaster_beam',
        cells: extraCells,
        damage: gasterDmg,
        label: `Усиленный Гастер-бластер: колонка ${String.fromCharCode(97 + altCol)}`,
        axis: 'col',
        lineIndex: altCol,
      });
      boss.nextIntentText =
        tuning.difficulty === 'nightmare'
          ? `Охота на Короля: 3 Гастер-бластера (${gasterDmg} ур.) + Карма KR!`
          : `Усиленный перекрёстный залп 3 Гастер-бластеров (${gasterDmg} ур.)!`;
    } else {
      boss.nextIntentText =
        tuning.difficulty === 'nightmare'
          ? `Охота на Короля: Гастер-бластеры (${gasterDmg} ур.) + Карма KR!`
          : `Перекрёстный залп Гастер-бластеров по ряду и столбцу (${gasterDmg} ур.)`;
    }
  }
}

function findNearestFreeTile(state: GameState, origin: Pos): Pos | null {
  const free: Pos[] = [];
  for (let r = 0; r < BOARD_SIZE; r++) {
    for (let c = 0; c < BOARD_SIZE; c++) {
      const p = { row: r, col: c };
      if (isCellFree(state, p)) free.push(p);
    }
  }
  if (free.length === 0) return null;
  free.sort((a, b) => manhattanDist(origin, a) - manhattanDist(origin, b));
  return free[0];
}

import {
  ALL_EIGHT_DIRS,
  BOARD_SIZE,
  DIAG_DIRS,
  KNIGHT_DELTAS,
  ORTHO_DIRS,
  addLog,
  chebyshevDist,
  formatCoord,
  getAllFriendlyRaidUnits,
  getBossAllies,
  getBossCells,
  getMinionAt,
  getObstacleAt,
  getPieceAt,
  getPieceCenter,
  getPieceDistanceToPos,
  getPlayerAllies,
  getRaidHeroes,
  getTelegraphedCellKeys,
  hasZoneKindAt,
  inBounds,
  isBossAt,
  isCellFree,
  isFootprintFree,
  isPieceAt,
  manhattanDist,
  nextRandom,
  nextUid,
  pickRandom,
  posKey,
  samePos,
} from './board';
import { CHARACTER_CATALOG, getPieceDef } from './characters';
import {
  damageBoss,
  damageBossAlly,
  damageHeroInRaid,
  findSansTeleportCell,
  isImmuneToKnockback,
} from './combat';
import { FACTION_CATALOG, UNIT_CATALOG, createUnitPiece, isKingUnit, resolvePieceUnitId } from './factions';
import {
  BossDifficulty,
  BossId,
  BossState,
  FactionId,
  GameEvent,
  GameState,
  Piece,
  PieceType,
  Pos,
  TelegraphZone,
  UnitId,
} from './types';

export interface BossDifficultyTuning {
  difficulty: BossDifficulty;
  eyeMaxHp: number;
  wallMaxHp: number;
  sidiousMaxHp: number;
  thanosMaxHp: number;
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
  sidiousChainJumps: number;
  sidiousMaxAllies: number;
  thanosSnapThreshold: number;
  thanosMaxAllies: number;
  megatronMaxHp: number;
  megatronMaxAllies: number;
  kongMaxHp: number;
  godzillaMaxHp: number;
  cameramanMaxHp: number;
}

export function getBossDifficultyTuning(
  difficulty: BossDifficulty = 'normal'
): BossDifficultyTuning {
  if (difficulty === 'nightmare') {
    return {
      difficulty: 'nightmare',
      eyeMaxHp: 185,
      wallMaxHp: 210,
      sidiousMaxHp: 175,
      thanosMaxHp: 225,
      megatronMaxHp: 235,
      megatronMaxAllies: 3,
      kongMaxHp: 220,
      godzillaMaxHp: 240,
      cameramanMaxHp: 235,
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
      sidiousChainJumps: 2,
      sidiousMaxAllies: 3,
      thanosSnapThreshold: 50,
      thanosMaxAllies: 3,
    };
  }
  return {
    difficulty: 'normal',
    eyeMaxHp: 160,
    wallMaxHp: 190,
    sidiousMaxHp: 155,
    thanosMaxHp: 200,
    megatronMaxHp: 210,
    megatronMaxAllies: 2,
    kongMaxHp: 195,
    godzillaMaxHp: 215,
    cameramanMaxHp: 210,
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
    sidiousChainJumps: 1,
    sidiousMaxAllies: 2,
    thanosSnapThreshold: 45,
    thanosMaxAllies: 2,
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
    case 'sidious': {
      const hp = tuning.sidiousMaxHp;
      return {
        id: 'sidious',
        difficulty,
        name: 'Дарт Сидиус',
        subtitle: difficulty === 'nightmare' ? 'Star Wars • 1×1 • КОШМАР' : 'Star Wars • 1×1',
        pos: { row: 1, col: 4 },
        width: 1,
        height: 1,
        hp,
        maxHp: hp,
        phase: 1,
        dodgeCharges: 0,
        maxDodgeCharges: 0,
        turnsUntilAdvance: 0,
        nextIntentText:
          difficulty === 'nightmare'
            ? 'Шторм Силы (Цепная молния до 2 прыжков + ⚡ ТОК) и Штурмовики/Ситхи!'
            : 'Цепная молния Силы (перескок на соседей!) и телепорт после атаки',
        telegraphs: [],
        turnCounter: 0,
        bossDamagedThisRound: false,
        phase2ReinforcementSpawned: false,
      };
    }
    case 'thanos': {
      const hp = tuning.thanosMaxHp;
      return {
        id: 'thanos',
        difficulty,
        name: 'Танос',
        subtitle: difficulty === 'nightmare' ? 'Marvel • 2×2 • КОШМАР' : 'Marvel • 2×2',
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
            ? 'Камни Бесконечности (+ Чёрный Орден; Щелчок 50 ур. во 2-й фазе)!'
            : 'Камни Бесконечности (+ Чёрный Орден; Щелчок 45 ур. во 2-й фазе)',
        telegraphs: [],
        turnCounter: 0,
        bossDamagedThisRound: false,
        snapState: 'idle',
        snapTurnsLeft: 0,
        snapDamageRequired: tuning.thanosSnapThreshold,
        snapDamageTaken: 0,
        stunnedTurns: 0,
        stoneCycleIndex: 0,
        phase2ReinforcementSpawned: false,
      };
    }
    case 'megatron': {
      const hp = tuning.megatronMaxHp;
      return {
        id: 'megatron',
        difficulty,
        name: 'Мегатрон',
        subtitle: difficulty === 'nightmare' ? 'Cybertron • 2×2 • КОШМАР' : 'Cybertron • 2×2',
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
            ? 'Перегрузка термоядра (+ЭМИ), Кибер-щит и Десептиконы против Оптимуса Прайма!'
            : 'Термоядерная пушка, Кибер-щит и Десептиконы (с вами сражается NPC Оптимус Прайм!)',
        telegraphs: [],
        turnCounter: 0,
        bossDamagedThisRound: false,
        cyberShieldTurns: 0,
        phase2ReinforcementSpawned: false,
      };
    }
    case 'king_kong': {
      const hp = tuning.kongMaxHp;
      return {
        id: 'king_kong',
        difficulty,
        name: 'Кинг Конг',
        subtitle: difficulty === 'nightmare' ? 'MonsterVerse • 2×2 • КОШМАР' : 'MonsterVerse • 2×2',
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
            ? 'Прыжок Титана с афтершоком, валуны (+18 осколки!) и Боевой топор во 2-й фазе!'
            : 'Прыжок Титана, бросок каменных глыб и Боевой топор во 2-й фазе',
        telegraphs: [],
        turnCounter: 0,
        bossDamagedThisRound: false,
        stoneCycleIndex: 0,
        kongAxeCooldown: 1,
      };
    }
    case 'godzilla': {
      const hp = tuning.godzillaMaxHp;
      return {
        id: 'godzilla',
        difficulty,
        name: 'Годзилла',
        subtitle: difficulty === 'nightmare' ? 'MonsterVerse • 2×2 • КОШМАР' : 'MonsterVerse • 2×2',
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
            ? 'Перегрев реактора: Атомное дыхание (+Чешуя Альфы -25%), радиация и Удар хвостом!'
            : 'Атомное дыхание по 2 линиям (+радиоактивный след) и Удар хвостом',
        telegraphs: [],
        turnCounter: 0,
        bossDamagedThisRound: false,
        stoneCycleIndex: 0,
        alphaScalesActive: false,
      };
    }
    case 'titan_cameraman': {
      const hp = tuning.cameramanMaxHp;
      return {
        id: 'titan_cameraman',
        difficulty,
        name: 'Титан Камерамен',
        subtitle: difficulty === 'nightmare' ? 'Skibidi Universe • 2×2 • КОШМАР' : 'Skibidi Universe • 2×2',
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
            ? 'Перегрузка ядра: Титан-молот, выжигающий луч (+ожог линии) и Вспышка объектива!'
            : 'Удар Титан-молотом, Луч из ядра и ослепляющая Вспышка объектива',
        telegraphs: [],
        turnCounter: 0,
        bossDamagedThisRound: false,
        stoneCycleIndex: 0,
      };
    }
  }
}

function spawnCanonicalBossAlly(
  state: GameState,
  unitId: UnitId,
  preferredPositions: Pos[],
  hpOverride: number,
  atkOverride: number,
  events?: GameEvent[]
): Piece | null {
  let chosenPos: Pos | null = null;
  for (const p of preferredPositions) {
    if (isCellFree(state, p)) {
      chosenPos = { ...p };
      break;
    }
  }
  if (!chosenPos && state.boss) {
    const bossCells = getBossCells(state.boss);
    for (const bc of bossCells) {
      for (const d of ALL_EIGHT_DIRS) {
        const cand = { row: bc.row + d.row, col: bc.col + d.col };
        if (isCellFree(state, cand)) {
          chosenPos = cand;
          break;
        }
      }
      if (chosenPos) break;
    }
  }
  if (!chosenPos) return null;

  const ally = createUnitPiece({
    id: nextUid(state, `boss-ally-${unitId}`),
    team: 'black',
    unitId,
    pos: chosenPos,
  });
  ally.isBossAlly = true;
  ally.hp = hpOverride;
  ally.maxHp = hpOverride;
  ally.attack = atkOverride;
  ally.facing = { row: 1, col: 0 };
  state.pieces.push(ally);

  if (events) {
    const def = getPieceDef(ally);
    events.push(
      { type: 'vfx_burst', kind: 'phase_shift', pos: { ...chosenPos } },
      { type: 'floating_text', pos: { ...chosenPos }, text: `${def.name.toUpperCase()}!`, color: 'red' }
    );
    addLog(
      state,
      `Подкрепление босса: ${def.name} (${hpOverride} HP) вышел на ${formatCoord(chosenPos)}!`,
      'boss'
    );
  }
  return ally;
}

/**
 * Generates initial canonical Boss Allies (for Sidious & Thanos) and initial red telegraphs
 * at the start of a Boss Raid so the player immediately sees danger zones!
 */
export function seedInitialBossTelegraphs(state: GameState): void {
  if (!state.boss) return;
  const nightmare = isNightmareState(state);

  if (state.boss.id === 'sidious') {
    spawnCanonicalBossAlly(
      state,
      'sw_stormtrooper',
      [{ row: 2, col: 1 }, { row: 1, col: 1 }, { row: 2, col: 2 }],
      nightmare ? 22 : 20,
      nightmare ? 10 : 9
    );
    if (nightmare) {
      spawnCanonicalBossAlly(
        state,
        'sw_maul',
        [{ row: 2, col: 6 }, { row: 1, col: 6 }, { row: 2, col: 5 }],
        24,
        11
      );
    }
  } else if (state.boss.id === 'thanos') {
    spawnCanonicalBossAlly(
      state,
      'bo_proxima',
      [{ row: 2, col: 1 }, { row: 1, col: 1 }, { row: 2, col: 0 }],
      nightmare ? 24 : 22,
      nightmare ? 11 : 10
    );
    spawnCanonicalBossAlly(
      state,
      'bo_cull',
      [{ row: 2, col: 6 }, { row: 1, col: 6 }, { row: 2, col: 7 }],
      nightmare ? 28 : 26,
      nightmare ? 12 : 11
    );
  } else if (state.boss.id === 'megatron') {
    // Spawn Autonomous 2×2 Boss-Scale Player Ally: Optimus Prime!
    // Placed centrally at (4,3) -> cells (4,3),(4,4),(5,3),(5,4), facing Megatron (1..2, 3..4) cleanly!
    const optPrefs: Pos[] = [
      { row: 4, col: 3 },
      { row: 4, col: 2 },
      { row: 4, col: 4 },
      { row: 4, col: 1 },
      { row: 4, col: 5 },
      { row: 3, col: 3 },
    ];
    let optPos: Pos | null = null;
    for (const p of optPrefs) {
      if (isFootprintFree(state, p, 2, 2)) {
        optPos = p;
        break;
      }
    }
    if (optPos) {
      const optimus = createUnitPiece({
        id: 'npc-optimus-prime',
        team: 'white',
        unitId: 'npc_optimus_prime',
        pos: optPos,
      });
      optimus.isPlayerAlly = true;
      optimus.width = 2;
      optimus.height = 2;
      optimus.matrixCharge = 1;
      optimus.hp = 85;
      optimus.maxHp = 85;
      optimus.attack = 22;
      state.pieces.push(optimus);
    }

    // Spawn Canonical Decepticon Boss Allies
    spawnCanonicalBossAlly(
      state,
      'cyb_vehicon',
      [{ row: 2, col: 1 }, { row: 1, col: 1 }, { row: 2, col: 0 }],
      nightmare ? 24 : 22,
      nightmare ? 10 : 9
    );
    spawnCanonicalBossAlly(
      state,
      'cyb_starscream',
      [{ row: 2, col: 6 }, { row: 1, col: 6 }, { row: 2, col: 7 }],
      nightmare ? 26 : 24,
      nightmare ? 11 : 10
    );
  }

  planNextBossTelegraphs(state);
}

/**
 * Autonomous Player NPC Ally AI (Optimus Prime in Megatron Boss Raid).
 * Runs automatically at the end of the player's squad turn (after turrets, before Megatron).
 * Never consumes player AP:
 * 1. Dodges red telegraphs and EMP zones without blocking the player King's escape cells.
 * 2. Every 3 rounds unleashes Matrix of Leadership Strike (-30 piercing dmg, shatters Cyber-Shield, strips 2 telegraph cells!).
 * 3. Otherwise finishes nearby Decepticons or attacks Megatron with Energon Axe (22) / Ion Blaster (16).
 */
export function executePlayerNpcAlliesTurn(state: GameState, events: GameEvent[]): void {
  if (state.mode !== 'boss_raid' || !state.boss || state.winner) return;
  const boss = state.boss;
  const npcAllies = getPlayerAllies(state);
  if (npcAllies.length === 0) return;

  for (const snap of npcAllies) {
    if (state.winner) return;
    const optimus = state.pieces.find((p) => p.id === snap.id && p.isPlayerAlly);
    if (!optimus) continue;

    if (optimus.frozenTurns > 0 || (optimus.stunnedTurns ?? 0) > 0) {
      addLog(state, 'Оптимус Прайм обездвижен и пропускает этот раунд.', 'info');
      continue;
    }

    const optW = Math.max(1, optimus.width ?? 1);
    const optH = Math.max(1, optimus.height ?? 1);
    const footprintFor = (tl: Pos): Pos[] => {
      const cells: Pos[] = [];
      for (let r = tl.row; r < tl.row + optH; r++) {
        for (let c = tl.col; c < tl.col + optW; c++) {
          cells.push({ row: r, col: c });
        }
      }
      return cells;
    };

    optimus.matrixCharge = (optimus.matrixCharge ?? 0) + 1;
    const teleKeys = getTelegraphedCellKeys(state);
    const king = getRaidHeroes(state).find((p) => isKingUnit(p));
    const bossCells = getBossCells(boss);

    // Ensure 2×2 Optimus NEVER blocks the player King's escape exits (keeps >=2 free adjacent cells around King!)
    const keepsKingEscapeOpen = (candidateTopLeft: Pos): boolean => {
      if (!king) return true;
      const candCells = footprintFor(candidateTopLeft);
      const touchesKingAdj = candCells.some((c) => chebyshevDist(c, king.pos) <= 1);
      if (!touchesKingAdj) return true;
      const candKeys = new Set(candCells.map(posKey));
      let freeAroundKing = 0;
      for (const d of ALL_EIGHT_DIRS) {
        const adj = { row: king.pos.row + d.row, col: king.pos.col + d.col };
        if (candKeys.has(posKey(adj))) continue;
        if (isCellFree(state, adj, optimus.id)) freeAroundKing += 1;
      }
      return freeAroundKing >= 2;
    };

    const dangerScoreFor = (topLeft: Pos): number => {
      let score = 0;
      for (const c of footprintFor(topLeft)) {
        if (teleKeys.has(posKey(c))) score += 2;
        if (hasZoneKindAt(state, c, 'emp_zone')) score += 1;
      }
      return score;
    };

    const distToBossFor = (topLeft: Pos): number => {
      const cells = footprintFor(topLeft);
      let best = Infinity;
      for (const c of cells) {
        for (const bc of bossCells) {
          const d = manhattanDist(c, bc);
          if (d < best) best = d;
        }
      }
      return best;
    };

    let movedThisTurn = false;
    const curDanger = dangerScoreFor(optimus.pos);

    if (curDanger > 0) {
      const candidates: Array<{ pos: Pos; danger: number; bossDist: number }> = [];
      for (let r = 0; r <= BOARD_SIZE - optH; r++) {
        for (let c = 0; c <= BOARD_SIZE - optW; c++) {
          const p = { row: r, col: c };
          if (samePos(p, optimus.pos) || chebyshevDist(optimus.pos, p) > 2) continue;
          if (!isFootprintFree(state, p, optW, optH, optimus.id)) continue;
          if (!keepsKingEscapeOpen(p)) continue;
          const dScore = dangerScoreFor(p);
          if (dScore < curDanger) {
            candidates.push({ pos: p, danger: dScore, bossDist: distToBossFor(p) });
          }
        }
      }
      if (candidates.length > 0) {
        candidates.sort((a, b) => {
          if (a.danger !== b.danger) return a.danger - b.danger;
          return Math.abs(a.bossDist - 2) - Math.abs(b.bossDist - 2);
        });
        const from = { ...optimus.pos };
        optimus.pos = { ...candidates[0].pos };
        movedThisTurn = true;
        events.push(
          { type: 'move', pieceId: optimus.id, from, to: { ...optimus.pos } },
          { type: 'floating_text', pos: getPieceCenter(optimus), text: 'УКЛОНЕНИЕ!', color: 'cyan' },
          { type: 'sound', sfx: 'move', unitId: 'npc_optimus_prime', cue: 'cyb_transform' }
        );
        addLog(
          state,
          `Титан Оптимус Прайм (2×2) ушёл из зоны обстрела на ${formatCoord(optimus.pos)}.`,
          'info'
        );
      }
    }

    const optCenter = getPieceCenter(optimus);

    // Matrix of Leadership Strike every 3 rounds!
    if ((optimus.matrixCharge ?? 0) >= 3) {
      optimus.matrixCharge = 0;
      // Strip up to 2 most dangerous telegraph cells (preferring cells on player King / heroes / Optimus)
      let stripped = 0;
      const friendlyUnits = getAllFriendlyRaidUnits(state);
      for (const tg of boss.telegraphs) {
        if (stripped >= 2) break;
        const ranked = tg.cells.map((c, idx) => {
          const hitKing = king && samePos(c, king.pos) ? 0 : 1;
          const hitHero = friendlyUnits.some((u) => isPieceAt(u, c)) ? 0 : 1;
          return { c, idx, prio: hitKing * 2 + hitHero };
        });
        ranked.sort((a, b) => a.prio - b.prio);
        const removeSet = new Set<number>();
        for (const item of ranked) {
          if (stripped >= 2) break;
          removeSet.add(item.idx);
          stripped += 1;
          events.push({
            type: 'floating_text',
            pos: { ...item.c },
            text: 'МАТРИЦА: СРЫВ!',
            color: 'amber',
          });
        }
        tg.cells = tg.cells.filter((_, idx) => !removeSet.has(idx));
      }
      boss.telegraphs = boss.telegraphs.filter((tg) => tg.cells.length > 0);

      const bossTarget = {
        row: boss.pos.row + Math.floor(boss.height / 2),
        col: boss.pos.col + Math.floor(boss.width / 2),
      };
      events.push(
        { type: 'vfx_beam', kind: 'matrix_beam', from: optCenter, to: bossTarget, width: 1.5 },
        { type: 'vfx_burst', kind: 'matrix_burst', pos: optCenter },
        { type: 'vfx_burst', kind: 'matrix_burst', pos: bossTarget },
        { type: 'floating_text', pos: optCenter, text: 'МАТРИЦА ЛИДЕРСТВА!', color: 'amber' },
        { type: 'sound', sfx: 'bossLaser', unitId: 'npc_optimus_prime', cue: 'optimus_matrix' }
      );
      addLog(
        state,
        `Оптимус Прайм (2×2) высвобождает УДАР МАТРИЦЫ ЛИДЕРСТВА (-30 ур., сбивает Кибер-щит и сорвал ${stripped} кл. телеграфа)!`,
        'ability'
      );
      damageBoss(state, 30, bossTarget, 'Удар Матрицы Лидерства (Оптимус Прайм)', events, {
        pierceShield: true,
        shredCyberShield: true,
      });
      continue;
    }

    // Standard turn: prioritize finishing / pressuring nearby Decepticons, else strike Megatron!
    const bossAllies = getBossAllies(state).sort((a, b) => {
      const killA = a.hp <= 22 ? 0 : 1;
      const killB = b.hp <= 22 ? 0 : 1;
      if (killA !== killB) return killA - killB;
      return getPieceDistanceToPos(optimus, a.pos).manhattan - getPieceDistanceToPos(optimus, b.pos).manhattan;
    });

    const adjDecepticon = bossAllies.find((ba) => getPieceDistanceToPos(optimus, ba.pos).chebyshev === 1);
    if (adjDecepticon) {
      events.push(
        { type: 'vfx_beam', kind: 'glaive_gold_arc', from: optCenter, to: { ...adjDecepticon.pos } },
        { type: 'sound', sfx: 'silentSlash', unitId: 'npc_optimus_prime', cue: 'optimus_axe' }
      );
      damageBossAlly(state, adjDecepticon, 22, 'Энерго-топор Оптимуса Прайма', events);
      continue;
    }

    const rangedDecepticon = bossAllies.find((ba) => getPieceDistanceToPos(optimus, ba.pos).chebyshev <= 4);
    if (rangedDecepticon && (rangedDecepticon.hp <= 16 || bossAllies.length >= 2)) {
      events.push(
        { type: 'vfx_beam', kind: 'ironman_unibeam', from: optCenter, to: { ...rangedDecepticon.pos } },
        { type: 'sound', sfx: 'armCannon', unitId: 'npc_optimus_prime', cue: 'cyb_ironhide' }
      );
      damageBossAlly(state, rangedDecepticon, 16, 'Ионная пушка Оптимуса Прайма', events);
      continue;
    }

    const adjBossCell = bossCells.find((bc) => getPieceDistanceToPos(optimus, bc).chebyshev === 1);
    if (adjBossCell) {
      events.push(
        { type: 'vfx_beam', kind: 'glaive_gold_arc', from: optCenter, to: adjBossCell },
        { type: 'sound', sfx: 'silentSlash', unitId: 'npc_optimus_prime', cue: 'optimus_axe' }
      );
      damageBoss(state, 22, adjBossCell, 'Энерго-топор Оптимуса Прайма', events, {
        pierceShield: true,
      });
      continue;
    }

    // Step closer to Megatron onto a safe 2×2 position if not yet moved, then fire Ion Blaster!
    if (!movedThisTurn) {
      const curBossDist = distToBossFor(optimus.pos);
      const stepCands: Pos[] = [];
      for (const d of ALL_EIGHT_DIRS) {
        const p = { row: optimus.pos.row + d.row, col: optimus.pos.col + d.col };
        if (
          isFootprintFree(state, p, optW, optH, optimus.id) &&
          dangerScoreFor(p) === 0 &&
          keepsKingEscapeOpen(p) &&
          distToBossFor(p) < curBossDist
        ) {
          stepCands.push(p);
        }
      }
      stepCands.sort((a, b) => distToBossFor(a) - distToBossFor(b));
      if (stepCands.length > 0) {
        const from = { ...optimus.pos };
        optimus.pos = { ...stepCands[0] };
        events.push({ type: 'move', pieceId: optimus.id, from, to: { ...optimus.pos } });
      }
    }

    const finalCenter = getPieceCenter(optimus);
    const nearestBossCell = [...bossCells].sort(
      (a, b) => getPieceDistanceToPos(optimus, a).manhattan - getPieceDistanceToPos(optimus, b).manhattan
    )[0];
    if (nearestBossCell && getPieceDistanceToPos(optimus, nearestBossCell).chebyshev <= 4) {
      events.push(
        { type: 'vfx_beam', kind: 'ironman_unibeam', from: finalCenter, to: nearestBossCell },
        { type: 'sound', sfx: 'armCannon', unitId: 'npc_optimus_prime', cue: 'cyb_ironhide' }
      );
      damageBoss(state, 16, nearestBossCell, 'Ионная пушка Оптимуса Прайма', events);
    } else if (rangedDecepticon) {
      events.push(
        { type: 'vfx_beam', kind: 'ironman_unibeam', from: finalCenter, to: { ...rangedDecepticon.pos } },
        { type: 'sound', sfx: 'armCannon', unitId: 'npc_optimus_prime', cue: 'cyb_ironhide' }
      );
      damageBossAlly(state, rangedDecepticon, 16, 'Ионная пушка Оптимуса Прайма', events);
    }
  }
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

  // Step 1: Execute currently telegraphed boss attacks (unless Thanos is stunned from Snap interrupt!)
  const bossStunned = Boolean(boss.stunnedTurns && boss.stunnedTurns > 0);
  const currentTelegraphs = [...boss.telegraphs];
  boss.telegraphs = [];
  let wallAdvancedThisTurn = false;
  // Deduplicate cells across overlapping Gaster Blasters so intersection tiles deal 25 dmg ONCE (not 50!)
  const gasterResolvedCells = new Set<string>();

  if (bossStunned) {
    boss.stunnedTurns = Math.max(0, (boss.stunnedTurns ?? 1) - 1);
    events.push({
      type: 'floating_text',
      pos: { ...boss.pos },
      text: 'ОГЛУШЁН!',
      color: 'amber',
    });
    addLog(state, `${boss.name} оглушён после срыва Щелчка и пропускает атаки в этом раунде!`, 'ability');
  } else {
    for (const zone of currentTelegraphs) {
      if (state.winner) return;
      if (zone.kind === 'wall_advance') {
        wallAdvancedThisTurn = true;
      }
      resolveTelegraphZone(state, zone, events, gasterResolvedCells);
    }

    // Thanos Snap countdown resolution!
    if (!state.winner && boss.id === 'thanos' && boss.snapState === 'charging') {
      boss.snapTurnsLeft = Math.max(0, (boss.snapTurnsLeft ?? 1) - 1);
      if (boss.snapTurnsLeft <= 0) {
        executeThanosSnap(state, events);
      } else {
        const req = boss.snapDamageRequired ?? tuning.thanosSnapThreshold;
        const taken = boss.snapDamageTaken ?? 0;
        addLog(
          state,
          `Танос сжимает Перчатку Бесконечности! До Щелчка остался ${boss.snapTurnsLeft} ход (урон: ${taken}/${req})!`,
          'warning'
        );
      }
    }
  }

  if (state.winner) return;

  // Step 2: Minions & Canonical Boss Allies act!
  resolveMinionsTurn(state, events);
  if (state.winner) return;
  resolveBossAlliesTurn(state, events);
  if (state.winner) return;

  // Step 3: Boss between-attack actions (movement / summons / reinforcements / Wall advance countdown)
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
  } else if (boss.id === 'sidious') {
    executeSidiousBetweenTurn(state, events);
  } else if (boss.id === 'thanos' && !bossStunned) {
    executeThanosBetweenTurn(state, events);
  } else if (boss.id === 'megatron') {
    executeMegatronBetweenTurn(state, events);
  } else if (boss.id === 'king_kong') {
    executeKongBetweenTurn(state, events);
  } else if (boss.id === 'godzilla') {
    executeGodzillaBetweenTurn(state, events);
  } else if (boss.id === 'titan_cameraman') {
    executeTitanCameramanBetweenTurn(state, events);
  }

  if (state.winner) return;

  // Tick down Boss vulnerability debuffs (Eagle Mark & Glaive Curse) at end of Boss turn
  if ((boss.eagleMarkTurns ?? 0) > 0) {
    boss.eagleMarkTurns = Math.max(0, (boss.eagleMarkTurns ?? 0) - 1);
  }
  if ((boss.glaiveCurseTurns ?? 0) > 0) {
    boss.glaiveCurseTurns = Math.max(0, (boss.glaiveCurseTurns ?? 0) - 1);
  }

  // Step 4: Plan next turn's red telegraphs
  planNextBossTelegraphs(state);
}

/**
 * Helper used across telegraph resolvers:
 * 1. Deduplicates hits per piece ID so a 2×2 ally (Optimus Prime) takes damage AT MOST ONCE per salvo!
 * 2. Triggers Glitch Skibidi Hologram decoys (absorbs hit & blasts Boss for 20 piercing dmg!).
 * 3. Triggers Obi-Wan Force Reflection on ranged telegraphs (blocks hit & reflects 24 piercing dmg to Boss!).
 */
function applyBossTelegraphHitToCell(
  state: GameState,
  cell: Pos,
  damage: number,
  sourceLabel: string,
  hitPieceIds: Set<string>,
  events: GameEvent[],
  opts?: { isRanged?: boolean; pierceShields?: boolean }
): { hitPiece: Piece | null; reflected: boolean; absorbedByHologram: boolean } {
  const holo = (state.zones ?? []).find((z) => z.kind === 'glitch_hologram' && samePos(z.pos, cell));
  if (holo) {
    state.zones = state.zones.filter((z) => z.id !== holo.id);
    events.push(
      { type: 'vfx_burst', kind: 'rgb_glitch_burst', pos: { ...cell } },
      { type: 'floating_text', pos: { ...cell }, text: 'ГОЛОГРАММА: ВЗРЫВ!', color: 'violet' },
      { type: 'sound', sfx: 'explosion', cue: 'sk_glitch' }
    );
    if (state.boss) {
      const bPos = { row: state.boss.pos.row, col: state.boss.pos.col };
      events.push({ type: 'vfx_beam', kind: 'rgb_glitch_beam', from: { ...cell }, to: bPos });
      damageBoss(state, 20, bPos, 'Взрыв Глитч-голограммы', events, { pierceShield: true });
    }
    return { hitPiece: null, reflected: false, absorbedByHologram: true };
  }

  const unit = getPieceAt(state, cell);
  if (!unit || unit.isBossAlly) {
    return { hitPiece: null, reflected: false, absorbedByHologram: false };
  }
  if (hitPieceIds.has(unit.id)) {
    // 2×2 Optimus Prime already hit once by this salvo — NEVER apply 4× damage!
    return { hitPiece: null, reflected: false, absorbedByHologram: false };
  }
  hitPieceIds.add(unit.id);

  // Obi-Wan Force Reflection stance reflects first ranged boss telegraph back at Boss!
  if (opts?.isRanged && (unit.forceReflectTurns ?? 0) > 0) {
    unit.forceReflectTurns = 0;
    events.push(
      { type: 'vfx_burst', kind: 'force_reflect', pos: { ...unit.pos } },
      { type: 'floating_text', pos: { ...unit.pos }, text: 'ОТРАЖЕНИЕ СИЛЫ!', color: 'cyan' },
      { type: 'sound', sfx: 'laser', unitId: unit.unitId, cue: 'sw_saber_blue' }
    );
    if (state.boss) {
      const bPos = { row: state.boss.pos.row, col: state.boss.pos.col };
      events.push({ type: 'vfx_beam', kind: 'saber_blue_arc', from: { ...unit.pos }, to: bPos });
      damageBoss(state, 24, bPos, 'Отражение Силы Оби-Вана', events, { pierceShield: true });
    }
    return { hitPiece: unit, reflected: true, absorbedByHologram: false };
  }

  damageHeroInRaid(state, unit, damage, sourceLabel, events, false, {
    pierceShields: opts?.pierceShields,
  });
  return { hitPiece: unit, reflected: false, absorbedByHologram: false };
}

function resolveTelegraphZone(
  state: GameState,
  zone: TelegraphZone,
  events: GameEvent[],
  gasterResolvedCells: Set<string>
): void {
  const boss = state.boss;
  if (!boss) return;
  const hitPieceIds = new Set<string>();

  switch (zone.kind) {
    case 'eye_lunge': {
      events.push({ type: 'sound', sfx: 'bossRoar', bossId: 'eye_of_cthulhu', cue: 'boss_eye' });
      for (const cell of zone.cells) {
        const obs = getObstacleAt(state, cell);
        if (obs) {
          state.obstacles = state.obstacles.filter((o) => o.id !== obs.id);
          events.push({ type: 'floating_text', pos: cell, text: 'БЛОК!', color: 'violet' });
          continue;
        }
        applyBossTelegraphHitToCell(state, cell, zone.damage, 'Выпад Глаза Ктулху', hitPieceIds, events);
        if (state.winner) return;
      }
      break;
    }

    case 'eye_dash': {
      resolveEyePhase2Dash(state, zone, events);
      break;
    }

    case 'wall_laser': {
      events.push({ type: 'sound', sfx: 'bossLaser', bossId: 'wall_of_flesh', cue: 'boss_wall' });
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
        applyBossTelegraphHitToCell(state, cell, zone.damage, 'Лазер Стены Плоти', hitPieceIds, events, {
          isRanged: true,
        });
        if (state.winner) return;

        // Nightmare Scorched Lava: empty laser cells become impassable lava for 1 full player turn!
        // Softlock safety guard: never seal the last free exit directly adjacent to the King.
        const king = getRaidHeroes(state).find((p) => isKingUnit(p));
        const sealsKingLastExit = Boolean(
          king &&
            chebyshevDist(cell, king.pos) === 1 &&
            ALL_EIGHT_DIRS.filter((d) =>
              isCellFree(state, { row: king.pos.row + d.row, col: king.pos.col + d.col })
            ).length <= 2
        );
        if (
          nightmare &&
          !sealsKingLastExit &&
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
      events.push({ type: 'sound', sfx: 'bossLaser', bossId: 'sans', cue: 'boss_sans' });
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
        const res = applyBossTelegraphHitToCell(
          state,
          cell,
          zone.damage,
          'Гастер-бластер Санса',
          hitPieceIds,
          events,
          { isRanged: true }
        );
        if (state.winner) return;
        const hero = res.hitPiece;
        if (hero && !res.reflected) {
          const heroId = hero.id;
          // Nightmare Sans Karma (KR): surviving hit target takes -6 HP at start of next squad turn!
          if (isNightmareState(state)) {
            const survivor = state.pieces.find((p) => p.id === heroId);
            if (survivor && survivor.hp > 0 && !(survivor.quantumRealmTurns && survivor.quantumRealmTurns > 0)) {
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

    case 'sidious_lightning': {
      events.push({ type: 'sound', sfx: 'lightning', bossId: 'sidious', cue: 'boss_sidious' });
      const nightmare = isNightmareState(state);
      const tuning = getBossDifficultyTuning(nightmare ? 'nightmare' : 'normal');
      let electrifiedSpawned = 0;

      for (const cell of zone.cells) {
        if (state.winner) return;
        events.push({
          type: 'vfx_beam',
          kind: 'force_lightning',
          from: { ...boss.pos },
          to: { ...cell },
        });

        const obs = getObstacleAt(state, cell);
        if (obs) {
          state.obstacles = state.obstacles.filter((o) => o.id !== obs.id);
          events.push({ type: 'floating_text', pos: cell, text: 'ПОГЛОЩЕНО!', color: 'violet' });
          continue;
        }

        const res = applyBossTelegraphHitToCell(
          state,
          cell,
          zone.damage,
          'Цепная молния Сидиуса',
          hitPieceIds,
          events,
          { isRanged: true }
        );
        if (state.winner) return;
        const primaryHero = res.hitPiece;
        const hitIds = new Set<string>(primaryHero ? [primaryHero.id] : []);
        const shockCells: Pos[] = [cell];

        if (primaryHero && !res.reflected) {
          // Chain lightning jumps across adjacent player heroes (1 hop Normal, 2 hops Nightmare)
          let currentOrigin: Pos = { ...cell };
          const hopDamages = [scaleBossDamage(16, state), scaleBossDamage(13, state)];
          for (let hop = 0; hop < tuning.sidiousChainJumps; hop++) {
            if (state.winner) return;
            const adjacentHeroes = getRaidHeroes(state)
              .filter((h) => !hitIds.has(h.id) && chebyshevDist(h.pos, currentOrigin) === 1)
              .sort((a, b) => a.hp - b.hp);
            if (adjacentHeroes.length === 0) break;
            const nextTarget = adjacentHeroes[0];
            hitIds.add(nextTarget.id);
            const nextPos = { ...nextTarget.pos };
            events.push(
              { type: 'vfx_beam', kind: 'force_lightning', from: currentOrigin, to: nextPos },
              { type: 'floating_text', pos: nextPos, text: 'ЦЕПНАЯ МОЛНИЯ!', color: 'cyan' }
            );
            damageHeroInRaid(
              state,
              nextTarget,
              hopDamages[hop] ?? scaleBossDamage(13, state),
              'Перескок молнии Сидиуса',
              events
            );
            currentOrigin = nextPos;
            shockCells.push(nextPos);
          }
        }

        // Nightmare Force Storm: leave up to 2 electrified tiles (passable, -10 HP shock on step-in)
        if (nightmare) {
          for (const sc of shockCells) {
            if (electrifiedSpawned >= 2) break;
            if (
              !isBossAt(boss, sc) &&
              !(state.zones ?? []).some((z) => z.kind === 'electrified_tile' && samePos(z.pos, sc))
            ) {
              state.zones.push({
                id: nextUid(state, 'shock'),
                kind: 'electrified_tile',
                pos: { ...sc },
                owner: 'neutral',
                turnsRemaining: 2, // lasts 1 full squad turn
              });
              electrifiedSpawned += 1;
            }
          }
        }
      }

      if (electrifiedSpawned > 0) {
        addLog(
          state,
          `Шторм Силы: ${electrifiedSpawned} кл. наэлектризованы на 1 ход (⚡ -10 HP при заходе)!`,
          'warning'
        );
      }
      break;
    }

    case 'thanos_power': {
      events.push({ type: 'sound', sfx: 'explosion', bossId: 'thanos', cue: 'boss_thanos_snap' });
      for (const cell of zone.cells) {
        if (state.winner) return;
        events.push({ type: 'vfx_burst', kind: 'explosion', pos: { ...cell } });
        const obs = getObstacleAt(state, cell);
        if (obs) {
          state.obstacles = state.obstacles.filter((o) => o.id !== obs.id);
          continue;
        }
        applyBossTelegraphHitToCell(state, cell, zone.damage, 'Камень Силы Таноса', hitPieceIds, events, {
          isRanged: true,
        });
      }
      break;
    }

    case 'thanos_space': {
      events.push({ type: 'sound', sfx: 'waterWind', bossId: 'thanos', cue: 'boss_thanos_snap' });
      const bossCenter = { row: boss.pos.row + 0.5, col: boss.pos.col + 0.5 };
      for (const cell of zone.cells) {
        if (state.winner) return;
        events.push({ type: 'vfx_burst', kind: 'portal_warp', pos: { ...cell } });
        const res = applyBossTelegraphHitToCell(
          state,
          cell,
          zone.damage,
          'Камень Пространства Таноса',
          hitPieceIds,
          events,
          { isRanged: true }
        );
        if (state.winner) return;
        const hero = res.hitPiece;
        if (hero && !res.reflected) {
          const survivor = state.pieces.find((p) => p.id === hero.id);
          if (survivor && !isImmuneToKnockback(survivor, state)) {
            const dr = Math.sign(Math.round(bossCenter.row) - survivor.pos.row);
            const dc = Math.sign(Math.round(bossCenter.col) - survivor.pos.col);
            const pullPos = { row: survivor.pos.row + dr, col: survivor.pos.col + dc };
            if (isCellFree(state, pullPos)) {
              const orig = { ...survivor.pos };
              survivor.pos = pullPos;
              events.push(
                { type: 'move', pieceId: survivor.id, from: orig, to: pullPos },
                { type: 'floating_text', pos: pullPos, text: 'ПРИТЯНУТ!', color: 'cyan' }
              );
            }
          }
        }
      }
      break;
    }

    case 'thanos_reality': {
      events.push({ type: 'sound', sfx: 'obsidian', bossId: 'thanos', cue: 'boss_thanos_snap' });
      const existingDebris = state.obstacles.filter((o) => o.kind === 'reality_debris').length;
      let spawnedDebris = 0;
      const king = getRaidHeroes(state).find((p) => isKingUnit(p));
      for (const cell of zone.cells) {
        if (state.winner) return;
        events.push({ type: 'vfx_burst', kind: 'reality_warp', pos: { ...cell } });
        applyBossTelegraphHitToCell(state, cell, zone.damage, 'Камень Реальности Таноса', hitPieceIds, events, {
          isRanged: true,
        });
        if (state.winner) return;
        const blocksKingLastExit = Boolean(
          king &&
            chebyshevDist(cell, king.pos) === 1 &&
            ALL_EIGHT_DIRS.filter((d) =>
              isCellFree(state, { row: king.pos.row + d.row, col: king.pos.col + d.col })
            ).length <= 2
        );
        if (
          existingDebris + spawnedDebris < 3 &&
          !blocksKingLastExit &&
          isCellFree(state, cell)
        ) {
          state.obstacles.push({
            id: nextUid(state, 'debris'),
            pos: { ...cell },
            owner: 'neutral',
            turnsRemaining: 2,
            kind: 'reality_debris',
          });
          spawnedDebris += 1;
        }
      }
      if (spawnedDebris > 0) {
        addLog(
          state,
          `Камень Реальности исказил поле: появилось ${spawnedDebris} обломка на 2 хода!`,
          'boss'
        );
      }
      break;
    }

    case 'megatron_fusion': {
      const origin = { row: boss.pos.row + 1, col: boss.pos.col + 1 };
      const nightmare = isNightmareState(state);
      events.push({ type: 'sound', sfx: 'bossLaser', bossId: 'megatron', cue: 'boss_megatron' });
      let empPlaced = 0;

      for (const cell of zone.cells) {
        if (state.winner) break;
        events.push(
          { type: 'vfx_beam', kind: 'fusion_cannon', from: origin, to: cell },
          { type: 'vfx_burst', kind: 'explosion', pos: cell }
        );
        const obs = getObstacleAt(state, cell);
        if (obs) {
          state.obstacles = state.obstacles.filter((o) => o.id !== obs.id);
          continue;
        }
        const unit = getPieceAt(state, cell);
        if (unit && !unit.isBossAlly) {
          // Deduplicated via hitPieceIds: 2×2 Optimus Prime takes damage STRICTLY 1× per salvo!
          applyBossTelegraphHitToCell(
            state,
            cell,
            zone.damage,
            'Термоядерная пушка Мегатрона',
            hitPieceIds,
            events,
            { isRanged: true }
          );
        } else {
          // Also check Glitch hologram on empty cell
          const holoRes = applyBossTelegraphHitToCell(
            state,
            cell,
            zone.damage,
            'Термоядерная пушка Мегатрона',
            hitPieceIds,
            events,
            { isRanged: true }
          );
          if (
            !holoRes.absorbedByHologram &&
            nightmare &&
            empPlaced < 3 &&
            isCellFree(state, cell) &&
            !hasZoneKindAt(state, cell, 'emp_zone')
          ) {
            state.zones.push({
              id: nextUid(state, 'emp'),
              kind: 'emp_zone',
              pos: { ...cell },
              owner: 'neutral',
              turnsRemaining: 2, // ticks 2 -> 1 at end of finishBossRaidRound so it lasts 1 full squad turn!
            });
            empPlaced += 1;
          }
        }
      }
      if (nightmare && empPlaced > 0) {
        addLog(
          state,
          `Перегрузка термоядра Мегатрона оставила ${empPlaced} ЭМИ-зоны (+1 КД при заходе на 1 ход)!`,
          'warning'
        );
      }
      break;
    }

    case 'kong_leap': {
      events.push({ type: 'sound', sfx: 'bossRoar', bossId: 'king_kong', cue: 'boss_kong' });
      // Target 2x2 top-left is stored via axis/lineIndex or derived from first cell of landing
      const landRow = typeof zone.lineIndex === 'number' ? Math.floor(zone.lineIndex / 10) : boss.pos.row;
      const landCol = typeof zone.lineIndex === 'number' ? zone.lineIndex % 10 : boss.pos.col;
      const clampedR = Math.max(0, Math.min(4, landRow));
      const clampedC = Math.max(0, Math.min(6, landCol));
      const landingCells: Pos[] = [
        { row: clampedR, col: clampedC },
        { row: clampedR, col: clampedC + 1 },
        { row: clampedR + 1, col: clampedC },
        { row: clampedR + 1, col: clampedC + 1 },
      ];

      // Check whether landing 2x2 can safely hold Kong (push heroes out of landing cells!)
      boss.pos = { row: clampedR, col: clampedC };
      events.push(
        { type: 'vfx_burst', kind: 'gamma_smash', pos: { row: clampedR, col: clampedC } },
        { type: 'floating_text', pos: { row: clampedR, col: clampedC }, text: 'ПРЫЖОК ТИТАНА!', color: 'amber' }
      );

      for (const lc of landingCells) {
        const obs = getObstacleAt(state, lc);
        if (obs) {
          state.obstacles = state.obstacles.filter((o) => o.id !== obs.id);
        }
        const occupant = getPieceAt(state, lc);
        if (occupant && !occupant.isBossAlly) {
          const escape = findNearestFreeTile(state, lc);
          if (escape) occupant.pos = escape;
        }
      }

      const damagedIds = new Set<string>();
      for (const cell of zone.cells) {
        if (state.winner) break;
        events.push({ type: 'vfx_burst', kind: 'hit', pos: cell });
        const hero = getPieceAt(state, cell);
        if (hero && !hero.isBossAlly && !damagedIds.has(hero.id)) {
          damagedIds.add(hero.id);
          damageHeroInRaid(state, hero, zone.damage, 'Прыжок Титана (Кинг Конг)', events);
          const alive = state.pieces.find((p) => p.id === hero.id);
          if (alive && !isImmuneToKnockback(alive, state)) {
            const dr = Math.sign(alive.pos.row - (clampedR + 0.5)) || 1;
            const dc = Math.sign(alive.pos.col - (clampedC + 0.5));
            const pushed = { row: alive.pos.row + dr, col: alive.pos.col + dc };
            if (isCellFree(state, pushed)) {
              alive.pos = pushed;
              events.push({ type: 'floating_text', pos: pushed, text: 'ОТБРОШЕН!', color: 'amber' });
            }
          }
        }
      }
      addLog(state, `Кинг Конг совершил Прыжок Титана на ${formatCoord(boss.pos)}!`, 'boss');
      break;
    }

    case 'kong_boulder': {
      events.push({ type: 'sound', sfx: 'explosion', bossId: 'king_kong', cue: 'boss_kong' });
      const king = getRaidHeroes(state).find((p) => isKingUnit(p));
      let spawned = 0;
      const existingBoulders = () => state.obstacles.filter((o) => o.kind === 'boulder').length;

      for (const cell of zone.cells) {
        if (state.winner) break;
        events.push({ type: 'vfx_burst', kind: 'boulder_break', pos: cell });
        const hero = getPieceAt(state, cell);
        if (hero && !hero.isBossAlly) {
          applyBossTelegraphHitToCell(state, cell, zone.damage, 'Бросок валуна Кинг Конга', hitPieceIds, events, {
            isRanged: true,
          });
        } else if (existingBoulders() < 3 && isCellFree(state, cell)) {
          // King-exit softlock guard: never drop a boulder if it leaves the King with <2 free adjacent squares!
          let blocksKingExit = false;
          if (king && chebyshevDist(king.pos, cell) <= 1) {
            let otherFree = 0;
            for (const d of ALL_EIGHT_DIRS) {
              const adj = { row: king.pos.row + d.row, col: king.pos.col + d.col };
              if (!samePos(adj, cell) && isCellFree(state, adj)) otherFree += 1;
            }
            if (otherFree < 2) blocksKingExit = true;
          }
          if (!blocksKingExit) {
            state.obstacles.push({
              id: nextUid(state, 'boulder'),
              pos: { ...cell },
              owner: 'neutral',
              turnsRemaining: 3, // ticks 3 -> 2 at end of finishBossRaidRound so it lasts 2 full squad turns!
              kind: 'boulder',
            });
            spawned += 1;
          }
        }
      }
      if (spawned > 0) {
        addLog(
          state,
          `Кинг Конг обрушил ${spawned} каменных глыб (разбейте пробивной атакой или подождите 2 хода)!`,
          'boss'
        );
      }
      break;
    }

    case 'kong_axe': {
      const origin = { row: boss.pos.row + 1, col: boss.pos.col + 1 };
      events.push(
        { type: 'sound', sfx: 'bossRoar', bossId: 'king_kong', cue: 'boss_kong' },
        { type: 'floating_text', pos: origin, text: 'БОЕВОЙ ТОПОР!', color: 'amber' }
      );
      for (const cell of zone.cells) {
        if (state.winner) break;
        events.push(
          { type: 'vfx_beam', kind: 'glaive_slash', from: origin, to: cell },
          { type: 'vfx_burst', kind: 'explosion', pos: cell }
        );
        const obs = getObstacleAt(state, cell);
        if (obs) {
          state.obstacles = state.obstacles.filter((o) => o.id !== obs.id);
        }
        applyBossTelegraphHitToCell(state, cell, zone.damage, 'Боевой топор Кинг Конга', hitPieceIds, events, {
          pierceShields: true,
        });
      }
      break;
    }

    case 'godzilla_atomic_breath': {
      const origin = { row: boss.pos.row + 1, col: boss.pos.col };
      const nightmare = isNightmareState(state);
      // Alpha Scales drop once the atomic breath discharges
      boss.alphaScalesActive = false;
      events.push(
        { type: 'sound', sfx: 'bossLaser', bossId: 'godzilla', cue: 'boss_godzilla' },
        { type: 'floating_text', pos: origin, text: 'АТОМНОЕ ДЫХАНИЕ!', color: 'cyan' }
      );
      let spawnedRad = 0;
      const king = getRaidHeroes(state).find((p) => isKingUnit(p));
      for (const cell of zone.cells) {
        if (state.winner) break;
        events.push(
          { type: 'vfx_beam', kind: 'atomic_breath', from: origin, to: cell, width: 1.45 },
          { type: 'vfx_burst', kind: 'thermonuclear', pos: cell }
        );
        const obs = getObstacleAt(state, cell);
        if (obs) {
          state.obstacles = state.obstacles.filter((o) => o.id !== obs.id);
        }
        const hero = getPieceAt(state, cell);
        if (hero && !hero.isBossAlly) {
          applyBossTelegraphHitToCell(
            state,
            cell,
            zone.damage,
            'Атомное дыхание Годзиллы',
            hitPieceIds,
            events,
            { isRanged: true, pierceShields: true }
          );
        } else if (
          isCellFree(state, cell) &&
          !hasZoneKindAt(state, cell, 'radiation_zone') &&
          spawnedRad < (nightmare ? 5 : 4)
        ) {
          // Leave King an exit tile if adjacent
          const tooCloseToKing = king && samePos(king.pos, cell);
          if (!tooCloseToKing) {
            state.zones.push({
              id: nextUid(state, 'rad'),
              kind: 'radiation_zone',
              pos: { ...cell },
              owner: 'neutral',
              // +1 because finishBossRaidRound decrements right after boss turn
              turnsRemaining: nightmare ? 3 : 2,
            });
            spawnedRad += 1;
          }
        }
      }
      if (spawnedRad > 0) {
        addLog(
          state,
          `Атомное дыхание Годзиллы оставило ${spawnedRad} радиоактивных зон (${nightmare ? '2 хода, -8 HP' : '1 ход, -6 HP'})!`,
          'boss'
        );
      }
      break;
    }

    case 'godzilla_tail_sweep': {
      const origin = { row: boss.pos.row + 1, col: boss.pos.col + 1 };
      events.push(
        { type: 'sound', sfx: 'bossRoar', bossId: 'godzilla', cue: 'boss_godzilla' },
        { type: 'floating_text', pos: origin, text: 'УДАР ХВОСТОМ!', color: 'amber' }
      );
      for (const cell of zone.cells) {
        if (state.winner) break;
        events.push({ type: 'vfx_burst', kind: 'gamma_smash', pos: cell });
        const res = applyBossTelegraphHitToCell(
          state,
          cell,
          zone.damage,
          'Удар хвостом Годзиллы',
          hitPieceIds,
          events
        );
        const hero = res.hitPiece;
        if (hero && !state.winner && state.pieces.some((p) => p.id === hero.id) && !isImmuneToKnockback(hero, state)) {
          const dr = Math.sign(hero.pos.row - (boss.pos.row + 0.5));
          const dc = Math.sign(hero.pos.col - (boss.pos.col + 0.5));
          const pushPos = { row: hero.pos.row + (dr || 1), col: hero.pos.col + dc };
          if (inBounds(pushPos) && isCellFree(state, pushPos)) {
            const oldP = { ...hero.pos };
            hero.pos = pushPos;
            events.push({ type: 'move', pieceId: hero.id, from: oldP, to: pushPos });
          }
        }
      }
      break;
    }

    case 'godzilla_thermonuclear': {
      const origin = { row: boss.pos.row + 1, col: boss.pos.col + 1 };
      events.push(
        { type: 'sound', sfx: 'explosion', bossId: 'godzilla', cue: 'boss_godzilla' },
        { type: 'vfx_burst', kind: 'thermonuclear', pos: origin },
        { type: 'floating_text', pos: origin, text: 'ТЕРМОЯДЕРНЫЙ ИМПУЛЬС!', color: 'cyan' }
      );
      for (const cell of zone.cells) {
        if (state.winner) break;
        events.push({ type: 'vfx_burst', kind: 'thermonuclear', pos: cell });
        const obs = getObstacleAt(state, cell);
        if (obs) {
          state.obstacles = state.obstacles.filter((o) => o.id !== obs.id);
        }
        applyBossTelegraphHitToCell(state, cell, zone.damage, 'Термоядерный импульс Годзиллы', hitPieceIds, events);
      }
      break;
    }

    case 'cameraman_hammer': {
      const origin = { row: boss.pos.row + 1, col: boss.pos.col + 1 };
      events.push(
        { type: 'sound', sfx: 'explosion', bossId: 'titan_cameraman', cue: 'boss_titan_cameraman' },
        { type: 'floating_text', pos: origin, text: 'ТИТАН-МОЛОТ!', color: 'amber' }
      );
      for (const cell of zone.cells) {
        if (state.winner) break;
        events.push({ type: 'vfx_burst', kind: 'gamma_smash', pos: cell });
        const obs = getObstacleAt(state, cell);
        if (obs) {
          state.obstacles = state.obstacles.filter((o) => o.id !== obs.id);
          events.push({ type: 'floating_text', pos: cell, text: 'СНЕСЕНО!', color: 'amber' });
        }
        const res = applyBossTelegraphHitToCell(
          state,
          cell,
          zone.damage,
          'Удар Титан-молотом',
          hitPieceIds,
          events
        );
        const hero = res.hitPiece;
        if (hero && !state.winner && state.pieces.some((p) => p.id === hero.id) && !isImmuneToKnockback(hero, state)) {
          const pushPos = { row: hero.pos.row + 1, col: hero.pos.col };
          if (inBounds(pushPos) && isCellFree(state, pushPos)) {
            const oldP = { ...hero.pos };
            hero.pos = pushPos;
            events.push({ type: 'move', pieceId: hero.id, from: oldP, to: pushPos });
          }
        }
      }
      break;
    }

    case 'cameraman_core_beam': {
      const origin = { row: boss.pos.row + 1, col: boss.pos.col };
      const nightmare = isNightmareState(state);
      events.push(
        { type: 'sound', sfx: 'bossLaser', bossId: 'titan_cameraman', cue: 'boss_titan_cameraman' },
        { type: 'floating_text', pos: origin, text: 'ЛУЧ ИЗ ЯДРА!', color: 'cyan' }
      );
      let spawnedBurn = 0;
      for (const cell of zone.cells) {
        if (state.winner) break;
        events.push(
          { type: 'vfx_beam', kind: 'core_beam', from: origin, to: cell, width: 1.35 },
          { type: 'vfx_burst', kind: 'lens_flash', pos: cell }
        );
        const obs = getObstacleAt(state, cell);
        if (obs) {
          state.obstacles = state.obstacles.filter((o) => o.id !== obs.id);
        }
        const hero = getPieceAt(state, cell);
        if (hero && !hero.isBossAlly) {
          applyBossTelegraphHitToCell(
            state,
            cell,
            zone.damage,
            'Луч из ядра Титана Камерамена',
            hitPieceIds,
            events,
            { isRanged: true }
          );
        } else if (
          nightmare &&
          isCellFree(state, cell) &&
          !hasZoneKindAt(state, cell, 'core_burn_zone') &&
          spawnedBurn < 4
        ) {
          state.zones.push({
            id: nextUid(state, 'burn'),
            kind: 'core_burn_zone',
            pos: { ...cell },
            owner: 'neutral',
            // +1 so it survives 1 full player turn after finishBossRaidRound tick
            turnsRemaining: 2,
          });
          spawnedBurn += 1;
        }
      }
      if (spawnedBurn > 0) {
        addLog(
          state,
          `Луч ядра Титана Камерамена выжег ${spawnedBurn} клеток (1 ход: -8 HP и +1 КД при заходе)!`,
          'boss'
        );
      }
      break;
    }

    case 'cameraman_lens_flash': {
      const origin = { row: boss.pos.row + 1, col: boss.pos.col + 1 };
      events.push(
        { type: 'sound', sfx: 'lightning', bossId: 'titan_cameraman', cue: 'boss_titan_cameraman' },
        { type: 'vfx_burst', kind: 'lens_flash', pos: origin },
        { type: 'floating_text', pos: origin, text: 'ВСПЫШКА ОБЪЕКТИВА!', color: 'cyan' }
      );
      for (const cell of zone.cells) {
        if (state.winner) break;
        events.push({ type: 'vfx_burst', kind: 'lens_flash', pos: cell });
        const res = applyBossTelegraphHitToCell(
          state,
          cell,
          zone.damage,
          'Вспышка объектива Титана Камерамена',
          hitPieceIds,
          events,
          { isRanged: true }
        );
        const hero = res.hitPiece;
        if (
          hero &&
          !res.reflected &&
          !state.winner &&
          state.pieces.some((p) => p.id === hero.id) &&
          !(hero.quantumRealmTurns && hero.quantumRealmTurns > 0)
        ) {
          hero.stunnedTurns = Math.max(hero.stunnedTurns ?? 0, 2); // +1 so 1 full player turn after tick
          events.push({ type: 'floating_text', pos: { ...hero.pos }, text: 'ОСЛЕПЛЁН!', color: 'cyan' });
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
  const caughtHeroes = getRaidHeroes(state).filter((p) => p.pos.row === newRow);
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

    const heroes = getRaidHeroes(state);
    if (heroes.length === 0) continue;

    // Find nearest hero
    const sortedHeroes = [...heroes].sort(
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
 * AI controller for Canonical Boss Allies (`isBossAlly: true`, e.g. Stormtroopers/Sith for Sidious,
 * Black Order lieutenants for Thanos). Uses real chess movement & calibrated signature abilities!
 */
function resolveBossAlliesTurn(state: GameState, events: GameEvent[]): void {
  const friendlyTargetsForOrder = getAllFriendlyRaidUnits(state);
  const alliesSnapshot = [...getBossAllies(state)].sort((a, b) => {
    const distA =
      friendlyTargetsForOrder.length > 0
        ? Math.min(...friendlyTargetsForOrder.map((h) => manhattanDist(a.pos, h.pos)))
        : 0;
    const distB =
      friendlyTargetsForOrder.length > 0
        ? Math.min(...friendlyTargetsForOrder.map((h) => manhattanDist(b.pos, h.pos)))
        : 0;
    return distA - distB;
  });
  let actionsTaken = 0;
  for (const snap of alliesSnapshot) {
    if (state.winner || actionsTaken >= 2) return;
    const ally = state.pieces.find((p) => p.id === snap.id && p.isBossAlly);
    if (!ally) continue;

    if (ally.frozenTurns > 0 || (ally.stunnedTurns ?? 0) > 0) {
      addLog(state, `${getPieceDef(ally).name} обездвижен и пропускает ход.`, 'info');
      continue;
    }
    actionsTaken += 1;

    const heroes = getAllFriendlyRaidUnits(state);
    if (heroes.length === 0) continue;

    const unitId = resolvePieceUnitId(ally);
    const def = getPieceDef(ally);
    const focusOptimus =
      state.boss?.id === 'megatron' && isNightmareState(state);
    const sortedHeroes = [...heroes].sort((a, b) => {
      const dA = getPieceDistanceToPos(a, ally.pos).manhattan;
      const dB = getPieceDistanceToPos(b, ally.pos).manhattan;
      if (focusOptimus) {
        const aOpt = a.isPlayerAlly && dA <= 5 ? 0 : 1;
        const bOpt = b.isPlayerAlly && dB <= 5 ? 0 : 1;
        if (aOpt !== bOpt) return aOpt - bOpt;
      }
      const dDiff = dA - dB;
      if (dDiff !== 0) return dDiff;
      return a.hp - b.hp;
    });
    const nearestHero = sortedHeroes[0];

    // 1. Try signature ranged/tactical ability if off cooldown and in range (calibrated lieutenant damage)
    let usedAbility = false;
    const tryCastLineShot = (
      abilityId: keyof Piece['cooldowns'],
      range: number,
      cd: number,
      dmg: number,
      beam: 'blaster_bolt' | 'saber_throw' | 'energy_spear' | 'glaive_slash' | 'chain_pull',
      sfx: 'armCannon' | 'silentSlash' | 'laser' | 'harpoon' | 'sniperShot',
      label: string
    ): boolean => {
      if ((ally.cooldowns[abilityId] ?? 0) > 0) return false;
      for (const dir of ALL_EIGHT_DIRS) {
        for (let step = 1; step <= range; step++) {
          const p = { row: ally.pos.row + dir.row * step, col: ally.pos.col + dir.col * step };
          if (!inBounds(p)) break;
          if (getObstacleAt(state, p) || isBossAt(state.boss, p)) break;
          const occ = getPieceAt(state, p);
          if (occ) {
            if (!occ.isBossAlly && occ.team === 'white') {
              ally.cooldowns[abilityId] = cd;
              events.push(
                { type: 'vfx_beam', kind: beam, from: { ...ally.pos }, to: { ...p } },
                { type: 'sound', sfx }
              );
              damageHeroInRaid(state, occ, dmg, label, events);
              return true;
            }
            break;
          }
        }
      }
      return false;
    };

    if (unitId === 'sw_stormtrooper') {
      usedAbility = tryCastLineShot(
        'sw_blaster_shot',
        2,
        3,
        scaleBossDamage(10, state),
        'blaster_bolt',
        'armCannon',
        'Бластер Штурмовика'
      );
    } else if (unitId === 'vader') {
      usedAbility = tryCastLineShot(
        'saber_throw',
        3,
        4,
        scaleBossDamage(12, state),
        'saber_throw',
        'silentSlash',
        'Бросок меча Вейдера'
      );
    } else if (unitId === 'bo_proxima') {
      usedAbility = tryCastLineShot(
        'bo_energy_spear',
        3,
        4,
        scaleBossDamage(11, state),
        'energy_spear',
        'laser',
        'Копьё Проксимы Миднайт'
      );
    } else if (unitId === 'bo_ebony_maw') {
      usedAbility = tryCastLineShot(
        'bo_shard_barrage',
        3,
        4,
        scaleBossDamage(11, state),
        'glaive_slash',
        'sniperShot',
        'Осколки Эбони Мо'
      );
    } else if (unitId === 'bo_cull' && (ally.cooldowns.bo_hammer_slam ?? 0) === 0) {
      const adjHeroes = heroes.filter((h) => chebyshevDist(h.pos, ally.pos) === 1);
      if (adjHeroes.length >= 1) {
        ally.cooldowns.bo_hammer_slam = 4;
        events.push(
          { type: 'vfx_burst', kind: 'explosion', pos: { ...ally.pos } },
          { type: 'sound', sfx: 'explosion' }
        );
        for (const h of adjHeroes) {
          if (state.winner) break;
          damageHeroInRaid(state, h, scaleBossDamage(12, state), 'Молот Кулла Обсидиана', events);
        }
        usedAbility = true;
      }
    } else if (unitId === 'bo_corvus' && (ally.cooldowns.bo_shadow_strike ?? 0) === 0) {
      const closeTarget = sortedHeroes.find((h) => chebyshevDist(h.pos, ally.pos) <= 2);
      if (closeTarget) {
        ally.cooldowns.bo_shadow_strike = 4;
        events.push(
          { type: 'vfx_beam', kind: 'glaive_slash', from: { ...ally.pos }, to: { ...closeTarget.pos } },
          { type: 'sound', sfx: 'silentSlash' }
        );
        damageHeroInRaid(state, closeTarget, scaleBossDamage(12, state), 'Теневой удар Корвуса', events);
        usedAbility = true;
      }
    } else if (unitId === 'sw_maul' && (ally.cooldowns.sw_dark_rage ?? 0) === 0) {
      const closeTarget = sortedHeroes.find((h) => chebyshevDist(h.pos, ally.pos) <= 2);
      if (closeTarget) {
        ally.cooldowns.sw_dark_rage = 4;
        events.push(
          { type: 'vfx_beam', kind: 'saber_throw', from: { ...ally.pos }, to: { ...closeTarget.pos } },
          { type: 'sound', sfx: 'silentSlash' }
        );
        damageHeroInRaid(state, closeTarget, scaleBossDamage(12, state), 'Тёмная ярость Мола', events);
        usedAbility = true;
      }
    } else if (unitId === 'cyb_vehicon') {
      usedAbility = tryCastLineShot(
        'cyb_plasma_shot',
        3,
        3,
        scaleBossDamage(9, state),
        'blaster_bolt',
        'armCannon',
        'Плазменный выстрел Вехикона'
      );
    } else if (unitId === 'cyb_starscream') {
      usedAbility = tryCastLineShot(
        'cyb_null_ray',
        4,
        4,
        scaleBossDamage(11, state),
        'energy_spear',
        'laser',
        'Нуль-лучи Старскрима'
      );
    } else if (unitId === 'cyb_shockwave' && (ally.cooldowns.cyb_orbital_beam ?? 0) === 0) {
      const targetUnit = sortedHeroes.find((h) => chebyshevDist(h.pos, ally.pos) <= 4);
      if (targetUnit) {
        ally.cooldowns.cyb_orbital_beam = 4;
        events.push(
          { type: 'vfx_beam', kind: 'orbital_beam', from: { ...ally.pos }, to: { ...targetUnit.pos } },
          { type: 'sound', sfx: 'laser' }
        );
        damageHeroInRaid(state, targetUnit, scaleBossDamage(12, state), 'Орбитальный луч Шоквейва', events);
        usedAbility = true;
      }
    }

    if (usedAbility || state.winner) continue;

    // 2. Otherwise compute chess-pattern attacks & advances (capped at 2 tiles per step for sliders so they don't teleport across board)
    const attackTargets: Piece[] = [];
    const moveCells: Pos[] = [];

    if (ally.type === 'knight') {
      for (const d of KNIGHT_DELTAS) {
        const p = { row: ally.pos.row + d.row, col: ally.pos.col + d.col };
        if (!inBounds(p)) continue;
        const occ = getPieceAt(state, p);
        if (occ && !occ.isBossAlly) attackTargets.push(occ);
        else if (isCellFree(state, p)) moveCells.push(p);
      }
    } else if (ally.type === 'pawn' || ally.type === 'king') {
      for (const d of ALL_EIGHT_DIRS) {
        const p = { row: ally.pos.row + d.row, col: ally.pos.col + d.col };
        if (!inBounds(p)) continue;
        const occ = getPieceAt(state, p);
        if (occ && !occ.isBossAlly) attackTargets.push(occ);
        else if (isCellFree(state, p)) moveCells.push(p);
      }
    } else {
      const dirs =
        ally.type === 'rook' ? ORTHO_DIRS : ally.type === 'bishop' ? DIAG_DIRS : ALL_EIGHT_DIRS;
      for (const d of dirs) {
        for (let step = 1; step <= 2; step++) {
          const p = { row: ally.pos.row + d.row * step, col: ally.pos.col + d.col * step };
          if (!inBounds(p) || getObstacleAt(state, p) || isBossAt(state.boss, p)) break;
          const occ = getPieceAt(state, p);
          if (occ) {
            if (!occ.isBossAlly) attackTargets.push(occ);
            break;
          }
          if (isCellFree(state, p)) moveCells.push(p);
          else break;
        }
      }
    }

    if (attackTargets.length > 0) {
      attackTargets.sort((a, b) => a.hp - b.hp);
      const victim = attackTargets[0];
      events.push(
        { type: 'bounce_attack', pieceId: ally.id, from: { ...ally.pos }, target: { ...victim.pos } },
        { type: 'sound', sfx: 'capture' }
      );
      damageHeroInRaid(state, victim, ally.attack, def.name, events);
    } else if (moveCells.length > 0) {
      moveCells.sort(
        (a, b) => manhattanDist(a, nearestHero.pos) - manhattanDist(b, nearestHero.pos)
      );
      const dest = moveCells[0];
      const prev = { ...ally.pos };
      ally.pos = dest;
      events.push({ type: 'move', pieceId: ally.id, from: prev, to: dest });
    }
  }
}

function executeSidiousBetweenTurn(state: GameState, events: GameEvent[]): void {
  const boss = state.boss;
  if (!boss || boss.id !== 'sidious') return;
  const nightmare = isNightmareState(state);
  const tuning = getBossDifficultyTuning(nightmare ? 'nightmare' : 'normal');
  const heroes = getRaidHeroes(state);

  // Teleport to a safe cell in upper/mid rows (0..4) at tactical distance 2..4 from heroes
  const candidates: Pos[] = [];
  for (let r = 0; r <= 4; r++) {
    for (let c = 0; c < BOARD_SIZE; c++) {
      const p = { row: r, col: c };
      if (samePos(p, boss.pos) || !isCellFree(state, p)) continue;
      if ((state.zones ?? []).some((z) => z.kind === 'electrified_tile' && samePos(z.pos, p))) continue;
      candidates.push(p);
    }
  }
  if (candidates.length > 0) {
    const scored = candidates.map((p) => {
      const minD = heroes.length > 0 ? Math.min(...heroes.map((h) => manhattanDist(p, h.pos))) : 3;
      const idealPenalty = Math.abs(minD - 3);
      return { p, score: idealPenalty };
    });
    scored.sort((a, b) => a.score - b.score);
    const pool = scored.slice(0, Math.min(5, scored.length)).map((x) => x.p);
    const prev = { ...boss.pos };
    boss.pos = pickRandom(state, pool);
    events.push(
      { type: 'vfx_burst', kind: 'phase_shift', pos: prev },
      { type: 'vfx_burst', kind: 'phase_shift', pos: { ...boss.pos } },
      { type: 'sound', sfx: 'dodge' }
    );
  }

  // Canonical Star Wars reinforcements (Stormtroopers + Sith Lieutenants Vader / Maul)
  const activeAllies = getBossAllies(state);
  if (boss.phase === 2 && !boss.phase2ReinforcementSpawned) {
    boss.phase2ReinforcementSpawned = true;
    const hasVader = activeAllies.some((a) => resolvePieceUnitId(a) === 'vader');
    const eliteUnit: UnitId = hasVader ? 'sw_maul' : 'vader';
    if (activeAllies.length < tuning.sidiousMaxAllies) {
      spawnCanonicalBossAlly(
        state,
        eliteUnit,
        [{ row: 2, col: 2 }, { row: 2, col: 5 }, { row: 1, col: 2 }, { row: 1, col: 5 }],
        nightmare ? 26 : 24,
        nightmare ? 11 : 10,
        events
      );
    }
  }

  const alliesNow = getBossAllies(state);
  if (boss.phase === 2 && nightmare) {
    // Nightmare Order 66: either call reinforcement up to cap OR Force-pull 1 non-King hero 1 tile closer!
    if (alliesNow.length < Math.min(2, tuning.sidiousMaxAllies)) {
      spawnCanonicalBossAlly(
        state,
        'sw_stormtrooper',
        [{ row: 2, col: 0 }, { row: 2, col: 7 }, { row: 3, col: 1 }, { row: 3, col: 6 }],
        22,
        10,
        events
      );
    } else {
      const pullable = heroes.filter(
        (h) => !isKingUnit(h) && !isImmuneToKnockback(h, state) && manhattanDist(h.pos, boss.pos) >= 2
      );
      if (pullable.length > 0) {
        const victim = pickRandom(state, pullable);
        const dr = Math.sign(boss.pos.row - victim.pos.row);
        const dc = Math.sign(boss.pos.col - victim.pos.col);
        const pullPos = { row: victim.pos.row + dr, col: victim.pos.col + dc };
        if (isCellFree(state, pullPos)) {
          const orig = { ...victim.pos };
          victim.pos = pullPos;
          events.push(
            { type: 'move', pieceId: victim.id, from: orig, to: pullPos },
            { type: 'floating_text', pos: pullPos, text: 'ПРИКАЗ 66!', color: 'violet' }
          );
          addLog(
            state,
            `Приказ 66: Дарт Сидиус притянул ${getPieceDef(victim).name} Силой на ${formatCoord(pullPos)}!`,
            'boss'
          );
        }
      }
    }
  } else if (boss.turnCounter % 2 === 0 && alliesNow.length < tuning.sidiousMaxAllies) {
    spawnCanonicalBossAlly(
      state,
      'sw_stormtrooper',
      [{ row: 2, col: 1 }, { row: 2, col: 6 }, { row: 1, col: 0 }, { row: 1, col: 7 }],
      nightmare ? 24 : 22,
      nightmare ? 12 : 11,
      events
    );
  }
}

function executeThanosBetweenTurn(state: GameState, events: GameEvent[]): void {
  const boss = state.boss;
  if (!boss || boss.id !== 'thanos') return;
  const nightmare = isNightmareState(state);
  const tuning = getBossDifficultyTuning(nightmare ? 'nightmare' : 'normal');

  // Subtle 2x2 repositioning on Space Stone turns toward center/upper-mid board
  if ((boss.stoneCycleIndex ?? 0) % 3 === 1) {
    const validStarts: Pos[] = [];
    for (const d of ORTHO_DIRS) {
      const nr = boss.pos.row + d.row;
      const nc = boss.pos.col + d.col;
      if (nr < 0 || nr + 2 > 5 || nc < 0 || nc + 2 > BOARD_SIZE) continue;
      let clear = true;
      for (let r = nr; r < nr + 2; r++) {
        for (let c = nc; c < nc + 2; c++) {
          const p = { row: r, col: c };
          if (isBossAt(boss, p)) continue;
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
      boss.pos = pickRandom(state, validStarts);
    }
  }

  // Phase 2 Canonical Black Order reinforcement (Corvus Glaive on P2 entry; Nightmare Ebony Maw / Outrider on turn % 4)
  if (boss.phase === 2 && !boss.phase2ReinforcementSpawned) {
    boss.phase2ReinforcementSpawned = true;
    const activeAllies = getBossAllies(state);
    if (activeAllies.length < tuning.thanosMaxAllies) {
      spawnCanonicalBossAlly(
        state,
        'bo_corvus',
        [{ row: 2, col: 2 }, { row: 2, col: 5 }, { row: 1, col: 1 }, { row: 1, col: 6 }],
        nightmare ? 24 : 22,
        nightmare ? 11 : 10,
        events
      );
    }
  } else if (
    nightmare &&
    boss.phase === 2 &&
    boss.snapState !== 'charging' &&
    boss.turnCounter % 4 === 0 &&
    getBossAllies(state).length < Math.min(2, tuning.thanosMaxAllies)
  ) {
    const extraUnit: UnitId = getBossAllies(state).some((a) => resolvePieceUnitId(a) === 'bo_ebony_maw')
      ? 'bo_outrider'
      : 'bo_ebony_maw';
    spawnCanonicalBossAlly(
      state,
      extraUnit,
      [{ row: 2, col: 0 }, { row: 2, col: 7 }, { row: 1, col: 0 }, { row: 1, col: 7 }],
      extraUnit === 'bo_ebony_maw' ? 22 : 20,
      10,
      events
    );
  }

  // Nightmare Phase 2 Time Stone: every 3rd turn adds +1 CD to nearest non-King heroes within range 4
  if (nightmare && boss.phase === 2 && boss.turnCounter % 3 === 0) {
    const heroes = getRaidHeroes(state)
      .filter((h) => !isKingUnit(h) && chebyshevDist(h.pos, boss.pos) <= 4)
      .sort((a, b) => manhattanDist(a.pos, boss.pos) - manhattanDist(b.pos, boss.pos))
      .slice(0, 2);
    for (const h of heroes) {
      let increased = false;
      for (const k of Object.keys(h.cooldowns) as Array<keyof Piece['cooldowns']>) {
        const val = h.cooldowns[k];
        if (typeof val === 'number' && val > 0) {
          h.cooldowns[k] = val + 1;
          increased = true;
        }
      }
      if (!increased) {
        const firstAct = getPieceDef(h).abilities.find((a) => a.type === 'active');
        if (firstAct) h.cooldowns[firstAct.id] = 1;
      }
      events.push(
        { type: 'vfx_burst', kind: 'time_stop', pos: { ...h.pos } },
        { type: 'floating_text', pos: { ...h.pos }, text: '⏳ +1 КД', color: 'lime' }
      );
    }
    if (heroes.length > 0) {
      addLog(
        state,
        `Камень Времени Таноса исказил время: ${heroes.map((h) => getPieceDef(h).name).join(', ')} получили +1 к КД!`,
        'warning'
      );
    }
  }

  boss.stoneCycleIndex = ((boss.stoneCycleIndex ?? 0) + 1) % 3;
}

function executeThanosSnap(state: GameState, events: GameEvent[]): void {
  const boss = state.boss;
  if (!boss) return;
  boss.snapState = 'fired';
  boss.snapTurnsLeft = 0;

  events.push(
    { type: 'vfx_burst', kind: 'infinity_snap', pos: { ...boss.pos } },
    { type: 'floating_text', pos: { ...boss.pos }, text: 'ЩЕЛЧОК ТАНОСА!', color: 'amber' },
    { type: 'sound', sfx: 'bossRoar' },
    { type: 'sound', sfx: 'explosion' }
  );

  const heroes = getRaidHeroes(state);
  const nonKings = heroes.filter((h) => !isKingUnit(h));
  const eraseCount = nonKings.length > 0 ? Math.max(1, Math.floor(nonKings.length / 2)) : 0;

  const shuffled = [...nonKings].sort(() => nextRandom(state) - 0.5);
  const doomed = shuffled.slice(0, eraseCount);

  for (const victim of doomed) {
    if (state.winner) return;
    const live = state.pieces.find((p) => p.id === victim.id);
    if (!live) continue;
    events.push({ type: 'vfx_burst', kind: 'infinity_snap', pos: { ...live.pos } });
    // Massive Snap damage (respects Corvus Glaive / Obi-Wan Jedi Guard shield!)
    damageHeroInRaid(state, live, live.maxHp + 20, 'Щелчок Таноса', events);
  }

  // King takes a fair non-lethal 40% maxHp shockwave (never instant-killing a healthy King!)
  const king = getRaidHeroes(state).find((h) => isKingUnit(h));
  if (king && !state.winner && king.hp > 1) {
    const kingShock = Math.min(Math.round(king.maxHp * 0.4), king.hp - 1);
    if (kingShock > 0) {
      damageHeroInRaid(state, king, kingShock, 'Ударная волна Щелчка', events);
    }
  }

  addLog(
    state,
    `ЩЕЛЧОК ТАНОСА СРАБОТАЛ! Половина отряда (${doomed.length} героев) стёрта в пыль!`,
    'defeat'
  );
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
          const heroInRange = getRaidHeroes(state).find((p) => isKingUnit(p)) ?? getRaidHeroes(state)[0];
          const pivotCol = heroInRange ? heroInRange.pos.col : Math.min(6, Math.max(1, boss.pos.col + 1));
          for (let r = Math.max(0, boss.pos.row - 2); r <= Math.min(BOARD_SIZE - 1, boss.pos.row + 3); r++) {
            addCrossCell({ row: r, col: pivotCol });
          }
        } else {
          // Vertical dash -> perpendicular horizontal slash across hero row or mid-board
          const kingOrHero = getRaidHeroes(state).find((p) => isKingUnit(p)) ?? getRaidHeroes(state)[0];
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
    const eligibleHeroes = getRaidHeroes(state).filter((p) => p.pos.row >= minLaserRow);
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
    const raidHeroes = getRaidHeroes(state);
    const king = raidHeroes.find((p) => isKingUnit(p));
    const otherHeroes = raidHeroes.filter((p) => !isKingUnit(p));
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
        raidHeroes.length > 0 ? pickRandom(state, raidHeroes) : { pos: { row: 6, col: 4 } };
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
    return;
  }

  if (boss.id === 'sidious') {
    const heroes = getRaidHeroes(state);
    const strikeCount = boss.phase === 2 ? 2 : 1;
    const lightningDmg = scaleBossDamage(22, state);
    const picked: Pos[] = [];

    // Prefer heroes who have adjacent allies (forces player to spread formation!)
    const ranked = [...heroes].sort((a, b) => {
      const adjA = heroes.filter((o) => o.id !== a.id && chebyshevDist(o.pos, a.pos) === 1).length;
      const adjB = heroes.filter((o) => o.id !== b.id && chebyshevDist(o.pos, b.pos) === 1).length;
      if (adjA !== adjB) return adjB - adjA;
      return nextRandom(state) - 0.5;
    });

    for (const h of ranked) {
      if (picked.length >= strikeCount) break;
      if (!picked.some((p) => samePos(p, h.pos))) {
        picked.push({ ...h.pos });
      }
    }
    if (picked.length === 0) {
      picked.push({ row: 6, col: 4 });
    }

    boss.telegraphs.push({
      id: nextUid(state, 'tele'),
      kind: 'sidious_lightning',
      cells: picked,
      damage: lightningDmg,
      label: `Цепная молния Силы (${lightningDmg} ур. + перескок)`,
    });

    const hopsLabel = tuning.sidiousChainJumps === 2 ? 'до 2 перескоков + ⚡ ТОК' : '1 перескок на соседа';
    boss.nextIntentText = `Цепная молния по ${picked.map((p) => formatCoord(p)).join(' и ')} (${lightningDmg} ур., ${hopsLabel})!`;
    return;
  }

  if (boss.id === 'thanos') {
    const heroes = getRaidHeroes(state);
    const cycle = (boss.stoneCycleIndex ?? 0) % 3;
    const anchorHero =
      heroes.length > 0 ? pickRandom(state, heroes) : { pos: { row: 6, col: 4 } };

    if (cycle === 0) {
      // Power Stone: 3x2 blast zone centered near a hero
      const startR = Math.max(boss.pos.row + 2, Math.min(BOARD_SIZE - 2, anchorHero.pos.row - 1));
      const startC = Math.max(0, Math.min(BOARD_SIZE - 3, anchorHero.pos.col - 1));
      const cells: Pos[] = [];
      for (let r = startR; r < startR + 2; r++) {
        for (let c = startC; c < startC + 3; c++) {
          const p = { row: r, col: c };
          if (inBounds(p) && !isBossAt(boss, p)) cells.push(p);
        }
      }
      const dmg = scaleBossDamage(20, state);
      boss.telegraphs.push({
        id: nextUid(state, 'tele'),
        kind: 'thanos_power',
        cells,
        damage: dmg,
        label: `Камень Силы (${dmg} ур.)`,
      });
      boss.nextIntentText =
        boss.snapState === 'charging'
          ? `🫰 ЩЕЛЧОК (${boss.snapDamageTaken ?? 0}/${boss.snapDamageRequired ?? tuning.thanosSnapThreshold}, ${boss.snapTurnsLeft}х) + Камень Силы!`
          : `Камень Силы: мощная ударная волна (${dmg} ур.)!`;
    } else if (cycle === 1) {
      // Space Stone: gravity vortex on 3-4 cells targeting heroes
      const cells: Pos[] = [];
      const used = new Set<string>();
      const shuffled = [...heroes].sort(() => nextRandom(state) - 0.5);
      for (const h of shuffled.slice(0, 2)) {
        used.add(posKey(h.pos));
        cells.push({ ...h.pos });
      }
      for (const d of ORTHO_DIRS) {
        if (cells.length >= 4) break;
        const cand = { row: anchorHero.pos.row + d.row, col: anchorHero.pos.col + d.col };
        if (inBounds(cand) && !isBossAt(boss, cand) && !used.has(posKey(cand))) {
          used.add(posKey(cand));
          cells.push(cand);
        }
      }
      const dmg = scaleBossDamage(16, state);
      boss.telegraphs.push({
        id: nextUid(state, 'tele'),
        kind: 'thanos_space',
        cells,
        damage: dmg,
        label: `Камень Пространства (${dmg} ур. + притяжение)`,
      });
      boss.nextIntentText =
        boss.snapState === 'charging'
          ? `🫰 ЩЕЛЧОК (${boss.snapDamageTaken ?? 0}/${boss.snapDamageRequired ?? tuning.thanosSnapThreshold}, ${boss.snapTurnsLeft}х) + Камень Пространства!`
          : `Камень Пространства: притяжение героев (${dmg} ур.)!`;
    } else {
      // Reality Stone: 3-4 cells warping empty squares into Reality Debris
      const cells: Pos[] = [];
      const used = new Set<string>();
      const count = 3 + tuning.extraTelegraphCount;
      for (const h of [...heroes].sort(() => nextRandom(state) - 0.5).slice(0, 2)) {
        used.add(posKey(h.pos));
        cells.push({ ...h.pos });
      }
      const candidates: Pos[] = [];
      for (let r = Math.min(7, boss.pos.row + 2); r < BOARD_SIZE; r++) {
        for (let c = 0; c < BOARD_SIZE; c++) {
          const p = { row: r, col: c };
          if (!used.has(posKey(p)) && !isBossAt(boss, p)) candidates.push(p);
        }
      }
      while (cells.length < count && candidates.length > 0) {
        const idx = Math.floor(nextRandom(state) * candidates.length);
        cells.push(candidates.splice(idx, 1)[0]);
      }
      const dmg = scaleBossDamage(16, state);
      boss.telegraphs.push({
        id: nextUid(state, 'tele'),
        kind: 'thanos_reality',
        cells,
        damage: dmg,
        label: `Камень Реальности (${dmg} ур. + обломки)`,
      });
      boss.nextIntentText =
        boss.snapState === 'charging'
          ? `🫰 ЩЕЛЧОК (${boss.snapDamageTaken ?? 0}/${boss.snapDamageRequired ?? tuning.thanosSnapThreshold}, ${boss.snapTurnsLeft}х) + Камень Реальности!`
          : `Камень Реальности: обломки на пустых клетках (${dmg} ур.)!`;
    }
    return;
  }

  if (boss.id === 'megatron') {
    const targets = getAllFriendlyRaidUnits(state);
    const anchor = targets.length > 0 ? pickRandom(state, targets) : { pos: { row: 6, col: 4 } };
    const widthCols = boss.phase === 2 ? 4 : 3;
    const startR = Math.max(boss.pos.row + 2, Math.min(BOARD_SIZE - 2, anchor.pos.row - 1));
    const startC = Math.max(0, Math.min(BOARD_SIZE - widthCols, anchor.pos.col - 1));
    const cells: Pos[] = [];
    for (let r = startR; r < startR + 2; r++) {
      for (let c = startC; c < startC + widthCols; c++) {
        const p = { row: r, col: c };
        if (inBounds(p) && !isBossAt(boss, p)) cells.push(p);
      }
    }
    const fusionDmg = scaleBossDamage(boss.phase === 2 ? 25 : 22, state);
    boss.telegraphs.push({
      id: nextUid(state, 'tele'),
      kind: 'megatron_fusion',
      cells,
      damage: fusionDmg,
      label: `Термоядерная пушка (${fusionDmg} ур.${tuning.difficulty === 'nightmare' ? ' + ЭМИ' : ''})`,
    });
    const shieldTxt =
      (boss.cyberShieldTurns ?? 0) > 0 ? ` • Кибер-щит (${boss.cyberShieldTurns}х)` : '';
    boss.nextIntentText = `Залп Термоядерной пушки (${fusionDmg} ур.${tuning.difficulty === 'nightmare' ? ', оставит ЭМИ' : ''})${shieldTxt}!`;
    return;
  }

  if (boss.id === 'king_kong') {
    const heroes = getRaidHeroes(state);
    const nightmare = tuning.difficulty === 'nightmare';
    const cycle = boss.stoneCycleIndex ?? 0;
    const useAxe =
      boss.phase === 2 &&
      ((boss.kongAxeCooldown ?? 0) <= 0);

    if (useAxe) {
      // Phase 2 Battle Axe: 2 adjacent vertical columns sweeping toward heroes (pierces shields!)
      const targetHero = heroes.length > 0 ? pickRandom(state, heroes) : { pos: { row: 6, col: 4 } };
      const colA = Math.max(0, Math.min(BOARD_SIZE - 2, targetHero.pos.col));
      const colB = colA + 1;
      const cells: Pos[] = [];
      for (let r = Math.max(2, boss.pos.row + 1); r < BOARD_SIZE; r++) {
        for (const c of [colA, colB]) {
          const p = { row: r, col: c };
          if (inBounds(p) && !isBossAt(boss, p)) cells.push(p);
        }
      }
      const axeDmg = scaleBossDamage(26, state);
      boss.telegraphs.push({
        id: nextUid(state, 'tele'),
        kind: 'kong_axe',
        cells,
        damage: axeDmg,
        label: `Боевой топор (пробивает щиты, ${axeDmg} ур.)`,
      });
      boss.kongAxeCooldown = nightmare ? 1 : 2;
      boss.nextIntentText = `ФАЗА 2: Удар Боевым топором по вертикалям ${String.fromCharCode(97 + colA)}-${String.fromCharCode(97 + colB)} (${axeDmg} ур., пробивает щиты)!`;
      return;
    }

    if (cycle % 2 === 0) {
      // Titan Leap: pick a 2x2 landing zone on rows 1..3 (avoiding crushing King directly) + shockwave ring
      const king = heroes.find((p) => isKingUnit(p));
      const candidates: Pos[] = [];
      for (let r = 1; r <= 3; r++) {
        for (let c = 1; c <= 5; c++) {
          if (r === boss.pos.row && c === boss.pos.col) continue;
          const overlapsKing =
            king &&
            king.pos.row >= r &&
            king.pos.row < r + 2 &&
            king.pos.col >= c &&
            king.pos.col < c + 2;
          if (!overlapsKing) candidates.push({ row: r, col: c });
        }
      }
      const landing = candidates.length > 0 ? pickRandom(state, candidates) : { row: 2, col: 3 };
      const cells: Pos[] = [];
      const seen = new Set<string>();
      const pushCell = (p: Pos) => {
        const k = posKey(p);
        if (inBounds(p) && !seen.has(k)) {
          seen.add(k);
          cells.push(p);
        }
      };
      // Landing footprint + front shockwave row
      for (let r = landing.row; r < landing.row + 2; r++) {
        for (let c = landing.col; c < landing.col + 2; c++) {
          pushCell({ row: r, col: c });
        }
      }
      for (let c = landing.col - 1; c <= landing.col + 2; c++) {
        pushCell({ row: landing.row + 2, col: c });
      }
      // Nightmare Seismic Aftershock: extra flanking fracture cells
      if (nightmare) {
        pushCell({ row: landing.row + 1, col: landing.col - 1 });
        pushCell({ row: landing.row + 1, col: landing.col + 2 });
        pushCell({ row: landing.row + 3, col: landing.col });
        pushCell({ row: landing.row + 3, col: landing.col + 1 });
      }
      const leapDmg = scaleBossDamage(21, state);
      boss.telegraphs.push({
        id: nextUid(state, 'tele'),
        kind: 'kong_leap',
        cells,
        damage: leapDmg,
        lineIndex: landing.row * 10 + landing.col,
        label: `Прыжок Титана (${leapDmg} ур. + отталкивание)`,
      });
      boss.nextIntentText = nightmare
        ? `Прыжок Титана на ${formatCoord(landing)} + Сейсмический афтершок (${leapDmg} ур.)!`
        : `Прыжок Титана на ${formatCoord(landing)} с ударной волной (${leapDmg} ур.)!`;
    } else {
      // Boulder Throw: 3 cells (at least 1 adjacent to Kong for Nightmare shrapnel counterplay!)
      const cells: Pos[] = [];
      const used = new Set<string>();
      const addBoulderCell = (p: Pos) => {
        const k = posKey(p);
        if (inBounds(p) && !isBossAt(boss, p) && !used.has(k)) {
          used.add(k);
          cells.push(p);
        }
      };
      // 1 cell adjacent to Kong (below Kong) -> ideal shrapnel opportunity!
      const adjBelow: Pos[] = [
        { row: boss.pos.row + 2, col: boss.pos.col },
        { row: boss.pos.row + 2, col: boss.pos.col + 1 },
      ].filter((p) => inBounds(p));
      if (adjBelow.length > 0) {
        addBoulderCell(pickRandom(state, adjBelow));
      }
      // 2 cells targeting heroes or mid-board
      const shuffledHeroes = [...heroes].sort(() => nextRandom(state) - 0.5);
      for (const h of shuffledHeroes) {
        if (cells.length >= 3) break;
        addBoulderCell({ ...h.pos });
      }
      const boulderDmg = scaleBossDamage(18, state);
      boss.telegraphs.push({
        id: nextUid(state, 'tele'),
        kind: 'kong_boulder',
        cells,
        damage: boulderDmg,
        label: `Бросок валунов (${boulderDmg} ур. + глыбы)`,
      });
      boss.nextIntentText = nightmare
        ? `Бросок каменных глыб (${boulderDmg} ур.) — разбей валун рядом с Конгом ради -18 HP осколками!`
        : `Бросок каменных глыб на поле (${boulderDmg} ур.)!`;
    }
    return;
  }

  if (boss.id === 'godzilla') {
    const heroes = getRaidHeroes(state);
    const nightmare = tuning.difficulty === 'nightmare';
    const cycle = boss.stoneCycleIndex ?? 0;
    const king = heroes.find((p) => isKingUnit(p));
    const useAtomic =
      boss.phase === 1
        ? cycle % 2 === 0
        : nightmare
          ? cycle % 2 === 0
          : cycle % 3 === 0;
    const useThermonuclear =
      boss.phase === 2 && !useAtomic && (nightmare ? cycle % 4 === 1 : cycle % 3 === 1);

    if (useAtomic) {
      // Wide 2-column piercing Atomic Breath targeting King or squad center
      const anchorCol = king ? king.pos.col : 3;
      const colA = Math.max(0, Math.min(BOARD_SIZE - 2, anchorCol));
      const colB = colA + 1;
      const cells: Pos[] = [];
      for (let r = boss.pos.row + 2; r < BOARD_SIZE; r++) {
        for (const c of [colA, colB]) {
          const p = { row: r, col: c };
          if (inBounds(p) && !isBossAt(boss, p)) cells.push(p);
        }
      }
      const breathDmg = scaleBossDamage(26, state);
      boss.alphaScalesActive = nightmare;
      boss.telegraphs.push({
        id: nextUid(state, 'tele'),
        kind: 'godzilla_atomic_breath',
        cells,
        damage: breathDmg,
        label: `Атомное дыхание (${breathDmg} ур. + радиация)`,
      });
      boss.nextIntentText = nightmare
        ? `Атомное дыхание по колонкам ${String.fromCharCode(97 + colA)}-${String.fromCharCode(97 + colB)} (${breathDmg} ур.) • Чешуя Альфы (-25%)!`
        : `Атомное дыхание по колонкам ${String.fromCharCode(97 + colA)}-${String.fromCharCode(97 + colB)} (${breathDmg} ур. + радиация)!`;
    } else if (useThermonuclear) {
      // Phase 2 Thermonuclear Pulse: ring of radius 2 around Godzilla's 2x2 body
      boss.alphaScalesActive = false;
      const cells: Pos[] = [];
      const seen = new Set<string>();
      const bossCells = getBossCells(boss);
      for (let r = 0; r < BOARD_SIZE; r++) {
        for (let c = 0; c < BOARD_SIZE; c++) {
          const p = { row: r, col: c };
          if (isBossAt(boss, p)) continue;
          const minDist = Math.min(...bossCells.map((bc) => chebyshevDist(bc, p)));
          if (minDist >= 1 && minDist <= 2) {
            const k = posKey(p);
            if (!seen.has(k)) {
              seen.add(k);
              cells.push(p);
            }
          }
        }
      }
      const pulseDmg = scaleBossDamage(27, state);
      boss.telegraphs.push({
        id: nextUid(state, 'tele'),
        kind: 'godzilla_thermonuclear',
        cells,
        damage: pulseDmg,
        label: `Термоядерный импульс (${pulseDmg} ур.)`,
      });
      boss.nextIntentText = `ФАЗА 2: Термоядерный импульс радиуса 2 вокруг Годзиллы (${pulseDmg} ур.)!`;
    } else {
      // Tail Sweep: circular sweep around Godzilla's 2x2 body (radius 1)
      boss.alphaScalesActive = false;
      const cells: Pos[] = [];
      const bossCells = getBossCells(boss);
      for (let r = 0; r < BOARD_SIZE; r++) {
        for (let c = 0; c < BOARD_SIZE; c++) {
          const p = { row: r, col: c };
          if (isBossAt(boss, p)) continue;
          const minDist = Math.min(...bossCells.map((bc) => chebyshevDist(bc, p)));
          if (minDist === 1) cells.push(p);
        }
      }
      const tailDmg = scaleBossDamage(22, state);
      boss.telegraphs.push({
        id: nextUid(state, 'tele'),
        kind: 'godzilla_tail_sweep',
        cells,
        damage: tailDmg,
        label: `Удар хвостом (${tailDmg} ур. + отталкивание)`,
      });
      boss.nextIntentText = `Круговой Удар хвостом вокруг корпуса (${tailDmg} ур. + отталкивание)!`;
    }
    return;
  }

  if (boss.id === 'titan_cameraman') {
    const heroes = getRaidHeroes(state);
    const nightmare = tuning.difficulty === 'nightmare';
    const cycle = boss.stoneCycleIndex ?? 0;
    const king = heroes.find((p) => isKingUnit(p));
    const mod = cycle % 3;

    if (mod === 0) {
      // Titan Hammer: 3x2 zone right in front of Titan Cameraman
      const startC = Math.max(0, Math.min(BOARD_SIZE - 3, boss.pos.col));
      const startR = Math.min(BOARD_SIZE - 2, boss.pos.row + 2);
      const cells: Pos[] = [];
      for (let r = startR; r < Math.min(BOARD_SIZE, startR + 2); r++) {
        for (let c = startC; c < startC + 3; c++) {
          const p = { row: r, col: c };
          if (inBounds(p) && !isBossAt(boss, p)) cells.push(p);
        }
      }
      const hammerDmg = scaleBossDamage(24, state);
      boss.telegraphs.push({
        id: nextUid(state, 'tele'),
        kind: 'cameraman_hammer',
        cells,
        damage: hammerDmg,
        label: `Титан-молот (${hammerDmg} ур. + отталкивание)`,
      });
      boss.nextIntentText = `Удар Титан-молотом перед корпусом (${hammerDmg} ур. + снос преград)!`;
    } else if (mod === 1) {
      // Core Beam: scorching cyan beam across a full column (or row) targeting a hero
      const targetHero = king && nextRandom(state) < 0.65 ? king : heroes.length > 0 ? pickRandom(state, heroes) : { pos: { row: 6, col: 4 } };
      const col = targetHero.pos.col;
      const cells: Pos[] = [];
      for (let r = boss.pos.row + 2; r < BOARD_SIZE; r++) {
        const p = { row: r, col };
        if (inBounds(p) && !isBossAt(boss, p)) cells.push(p);
      }
      // In Phase 2 or Nightmare add 1 adjacent side cell near target for extra pressure
      if (boss.phase === 2 || nightmare) {
        const sideCol = col + 1 < BOARD_SIZE ? col + 1 : col - 1;
        for (let r = Math.max(boss.pos.row + 2, targetHero.pos.row - 1); r <= Math.min(BOARD_SIZE - 1, targetHero.pos.row + 1); r++) {
          const p = { row: r, col: sideCol };
          if (inBounds(p) && !isBossAt(boss, p)) cells.push(p);
        }
      }
      const beamDmg = scaleBossDamage(25, state);
      boss.telegraphs.push({
        id: nextUid(state, 'tele'),
        kind: 'cameraman_core_beam',
        cells,
        damage: beamDmg,
        label: `Луч из ядра (${beamDmg} ур.${nightmare ? ' + ожог' : ''})`,
      });
      boss.nextIntentText = nightmare
        ? `Перегрузка ядра: синий луч по колонке ${String.fromCharCode(97 + col)} (${beamDmg} ур. + выжженная линия)!`
        : `Луч из ядра по колонке ${String.fromCharCode(97 + col)} (${beamDmg} ур.)!`;
    } else {
      // Lens Flash: blinding flash within radius 2 around Titan Cameraman
      const cells: Pos[] = [];
      const bossCells = getBossCells(boss);
      for (let r = 0; r < BOARD_SIZE; r++) {
        for (let c = 0; c < BOARD_SIZE; c++) {
          const p = { row: r, col: c };
          if (isBossAt(boss, p)) continue;
          const minDist = Math.min(...bossCells.map((bc) => chebyshevDist(bc, p)));
          if (minDist >= 1 && minDist <= 2 && r >= boss.pos.row) {
            cells.push(p);
          }
        }
      }
      const flashDmg = scaleBossDamage(16, state);
      boss.telegraphs.push({
        id: nextUid(state, 'tele'),
        kind: 'cameraman_lens_flash',
        cells,
        damage: flashDmg,
        label: `Вспышка объектива (${flashDmg} ур. + ослепление 1х)`,
      });
      boss.nextIntentText = `Вспышка объектива вокруг Титана (${flashDmg} ур. + ослепление — уйдите с телеграфа)!`;
    }
  }
}

function executeMegatronBetweenTurn(state: GameState, events: GameEvent[]): void {
  const boss = state.boss;
  if (!boss || boss.id !== 'megatron') return;
  const nightmare = isNightmareState(state);
  const tuning = getBossDifficultyTuning(nightmare ? 'nightmare' : 'normal');

  if ((boss.cyberShieldTurns ?? 0) > 0) {
    boss.cyberShieldTurns = Math.max(0, (boss.cyberShieldTurns ?? 1) - 1);
  }
  const shieldPeriod = nightmare && boss.phase === 2 ? 2 : 3;
  if ((boss.cyberShieldTurns ?? 0) === 0 && boss.turnCounter % shieldPeriod === 0) {
    boss.cyberShieldTurns = 2;
    events.push(
      { type: 'vfx_burst', kind: 'cyber_shield', pos: { ...boss.pos } },
      { type: 'floating_text', pos: { ...boss.pos }, text: 'КИБЕР-ЩИТ!', color: 'violet' },
      { type: 'sound', sfx: 'obsidian' }
    );
    addLog(
      state,
      'Мегатрон активировал Кибер-щит (-45% непробивного урона на 2 хода — бейте Матрицей или пробитием)!',
      'boss'
    );
  }

  // Phase 2 Shockwave reinforcement & periodic Decepticons
  const currentAllies = getBossAllies(state).length;
  if (boss.phase === 2 && !boss.phase2ReinforcementSpawned && currentAllies < tuning.megatronMaxAllies) {
    boss.phase2ReinforcementSpawned = true;
    spawnCanonicalBossAlly(
      state,
      'cyb_shockwave',
      [{ row: 2, col: 0 }, { row: 2, col: 7 }, { row: 3, col: 1 }, { row: 3, col: 6 }],
      nightmare ? 28 : 26,
      nightmare ? 12 : 11,
      events
    );
  } else if (boss.turnCounter % 4 === 0 && currentAllies < tuning.megatronMaxAllies) {
    const unitToSpawn: UnitId = nextRandom(state) < 0.55 ? 'cyb_vehicon' : 'cyb_starscream';
    spawnCanonicalBossAlly(
      state,
      unitToSpawn,
      [{ row: 2, col: 1 }, { row: 2, col: 6 }, { row: 3, col: 0 }, { row: 3, col: 7 }],
      unitToSpawn === 'cyb_starscream' ? (nightmare ? 26 : 24) : nightmare ? 24 : 22,
      unitToSpawn === 'cyb_starscream' ? 11 : 10,
      events
    );
  }
}

function executeKongBetweenTurn(state: GameState, _events: GameEvent[]): void {
  const boss = state.boss;
  if (!boss || boss.id !== 'king_kong') return;
  boss.stoneCycleIndex = (boss.stoneCycleIndex ?? 0) + 1;
  if (boss.phase === 2 && (boss.kongAxeCooldown ?? 0) > 0) {
    boss.kongAxeCooldown = Math.max(0, (boss.kongAxeCooldown ?? 1) - 1);
  }
}

function executeGodzillaBetweenTurn(state: GameState, events: GameEvent[]): void {
  const boss = state.boss;
  if (!boss || boss.id !== 'godzilla') return;
  boss.stoneCycleIndex = (boss.stoneCycleIndex ?? 0) + 1;
  // Godzilla slowly stalks horizontally along rows 1..2 toward squad center without crushing heroes
  const heroes = getRaidHeroes(state);
  const avgCol =
    heroes.length > 0
      ? Math.round(heroes.reduce((s, h) => s + h.pos.col, 0) / heroes.length)
      : 3;
  const targetCol = Math.max(1, Math.min(BOARD_SIZE - 3, avgCol - 1));
  const stepCol = Math.sign(targetCol - boss.pos.col);
  if (stepCol !== 0) {
    const nextPos = { row: boss.pos.row, col: boss.pos.col + stepCol };
    const blocked = [
      nextPos,
      { row: nextPos.row, col: nextPos.col + 1 },
      { row: nextPos.row + 1, col: nextPos.col },
      { row: nextPos.row + 1, col: nextPos.col + 1 },
    ].some((cell) => {
      const p = getPieceAt(state, cell);
      return Boolean(p && !isBossAt(boss, cell));
    });
    if (!blocked) {
      boss.pos = nextPos;
      events.push({ type: 'sound', sfx: 'move' });
    }
  }
}

function executeTitanCameramanBetweenTurn(state: GameState, events: GameEvent[]): void {
  const boss = state.boss;
  if (!boss || boss.id !== 'titan_cameraman') return;
  boss.stoneCycleIndex = (boss.stoneCycleIndex ?? 0) + 1;
  const nightmare = isNightmareState(state);

  // Nightmare Phase 2: Jetpack Dash reposition before Hammer turn (never overlaps King or heroes!)
  if (nightmare && boss.phase === 2 && (boss.stoneCycleIndex ?? 0) % 3 === 0) {
    const heroes = getRaidHeroes(state);
    const king = heroes.find((p) => isKingUnit(p));
    const candidates: Pos[] = [];
    for (let r = 1; r <= 3; r++) {
      for (let c = 1; c <= 5; c++) {
        if (r === boss.pos.row && c === boss.pos.col) continue;
        const cells = [
          { row: r, col: c },
          { row: r, col: c + 1 },
          { row: r + 1, col: c },
          { row: r + 1, col: c + 1 },
        ];
        const overlapsAnyHero = cells.some((cell) => Boolean(getPieceAt(state, cell)));
        if (!overlapsAnyHero) {
          candidates.push({ row: r, col: c });
        }
      }
    }
    if (candidates.length > 0) {
      candidates.sort((a, b) => {
        const da = king ? Math.abs(a.col - king.pos.col) + Math.abs(a.row - 2) : 0;
        const db = king ? Math.abs(b.col - king.pos.col) + Math.abs(b.row - 2) : 0;
        return da - db;
      });
      boss.pos = candidates[0];
      events.push(
        { type: 'vfx_burst', kind: 'phase_shift', pos: { ...boss.pos } },
        { type: 'floating_text', pos: { ...boss.pos }, text: 'РЕАКТИВНЫЙ РЫВОК!', color: 'cyan' },
        { type: 'sound', sfx: 'shadowStep' }
      );
      addLog(
        state,
        `Титан Камерамен совершил реактивный рывок на ${formatCoord(boss.pos)} перед замахом молота!`,
        'boss'
      );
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

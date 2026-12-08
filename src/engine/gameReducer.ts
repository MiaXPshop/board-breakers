import { executeAbilityOnState, getAbilityAvailability } from './abilities';
import {
  addLog,
  chebyshevDist,
  cloneState,
  formatCoord,
  getAllFriendlyRaidUnits,
  getBoardSize,
  getBossAllies,
  getBossAllyAt,
  getMinionAt,
  getNeutralAt,
  getObstacleAt,
  getPieceAt,
  getRaidHeroes,
  inBounds,
  isBossAt,
  isCellFree,
  normalizeFacing,
  samePos,
} from './board';
import {
  createBossRaidSquad,
  createInitialBoss,
  executeBossTurn,
  executePlayerNpcAlliesTurn,
  seedInitialBossTelegraphs,
} from './bosses';
import { getActiveAbilities, getPieceDef } from './characters';
import {
  damageBoss,
  damageBossAlly,
  damageHeroInRaid,
  damageMinion,
  eliminateChessPiece,
  getHulkGammaRageBonus,
  isArmorPiercingUnit,
  isImmuneToSlowAndTraps,
  tryBlockControlWithKrypton,
} from './combat';
import {
  createStandardFactionPieces,
  createUnitPiece,
  isKingUnit,
  resolvePieceUnitId,
} from './factions';
import {
  executeCorpseLure,
  getCorpseCommandTargets,
  tickMadnessEndOfTurn,
} from './factions/madnessLogic';
import { promoteScoutToSpy, tickTurretsForTeam } from './factions/tf2Logic';
import { getLegalMoves, isKingThreatened } from './moves';
import {
  ActionResult,
  BoardSize,
  BossDifficulty,
  BossId,
  ChessMatchOptions,
  DEFAULT_MATCH_MODIFIERS,
  FactionId,
  GameAction,
  GameEvent,
  GameMode,
  GameState,
  MatchModifiers,
  MatchStats,
  Piece,
  Pos,
  Team,
  TeamMatchStats,
} from './types';

function createEmptyTeamMatchStats(): TeamMatchStats {
  return {
    captures: 0,
    abilitiesUsed: 0,
    abilityCounts: {},
    livesLost: 0,
    furyTriggers: 0,
    kingSaves: 0,
  };
}

export function createEmptyMatchStats(startedAt = Date.now()): MatchStats {
  return {
    startedAt,
    endedAt: null,
    randomEventsTriggered: 0,
    eventCounts: {},
    byTeam: {
      white: createEmptyTeamMatchStats(),
      black: createEmptyTeamMatchStats(),
    },
  };
}

export type BoardEventTurnHook = (
  state: GameState,
  endingTeam: Team,
  nextTeam: Team,
  events: GameEvent[]
) => void;

export type ZoneStepHook = (
  state: GameState,
  piece: Piece,
  pos: Pos,
  events: GameEvent[]
) => void;

let boardEventTurnHook: BoardEventTurnHook | null = null;
let zoneStepHook: ZoneStepHook | null = null;

export function registerBoardEventHooks(
  turnHook: BoardEventTurnHook,
  stepHook: ZoneStepHook
): void {
  boardEventTurnHook = turnHook;
  zoneStepHook = stepHook;
}

/**
 * Checks whether `team` has ANY legal move or usable active ability (softlock protection!).
 */
export function hasAnyLegalAction(state: GameState, team: Team = state.activeTeam): boolean {
  if (state.winner) return false;
  if (state.mode === 'boss_raid') return true;
  if (state.activeTeam !== team) return false;

  for (const piece of state.pieces) {
    if (piece.team !== team) continue;
    if (state.lockedPieceId && state.lockedPieceId !== piece.id) continue;
    if (getLegalMoves(state, piece).length > 0) return true;
    const actives = getActiveAbilities(piece);
    for (const ab of actives) {
      if (getAbilityAvailability(state, piece, ab.id).canUse) return true;
    }
  }

  // Neutral corpse command is also a valid action if a corpse has at least one legal target
  if (
    !state.lockedPieceId &&
    (state.neutrals ?? []).some((n) => {
      if (n.kind !== 'corpse') return false;
      const t = getCorpseCommandTargets(state, n, team);
      return t.moveCells.length > 0 || t.attackCells.length > 0;
    })
  ) {
    return true;
  }

  return false;
}

export function createChessGame(
  mode: Extract<GameMode, 'chess_ai' | 'chess_pvp' | 'chess_online'>,
  seedOrOptions: number | ChessMatchOptions = Date.now() >>> 0
): GameState {
  const opts: ChessMatchOptions =
    typeof seedOrOptions === 'number' ? { seed: seedOrOptions } : seedOrOptions;

  const boardSize: BoardSize = opts.customSetup?.boardSize ?? opts.boardSize ?? 8;
  const whiteFaction: FactionId = opts.whiteFaction ?? 'crossover';
  const blackFaction: FactionId = opts.blackFaction ?? 'crossover';
  const hasMadnessContext =
    whiteFaction === 'madness' ||
    blackFaction === 'madness' ||
    Boolean(opts.modifiers?.madnessRules);
  const resolvedCorpsesEnabled =
    typeof opts.modifiers?.corpsesEnabled === 'boolean'
      ? opts.modifiers.corpsesEnabled
      : hasMadnessContext;
  const modifiers: MatchModifiers = {
    ...DEFAULT_MATCH_MODIFIERS,
    ...(opts.modifiers ?? {}),
    corpsesEnabled: resolvedCorpsesEnabled,
  };
  const safeSeed = (opts.seed ?? Date.now()) >>> 0 || 1337;

  let pieces: Piece[];
  if (opts.customSetup && opts.customSetup.pieces.length > 0) {
    pieces = opts.customSetup.pieces.map((item, idx) =>
      createUnitPiece({
        id: `${item.team}-${item.unitId}-${idx}`,
        team: item.team,
        unitId: item.unitId,
        pos: item.pos,
        twoLives: modifiers.twoLives,
      })
    );
  } else {
    pieces = createStandardFactionPieces(
      boardSize,
      whiteFaction,
      blackFaction,
      modifiers.twoLives
    );
  }

  const initialNeutrals = (opts.customSetup?.neutrals ?? []).map((n, idx) => ({
    id: `neutral-${n.kind}-${idx}`,
    kind: n.kind,
    name: n.kind === 'corpse' ? 'Нейтральный Труп' : 'Курица',
    pos: { ...n.pos },
    turnsRemaining: n.kind === 'corpse' ? 3 : 5,
    hp: 1,
    maxHp: 1,
  }));

  const eventPeriod =
    modifiers.randomEvents === 'every_2'
      ? 2
      : modifiers.randomEvents === 'every_3'
        ? 3
        : 0;

  const state: GameState = {
    mode,
    boardSize,
    factions: { white: whiteFaction, black: blackFaction },
    modifiers,
    turnNumber: 1,
    activeTeam: 'white',
    pieces,
    obstacles: [],
    zones: [],
    neutrals: initialNeutrals,
    pendingRevives: [],
    fallenPieces: [],
    minions: [],
    boss: null,
    actionPoints: 1,
    maxActionPoints: 1,
    lockedPieceId: null,
    extraActionSource: null,
    inCheckTeam: null,
    lastMove: null,
    winner: null,
    winReason: null,
    log: [],
    stats: { turns: 1, damageDealt: 0, abilitiesUsed: 0, enemiesDefeated: 0 },
    matchStats: createEmptyMatchStats(),
    rngSeed: safeSeed,
    rngState: safeSeed,
    nextIdCounter: 100,
    turnsUntilNextEvent: eventPeriod,
    lastEventId: null,
    fogTurns: 0,
    extraTurnTeam: null,
    consecutiveLosses: { white: 0, black: 0 },
  };

  addLog(
    state,
    mode === 'chess_ai'
      ? `Началась партия (${boardSize}×${boardSize}): Игрок vs ИИ. Уничтожьте вражеского Короля!`
      : mode === 'chess_online'
        ? `Началась онлайн-партия P2P (${boardSize}×${boardSize})! Белые ходят первыми.`
        : `Началась партия (${boardSize}×${boardSize}, 2 игрока). Ход Белых!`,
    'info'
  );
  return state;
}

export function createBossGame(
  bossId: BossId,
  seed = Date.now() >>> 0,
  faction: FactionId = 'crossover',
  difficulty: BossDifficulty = 'normal'
): GameState {
  const boss = createInitialBoss(bossId, difficulty);
  const safeSeed = seed >>> 0 || 4242;
  const squad = createBossRaidSquad(faction);
  const kingPiece = squad.find((p) => p.type === 'king');
  const kingName = kingPiece ? getPieceDef(kingPiece).name : 'Майкла Майерса';
  const state: GameState = {
    mode: 'boss_raid',
    bossDifficulty: difficulty,
    boardSize: 8,
    factions: { white: faction, black: faction },
    modifiers: { ...DEFAULT_MATCH_MODIFIERS },
    turnNumber: 1,
    activeTeam: 'white',
    pieces: squad,
    obstacles: [],
    zones: [],
    neutrals: [],
    pendingRevives: [],
    fallenPieces: [],
    minions: [],
    boss,
    actionPoints: 2,
    maxActionPoints: 2,
    lockedPieceId: null,
    extraActionSource: null,
    inCheckTeam: null,
    lastMove: null,
    winner: null,
    winReason: null,
    log: [],
    stats: { turns: 1, damageDealt: 0, abilitiesUsed: 0, enemiesDefeated: 0 },
    matchStats: createEmptyMatchStats(),
    rngSeed: safeSeed,
    rngState: safeSeed,
    nextIdCounter: 1,
    turnsUntilNextEvent: 0,
    lastEventId: null,
    fogTurns: 0,
    extraTurnTeam: null,
    consecutiveLosses: { white: 0, black: 0 },
  };

  seedInitialBossTelegraphs(state);
  addLog(
    state,
    `БОСС-ФАЙТ: ${boss.name} (${boss.subtitle})! Защищай Короля (${kingName}) и избегай красных телеграфов.`,
    'boss'
  );
  return state;
}

/**
 * Pure reducer applying any player/AI action and returning next immutable GameState + UI events.
 */
export function applyGameAction(prevState: GameState, action: GameAction): ActionResult {
  if (prevState.winner) {
    return { state: prevState, events: [], valid: false };
  }

  const state = cloneState(prevState);
  const events: GameEvent[] = [];

  if (action.type === 'END_TURN') {
    if (state.mode === 'boss_raid') {
      clearSandevistanLock(state);
      finishBossRaidRound(state, events);
      return { state, events, valid: true };
    }

    // In Chess: allow END_TURN during multi-move lock OR when side has 0 legal actions (softlock guard!)
    if (state.lockedPieceId || !hasAnyLegalAction(state, state.activeTeam)) {
      if (!state.lockedPieceId) {
        addLog(
          state,
          `${state.activeTeam === 'white' ? 'Белые' : 'Чёрные'} пропустили ход (нет доступных действий).`,
          'warning'
        );
      }
      clearSandevistanLock(state);
      finishChessTurn(state, events);
      updateCheckStatus(state);
      return { state, events, valid: true };
    }

    return { state: prevState, events: [], valid: false };
  }

  if (action.type === 'LURE_CORPSE') {
    if (state.mode === 'boss_raid' || state.lockedPieceId) {
      return { state: prevState, events: [], valid: false };
    }
    const ok = executeCorpseLure(state, action.neutralId, action.to, events);
    if (!ok) return { state: prevState, events: [], valid: false };
    if (!state.winner) {
      finishChessTurn(state, events);
    }
    updateCheckStatus(state);
    return { state, events, valid: true };
  }

  if (action.type === 'USE_ABILITY') {
    const piece = state.pieces.find((p) => p.id === action.pieceId);
    if (!piece) return { state: prevState, events: [], valid: false };

    const { ok, consumedTurnAction } = executeAbilityOnState(
      state,
      piece,
      action.abilityId,
      action.target,
      events,
      action.secondaryTarget
    );
    if (!ok) return { state: prevState, events: [], valid: false };

    if (state.matchStats?.byTeam?.[piece.team]) {
      const ts = state.matchStats.byTeam[piece.team];
      ts.abilitiesUsed += 1;
      ts.abilityCounts[action.abilityId] = (ts.abilityCounts[action.abilityId] ?? 0) + 1;
    }

    if (state.winner) {
      return { state, events, valid: true };
    }

    if (consumedTurnAction) {
      handleActionCompleted(state, piece, false, events);
    }

    updateCheckStatus(state);
    return { state, events, valid: true };
  }

  if (action.type === 'MOVE_PIECE') {
    const piece = state.pieces.find((p) => p.id === action.pieceId);
    if (!piece || piece.isPlayerAlly) return { state: prevState, events: [], valid: false };

    const legalMoves = getLegalMoves(state, piece);
    const chosenMove = legalMoves.find((m) => samePos(m.to, action.to));
    if (!chosenMove) {
      return { state: prevState, events: [], valid: false };
    }

    const from = { ...piece.pos };
    const unitId = resolvePieceUnitId(piece);
    const boardSize = getBoardSize(state);

    // Madness Rules "Fury" or "Holiday" event activates automatic 2-move chain on first move (NEVER Sandevistan!)
    if (piece.furyActive && !piece.sandevistanActive && !(piece.extraMovesLeft && piece.extraMovesLeft > 0)) {
      const src = piece.extraMoveSource ?? 'madness_rage';
      piece.furyActive = false;
      piece.extraMovesLeft = 2;
      piece.extraMoveSource = src;
      state.lockedPieceId = piece.id;
      state.extraActionSource = src;
    }

    const isSandevistanMove = piece.sandevistanActive && piece.sandevistanMovesLeft > 0;
    const isGenericExtraMove = !isSandevistanMove && (piece.extraMovesLeft ?? 0) > 0;
    const isSecondFreeSandevistan = isSandevistanMove && piece.sandevistanMovesLeft === 1;

    if (state.mode === 'boss_raid' && isBossAt(state.boss, action.to)) {
      piece.hasMoved = true;
      const def = getPieceDef(piece);
      const isRangedBossHit = unitId === 'tf2_sniper' || unitId === 'mc_sanford';
      let raidDmg = piece.attack;
      if (unitId === 'tf2_sniper' && piece.sniperAnchored) {
        raidDmg = 30;
        piece.sniperAnchored = false;
      } else if (unitId === 'mc_hank' && piece.adrenalineActive) {
        raidDmg = piece.attack + 6;
      } else if (unitId === 'sw_chewbacca' && piece.hp <= Math.floor(piece.maxHp * 0.5)) {
        raidDmg += 5;
      } else if (unitId === 'sw_maul') {
        // Maul Double Blade passive: +6 bonus damage if boss is multi-tile or a minion/ally is adjacent
        const hasSecondTarget =
          (state.boss && state.boss.width * state.boss.height > 1) ||
          state.minions.some((m) => chebyshevDist(m.pos, piece.pos) <= 1) ||
          state.pieces.some((p) => p.isBossAlly && chebyshevDist(p.pos, piece.pos) <= 1);
        if (hasSecondTarget) raidDmg += 6;
      } else if (
        unitId === 'bo_proxima' &&
        state.boss &&
        (state.boss.phase === 2 || state.boss.snapState === 'charging')
      ) {
        raidDmg += 6;
      } else if (
        unitId === 'bo_outrider' &&
        state.boss &&
        (state.boss.phase === 2 || state.boss.snapState === 'charging')
      ) {
        raidDmg += 4;
      } else if (unitId === 'av_hulk') {
        raidDmg += getHulkGammaRageBonus(piece);
      } else if (unitId === 'cyb_shockwave') {
        raidDmg = Math.round(raidDmg * 1.25);
      } else if (unitId === 'cyb_starscream' && state.boss?.phase === 2) {
        raidDmg = Math.round(raidDmg * 1.4);
      }
      if ((piece.packOnslaughtTurns ?? 0) > 0) {
        raidDmg += 6;
      }
      let quantumPierce = false;
      if (piece.quantumEmpowered) {
        raidDmg += 16;
        piece.quantumEmpowered = false;
        quantumPierce = true;
        events.push(
          { type: 'vfx_burst', kind: 'quantum_shrink', pos: { ...action.to } },
          { type: 'floating_text', pos: { ...action.to }, text: 'КВАНТОВЫЙ УДАР! +16', color: 'cyan' },
          { type: 'sound', sfx: 'bossHit', unitId: 'av_antman', cue: 'av_antman_quantum' }
        );
      }
      if (unitId === 'tf2_sniper') {
        events.push(
          { type: 'vfx_beam', kind: 'sniper_shot', from, to: { ...action.to } },
          { type: 'sound', sfx: 'sniperShot' }
        );
      } else if (unitId === 'mc_sanford') {
        events.push(
          { type: 'vfx_beam', kind: 'harpoon', from, to: { ...action.to } },
          { type: 'sound', sfx: 'harpoon' }
        );
      } else if (unitId === 'tf2_spy') {
        events.push(
          { type: 'vfx_beam', kind: 'backstab_slash', from, to: { ...action.to } },
          { type: 'sound', sfx: 'silentSlash' }
        );
      } else if (unitId === 'mc_tank') {
        events.push({ type: 'vfx_beam', kind: 'fire_trail', from, to: { ...action.to } });
      } else if (unitId === 'mc_hank' && piece.adrenalineActive) {
        events.push({ type: 'vfx_beam', kind: 'speed_dash', from, to: { ...action.to } });
      } else if (unitId === 'jotaro') {
        events.push({ type: 'vfx_burst', kind: 'menacing', pos: { ...piece.pos } });
      }
      if (!isRangedBossHit) {
        events.push({
          type: 'bounce_attack',
          pieceId: piece.id,
          from,
          target: { ...action.to },
          sandevistan: isSandevistanMove,
        });
      }
      damageBoss(state, raidDmg, action.to, def.name, events, {
        pierceShield: isArmorPiercingUnit(piece) || unitId === 'av_hulk' || unitId === 'cyb_ironhide' || quantumPierce,
      });
      if (unitId === 'av_thor' && !state.winner) {
        const sparkTarget =
          state.minions.find((m) => chebyshevDist(m.pos, action.to) <= 2) ??
          state.pieces.find((p) => p.isBossAlly && chebyshevDist(p.pos, action.to) <= 2);
        if (sparkTarget) {
          events.push({ type: 'vfx_beam', kind: 'chain_lightning', from: action.to, to: sparkTarget.pos });
          if ('kind' in sparkTarget) {
            damageMinion(state, sparkTarget, 8, 'Разряд Бога грома (Тор)', events);
          } else {
            damageBossAlly(state, sparkTarget, 8, 'Разряд Бога грома (Тор)', events);
          }
        }
      }
      if (unitId === 'mc_hank' && !state.winner) {
        piece.adrenalineActive = true;
        events.push(
          { type: 'floating_text', pos: { ...piece.pos }, text: 'АДРЕНАЛИН!', color: 'red' },
          { type: 'sound', sfx: 'buffFestive' }
        );
      }
      if (unitId === 'tf2_demoman') piece.stickyJumpReady = false;
      if (unitId === 'tf2_heavy') piece.heavySpunUp = false;
    } else if (state.mode === 'boss_raid' && getBossAllyAt(state, action.to)) {
      const bossAlly = getBossAllyAt(state, action.to)!;
      const def = getPieceDef(piece);
      piece.hasMoved = true;
      const isRangedAllyHit = unitId === 'tf2_sniper' || unitId === 'mc_sanford';
      let raidDmg = piece.attack;
      if (unitId === 'tf2_sniper' && piece.sniperAnchored) {
        raidDmg = 30;
        piece.sniperAnchored = false;
      } else if (unitId === 'mc_hank' && piece.adrenalineActive) {
        raidDmg = piece.attack + 6;
      } else if (unitId === 'sw_chewbacca' && piece.hp <= Math.floor(piece.maxHp * 0.5)) {
        raidDmg += 5;
      } else if (unitId === 'av_hulk') {
        raidDmg += getHulkGammaRageBonus(piece);
      } else if (
        unitId === 'cyb_starscream' &&
        (bossAlly.frozenTurns > 0 || (bossAlly.stunnedTurns ?? 0) > 0 || (bossAlly.noAttackTurns ?? 0) > 0)
      ) {
        raidDmg = Math.round(raidDmg * 1.4);
      }
      if ((piece.packOnslaughtTurns ?? 0) > 0) {
        raidDmg += 6;
      }
      if (piece.quantumEmpowered) {
        raidDmg += 16;
        piece.quantumEmpowered = false;
        events.push(
          { type: 'vfx_burst', kind: 'quantum_shrink', pos: { ...action.to } },
          { type: 'floating_text', pos: { ...action.to }, text: 'КВАНТОВЫЙ УДАР! +16', color: 'cyan' },
          { type: 'sound', sfx: 'bossHit', unitId: 'av_antman', cue: 'av_antman_quantum' }
        );
      }
      if (unitId === 'tf2_sniper') {
        events.push(
          { type: 'vfx_beam', kind: 'sniper_shot', from, to: { ...action.to } },
          { type: 'sound', sfx: 'sniperShot' }
        );
      } else if (unitId === 'mc_sanford') {
        events.push(
          { type: 'vfx_beam', kind: 'harpoon', from, to: { ...action.to } },
          { type: 'sound', sfx: 'harpoon' }
        );
      }
      const killed = damageBossAlly(state, bossAlly, raidDmg, def.name, events);
      if (killed && unitId === 'cyb_bumblebee') {
        for (const [k, v] of Object.entries(piece.cooldowns)) {
          if (typeof v === 'number' && v > 1) piece.cooldowns[k as keyof Piece['cooldowns']] = v - 1;
          else if (v === 1) delete piece.cooldowns[k as keyof Piece['cooldowns']];
        }
        events.push({ type: 'floating_text', pos: { ...piece.pos }, text: 'КД -1!', color: 'amber' });
      }
      if (killed && !isRangedAllyHit && isCellFree(state, action.to)) {
        piece.pos = { ...action.to };
        state.lastMove = { from, to: { ...action.to }, kind: 'capture', pieceId: piece.id };
        events.push({
          type: 'move',
          pieceId: piece.id,
          from,
          to: { ...action.to },
          sandevistan: isSandevistanMove,
        });
      } else if (!isRangedAllyHit) {
        events.push({
          type: 'bounce_attack',
          pieceId: piece.id,
          from,
          target: { ...action.to },
          sandevistan: isSandevistanMove,
        });
      }
      if (unitId === 'mc_hank' && !state.winner) {
        piece.adrenalineActive = true;
      }
      if (unitId === 'tf2_demoman') piece.stickyJumpReady = false;
      if (unitId === 'tf2_heavy') piece.heavySpunUp = false;
    } else if (state.mode === 'boss_raid' && getMinionAt(state, action.to)) {
      const minion = getMinionAt(state, action.to)!;
      const def = getPieceDef(piece);
      piece.hasMoved = true;
      const isRangedMinionHit = unitId === 'tf2_sniper' || unitId === 'mc_sanford';
      let raidDmg = piece.attack;
      if (unitId === 'tf2_sniper' && piece.sniperAnchored) {
        raidDmg = 30;
        piece.sniperAnchored = false;
      } else if (unitId === 'mc_hank' && piece.adrenalineActive) {
        raidDmg = piece.attack + 6;
      } else if (unitId === 'sw_chewbacca' && piece.hp <= Math.floor(piece.maxHp * 0.5)) {
        raidDmg += 5;
      } else if (unitId === 'sw_maul') {
        // Maul Double Blade passive: +6 bonus damage if boss is multi-tile or a minion/ally is adjacent
        const hasSecondTarget =
          (state.boss && state.boss.width * state.boss.height > 1) ||
          state.minions.some((m) => chebyshevDist(m.pos, piece.pos) <= 1) ||
          state.pieces.some((p) => p.isBossAlly && chebyshevDist(p.pos, piece.pos) <= 1);
        if (hasSecondTarget) raidDmg += 6;
      } else if (
        unitId === 'bo_proxima' &&
        state.boss &&
        (state.boss.phase === 2 || state.boss.snapState === 'charging')
      ) {
        raidDmg += 6;
      } else if (
        unitId === 'bo_outrider' &&
        state.boss &&
        (state.boss.phase === 2 || state.boss.snapState === 'charging')
      ) {
        raidDmg += 4;
      } else if (unitId === 'av_hulk') {
        raidDmg += getHulkGammaRageBonus(piece);
      } else if (unitId === 'cyb_shockwave') {
        raidDmg = Math.round(raidDmg * 1.25);
      } else if (unitId === 'cyb_starscream' && state.boss?.phase === 2) {
        raidDmg = Math.round(raidDmg * 1.4);
      }
      if ((piece.packOnslaughtTurns ?? 0) > 0) {
        raidDmg += 6;
      }
      if (piece.quantumEmpowered) {
        raidDmg += 16;
        piece.quantumEmpowered = false;
        events.push(
          { type: 'vfx_burst', kind: 'quantum_shrink', pos: { ...action.to } },
          { type: 'floating_text', pos: { ...action.to }, text: 'КВАНТОВЫЙ УДАР! +16', color: 'cyan' },
          { type: 'sound', sfx: 'bossHit', unitId: 'av_antman', cue: 'av_antman_quantum' }
        );
      }
      if (unitId === 'tf2_sniper') {
        events.push(
          { type: 'vfx_beam', kind: 'sniper_shot', from, to: { ...action.to } },
          { type: 'sound', sfx: 'sniperShot' }
        );
      } else if (unitId === 'mc_sanford') {
        events.push(
          { type: 'vfx_beam', kind: 'harpoon', from, to: { ...action.to } },
          { type: 'sound', sfx: 'harpoon' }
        );
      } else if (unitId === 'tf2_spy') {
        events.push(
          { type: 'vfx_beam', kind: 'backstab_slash', from, to: { ...action.to } },
          { type: 'sound', sfx: 'silentSlash' }
        );
      }
      const killed = damageMinion(state, minion, raidDmg, def.name, events);
      if (killed && unitId === 'cyb_bumblebee') {
        for (const [k, v] of Object.entries(piece.cooldowns)) {
          if (typeof v === 'number' && v > 1) piece.cooldowns[k as keyof Piece['cooldowns']] = v - 1;
          else if (v === 1) delete piece.cooldowns[k as keyof Piece['cooldowns']];
        }
        events.push({ type: 'floating_text', pos: { ...piece.pos }, text: 'КД -1!', color: 'amber' });
      }
      if (killed && !isRangedMinionHit) {
        piece.pos = { ...action.to };
        state.lastMove = { from, to: { ...action.to }, kind: 'capture', pieceId: piece.id };
        events.push({
          type: 'move',
          pieceId: piece.id,
          from,
          to: { ...action.to },
          sandevistan: isSandevistanMove,
        });
      } else if (!isRangedMinionHit) {
        events.push({
          type: 'bounce_attack',
          pieceId: piece.id,
          from,
          target: { ...action.to },
          sandevistan: isSandevistanMove,
        });
      }
      if (unitId === 'mc_hank' && !state.winner) {
        piece.adrenalineActive = true;
        events.push(
          { type: 'floating_text', pos: { ...piece.pos }, text: 'АДРЕНАЛИН!', color: 'red' },
          { type: 'sound', sfx: 'buffFestive' }
        );
      }
      if (unitId === 'tf2_demoman') piece.stickyJumpReady = false;
      if (unitId === 'tf2_heavy') piece.heavySpunUp = false;
    } else {
      // Standard / Faction Chess move & combat
      const wasHypnotized = Boolean(piece.hypnotizedDir);
      const hypnotizerId = piece.hypnotizedBy;
      piece.hypnotizedDir = null;
      piece.hypnotizedBy = null;

      const isRangedCapture =
        chosenMove.isAttack &&
        (unitId === 'tf2_sniper' || unitId === 'mc_sanford');

      const obstacleTarget = getObstacleAt(state, action.to);
      const neutralTarget = getNeutralAt(state, action.to);
      const victim = getPieceAt(state, action.to);

      let bouncedBack = false;
      let capturedEnemy = false;

      if (obstacleTarget && obstacleTarget.kind === 'turret') {
        state.obstacles = state.obstacles.filter((o) => o.id !== obstacleTarget.id);
        events.push(
          { type: 'vfx_burst', kind: 'hit', pos: { ...action.to } },
          { type: 'floating_text', pos: { ...action.to }, text: 'ТУРЕЛЬ СБИТА!', color: 'amber' },
          { type: 'sound', sfx: 'capture' }
        );
        addLog(state, `${getPieceDef(piece).name} уничтожил вражескую турель!`, 'damage');
        if (isRangedCapture) bouncedBack = true;
      } else if (neutralTarget) {
        state.neutrals = state.neutrals.filter((n) => n.id !== neutralTarget.id);
        events.push(
          { type: 'vfx_burst', kind: 'hit', pos: { ...action.to } },
          { type: 'sound', sfx: 'capture' }
        );
        addLog(state, `${getPieceDef(piece).name} убрал: ${neutralTarget.name}!`, 'info');
      } else if (victim) {
        // Phobos Hypnosis friendly-fire check!
        if (wasHypnotized && victim.team === piece.team) {
          events.push({ type: 'sound', sfx: 'capture' });
          const killedAlly = eliminateChessPiece(
            state,
            victim,
            piece,
            events,
            'Гипноз Фобоса'
          );
          if (!killedAlly) bouncedBack = true;
          const phobos = hypnotizerId
            ? state.pieces.find((p) => p.id === hypnotizerId)
            : undefined;
          if (phobos && !state.winner) {
            piece.originalTeam = piece.team;
            piece.team = phobos.team;
            piece.mindControlledBy = phobos.team;
            piece.mindControlTurns = 1;
            events.push({
              type: 'floating_text',
              pos: { ...action.to },
              text: 'ПОД КОНТРОЛЕМ ФОБОСА!',
              color: 'violet',
            });
            addLog(
              state,
              `${getPieceDef(piece).name} ударил союзника под гипнозом и перешёл к Фобосу на 1 ход!`,
              'warning'
            );
          }
        } else if (victim.team !== piece.team) {
          if (unitId === 'tf2_sniper') {
            events.push(
              { type: 'vfx_beam', kind: 'sniper_shot', from, to: { ...action.to } },
              { type: 'sound', sfx: 'sniperShot' }
            );
          } else if (unitId === 'mc_sanford') {
            events.push(
              { type: 'vfx_beam', kind: 'harpoon', from, to: { ...action.to } },
              { type: 'sound', sfx: 'harpoon' }
            );
          } else if (unitId === 'tf2_spy') {
            events.push(
              { type: 'vfx_beam', kind: 'backstab_slash', from, to: { ...action.to } },
              { type: 'vfx_burst', kind: 'silent_slash', pos: { ...action.to } },
              { type: 'sound', sfx: 'silentSlash' }
            );
          } else if (unitId === 'mc_tank') {
            events.push(
              { type: 'vfx_beam', kind: 'fire_trail', from, to: { ...action.to } },
              { type: 'sound', sfx: 'bossHit' }
            );
          } else if (unitId === 'mc_hank' && piece.adrenalineActive) {
            events.push(
              { type: 'vfx_beam', kind: 'speed_dash', from, to: { ...action.to } },
              { type: 'sound', sfx: 'capture' }
            );
          } else {
            events.push({ type: 'sound', sfx: 'capture' });
          }
          const eliminated = eliminateChessPiece(
            state,
            victim,
            piece,
            events,
            unitId === 'tf2_sniper'
              ? 'Выстрел Снайпера'
              : unitId === 'mc_sanford'
                ? 'Гарпун Сэнфорда'
                : undefined,
            { attackerOrigin: from, attackerOccupiesDeathPos: !isRangedCapture }
          );
          capturedEnemy = eliminated;
          if (isRangedCapture) {
            bouncedBack = true; // Sniper & Sanford shoot without moving onto enemy tile!
          } else if (
            !eliminated &&
            state.pieces.some((p) => p.id === victim.id && samePos(p.pos, action.to))
          ) {
            bouncedBack = true;
            events.push({
              type: 'bounce_attack',
              pieceId: piece.id,
              from,
              target: { ...action.to },
              sandevistan: isSandevistanMove,
            });
          }
        }
      } else {
        events.push({ type: 'sound', sfx: isSandevistanMove ? 'sandevistan' : 'move' });
        if (state.mode !== 'boss_raid') {
          const teamLabel = piece.team === 'white' ? 'Белые' : 'Чёрные';
          const def = getPieceDef(piece);
          const extraSuffix = isSandevistanMove
            ? ' (Сандевистан)'
            : isGenericExtraMove
              ? piece.extraMoveSource === 'event_holiday'
                ? ' (Праздник ×2)'
                : ' (Ярость ×2)'
              : '';
          addLog(
            state,
            `${teamLabel}: ${def.name} ${formatCoord(from, boardSize)} → ${formatCoord(action.to, boardSize)}${extraSuffix}`,
            isSandevistanMove || isGenericExtraMove ? 'ability' : 'info'
          );
        }
      }

      // Move piece unless ranged/bounced or already destroyed by own capture blast
      const stillExists = state.pieces.some((p) => p.id === piece.id);
      if (stillExists && !bouncedBack) {
        piece.pos = { ...action.to };
      }

      // Update facing vector
      piece.hasMoved = true;
      piece.facing = normalizeFacing(
        from,
        action.to,
        piece.facing ?? { row: piece.team === 'white' ? -1 : 1, col: 0 }
      );
      state.lastMove = {
        from,
        to: { ...action.to },
        kind: chosenMove.isAttack ? 'capture' : 'move',
        pieceId: piece.id,
      };
      if (!bouncedBack && stillExists) {
        events.push({
          type: 'move',
          pieceId: piece.id,
          from,
          to: { ...action.to },
          sandevistan: isSandevistanMove,
        });
      }

      // Faction post-move / post-capture passives:
      if (stillExists && !state.winner) {
        // TF2 Heavy Spin-up: moved to empty tile -> spun up next turn (with signature rotary spin-up SFX!); attacked -> clears spin-up
        if (unitId === 'tf2_heavy') {
          piece.heavySpunUp = !chosenMove.isAttack;
          if (piece.heavySpunUp) {
            events.push({
              type: 'sound',
              sfx: 'move',
              unitId: 'tf2_heavy',
              cue: 'heavy_spinup',
            });
          }
        }
        // Ant-Man Quantum Realm emergence: attacking after emerging from Quantum Realm deals bonus Giant-Man impact!
        if (unitId === 'av_antman' && piece.quantumEmpowered && chosenMove.isAttack) {
          piece.quantumEmpowered = false;
          events.push(
            { type: 'vfx_burst', kind: 'hulk_smash_wave', pos: { ...action.to } },
            { type: 'floating_text', pos: { ...action.to }, text: 'УДАР ВЕЛИКАНА!', color: 'cyan' },
            { type: 'sound', sfx: 'explosion', unitId: 'av_antman', cue: 'av_antman_quantum' }
          );
          if (state.mode === 'boss_raid' && isBossAt(state.boss, action.to)) {
            damageBoss(state, 16, action.to, 'Квантовый выход Человека-муравья', events, {
              pierceShield: true,
            });
          }
        }
        // TF2 Sniper: anchored buff consumed after shooting/moving
        if (unitId === 'tf2_sniper' && piece.sniperAnchored) {
          piece.sniperAnchored = false;
        }
        // TF2 Demoman: stickyJump consumed on jump; capture triggers self-detonation!
        if (unitId === 'tf2_demoman') {
          if (piece.stickyJumpReady) {
            piece.stickyJumpReady = false;
          }
          if (capturedEnemy && state.mode !== 'boss_raid') {
            const blastOrigin = { ...piece.pos };
            const blastVictims = state.pieces.filter(
              (p) => p.id !== piece.id && chebyshevDist(p.pos, blastOrigin) <= 1
            );
            state.pieces = state.pieces.filter((p) => p.id !== piece.id);
            events.push(
              { type: 'vfx_burst', kind: 'explosion', pos: blastOrigin },
              { type: 'floating_text', pos: blastOrigin, text: 'ПОДРЫВ!', color: 'red' },
              { type: 'sound', sfx: 'explosion' }
            );
            addLog(state, 'Подрывник сдетонировал при взятии, накрыв радиус 1!', 'warning');
            for (const bv of blastVictims) {
              if (state.winner) break;
              const alive = state.pieces.find((p) => p.id === bv.id);
              if (alive) {
                eliminateChessPiece(state, alive, piece, events, 'Подрыв Подрывника', {
                  isExplosion: true,
                  isIndirect: true,
                });
              }
            }
          }
        }
        // Madness Hank: Adrenaline (+1 jump range for 1 turn after capture)
        if (unitId === 'mc_hank') {
          piece.adrenalineActive = capturedEnemy;
          if (capturedEnemy) {
            events.push(
              { type: 'vfx_burst', kind: 'phase_shift', pos: { ...piece.pos } },
              {
                type: 'floating_text',
                pos: { ...piece.pos },
                text: 'АДРЕНАЛИН!',
                color: 'red',
              },
              { type: 'sound', sfx: 'buffFestive' }
            );
          }
        }
        // Madness Deimos: Recoil passive (steps 1 tile back after capturing if free!)
        if (unitId === 'mc_deimos' && capturedEnemy && !bouncedBack) {
          const backDr = Math.sign(from.row - action.to.row);
          const backDc = Math.sign(from.col - action.to.col);
          const recoilPos = { row: piece.pos.row + backDr, col: piece.pos.col + backDc };
          if (isCellFree(state, recoilPos)) {
            const preRecoil = { ...piece.pos };
            piece.pos = recoilPos;
            events.push(
              { type: 'vfx_beam', kind: 'speed_dash', from: preRecoil, to: recoilPos },
              {
                type: 'floating_text',
                pos: recoilPos,
                text: 'ОТСКОК!',
                color: 'cyan',
              },
              { type: 'sound', sfx: 'waterWind' }
            );
          }
        }

        // Star Wars Darth Maul Double Blade passive: capturing in Chess also slashes enemy on opposite adjacent cell!
        if (unitId === 'sw_maul' && capturedEnemy && !bouncedBack && state.mode !== 'boss_raid') {
          const oppDr = Math.sign(from.row - action.to.row);
          const oppDc = Math.sign(from.col - action.to.col);
          const backPos = { row: piece.pos.row + oppDr, col: piece.pos.col + oppDc };
          if (inBounds(backPos, boardSize)) {
            const secondEnemy = getPieceAt(state, backPos);
            if (secondEnemy && secondEnemy.team !== piece.team) {
              if (isKingUnit(secondEnemy)) {
                if (!tryBlockControlWithKrypton(state, secondEnemy, events)) {
                  secondEnemy.stunnedTurns = Math.max(secondEnemy.stunnedTurns ?? 0, 1);
                  events.push({
                    type: 'floating_text',
                    pos: backPos,
                    text: 'ДВОЙНОЙ КЛИНОК!',
                    color: 'red',
                  });
                }
              } else {
                eliminateChessPiece(state, secondEnemy, piece, events, 'Двойной клинок Мола', {
                  isIndirect: true,
                });
              }
            }
          }
        }

        // Bumblebee Nimble Scout: capturing in Chess reduces all active ability cooldowns by 1!
        if (unitId === 'cyb_bumblebee' && capturedEnemy && state.mode !== 'boss_raid') {
          for (const [k, v] of Object.entries(piece.cooldowns)) {
            if (typeof v === 'number' && v > 1) piece.cooldowns[k as keyof Piece['cooldowns']] = v - 1;
            else if (v === 1) delete piece.cooldowns[k as keyof Piece['cooldowns']];
          }
          events.push({ type: 'floating_text', pos: { ...piece.pos }, text: 'КД -1!', color: 'amber' });
        }

        // Thor God of Thunder in Chess: capturing stuns an adjacent enemy non-King for 1 turn!
        if (unitId === 'av_thor' && capturedEnemy && state.mode !== 'boss_raid') {
          const adjEnemy = state.pieces.find(
            (e) =>
              e.team !== piece.team &&
              !isKingUnit(e) &&
              chebyshevDist(e.pos, piece.pos) === 1
          );
          if (adjEnemy && !tryBlockControlWithKrypton(state, adjEnemy, events)) {
            adjEnemy.stunnedTurns = Math.max(adjEnemy.stunnedTurns ?? 0, 1);
            events.push(
              { type: 'vfx_beam', kind: 'chain_lightning', from: { ...piece.pos }, to: { ...adjEnemy.pos } },
              { type: 'floating_text', pos: { ...adjEnemy.pos }, text: 'ГРОМ!', color: 'cyan' }
            );
          }
        }

        // Zone step-on triggers (Web, Bloodstain, Portals, Mines, Gifts, Turret Crates, Sidious Electrified Tile, Megatron EMP Zone)
        const alivePiece = state.pieces.find((p) => p.id === piece.id);
        if (alivePiece && !bouncedBack) {
          if (state.mode === 'boss_raid' && !alivePiece.isBossAlly) {
            const shockZone = (state.zones ?? []).find(
              (z) => z.kind === 'electrified_tile' && samePos(z.pos, alivePiece.pos)
            );
            if (shockZone && !isImmuneToSlowAndTraps(alivePiece)) {
              state.zones = state.zones.filter((z) => z.id !== shockZone.id);
              events.push(
                { type: 'vfx_burst', kind: 'hit', pos: { ...alivePiece.pos } },
                { type: 'floating_text', pos: { ...alivePiece.pos }, text: '⚡ ТОК -10 HP', color: 'cyan' },
                { type: 'sound', sfx: 'lightning' }
              );
              damageHeroInRaid(state, alivePiece, 10, 'Наэлектризованная клетка Сидиуса', events);
            }

            const empZone = (state.zones ?? []).find(
              (z) => z.kind === 'emp_zone' && samePos(z.pos, alivePiece.pos)
            );
            if (empZone && !isImmuneToSlowAndTraps(alivePiece)) {
              state.zones = state.zones.filter((z) => z.id !== empZone.id);
              const def = getPieceDef(alivePiece);
              for (const ab of def.abilities) {
                if (ab.type === 'active') {
                  alivePiece.cooldowns[ab.id] = (alivePiece.cooldowns[ab.id] ?? 0) + 1;
                }
              }
              events.push(
                { type: 'vfx_burst', kind: 'emp_pulse', pos: { ...alivePiece.pos } },
                { type: 'floating_text', pos: { ...alivePiece.pos }, text: '⚡ ЭМИ +1 КД', color: 'violet' },
                { type: 'sound', sfx: 'lightning' }
              );
              addLog(
                state,
                `ЭМИ-зона Мегатрона увеличила перезарядку способностей ${def.name} на +1 ход!`,
                'warning'
              );
            }

            const radZone = (state.zones ?? []).find(
              (z) => z.kind === 'radiation_zone' && samePos(z.pos, alivePiece.pos)
            );
            if (radZone && !isImmuneToSlowAndTraps(alivePiece)) {
              const radDmg = (state.bossDifficulty ?? state.boss?.difficulty) === 'nightmare' ? 8 : 6;
              events.push(
                { type: 'vfx_burst', kind: 'thermonuclear', pos: { ...alivePiece.pos } },
                { type: 'floating_text', pos: { ...alivePiece.pos }, text: `☢ РАД -${radDmg}`, color: 'cyan' },
                { type: 'sound', sfx: 'lightning' }
              );
              damageHeroInRaid(state, alivePiece, radDmg, 'Радиоактивный след Годзиллы', events);
            }

            const burnZone = (state.zones ?? []).find(
              (z) => z.kind === 'core_burn_zone' && samePos(z.pos, alivePiece.pos)
            );
            if (burnZone && !isImmuneToSlowAndTraps(alivePiece)) {
              state.zones = state.zones.filter((z) => z.id !== burnZone.id);
              const def = getPieceDef(alivePiece);
              for (const ab of def.abilities) {
                if (ab.type === 'active') {
                  alivePiece.cooldowns[ab.id] = (alivePiece.cooldowns[ab.id] ?? 0) + 1;
                }
              }
              events.push(
                { type: 'vfx_burst', kind: 'lens_flash', pos: { ...alivePiece.pos } },
                { type: 'floating_text', pos: { ...alivePiece.pos }, text: '⚡ ОЖОГ -8 • +1 КД', color: 'cyan' },
                { type: 'sound', sfx: 'laser' }
              );
              damageHeroInRaid(state, alivePiece, 8, 'Выжженная линия Титана Камерамена', events);
            }
          }
          const steppedWeb = (state.zones ?? []).some(
            (z) => z.kind === 'web' && samePos(z.pos, alivePiece.pos) && z.owner !== alivePiece.team
          );
          if (steppedWeb && !isImmuneToSlowAndTraps(alivePiece)) {
            alivePiece.webbedStage = 1;
            events.push(
              { type: 'vfx_burst', kind: 'web_collapse', pos: { ...alivePiece.pos } },
              {
                type: 'floating_text',
                pos: { ...alivePiece.pos },
                text: 'В ПАУТИНЕ!',
                color: 'white',
              },
              { type: 'sound', sfx: 'webSnap' }
            );
            addLog(state, `${getPieceDef(alivePiece).name} застрял в паутине на 1 ход!`, 'warning');
          }

          const steppedBlood = (state.zones ?? []).some(
            (z) => z.kind === 'blood' && samePos(z.pos, alivePiece.pos)
          );
          if (steppedBlood && !isImmuneToSlowAndTraps(alivePiece)) {
            alivePiece.bloodTrappedTurns = 2; // lasts through their next turn
          }

          // Polish Pass 5A: Step-in interactive faction zones (Overwatch, Spider Web, Logic Mine, Shattered Ground, Acid Pool, Saw Bleed Strip, Glitch Hologram)
          triggerFactionStepInZones(state, alivePiece, events);

          zoneStepHook?.(state, alivePiece, alivePiece.pos, events);
        }

        // Boss Raid row-0 promotion for TF2 Scout -> Spy & Madness Grunt -> Grunt w/ Bat
        const raidPromo = state.pieces.find((p) => p.id === piece.id);
        if (raidPromo && state.mode === 'boss_raid' && raidPromo.pos.row === 0) {
          const rUnit = resolvePieceUnitId(raidPromo);
          if (rUnit === 'tf2_scout') {
            promoteScoutToSpy(state, raidPromo, events);
            raidPromo.maxHp = 42;
            raidPromo.hp = Math.min(42, raidPromo.hp + 10);
            raidPromo.attack = 26;
          } else if (rUnit === 'mc_grunt') {
            raidPromo.unitId = 'mc_grunt_bat';
            raidPromo.maxHp = 38;
            raidPromo.hp = Math.min(38, raidPromo.hp + 10);
            raidPromo.attack = 18;
            events.push(
              { type: 'floating_text', pos: { ...raidPromo.pos }, text: 'С БИТОЙ!', color: 'red' },
              { type: 'vfx_burst', kind: 'holy_halo', pos: { ...raidPromo.pos } },
              { type: 'sound', sfx: 'buffFestive' }
            );
            addLog(state, 'Грайндхед достиг 1-го ряда и вооружился битой (+10 HP, 18 ур.)!', 'ability');
          }
        }

        // Pawn Promotions across all 3 factions!
        const promoPiece = state.pieces.find((p) => p.id === piece.id);
        if (
          promoPiece &&
          state.mode !== 'boss_raid' &&
          ((promoPiece.team === 'white' && promoPiece.pos.row === 0) ||
            (promoPiece.team === 'black' && promoPiece.pos.row === boardSize - 1))
        ) {
          const pUnit = resolvePieceUnitId(promoPiece);
          if (pUnit === 'david') {
            promoPiece.type = 'queen';
            promoPiece.unitId = 'superman';
            promoPiece.cooldowns = {};
            promoPiece.sandevistanActive = false;
            promoPiece.sandevistanMovesLeft = 0;
            if (state.lockedPieceId === promoPiece.id) {
              state.lockedPieceId = null;
              state.extraActionSource = null;
            }
            events.push(
              { type: 'floating_text', pos: { ...promoPiece.pos }, text: 'СУПЕРМЕН!', color: 'amber' },
              { type: 'vfx_burst', kind: 'revive', pos: { ...promoPiece.pos } }
            );
            addLog(
              state,
              `Дэвид Мартинес дошёл до конца доски и превратился в Супермена (${formatCoord(promoPiece.pos, boardSize)})!`,
              'ability'
            );
          } else if (pUnit === 'tf2_scout') {
            promoteScoutToSpy(state, promoPiece, events);
          } else if (pUnit === 'mc_grunt') {
            const targetPromo = action.promotionUnitId === 'mc_tricky' ? 'mc_tricky' : 'mc_grunt_bat';
            promoPiece.unitId = targetPromo;
            promoPiece.type = targetPromo === 'mc_tricky' ? 'queen' : 'pawn';
            promoPiece.cooldowns = {};
            if (targetPromo === 'mc_tricky') {
              promoPiece.trickyPhase = 'clown';
              promoPiece.trickyReviveUsed = false;
            }
            events.push(
              {
                type: 'floating_text',
                pos: { ...promoPiece.pos },
                text: targetPromo === 'mc_tricky' ? 'ТРИКИ!' : 'С БИТОЙ!',
                color: 'red',
              },
              { type: 'vfx_burst', kind: 'revive', pos: { ...promoPiece.pos } },
              { type: 'sound', sfx: 'revive' }
            );
            addLog(
              state,
              `Грайндхед превратился в ${targetPromo === 'mc_tricky' ? 'Трики' : 'Грайндхеда с битой'}!`,
              'ability'
            );
          } else if (pUnit === 'sw_stormtrooper') {
            promoPiece.type = 'queen';
            promoPiece.unitId = 'sw_obiwan';
            promoPiece.cooldowns = {};
            events.push(
              { type: 'floating_text', pos: { ...promoPiece.pos }, text: 'ОБИ-ВАН!', color: 'cyan' },
              { type: 'vfx_burst', kind: 'jedi_guard', pos: { ...promoPiece.pos } }
            );
            addLog(
              state,
              `Штурмовик достиг края доски и стал Оби-Ваном Кеноби (${formatCoord(promoPiece.pos, boardSize)})!`,
              'ability'
            );
          } else if (pUnit === 'bo_outrider') {
            promoPiece.type = 'queen';
            promoPiece.unitId = 'bo_corvus';
            promoPiece.cooldowns = {};
            events.push(
              { type: 'floating_text', pos: { ...promoPiece.pos }, text: 'КОРВУС ГЛЕЙВ!', color: 'amber' },
              { type: 'vfx_burst', kind: 'revive', pos: { ...promoPiece.pos } }
            );
            addLog(
              state,
              `Аутрайдер достиг края доски и стал Корвусом Глейвом (${formatCoord(promoPiece.pos, boardSize)})!`,
              'ability'
            );
          } else if (pUnit === 'av_antman') {
            promoPiece.type = 'queen';
            promoPiece.unitId = 'av_thor';
            promoPiece.cooldowns = {};
            events.push(
              { type: 'floating_text', pos: { ...promoPiece.pos }, text: 'ТОР!', color: 'cyan' },
              { type: 'vfx_burst', kind: 'revive', pos: { ...promoPiece.pos } }
            );
            addLog(
              state,
              `Человек-муравей достиг края доски и превратился в Тора (${formatCoord(promoPiece.pos, boardSize)})!`,
              'ability'
            );
          } else if (pUnit === 'cyb_vehicon') {
            promoPiece.type = 'queen';
            promoPiece.unitId = 'cyb_shockwave';
            promoPiece.cooldowns = {};
            events.push(
              { type: 'floating_text', pos: { ...promoPiece.pos }, text: 'ШОКВЕЙВ!', color: 'violet' },
              { type: 'vfx_burst', kind: 'revive', pos: { ...promoPiece.pos } }
            );
            addLog(
              state,
              `Вехикон достиг края доски и превратился в Шоквейва (${formatCoord(promoPiece.pos, boardSize)})!`,
              'ability'
            );
          } else if (pUnit === 'ape_scout') {
            promoPiece.type = 'queen';
            promoPiece.unitId = 'ape_koba';
            promoPiece.cooldowns = {};
            events.push(
              { type: 'floating_text', pos: { ...promoPiece.pos }, text: 'КОБА!', color: 'red' },
              { type: 'vfx_burst', kind: 'revive', pos: { ...promoPiece.pos } }
            );
            addLog(
              state,
              `Разведчик достиг края доски и превратился в Кобу (${formatCoord(promoPiece.pos, boardSize)})!`,
              'ability'
            );
          } else if (pUnit === 'sk_regular') {
            promoPiece.type = 'queen';
            promoPiece.unitId = 'sk_saw';
            promoPiece.cooldowns = {};
            events.push(
              { type: 'floating_text', pos: { ...promoPiece.pos }, text: 'СКИБИДИ-ПИЛА!', color: 'amber' },
              { type: 'vfx_burst', kind: 'saw_whirl', pos: { ...promoPiece.pos } }
            );
            addLog(
              state,
              `Обычный Скибиди достиг края доски и превратился в Скибиди-Пилу (${formatCoord(promoPiece.pos, boardSize)})!`,
              'ability'
            );
          }
        }
      }
    }

    if (state.winner) {
      return { state, events, valid: true };
    }

    // Handle Sandevistan vs Holiday/Madness Rage multi-action progression vs normal action end
    if (isSandevistanMove) {
      piece.sandevistanMovesLeft = Math.max(0, piece.sandevistanMovesLeft - 1);

      if (piece.sandevistanMovesLeft > 0) {
        if (state.mode === 'boss_raid') {
          state.actionPoints = Math.max(0, state.actionPoints - 1);
          piece.hasActedThisTurn = false;
          state.lockedPieceId = piece.id;
          state.extraActionSource = 'sandevistan';

          if (getLegalMoves(state, piece).length === 0) {
            piece.sandevistanActive = false;
            piece.sandevistanMovesLeft = 0;
            piece.hasActedThisTurn = true;
            state.lockedPieceId = null;
            state.extraActionSource = null;
            if (state.actionPoints <= 0) {
              finishBossRaidRound(state, events);
            }
          }
        } else {
          state.lockedPieceId = piece.id;
          state.extraActionSource = 'sandevistan';
          if (getLegalMoves(state, piece).length === 0) {
            piece.sandevistanActive = false;
            piece.sandevistanMovesLeft = 0;
            state.lockedPieceId = null;
            state.extraActionSource = null;
            finishChessTurn(state, events);
          }
        }
      } else {
        piece.sandevistanActive = false;
        piece.sandevistanMovesLeft = 0;
        state.lockedPieceId = null;
        state.extraActionSource = null;
        handleActionCompleted(state, piece, isSecondFreeSandevistan, events);
      }
    } else if (isGenericExtraMove) {
      piece.extraMovesLeft = Math.max(0, (piece.extraMovesLeft ?? 1) - 1);
      const src = piece.extraMoveSource ?? 'madness_rage';
      if (piece.extraMovesLeft > 0) {
        state.lockedPieceId = piece.id;
        state.extraActionSource = src;
        if (getLegalMoves(state, piece).length === 0) {
          piece.extraMovesLeft = 0;
          piece.extraMoveSource = null;
          state.lockedPieceId = null;
          state.extraActionSource = null;
          finishChessTurn(state, events);
        }
      } else {
        piece.extraMovesLeft = 0;
        piece.extraMoveSource = null;
        state.lockedPieceId = null;
        state.extraActionSource = null;
        handleActionCompleted(state, piece, false, events);
      }
    } else {
      handleActionCompleted(state, piece, false, events);
    }

    updateCheckStatus(state);
    return { state, events, valid: true };
  }

  return { state: prevState, events: [], valid: false };
}

/**
 * Pure helper to forfeit an active chess match (used by "Сдаться" in online P2P mode).
 */
export function applyResign(prevState: GameState, resigningTeam: Team): ActionResult {
  if (prevState.winner || prevState.mode === 'boss_raid') {
    return { state: prevState, events: [], valid: false };
  }

  const state = cloneState(prevState);
  const winnerTeam: Team = resigningTeam === 'white' ? 'black' : 'white';
  const resignLabel = resigningTeam === 'white' ? 'Белые' : 'Чёрные';
  const winnerLabel = winnerTeam === 'white' ? 'Белые' : 'Чёрные';

  state.winner = winnerTeam;
  state.lockedPieceId = null;
  state.extraActionSource = null;
  if (state.matchStats && state.matchStats.endedAt === null) {
    state.matchStats.endedAt = Date.now();
  }
  state.winReason = `${resignLabel} сдались! Победа присуждена: ${winnerLabel}.`;

  addLog(state, state.winReason, 'victory');

  const events: GameEvent[] = [
    { type: 'sound', sfx: 'victory' },
    { type: 'game_over', winner: winnerTeam, reason: state.winReason },
  ];

  return { state, events, valid: true };
}

function handleActionCompleted(
  state: GameState,
  piece: Piece,
  wasFreeSandevistanAction: boolean,
  events: GameEvent[]
): void {
  if (state.mode === 'boss_raid') {
    piece.hasActedThisTurn = true;
    if (!wasFreeSandevistanAction) {
      state.actionPoints = Math.max(0, state.actionPoints - 1);
    }
    if (state.actionPoints <= 0 && !state.lockedPieceId) {
      finishBossRaidRound(state, events);
    }
  } else {
    finishChessTurn(state, events);
  }
}

function clearSandevistanLock(state: GameState): void {
  if (!state.lockedPieceId) return;
  const p = state.pieces.find((x) => x.id === state.lockedPieceId);
  if (p) {
    p.sandevistanActive = false;
    p.sandevistanMovesLeft = 0;
    p.extraMovesLeft = 0;
    p.extraMoveSource = null;
    p.hasActedThisTurn = true;
  }
  state.lockedPieceId = null;
  state.extraActionSource = null;
}

function tickPieceCooldowns(piece: Piece): void {
  const next: Piece['cooldowns'] = {};
  for (const [key, val] of Object.entries(piece.cooldowns)) {
    if (typeof val === 'number' && val > 1) {
      next[key as keyof Piece['cooldowns']] = val - 1;
    }
  }
  piece.cooldowns = next;
  if (piece.kryptonPassiveCd && piece.kryptonPassiveCd > 0) {
    piece.kryptonPassiveCd -= 1;
  }
  if (piece.sithArmorCd && piece.sithArmorCd > 0) {
    piece.sithArmorCd -= 1;
  }
  if (piece.menacingShieldCd && piece.menacingShieldCd > 0) {
    piece.menacingShieldCd -= 1;
  }
  if (piece.imperialDrillCd && piece.imperialDrillCd > 0) {
    piece.imperialDrillCd -= 1;
  }
  if (piece.soresuCd && piece.soresuCd > 0) {
    piece.soresuCd -= 1;
  }
  if (piece.damageShieldTurns && piece.damageShieldTurns > 0) {
    piece.damageShieldTurns -= 1;
  }
  if (piece.spiderSenseCd && piece.spiderSenseCd > 0) {
    piece.spiderSenseCd -= 1;
  }
  if (piece.mysticShieldCd && piece.mysticShieldCd > 0) {
    piece.mysticShieldCd -= 1;
  }
  if (piece.vehiconShieldCd && piece.vehiconShieldCd > 0) {
    piece.vehiconShieldCd -= 1;
  }
  if (piece.beeDodgeCd && piece.beeDodgeCd > 0) {
    piece.beeDodgeCd -= 1;
  }
  if (piece.apeStealthCd && piece.apeStealthCd > 0) {
    piece.apeStealthCd -= 1;
  }
  if (piece.glitchDodgeCd && piece.glitchDodgeCd > 0) {
    piece.glitchDodgeCd -= 1;
  }
  if (piece.caesarRallyTurns && piece.caesarRallyTurns > 0) {
    piece.caesarRallyTurns -= 1;
  }
  if (piece.forceReflectTurns && piece.forceReflectTurns > 0) {
    piece.forceReflectTurns -= 1;
  }
  if (piece.glaiveCurseTurns && piece.glaiveCurseTurns > 0) {
    piece.glaiveCurseTurns -= 1;
  }
  if (piece.quantumRealmTurns && piece.quantumRealmTurns > 0) {
    piece.quantumRealmTurns -= 1;
    if (piece.quantumRealmTurns === 0) {
      piece.quantumEmpowered = true;
    }
  }
  if (piece.eagleMarkTurns && piece.eagleMarkTurns > 0) {
    piece.eagleMarkTurns -= 1;
  }
  if (piece.kobaCounterTurns && piece.kobaCounterTurns > 0) {
    piece.kobaCounterTurns -= 1;
  }
  if (piece.packOnslaughtTurns && piece.packOnslaughtTurns > 0) {
    piece.packOnslaughtTurns -= 1;
  }
}

/**
 * Triggers interactive Polish Pass 5A faction zones when any piece steps onto a tile.
 */
function triggerFactionStepInZones(state: GameState, stepper: Piece, events: GameEvent[]): void {
  if (state.winner) return;
  const pos = stepper.pos;
  const stepperTeam = stepper.isBossAlly ? 'black' : stepper.team;
  const enemyZones = (state.zones ?? []).filter(
    (z) => samePos(z.pos, pos) && z.owner && z.owner !== 'neutral' && z.owner !== stepperTeam
  );
  if (enemyZones.length === 0) return;

  for (const z of enemyZones) {
    if (state.winner || !state.pieces.some((p) => p.id === stepper.id)) break;

    if (z.kind === 'overwatch_sector') {
      // Stormtrooper Overwatch auto-fires at the first enemy entering the sector!
      const shooter = z.sourcePieceId ? state.pieces.find((p) => p.id === z.sourcePieceId) : null;
      const origin = shooter ? { ...shooter.pos } : { ...pos };
      // Consume the entire overwatch sector belonging to this shooter/cast
      state.zones = state.zones.filter(
        (oz) => !(oz.kind === 'overwatch_sector' && oz.owner === z.owner && oz.sourcePieceId === z.sourcePieceId)
      );
      events.push(
        { type: 'vfx_beam', kind: 'blaster_red', from: origin, to: { ...pos } },
        { type: 'floating_text', pos: { ...pos }, text: 'ПЕРЕХВАТ!', color: 'red' },
        { type: 'sound', sfx: 'armCannon', unitId: 'sw_stormtrooper', cue: 'sw_blaster' }
      );
      if (state.mode === 'boss_raid') {
        if (stepper.isBossAlly) {
          damageBossAlly(state, stepper, 22, 'Сектор перехвата Штурмовика', events);
        }
      } else if (isKingUnit(stepper)) {
        if (!tryBlockControlWithKrypton(state, stepper, events)) {
          stepper.stunnedTurns = Math.max(stepper.stunnedTurns ?? 0, 1);
        }
      } else {
        eliminateChessPiece(state, stepper, shooter ?? null, events, 'Сектор перехвата Штурмовика', {
          isIndirect: true,
        });
      }
    } else if (z.kind === 'spider_web') {
      state.zones = state.zones.filter((oz) => oz.id !== z.id);
      if (!isImmuneToSlowAndTraps(stepper) && !tryBlockControlWithKrypton(state, stepper, events)) {
        stepper.stunnedTurns = Math.max(stepper.stunnedTurns ?? 0, 1);
        events.push(
          { type: 'vfx_burst', kind: 'web_collapse', pos: { ...pos } },
          { type: 'floating_text', pos: { ...pos }, text: 'ЛИПКАЯ ПАУТИНА!', color: 'white' },
          { type: 'sound', sfx: 'webSnap', unitId: 'av_spiderman', cue: 'av_spider_thwip' }
        );
        addLog(state, `${getPieceDef(stepper).name} угодил в липкую паутину Человека-паука (обездвижен на 1 ход)!`, 'warning');
      }
    } else if (z.kind === 'logic_mine') {
      state.zones = state.zones.filter((oz) => oz.id !== z.id);
      const def = getPieceDef(stepper);
      for (const ab of def.abilities) {
        if (ab.type === 'active') {
          stepper.cooldowns[ab.id] = (stepper.cooldowns[ab.id] ?? 0) + 2;
        }
      }
      events.push(
        { type: 'vfx_burst', kind: 'emp_pulse', pos: { ...pos } },
        { type: 'floating_text', pos: { ...pos }, text: 'МИНА: +2 КД!', color: 'violet' },
        { type: 'sound', sfx: 'lightning', unitId: 'cyb_shockwave', cue: 'cyb_shockwave' }
      );
      if (state.mode === 'boss_raid' && stepper.isBossAlly) {
        damageBossAlly(state, stepper, 18, 'Логическая мина Шоквейва', events);
      }
    } else if (z.kind === 'shattered_ground') {
      if (!isImmuneToSlowAndTraps(stepper)) {
        stepper.noAttackTurns = Math.max(stepper.noAttackTurns ?? 0, 1);
        events.push(
          { type: 'vfx_burst', kind: 'hulk_smash_wave', pos: { ...pos } },
          { type: 'floating_text', pos: { ...pos }, text: 'РАЗЛОМ!', color: 'lime' }
        );
        if (state.mode === 'boss_raid' && stepper.isBossAlly) {
          damageBossAlly(state, stepper, 10, 'Расколотая земля Халка', events);
        }
      }
    } else if (z.kind === 'acid_pool') {
      stepper.damageShieldTurns = 0;
      if (stepper.armorStacks && stepper.armorStacks > 0) stepper.armorStacks -= 1;
      stepper.noAttackTurns = Math.max(stepper.noAttackTurns ?? 0, 1);
      events.push(
        { type: 'vfx_burst', kind: 'acid_splash', pos: { ...pos } },
        { type: 'floating_text', pos: { ...pos }, text: 'КИСЛОТА!', color: 'lime' },
        { type: 'sound', sfx: 'waterWind', unitId: 'sk_scientist', cue: 'sk_acid' }
      );
      if (state.mode === 'boss_raid' && stepper.isBossAlly) {
        damageBossAlly(state, stepper, 10, 'Кислотная лужа Учёного', events);
      }
    } else if (z.kind === 'saw_bleed_strip') {
      stepper.damageShieldTurns = 0;
      events.push(
        { type: 'vfx_burst', kind: 'saw_spark_burst', pos: { ...pos } },
        { type: 'floating_text', pos: { ...pos }, text: 'ИСКРЫ ПИЛЫ!', color: 'amber' },
        { type: 'sound', sfx: 'silentSlash', unitId: 'sk_saw', cue: 'sk_saw' }
      );
      if (state.mode === 'boss_raid' && stepper.isBossAlly) {
        damageBossAlly(state, stepper, 12, 'Полоса искр Скибиди-Пилы', events);
      } else if (!isKingUnit(stepper) && !tryBlockControlWithKrypton(state, stepper, events)) {
        stepper.stunnedTurns = Math.max(stepper.stunnedTurns ?? 0, 1);
      }
    } else if (z.kind === 'glitch_hologram') {
      state.zones = state.zones.filter((oz) => oz.id !== z.id);
      events.push(
        { type: 'vfx_burst', kind: 'rgb_glitch_burst', pos: { ...pos } },
        { type: 'floating_text', pos: { ...pos }, text: 'ГЛИТЧ-ЛОВУШКА!', color: 'violet' },
        { type: 'sound', sfx: 'explosion', unitId: 'sk_glitch', cue: 'sk_glitch' }
      );
      if (state.mode === 'boss_raid' && stepper.isBossAlly) {
        damageBossAlly(state, stepper, 20, 'Взрыв Глитч-голограммы', events);
      } else if (!tryBlockControlWithKrypton(state, stepper, events)) {
        stepper.stunnedTurns = Math.max(stepper.stunnedTurns ?? 0, 1);
      }
    }
  }
}

/**
 * Soundwave's autonomous flying Laserbeak mini-drone: fires at nearest enemy & heals wounded ally at end of owner turn!
 */
function tickLaserbeakDronesForTeam(state: GameState, team: Team, events: GameEvent[]): void {
  const drones = (state.zones ?? []).filter((z) => z.kind === 'laserbeak_drone' && z.owner === team);
  for (const drone of drones) {
    if (state.winner) break;
    if (state.mode === 'boss_raid') {
      const bossAlly = getBossAllies(state).find((ba) => chebyshevDist(drone.pos, ba.pos) <= 3);
      const minion = state.minions.find((m) => chebyshevDist(drone.pos, m.pos) <= 3);
      const bossCell = state.boss
        ? {
            row: Math.max(state.boss.pos.row, Math.min(drone.pos.row, state.boss.pos.row + state.boss.height - 1)),
            col: Math.max(state.boss.pos.col, Math.min(drone.pos.col, state.boss.pos.col + state.boss.width - 1)),
          }
        : null;
      if (bossAlly) {
        events.push(
          { type: 'vfx_beam', kind: 'blaster_red', from: { ...drone.pos }, to: { ...bossAlly.pos } },
          { type: 'sound', sfx: 'laser', unitId: 'cyb_soundwave', cue: 'cyb_soundwave' }
        );
        damageBossAlly(state, bossAlly, 12, 'Дрон Лазербик', events);
      } else if (minion) {
        events.push(
          { type: 'vfx_beam', kind: 'blaster_red', from: { ...drone.pos }, to: { ...minion.pos } },
          { type: 'sound', sfx: 'laser', unitId: 'cyb_soundwave', cue: 'cyb_soundwave' }
        );
        damageMinion(state, minion, 12, 'Дрон Лазербик', events);
      } else if (bossCell && chebyshevDist(drone.pos, bossCell) <= 4) {
        events.push(
          { type: 'vfx_beam', kind: 'blaster_red', from: { ...drone.pos }, to: bossCell },
          { type: 'sound', sfx: 'laser', unitId: 'cyb_soundwave', cue: 'cyb_soundwave' }
        );
        damageBoss(state, 12, bossCell, 'Дрон Лазербик', events);
      }
      // Heal most wounded friendly unit within range 3 (+6 HP, including 2×2 Optimus!)
      const wounded = getAllFriendlyRaidUnits(state)
        .filter((u) => u.hp < u.maxHp && chebyshevDist(drone.pos, u.pos) <= 4)
        .sort((a, b) => a.hp / a.maxHp - b.hp / b.maxHp)[0];
      if (wounded) {
        const gain = Math.min(6, wounded.maxHp - wounded.hp);
        wounded.hp += gain;
        events.push(
          { type: 'vfx_burst', kind: 'medic_heal', pos: { ...wounded.pos } },
          { type: 'floating_text', pos: { ...wounded.pos }, text: `🦅 +${gain} HP`, color: 'lime' }
        );
      }
    } else {
      const target = state.pieces
        .filter((p) => p.team !== team && chebyshevDist(drone.pos, p.pos) <= 3)
        .sort((a, b) => chebyshevDist(drone.pos, a.pos) - chebyshevDist(drone.pos, b.pos))[0];
      if (target) {
        events.push(
          { type: 'vfx_beam', kind: 'blaster_red', from: { ...drone.pos }, to: { ...target.pos } },
          { type: 'floating_text', pos: { ...target.pos }, text: 'ЛАЗЕРБИК!', color: 'red' },
          { type: 'sound', sfx: 'laser', unitId: 'cyb_soundwave', cue: 'cyb_soundwave' }
        );
        const weakened = (target.stunnedTurns ?? 0) > 0 || (target.noAttackTurns ?? 0) > 0 || target.frozenTurns > 0;
        if (weakened && !isKingUnit(target)) {
          eliminateChessPiece(state, target, null, events, 'Дрон Лазербик', { isIndirect: true });
        } else if (!tryBlockControlWithKrypton(state, target, events)) {
          target.noAttackTurns = Math.max(target.noAttackTurns ?? 0, 1);
        }
      }
    }
  }
}

/**
 * Starscream's 1-turn Delayed Carpet Bombing: detonates all owner `airstrike_telegraph` zones at the start of owner's turn!
 */
function detonateAirstrikesForTeam(state: GameState, team: Team, events: GameEvent[]): void {
  const strikes = (state.zones ?? []).filter((z) => z.kind === 'airstrike_telegraph' && z.owner === team);
  if (strikes.length === 0) return;
  state.zones = state.zones.filter((z) => !(z.kind === 'airstrike_telegraph' && z.owner === team));

  const first = strikes[0].pos;
  const last = strikes[strikes.length - 1].pos;
  events.push(
    { type: 'vfx_beam', kind: 'airstrike_run', from: { ...first }, to: { ...last }, width: 1.4 },
    { type: 'sound', sfx: 'explosion', unitId: 'cyb_starscream', cue: 'cyb_starscream' }
  );

  let bossHitOnce = false;
  const hitPieceIds = new Set<string>();

  for (const s of strikes) {
    if (state.winner) break;
    const dmg = s.damage ?? 34;
    events.push(
      { type: 'vfx_burst', kind: 'explosion', pos: { ...s.pos } },
      { type: 'floating_text', pos: { ...s.pos }, text: 'АВИАУДАР!', color: 'amber' }
    );
    const obs = getObstacleAt(state, s.pos);
    if (obs) {
      state.obstacles = state.obstacles.filter((o) => o.id !== obs.id);
    }
    if (state.mode === 'boss_raid') {
      if (state.boss && isBossAt(state.boss, s.pos) && !bossHitOnce) {
        bossHitOnce = true;
        damageBoss(state, dmg, s.pos, 'Ковровая бомбардировка Старскрима', events, {
          pierceShield: true,
        });
      }
      const m = getMinionAt(state, s.pos);
      if (m) damageMinion(state, m, dmg, 'Ковровая бомбардировка Старскрима', events);
      const ba = getBossAllyAt(state, s.pos);
      if (ba && !hitPieceIds.has(ba.id)) {
        hitPieceIds.add(ba.id);
        damageBossAlly(state, ba, dmg, 'Ковровая бомбардировка Старскрима', events);
      }
    } else {
      const victim = getPieceAt(state, s.pos);
      if (victim && victim.team !== team && !hitPieceIds.has(victim.id)) {
        hitPieceIds.add(victim.id);
        if (isKingUnit(victim)) {
          if (victim.lives && victim.lives > 1) {
            eliminateChessPiece(state, victim, null, events, 'Ковровая бомбардировка Старскрима', {
              isExplosion: true,
              isIndirect: true,
              pierceArmor: true,
            });
          } else if (!tryBlockControlWithKrypton(state, victim, events)) {
            victim.stunnedTurns = Math.max(victim.stunnedTurns ?? 0, 1);
          }
        } else {
          eliminateChessPiece(state, victim, null, events, 'Ковровая бомбардировка Старскрима', {
            isExplosion: true,
            isIndirect: true,
            pierceArmor: true,
          });
        }
      }
    }
  }
  addLog(state, `Ковровая бомбардировка Старскрима накрыла ${strikes.length} клетки!`, 'ability');
}

function finishChessTurn(state: GameState, events: GameEvent[]): void {
  const endingTeam = state.activeTeam;

  // Run Engineer auto-turrets & Soundwave Laserbeak drones for endingTeam before switching turn!
  tickTurretsForTeam(state, endingTeam, events);
  if (state.winner) return;
  tickLaserbeakDronesForTeam(state, endingTeam, events);
  if (state.winner) return;

  // Handle "Double Turn" Random Event!
  let nextTeam: Team = endingTeam === 'white' ? 'black' : 'white';
  let usedDoubleTurn = false;
  if (state.extraTurnTeam === endingTeam) {
    state.extraTurnTeam = null;
    nextTeam = endingTeam;
    usedDoubleTurn = true;
    addLog(
      state,
      `${endingTeam === 'white' ? 'Белые' : 'Чёрные'} используют Событие «Двойной ход»!`,
      'ability'
    );
  }

  // Tick Madness end-of-turn mechanics (Tricky pushback/revives, Bomber mines, Corpses, Webs)
  tickMadnessEndOfTurn(state, endingTeam, nextTeam, events);
  if (state.winner) return;

  // Clear 1-turn statuses for endingTeam
  for (const p of state.pieces) {
    if (p.team === endingTeam) {
      if (p.frozenTurns > 0) p.frozenTurns -= 1;
      if (p.stunnedTurns && p.stunnedTurns > 0) p.stunnedTurns -= 1;
      if (p.reloadTurns && p.reloadTurns > 0) p.reloadTurns -= 1;
      if (p.noAttackTurns && p.noAttackTurns > 0) p.noAttackTurns -= 1;
      if (p.bloodTrappedTurns && p.bloodTrappedTurns > 0) p.bloodTrappedTurns -= 1;
      if (p.invulnerableTurns && p.invulnerableTurns > 0) p.invulnerableTurns -= 1;
      if (p.catMutationTurns && p.catMutationTurns > 0) {
        p.catMutationTurns -= 1;
        if (p.catMutationTurns === 0) {
          p.catShieldActive = false;
        }
      }
      p.trickyToggledThisTurn = false;
      if (!usedDoubleTurn) {
        p.furyActive = false;
        p.extraMoveSource = null;
      }
    }
    p.sandevistanActive = false;
    p.sandevistanMovesLeft = 0;
    p.extraMovesLeft = 0;
  }

  state.lockedPieceId = null;
  state.activeTeam = nextTeam;
  if (usedDoubleTurn) {
    state.extraActionSource = 'event_double_turn';
  } else {
    const pendingFuryPiece = state.pieces.find((p) => p.team === nextTeam && p.furyActive);
    state.extraActionSource = pendingFuryPiece
      ? (pendingFuryPiece.extraMoveSource ?? 'madness_rage')
      : null;
  }
  if (nextTeam === 'white' && endingTeam === 'black') {
    state.turnNumber += 1;
    state.stats.turns = state.turnNumber;
    if (state.fogTurns > 0) state.fogTurns -= 1;
  }

  // Tick down cooldowns, disguise, obstacles & zones for nextTeam
  for (const p of state.pieces) {
    if (p.team === nextTeam) {
      tickPieceCooldowns(p);
      if (p.disguisedTurns && p.disguisedTurns > 0) {
        p.disguisedTurns -= 1;
      }
    }
  }

  state.obstacles = state.obstacles
    .map((o) => (o.owner === nextTeam ? { ...o, turnsRemaining: o.turnsRemaining - 1 } : o))
    .filter((o) => o.turnsRemaining > 0);

  state.zones = (state.zones ?? [])
    .map((z) =>
      z.owner === nextTeam || (z.owner === 'neutral' && nextTeam === 'white' && endingTeam === 'black')
        ? { ...z, turnsRemaining: z.turnsRemaining - 1 }
        : z
    )
    .filter((z) => z.turnsRemaining > 0 || z.kind === 'fire_telegraph' || z.kind === 'airstrike_telegraph');

  // Detonate any pending Starscream Carpet Bombing for nextTeam at start of their turn!
  detonateAirstrikesForTeam(state, nextTeam, events);
  if (state.winner) return;

  // Trigger deterministic Random Board Events hook (Phase 5!)
  boardEventTurnHook?.(state, endingTeam, nextTeam, events);
}

function finishBossRaidRound(state: GameState, events: GameEvent[]): void {
  // Capture pre-existing Sans Nightmare Karma (KR) so newly applied KR stays visible for 1 full squad turn
  const pendingKarma = getRaidHeroes(state)
    .filter((p) => (p.karmaDamage ?? 0) > 0)
    .map((p) => {
      const dmg = p.karmaDamage!;
      p.karmaDamage = 0;
      return { id: p.id, dmg };
    });

  // Player TF2 Engineer Turrets & Soundwave Laserbeak drones auto-fire at end of squad round!
  tickTurretsForTeam(state, 'white', events);
  if (state.winner) return;
  tickLaserbeakDronesForTeam(state, 'white', events);
  if (state.winner) return;

  // TF2 Heavy Boss-Raid Option A Sandvich bonus: wounded Heavy ending turn while spun-up without acting restores +8 HP!
  const heavyKing = getRaidHeroes(state).find(
    (h) => resolvePieceUnitId(h) === 'tf2_heavy' && h.heavySpunUp && !h.hasActedThisTurn && h.hp > 0 && h.hp < h.maxHp
  );
  if (heavyKing) {
    const heal = Math.min(8, heavyKing.maxHp - heavyKing.hp);
    heavyKing.hp += heal;
    events.push(
      { type: 'vfx_burst', kind: 'medic_heal', pos: { ...heavyKing.pos } },
      { type: 'floating_text', pos: { ...heavyKing.pos }, text: `БУТЕРБРОД! +${heal} HP`, color: 'lime' },
      { type: 'sound', sfx: 'buffFestive', unitId: 'tf2_heavy', cue: 'heavy_sandvich' }
    );
    addLog(state, `Пулемётчик перекусил Бутербродом в Раскрутке (+${heal} HP)!`, 'ability');
  }

  // Autonomous Player NPC Ally (Optimus Prime in Megatron Boss Raid) acts before Boss turn!
  executePlayerNpcAlliesTurn(state, events);
  if (state.winner) return;

  executeBossTurn(state, events);
  if (state.winner) return;

  state.turnNumber += 1;
  state.stats.turns = state.turnNumber;
  state.actionPoints = state.maxActionPoints;
  state.lockedPieceId = null;
  state.extraActionSource = null;

  for (const p of state.pieces) {
    p.hasActedThisTurn = false;
    p.sandevistanActive = false;
    p.sandevistanMovesLeft = 0;
    tickPieceCooldowns(p);
    if (p.frozenTurns > 0) p.frozenTurns -= 1;
    if (p.stunnedTurns && p.stunnedTurns > 0) p.stunnedTurns -= 1;
    if (p.disguisedTurns && p.disguisedTurns > 0) p.disguisedTurns -= 1;
  }

  state.obstacles = state.obstacles
    .map((o) => ({ ...o, turnsRemaining: o.turnsRemaining - 1 }))
    .filter((o) => o.turnsRemaining > 0);

  // Detonate Starscream's 1-turn Delayed Carpet Bombing at the START of the squad's next turn BEFORE expiring!
  detonateAirstrikesForTeam(state, 'white', events);
  if (state.winner) return;

  state.zones = (state.zones ?? [])
    .map((z) => ({ ...z, turnsRemaining: z.turnsRemaining - 1 }))
    .filter((z) => z.turnsRemaining > 0);

  // Sans Nightmare Karma (KR): deal delayed -6 HP at the start of the squad's next turn!
  for (const item of pendingKarma) {
    if (state.winner) break;
    const hero = state.pieces.find((p) => p.id === item.id);
    if (!hero) continue;
    events.push({
      type: 'floating_text',
      pos: { ...hero.pos },
      text: `KR -${item.dmg}`,
      color: 'violet',
    });
    damageHeroInRaid(state, hero, item.dmg, 'Карма Санса (KR)', events);
  }

  // Godzilla Radiation Zone standing tick & Scientist Skibidi passive auto-repair at start of squad turn
  if (!state.winner) {
    const radDmg = (state.bossDifficulty ?? state.boss?.difficulty) === 'nightmare' ? 8 : 6;
    for (const hero of [...getRaidHeroes(state)]) {
      if (state.winner) break;
      const onRad = (state.zones ?? []).some(
        (z) => z.kind === 'radiation_zone' && samePos(z.pos, hero.pos)
      );
      if (onRad && !isImmuneToSlowAndTraps(hero)) {
        events.push({
          type: 'floating_text',
          pos: { ...hero.pos },
          text: `☢ РАД -${radDmg}`,
          color: 'cyan',
        });
        damageHeroInRaid(state, hero, radDmg, 'Радиация Годзиллы', events);
      }
    }

    for (const sci of getRaidHeroes(state).filter(
      (p) => resolvePieceUnitId(p) === 'sk_scientist' && p.hp > 0
    )) {
      const target = getAllFriendlyRaidUnits(state)
        .filter((u) => u.hp > 0 && u.hp < u.maxHp && chebyshevDist(sci.pos, u.pos) <= 2)
        .sort((a, b) => a.hp / a.maxHp - b.hp / b.maxHp)[0];
      if (target) {
        const gained = Math.min(target.maxHp - target.hp, 5);
        target.hp += gained;
        events.push({
          type: 'floating_text',
          pos: { ...target.pos },
          text: `+${gained} HP`,
          color: 'lime',
        });
        if (resolvePieceUnitId(target) === 'tf2_heavy') {
          events.push({ type: 'sound', sfx: 'buffFestive', unitId: 'tf2_heavy', cue: 'heavy_sandvich' });
        }
      }
    }
  }
}

function updateCheckStatus(state: GameState): void {
  if (state.mode === 'boss_raid' || state.winner) {
    state.inCheckTeam = null;
    return;
  }

  if (isKingThreatened(state, state.activeTeam)) {
    state.inCheckTeam = state.activeTeam;
  } else {
    const other: Team = state.activeTeam === 'white' ? 'black' : 'white';
    state.inCheckTeam = isKingThreatened(state, other) ? other : null;
  }
}

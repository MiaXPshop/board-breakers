import { executeAbilityOnState } from './abilities';
import {
  addLog,
  cloneState,
  formatCoord,
  getMinionAt,
  getPieceAt,
  isBossAt,
  samePos,
} from './board';
import {
  createBossRaidSquad,
  createInitialBoss,
  executeBossTurn,
  seedInitialBossTelegraphs,
} from './bosses';
import { CHARACTER_CATALOG } from './characters';
import { damageBoss, damageMinion, eliminateChessPiece } from './combat';
import { getLegalMoves, isKingThreatened } from './moves';
import {
  ActionResult,
  BossId,
  GameAction,
  GameEvent,
  GameMode,
  GameState,
  Piece,
  PieceType,
  Team,
} from './types';

function createStandardChessPieces(): Piece[] {
  const backRank: PieceType[] = [
    'rook',
    'knight',
    'bishop',
    'queen',
    'king',
    'bishop',
    'knight',
    'rook',
  ];
  const pieces: Piece[] = [];

  const makePiece = (team: Team, type: PieceType, row: number, col: number, idx: number): Piece => {
    const def = CHARACTER_CATALOG[type];
    return {
      id: `${team}-${type}-${idx}`,
      type,
      team,
      pos: { row, col },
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
    };
  };

  for (let c = 0; c < 8; c++) {
    pieces.push(makePiece('black', backRank[c], 0, c, c));
    pieces.push(makePiece('black', 'pawn', 1, c, c));
    pieces.push(makePiece('white', 'pawn', 6, c, c));
    pieces.push(makePiece('white', backRank[c], 7, c, c));
  }

  return pieces;
}

export function createChessGame(
  mode: Extract<GameMode, 'chess_ai' | 'chess_pvp' | 'chess_online'>,
  seed = Date.now() >>> 0
): GameState {
  const state: GameState = {
    mode,
    turnNumber: 1,
    activeTeam: 'white',
    pieces: createStandardChessPieces(),
    obstacles: [],
    minions: [],
    boss: null,
    actionPoints: 1,
    maxActionPoints: 1,
    lockedPieceId: null,
    inCheckTeam: null,
    winner: null,
    winReason: null,
    log: [],
    stats: { turns: 1, damageDealt: 0, abilitiesUsed: 0, enemiesDefeated: 0 },
    rngState: seed || 1337,
    nextIdCounter: 1,
  };

  addLog(
    state,
    mode === 'chess_ai'
      ? 'Началась партия: Кроссовер-шахматы (Игрок vs ИИ). Уничтожьте вражеского Короля!'
      : mode === 'chess_online'
        ? 'Началась онлайн-партия P2P! Белые ходят первыми — уничтожьте вражеского Короля!'
        : 'Началась партия: Кроссовер-шахматы (2 игрока). Ход Белых!',
    'info'
  );
  return state;
}

export function createBossGame(bossId: BossId, seed = Date.now() >>> 0): GameState {
  const boss = createInitialBoss(bossId);
  const state: GameState = {
    mode: 'boss_raid',
    turnNumber: 1,
    activeTeam: 'white',
    pieces: createBossRaidSquad(),
    obstacles: [],
    minions: [],
    boss,
    actionPoints: 2,
    maxActionPoints: 2,
    lockedPieceId: null,
    inCheckTeam: null,
    winner: null,
    winReason: null,
    log: [],
    stats: { turns: 1, damageDealt: 0, abilitiesUsed: 0, enemiesDefeated: 0 },
    rngState: seed || 4242,
    nextIdCounter: 1,
  };

  seedInitialBossTelegraphs(state);
  addLog(
    state,
    `БОСС-ФАЙТ: ${boss.name} (${boss.subtitle})! Защищай Короля Майкла Майерса и избегай красных телеграфов.`,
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
    // Allow ending turn in Boss Raid (or finishing remaining Sandevistan action early)
    if (state.mode === 'boss_raid') {
      clearSandevistanLock(state);
      finishBossRaidRound(state, events);
      return { state, events, valid: true };
    }

    // In Chess, allow ending turn early ONLY if Sandevistan still has its optional 2nd action
    if (state.lockedPieceId) {
      clearSandevistanLock(state);
      finishChessTurn(state, events);
      return { state, events, valid: true };
    }

    return { state: prevState, events: [], valid: false };
  }

  if (action.type === 'USE_ABILITY') {
    const piece = state.pieces.find((p) => p.id === action.pieceId);
    if (!piece) return { state: prevState, events: [], valid: false };

    const { ok, consumedTurnAction } = executeAbilityOnState(
      state,
      piece,
      action.abilityId,
      action.target,
      events
    );
    if (!ok) return { state: prevState, events: [], valid: false };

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
    if (!piece) return { state: prevState, events: [], valid: false };

    const legalMoves = getLegalMoves(state, piece);
    const chosenMove = legalMoves.find((m) => samePos(m.to, action.to));
    if (!chosenMove) {
      return { state: prevState, events: [], valid: false };
    }

    const from = { ...piece.pos };
    const isSandevistanMove = piece.sandevistanActive && piece.sandevistanMovesLeft > 0;
    const isSecondFreeSandevistan =
      isSandevistanMove && piece.sandevistanMovesLeft === 1;

    if (state.mode === 'boss_raid' && isBossAt(state.boss, action.to)) {
      // Bounce-back attack against Boss! Hero lunges onto boss cell, deals damage, bounces back to origin!
      piece.hasMoved = true;
      events.push({
        type: 'bounce_attack',
        pieceId: piece.id,
        from,
        target: { ...action.to },
        sandevistan: isSandevistanMove,
      });
      const def = CHARACTER_CATALOG[piece.type];
      damageBoss(state, piece.attack, action.to, def.name, events);
    } else if (state.mode === 'boss_raid' && getMinionAt(state, action.to)) {
      // Attack minion: if killed, occupy cell; if survives, bounce back!
      const minion = getMinionAt(state, action.to)!;
      const def = CHARACTER_CATALOG[piece.type];
      piece.hasMoved = true;
      const killed = damageMinion(state, minion, piece.attack, def.name, events);
      if (killed) {
        piece.pos = { ...action.to };
        events.push({
          type: 'move',
          pieceId: piece.id,
          from,
          to: { ...action.to },
          sandevistan: isSandevistanMove,
        });
      } else {
        events.push({
          type: 'bounce_attack',
          pieceId: piece.id,
          from,
          target: { ...action.to },
          sandevistan: isSandevistanMove,
        });
      }
    } else {
      // Standard move or Crossover Chess capture
      const victim = getPieceAt(state, action.to);
      if (victim && victim.team !== piece.team) {
        events.push({ type: 'sound', sfx: 'capture' });
        eliminateChessPiece(state, victim, piece, events);
      } else {
        events.push({ type: 'sound', sfx: isSandevistanMove ? 'sandevistan' : 'move' });
        if (state.mode !== 'boss_raid') {
          const teamLabel = piece.team === 'white' ? 'Белые' : 'Чёрные';
          const def = CHARACTER_CATALOG[piece.type];
          addLog(
            state,
            `${teamLabel}: ${def.name} ${formatCoord(from)} → ${formatCoord(action.to)}${isSandevistanMove ? ' (Сандевистан)' : ''}`,
            isSandevistanMove ? 'ability' : 'info'
          );
        }
      }

      piece.pos = { ...action.to };
      piece.hasMoved = true;
      events.push({
        type: 'move',
        pieceId: piece.id,
        from,
        to: { ...action.to },
        sandevistan: isSandevistanMove,
      });

      // Pawn promotion in Crossover Chess -> becomes Superman (Queen)!
      if (
        state.mode !== 'boss_raid' &&
        piece.type === 'pawn' &&
        ((piece.team === 'white' && piece.pos.row === 0) ||
          (piece.team === 'black' && piece.pos.row === 7))
      ) {
        piece.type = 'queen';
        piece.cooldowns = {};
        piece.sandevistanActive = false;
        piece.sandevistanMovesLeft = 0;
        if (state.lockedPieceId === piece.id) {
          state.lockedPieceId = null;
        }
        events.push(
          { type: 'floating_text', pos: { ...piece.pos }, text: 'СУПЕРМЕН!', color: 'amber' },
          { type: 'vfx_burst', kind: 'revive', pos: { ...piece.pos } }
        );
        addLog(
          state,
          `Дэвид Мартинес дошёл до конца доски и превратился в Супермена (${formatCoord(piece.pos)})!`,
          'ability'
        );
      }
    }

    if (state.winner) {
      return { state, events, valid: true };
    }

    // Handle Sandevistan multi-action progression vs normal action end
    if (isSandevistanMove) {
      piece.sandevistanMovesLeft = Math.max(0, piece.sandevistanMovesLeft - 1);

      if (piece.sandevistanMovesLeft > 0) {
        // First of the 2 Sandevistan actions completed!
        if (state.mode === 'boss_raid') {
          // 1st move consumes 1 normal AP; 2nd move will be FREE (0 AP)!
          state.actionPoints = Math.max(0, state.actionPoints - 1);
          // Keep piece usable for its 2nd free action
          piece.hasActedThisTurn = false;
          state.lockedPieceId = piece.id;

          // If David has no legal moves left after 1st move, close Sandevistan cleanly
          if (getLegalMoves(state, piece).length === 0) {
            piece.sandevistanActive = false;
            piece.sandevistanMovesLeft = 0;
            piece.hasActedThisTurn = true;
            state.lockedPieceId = null;
            if (state.actionPoints <= 0) {
              finishBossRaidRound(state, events);
            }
          }
        } else {
          // Crossover Chess: turn stays with the same player for David's 2nd move!
          state.lockedPieceId = piece.id;
          if (getLegalMoves(state, piece).length === 0) {
            piece.sandevistanActive = false;
            piece.sandevistanMovesLeft = 0;
            state.lockedPieceId = null;
            finishChessTurn(state, events);
          }
        }
      } else {
        // Second (final) Sandevistan action completed!
        piece.sandevistanActive = false;
        piece.sandevistanMovesLeft = 0;
        state.lockedPieceId = null;
        handleActionCompleted(state, piece, isSecondFreeSandevistan, events);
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
  const resignLabel = resigningTeam === 'white' ? 'Белые (Неон-Циан)' : 'Чёрные (Неон-Алые)';
  const winnerLabel = winnerTeam === 'white' ? 'Белые (Неон-Циан)' : 'Чёрные (Неон-Алые)';

  state.winner = winnerTeam;
  state.lockedPieceId = null;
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
    p.hasActedThisTurn = true;
  }
  state.lockedPieceId = null;
}

function tickPieceCooldowns(piece: Piece): void {
  const next: Piece['cooldowns'] = {};
  for (const [key, val] of Object.entries(piece.cooldowns)) {
    if (typeof val === 'number' && val > 1) {
      next[key as keyof Piece['cooldowns']] = val - 1;
    }
  }
  piece.cooldowns = next;
}

function finishChessTurn(state: GameState, _events: GameEvent[]): void {
  const endingTeam = state.activeTeam;
  const nextTeam: Team = endingTeam === 'white' ? 'black' : 'white';

  // Unfreeze endingTeam pieces (their 1-turn freeze has now been served!)
  for (const p of state.pieces) {
    if (p.team === endingTeam && p.frozenTurns > 0) {
      p.frozenTurns -= 1;
    }
    p.sandevistanActive = false;
    p.sandevistanMovesLeft = 0;
  }

  state.lockedPieceId = null;
  state.activeTeam = nextTeam;
  if (nextTeam === 'white') {
    state.turnNumber += 1;
    state.stats.turns = state.turnNumber;
  }

  // Tick down all independent cooldowns & obstacles owned by nextTeam at start of their turn
  for (const p of state.pieces) {
    if (p.team === nextTeam) {
      tickPieceCooldowns(p);
    }
  }

  state.obstacles = state.obstacles
    .map((o) => (o.owner === nextTeam ? { ...o, turnsRemaining: o.turnsRemaining - 1 } : o))
    .filter((o) => o.turnsRemaining > 0);
}

function finishBossRaidRound(state: GameState, events: GameEvent[]): void {
  // Run Boss turn (telegraph resolution, minions, boss movement, next telegraphs)
  executeBossTurn(state, events);
  if (state.winner) return;

  // Start next player round
  state.turnNumber += 1;
  state.stats.turns = state.turnNumber;
  state.actionPoints = state.maxActionPoints;
  state.lockedPieceId = null;

  for (const p of state.pieces) {
    p.hasActedThisTurn = false;
    p.sandevistanActive = false;
    p.sandevistanMovesLeft = 0;
    tickPieceCooldowns(p);
    if (p.frozenTurns > 0) p.frozenTurns -= 1;
  }

  // Tick down player obsidian blocks
  state.obstacles = state.obstacles
    .map((o) => ({ ...o, turnsRemaining: o.turnsRemaining - 1 }))
    .filter((o) => o.turnsRemaining > 0);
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

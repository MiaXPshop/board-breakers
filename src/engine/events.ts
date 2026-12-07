import {
  ALL_EIGHT_DIRS,
  addLog,
  chebyshevDist,
  findMyersEscapeSquare,
  formatCoord,
  getBoardSize,
  getPieceAt,
  inBounds,
  isCellFree,
  nextRandom,
  nextUid,
  pickRandom,
  samePos,
} from './board';
import { getPieceDef } from './characters';
import {
  eliminateChessPiece,
  isImmuneToKnockback,
  tryBlockControlWithKrypton,
} from './combat';
import {
  createUnitPiece,
  defaultUnitIdForPieceType,
  isKingUnit,
} from './factions';
import { registerBoardEventHooks } from './gameReducer';
import { GameEvent, GameState, Piece, Pos, RandomEventId, Team } from './types';

export const ALL_RANDOM_EVENT_IDS: readonly RandomEventId[] = [
  'mine',
  'portal',
  'whirlwind',
  'fire',
  'freeze',
  'gift',
  'double_turn',
  'fog',
  'chickens',
  'swap',
  'black_hole',
  'turret_crate',
  'holiday',
  'flood',
  'cat_mutation',
] as const;

export const RANDOM_EVENT_LABELS: Record<RandomEventId, string> = {
  mine: 'Мина',
  portal: 'Парный Телепорт',
  whirlwind: 'Вихрь 3×3',
  fire: 'Пожар (телеграф 2х)',
  freeze: 'Заморозка',
  gift: 'Подарок-воскрешение',
  double_turn: 'Двойной ход',
  fog: 'Туман войны',
  chickens: '2 нейтральные Курицы',
  swap: 'Обмен местами',
  black_hole: 'Чёрная дыра',
  turret_crate: 'Ящик с турелью',
  holiday: 'Праздник (неуязвимость + ×2 ход)',
  flood: 'Потоп',
  cat_mutation: 'Кошачья мутация',
};

function getAllFreeCells(state: GameState): Pos[] {
  const size = getBoardSize(state);
  const out: Pos[] = [];
  for (let r = 0; r < size; r++) {
    for (let c = 0; c < size; c++) {
      const p = { row: r, col: c };
      if (isCellFree(state, p)) out.push(p);
    }
  }
  return out;
}

/**
 * Triggers a specific deterministic board event (also callable directly in tests!).
 */
export function triggerRandomEventById(
  state: GameState,
  eventId: RandomEventId,
  activeTeam: Team,
  events: GameEvent[]
): void {
  const boardSize = getBoardSize(state);
  state.lastEventId = eventId;
  if (state.matchStats) {
    state.matchStats.randomEventsTriggered += 1;
    state.matchStats.eventCounts[eventId] = (state.matchStats.eventCounts[eventId] ?? 0) + 1;
  }

  switch (eventId) {
    case 'mine': {
      const free = getAllFreeCells(state);
      if (free.length === 0) return;
      const pos = pickRandom(state, free);
      state.zones.push({
        id: nextUid(state, 'ev-mine'),
        kind: 'mine',
        pos,
        owner: 'neutral',
        turnsRemaining: 6,
        radius: 1,
      });
      events.push(
        { type: 'vfx_burst', kind: 'obsidian', pos },
        { type: 'floating_text', pos, text: 'МИНА!', color: 'red' },
        { type: 'sound', sfx: 'obsidian' }
      );
      addLog(state, `Событие «Мина»: на ${formatCoord(pos, boardSize)} появилась мина!`, 'warning');
      break;
    }

    case 'portal': {
      const free = getAllFreeCells(state);
      if (free.length < 2) return;
      const posA = pickRandom(state, free);
      const rest = free.filter((c) => !samePos(c, posA));
      const posB = pickRandom(state, rest);
      const pairId = nextUid(state, 'portalpair');
      state.zones.push(
        { id: nextUid(state, 'portal'), kind: 'portal', pos: posA, owner: 'neutral', turnsRemaining: 5, pairId },
        { id: nextUid(state, 'portal'), kind: 'portal', pos: posB, owner: 'neutral', turnsRemaining: 5, pairId }
      );
      events.push(
        { type: 'vfx_burst', kind: 'portal_warp', pos: posA },
        { type: 'vfx_burst', kind: 'portal_warp', pos: posB },
        { type: 'floating_text', pos: posA, text: 'ПОРТАЛ A', color: 'violet' },
        { type: 'floating_text', pos: posB, text: 'ПОРТАЛ B', color: 'violet' },
        { type: 'sound', sfx: 'disguise' }
      );
      addLog(
        state,
        `Событие «Парный Телепорт»: открыты порталы ${formatCoord(posA, boardSize)} ⇄ ${formatCoord(posB, boardSize)}!`,
        'ability'
      );
      break;
    }

    case 'whirlwind': {
      const center: Pos = {
        row: Math.min(boardSize - 2, Math.max(1, Math.floor(nextRandom(state) * (boardSize - 2)) + 1)),
        col: Math.min(boardSize - 2, Math.max(1, Math.floor(nextRandom(state) * (boardSize - 2)) + 1)),
      };
      const affected = state.pieces.filter((p) => chebyshevDist(p.pos, center) <= 1);
      for (const p of affected) {
        if (isImmuneToKnockback(p)) continue;
        const dr = Math.sign(p.pos.row - center.row) || (nextRandom(state) < 0.5 ? -1 : 1);
        const dc = Math.sign(p.pos.col - center.col) || (nextRandom(state) < 0.5 ? -1 : 1);
        const dest = { row: p.pos.row + dr, col: p.pos.col + dc };
        if (isCellFree(state, dest)) {
          p.pos = dest;
        }
      }
      events.push(
        { type: 'vfx_burst', kind: 'whirlwind', pos: center },
        { type: 'floating_text', pos: center, text: 'ВИХРЬ 3×3!', color: 'cyan' },
        { type: 'sound', sfx: 'waterWind' }
      );
      addLog(state, `Событие «Вихрь»: вихрь в центре ${formatCoord(center, boardSize)} раскидал фигуры!`, 'warning');
      break;
    }

    case 'fire': {
      const center: Pos = {
        row: Math.min(boardSize - 2, Math.max(1, Math.floor(nextRandom(state) * (boardSize - 2)) + 1)),
        col: Math.min(boardSize - 2, Math.max(1, Math.floor(nextRandom(state) * (boardSize - 2)) + 1)),
      };
      const fireCells: Pos[] = [
        center,
        { row: center.row, col: Math.min(boardSize - 1, center.col + 1) },
        { row: Math.min(boardSize - 1, center.row + 1), col: center.col },
      ];
      for (const c of fireCells) {
        state.zones.push({
          id: nextUid(state, 'fire-tel'),
          kind: 'fire_telegraph',
          pos: c,
          owner: 'neutral',
          turnsRemaining: 2,
        });
        events.push({ type: 'vfx_burst', kind: 'hellfire', pos: c });
      }
      events.push(
        { type: 'floating_text', pos: center, text: 'ПОЖАР ЧЕРЕЗ 2х!', color: 'red' },
        { type: 'sound', sfx: 'waterWind' }
      );
      addLog(state, `Событие «Пожар»: зона вокруг ${formatCoord(center, boardSize)} вспыхнет через 2 хода!`, 'warning');
      break;
    }

    case 'freeze': {
      const candidates = state.pieces.filter((p) => p.frozenTurns === 0);
      if (candidates.length === 0) return;
      const count = Math.min(2, candidates.length);
      const pool = [...candidates];
      let frozeAny = false;
      for (let i = 0; i < count; i++) {
        const picked = pickRandom(state, pool);
        const idx = pool.findIndex((x) => x.id === picked.id);
        if (idx !== -1) pool.splice(idx, 1);
        if (!tryBlockControlWithKrypton(state, picked, events)) {
          picked.frozenTurns = 1;
          frozeAny = true;
          events.push(
            { type: 'vfx_burst', kind: 'freeze', pos: { ...picked.pos } },
            { type: 'floating_text', pos: { ...picked.pos }, text: 'ЗАМОРОЗКА!', color: 'cyan' }
          );
        }
      }
      if (frozeAny) {
        events.push({ type: 'sound', sfx: 'iceFreeze' });
      }
      addLog(state, 'Событие «Заморозка»: внезапный мороз сковал случайные фигуры на 1 ход!', 'warning');
      break;
    }

    case 'gift': {
      const free = getAllFreeCells(state);
      if (free.length === 0) return;
      const pos = pickRandom(state, free);
      state.zones.push({
        id: nextUid(state, 'gift'),
        kind: 'gift',
        pos,
        owner: 'neutral',
        turnsRemaining: 6,
      });
      events.push(
        { type: 'vfx_burst', kind: 'confetti', pos },
        { type: 'floating_text', pos, text: 'ПОДАРОК!', color: 'amber' },
        { type: 'sound', sfx: 'buffFestive' }
      );
      addLog(state, `Событие «Подарок-воскрешение»: на ${formatCoord(pos, boardSize)} появился подарок!`, 'ability');
      break;
    }

    case 'double_turn': {
      state.extraTurnTeam = activeTeam;
      state.extraActionSource = 'event_double_turn';
      const anchor = state.pieces.find((p) => p.team === activeTeam)?.pos ?? { row: 0, col: 0 };
      events.push(
        { type: 'vfx_burst', kind: 'confetti', pos: anchor },
        { type: 'floating_text', pos: anchor, text: 'ДВОЙНОЙ ХОД!', color: 'cyan' },
        { type: 'sound', sfx: 'buffFestive' }
      );
      addLog(
        state,
        `Событие «Двойной ход»: ${activeTeam === 'white' ? 'Белые' : 'Чёрные'} получают 2 хода подряд!`,
        'ability'
      );
      break;
    }

    case 'fog': {
      state.fogTurns = 2;
      const mid = { row: Math.floor(boardSize / 2), col: Math.floor(boardSize / 2) };
      events.push(
        { type: 'vfx_burst', kind: 'fog_shroud', pos: mid },
        { type: 'floating_text', pos: mid, text: 'ТУМАН ВОЙНЫ (2х)', color: 'violet' },
        { type: 'sound', sfx: 'disguise' }
      );
      addLog(state, 'Событие «Туман войны»: видимость врагов ограничена на 2 хода!', 'warning');
      break;
    }

    case 'chickens': {
      const free = getAllFreeCells(state);
      const spawnCount = Math.min(2, free.length);
      const pool = [...free];
      for (let i = 0; i < spawnCount; i++) {
        const pos = pickRandom(state, pool);
        const idx = pool.findIndex((x) => samePos(x, pos));
        if (idx !== -1) pool.splice(idx, 1);
        state.neutrals.push({
          id: nextUid(state, 'chicken'),
          kind: 'chicken',
          name: 'Курица',
          pos,
          turnsRemaining: 4,
          hp: 1,
          maxHp: 1,
        });
        events.push(
          { type: 'vfx_burst', kind: 'clown_chaos', pos },
          { type: 'floating_text', pos, text: '🐔 КУРИЦА!', color: 'amber' }
        );
      }
      if (spawnCount > 0) {
        events.push({ type: 'sound', sfx: 'corpseBite' });
      }
      addLog(state, 'Событие «Курицы»: на поле выбежали 2 нейтральные курицы!', 'info');
      break;
    }

    case 'swap': {
      const nonKings = state.pieces.filter((p) => !isKingUnit(p));
      if (nonKings.length < 2) return;
      const a = pickRandom(state, nonKings);
      const rest = nonKings.filter((p) => p.id !== a.id);
      const b = pickRandom(state, rest);
      const posA = { ...a.pos };
      const posB = { ...b.pos };
      a.pos = posB;
      b.pos = posA;
      state.lastMove = { from: posA, to: posB, kind: 'swap', pieceId: a.id };
      events.push(
        { type: 'vfx_burst', kind: 'portal_warp', pos: posA },
        { type: 'vfx_beam', kind: 'shadow_step', from: posA, to: posB },
        { type: 'vfx_burst', kind: 'portal_warp', pos: posB },
        { type: 'floating_text', pos: posB, text: 'ОБМЕН МЕСТАМИ!', color: 'violet' },
        { type: 'sound', sfx: 'disguise' }
      );
      addLog(
        state,
        `Событие «Обмен местами»: ${getPieceDef(a).name} и ${getPieceDef(b).name} поменялись позициями!`,
        'ability'
      );
      break;
    }

    case 'black_hole': {
      const center: Pos = {
        row: Math.min(boardSize - 2, Math.max(1, Math.floor(nextRandom(state) * (boardSize - 2)) + 1)),
        col: Math.min(boardSize - 2, Math.max(1, Math.floor(nextRandom(state) * (boardSize - 2)) + 1)),
      };
      state.zones.push({
        id: nextUid(state, 'bh'),
        kind: 'black_hole',
        pos: center,
        owner: 'neutral',
        turnsRemaining: 2,
      });
      const nearby = state.pieces.filter(
        (p) => !samePos(p.pos, center) && chebyshevDist(p.pos, center) <= 2
      );
      for (const p of nearby) {
        if (isImmuneToKnockback(p)) continue;
        const dr = Math.sign(center.row - p.pos.row);
        const dc = Math.sign(center.col - p.pos.col);
        const dest = { row: p.pos.row + dr, col: p.pos.col + dc };
        if (isCellFree(state, dest)) {
          p.pos = dest;
        }
      }
      events.push(
        { type: 'vfx_burst', kind: 'black_hole', pos: center },
        { type: 'floating_text', pos: center, text: 'ЧЁРНАЯ ДЫРА!', color: 'violet' },
        { type: 'sound', sfx: 'hypnosis' }
      );
      addLog(state, `Событие «Чёрная дыра»: притянула фигуры к ${formatCoord(center, boardSize)}!`, 'warning');
      break;
    }

    case 'turret_crate': {
      const free = getAllFreeCells(state);
      if (free.length === 0) return;
      const pos = pickRandom(state, free);
      state.zones.push({
        id: nextUid(state, 'tcrate'),
        kind: 'turret_crate',
        pos,
        owner: 'neutral',
        turnsRemaining: 5,
      });
      events.push(
        { type: 'vfx_burst', kind: 'turret_deploy', pos },
        { type: 'floating_text', pos, text: 'ЯЩИК С ТУРЕЛЬЮ!', color: 'amber' },
        { type: 'sound', sfx: 'obsidian' }
      );
      addLog(state, `Событие «Ящик с турелью»: сброшен на ${formatCoord(pos, boardSize)}!`, 'ability');
      break;
    }

    case 'holiday': {
      // User Refinement #2: 1 random alive piece of activeTeam gets 1-turn invulnerability + double move!
      const allies = state.pieces.filter((p) => p.team === activeTeam);
      if (allies.length === 0) return;
      const lucky = pickRandom(state, allies);
      lucky.invulnerableTurns = 2; // protects through opponent's upcoming reply
      lucky.furyActive = true; // grants 2 consecutive moves on this turn!
      lucky.extraMoveSource = 'event_holiday';
      state.extraActionSource = 'event_holiday';
      events.push(
        { type: 'vfx_burst', kind: 'confetti', pos: { ...lucky.pos } },
        { type: 'floating_text', pos: { ...lucky.pos }, text: 'ПРАЗДНИК! 🛡×2', color: 'amber' },
        { type: 'sound', sfx: 'buffFestive' }
      );
      addLog(
        state,
        `Событие «Праздник»: ${getPieceDef(lucky).name} получает неуязвимость и двойной ход на 1 ход!`,
        'ability'
      );
      break;
    }

    case 'flood': {
      const isRow = nextRandom(state) < 0.5;
      const lineIdx = Math.floor(nextRandom(state) * boardSize);
      const dir = nextRandom(state) < 0.5 ? 1 : -1;
      const onLine = state.pieces.filter((p) =>
        isRow ? p.pos.row === lineIdx : p.pos.col === lineIdx
      );
      // Sort from edge inward so pieces don't block each other during wave shift
      onLine.sort((a, b) =>
        isRow
          ? (b.pos.col - a.pos.col) * dir
          : (b.pos.row - a.pos.row) * dir
      );
      for (const p of onLine) {
        if (isImmuneToKnockback(p)) continue;
        const dest: Pos = isRow
          ? { row: p.pos.row, col: p.pos.col + dir }
          : { row: p.pos.row + dir, col: p.pos.col };
        if (inBounds(dest, boardSize) && isCellFree(state, dest)) {
          p.pos = dest;
        }
      }
      const waveStart: Pos = isRow
        ? { row: lineIdx, col: dir > 0 ? 0 : boardSize - 1 }
        : { row: dir > 0 ? 0 : boardSize - 1, col: lineIdx };
      const waveEnd: Pos = isRow
        ? { row: lineIdx, col: dir > 0 ? boardSize - 1 : 0 }
        : { row: dir > 0 ? boardSize - 1 : 0, col: lineIdx };
      const waveAnchor: Pos = isRow
        ? { row: lineIdx, col: Math.floor(boardSize / 2) }
        : { row: Math.floor(boardSize / 2), col: lineIdx };
      events.push(
        { type: 'vfx_beam', kind: 'flood_wave', from: waveStart, to: waveEnd },
        { type: 'floating_text', pos: waveAnchor, text: 'ПОТОП!', color: 'cyan' },
        { type: 'sound', sfx: 'waterWind' }
      );
      addLog(
        state,
        `Событие «Потоп»: волна сдвинула ${isRow ? `ряд ${boardSize - lineIdx}` : `линию ${formatCoord({ row: 0, col: lineIdx }, boardSize)[0]}`} на 1 клетку!`,
        'warning'
      );
      break;
    }

    case 'cat_mutation': {
      // Mewgenics Easter Egg: random alive piece gets 2-turn Cat Mutation (1-hit shield + wild adjacent pounce!)
      const allies = state.pieces.filter((p) => p.team === activeTeam);
      if (allies.length === 0) return;
      const nonMutated = allies.filter((p) => (p.catMutationTurns ?? 0) === 0);
      const picked = pickRandom(state, nonMutated.length > 0 ? nonMutated : allies);
      picked.catMutationTurns = 2;
      picked.catShieldActive = true;
      events.push(
        { type: 'vfx_burst', kind: 'cat_mutation', pos: { ...picked.pos } },
        { type: 'floating_text', pos: { ...picked.pos }, text: '🐱 МУТАЦИЯ!', color: 'lime' },
        { type: 'sound', sfx: 'buffFestive' }
      );
      addLog(
        state,
        `Событие «Кошачья мутация»: ${getPieceDef(picked).name} мутировал на 2 хода (кошачий щит + дикий рывок на любую соседнюю клетку)!`,
        'ability'
      );
      break;
    }
  }
}

/**
 * Handles stepping onto interactive event zones (Mine, Portal, Gift, Turret Crate).
 */
export function handleEventZoneStep(
  state: GameState,
  piece: Piece,
  pos: Pos,
  events: GameEvent[]
): void {
  const boardSize = getBoardSize(state);
  const matching = (state.zones ?? []).filter((z) => samePos(z.pos, pos));
  if (matching.length === 0) return;

  for (const zone of matching) {
    if (zone.kind === 'mine' && zone.owner === 'neutral') {
      state.zones = state.zones.filter((z) => z.id !== zone.id);
      events.push(
        { type: 'vfx_burst', kind: 'explosion', pos },
        { type: 'floating_text', pos, text: 'МИНА ВЗОРВАЛАСЬ!', color: 'red' },
        { type: 'sound', sfx: 'explosion' }
      );
      const blastTargets = state.pieces.filter((p) => chebyshevDist(p.pos, pos) <= (zone.radius ?? 1));
      for (const bt of blastTargets) {
        if (state.winner) break;
        const alive = state.pieces.find((p) => p.id === bt.id);
        if (alive) {
          eliminateChessPiece(state, alive, null, events, 'Событие: Мина', {
            isExplosion: true,
            isIndirect: true,
          });
        }
      }
    } else if (zone.kind === 'portal' && zone.pairId) {
      const twin = state.zones.find(
        (z) => z.kind === 'portal' && z.pairId === zone.pairId && z.id !== zone.id
      );
      if (twin && isCellFree(state, twin.pos)) {
        const from = { ...piece.pos };
        piece.pos = { ...twin.pos };
        state.lastMove = { from, to: { ...twin.pos }, kind: 'teleport', pieceId: piece.id };
        events.push(
          { type: 'vfx_burst', kind: 'portal_warp', pos: from },
          { type: 'vfx_beam', kind: 'shadow_step', from, to: { ...twin.pos } },
          { type: 'vfx_burst', kind: 'portal_warp', pos: { ...twin.pos } },
          { type: 'floating_text', pos: { ...twin.pos }, text: 'ТЕЛЕПОРТ!', color: 'violet' },
          { type: 'sound', sfx: 'disguise' }
        );
        addLog(
          state,
          `${getPieceDef(piece).name} прошёл через портал на ${formatCoord(twin.pos, boardSize)}!`,
          'ability'
        );
      }
    } else if (zone.kind === 'gift') {
      state.zones = state.zones.filter((z) => z.id !== zone.id);
      const fallenIdx = (state.fallenPieces ?? []).findIndex((f) => f.team === piece.team);
      const unitToSpawn =
        fallenIdx !== -1
          ? state.fallenPieces.splice(fallenIdx, 1)[0].unitId
          : defaultUnitIdForPieceType('pawn', state.factions[piece.team]);
      const spawnPos = findMyersEscapeSquare(state, pos, piece.id);
      if (spawnPos) {
        state.pieces.push(
          createUnitPiece({
            id: nextUid(state, `${piece.team}-gift`),
            team: piece.team,
            unitId: unitToSpawn,
            pos: spawnPos,
            twoLives: state.modifiers?.twoLives,
          })
        );
        events.push(
          { type: 'vfx_burst', kind: 'revive', pos: spawnPos },
          { type: 'floating_text', pos: spawnPos, text: 'ВОСКРЕШЕНИЕ!', color: 'amber' },
          { type: 'sound', sfx: 'revive' }
        );
        addLog(state, `Подарок воскресил союзника на ${formatCoord(spawnPos, boardSize)}!`, 'ability');
      }
    } else if (zone.kind === 'turret_crate') {
      state.zones = state.zones.filter((z) => z.id !== zone.id);
      const freeAdj = ALL_EIGHT_DIRS.map((d) => ({
        row: pos.row + d.row,
        col: pos.col + d.col,
      })).filter((c) => isCellFree(state, c));
      if (freeAdj.length > 0) {
        const turretPos = freeAdj[0];
        state.obstacles.push({
          id: nextUid(state, 'crate-turret'),
          pos: turretPos,
          owner: piece.team,
          turnsRemaining: 4,
          kind: 'turret',
        });
        events.push(
          { type: 'vfx_burst', kind: 'turret_deploy', pos: turretPos },
          { type: 'floating_text', pos: turretPos, text: 'ТУРЕЛЬ ИЗ ЯЩИКА!', color: 'amber' },
          { type: 'sound', sfx: 'obsidian' }
        );
        addLog(state, `Ящик развернул авто-турель на ${formatCoord(turretPos, boardSize)}!`, 'ability');
      }
    }
  }
}

/**
 * End-of-turn hook: detonates expiring Fire telegraphs and ticks the Random Events cadence.
 */
export function tickRandomEventsOnTurn(
  state: GameState,
  endingTeam: Team,
  nextTeam: Team,
  events: GameEvent[]
): void {
  // 1. Detonate expiring Fire Telegraphs (whose turnsRemaining just reached 0!)
  if (nextTeam === 'white' && endingTeam === 'black') {
    const expiringFires = (state.zones ?? []).filter(
      (z) => z.kind === 'fire_telegraph' && z.turnsRemaining <= 0
    );
    if (expiringFires.length > 0) {
      const fireIds = new Set(expiringFires.map((f) => f.id));
      state.zones = state.zones.filter((z) => !fireIds.has(z.id));
      events.push({ type: 'sound', sfx: 'explosion' });
      for (const f of expiringFires) {
        events.push({ type: 'vfx_burst', kind: 'hellfire', pos: f.pos });
        const victim = getPieceAt(state, f.pos);
        if (victim && !state.winner) {
          eliminateChessPiece(state, victim, null, events, 'Событие: Пожар', {
            isExplosion: true,
            isIndirect: true,
          });
        }
      }
      addLog(state, 'Пожар вспыхнул по отмеченным клеткам!', 'warning');
    }
  }

  // 2. Random Events scheduler (ticks once per full round when white starts a new turn)
  if (state.modifiers?.randomEvents === 'off' || state.winner) return;
  if (!(nextTeam === 'white' && endingTeam === 'black')) return;

  const period = state.modifiers.randomEvents === 'every_2' ? 2 : 3;
  state.turnsUntilNextEvent = (state.turnsUntilNextEvent || period) - 1;
  if (state.turnsUntilNextEvent <= 0) {
    state.turnsUntilNextEvent = period;
    const pool = ALL_RANDOM_EVENT_IDS.filter((id) => id !== state.lastEventId);
    const chosen = pickRandom(state, pool.length > 0 ? pool : ALL_RANDOM_EVENT_IDS);
    triggerRandomEventById(state, chosen, nextTeam, events);
  }
}

// Auto-register hooks with pure gameReducer
registerBoardEventHooks(tickRandomEventsOnTurn, handleEventZoneStep);

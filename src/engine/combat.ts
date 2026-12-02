import {
  addLog,
  findMyersEscapeSquare,
  formatCoord,
  isBossAt,
  isCellFree,
  nextRandom,
  samePos,
} from './board';
import { CHARACTER_CATALOG } from './characters';
import { GameEvent, GameState, Minion, Piece, Pos } from './types';

/**
 * Triggers Michael Myers' "Undying" passive if available.
 * Returns true if Myers survived and teleported; false if he dies.
 */
export function tryTriggerMyersUndying(
  state: GameState,
  piece: Piece,
  events: GameEvent[]
): boolean {
  if (piece.type !== 'king' || piece.passiveUsed) {
    return false;
  }

  const escapePos = findMyersEscapeSquare(state, piece.pos, piece.id);
  if (!escapePos) {
    return false;
  }

  const oldPos = { ...piece.pos };
  piece.passiveUsed = true;
  piece.pos = escapePos;
  if (state.mode === 'boss_raid') {
    piece.hp = 15;
  }

  events.push(
    { type: 'vfx_burst', kind: 'revive', pos: oldPos },
    { type: 'vfx_burst', kind: 'revive', pos: escapePos },
    { type: 'floating_text', pos: escapePos, text: 'НЕУБИВАЕМЫЙ!', color: 'amber' },
    { type: 'sound', sfx: 'revive' }
  );

  addLog(
    state,
    `Майкл Майерс пережил смертельный удар и телепортировался на ${formatCoord(escapePos)}!`,
    'ability'
  );

  return true;
}

/**
 * Destroys a piece in Crossover Chess (checks Michael Myers passive first).
 * Returns true if the piece was actually eliminated, false if Myers revived & escaped.
 */
export function eliminateChessPiece(
  state: GameState,
  victim: Piece,
  attacker: Piece,
  events: GameEvent[],
  sourceLabel?: string
): boolean {
  if (tryTriggerMyersUndying(state, victim, events)) {
    return false;
  }

  state.pieces = state.pieces.filter((p) => p.id !== victim.id);
  if (state.lockedPieceId === victim.id) {
    state.lockedPieceId = null;
  }
  state.stats.enemiesDefeated += 1;

  const vName = CHARACTER_CATALOG[victim.type].name;
  const aName = CHARACTER_CATALOG[attacker.type].name;

  events.push({
    type: 'capture',
    pos: victim.pos,
    victimType: victim.type,
    attackerType: attacker.type,
  });

  if (sourceLabel) {
    addLog(state, `${aName} (${sourceLabel}) уничтожил: ${vName}!`, 'damage');
  } else {
    addLog(state, `${aName} захватил фигуру: ${vName}!`, 'damage');
  }

  if (victim.type === 'king') {
    state.winner = attacker.team;
    const teamLabel = attacker.team === 'white' ? 'Белые (Неон-Циан)' : 'Чёрные (Неон-Алый)';
    state.winReason = `${teamLabel} уничтожили вражеского Короля (${vName})!`;
    events.push(
      { type: 'sound', sfx: 'victory' },
      { type: 'game_over', winner: attacker.team, reason: state.winReason }
    );
    addLog(state, state.winReason, 'victory');
  }

  return true;
}

/**
 * Deals damage to a player hero in Boss Raid.
 * Handles Michael Myers passive (15 HP + safe teleport) and immediate defeat if King dies.
 */
export function damageHeroInRaid(
  state: GameState,
  hero: Piece,
  amount: number,
  sourceName: string,
  events: GameEvent[],
  instantKill = false
): boolean {
  if (state.winner) return false;
  const heroDef = CHARACTER_CATALOG[hero.type];

  if (!instantKill) {
    hero.hp = Math.max(0, hero.hp - amount);
    events.push({
      type: 'damage',
      pos: { ...hero.pos },
      amount,
      targetKind: 'hero',
    });
  } else {
    hero.hp = 0;
    events.push({
      type: 'floating_text',
      pos: { ...hero.pos },
      text: 'СМЕРТЬ!',
      color: 'red',
    });
  }

  if (hero.hp > 0) {
    addLog(
      state,
      `${sourceName} нанёс ${amount} урона герою ${heroDef.name} (${hero.hp}/${hero.maxHp} HP).`,
      'boss'
    );
    return false;
  }

  // Lethal blow — check Michael Myers passive
  if (tryTriggerMyersUndying(state, hero, events)) {
    return false;
  }

  // Hero falls
  const fallPos = { ...hero.pos };
  state.pieces = state.pieces.filter((p) => p.id !== hero.id);
  if (state.lockedPieceId === hero.id) {
    state.lockedPieceId = null;
  }

  events.push({ type: 'vfx_burst', kind: 'hit', pos: fallPos });
  addLog(state, `${heroDef.name} пал от атаки «${sourceName}»!`, 'defeat');

  // Boss Raid defeat condition: King (Michael Myers) dies
  if (hero.type === 'king') {
    state.winner = 'boss';
    state.winReason = 'Король Майкл Майерс пал! Защита отряда прорвана.';
    events.push(
      { type: 'sound', sfx: 'defeat' },
      { type: 'game_over', winner: 'boss', reason: state.winReason }
    );
    addLog(state, state.winReason, 'defeat');
  }

  return true;
}

/**
 * Finds a free cell for Sans to teleport to after dodging or firing.
 */
export function findSansTeleportCell(state: GameState, excludePos: Pos): Pos {
  const candidates: Pos[] = [];
  const preferred: Pos[] = [];

  for (let r = 0; r < 8; r++) {
    for (let c = 0; c < 8; c++) {
      const p = { row: r, col: c };
      if (samePos(p, excludePos)) continue;
      if (isCellFree(state, p)) {
        candidates.push(p);
        if (r <= 4) preferred.push(p);
      }
    }
  }

  const pool = preferred.length > 0 ? preferred : candidates;
  if (pool.length === 0) return excludePos;
  const idx = Math.floor(nextRandom(state) * pool.length);
  return pool[Math.min(idx, pool.length - 1)];
}

/**
 * Applies damage (or dodge burn) to the active Boss in Boss Raid.
 */
export function damageBoss(
  state: GameState,
  amount: number,
  hitPos: Pos,
  sourceLabel: string,
  events: GameEvent[]
): void {
  const boss = state.boss;
  if (!boss || state.winner) return;

  // Sans special rule: 5 Dodge charges must be burned before the 6th hit kills him
  if (boss.id === 'sans') {
    if (boss.dodgeCharges > 0) {
      boss.dodgeCharges -= 1;
      const oldPos = { ...boss.pos };
      const newPos = findSansTeleportCell(state, oldPos);
      boss.pos = newPos;

      events.push(
        { type: 'floating_text', pos: oldPos, text: 'УВОРОТ!', color: 'cyan' },
        { type: 'boss_dodge', from: oldPos, to: newPos, remainingDodges: boss.dodgeCharges },
        { type: 'sound', sfx: 'dodge' }
      );
      addLog(
        state,
        `Санс увернулся от «${sourceLabel}» и сместился на ${formatCoord(newPos)}! Осталось Уворотов: ${boss.dodgeCharges}/${boss.maxDodgeCharges}.`,
        'warning'
      );
      return;
    }

    // 6th hit connects — instant iconic victory!
    boss.hp = 0;
    state.stats.damageDealt += 1;
    state.stats.enemiesDefeated += 1;
    state.winner = 'white';
    state.winReason = 'Решающий 6-й удар пробил защиту Санса! Победа!';

    events.push(
      { type: 'damage', pos: hitPos, amount: 1, targetKind: 'boss', label: '9999999' },
      { type: 'boss_hit', bossId: boss.id, pos: hitPos, damage: 1 },
      { type: 'vfx_burst', kind: 'hit', pos: hitPos },
      { type: 'sound', sfx: 'victory' },
      { type: 'game_over', winner: 'white', reason: state.winReason }
    );
    addLog(state, `${sourceLabel} наносит финальный удар по Сансу!`, 'victory');
    return;
  }

  // Standard HP bosses (Eye of Cthulhu, Wall of Flesh)
  boss.hp = Math.max(0, boss.hp - amount);
  state.stats.damageDealt += amount;

  events.push(
    { type: 'damage', pos: hitPos, amount, targetKind: 'boss' },
    { type: 'boss_hit', bossId: boss.id, pos: hitPos, damage: amount },
    { type: 'vfx_burst', kind: 'hit', pos: hitPos },
    { type: 'sound', sfx: 'bossHit' }
  );

  addLog(
    state,
    `${sourceLabel} наносит ${amount} урона боссу ${boss.name} (${boss.hp}/${boss.maxHp} HP).`,
    'damage'
  );

  // Eye of Cthulhu Phase 2 trigger at <= 50% HP
  if (
    boss.id === 'eye_of_cthulhu' &&
    boss.phase === 1 &&
    boss.hp > 0 &&
    boss.hp <= Math.floor(boss.maxHp / 2)
  ) {
    boss.phase = 2;
    boss.nextIntentText = 'ФАЗА 2: Готовит смертельный рывок через всю доску!';
    const centerPos = { row: boss.pos.row, col: boss.pos.col };
    events.push(
      { type: 'boss_phase', bossId: boss.id, phase: 2, pos: centerPos },
      { type: 'vfx_burst', kind: 'phase2', pos: centerPos },
      { type: 'floating_text', pos: centerPos, text: 'ФАЗА 2!', color: 'red' },
      { type: 'sound', sfx: 'bossRoar' }
    );
    addLog(
      state,
      'Глаз Ктулху впадает в ярость! ФАЗА 2: облик изменён, активированы рывки через всю линию!',
      'warning'
    );
  }

  if (boss.hp <= 0) {
    state.stats.enemiesDefeated += 1;
    state.winner = 'white';
    state.winReason = `${boss.name} повержен! Мультивселенная спасена!`;
    events.push(
      { type: 'sound', sfx: 'victory' },
      { type: 'game_over', winner: 'white', reason: state.winReason }
    );
    addLog(state, state.winReason, 'victory');
  }
}

/**
 * Deals damage to a Minion (Servant of Cthulhu) in Boss Raid.
 * Returns true if the minion was destroyed.
 */
export function damageMinion(
  state: GameState,
  minion: Minion,
  amount: number,
  sourceLabel: string,
  events: GameEvent[]
): boolean {
  minion.hp = Math.max(0, minion.hp - amount);
  state.stats.damageDealt += amount;

  events.push(
    { type: 'damage', pos: { ...minion.pos }, amount, targetKind: 'minion' },
    { type: 'vfx_burst', kind: 'hit', pos: { ...minion.pos } },
    { type: 'sound', sfx: 'capture' }
  );

  if (minion.hp <= 0) {
    state.minions = state.minions.filter((m) => m.id !== minion.id);
    state.stats.enemiesDefeated += 1;
    addLog(state, `${sourceLabel} уничтожил: ${minion.name}!`, 'damage');
    return true;
  }

  addLog(
    state,
    `${sourceLabel} нанёс ${amount} урона (${minion.name}: ${minion.hp}/${minion.maxHp} HP).`,
    'damage'
  );
  return false;
}

/**
 * Helper to check if a cell is currently occupied by any boss footprint.
 */
export function isTargetBossCell(state: GameState, pos: Pos): boolean {
  return state.mode === 'boss_raid' && isBossAt(state.boss, pos);
}

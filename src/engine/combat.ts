import {
  addLog,
  chebyshevDist,
  findMyersEscapeSquare,
  formatCoord,
  getBoardSize,
  getBossCells,
  isBossAt,
  isCellFree,
  nextRandom,
  nextUid,
  samePos,
} from './board';
import { getPieceDef } from './characters';
import {
  createUnitPiece,
  defaultUnitIdForPieceType,
  isKingUnit,
  resolvePieceUnitId,
} from './factions';
import { GameEvent, GameState, Minion, Obstacle, Piece, Pos, Team } from './types';

export function isImmuneToKnockback(piece: Piece, state?: GameState): boolean {
  const unit = resolvePieceUnitId(piece);
  if (
    unit === 'steve' ||
    unit === 'mc_tank' ||
    unit === 'sw_chewbacca' ||
    unit === 'bo_cull' ||
    unit === 'av_hulk' ||
    unit === 'cyb_ironhide' ||
    unit === 'npc_optimus_prime' ||
    unit === 'ape_morris' ||
    unit === 'sk_armored'
  ) {
    return true;
  }
  if (
    (unit === 'sw_stormtrooper' || unit === 'cyb_vehicon' || unit === 'ape_scout') &&
    state
  ) {
    return state.pieces.some(
      (ally) =>
        ally.id !== piece.id &&
        ally.team === piece.team &&
        Boolean(ally.isBossAlly) === Boolean(piece.isBossAlly) &&
        chebyshevDist(ally.pos, piece.pos) === 1
    );
  }
  return false;
}

export function isImmuneToIndirectExplosion(piece: Piece): boolean {
  const unit = resolvePieceUnitId(piece);
  return (
    unit === 'steve' ||
    unit === 'bo_cull' ||
    unit === 'av_antman' ||
    unit === 'av_hulk' ||
    unit === 'cyb_ironhide' ||
    unit === 'ape_morris' ||
    unit === 'sk_armored'
  );
}

export function isImmuneToSlowAndTraps(piece: Piece): boolean {
  const unit = resolvePieceUnitId(piece);
  return unit === 'david' || unit === 'av_strange' || unit === 'cyb_starscream' || unit === 'ape_scout';
}

export function getHulkGammaRageBonus(piece: Piece): number {
  if (resolvePieceUnitId(piece) !== 'av_hulk') return 0;
  const lost = Math.max(0, piece.maxHp - piece.hp);
  return Math.min(12, Math.floor(lost / 4));
}

export function isArmorPiercingUnit(piece: Piece): boolean {
  const unit = resolvePieceUnitId(piece);
  return unit === 'av_thor' || unit === 'cyb_shockwave' || unit === 'ape_koba' || unit === 'sk_saw';
}

/**
 * Removes an obstacle and triggers King Kong Nightmare boulder-shrapnel bonus damage (+18 HP)
 * whenever a boulder adjacent to King Kong is shattered!
 */
export function destroyObstacleWithShrapnel(
  state: GameState,
  obs: Obstacle,
  sourceLabel: string,
  events: GameEvent[]
): void {
  state.obstacles = state.obstacles.filter((o) => o.id !== obs.id);
  const isBoulder = obs.kind === 'boulder';
  events.push(
    { type: 'vfx_burst', kind: isBoulder ? 'boulder_break' : 'explosion', pos: { ...obs.pos } },
    {
      type: 'floating_text',
      pos: { ...obs.pos },
      text: isBoulder ? 'ВАЛУН РАЗБИТ!' : 'РАЗРУШЕНО!',
      color: 'amber',
    },
    { type: 'sound', sfx: 'explosion' }
  );
  addLog(
    state,
    `${sourceLabel} разрушил ${isBoulder ? 'валун' : obs.kind === 'reality_debris' ? 'обломок реальности' : 'препятствие'} на ${formatCoord(obs.pos, getBoardSize(state))}!`,
    'ability'
  );

  if (
    isBoulder &&
    state.mode === 'boss_raid' &&
    state.boss?.id === 'king_kong' &&
    state.boss.hp > 0 &&
    (state.bossDifficulty ?? state.boss.difficulty) === 'nightmare'
  ) {
    const bossCells = getBossCells(state.boss);
    const adjacentToKong = bossCells.some((bc) => chebyshevDist(bc, obs.pos) <= 1);
    if (adjacentToKong) {
      events.push({
        type: 'floating_text',
        pos: { ...state.boss.pos },
        text: 'ОСКОЛКИ -18!',
        color: 'amber',
      });
      damageBoss(state, 18, { ...obs.pos }, 'Осколки валуна (Кошмар)', events, {
        pierceShield: true,
      });
    }
  }
}

/**
 * Superman's "Kryptonian Resilience" passive: blocks freeze/stun once every 4 turns.
 */
export function tryBlockControlWithKrypton(
  state: GameState,
  target: Piece,
  events: GameEvent[]
): boolean {
  const unit = resolvePieceUnitId(target);
  if (unit === 'sw_yoda' && !target.isBossAlly) {
    events.push(
      { type: 'vfx_burst', kind: 'jedi_guard', pos: { ...target.pos } },
      { type: 'floating_text', pos: { ...target.pos }, text: 'МУДРОСТЬ СИЛЫ!', color: 'lime' },
      { type: 'sound', sfx: 'obsidian' }
    );
    addLog(state, 'Мудрость Силы Йоды отразила эффект контроля!', 'ability');
    return true;
  }
  if (unit !== 'superman') return false;
  if ((target.kryptonPassiveCd ?? 0) > 0) return false;

  // Add +1 when triggered on opponent's chess turn because finishChessTurn immediately ticks nextTeam CDs
  target.kryptonPassiveCd =
    state.mode !== 'boss_raid' && target.team !== state.activeTeam ? 5 : 4;
  events.push(
    { type: 'vfx_burst', kind: 'armor_fortify', pos: { ...target.pos } },
    { type: 'floating_text', pos: { ...target.pos }, text: 'СТОЙКОСТЬ!', color: 'cyan' },
    { type: 'sound', sfx: 'obsidian' }
  );
  addLog(
    state,
    'Криптонская стойкость Супермена заблокировала эффект контроля (КД: 4 хода)!',
    'ability'
  );
  return true;
}

/**
 * Triggers King survival passive (Myers "Undying", Jebus "Salvation", Yoda "Force Wisdom",
 * or Ebony Maw "Telekinetic Barrier") if available.
 * Never activates on canonical Boss Allies (`isBossAlly`).
 */
export function tryTriggerMyersUndying(
  state: GameState,
  piece: Piece,
  events: GameEvent[]
): boolean {
  if (piece.isBossAlly || piece.isPlayerAlly) return false;
  const unitId = resolvePieceUnitId(piece);
  const isRescuableKing =
    unitId === 'myers' ||
    unitId === 'mc_jebus' ||
    unitId === 'sw_yoda' ||
    unitId === 'bo_ebony_maw' ||
    unitId === 'av_ironman' ||
    unitId === 'cyb_soundwave' ||
    unitId === 'ape_caesar' ||
    unitId === 'sk_gman';
  if (!isRescuableKing || piece.passiveUsed) {
    return false;
  }

  const escapePos = findMyersEscapeSquare(state, piece.pos, piece.id);
  if (!escapePos) {
    return false;
  }

  const oldPos = { ...piece.pos };
  piece.passiveUsed = true;
  piece.pos = escapePos;
  if (state.matchStats?.byTeam?.[piece.team]) {
    state.matchStats.byTeam[piece.team].kingSaves += 1;
  }
  if (state.mode === 'boss_raid') {
    piece.hp =
      unitId === 'bo_ebony_maw' ||
      unitId === 'av_ironman' ||
      unitId === 'cyb_soundwave' ||
      unitId === 'ape_caesar' ||
      unitId === 'sk_gman'
        ? 16
        : 15;
  }

  const label =
    unitId === 'mc_jebus'
      ? 'СПАСЕНИЕ!'
      : unitId === 'sw_yoda'
        ? 'МУДРОСТЬ СИЛЫ!'
        : unitId === 'bo_ebony_maw'
          ? 'ТК-БАРЬЕР!'
          : unitId === 'av_ironman'
            ? 'НАНО-БРОНЯ!'
            : unitId === 'cyb_soundwave'
              ? 'АКУСТИК-ЩИТ!'
              : unitId === 'ape_caesar'
                ? 'ВМЕСТЕ — СИЛА!'
                : unitId === 'sk_gman'
                  ? 'ТИТАН-БРОНЯ!'
                  : 'НЕУБИВАЕМЫЙ!';
  const def = getPieceDef(piece);
  const burstKind =
    unitId === 'mc_jebus'
      ? 'holy_halo'
      : unitId === 'sw_yoda'
        ? 'jedi_guard'
        : unitId === 'bo_ebony_maw'
          ? 'phase_shift'
          : unitId === 'av_ironman' || unitId === 'sk_gman'
            ? 'armor_fortify'
            : unitId === 'cyb_soundwave'
              ? 'sonic_pulse'
              : unitId === 'ape_caesar'
                ? 'war_cry'
                : 'revive';

  events.push(
    { type: 'vfx_burst', kind: burstKind, pos: oldPos },
    { type: 'vfx_burst', kind: burstKind, pos: escapePos },
    { type: 'floating_text', pos: escapePos, text: label, color: 'amber' },
    { type: 'sound', sfx: 'revive' }
  );

  addLog(
    state,
    `${def.name} пережил смертельный удар и телепортировался на ${formatCoord(escapePos, getBoardSize(state))}!`,
    'ability'
  );

  return true;
}

/**
 * Corvus Glaive's 1-time "Immortal Glaive" survival passive (Chess non-explosion & Boss Raid).
 */
export function tryTriggerCorvusImmortalGlaive(
  state: GameState,
  piece: Piece,
  events: GameEvent[],
  isExplosion = false
): boolean {
  if (resolvePieceUnitId(piece) !== 'bo_corvus' || piece.glaiveReviveUsed) {
    return false;
  }
  if (state.mode !== 'boss_raid' && isExplosion) {
    return false;
  }
  const escapePos = findMyersEscapeSquare(state, piece.pos, piece.id);
  if (!escapePos) return false;

  const oldPos = { ...piece.pos };
  piece.glaiveReviveUsed = true;
  piece.pos = escapePos;
  if (state.mode === 'boss_raid') {
    piece.hp = piece.isBossAlly ? 10 : 16;
  }

  events.push(
    { type: 'vfx_burst', kind: 'holy_halo', pos: oldPos },
    { type: 'vfx_burst', kind: 'holy_halo', pos: escapePos },
    { type: 'floating_text', pos: escapePos, text: 'БЕССМЕРТНАЯ ГЛЕФА!', color: 'amber' },
    { type: 'sound', sfx: 'revive' }
  );
  addLog(
    state,
    `Бессмертная глефа спасла Корвуса Глейва — он отступил на ${formatCoord(escapePos, getBoardSize(state))}!`,
    'ability'
  );
  return true;
}

export const MAX_ACTIVE_CORPSES = 2;

export interface EliminateOptions {
  isExplosion?: boolean;
  isIndirect?: boolean;
  pierceArmor?: boolean;
  attackerOrigin?: Pos;
  allowTwoLivesBounce?: boolean;
  attackerOccupiesDeathPos?: boolean;
  suppressCorpseSpawn?: boolean;
}

/**
 * Destroys (or damages in 2-Lives mode) a piece in Chess modes.
 * Returns true if the piece was actually eliminated from the board, false if it survived.
 */
export function eliminateChessPiece(
  state: GameState,
  victim: Piece,
  attacker: Piece | null,
  events: GameEvent[],
  sourceLabel?: string,
  options: EliminateOptions = {}
): boolean {
  const victimUnit = resolvePieceUnitId(victim);
  const attackerUnit = attacker ? resolvePieceUnitId(attacker) : null;
  const vDef = getPieceDef(victim);
  const aDef = attacker ? getPieceDef(attacker) : null;
  const boardSize = getBoardSize(state);

  // 1. Holiday / temporary invulnerability & Ant-Man Quantum Realm!
  if ((victim.quantumRealmTurns ?? 0) > 0) {
    events.push(
      { type: 'vfx_burst', kind: 'quantum_shrink', pos: { ...victim.pos } },
      { type: 'floating_text', pos: { ...victim.pos }, text: 'КВАНТОВЫЙ МИР!', color: 'cyan' },
      { type: 'sound', sfx: 'dodge', unitId: victimUnit, cue: 'av_antman_quantum' }
    );
    addLog(state, `${vDef.name} в Квантовом мире — удар прошёл сквозь пустоту!`, 'ability');
    return false;
  }

  if ((victim.invulnerableTurns ?? 0) > 0) {
    events.push({
      type: 'floating_text',
      pos: { ...victim.pos },
      text: 'НЕУЯЗВИМ!',
      color: 'amber',
    });
    addLog(state, `${vDef.name} неуязвим на этот ход!`, 'ability');
    return false;
  }

  // 1.5. Obi-Wan Force Reflection: reflects 1st ranged / indirect strike straight back at attacker!
  if (
    (victim.forceReflectTurns ?? 0) > 0 &&
    options.isIndirect &&
    !options.isExplosion
  ) {
    victim.forceReflectTurns = 0;
    events.push(
      { type: 'vfx_burst', kind: 'force_reflect', pos: { ...victim.pos } },
      { type: 'floating_text', pos: { ...victim.pos }, text: 'ОТРАЖЕНИЕ СИЛЫ!', color: 'cyan' },
      { type: 'sound', sfx: 'laser', unitId: victimUnit, cue: 'sw_saber_blue' }
    );
    addLog(state, `${vDef.name} отразил дальнюю атаку Силой обратно в атакующего!`, 'ability');
    if (attacker && attacker.id !== victim.id && state.pieces.some((p) => p.id === attacker.id)) {
      events.push({
        type: 'vfx_beam',
        kind: 'saber_blue_arc',
        from: { ...victim.pos },
        to: { ...attacker.pos },
      });
      if (isKingUnit(attacker)) {
        attacker.stunnedTurns = Math.max(attacker.stunnedTurns ?? 0, 1);
        events.push({ type: 'floating_text', pos: { ...attacker.pos }, text: 'ОТРАЖЕНО • СТАН!', color: 'cyan' });
      } else {
        eliminateChessPiece(state, attacker, victim, events, 'Отражение Силы Оби-Вана', {
          pierceArmor: true,
        });
      }
    }
    return false;
  }

  // Marked / Cursed targets (Eagle Mark / Glaive Curse) have their shields & armor pierced!
  const effectivePierce =
    Boolean(options.pierceArmor) ||
    (victim.eagleMarkTurns ?? 0) > 0 ||
    (victim.glaiveCurseTurns ?? 0) > 0;
  if (effectivePierce && !options.pierceArmor) {
    options = { ...options, pierceArmor: true };
  }

  // 2. TF2 Spy Disguise immunity (vulnerable ONLY to explosions)
  if ((victim.disguisedTurns ?? 0) > 0 && !options.isExplosion) {
    events.push(
      { type: 'vfx_burst', kind: 'disguise_smoke', pos: { ...victim.pos } },
      {
        type: 'floating_text',
        pos: { ...victim.pos },
        text: 'МАСКИРОВКА!',
        color: 'violet',
      },
      { type: 'sound', sfx: 'disguise' }
    );
    addLog(state, `Шпион скрылся под маскировкой и избежал атаки!`, 'ability');
    return false;
  }

  // 3. Steve Diamond Armor: immune to indirect explosions
  if (options.isExplosion && options.isIndirect && isImmuneToIndirectExplosion(victim)) {
    events.push(
      { type: 'vfx_burst', kind: 'armor_fortify', pos: { ...victim.pos } },
      {
        type: 'floating_text',
        pos: { ...victim.pos },
        text: 'АЛМАЗНАЯ БРОНЯ!',
        color: 'cyan',
      },
      { type: 'sound', sfx: 'obsidian' }
    );
    addLog(state, 'Алмазная броня Стива заблокировала непрямой взрыв!', 'ability');
    return false;
  }

  // 3.5. Spider-Man Spider Sense & Vehicon Drone Formation (Chess indirect/ranged dodge)
  if (
    victimUnit === 'av_spiderman' &&
    (options.isIndirect || options.isExplosion) &&
    (victim.spiderSenseCd ?? 0) === 0
  ) {
    victim.spiderSenseCd =
      state.mode !== 'boss_raid' && victim.team !== state.activeTeam ? 4 : 3;
    events.push(
      { type: 'vfx_burst', kind: 'phase_shift', pos: { ...victim.pos } },
      { type: 'floating_text', pos: { ...victim.pos }, text: 'ПАУЧЬЕ ЧУТЬЁ!', color: 'red' },
      { type: 'sound', sfx: 'dodge' }
    );
    addLog(state, 'Паучье чутьё позволило Человеку-пауку уклониться от дальней атаки!', 'ability');
    return false;
  }
  if (
    victimUnit === 'cyb_vehicon' &&
    options.isIndirect &&
    (victim.vehiconShieldCd ?? 0) === 0 &&
    isImmuneToKnockback(victim, state)
  ) {
    victim.vehiconShieldCd =
      state.mode !== 'boss_raid' && victim.team !== state.activeTeam ? 4 : 3;
    events.push(
      { type: 'vfx_burst', kind: 'armor_fortify', pos: { ...victim.pos } },
      { type: 'floating_text', pos: { ...victim.pos }, text: 'СЕРИЙНЫЙ СТРОЙ!', color: 'violet' },
      { type: 'sound', sfx: 'obsidian' }
    );
    addLog(state, 'Серийный строй защитил Вехикона от непрямого удара!', 'ability');
    return false;
  }
  if (
    victimUnit === 'ape_scout' &&
    options.isIndirect &&
    (victim.apeStealthCd ?? 0) === 0 &&
    isImmuneToKnockback(victim, state)
  ) {
    victim.apeStealthCd =
      state.mode !== 'boss_raid' && victim.team !== state.activeTeam ? 4 : 3;
    events.push(
      { type: 'vfx_burst', kind: 'shadow_step', pos: { ...victim.pos } },
      { type: 'floating_text', pos: { ...victim.pos }, text: 'МАСКИРОВКА!', color: 'lime' },
      { type: 'sound', sfx: 'dodge' }
    );
    addLog(state, 'Лесная маскировка защитила Разведчика от непрямого удара!', 'ability');
    return false;
  }
  if (
    victimUnit === 'sk_glitch' &&
    (options.isIndirect || options.isExplosion) &&
    (victim.glitchDodgeCd ?? 0) === 0
  ) {
    victim.glitchDodgeCd =
      state.mode !== 'boss_raid' && victim.team !== state.activeTeam ? 4 : 3;
    events.push(
      { type: 'vfx_burst', kind: 'phase_shift', pos: { ...victim.pos } },
      { type: 'floating_text', pos: { ...victim.pos }, text: 'ГИПЕРСКОРОСТЬ!', color: 'cyan' },
      { type: 'sound', sfx: 'dodge' }
    );
    addLog(state, 'Гиперскорость Глитч-Скибиди уклонилась от дальней атаки!', 'ability');
    return false;
  }

  // 4. GOL3M armor immunity: vulnerable ONLY to heavy armor-piercers, explosions, or pierceArmor abilities
  if (
    victimUnit === 'mc_gol3m' &&
    !options.isExplosion &&
    !options.pierceArmor &&
    attackerUnit !== 'mc_tank' &&
    attackerUnit !== 'mc_hank' &&
    attackerUnit !== 'bo_cull' &&
    attackerUnit !== 'bo_corvus' &&
    attackerUnit !== 'av_hulk' &&
    attackerUnit !== 'av_thor' &&
    attackerUnit !== 'cyb_ironhide' &&
    attackerUnit !== 'cyb_shockwave' &&
    attackerUnit !== 'ape_morris' &&
    attackerUnit !== 'ape_koba' &&
    attackerUnit !== 'sk_armored' &&
    attackerUnit !== 'sk_saw'
  ) {
    events.push(
      { type: 'vfx_burst', kind: 'armor_fortify', pos: { ...victim.pos } },
      {
        type: 'floating_text',
        pos: { ...victim.pos },
        text: 'БРОНЯ GOL3M!',
        color: 'amber',
      },
      { type: 'sound', sfx: 'obsidian' }
    );
    addLog(
      state,
      'Голиаф (GOL3M) неуязвим для обычных атак — его пробивают только Танк, Хэнк и взрывы!',
      'warning'
    );
    return false;
  }

  // 5. Hank vs Enemy King: stuns instead of killing (or strips 1 life in 2-Lives mode)
  if (attackerUnit === 'mc_hank' && isKingUnit(victim) && !options.isExplosion) {
    if (victim.lives && victim.lives > 1) {
      victim.lives -= 1;
      if (state.matchStats?.byTeam?.[victim.team]) {
        state.matchStats.byTeam[victim.team].livesLost += 1;
      }
      events.push(
        { type: 'vfx_burst', kind: 'hit', pos: { ...victim.pos } },
        { type: 'floating_text', pos: { ...victim.pos }, text: '-1 ЖИЗНЬ', color: 'amber' }
      );
      addLog(state, `Хэнк сбил 1 жизнь Королю ${vDef.name} (${victim.lives}/${victim.maxLives})!`, 'damage');
      return false;
    }
    victim.stunnedTurns = Math.max(victim.stunnedTurns ?? 0, 1);
    events.push(
      { type: 'vfx_burst', kind: 'freeze', pos: { ...victim.pos } },
      { type: 'floating_text', pos: { ...victim.pos }, text: 'ОГЛУШЁН!', color: 'amber' },
      { type: 'sound', sfx: 'choke' }
    );
    addLog(state, `Хэнк оглушил вражеского Короля (${vDef.name}) на 1 ход!`, 'ability');
    return false;
  }

  // 5.5. Mewgenics Cat Mutation survival shield (blocks 1 lethal hit while mutated!)
  if (victim.catShieldActive && (victim.catMutationTurns ?? 0) > 0 && !options.pierceArmor) {
    victim.catShieldActive = false;
    events.push(
      { type: 'vfx_burst', kind: 'cat_mutation', pos: { ...victim.pos } },
      { type: 'floating_text', pos: { ...victim.pos }, text: 'КОШАЧИЙ ЩИТ!', color: 'lime' },
      { type: 'sound', sfx: 'obsidian' }
    );
    addLog(state, `Кошачья мутация спасла ${vDef.name} от удара!`, 'ability');
    return false;
  }

  // 6. "2 Lives" Modifier: first hit strips 1 life (Darth Vader Sith Armor / Jotaro Menacing Aura can absorb!)
  if (victim.lives && victim.lives > 1) {
    if (victimUnit === 'vader' && (victim.sithArmorCd ?? 0) === 0 && !options.pierceArmor) {
      victim.sithArmorCd =
        state.mode !== 'boss_raid' && victim.team !== state.activeTeam ? 4 : 3;
      events.push(
        { type: 'vfx_burst', kind: 'armor_fortify', pos: { ...victim.pos } },
        { type: 'floating_text', pos: { ...victim.pos }, text: 'БРОНЯ СИТХА!', color: 'violet' },
        { type: 'sound', sfx: 'obsidian' }
      );
      addLog(state, 'Броня ситха Дарта Вейдера поглотила первый удар (КД: 3 хода)!', 'ability');
      return false;
    }
    if (victimUnit === 'jotaro' && (victim.menacingShieldCd ?? 0) === 0 && !options.pierceArmor) {
      victim.menacingShieldCd =
        state.mode !== 'boss_raid' && victim.team !== state.activeTeam ? 4 : 3;
      events.push(
        { type: 'vfx_burst', kind: 'menacing', pos: { ...victim.pos } },
        { type: 'floating_text', pos: { ...victim.pos }, text: 'ゴゴゴ ЩИТ!', color: 'violet' },
        { type: 'sound', sfx: 'obsidian' }
      );
      addLog(state, 'Star Platinum (Угрожающе ゴゴゴ) отразил первый удар по Джотаро (КД: 3 хода)!', 'ability');
      return false;
    }
    if (victimUnit === 'sw_obiwan' && (victim.soresuCd ?? 0) === 0 && !options.pierceArmor) {
      victim.soresuCd = state.mode !== 'boss_raid' && victim.team !== state.activeTeam ? 4 : 3;
      events.push(
        { type: 'vfx_burst', kind: 'jedi_guard', pos: { ...victim.pos } },
        { type: 'floating_text', pos: { ...victim.pos }, text: 'СОРЕСУ!', color: 'cyan' },
        { type: 'sound', sfx: 'obsidian' }
      );
      addLog(state, 'Мастер Соресу Оби-Вана парировал первый удар (КД: 3 хода)!', 'ability');
      return false;
    }
    if (
      victimUnit === 'sw_stormtrooper' &&
      (victim.imperialDrillCd ?? 0) === 0 &&
      !options.pierceArmor &&
      isImmuneToKnockback(victim, state)
    ) {
      victim.imperialDrillCd = state.mode !== 'boss_raid' && victim.team !== state.activeTeam ? 4 : 3;
      events.push(
        { type: 'vfx_burst', kind: 'armor_fortify', pos: { ...victim.pos } },
        { type: 'floating_text', pos: { ...victim.pos }, text: 'ПРИКРЫТИЕ!', color: 'white' },
        { type: 'sound', sfx: 'obsidian' }
      );
      addLog(state, 'Имперская выучка Штурмовика поглотила первый удар (КД: 3 хода)!', 'ability');
      return false;
    }

    victim.lives -= 1;
    if (victimUnit === 'sw_chewbacca') {
      for (const k of Object.keys(victim.cooldowns) as Array<keyof Piece['cooldowns']>) {
        const val = victim.cooldowns[k];
        if (typeof val === 'number' && val > 0) {
          if (val <= 1) delete victim.cooldowns[k];
          else victim.cooldowns[k] = val - 1;
        }
      }
    }
    if (state.matchStats?.byTeam?.[victim.team]) {
      state.matchStats.byTeam[victim.team].livesLost += 1;
    }
    events.push(
      { type: 'vfx_burst', kind: 'hit', pos: { ...victim.pos } },
      { type: 'floating_text', pos: { ...victim.pos }, text: '♥ 1/2', color: 'amber' },
      { type: 'sound', sfx: 'bossHit' }
    );
    addLog(
      state,
      `${vDef.name} потерял 1 жизнь (осталось ${victim.lives}/${victim.maxLives})!`,
      'damage'
    );
    // Koba Ferocious Counterattack in Chess (if Koba survives a hit via 2 Lives / shield)
    if (
      (victim.kobaCounterTurns ?? 0) > 0 &&
      attacker &&
      attacker.id !== victim.id &&
      state.pieces.some((p) => p.id === attacker.id)
    ) {
      victim.kobaCounterTurns = 0;
      events.push(
        { type: 'vfx_burst', kind: 'koba_counter', pos: { ...victim.pos } },
        { type: 'vfx_beam', kind: 'koba_tracer_burst', from: { ...victim.pos }, to: { ...attacker.pos } },
        { type: 'floating_text', pos: { ...victim.pos }, text: 'КОНТРАТАКА КОБЫ!', color: 'red' },
        { type: 'sound', sfx: 'sniperShot', unitId: 'ape_koba', cue: 'ape_koba_rifle' }
      );
      if (isKingUnit(attacker)) {
        attacker.stunnedTurns = Math.max(attacker.stunnedTurns ?? 0, 1);
      } else {
        eliminateChessPiece(state, attacker, victim, events, 'Контратака Кобы', { pierceArmor: true });
      }
    }
    return false;
  }

  // 7. Darth Vader Sith Armor / Jotaro Menacing Aura blocks indirect non-lethal hits (e.g. splash/zones)
  if (options.isIndirect && victimUnit === 'vader' && (victim.sithArmorCd ?? 0) === 0) {
    victim.sithArmorCd = 3;
    events.push(
      { type: 'vfx_burst', kind: 'armor_fortify', pos: { ...victim.pos } },
      { type: 'floating_text', pos: { ...victim.pos }, text: 'БРОНЯ СИТХА!', color: 'violet' },
      { type: 'sound', sfx: 'obsidian' }
    );
    addLog(state, 'Броня ситха поглотила непрямой удар (КД: 3 хода)!', 'ability');
    return false;
  }
  if (options.isIndirect && victimUnit === 'jotaro' && (victim.menacingShieldCd ?? 0) === 0) {
    victim.menacingShieldCd = 3;
    events.push(
      { type: 'vfx_burst', kind: 'menacing', pos: { ...victim.pos } },
      { type: 'floating_text', pos: { ...victim.pos }, text: 'ゴゴゴ!', color: 'violet' },
      { type: 'sound', sfx: 'obsidian' }
    );
    addLog(state, 'Star Platinum отразил непрямой удар по Джотаро (КД: 3 хода)!', 'ability');
    return false;
  }
  if (
    options.isIndirect &&
    !options.pierceArmor &&
    victimUnit === 'sw_obiwan' &&
    (victim.soresuCd ?? 0) === 0
  ) {
    victim.soresuCd = 3;
    events.push(
      { type: 'vfx_burst', kind: 'jedi_guard', pos: { ...victim.pos } },
      { type: 'floating_text', pos: { ...victim.pos }, text: 'СОРЕСУ!', color: 'cyan' },
      { type: 'sound', sfx: 'obsidian' }
    );
    addLog(state, 'Оби-Ван Кеноби парировал дистанционную атаку формой Соресу (КД: 3 хода)!', 'ability');
    return false;
  }
  if (
    options.isIndirect &&
    !options.pierceArmor &&
    victimUnit === 'sw_stormtrooper' &&
    (victim.imperialDrillCd ?? 0) === 0 &&
    isImmuneToKnockback(victim, state)
  ) {
    victim.imperialDrillCd = 3;
    events.push(
      { type: 'vfx_burst', kind: 'armor_fortify', pos: { ...victim.pos } },
      { type: 'floating_text', pos: { ...victim.pos }, text: 'ПРИКРЫТИЕ!', color: 'white' },
      { type: 'sound', sfx: 'obsidian' }
    );
    addLog(state, 'Имперская выучка защитила Штурмовика от непрямого удара!', 'ability');
    return false;
  }

  // 8. King Rescue Passives (Myers / Jebus / Yoda / Ebony Maw) & Corvus Immortal Glaive
  if (tryTriggerMyersUndying(state, victim, events)) {
    return false;
  }
  if (!options.pierceArmor && tryTriggerCorvusImmortalGlaive(state, victim, events, Boolean(options.isExplosion))) {
    return false;
  }

  // Piece is truly eliminated!
  const deathPos = { ...victim.pos };
  state.pieces = state.pieces.filter((p) => p.id !== victim.id);
  if (state.lockedPieceId === victim.id) {
    state.lockedPieceId = null;
    state.extraActionSource = null;
  }
  state.stats.enemiesDefeated += 1;
  if (attacker && attacker.team !== victim.team && state.matchStats?.byTeam?.[attacker.team]) {
    state.matchStats.byTeam[attacker.team].captures += 1;
  }

  // Record fallen piece for Resurrection / Auditor / Gift event
  state.fallenPieces.push({
    team: victim.team,
    type: victim.type,
    unitId: victimUnit,
    faction: victim.faction ?? 'crossover',
  });

  // Track consecutive losses for Madness Rules "Fury"
  if (state.modifiers?.madnessRules) {
    state.consecutiveLosses[victim.team] = (state.consecutiveLosses[victim.team] ?? 0) + 1;
    if (attacker && attacker.team !== victim.team) {
      state.consecutiveLosses[attacker.team] = 0;
    }
  }

  events.push({
    type: 'capture',
    pos: deathPos,
    victimType: victim.type,
    attackerType: attacker?.type ?? 'pawn',
    victimUnitId: victimUnit,
    attackerUnitId: attackerUnit ?? undefined,
  });

  if (sourceLabel && aDef) {
    addLog(state, `${aDef.name} (${sourceLabel}) уничтожил: ${vDef.name}!`, 'damage');
  } else if (aDef) {
    addLog(state, `${aDef.name} захватил фигуру: ${vDef.name}!`, 'damage');
  } else {
    addLog(state, `${sourceLabel ?? 'Эффект доски'} уничтожил: ${vDef.name}!`, 'damage');
  }

  // Jotaro Menacing (ゴゴゴ) passive: capturing an enemy reduces his active cooldowns by 1 & spawns ゴゴゴ VFX!
  if (attacker && attackerUnit === 'jotaro' && attacker.team !== victim.team) {
    let reduced = false;
    for (const key of Object.keys(attacker.cooldowns) as Array<keyof Piece['cooldowns']>) {
      const val = attacker.cooldowns[key];
      if (typeof val === 'number' && val > 0) {
        if (val <= 1) {
          delete attacker.cooldowns[key];
        } else {
          attacker.cooldowns[key] = val - 1;
        }
        reduced = true;
      }
    }
    events.push(
      { type: 'vfx_burst', kind: 'menacing', pos: { ...attacker.pos } },
      { type: 'floating_text', pos: { ...attacker.pos }, text: reduced ? 'ゴゴゴ (-1 КД)' : 'ゴゴゴ', color: 'violet' }
    );
  }

  // Black Order Outrider Feral Rush: capturing reduces bo_pounce_bite CD by 1
  if (attacker && attackerUnit === 'bo_outrider' && attacker.team !== victim.team) {
    const pounceCd = attacker.cooldowns.bo_pounce_bite ?? 0;
    if (pounceCd > 0) {
      if (pounceCd <= 1) delete attacker.cooldowns.bo_pounce_bite;
      else attacker.cooldowns.bo_pounce_bite = pounceCd - 1;
      events.push({
        type: 'floating_text',
        pos: { ...attacker.pos },
        text: 'НАТИСК -1 КД',
        color: 'violet',
      });
    }
  }

  // Black Order Proxima Midnight Apex Hunter: capturing impaired target reduces bo_energy_spear CD by 1
  if (
    attacker &&
    attackerUnit === 'bo_proxima' &&
    attacker.team !== victim.team &&
    (victim.frozenTurns > 0 || (victim.stunnedTurns ?? 0) > 0 || (victim.noAttackTurns ?? 0) > 0 || Boolean(victim.debtMarkedBy))
  ) {
    const spearCd = attacker.cooldowns.bo_energy_spear ?? 0;
    if (spearCd > 0) {
      if (spearCd <= 1) delete attacker.cooldowns.bo_energy_spear;
      else attacker.cooldowns.bo_energy_spear = spearCd - 1;
      events.push({
        type: 'floating_text',
        pos: { ...attacker.pos },
        text: 'ОХОТНИЦА -1 КД',
        color: 'cyan',
      });
    }
  }

  // Scorpion Hellfire Trail passive: tile Scorpion attacked FROM burns for 1 turn
  if (attacker && attackerUnit === 'scorpion' && options.attackerOrigin) {
    state.zones.push({
      id: nextUid(state, 'hellfire'),
      kind: 'hellfire',
      pos: { ...options.attackerOrigin },
      owner: attacker.team,
      sourcePieceId: attacker.id,
      turnsRemaining: 2, // lasts through opponent's upcoming turn
    });
    events.push(
      { type: 'vfx_burst', kind: 'hellfire', pos: { ...options.attackerOrigin } },
      {
        type: 'floating_text',
        pos: { ...options.attackerOrigin },
        text: 'АДСКОЕ ПЛАМЯ!',
        color: 'amber',
      }
    );
  }

  // Madness Rules: bloodstain on death cell (3 turns)
  if (state.modifiers?.madnessRules) {
    state.zones.push({
      id: nextUid(state, 'blood'),
      kind: 'blood',
      pos: deathPos,
      owner: 'neutral',
      turnsRemaining: 3,
    });
  }

  // Tricky Clown phase: 1-time resurrection after 2 turns!
  if (victimUnit === 'mc_tricky' && victim.trickyPhase === 'clown' && !victim.trickyReviveUsed) {
    const revivedClone = createUnitPiece({
      id: victim.id,
      team: victim.team,
      unitId: 'mc_tricky',
      pos: deathPos,
      twoLives: state.modifiers?.twoLives,
    });
    revivedClone.trickyReviveUsed = true;
    revivedClone.trickyPhase = 'clown';
    state.pendingRevives.push({
      id: nextUid(state, 'revive'),
      piece: revivedClone,
      turnsRemaining: 2,
      preferredPos: deathPos,
    });
    events.push({
      type: 'floating_text',
      pos: deathPos,
      text: 'ВОЗРОДИТСЯ (2х)',
      color: 'red',
    });
    addLog(state, 'Трики (Клоун) вернётся в бой через 2 хода!', 'warning');
  }

  // Clown-minion death: stuns all surrounding pieces (radius 1) for 1 turn
  if (victimUnit === 'mc_clown') {
    events.push(
      { type: 'vfx_burst', kind: 'clown_chaos', pos: deathPos },
      { type: 'sound', sfx: 'disguise' }
    );
    for (const p of state.pieces) {
      if (chebyshevDist(p.pos, deathPos) <= 1) {
        if (!tryBlockControlWithKrypton(state, p, events)) {
          p.stunnedTurns = Math.max(p.stunnedTurns ?? 0, 1);
          events.push({
            type: 'floating_text',
            pos: { ...p.pos },
            text: 'ОГЛУШЁН!',
            color: 'violet',
          });
        }
      }
    }
    addLog(state, 'Гибель Клоуна-миньона оглушила всех вокруг на 1 ход!', 'warning');
  }

  // Auditor Debt Mark: if marked piece dies, Auditor restores a fallen pawn!
  if (victim.debtMarkedBy) {
    const auditor = state.pieces.find((p) => p.id === victim.debtMarkedBy);
    if (auditor) {
      const freeCell = findMyersEscapeSquare(state, auditor.pos, auditor.id);
      if (freeCell) {
        const pawnUnit = defaultUnitIdForPieceType('pawn', state.factions[auditor.team]);
        state.pieces.push(
          createUnitPiece({
            id: nextUid(state, `${auditor.team}-debtpawn`),
            team: auditor.team,
            unitId: pawnUnit,
            pos: freeCell,
            twoLives: state.modifiers?.twoLives,
          })
        );
        events.push(
          { type: 'vfx_burst', kind: 'revive', pos: freeCell },
          { type: 'floating_text', pos: freeCell, text: 'ДОЛГ ВЕРНУЛСЯ!', color: 'red' }
        );
        addLog(
          state,
          `Аудитор вернул павшую пешку на ${formatCoord(freeCell, boardSize)} после гибели должника!`,
          'ability'
        );
      }
    }
  }

  // TF2 Demoman passive explosion on capture (when captured directly in chess, NOT infinite chain)
  if (victimUnit === 'tf2_demoman' && !options.isExplosion) {
    const blastTargets = state.pieces.filter(
      (p) => p.id !== victim.id && chebyshevDist(p.pos, deathPos) <= 1
    );
    events.push(
      { type: 'vfx_burst', kind: 'explosion', pos: deathPos },
      { type: 'floating_text', pos: deathPos, text: 'ПОДРЫВ!', color: 'red' },
      { type: 'sound', sfx: 'explosion' }
    );
    addLog(state, 'Подрывник сдетонировал при гибели, накрыв радиус 1!', 'warning');
    for (const bt of blastTargets) {
      if (state.winner) break;
      const stillAlive = state.pieces.find((p) => p.id === bt.id);
      if (stillAlive) {
        eliminateChessPiece(state, stillAlive, victim, events, 'Подрыв Подрывника', {
          isExplosion: true,
          isIndirect: true,
        });
      }
    }
  }

  // Madness Neutral Corpse spawn (controlled by corpsesEnabled modifier, capped at MAX_ACTIVE_CORPSES = 2)
  const hasMadnessContext =
    state.factions?.white === 'madness' ||
    state.factions?.black === 'madness' ||
    Boolean(state.modifiers?.madnessRules);
  const corpsesActive =
    typeof state.modifiers?.corpsesEnabled === 'boolean'
      ? state.modifiers.corpsesEnabled
      : hasMadnessContext;
  if (
    corpsesActive &&
    !options.suppressCorpseSpawn &&
    !isKingUnit(victim) &&
    !state.winner &&
    (state.neutrals ?? []).filter((n) => n.kind === 'corpse').length < MAX_ACTIVE_CORPSES
  ) {
    const corpseSpawnPos = options.attackerOccupiesDeathPos
      ? findMyersEscapeSquare(state, deathPos, '')
      : isCellFree(state, deathPos)
        ? deathPos
        : null;
    if (corpseSpawnPos) {
      state.neutrals.push({
        id: nextUid(state, 'corpse'),
        kind: 'corpse',
        name: 'Нейтральный Труп',
        pos: corpseSpawnPos,
        turnsRemaining: 3,
        hp: 1,
        maxHp: 1,
        justSpawned: true,
      });
      addLog(
        state,
        `На клетке ${formatCoord(corpseSpawnPos, boardSize)} поднялся Нейтральный Труп (3 хода)!`,
        'warning'
      );
    }
  }

  // Check King Elimination Victory (only if opponent has no remaining Kings!)
  if (isKingUnit(victim) && !state.winner) {
    const remainingKings = state.pieces.filter(
      (p) => p.team === victim.team && isKingUnit(p)
    );
    if (remainingKings.length === 0) {
      const winningTeam: Team = victim.team === 'white' ? 'black' : 'white';
      state.winner = winningTeam;
      if (state.matchStats && state.matchStats.endedAt === null) {
        state.matchStats.endedAt = Date.now();
      }
      const teamLabel = winningTeam === 'white' ? 'Белые' : 'Чёрные';
      state.winReason = `${teamLabel} уничтожили вражеского Короля (${vDef.name})!`;
      events.push(
        { type: 'sound', sfx: 'victory' },
        { type: 'game_over', winner: winningTeam, reason: state.winReason }
      );
      addLog(state, state.winReason, 'victory');
    }
  }

  // Madness Rules "Fury": 3+ consecutive losses grants Fury (double move) to a living Knight / Hank!
  if (
    state.modifiers?.madnessRules &&
    !state.winner &&
    (state.consecutiveLosses[victim.team] ?? 0) >= 3
  ) {
    const furyCandidate = state.pieces.find(
      (p) =>
        p.team === victim.team &&
        (p.type === 'knight' || resolvePieceUnitId(p) === 'mc_hank')
    );
    if (furyCandidate) {
      furyCandidate.furyActive = true;
      furyCandidate.extraMoveSource = 'madness_rage';
      if (state.matchStats?.byTeam?.[furyCandidate.team]) {
        state.matchStats.byTeam[furyCandidate.team].furyTriggers += 1;
      }
      if (furyCandidate.team === state.activeTeam) {
        state.extraActionSource = 'madness_rage';
      }
      state.consecutiveLosses[victim.team] = 0;
      events.push(
        { type: 'vfx_burst', kind: 'phase2', pos: { ...furyCandidate.pos } },
        { type: 'floating_text', pos: { ...furyCandidate.pos }, text: 'ЯРОСТЬ! ×2', color: 'red' },
        { type: 'sound', sfx: 'bossRoar' }
      );
      addLog(
        state,
        `ЯРОСТЬ МАДНЕССА! ${getPieceDef(furyCandidate).name} получает двойной ход!`,
        'warning'
      );
    }
  }

  return true;
}

/**
 * Deals damage to a player hero in Boss Raid.
 * Handles Superman Kryptonian Resilience, Darth Vader Sith Armor, Michael Myers passive, and defeat if King dies.
 */
export function damageHeroInRaid(
  state: GameState,
  hero: Piece,
  amount: number,
  sourceName: string,
  events: GameEvent[],
  instantKill = false,
  options?: { pierceShields?: boolean }
): boolean {
  if (state.winner) return false;
  const heroDef = getPieceDef(hero);
  const heroUnit = resolvePieceUnitId(hero);
  let effectiveAmount = amount;
  const pierceShields = Boolean(options?.pierceShields);

  if (!instantKill) {
    // Ant-Man Quantum Realm: completely miniature & invulnerable for 1 turn!
    if ((hero.quantumRealmTurns ?? 0) > 0) {
      events.push(
        { type: 'vfx_burst', kind: 'quantum_shrink', pos: { ...hero.pos } },
        { type: 'floating_text', pos: { ...hero.pos }, text: 'КВАНТОВЫЙ МИР!', color: 'cyan' },
        { type: 'sound', sfx: 'dodge', unitId: heroUnit, cue: 'av_antman_quantum' }
      );
      addLog(state, `${heroDef.name} в Квантовом мире — атака «${sourceName}» прошла мимо!`, 'ability');
      return false;
    }

    // TF2 Spy Disguise: completely evades 1 boss telegraph attack!
    if (!pierceShields && heroUnit === 'tf2_spy' && (hero.disguisedTurns ?? 0) > 0) {
      hero.disguisedTurns = 0;
      events.push(
        { type: 'vfx_burst', kind: 'disguise_smoke', pos: { ...hero.pos } },
        { type: 'floating_text', pos: { ...hero.pos }, text: 'МАСКИРОВКА!', color: 'violet' },
        { type: 'sound', sfx: 'disguise' }
      );
      addLog(state, `Шпион в Маскировке полностью уклонился от «${sourceName}»!`, 'ability');
      return false;
    }

    // Obi-Wan Jedi Guard / Ironhide Bastion / Strange Portal shield: reduces next boss/ally hit!
    if (!pierceShields && (hero.damageShieldTurns ?? 0) > 0) {
      effectiveAmount = Math.max(1, Math.round(effectiveAmount * 0.35));
      hero.damageShieldTurns = 0;
      events.push(
        { type: 'vfx_burst', kind: 'jedi_guard', pos: { ...hero.pos } },
        { type: 'floating_text', pos: { ...hero.pos }, text: 'ЩИТ -65%', color: 'cyan' }
      );
      addLog(
        state,
        `Защитный щит поглотил 65% урона по ${heroDef.name} (${amount} → ${effectiveAmount})!`,
        'ability'
      );
    }

    // Hero defensive passives (bypassed by King Kong Phase 2 Battle Axe when pierceShields = true)
    if (!pierceShields && heroUnit === 'superman' && (hero.kryptonPassiveCd ?? 0) === 0) {
      effectiveAmount = Math.max(1, Math.round(effectiveAmount * 0.6));
      hero.kryptonPassiveCd = 4;
      events.push(
        { type: 'vfx_burst', kind: 'armor_fortify', pos: { ...hero.pos } },
        {
          type: 'floating_text',
          pos: { ...hero.pos },
          text: 'СТОЙКОСТЬ -40%',
          color: 'cyan',
        }
      );
      addLog(
        state,
        `Криптонская стойкость снизила урон по Супермену (${amount} → ${effectiveAmount})!`,
        'ability'
      );
    } else if (heroUnit === 'vader' && (hero.sithArmorCd ?? 0) === 0) {
      // Darth Vader Sith Armor: reduces Boss damage by 50% once per 3 turns
      effectiveAmount = Math.max(1, Math.round(effectiveAmount * 0.5));
      hero.sithArmorCd = 3;
      events.push(
        { type: 'vfx_burst', kind: 'armor_fortify', pos: { ...hero.pos } },
        {
          type: 'floating_text',
          pos: { ...hero.pos },
          text: 'БРОНЯ -50%',
          color: 'violet',
        }
      );
      addLog(
        state,
        `Броня ситха снизила урон по Дарту Вейдеру (${amount} → ${effectiveAmount})!`,
        'ability'
      );
    } else if (heroUnit === 'jotaro' && (hero.menacingShieldCd ?? 0) === 0) {
      // Jotaro Menacing (ゴゴゴ) passive: Star Platinum reduces Boss/Minion hit by 45% once per 3 turns
      effectiveAmount = Math.max(1, Math.round(effectiveAmount * 0.55));
      hero.menacingShieldCd = 3;
      events.push(
        { type: 'vfx_burst', kind: 'menacing', pos: { ...hero.pos } },
        {
          type: 'floating_text',
          pos: { ...hero.pos },
          text: 'ゴゴゴ -45%',
          color: 'violet',
        }
      );
      addLog(
        state,
        `Star Platinum (Угрожающе ゴゴゴ) снизил урон по Джотаро (${amount} → ${effectiveAmount})!`,
        'ability'
      );
    } else if (heroUnit === 'sw_obiwan' && (hero.soresuCd ?? 0) === 0) {
      // Obi-Wan Soresu Master: reduces Boss hit by 50% once per 3 turns and counter-strikes Boss for 10 dmg!
      effectiveAmount = Math.max(1, Math.round(effectiveAmount * 0.5));
      hero.soresuCd = 3;
      events.push(
        { type: 'vfx_burst', kind: 'jedi_guard', pos: { ...hero.pos } },
        { type: 'floating_text', pos: { ...hero.pos }, text: 'СОРЕСУ -50%', color: 'cyan' }
      );
      addLog(
        state,
        `Мастер Соресу Оби-Вана снизил урон (${amount} → ${effectiveAmount}) и отразил 10 урона!`,
        'ability'
      );
      if (state.boss && state.boss.hp > 0 && state.boss.id !== 'sans') {
        damageBoss(state, 10, { ...state.boss.pos }, 'Контратака Соресу Оби-Вана', events);
      }
    } else if (heroUnit === 'sw_stormtrooper' && isImmuneToKnockback(hero, state)) {
      // Stormtrooper Imperial Drill: -30% damage when adjacent to an ally
      effectiveAmount = Math.max(1, Math.round(effectiveAmount * 0.7));
      events.push({
        type: 'floating_text',
        pos: { ...hero.pos },
        text: 'СТРОЙ -30%',
        color: 'white',
      });
    } else if (heroUnit === 'bo_cull') {
      // Cull Obsidian Titan Plate: constant -25% incoming raid damage
      effectiveAmount = Math.max(1, Math.round(effectiveAmount * 0.75));
      events.push({
        type: 'floating_text',
        pos: { ...hero.pos },
        text: 'ТИТАН -25%',
        color: 'amber',
      });
    } else if (!pierceShields && heroUnit === 'av_antman') {
      effectiveAmount = Math.max(1, Math.round(effectiveAmount * 0.65));
      events.push({
        type: 'floating_text',
        pos: { ...hero.pos },
        text: 'КВАНТ -35%',
        color: 'cyan',
      });
    } else if (!pierceShields && heroUnit === 'av_spiderman' && (hero.spiderSenseCd ?? 0) === 0) {
      effectiveAmount = Math.max(1, Math.round(effectiveAmount * 0.4));
      hero.spiderSenseCd = 3;
      events.push(
        { type: 'vfx_burst', kind: 'phase_shift', pos: { ...hero.pos } },
        { type: 'floating_text', pos: { ...hero.pos }, text: 'ПАУЧЬЕ ЧУТЬЁ -60%', color: 'red' }
      );
    } else if (!pierceShields && heroUnit === 'av_strange' && (hero.mysticShieldCd ?? 0) === 0) {
      effectiveAmount = Math.max(1, effectiveAmount - 8);
      hero.mysticShieldCd = 3;
      events.push(
        { type: 'vfx_burst', kind: 'armor_fortify', pos: { ...hero.pos } },
        { type: 'floating_text', pos: { ...hero.pos }, text: 'МИСТИК -8', color: 'amber' }
      );
    } else if (!pierceShields && heroUnit === 'cyb_ironhide') {
      effectiveAmount = Math.max(1, Math.round(effectiveAmount * 0.75));
      events.push({
        type: 'floating_text',
        pos: { ...hero.pos },
        text: 'КИБЕР-БРОНЯ -25%',
        color: 'amber',
      });
    } else if (!pierceShields && heroUnit === 'cyb_vehicon' && isImmuneToKnockback(hero, state)) {
      effectiveAmount = Math.max(1, Math.round(effectiveAmount * 0.7));
      events.push({
        type: 'floating_text',
        pos: { ...hero.pos },
        text: 'СТРОЙ -30%',
        color: 'violet',
      });
    } else if (!pierceShields && heroUnit === 'cyb_bumblebee' && (hero.beeDodgeCd ?? 0) === 0) {
      effectiveAmount = Math.max(1, Math.round(effectiveAmount * 0.5));
      hero.beeDodgeCd = 3;
      events.push(
        { type: 'vfx_burst', kind: 'phase_shift', pos: { ...hero.pos } },
        { type: 'floating_text', pos: { ...hero.pos }, text: 'УКЛОНЕНИЕ -50%', color: 'amber' }
      );
    } else if (!pierceShields && (heroUnit === 'ape_morris' || heroUnit === 'sk_armored')) {
      effectiveAmount = Math.max(1, Math.round(effectiveAmount * 0.75));
      events.push({
        type: 'floating_text',
        pos: { ...hero.pos },
        text: heroUnit === 'ape_morris' ? 'МУДРЕЦ -25%' : 'БАЧОК -25%',
        color: 'amber',
      });
    } else if (!pierceShields && heroUnit === 'ape_scout' && isImmuneToKnockback(hero, state)) {
      effectiveAmount = Math.max(1, Math.round(effectiveAmount * 0.75));
      events.push({
        type: 'floating_text',
        pos: { ...hero.pos },
        text: 'СТАЯ -25%',
        color: 'lime',
      });
    } else if (!pierceShields && heroUnit === 'sk_glitch' && (hero.glitchDodgeCd ?? 0) === 0) {
      effectiveAmount = Math.max(1, Math.round(effectiveAmount * 0.5));
      hero.glitchDodgeCd = 3;
      events.push(
        { type: 'vfx_burst', kind: 'phase_shift', pos: { ...hero.pos } },
        { type: 'floating_text', pos: { ...hero.pos }, text: 'ГЛИТЧ -50%', color: 'cyan' }
      );
    } else if (!pierceShields && heroUnit === 'tf2_heavy' && hero.heavySpunUp) {
      // TF2 Heavy Spun-Up armor: reduces incoming boss damage by 25%
      effectiveAmount = Math.max(1, Math.round(effectiveAmount * 0.75));
      events.push(
        { type: 'vfx_burst', kind: 'armor_fortify', pos: { ...hero.pos } },
        {
          type: 'floating_text',
          pos: { ...hero.pos },
          text: 'РАСКРУТКА -25%',
          color: 'amber',
        }
      );
      addLog(
        state,
        `Раскрученный Пулемётчик снизил урон от «${sourceName}» (${amount} → ${effectiveAmount})!`,
        'ability'
      );
    }

    // Aura reductions: Caesar Cohesion Aura & Morris Wise Bastion (-15% for adjacent friendly heroes)
    if (!pierceShields) {
      const hasAura = state.pieces.some(
        (ally) =>
          ally.id !== hero.id &&
          ally.team === hero.team &&
          !ally.isBossAlly &&
          chebyshevDist(ally.pos, hero.pos) === 1 &&
          (resolvePieceUnitId(ally) === 'ape_caesar' || resolvePieceUnitId(ally) === 'ape_morris')
      );
      if (hasAura) {
        effectiveAmount = Math.max(1, Math.round(effectiveAmount * 0.85));
      }
    }

    hero.hp = Math.max(0, hero.hp - effectiveAmount);
    events.push({
      type: 'damage',
      pos: { ...hero.pos },
      amount: effectiveAmount,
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
      `${sourceName} нанёс ${effectiveAmount} урона герою ${heroDef.name} (${hero.hp}/${hero.maxHp} HP).`,
      'boss'
    );
    // Koba Ferocious Counterattack in Boss Raid: surviving a hit triggers an immediate 18 piercing riposte!
    if ((hero.kobaCounterTurns ?? 0) > 0 && state.boss && state.boss.hp > 0) {
      hero.kobaCounterTurns = 0;
      const bossTarget = { row: state.boss.pos.row, col: state.boss.pos.col };
      events.push(
        { type: 'vfx_burst', kind: 'koba_counter', pos: { ...hero.pos } },
        { type: 'vfx_beam', kind: 'koba_tracer_burst', from: { ...hero.pos }, to: bossTarget },
        { type: 'floating_text', pos: { ...hero.pos }, text: 'КОНТРАТАКА КОБЫ!', color: 'red' },
        { type: 'sound', sfx: 'sniperShot', unitId: 'ape_koba', cue: 'ape_koba_rifle' }
      );
      damageBoss(state, 18, bossTarget, 'Яростная контратака Кобы', events, { pierceShield: true });
    }
    return false;
  }

  // Lethal blow — check King survival passive or Corvus Immortal Glaive
  if (tryTriggerMyersUndying(state, hero, events)) {
    return false;
  }
  if (tryTriggerCorvusImmortalGlaive(state, hero, events, false)) {
    return false;
  }

  // Hero falls
  const fallPos = { ...hero.pos };
  state.pieces = state.pieces.filter((p) => p.id !== hero.id);
  // NPC Player Ally (Optimus Prime) does NOT pollute fallenPieces and does NOT trigger defeat!
  if (!hero.isPlayerAlly) {
    state.fallenPieces.push({
      team: hero.team,
      type: hero.type,
      unitId: heroUnit,
      faction: hero.faction ?? state.factions.white,
    });
  }
  if (state.lockedPieceId === hero.id) {
    state.lockedPieceId = null;
  }

  events.push({ type: 'vfx_burst', kind: 'hit', pos: fallPos });
  addLog(
    state,
    hero.isPlayerAlly
      ? `${heroDef.name} (союзник NPC) пал в бою! Отряд продолжает сражаться.`
      : `${heroDef.name} пал от атаки «${sourceName}»!`,
    hero.isPlayerAlly ? 'warning' : 'defeat'
  );

  // Boss Raid defeat condition: Squad King dies (Michael Myers / Heavy / Jebus)
  if (isKingUnit(hero)) {
    state.winner = 'boss';
    if (state.matchStats && state.matchStats.endedAt === null) {
      state.matchStats.endedAt = Date.now();
    }
    state.winReason = `Король ${heroDef.name} пал! Защита отряда прорвана.`;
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
  const size = getBoardSize(state);
  const candidates: Pos[] = [];
  const preferred: Pos[] = [];

  for (let r = 0; r < size; r++) {
    for (let c = 0; c < size; c++) {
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
  events: GameEvent[],
  options?: { pierceShield?: boolean; shredCyberShield?: boolean }
): void {
  const boss = state.boss;
  if (!boss || state.winner) return;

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

    boss.hp = 0;
    state.stats.damageDealt += 1;
    state.stats.enemiesDefeated += 1;
    if (state.matchStats?.byTeam?.white) {
      state.matchStats.byTeam.white.captures += 1;
    }
    state.winner = 'white';
    if (state.matchStats && state.matchStats.endedAt === null) {
      state.matchStats.endedAt = Date.now();
    }
    state.winReason = `Решающий ${boss.maxDodgeCharges + 1}-й удар пробил защиту Санса! Победа!`;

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

  let effectiveBossDmg = amount;
  // Noa's Eagle Mark (+35% damage from all allies!) & Corvus's Glaive Curse (+30% damage!)
  if (effectiveBossDmg > 0) {
    if ((boss.eagleMarkTurns ?? 0) > 0) {
      effectiveBossDmg = Math.max(1, Math.round(effectiveBossDmg * 1.35));
      events.push({
        type: 'floating_text',
        pos: { ...hitPos },
        text: '🦅 +35%',
        color: 'amber',
      });
    }
    if ((boss.glaiveCurseTurns ?? 0) > 0) {
      effectiveBossDmg = Math.max(1, Math.round(effectiveBossDmg * 1.3));
      events.push({
        type: 'floating_text',
        pos: { ...hitPos },
        text: '⚔️ +30%',
        color: 'violet',
      });
    }
  }
  if (boss.id === 'megatron' && (boss.cyberShieldTurns ?? 0) > 0 && amount > 0) {
    if (options?.shredCyberShield) {
      boss.cyberShieldTurns = 0;
      events.push(
        { type: 'vfx_burst', kind: 'matrix_burst', pos: { ...boss.pos } },
        { type: 'floating_text', pos: { ...boss.pos }, text: 'КИБЕР-ЩИТ СБИТ!', color: 'cyan' }
      );
      addLog(state, `${sourceLabel} СБИЛ Кибер-щит Мегатрона!`, 'ability');
    } else if (options?.pierceShield) {
      events.push({
        type: 'floating_text',
        pos: { ...hitPos },
        text: 'ПРОБИТИЕ ЩИТА!',
        color: 'cyan',
      });
    } else {
      effectiveBossDmg = Math.max(1, Math.round(amount * 0.55));
      events.push({
        type: 'floating_text',
        pos: { ...boss.pos },
        text: 'КИБЕР-ЩИТ -45%',
        color: 'violet',
      });
    }
  }
  // Godzilla Nightmare Alpha Scales (-25% non-piercing damage while charging Atomic Breath)
  if (boss.id === 'godzilla' && boss.alphaScalesActive && amount > 0) {
    if (options?.pierceShield) {
      events.push({
        type: 'floating_text',
        pos: { ...hitPos },
        text: 'ЧЕШУЯ ПРОБИТА!',
        color: 'cyan',
      });
    } else {
      effectiveBossDmg = Math.max(1, Math.round(effectiveBossDmg * 0.75));
      events.push({
        type: 'floating_text',
        pos: { ...boss.pos },
        text: 'ЧЕШУЯ АЛЬФЫ -25%',
        color: 'cyan',
      });
    }
  }

  boss.hp = Math.max(0, boss.hp - effectiveBossDmg);
  if (effectiveBossDmg > 0) {
    boss.bossDamagedThisRound = true;
  }
  state.stats.damageDealt += effectiveBossDmg;

  events.push(
    { type: 'damage', pos: hitPos, amount: effectiveBossDmg, targetKind: 'boss' },
    { type: 'boss_hit', bossId: boss.id, pos: hitPos, damage: effectiveBossDmg },
    { type: 'vfx_burst', kind: 'hit', pos: hitPos },
    { type: 'sound', sfx: 'bossHit' }
  );

  addLog(
    state,
    `${sourceLabel} наносит ${effectiveBossDmg} урона боссу ${boss.name} (${boss.hp}/${boss.maxHp} HP).`,
    'damage'
  );

  const isNightmare = (state.bossDifficulty ?? boss.difficulty) === 'nightmare';
  const phase2Ratio = isNightmare ? 0.6 : 0.5;

  // Thanos Snap channel damage tracking & interrupt check!
  if (boss.id === 'thanos' && boss.snapState === 'charging' && effectiveBossDmg > 0 && boss.hp > 0) {
    boss.snapDamageTaken = (boss.snapDamageTaken ?? 0) + effectiveBossDmg;
    const req = boss.snapDamageRequired ?? (isNightmare ? 50 : 45);
    if (boss.snapDamageTaken >= req) {
      boss.snapState = 'interrupted';
      boss.snapTurnsLeft = 0;
      boss.stunnedTurns = 1;
      boss.telegraphs = [];
      // Clutch Snap interrupt triggers 15 stagger feedback damage & disrupts boss allies for 1 turn!
      const staggerDmg = Math.min(15, Math.max(0, boss.hp - 1));
      if (staggerDmg > 0) {
        boss.hp -= staggerDmg;
        state.stats.damageDealt += staggerDmg;
      }
      for (const ba of state.pieces) {
        if (ba.isBossAlly) {
          ba.stunnedTurns = Math.max(ba.stunnedTurns ?? 0, 1);
        }
      }
      boss.nextIntentText = 'ОГЛУШЁН (1 ход) — Щелчок сорван! Атакуйте без риска!';
      events.push(
        { type: 'vfx_burst', kind: 'time_stop', pos: { ...boss.pos } },
        { type: 'vfx_burst', kind: 'phase2', pos: { ...boss.pos } },
        { type: 'floating_text', pos: { ...boss.pos }, text: 'ЩЕЛЧОК СОРВАН! -15 ОГЛУШЁН!', color: 'lime' },
        { type: 'sound', sfx: 'victory' }
      );
      addLog(
        state,
        `Щелчок Таноса СОРВАН (${boss.snapDamageTaken}/${req} ур.)! Отдача Перчатки наносит -${staggerDmg} HP, Танос и Чёрный Орден оглушены на 1 ход!`,
        'ability'
      );
    }
  }

  if (
    boss.id === 'eye_of_cthulhu' &&
    boss.phase === 1 &&
    boss.hp > 0 &&
    boss.hp <= Math.floor(boss.maxHp * phase2Ratio)
  ) {
    boss.phase = 2;
    boss.nextIntentText = isNightmare
      ? 'ФАЗА 2: Готовит перекрёстный рывок через всю доску!'
      : 'ФАЗА 2: Готовит смертельный рывок через всю доску!';
    const centerPos = { row: boss.pos.row, col: boss.pos.col };
    events.push(
      { type: 'boss_phase', bossId: boss.id, phase: 2, pos: centerPos },
      { type: 'vfx_burst', kind: 'phase2', pos: centerPos },
      { type: 'floating_text', pos: centerPos, text: 'ФАЗА 2!', color: 'red' },
      { type: 'sound', sfx: 'bossRoar', bossId: 'eye_of_cthulhu', cue: 'boss_eye' }
    );
    addLog(
      state,
      isNightmare
        ? 'Глаз Ктулху впадает в ярость! ФАЗА 2 (Кошмар): перекрёстные рывки по полю!'
        : 'Глаз Ктулху впадает в ярость! ФАЗА 2: облик изменён, активированы рывки через всю линию!',
      'warning'
    );
  } else if (
    boss.id === 'wall_of_flesh' &&
    boss.phase === 1 &&
    boss.hp > 0 &&
    boss.hp <= Math.floor(boss.maxHp * phase2Ratio)
  ) {
    boss.phase = 2;
    if (isNightmare) {
      boss.turnsUntilAdvance = 1;
      boss.nextIntentText = 'ФАЗА 2: Неумолимый пресс — сдвиг вниз КАЖДЫЙ раунд + лава!';
    }
    const centerPos = { row: boss.pos.row, col: 3 };
    events.push(
      { type: 'boss_phase', bossId: boss.id, phase: 2, pos: centerPos },
      { type: 'vfx_burst', kind: 'phase2', pos: centerPos },
      { type: 'floating_text', pos: centerPos, text: 'ФАЗА 2!', color: 'red' },
      { type: 'sound', sfx: 'bossRoar', bossId: 'eye_of_cthulhu', cue: 'boss_eye' }
    );
    addLog(
      state,
      isNightmare
        ? 'Стена Плоти входит в ФАЗУ 2! Неумолимый пресс: сдвиг вниз каждый раунд!'
        : 'Стена Плоти впадает в ярость (ФАЗА 2)!',
      'warning'
    );
  } else if (
    boss.id === 'sidious' &&
    boss.phase === 1 &&
    boss.hp > 0 &&
    boss.hp <= Math.floor(boss.maxHp * phase2Ratio)
  ) {
    boss.phase = 2;
    boss.nextIntentText = isNightmare
      ? 'ФАЗА 2: Приказ 66 + Двойная Цепная молния Силы (Шторм)!'
      : 'ФАЗА 2: Двойная Цепная молния Силы и вызов ситха-лейтенанта!';
    events.push(
      { type: 'boss_phase', bossId: boss.id, phase: 2, pos: { ...boss.pos } },
      { type: 'vfx_burst', kind: 'phase2', pos: { ...boss.pos } },
      { type: 'floating_text', pos: { ...boss.pos }, text: 'БЕЗГРАНИЧНАЯ ВЛАСТЬ!', color: 'violet' },
      { type: 'sound', sfx: 'lightning' }
    );
    addLog(
      state,
      'Дарт Сидиус входит в ФАЗУ 2! Безграничная власть: двойная Цепная молния и подкрепление ситхов!',
      'warning'
    );
  } else if (
    boss.id === 'thanos' &&
    boss.phase === 1 &&
    boss.hp > 0 &&
    boss.hp <= Math.floor(boss.maxHp * phase2Ratio)
  ) {
    boss.phase = 2;
    const snapReq = isNightmare ? 50 : 45;
    boss.snapState = 'charging';
    boss.snapTurnsLeft = 2;
    boss.snapDamageRequired = snapReq;
    boss.snapDamageTaken = 0;
    boss.nextIntentText = `ФАЗА 2: ЗАРЯДКА ЩЕЛЧКА! Нанесите ${snapReq} ур. за 2 хода, чтобы сорвать!`;
    events.push(
      { type: 'boss_phase', bossId: boss.id, phase: 2, pos: { ...boss.pos } },
      { type: 'vfx_burst', kind: 'infinity_snap', pos: { ...boss.pos } },
      { type: 'floating_text', pos: { ...boss.pos }, text: `ЩЕЛЧОК: 0/${snapReq}`, color: 'amber' },
      { type: 'sound', sfx: 'bossRoar', bossId: 'thanos', cue: 'boss_thanos_snap' }
    );
    addLog(
      state,
      `Танос входит в ФАЗУ 2 и поднимает Перчатку Бесконечности! Нанесите ≥${snapReq} урона за 2 хода, чтобы СОРВАТЬ Щелчок!`,
      'warning'
    );
  } else if (
    boss.id === 'megatron' &&
    boss.phase === 1 &&
    boss.hp > 0 &&
    boss.hp <= Math.floor(boss.maxHp * phase2Ratio)
  ) {
    boss.phase = 2;
    boss.cyberShieldTurns = Math.max(boss.cyberShieldTurns ?? 0, 2);
    boss.nextIntentText = isNightmare
      ? 'ФАЗА 2: Перегрузка термоядра (+ЭМИ), усиленный Кибер-щит и вызов Шоквейва!'
      : 'ФАЗА 2: Усиленная Термоядерная пушка, Кибер-щит и подкрепление Шоквейва!';
    events.push(
      { type: 'boss_phase', bossId: boss.id, phase: 2, pos: { ...boss.pos } },
      { type: 'vfx_burst', kind: 'phase2', pos: { ...boss.pos } },
      { type: 'vfx_burst', kind: 'cyber_shield', pos: { ...boss.pos } },
      { type: 'floating_text', pos: { ...boss.pos }, text: 'ДЕСЕПТИКОНЫ, В АТАКУ!', color: 'violet' },
      { type: 'sound', sfx: 'bossRoar', bossId: 'megatron', cue: 'boss_megatron' }
    );
    addLog(
      state,
      'Мегатрон входит в ФАЗУ 2! Кибер-щит активирован, Десептиконы вызывают Шоквейва!',
      'warning'
    );
  } else if (
    boss.id === 'king_kong' &&
    boss.phase === 1 &&
    boss.hp > 0 &&
    boss.hp <= Math.floor(boss.maxHp * phase2Ratio)
  ) {
    boss.phase = 2;
    boss.kongAxeCooldown = 0;
    boss.nextIntentText = isNightmare
      ? 'ФАЗА 2: Ярость Альфы — Боевой топор (пробивает щиты!) и Сейсмический афтершок!'
      : 'ФАЗА 2: Боевой топор (рубящий сектор по 2 вертикалям, пробивает щиты!)';
    events.push(
      { type: 'boss_phase', bossId: boss.id, phase: 2, pos: { ...boss.pos } },
      { type: 'vfx_burst', kind: 'phase2', pos: { ...boss.pos } },
      { type: 'floating_text', pos: { ...boss.pos }, text: 'БОЕВОЙ ТОПОР!', color: 'amber' },
      { type: 'sound', sfx: 'bossRoar', bossId: 'king_kong', cue: 'boss_kong' }
    );
    addLog(
      state,
      'Кинг Конг хватает БОЕВОЙ ТОПОР (ФАЗА 2)! Его удары теперь пробивают временные щиты!',
      'warning'
    );
  } else if (
    boss.id === 'godzilla' &&
    boss.phase === 1 &&
    boss.hp > 0 &&
    boss.hp <= Math.floor(boss.maxHp * phase2Ratio)
  ) {
    boss.phase = 2;
    boss.nextIntentText = isNightmare
      ? 'ФАЗА 2: Перегрев реактора — Термоядерный импульс и частые Атомные лучи!'
      : 'ФАЗА 2: Термоядерный импульс (волна на 2 клетки) и усиленное Атомное дыхание!';
    events.push(
      { type: 'boss_phase', bossId: boss.id, phase: 2, pos: { ...boss.pos } },
      { type: 'vfx_burst', kind: 'thermonuclear', pos: { ...boss.pos } },
      { type: 'floating_text', pos: { ...boss.pos }, text: 'ТЕРМОЯДЕРНАЯ ФАЗА!', color: 'cyan' },
      { type: 'sound', sfx: 'bossRoar', bossId: 'godzilla', cue: 'boss_godzilla' }
    );
    addLog(
      state,
      'Спинные гребни Годзиллы пылают! ФАЗА 2: активирован Термоядерный импульс!',
      'warning'
    );
  } else if (
    boss.id === 'titan_cameraman' &&
    boss.phase === 1 &&
    boss.hp > 0 &&
    boss.hp <= Math.floor(boss.maxHp * phase2Ratio)
  ) {
    boss.phase = 2;
    boss.nextIntentText = isNightmare
      ? 'ФАЗА 2: Перегрузка ядра — реактивный рывок перед молотом и выжженная линия!'
      : 'ФАЗА 2: Перегрузка ядра — усиленный Титан-молот и выжигающий луч!';
    events.push(
      { type: 'boss_phase', bossId: boss.id, phase: 2, pos: { ...boss.pos } },
      { type: 'vfx_burst', kind: 'phase2', pos: { ...boss.pos } },
      { type: 'floating_text', pos: { ...boss.pos }, text: 'ПЕРЕГРУЗКА ЯДРА!', color: 'cyan' },
      { type: 'sound', sfx: 'bossRoar', bossId: 'titan_cameraman', cue: 'boss_titan_cameraman' }
    );
    addLog(
      state,
      'Титан Камерамен входит в ФАЗУ 2! Реактор перегружен, реактивный ранец активирован!',
      'warning'
    );
  }

  if (boss.hp <= 0) {
    state.stats.enemiesDefeated += 1;
    if (state.matchStats?.byTeam?.white) {
      state.matchStats.byTeam.white.captures += 1;
    }
    state.winner = 'white';
    if (state.matchStats && state.matchStats.endedAt === null) {
      state.matchStats.endedAt = Date.now();
    }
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
    if (state.matchStats?.byTeam?.white) {
      state.matchStats.byTeam.white.captures += 1;
    }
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
 * Deals damage to a canonical Boss Ally lieutenant (`isBossAlly: true`) in Boss Raid.
 * Applies the lieutenant's real defensive passives (Vader Sith Armor, Cull Titan Plate, Corvus Glaive)
 * without polluting `fallenPieces` (so `perfect_raid` stays accurate for player heroes).
 */
export function damageBossAlly(
  state: GameState,
  ally: Piece,
  amount: number,
  sourceLabel: string,
  events: GameEvent[]
): boolean {
  const allyDef = getPieceDef(ally);
  const allyUnit = resolvePieceUnitId(ally);
  let effectiveAmount = amount;
  if ((ally.eagleMarkTurns ?? 0) > 0) {
    effectiveAmount = Math.max(1, Math.round(effectiveAmount * 1.35));
    events.push({ type: 'floating_text', pos: { ...ally.pos }, text: '🦅 +35%', color: 'amber' });
  }
  if ((ally.glaiveCurseTurns ?? 0) > 0) {
    effectiveAmount = Math.max(1, Math.round(effectiveAmount * 1.3));
    events.push({ type: 'floating_text', pos: { ...ally.pos }, text: '⚔️ +30%', color: 'violet' });
  }

  if (allyUnit === 'vader' && (ally.sithArmorCd ?? 0) === 0) {
    effectiveAmount = Math.max(1, Math.round(effectiveAmount * 0.5));
    ally.sithArmorCd = 3;
    events.push({
      type: 'floating_text',
      pos: { ...ally.pos },
      text: 'БРОНЯ -50%',
      color: 'violet',
    });
  } else if (allyUnit === 'bo_cull') {
    effectiveAmount = Math.max(1, Math.round(effectiveAmount * 0.75));
    events.push({
      type: 'floating_text',
      pos: { ...ally.pos },
      text: 'ТИТАН -25%',
      color: 'amber',
    });
  } else if (allyUnit === 'sw_stormtrooper' && isImmuneToKnockback(ally, state)) {
    effectiveAmount = Math.max(1, Math.round(effectiveAmount * 0.75));
  }

  ally.hp = Math.max(0, ally.hp - effectiveAmount);
  state.stats.damageDealt += effectiveAmount;

  events.push(
    { type: 'damage', pos: { ...ally.pos }, amount: effectiveAmount, targetKind: 'minion' },
    { type: 'vfx_burst', kind: 'hit', pos: { ...ally.pos } },
    { type: 'sound', sfx: 'capture' }
  );

  if (ally.hp <= 0) {
    if (tryTriggerCorvusImmortalGlaive(state, ally, events, false)) {
      return false;
    }
    state.pieces = state.pieces.filter((p) => p.id !== ally.id);
    state.stats.enemiesDefeated += 1;
    if (state.matchStats?.byTeam?.white) {
      state.matchStats.byTeam.white.captures += 1;
    }
    addLog(state, `${sourceLabel} уничтожил союзника босса: ${allyDef.name}!`, 'damage');
    return true;
  }

  addLog(
    state,
    `${sourceLabel} нанёс ${effectiveAmount} урона (${allyDef.name}: ${ally.hp}/${ally.maxHp} HP).`,
    'damage'
  );
  return false;
}

export function isTargetBossCell(state: GameState, pos: Pos): boolean {
  return state.mode === 'boss_raid' && isBossAt(state.boss, pos);
}

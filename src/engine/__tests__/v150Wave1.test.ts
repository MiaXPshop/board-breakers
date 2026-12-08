import { describe, expect, it } from 'vitest';
import { getAbilityAvailability } from '../abilities';
import { isCellFree } from '../board';
import { executeBossTurn, getBossDifficultyTuning, planNextBossTelegraphs } from '../bosses';
import { getBossPreviewInfo } from '../characters';
import { damageBoss } from '../combat';
import { ALL_RANDOM_EVENT_IDS, triggerRandomEventById } from '../events';
import { FACTION_CATALOG, UNIT_CATALOG, createConstructorPresets, createUnitPiece } from '../factions';
import { applyGameAction, createBossGame, createChessGame } from '../gameReducer';
import { getLegalMoves } from '../moves';
import {
  ACHIEVEMENT_CATALOG,
  PLATINUM_ACHIEVEMENTS_TARGET,
  evaluateMatchEndAchievements,
} from '../../stats/achievements';
import { createEmptyPlayerStats, PlayerStatsManager } from '../../stats/playerStats';

describe('Board Breakers v1.5.0 Wave 1 Mechanics & Achievements', () => {
  it('places Jotaro Kujo in Crossover Bishop slot while Darth Vader leads Star Wars Bishop slot & Total Chaos', () => {
    expect(FACTION_CATALOG.crossover.baseUnits.bishop).toBe('jotaro');
    expect(FACTION_CATALOG.crossover.rosterOrder).toContain('jotaro');
    expect(FACTION_CATALOG.star_wars.baseUnits.bishop).toBe('vader');
    expect(UNIT_CATALOG.vader.faction).toBe('star_wars');
    expect(UNIT_CATALOG.vader.isSpecial).toBeFalsy();

    const chess = createChessGame('chess_ai', { whiteFaction: 'crossover', blackFaction: 'crossover' });
    const whiteBishops = chess.pieces.filter((p) => p.team === 'white' && p.type === 'bishop');
    expect(whiteBishops.every((p) => p.unitId === 'jotaro')).toBe(true);

    const raid = createBossGame('eye_of_cthulhu', 12345, 'crossover');
    expect(raid.pieces.some((p) => p.unitId === 'jotaro')).toBe(true);

    const presets = createConstructorPresets();
    expect(presets.total_chaos.setup.pieces.some((p) => p.unitId === 'vader')).toBe(true);
  });

  it('executes Jotaro Ora-Ora (piercing obsidian/armor) and Star Platinum: The World cleanly', () => {
    const state = createChessGame('chess_pvp', { whiteFaction: 'crossover', blackFaction: 'crossover' });
    const jotaro = createUnitPiece({ id: 'w-jotaro', unitId: 'jotaro', team: 'white', pos: { row: 4, col: 4 } });
    const enemy = createUnitPiece({ id: 'b-vader', unitId: 'vader', team: 'black', pos: { row: 4, col: 6 } });
    enemy.armorStacks = 2;
    const whiteKing = createUnitPiece({ id: 'w-king', unitId: 'myers', team: 'white', pos: { row: 7, col: 4 } });
    const blackKing = createUnitPiece({ id: 'b-king', unitId: 'myers', team: 'black', pos: { row: 0, col: 4 } });

    state.pieces = [jotaro, enemy, whiteKing, blackKing];
    state.obstacles = [{ id: 'obs-1', pos: { row: 3, col: 4 }, owner: 'black', turnsRemaining: 2 }];

    // Ora-Ora targets obsidian block at (3, 4) AND armored enemy at clear line distance 2 (4, 6)
    const oraAvail = getAbilityAvailability(state, jotaro, 'ora_rush');
    expect(oraAvail.canUse).toBe(true);
    expect(oraAvail.targets.some((t) => t.row === 3 && t.col === 4)).toBe(true);
    expect(oraAvail.targets.some((t) => t.row === 4 && t.col === 6)).toBe(true);

    // Punching armored Vader pierces armor and destroys him!
    const afterOra = applyGameAction(state, {
      type: 'USE_ABILITY',
      pieceId: jotaro.id,
      abilityId: 'ora_rush',
      target: { row: 4, col: 6 },
    });
    expect(afterOra.valid).toBe(true);
    expect(afterOra.state.pieces.some((p) => p.id === enemy.id)).toBe(false);
    expect(afterOra.events.some((e) => e.type === 'vfx_beam' && e.kind === 'ora_rush')).toBe(true);

    // Punching obsidian block shatters it cleanly
    const obsState = createChessGame('chess_pvp', { whiteFaction: 'crossover', blackFaction: 'crossover' });
    const jObs = createUnitPiece({ id: 'w-j-obs', unitId: 'jotaro', team: 'white', pos: { row: 4, col: 4 } });
    obsState.pieces = [jObs, whiteKing, blackKing];
    obsState.obstacles = [{ id: 'obs-2', pos: { row: 3, col: 4 }, owner: 'black', turnsRemaining: 2 }];
    const afterObs = applyGameAction(obsState, {
      type: 'USE_ABILITY',
      pieceId: jObs.id,
      abilityId: 'ora_rush',
      target: { row: 3, col: 4 },
    });
    expect(afterObs.valid).toBe(true);
    expect(afterObs.state.obstacles).toHaveLength(0);

    // Star Platinum: The World freezes an enemy target in Chess
    const state2 = createChessGame('chess_pvp', { whiteFaction: 'crossover', blackFaction: 'crossover' });
    const j2 = createUnitPiece({ id: 'w-j2', unitId: 'jotaro', team: 'white', pos: { row: 4, col: 4 } });
    const target = createUnitPiece({ id: 'b-s', unitId: 'superman', team: 'black', pos: { row: 2, col: 4 } });
    state2.pieces = [j2, target, whiteKing, blackKing];

    const twAvail = getAbilityAvailability(state2, j2, 'star_platinum_the_world');
    expect(twAvail.canUse).toBe(true);
    const afterTw = applyGameAction(state2, {
      type: 'USE_ABILITY',
      pieceId: j2.id,
      abilityId: 'star_platinum_the_world',
      target: { row: 2, col: 4 },
    });
    expect(afterTw.valid).toBe(true);
    expect(afterTw.events.some((e) => e.type === 'vfx_burst' && e.kind === 'time_stop')).toBe(true);

    // In Boss Raid against Sans, The World within range strips 1 dodge charge!
    const sansRaid = createBossGame('sans', 777, 'crossover', 'nightmare');
    const raidJotaro = sansRaid.pieces.find((p) => p.unitId === 'jotaro')!;
    raidJotaro.pos = { row: Math.min(7, sansRaid.boss!.pos.row + 2), col: sansRaid.boss!.pos.col };
    const initialDodges = sansRaid.boss!.dodgeCharges;
    expect(initialDodges).toBe(6);
    const afterRaidTw = applyGameAction(sansRaid, {
      type: 'USE_ABILITY',
      pieceId: raidJotaro.id,
      abilityId: 'star_platinum_the_world',
      target: sansRaid.boss!.pos,
    });
    expect(afterRaidTw.valid).toBe(true);
    expect(afterRaidTw.state.boss!.dodgeCharges).toBe(initialDodges - 1);
  });

  it('scales redesigned Nightmare difficulty (185/210 HP, 60% Phase 2, 6 Sans dodges, dynamic briefings, separate stats)', () => {
    const normalTuning = getBossDifficultyTuning('normal');
    const nightmareTuning = getBossDifficultyTuning('nightmare');
    expect(normalTuning.eyeMaxHp).toBe(160);
    expect(normalTuning.wallMaxHp).toBe(190);
    expect(nightmareTuning.eyeMaxHp).toBe(185);
    expect(nightmareTuning.wallMaxHp).toBe(210);
    expect(nightmareTuning.phase2ThresholdRatio).toBe(0.6);
    expect(nightmareTuning.damageMultiplier).toBe(1.15);
    expect(nightmareTuning.sansDodges).toBe(6);
    expect(nightmareTuning.sansTripleBeamThreshold).toBe(3);

    // Dynamic contradiction-free briefings
    const sansBriefingNm = getBossPreviewInfo('sans', 'nightmare');
    expect(sansBriefingNm.hpLabel).toContain('6 Уворотов');
    expect(sansBriefingNm.phaseRuleBadge).toContain('3 луча с ≤3 уворотов');
    expect(sansBriefingNm.phaseRuleBadge).not.toContain('65%');
    expect(sansBriefingNm.mechanics.some((m) => m.includes('7-й удар'))).toBe(true);
    expect(sansBriefingNm.mechanics.some((m) => m.includes('Охота на Короля'))).toBe(true);
    expect(sansBriefingNm.mechanics.some((m) => m.includes('Карма (KR)'))).toBe(true);

    const eyeNormal = createBossGame('eye_of_cthulhu', 42, 'crossover', 'normal');
    const eyeNightmare = createBossGame('eye_of_cthulhu', 42, 'crossover', 'nightmare');
    expect(eyeNormal.boss!.maxHp).toBe(160);
    expect(eyeNightmare.boss!.maxHp).toBe(185);
    expect(eyeNightmare.bossDifficulty).toBe('nightmare');

    const wallNightmare = createBossGame('wall_of_flesh', 42, 'crossover', 'nightmare');
    expect(wallNightmare.boss!.maxHp).toBe(210);

    const sansNightmare = createBossGame('sans', 42, 'crossover', 'nightmare');
    expect(sansNightmare.boss!.maxDodgeCharges).toBe(6);

    // Separate Nightmare stats recording without breaking Normal stats
    const mem = new Map<string, string>();
    const storage = {
      getItem: (k: string) => mem.get(k) ?? null,
      setItem: (k: string, v: string) => {
        mem.set(k, v);
      },
    };
    const mgr = new PlayerStatsManager({ storage });
    mgr.recordMatchResult({
      mode: 'boss_raid',
      winner: 'white',
      bossId: 'eye_of_cthulhu',
      bossDifficulty: 'normal',
      turns: 11,
    });
    mgr.recordMatchResult({
      mode: 'boss_raid',
      winner: 'white',
      bossId: 'eye_of_cthulhu',
      bossDifficulty: 'nightmare',
      turns: 14,
    });
    const st = mgr.getStats();
    expect(st.bosses.eye_of_cthulhu.wins).toBe(2);
    expect(st.bosses.eye_of_cthulhu.nightmareWins).toBe(1);
    expect(st.bosses.eye_of_cthulhu.nightmareBestTurns).toBe(14);
    expect(createEmptyPlayerStats(new Date().toISOString()).bosses.sans.nightmareWins).toBe(0);
  });

  it('enforces Nightmare Eye mechanics: 2 Servants swarm, +12 HP Vampirism on passive round, and Phase 2 Cross-Dash', () => {
    const eyeRaid = createBossGame('eye_of_cthulhu', 101, 'crossover', 'nightmare');
    const boss = eyeRaid.boss!;
    // Wound Eye slightly without entering Phase 2, then end squad turn WITHOUT damaging Eye
    boss.hp = 150;
    boss.bossDamagedThisRound = false;
    boss.telegraphs = [];

    const afterPassiveRound = applyGameAction(eyeRaid, { type: 'END_TURN' });
    expect(afterPassiveRound.valid).toBe(true);
    // Vampirism healed +12 HP (150 -> 162)
    expect(afterPassiveRound.state.boss!.hp).toBe(162);
    expect(afterPassiveRound.events.some((e) => e.type === 'floating_text' && e.text.includes('ВАМПИРИЗМ'))).toBe(true);
    // Furious Swarm spawned 2 Servants in 1 turn!
    expect(afterPassiveRound.state.minions).toHaveLength(2);

    // If Eye IS damaged during the round, Vampirism does NOT trigger!
    const dmgEvents: import('../types').GameEvent[] = [];
    damageBoss(afterPassiveRound.state, 10, boss.pos, 'Тест', dmgEvents);
    expect(afterPassiveRound.state.boss!.hp).toBe(152);
    expect(afterPassiveRound.state.boss!.bossDamagedThisRound).toBe(true);
    afterPassiveRound.state.boss!.telegraphs = [];
    const afterActiveRound = applyGameAction(afterPassiveRound.state, { type: 'END_TURN' });
    expect(afterActiveRound.state.boss!.hp).toBe(152); // No vampirism heal!

    // Dropping Eye to <= 60% HP (<= 111) triggers Phase 2 + Cross-Dash (eye_dash + flanking eye_lunge)
    const p2Events: import('../types').GameEvent[] = [];
    damageBoss(afterActiveRound.state, 50, afterActiveRound.state.boss!.pos, 'Удар', p2Events);
    expect(afterActiveRound.state.boss!.phase).toBe(2);
    planNextBossTelegraphs(afterActiveRound.state);
    expect(afterActiveRound.state.boss!.telegraphs.some((t) => t.kind === 'eye_dash')).toBe(true);
    expect(afterActiveRound.state.boss!.telegraphs.some((t) => t.kind === 'eye_lunge')).toBe(true);
  });

  it('enforces Nightmare Wall of Flesh mechanics: every-turn advance in Phase 2 & impassable Scorched Lava', () => {
    const wallRaid = createBossGame('wall_of_flesh', 202, 'crossover', 'nightmare');
    const boss = wallRaid.boss!;
    // Set explicit empty laser cells on row 4 so we can verify Scorched Lava spawning & impassability
    const lavaTarget = { row: 4, col: 3 };
    boss.telegraphs = [
      {
        id: 't-laser',
        kind: 'wall_laser',
        cells: [lavaTarget, { row: 4, col: 4 }],
        damage: 25,
        label: 'Лазеры',
      },
    ];

    const afterLaser = applyGameAction(wallRaid, { type: 'END_TURN' });
    expect(afterLaser.valid).toBe(true);
    // Scorched lava persists for 1 full player turn (turnsRemaining === 1)
    const lavaZone = afterLaser.state.zones.find(
      (z) => z.kind === 'scorched_lava' && z.pos.row === lavaTarget.row && z.pos.col === lavaTarget.col
    );
    expect(lavaZone).toBeDefined();
    expect(lavaZone!.turnsRemaining).toBe(1);
    expect(isCellFree(afterLaser.state, lavaTarget)).toBe(false);

    // Hero adjacent to lava CANNOT step onto scorched_lava
    const queen = afterLaser.state.pieces.find((p) => p.type === 'queen')!;
    queen.pos = { row: 5, col: 3 };
    const queenMoves = getLegalMoves(afterLaser.state, queen);
    expect(queenMoves.some((m) => m.to.row === lavaTarget.row && m.to.col === lavaTarget.col)).toBe(false);

    // Dropping Wall to <= 60% HP (<= 126 HP) triggers Phase 2 with turnsUntilAdvance = 1 (every round!)
    const ev: import('../types').GameEvent[] = [];
    damageBoss(afterLaser.state, 90, { row: 0, col: 3 }, 'Удар', ev);
    expect(afterLaser.state.boss!.phase).toBe(2);
    expect(afterLaser.state.boss!.turnsUntilAdvance).toBe(1);

    // Plan telegraphs -> wall_advance is queued immediately, and after advancing turnsUntilAdvance stays 1!
    planNextBossTelegraphs(afterLaser.state);
    expect(afterLaser.state.boss!.telegraphs.some((t) => t.kind === 'wall_advance')).toBe(true);
    const startRow = afterLaser.state.boss!.pos.row;
    const afterAdvance = applyGameAction(afterLaser.state, { type: 'END_TURN' });
    expect(afterAdvance.state.boss!.pos.row).toBe(startRow + 1);
    expect(afterAdvance.state.boss!.turnsUntilAdvance).toBe(1);
  });

  it('enforces Nightmare Sans mechanics: 6 dodges, Hunter of the King targeting, and Karma (KR -6 HP) delayed damage', () => {
    const sansRaid = createBossGame('sans', 303, 'crossover', 'nightmare');
    const boss = sansRaid.boss!;
    const king = sansRaid.pieces.find((p) => p.type === 'king')!;

    // Hunter of the King: across several turns & king positions, at least 1 beam ALWAYS hits King's row or col!
    for (let turn = 0; turn < 4; turn++) {
      king.pos = { row: 7 - (turn % 2), col: 2 + turn };
      boss.turnCounter = turn;
      planNextBossTelegraphs(sansRaid);
      const targetsKing = boss.telegraphs.some(
        (t) =>
          t.kind === 'gaster_beam' &&
          ((t.axis === 'row' && t.lineIndex === king.pos.row) ||
            (t.axis === 'col' && t.lineIndex === king.pos.col))
      );
      expect(targetsKing).toBe(true);
    }

    // Triple beam activates at <= 3 dodges
    boss.dodgeCharges = 3;
    planNextBossTelegraphs(sansRaid);
    expect(boss.telegraphs.filter((t) => t.kind === 'gaster_beam')).toHaveLength(3);

    // Karma (KR): Gaster Blaster hit applies karmaDamage = 6; at start of NEXT squad turn hero takes -6 HP!
    const victim = sansRaid.pieces.find((p) => p.type === 'rook')!;
    victim.pos = { row: 5, col: 1 };
    victim.hp = 40;
    boss.telegraphs = [
      {
        id: 't-gb',
        kind: 'gaster_beam',
        cells: [{ row: 5, col: 1 }],
        damage: 29,
        label: 'Гастер-бластер',
        axis: 'row',
        lineIndex: 5,
      },
    ];
    const hitEvents: import('../types').GameEvent[] = [];
    executeBossTurn(sansRaid, hitEvents);
    expect(victim.hp).toBe(11); // 40 - 29
    expect(victim.karmaDamage).toBe(6);

    // Clear new telegraphs so only Karma ticks on next squad turn start -> 11 - 6 = 5 HP!
    sansRaid.boss!.telegraphs = [];
    const afterKarmaTick = applyGameAction(sansRaid, { type: 'END_TURN' });
    expect(afterKarmaTick.valid).toBe(true);
    const victimAfter = afterKarmaTick.state.pieces.find((p) => p.id === victim.id)!;
    expect(victimAfter.hp).toBe(5);
    expect(victimAfter.karmaDamage).toBe(0);
    expect(afterKarmaTick.events.some((e) => e.type === 'floating_text' && e.text === 'KR -6')).toBe(true);
  });

  it('includes 15th random event (Mewgenics Cat Mutation) granting shield + 8-dir pounce', () => {
    expect(ALL_RANDOM_EVENT_IDS).toHaveLength(15);
    expect(ALL_RANDOM_EVENT_IDS).toContain('cat_mutation');

    const state = createChessGame('chess_pvp', { whiteFaction: 'crossover', blackFaction: 'crossover' });
    const events: import('../types').GameEvent[] = [];
    triggerRandomEventById(state, 'cat_mutation', 'white', events);

    const mutated = state.pieces.find((p) => (p.catMutationTurns ?? 0) > 0);
    expect(mutated).toBeDefined();
    expect(mutated!.catShieldActive).toBe(true);
    expect(events.some((e) => e.type === 'vfx_burst' && e.kind === 'cat_mutation')).toBe(true);

    // Mutated pawn gains 8-directional adjacent moves (e.g. sideways/backwards)
    const testPawn = createUnitPiece({
      id: 'w-cat-pawn',
      unitId: 'david',
      team: 'white',
      pos: { row: 4, col: 4 },
    });
    testPawn.catMutationTurns = 2;
    testPawn.catShieldActive = true;
    state.pieces = [
      testPawn,
      createUnitPiece({ id: 'wk', unitId: 'myers', team: 'white', pos: { row: 7, col: 4 } }),
      createUnitPiece({ id: 'bk', unitId: 'myers', team: 'black', pos: { row: 0, col: 4 } }),
    ];
    const moves = getLegalMoves(state, testPawn);
    expect(moves.some((m) => m.to.row === 5 && m.to.col === 4)).toBe(true); // backward pounce
    expect(moves.some((m) => m.to.row === 4 && m.to.col === 3)).toBe(true); // sideways pounce
  });

  it('has 51 unique achievements (50 main + 1 secret Platinum) and enforces Constructor rules for old_school & david_goliath', () => {
    expect(ACHIEVEMENT_CATALOG).toHaveLength(51);
    expect(PLATINUM_ACHIEVEMENTS_TARGET).toBe(50);
    const uniqueIds = new Set(ACHIEVEMENT_CATALOG.map((a) => a.id));
    expect(uniqueIds.size).toBe(51);

    const baseWin = createChessGame('chess_ai', {
      whiteFaction: 'crossover',
      blackFaction: 'crossover',
      modifiers: {
        twoLives: true,
        madnessRules: true,
        corpsesEnabled: true,
        randomEvents: 'every_2',
      },
    });
    baseWin.winner = 'white';
    baseWin.turnNumber = 8;
    baseWin.matchStats.byTeam.white.abilitiesUsed = 0;
    baseWin.matchStats.byTeam.white.captures = 2;

    // Standard 8x8 chess_ai with 0 abilities -> unlocks old_school, blitzkrieg, absolute_chaos, surgical_strike
    const earnedStandard = evaluateMatchEndAchievements({
      state: baseWin,
      localTeam: 'white',
      isCustomSetup: false,
      initialAllyCount: 16,
      initialEnemyCount: 16,
      initialAllyDistinctFactions: 1,
      preVictoryAllyPiecesCount: 1,
      preVictoryAllyOnlyKing: true,
      preVictoryEnemyPiecesCount: 3,
      localKingSaved: true,
      playedInWinter: false,
      usedTheWorld: false,
      raidAlwaysSilent: false,
      hadDeepThought: true,
      nowDate: new Date(2026, 0, 1, 3, 15),
    });

    expect(earnedStandard).toContain('old_school');
    expect(earnedStandard).toContain('blitzkrieg');
    expect(earnedStandard).toContain('last_man_standing');
    expect(earnedStandard).toContain('absolute_chaos');
    expect(earnedStandard).toContain('surgical_strike');
    expect(earnedStandard).toContain('deep_thinker');
    expect(earnedStandard).toContain('night_watch');

    // Custom Constructor board -> MUST NOT unlock old_school, but CAN unlock david_goliath & mewgenics_breeder!
    const earnedCustom = evaluateMatchEndAchievements({
      state: baseWin,
      localTeam: 'white',
      isCustomSetup: true,
      initialAllyCount: 3,
      initialEnemyCount: 8,
      initialAllyDistinctFactions: 4,
      preVictoryAllyPiecesCount: 2,
      preVictoryAllyOnlyKing: false,
      preVictoryEnemyPiecesCount: 2,
      localKingSaved: false,
      playedInWinter: false,
      usedTheWorld: true,
      raidAlwaysSilent: false,
      hadDeepThought: false,
      nowDate: new Date(2026, 0, 1, 14, 0),
    });

    expect(earnedCustom).not.toContain('old_school');
    expect(earnedCustom).toContain('david_goliath');
    expect(earnedCustom).toContain('mewgenics_breeder');
    expect(earnedCustom).toContain('yare_yare');

    // Nightmare Boss Raid victory with 0 losses, silent, king <= 5 HP
    const raidWin = createBossGame('eye_of_cthulhu', 100, 'crossover', 'nightmare');
    raidWin.winner = 'white';
    const raidKing = raidWin.pieces.find((p) => p.type === 'king')!;
    raidKing.hp = 4;
    const earnedRaid = evaluateMatchEndAchievements({
      state: raidWin,
      localTeam: 'white',
      isCustomSetup: false,
      initialAllyCount: 7,
      initialEnemyCount: 0,
      initialAllyDistinctFactions: 1,
      preVictoryAllyPiecesCount: 7,
      preVictoryAllyOnlyKing: false,
      preVictoryEnemyPiecesCount: 0,
      localKingSaved: false,
      playedInWinter: false,
      usedTheWorld: false,
      raidAlwaysSilent: true,
      hadDeepThought: false,
    });
    expect(earnedRaid).toContain('nightmare_first');
    expect(earnedRaid).toContain('perfect_raid');
    expect(earnedRaid).toContain('thin_ice_boss');
    expect(earnedRaid).toContain('silent_maniac');
  });
});

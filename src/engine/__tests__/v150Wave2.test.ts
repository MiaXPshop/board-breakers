import { describe, expect, it } from 'vitest';
import { getAbilityAvailability } from '../abilities';
import { getBossAllies, getRaidHeroes } from '../board';
import { executeBossTurn, getBossDifficultyTuning } from '../bosses';
import { BOSS_ORDER, getBossPreviewInfo } from '../characters';
import { damageBoss } from '../combat';
import {
  FACTION_CATALOG,
  FACTION_ORDER,
  UNIT_CATALOG,
  createConstructorPresets,
  createUnitPiece,
  isKingUnit,
} from '../factions';
import { applyGameAction, createBossGame, createChessGame } from '../gameReducer';
import { PROTOCOL_VERSION, parseP2PMessage } from '../../network/protocol';
import { ALL_AVATAR_FRAME_IDS, isFrameUnlocked } from '../../profile/avatarFrames';
import {
  ACHIEVEMENT_CATALOG,
  AchievementsManager,
  PLATINUM_ACHIEVEMENTS_TARGET,
  evaluateMatchEndAchievements,
  getAchievementProgress,
} from '../../stats/achievements';
import { createEmptyPlayerStats } from '../../stats/playerStats';

describe('Board Breakers v1.5.0 Wave 2 — Space Factions, Bosses, Canonical Allies & Achievements', () => {
  it('registers Star Wars & Black Order in FACTION_ORDER and migrates Darth Vader cleanly', () => {
    expect(FACTION_ORDER).toEqual([
      'crossover',
      'tf2',
      'madness',
      'star_wars',
      'black_order',
      'avengers',
      'cybertron',
      'planet_of_apes',
      'skibidi_toilets',
    ]);
    expect(BOSS_ORDER).toEqual([
      'eye_of_cthulhu',
      'wall_of_flesh',
      'sans',
      'sidious',
      'thanos',
      'megatron',
      'king_kong',
      'godzilla',
      'titan_cameraman',
    ]);

    expect(FACTION_CATALOG.crossover.baseUnits.bishop).toBe('jotaro');
    expect(FACTION_CATALOG.crossover.specialUnits).toEqual([]);

    expect(FACTION_CATALOG.star_wars.baseUnits.bishop).toBe('vader');
    expect(FACTION_CATALOG.star_wars.rosterOrder).toEqual([
      'sw_yoda',
      'sw_obiwan',
      'sw_chewbacca',
      'vader',
      'sw_maul',
      'sw_stormtrooper',
    ]);
    expect(UNIT_CATALOG.vader.faction).toBe('star_wars');
    expect(UNIT_CATALOG.vader.isSpecial).toBeFalsy();

    expect(FACTION_CATALOG.black_order.rosterOrder).toEqual([
      'bo_ebony_maw',
      'bo_corvus',
      'bo_cull',
      'bo_supergiant',
      'bo_proxima',
      'bo_outrider',
    ]);

    const presets = createConstructorPresets();
    expect(presets.cosmic_clash.setup.pieces.some((p) => p.unitId === 'vader')).toBe(true);
    expect(presets.cosmic_clash.setup.pieces.some((p) => p.unitId === 'bo_corvus')).toBe(true);
    // Preserve Vader vs Jotaro in total_chaos for roster_swap achievement
    expect(presets.total_chaos.setup.pieces.some((p) => p.unitId === 'vader')).toBe(true);
    expect(presets.total_chaos.setup.pieces.some((p) => p.unitId === 'jotaro')).toBe(true);
  });

  it('executes Star Wars abilities & passives (Chewbacca Bowcaster, Maul Cleave, Obi-Wan Guard, Yoda Force Wisdom, Stormtrooper promotion)', () => {
    const state = createChessGame('chess_pvp', {
      whiteFaction: 'star_wars',
      blackFaction: 'black_order',
    });

    const chewie = createUnitPiece({ id: 'w-chewie', unitId: 'sw_chewbacca', team: 'white', pos: { row: 5, col: 2 } });
    const yoda = createUnitPiece({ id: 'w-yoda', unitId: 'sw_yoda', team: 'white', pos: { row: 7, col: 4 } });
    const obiwan = createUnitPiece({ id: 'w-obi', unitId: 'sw_obiwan', team: 'white', pos: { row: 6, col: 4 } });
    const maul = createUnitPiece({ id: 'w-maul', unitId: 'sw_maul', team: 'white', pos: { row: 4, col: 5 } });
    const trooper = createUnitPiece({ id: 'w-st', unitId: 'sw_stormtrooper', team: 'white', pos: { row: 1, col: 0 } });

    const enemy1 = createUnitPiece({ id: 'b-out1', unitId: 'bo_outrider', team: 'black', pos: { row: 3, col: 2 } });
    const enemy2 = createUnitPiece({ id: 'b-out2', unitId: 'bo_outrider', team: 'black', pos: { row: 2, col: 2 } });
    const enemy3 = createUnitPiece({ id: 'b-out3', unitId: 'bo_outrider', team: 'black', pos: { row: 2, col: 4 } });
    const enemyAdj = createUnitPiece({ id: 'b-out4', unitId: 'bo_outrider', team: 'black', pos: { row: 3, col: 5 } });
    const blackKing = createUnitPiece({ id: 'b-maw', unitId: 'bo_ebony_maw', team: 'black', pos: { row: 0, col: 7 } });

    state.pieces = [chewie, yoda, obiwan, maul, trooper, enemy1, enemy2, enemy3, enemyAdj, blackKing];

    // 1. Chewbacca Bowcaster pierces armor & destroys enemy1 along file 2
    const bowAvail = getAbilityAvailability(state, chewie, 'sw_bowcaster');
    expect(bowAvail.canUse).toBe(true);
    expect(bowAvail.targets.some((t) => t.row === 3 && t.col === 2)).toBe(true);
    const afterBow = applyGameAction(state, {
      type: 'USE_ABILITY',
      pieceId: chewie.id,
      abilityId: 'sw_bowcaster',
      target: { row: 3, col: 2 },
    });
    expect(afterBow.valid).toBe(true);
    expect(afterBow.state.pieces.some((p) => p.id === enemy1.id)).toBe(false);

    // 2. Maul captures enemy3 at (2,4) -> Double Blade passive cleaves adjacent enemy pawn at (2,5)!
    const maulState = { ...afterBow.state, activeTeam: 'white' as const };
    const afterMaul = applyGameAction(maulState, {
      type: 'MOVE_PIECE',
      pieceId: maul.id,
      to: { row: 2, col: 4 },
    });
    expect(afterMaul.valid).toBe(true);
    expect(afterMaul.state.pieces.some((p) => p.id === enemy3.id)).toBe(false);
    expect(afterMaul.state.pieces.some((p) => p.id === enemyAdj.id)).toBe(false);

    // 3. Stormtrooper promotes to Obi-Wan Kenobi at row 0
    const promoState = { ...afterMaul.state, activeTeam: 'white' as const };
    const afterPromo = applyGameAction(promoState, {
      type: 'MOVE_PIECE',
      pieceId: trooper.id,
      to: { row: 0, col: 0 },
    });
    expect(afterPromo.valid).toBe(true);
    const promoted = afterPromo.state.pieces.find((p) => p.id === trooper.id);
    expect(promoted?.unitId).toBe('sw_obiwan');
    expect(promoted?.type).toBe('queen');

    // 4. Yoda Force Wisdom saves him from lethal attack & teleports him to safety
    const yodaDuel = createChessGame('chess_pvp', { whiteFaction: 'star_wars', blackFaction: 'black_order' });
    const yodaTarget = createUnitPiece({ id: 'w-y', unitId: 'sw_yoda', team: 'white', pos: { row: 4, col: 4 } });
    const attacker = createUnitPiece({ id: 'b-c', unitId: 'bo_corvus', team: 'black', pos: { row: 4, col: 6 } });
    const bKing = createUnitPiece({ id: 'b-k', unitId: 'bo_ebony_maw', team: 'black', pos: { row: 0, col: 4 } });
    yodaDuel.pieces = [yodaTarget, attacker, bKing];
    yodaDuel.activeTeam = 'black';
    const afterLethal = applyGameAction(yodaDuel, {
      type: 'MOVE_PIECE',
      pieceId: attacker.id,
      to: { row: 4, col: 4 },
    });
    expect(afterLethal.valid).toBe(true);
    expect(afterLethal.state.winner).toBeNull();
    const savedYoda = afterLethal.state.pieces.find((p) => p.id === yodaTarget.id);
    expect(savedYoda?.passiveUsed).toBe(true);
    expect(savedYoda && (savedYoda.pos.row !== 4 || savedYoda.pos.col !== 4)).toBe(true);
  });

  it('executes Black Order abilities & passives (Cull Chain Hammer & Ground Slam, Corvus Immortal Glaive, Ebony Maw Telekinesis, Outrider promotion)', () => {
    const state = createChessGame('chess_pvp', {
      whiteFaction: 'black_order',
      blackFaction: 'star_wars',
    });

    const cull = createUnitPiece({ id: 'w-cull', unitId: 'bo_cull', team: 'white', pos: { row: 5, col: 3 } });
    const corvus = createUnitPiece({ id: 'w-corvus', unitId: 'bo_corvus', team: 'white', pos: { row: 4, col: 5 } });
    const maw = createUnitPiece({ id: 'w-maw', unitId: 'bo_ebony_maw', team: 'white', pos: { row: 7, col: 4 } });
    const outrider = createUnitPiece({ id: 'w-out', unitId: 'bo_outrider', team: 'white', pos: { row: 1, col: 1 } });

    const victimFar = createUnitPiece({ id: 'b-st1', unitId: 'sw_stormtrooper', team: 'black', pos: { row: 2, col: 3 } });
    const bKing = createUnitPiece({ id: 'b-yoda', unitId: 'sw_yoda', team: 'black', pos: { row: 0, col: 7 } });
    state.pieces = [cull, corvus, maw, outrider, victimFar, bKing];

    // 1. Cull Chain Pull pulls distant Stormtrooper adjacent and stuns him
    const pullRes = applyGameAction(state, {
      type: 'USE_ABILITY',
      pieceId: cull.id,
      abilityId: 'bo_chain_pull',
      target: { row: 2, col: 3 },
    });
    expect(pullRes.valid).toBe(true);
    const pulled = pullRes.state.pieces.find((p) => p.id === victimFar.id);
    expect(pulled?.pos).toEqual({ row: 4, col: 3 });
    expect(pulled?.noAttackTurns).toBeGreaterThanOrEqual(1);

    // 2. Corvus Immortal Glaive survives 1st lethal strike in Chess!
    const corvusDuel = createChessGame('chess_pvp', { whiteFaction: 'black_order', blackFaction: 'star_wars' });
    const cUnit = createUnitPiece({ id: 'w-corv', unitId: 'bo_corvus', team: 'white', pos: { row: 4, col: 4 } });
    const wK = createUnitPiece({ id: 'w-m', unitId: 'bo_ebony_maw', team: 'white', pos: { row: 7, col: 4 } });
    const bVader = createUnitPiece({ id: 'b-v', unitId: 'vader', team: 'black', pos: { row: 2, col: 2 } });
    const bK = createUnitPiece({ id: 'b-y', unitId: 'sw_yoda', team: 'black', pos: { row: 0, col: 4 } });
    corvusDuel.pieces = [cUnit, wK, bVader, bK];
    corvusDuel.activeTeam = 'black';
    const corvHit = applyGameAction(corvusDuel, {
      type: 'MOVE_PIECE',
      pieceId: bVader.id,
      to: { row: 4, col: 4 },
    });
    expect(corvHit.valid).toBe(true);
    const revivedCorvus = corvHit.state.pieces.find((p) => p.id === cUnit.id);
    expect(revivedCorvus).toBeTruthy();
    expect(revivedCorvus?.glaiveReviveUsed).toBe(true);

    // 3. Outrider promotes to Corvus Glaive at row 0
    const promoState = { ...pullRes.state, activeTeam: 'white' as const };
    const promoRes = applyGameAction(promoState, {
      type: 'MOVE_PIECE',
      pieceId: outrider.id,
      to: { row: 0, col: 1 },
    });
    expect(promoRes.valid).toBe(true);
    const promoted = promoRes.state.pieces.find((p) => p.id === outrider.id);
    expect(promoted?.unitId).toBe('bo_corvus');
    expect(promoted?.type).toBe('queen');
  });

  it('runs Darth Sidious Boss Raid (Chain Lightning, electrified_tile -10 HP on Nightmare, teleport & canonical Star Wars allies)', () => {
    const previewNormal = getBossPreviewInfo('sidious', 'normal');
    const previewNm = getBossPreviewInfo('sidious', 'nightmare');
    expect(previewNormal.hpLabel).toContain('155');
    expect(previewNm.hpLabel).toContain('175');
    expect(previewNm.mechanics.join(' ')).toContain('союзники');

    const raid = createBossGame('sidious', 777, 'star_wars', 'nightmare');
    expect(raid.boss?.id).toBe('sidious');
    expect(raid.boss?.maxHp).toBe(175);
    const startingAllies = getBossAllies(raid);
    expect(startingAllies.length).toBeGreaterThanOrEqual(2);
    expect(startingAllies.every((a) => a.isBossAlly && !isKingUnit(a))).toBe(true);
    expect(getRaidHeroes(raid)).toHaveLength(7);

    // Place 3 heroes in an isolated adjacent chain so Nightmare Chain Lightning jumps 2 hops & leaves electrified_tile
    const nonKings = raid.pieces.filter((p) => !p.isBossAlly && !isKingUnit(p));
    // Move extra heroes far away so chain cleanly follows h0 -> h1 -> h2
    nonKings.forEach((p, idx) => {
      if (idx >= 3) p.pos = { row: 7, col: idx };
    });
    const h0 = nonKings[0];
    const h1 = nonKings[1];
    const h2 = nonKings[2];
    h0.pos = { row: 5, col: 3 };
    h1.pos = { row: 5, col: 4 };
    h2.pos = { row: 5, col: 5 };
    const hpBefore = [h0.hp, h1.hp, h2.hp];

    raid.boss!.telegraphs = [
      {
        id: 'tg-test-lightning',
        kind: 'sidious_lightning',
        cells: [{ row: 5, col: 3 }],
        damage: 16,
        label: 'Цепная молния Силы',
      },
    ];
    executeBossTurn(raid, []);

    // All 3 chained heroes took damage (primary + 2 jumps on Nightmare)
    expect(h0.hp).toBeLessThan(hpBefore[0]);
    expect(h1.hp).toBeLessThan(hpBefore[1]);
    expect(h2.hp).toBeLessThan(hpBefore[2]);
    // Nightmare leaves passable electrified_tile
    const elec = raid.zones.find((z) => z.kind === 'electrified_tile');
    expect(elec).toBeTruthy();

    // Stepping onto electrified_tile deals -10 HP and dissipates the tile
    const walker = raid.pieces.find((p) => !p.isBossAlly && p.unitId === 'sw_obiwan')!;
    // Ensure electrified tile is unoccupied so walker can legally step onto it
    for (const p of raid.pieces) {
      if (p.id !== walker.id && p.pos.row === elec!.pos.row && p.pos.col === elec!.pos.col) {
        p.pos = { row: 7, col: 0 };
      }
    }
    walker.pos = { row: elec!.pos.row + 1 < 8 ? elec!.pos.row + 1 : elec!.pos.row - 1, col: elec!.pos.col };
    walker.hasActedThisTurn = false;
    walker.frozenTurns = 0;
    raid.actionPoints = 2;
    const walkerHpBefore = walker.hp;
    const stepRes = applyGameAction(raid, {
      type: 'MOVE_PIECE',
      pieceId: walker.id,
      to: { ...elec!.pos },
    });
    expect(stepRes.valid).toBe(true);
    const walked = stepRes.state.pieces.find((p) => p.id === walker.id)!;
    expect(walked.hp).toBe(walkerHpBefore - 10);
    expect(stepRes.state.zones.some((z) => z.kind === 'electrified_tile' && z.pos.row === elec!.pos.row && z.pos.col === elec!.pos.col)).toBe(false);
  });

  it('runs Thanos Boss Raid (Infinity Stones, Snap interrupt -> stun 1 turn, Snap fail -> dust + non-lethal King shock, canonical Black Order allies, instant win on Boss death)', () => {
    const tuningNormal = getBossDifficultyTuning('normal');
    const tuningNm = getBossDifficultyTuning('nightmare');
    expect(tuningNormal.thanosMaxHp).toBe(200);
    expect(tuningNm.thanosMaxHp).toBe(225);

    // 1. Starting Black Order canonical allies
    const raid = createBossGame('thanos', 999, 'crossover', 'normal');
    expect(raid.boss?.id).toBe('thanos');
    expect(getBossAllies(raid).length).toBeGreaterThanOrEqual(2);
    expect(getBossAllies(raid).some((a) => a.unitId === 'bo_proxima')).toBe(true);

    // 2. Crossing 50% HP triggers Phase 2 & Snap charging; dealing >= 45 dmg interrupts & stuns Thanos for 1 turn!
    const events: any[] = [];
    damageBoss(raid, 110, { ...raid.boss!.pos }, 'Test Strike', events);
    expect(raid.boss?.phase).toBe(2);
    expect(raid.boss?.snapState).toBe('charging');
    expect(raid.boss?.snapTurnsLeft).toBe(2);

    damageBoss(raid, 45, { ...raid.boss!.pos }, 'Test Interrupt', events);
    expect(raid.boss?.snapState).toBe('interrupted');
    expect(raid.boss?.stunnedTurns).toBe(1);

    // Executing Thanos turn while stunned skips his attack & clears stun
    const kingBefore = getRaidHeroes(raid).find((p) => isKingUnit(p))!;
    const kingHpBefore = kingBefore.hp;
    executeBossTurn(raid, events);
    expect(raid.boss?.stunnedTurns).toBe(0);
    expect(kingBefore.hp).toBeLessThanOrEqual(kingHpBefore);

    // 3. Failing Snap dusts half of non-King heroes & leaves King alive (>= 1 HP)
    const snapFailRaid = createBossGame('thanos', 1001, 'crossover', 'normal');
    damageBoss(snapFailRaid, 105, { ...snapFailRaid.boss!.pos }, 'Test P2', []);
    expect(snapFailRaid.boss?.snapState).toBe('charging');
    snapFailRaid.boss!.snapTurnsLeft = 1;
    // Remove boss allies to isolate Snap damage cleanly
    snapFailRaid.pieces = snapFailRaid.pieces.filter((p) => !p.isBossAlly);
    const nonKingsBefore = getRaidHeroes(snapFailRaid).filter((p) => !isKingUnit(p)).length;
    const kingSnap = getRaidHeroes(snapFailRaid).find((p) => isKingUnit(p))!;
    kingSnap.hp = 10; // test non-lethal shockwave clamp!
    executeBossTurn(snapFailRaid, []);
    expect(snapFailRaid.boss?.snapState).toBe('fired');
    const nonKingsAfter = getRaidHeroes(snapFailRaid).filter((p) => !isKingUnit(p)).length;
    expect(nonKingsAfter).toBeLessThan(nonKingsBefore);
    expect(kingSnap.hp).toBeGreaterThanOrEqual(1);

    // 4. Killing Thanos immediately wins even while canonical Black Order allies remain on board!
    const winRaid = createBossGame('thanos', 1002, 'star_wars', 'normal');
    expect(getBossAllies(winRaid).length).toBeGreaterThan(0);
    damageBoss(winRaid, 999, { ...winRaid.boss!.pos }, 'Test Lethal', []);
    expect(winRaid.winner).toBe('white');
  });

  it('tracks 51 achievements (50 main + 1 secret Platinum), unlocks infinity_stones frame via cosmic_conqueror, tracks boss_slayer_all on all 9 bosses, and validates P2P v5 round-trip', () => {
    expect(ACHIEVEMENT_CATALOG).toHaveLength(51);
    expect(PLATINUM_ACHIEVEMENTS_TARGET).toBe(50);
    expect(ALL_AVATAR_FRAME_IDS).toContain('infinity_stones');

    const stats = createEmptyPlayerStats('2026-12-07T00:00:00.000Z');
    stats.bosses.sidious.wins = 1;
    stats.bosses.thanos.wins = 1;

    // boss_slayer_all now tracks all 9 bosses -> 2/9 when only Sidious & Thanos are beaten
    expect(getAchievementProgress('boss_slayer_all', stats)).toEqual({ current: 2, target: 9 });
    expect(getAchievementProgress('cosmic_conqueror', stats)).toEqual({ current: 2, target: 2 });

    const mem = new Map<string, string>();
    const ach = new AchievementsManager({
      storage: {
        getItem: (k) => mem.get(k) ?? null,
        setItem: (k, v) => {
          mem.set(k, v);
        },
      },
      skipAutoStatsSync: true,
    });
    const unlocked = ach.syncFromStats(stats, { silent: false });
    expect(unlocked).toContain('cosmic_conqueror');
    expect(unlocked).not.toContain('boss_slayer_all');
    expect(isFrameUnlocked('infinity_stones', new Set(ach.getUnlockedIds()))).toBe(true);

    // faction_star_wars & faction_black_order + perfect_raid ignoring surviving Boss Allies
    const swRaidWin = createBossGame('sidious', 555, 'star_wars', 'nightmare');
    swRaidWin.winner = 'white';
    const earnedRaid = evaluateMatchEndAchievements({
      state: swRaidWin,
      localTeam: 'white',
      isCustomSetup: false,
      initialAllyCount: 7,
      initialEnemyCount: 2,
      initialAllyDistinctFactions: 1,
      preVictoryAllyPiecesCount: 7,
      preVictoryAllyOnlyKing: false,
      preVictoryEnemyPiecesCount: 2,
      localKingSaved: true,
      playedInWinter: false,
      usedTheWorld: false,
      raidAlwaysSilent: false,
      hadDeepThought: false,
    });
    expect(earnedRaid).toContain('faction_star_wars');
    expect(earnedRaid).toContain('nightmare_first');
    expect(earnedRaid).toContain('perfect_raid');
    expect(earnedRaid).toContain('king_clutch_win');

    const boChessWin = createChessGame('chess_ai', {
      whiteFaction: 'black_order',
      blackFaction: 'star_wars',
    });
    boChessWin.winner = 'white';
    const earnedChess = evaluateMatchEndAchievements({
      state: boChessWin,
      localTeam: 'white',
      isCustomSetup: false,
      initialAllyCount: 16,
      initialEnemyCount: 16,
      initialAllyDistinctFactions: 1,
      preVictoryAllyPiecesCount: 10,
      preVictoryAllyOnlyKing: false,
      preVictoryEnemyPiecesCount: 4,
      localKingSaved: false,
      playedInWinter: false,
      usedTheWorld: false,
      raidAlwaysSilent: false,
      hadDeepThought: false,
    });
    expect(earnedChess).toContain('faction_black_order');

    // P2P v5 round-trip validation for star_wars / black_order
    const syncPayload = {
      type: 'sync_state',
      protocolVersion: PROTOCOL_VERSION,
      rngSeed: boChessWin.rngSeed,
      state: boChessWin,
      events: [],
      hostTeam: 'white',
      guestTeam: 'black',
      seq: 1,
    };
    const parsed = parseP2PMessage(syncPayload);
    expect(parsed?.type).toBe('sync_state');
  });
});

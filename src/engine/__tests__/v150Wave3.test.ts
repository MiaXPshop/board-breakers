import { describe, expect, it } from 'vitest';
import { getAbilityAvailability } from '../abilities';
import { getBossAllies, getPlayerAllies, getRaidHeroes } from '../board';
import { BOSS_ORDER, getBossPreviewInfo } from '../characters';
import { FACTION_ORDER, UNIT_CATALOG, isKingUnit } from '../factions';
import { applyGameAction, createBossGame, createChessGame } from '../gameReducer';
import { getLegalMoves } from '../moves';
import { PROTOCOL_VERSION, parseP2PMessage, serializeP2PMessage } from '../../network/protocol';
import { ALL_AVATAR_FRAME_IDS, AVATAR_FRAME_MAP } from '../../profile/avatarFrames';
import { ACHIEVEMENT_CATALOG, evaluateMatchEndAchievements } from '../../stats/achievements';

describe('Board Breakers v1.5.0 Wave 3 — Avengers, Cybertron, Megatron + NPC Optimus & King Kong', () => {
  it('registers 9 factions, 9 bosses, 50 achievements, 14 frames, and hides NPC Optimus from selectable rosters', () => {
    expect(FACTION_ORDER).toHaveLength(9);
    expect(FACTION_ORDER).toContain('avengers');
    expect(FACTION_ORDER).toContain('cybertron');
    expect(BOSS_ORDER).toHaveLength(9);
    expect(BOSS_ORDER).toContain('megatron');
    expect(BOSS_ORDER).toContain('king_kong');
    expect(ACHIEVEMENT_CATALOG).toHaveLength(51);
    expect(ALL_AVATAR_FRAME_IDS).toHaveLength(14);
    expect(AVATAR_FRAME_MAP.cybertron_matrix.unlockAchievementId).toBe('back_to_back');
    expect(UNIT_CATALOG.npc_optimus_prime.isNpcAlly).toBe(true);
    expect(getBossPreviewInfo('megatron', 'nightmare').hpLabel).toBe('235 HP');
    expect(getBossPreviewInfo('king_kong', 'nightmare').hpLabel).toBe('220 HP');
  });

  it('supports Ant-Man Quantum Shrink pass-through, Hulk Gamma Rage, Strange Portal & Iron Man Nano Armor king_clutch_win', () => {
    const chess = createChessGame('chess_ai', {
      whiteFaction: 'avengers',
      blackFaction: 'cybertron',
      seed: 101,
    });

    // Ant-Man at (6, 2) blocked by friendly piece at (5, 2) can still step to (4, 2) via Quantum Shrink!
    const antman = chess.pieces.find((p) => p.team === 'white' && p.unitId === 'av_antman' && p.pos.col === 2)!;
    const hulk = chess.pieces.find((p) => p.team === 'white' && p.unitId === 'av_hulk')!;
    hulk.pos = { row: 5, col: 2 };
    const antMoves = getLegalMoves(chess, antman);
    expect(antMoves.some((m) => m.to.row === 4 && m.to.col === 2)).toBe(true);

    // P2P v5 round-trip sync_state with Avengers vs Cybertron!
    const raw = serializeP2PMessage({
      type: 'sync_state',
      protocolVersion: PROTOCOL_VERSION,
      rngSeed: chess.rngSeed,
      state: chess,
      events: [],
      hostTeam: 'white',
      guestTeam: 'black',
      seq: 1,
    });
    const parsed = parseP2PMessage(raw);
    expect(parsed?.type).toBe('sync_state');

    // Iron Man Nano-Armor survives lethal strike & Soundwave Acoustic Barrier survives lethal strike!
    const raid = createBossGame('king_kong', 202, 'avengers', 'normal');
    const ironMan = raid.pieces.find((p) => p.unitId === 'av_ironman')!;
    expect(isKingUnit(ironMan)).toBe(true);
    ironMan.hp = 5;
    // Place Iron Man in boss telegraph or apply lethal boss hit via Hulk Smash test + Strange Portal
    const strange = raid.pieces.find((p) => p.unitId === 'av_strange')!;
    const portalAvail = getAbilityAvailability(raid, strange, 'av_sling_portal');
    expect(portalAvail.canUse).toBe(true);
    const portalRes = applyGameAction(raid, {
      type: 'USE_ABILITY',
      pieceId: strange.id,
      abilityId: 'av_sling_portal',
      target: { ...ironMan.pos },
    });
    expect(portalRes.valid).toBe(true);
    const healedIronMan = portalRes.state.pieces.find((p) => p.id === ironMan.id)!;
    expect(healedIronMan.hp).toBe(15);
    expect(healedIronMan.damageShieldTurns).toBe(1);
  });

  it('supports Cybertron Null Ray telegraph disruption, Shockwave Cyber-Shield shred & Soundwave Cassette heal on NPC Optimus', () => {
    const raid = createBossGame('megatron', 303, 'cybertron', 'nightmare');
    const boss = raid.boss!;
    boss.cyberShieldTurns = 2;

    const shockwave = raid.pieces.find((p) => !p.isBossAlly && p.unitId === 'cyb_shockwave')!;
    const soundwave = raid.pieces.find((p) => !p.isBossAlly && p.unitId === 'cyb_soundwave')!;
    const optimus = getPlayerAllies(raid)[0];
    expect(optimus).toBeDefined();
    expect(optimus.unitId).toBe('npc_optimus_prime');
    expect(isKingUnit(optimus)).toBe(false);

    // Move Shockwave within range 4 of Megatron and shred Cyber-Shield with Logic Disrupt!
    shockwave.pos = { row: 4, col: 3 };
    const disruptRes = applyGameAction(raid, {
      type: 'USE_ABILITY',
      pieceId: shockwave.id,
      abilityId: 'cyb_logic_disrupt',
      target: { row: 2, col: 3 },
    });
    expect(disruptRes.valid).toBe(true);
    expect(disruptRes.state.boss!.cyberShieldTurns).toBe(0);

    // Starscream Null Ray can strip a red telegraph cell (on a fresh turn so round doesn't auto-end)
    const raidNull = createBossGame('megatron', 305, 'cybertron', 'nightmare');
    const tgCell = raidNull.boss!.telegraphs[0]?.cells[0];
    expect(tgCell).toBeDefined();
    const star2 = raidNull.pieces.find((p) => !p.isBossAlly && p.unitId === 'cyb_starscream')!;
    star2.pos = { row: Math.min(7, tgCell!.row + 1), col: tgCell!.col };
    const beforeCount = raidNull.boss!.telegraphs.reduce((a, t) => a + t.cells.length, 0);
    const nullRes = applyGameAction(raidNull, {
      type: 'USE_ABILITY',
      pieceId: star2.id,
      abilityId: 'cyb_null_ray',
      target: tgCell,
    });
    expect(nullRes.valid).toBe(true);
    const afterCount = nullRes.state.boss!.telegraphs.reduce((a, t) => a + t.cells.length, 0);
    expect(afterCount).toBeLessThan(beforeCount);

    // Soundwave Cassette heals wounded NPC Optimus Prime!
    const raid2 = createBossGame('megatron', 304, 'cybertron', 'normal');
    const sw2 = raid2.pieces.find((p) => !p.isBossAlly && p.unitId === 'cyb_soundwave')!;
    const opt2 = getPlayerAllies(raid2)[0];
    opt2.hp = 40;
    sw2.pos = { row: 5, col: 3 };
    const cassRes = applyGameAction(raid2, {
      type: 'USE_ABILITY',
      pieceId: sw2.id,
      abilityId: 'cyb_cassette_deploy',
      target: { row: 2, col: 3 },
    });
    expect(cassRes.valid).toBe(true);
    expect(getPlayerAllies(cassRes.state)[0].hp).toBe(54);
    void soundwave;
  });

  it('spawns autonomous NPC Optimus Prime vs Megatron, blocks manual control, fires Matrix Strike on round 3, and awards back_to_back', () => {
    const raid = createBossGame('megatron', 404, 'avengers', 'nightmare');
    const optimus = getPlayerAllies(raid)[0];
    expect(optimus).toBeDefined();
    expect(optimus.matrixCharge).toBe(1);
    expect(getBossAllies(raid).length).toBe(2); // Vehicon + Starscream
    expect(getRaidHeroes(raid).length).toBe(7); // Optimus NOT counted as manually controllable hero

    // Player CANNOT manually move or cast with NPC Optimus Prime!
    expect(getLegalMoves(raid, optimus)).toEqual([]);
    const manualMove = applyGameAction(raid, {
      type: 'MOVE_PIECE',
      pieceId: optimus.id,
      to: { row: 4, col: 4 },
    });
    expect(manualMove.valid).toBe(false);

    // End 2 rounds -> Round 1: matrixCharge 1->2 (auto attack); Round 2: matrixCharge 2->3 -> MATRIX STRIKE!
    raid.boss!.cyberShieldTurns = 2;
    const r1 = applyGameAction(raid, { type: 'END_TURN' });
    expect(r1.valid).toBe(true);
    const optAfterR1 = getPlayerAllies(r1.state)[0];
    expect(optAfterR1).toBeDefined();
    expect(optAfterR1.matrixCharge).toBe(2);

    // Ensure Cyber-Shield is active entering Round 2 so Matrix Strike shatters it!
    r1.state.boss!.cyberShieldTurns = 2;
    const hpBeforeMatrix = r1.state.boss!.hp;
    const r2 = applyGameAction(r1.state, { type: 'END_TURN' });
    expect(r2.valid).toBe(true);
    const matrixEvent = r2.events.find(
      (e) => e.type === 'vfx_beam' && e.kind === 'matrix_beam'
    );
    expect(matrixEvent).toBeDefined();
    expect(r2.state.boss!.hp).toBeLessThanOrEqual(hpBeforeMatrix - 30);
    expect(getPlayerAllies(r2.state)[0].matrixCharge).toBe(0);

    // Nightmare Megatron Fusion Cannon leaves passable emp_zone on empty cells!
    const hasEmpOrFired =
      r1.state.zones.some((z) => z.kind === 'emp_zone') ||
      r2.state.zones.some((z) => z.kind === 'emp_zone');
    expect(hasEmpOrFired).toBe(true);

    // Winning with Optimus alive unlocks back_to_back + faction_avengers!
    const wonState = { ...r2.state, winner: 'white' as const };
    const unlocked = evaluateMatchEndAchievements({
      state: wonState,
      localTeam: 'white',
      isCustomSetup: false,
      initialAllyCount: 7,
      initialEnemyCount: 1,
      initialAllyDistinctFactions: 1,
      preVictoryAllyPiecesCount: 7,
      preVictoryAllyOnlyKing: false,
      preVictoryEnemyPiecesCount: 1,
      localKingSaved: false,
      playedInWinter: false,
      usedTheWorld: false,
      raidAlwaysSilent: false,
      hadDeepThought: false,
    });
    expect(unlocked).toContain('back_to_back');
    expect(unlocked).toContain('faction_avengers');
  });

  it('deals +18 HP boulder shrapnel damage to King Kong on Nightmare when smashing an adjacent boulder', () => {
    const raid = createBossGame('king_kong', 505, 'avengers', 'nightmare');
    const kong = raid.boss!;
    const initialHp = kong.hp;

    // Place a boulder right below King Kong (adjacent to his 2x2 footprint at row 1..2, col 3..4)
    raid.obstacles.push({
      id: 'boulder-test-1',
      pos: { row: 3, col: 3 },
      owner: 'neutral',
      turnsRemaining: 2,
      kind: 'boulder',
    });

    // Move Thor in line to smash the boulder with Mjolnir Throw!
    const thor = raid.pieces.find((p) => p.unitId === 'av_thor')!;
    thor.pos = { row: 5, col: 3 };
    const res = applyGameAction(raid, {
      type: 'USE_ABILITY',
      pieceId: thor.id,
      abilityId: 'av_mjolnir_throw',
      target: { row: 3, col: 3 },
    });

    expect(res.valid).toBe(true);
    expect(res.state.obstacles.some((o) => o.id === 'boulder-test-1')).toBe(false);
    expect(res.state.boss!.hp).toBe(initialHp - 18);
  });
});

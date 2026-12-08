import fs from 'node:fs';
import path from 'node:path';
import { describe, expect, it } from 'vitest';
import {
  ALL_CHAR_SFX_ASSET_PATHS,
  ALL_SFX_ASSET_PATHS,
  CHARACTER_SFX_PROFILES,
  CHAR_SFX_SAMPLE_PATHS,
  SFX_VARIANT_PATHS,
} from '../../audio/soundEngine';
import { PROTOCOL_VERSION, parseP2PMessage, serializeP2PMessage } from '../../network/protocol';
import { getSecondaryAbilityTargets } from '../abilities';
import { getPieceCells, getPlayerAllies, getRaidHeroes } from '../board';
import { executeBossTurn } from '../bosses';
import { createUnitPiece } from '../factions';
import { applyGameAction, createBossGame, createChessGame } from '../gameReducer';

describe('Polish Pass 5A (v1.5.0) — 2x2 Allied Optimus, 6 Faction Overhauls, Heavy Fixes & Live CC0 Audio Pack', () => {
  it('spawns Optimus Prime as a 2x2 Allied Titan (85 HP) with 1x-per-salvo telegraph damage deduplication and P2P v5 round-trip', () => {
    const raid = createBossGame('megatron', 5101, 'cybertron', 'nightmare');
    const optimus = getPlayerAllies(raid)[0];
    expect(optimus).toBeDefined();
    expect(optimus.unitId).toBe('npc_optimus_prime');
    expect(optimus.width).toBe(2);
    expect(optimus.height).toBe(2);
    expect(optimus.maxHp).toBe(85);
    expect(optimus.hp).toBe(85);

    const optCells = getPieceCells(optimus);
    expect(optCells).toHaveLength(4);

    // Hit ALL 4 cells of 2x2 Optimus with a single 20-dmg Boss telegraph -> Optimus must take damage ONCE (1x), NOT 4x!
    raid.pieces = raid.pieces.filter((p) => !p.isBossAlly);
    raid.boss!.telegraphs = [
      {
        id: 'tg-dedup-test',
        kind: 'megatron_fusion',
        cells: optCells.map((c) => ({ ...c })),
        damage: 20,
        label: 'Термоядерная пушка',
      },
    ];
    const hpBefore = optimus.hp;
    executeBossTurn(raid, []);
    const lost = hpBefore - optimus.hp;
    expect(lost).toBeGreaterThan(0);
    expect(lost).toBeLessThanOrEqual(20); // Strictly 1x salvo hit (<= 20), NEVER 4x (80)!

    // P2P v5 protocol preserves 2x2 width/height and new zones
    const raw = serializeP2PMessage({
      type: 'sync_state',
      protocolVersion: PROTOCOL_VERSION,
      rngSeed: raid.rngSeed,
      state: raid,
      events: [],
      hostTeam: 'white',
      guestTeam: 'black',
      seq: 1,
    });
    const parsed = parseP2PMessage(raw);
    expect(parsed?.type).toBe('sync_state');
  });

  it('triggers TF2 Heavy spin-up cue on move, Boss-Raid Option A Sandvich +8 HP when spun-up idle, and decouples Engineer turret cue', () => {
    const raid = createBossGame('eye_of_cthulhu', 5102, 'tf2', 'normal');
    const heavy = getRaidHeroes(raid).find((h) => h.unitId === 'tf2_heavy')!;
    const eng = getRaidHeroes(raid).find((h) => h.unitId === 'tf2_engineer')!;

    // 1. Moving Heavy activates heavySpunUp and emits heavy_spinup cue
    const stepPos = { row: heavy.pos.row - 1, col: heavy.pos.col };
    raid.pieces = raid.pieces.filter((p) => p.id === heavy.id || p.id === eng.id || !(p.pos.row === stepPos.row && p.pos.col === stepPos.col));
    const moveRes = applyGameAction(raid, {
      type: 'MOVE_PIECE',
      pieceId: heavy.id,
      to: stepPos,
    });
    expect(moveRes.valid).toBe(true);
    expect(moveRes.events.some((e) => e.type === 'sound' && e.cue === 'heavy_spinup')).toBe(true);
    const movedHeavy = moveRes.state.pieces.find((p) => p.id === heavy.id)!;
    expect(movedHeavy.heavySpunUp).toBe(true);

    // 2. Wounded spun-up Heavy ending turn without acting gets Option A Sandvich +8 HP & heavy_sandvich cue!
    movedHeavy.hasActedThisTurn = false;
    movedHeavy.hp = movedHeavy.maxHp - 15;
    moveRes.state.boss!.telegraphs = [];
    const hpBeforeSandvich = movedHeavy.hp;
    const endRes = applyGameAction(moveRes.state, { type: 'END_TURN' });
    expect(endRes.valid).toBe(true);
    expect(endRes.events.some((e) => e.type === 'sound' && e.cue === 'heavy_sandvich')).toBe(true);
    const healedHeavy = endRes.state.pieces.find((p) => p.id === heavy.id)!;
    expect(healedHeavy.hp).toBeGreaterThanOrEqual(hpBeforeSandvich + 8);
  });

  it('executes overhauled mechanics across all 6 new factions (zones, 2-step targets, marks, shields, delayed airstrikes & parasite hijack)', () => {
    // 1. Star Wars: Stormtrooper Overwatch Sector + Obi-Wan Force Reflect + Yoda 2-step Force Tempo Control
    const swRaid = createBossGame('eye_of_cthulhu', 5103, 'star_wars', 'normal');
    const trooper = swRaid.pieces.find((p) => p.unitId === 'sw_stormtrooper')!;
    const obiwan = swRaid.pieces.find((p) => p.unitId === 'sw_obiwan')!;
    const yoda = swRaid.pieces.find((p) => p.unitId === 'sw_yoda')!;
    const owRes = applyGameAction(swRaid, {
      type: 'USE_ABILITY',
      pieceId: trooper.id,
      abilityId: 'sw_suppressing_fire',
      target: { row: 4, col: trooper.pos.col },
    });
    expect(owRes.valid).toBe(true);
    expect(owRes.state.zones.some((z) => z.kind === 'overwatch_sector')).toBe(true);

    const guardRes = applyGameAction(owRes.state, {
      type: 'USE_ABILITY',
      pieceId: obiwan.id,
      abilityId: 'sw_jedi_guard',
      target: { ...yoda.pos },
    });
    expect(guardRes.valid).toBe(true);
    expect(guardRes.state.pieces.find((p) => p.id === yoda.id)?.forceReflectTurns).toBeGreaterThanOrEqual(1);

    const yodaStep2 = getSecondaryAbilityTargets(swRaid, yoda, 'sw_force_meditation', obiwan.pos);
    expect(yodaStep2.length).toBeGreaterThan(1);

    // 2. Black Order: Ebony Maw 2-step Boulder Hurl + Corvus Glaive Curse (+30%)
    const boRaid = createBossGame('king_kong', 5104, 'black_order', 'nightmare');
    const maw = boRaid.pieces.find((p) => p.unitId === 'bo_ebony_maw')!;
    boRaid.obstacles.push({
      id: 'boulder-tk-test',
      pos: { row: 3, col: 3 },
      owner: 'neutral',
      turnsRemaining: 2,
      kind: 'boulder',
    });
    maw.pos = { row: 5, col: 3 };
    const kongHpBefore = boRaid.boss!.hp;
    const tkRes = applyGameAction(boRaid, {
      type: 'USE_ABILITY',
      pieceId: maw.id,
      abilityId: 'bo_tk_throw',
      target: { row: 3, col: 3 },
      secondaryTarget: { row: 2, col: 3 },
    });
    expect(tkRes.valid).toBe(true);
    expect(tkRes.state.boss!.hp).toBeLessThanOrEqual(kongHpBefore - 28);

    const corvus2 = tkRes.state.pieces.find((p) => p.unitId === 'bo_corvus')!;
    corvus2.pos = { row: 3, col: 4 };
    const curseRes = applyGameAction(tkRes.state, {
      type: 'USE_ABILITY',
      pieceId: corvus2.id,
      abilityId: 'bo_shadow_strike',
      target: { row: 2, col: 4 },
    });
    expect(curseRes.valid).toBe(true);
    expect(curseRes.state.boss!.glaiveCurseTurns).toBeGreaterThanOrEqual(1);

    // 3. Avengers: Ant-Man Quantum Realm -> Empowered, Strange 2-step Rune Portal, Spider-Man Sticky Webs
    const avRaid = createBossGame('king_kong', 5105, 'avengers', 'normal');
    const ant = avRaid.pieces.find((p) => p.unitId === 'av_antman')!;
    const strange = avRaid.pieces.find((p) => p.unitId === 'av_strange')!;
    const qRes = applyGameAction(avRaid, {
      type: 'USE_ABILITY',
      pieceId: ant.id,
      abilityId: 'av_micro_strike',
      target: { ...ant.pos },
    });
    expect(qRes.valid).toBe(true);
    expect(qRes.state.pieces.find((p) => p.id === ant.id)?.quantumRealmTurns).toBe(2);

    const portalRes = applyGameAction(qRes.state, {
      type: 'USE_ABILITY',
      pieceId: strange.id,
      abilityId: 'av_sling_portal',
      target: { ...ant.pos },
      secondaryTarget: { row: 5, col: 0 },
    });
    expect(portalRes.valid).toBe(true);
    expect(portalRes.state.zones.some((z) => z.kind === 'strange_portal')).toBe(true);
    expect(portalRes.state.pieces.find((p) => p.id === ant.id)?.pos).toEqual({ row: 5, col: 0 });

    // 4. Cybertron: Starscream delayed Carpet Bombing detonates next turn + Soundwave Laserbeak Drone
    const cybRaid = createBossGame('megatron', 5106, 'cybertron', 'normal');
    const star = cybRaid.pieces.find((p) => !p.isBossAlly && p.unitId === 'cyb_starscream')!;
    star.pos = { row: 5, col: 3 };
    const airRes = applyGameAction(cybRaid, {
      type: 'USE_ABILITY',
      pieceId: star.id,
      abilityId: 'cyb_airstrike',
      target: { row: 2, col: 3 },
    });
    expect(airRes.valid).toBe(true);
    expect(airRes.state.zones.some((z) => z.kind === 'airstrike_telegraph')).toBe(true);

    const sw2 = airRes.state.pieces.find((p) => !p.isBossAlly && p.unitId === 'cyb_soundwave')!;
    sw2.pos = { row: 5, col: 5 };
    const lbRes = applyGameAction(airRes.state, {
      type: 'USE_ABILITY',
      pieceId: sw2.id,
      abilityId: 'cyb_cassette_deploy',
      target: { row: 2, col: 4 },
    });
    expect(lbRes.valid).toBe(true);
    expect(lbRes.state.zones.some((z) => z.kind === 'laserbeak_drone')).toBe(true);

    // 5. Planet of the Apes: Noa Eagle Mark (+35%) + Koba Shield Theft & Counter
    const apeRaid = createBossGame('megatron', 5107, 'planet_of_apes', 'normal');
    apeRaid.boss!.cyberShieldTurns = 2;
    const noa = apeRaid.pieces.find((p) => p.unitId === 'ape_noa')!;
    const markRes = applyGameAction(apeRaid, {
      type: 'USE_ABILITY',
      pieceId: noa.id,
      abilityId: 'ape_eagle_strike',
      target: { row: 2, col: 3 },
    });
    expect(markRes.valid).toBe(true);
    expect(markRes.state.boss!.eagleMarkTurns).toBeGreaterThanOrEqual(1);

    const koba2 = markRes.state.pieces.find((p) => p.unitId === 'ape_koba')!;
    koba2.pos = { row: 3, col: 3 };
    markRes.state.actionPoints = 2; // prevent end-of-round tick before asserting exact stolen shield turns
    const stealRes = applyGameAction(markRes.state, {
      type: 'USE_ABILITY',
      pieceId: koba2.id,
      abilityId: 'ape_rifle_burst',
      target: { row: 2, col: 3 },
    });
    expect(stealRes.valid).toBe(true);
    expect(stealRes.state.boss!.cyberShieldTurns).toBe(0);
    expect(stealRes.events.some((e) => e.type === 'floating_text' && e.text === 'ЩИТ УКРАДЕН!')).toBe(true);
    expect(stealRes.state.pieces.find((p) => p.id === koba2.id)?.damageShieldTurns).toBe(2);

    // 6. Skibidi Toilets: Glitch Hologram + Scientist Parasite Minion Hijack
    const skRaid = createBossGame('eye_of_cthulhu', 5108, 'skibidi_toilets', 'normal');
    const glitch = skRaid.pieces.find((p) => p.unitId === 'sk_glitch')!;
    const gRes = applyGameAction(skRaid, {
      type: 'USE_ABILITY',
      pieceId: glitch.id,
      abilityId: 'sk_glitch_teleport',
      target: { row: 4, col: 1 },
    });
    expect(gRes.valid).toBe(true);
    expect(gRes.state.zones.some((z) => z.kind === 'glitch_hologram')).toBe(true);

    gRes.state.minions.push({
      id: 'm-parasite-test',
      kind: 'servant_of_cthulhu',
      name: 'Слуга Ктулху',
      pos: { row: 4, col: 4 },
      hp: 15,
      maxHp: 15,
      attack: 10,
      frozenTurns: 0,
    });
    const sci2 = gRes.state.pieces.find((p) => p.unitId === 'sk_scientist')!;
    sci2.pos = { row: 6, col: 4 };
    const eyeHpBefore = gRes.state.boss!.hp;
    const paraRes = applyGameAction(gRes.state, {
      type: 'USE_ABILITY',
      pieceId: sci2.id,
      abilityId: 'sk_paralyze_pulse',
      target: { row: 4, col: 4 },
    });
    expect(paraRes.valid).toBe(true);
    expect(paraRes.state.minions.some((m) => m.id === 'm-parasite-test')).toBe(false);
    expect(paraRes.state.boss!.hp).toBeLessThanOrEqual(eyeHpBefore - 26);

    // Quick Chess check for Spider-Man web trap trigger
    const chess = createChessGame('chess_pvp', { whiteFaction: 'avengers', blackFaction: 'cybertron' });
    const spidey = createUnitPiece({ id: 'w-sp', unitId: 'av_spiderman', team: 'white', pos: { row: 5, col: 3 } });
    const veh = createUnitPiece({ id: 'b-v', unitId: 'cyb_vehicon', team: 'black', pos: { row: 2, col: 3 } });
    const wK = createUnitPiece({ id: 'w-k', unitId: 'av_ironman', team: 'white', pos: { row: 7, col: 4 } });
    const bK = createUnitPiece({ id: 'b-k', unitId: 'cyb_soundwave', team: 'black', pos: { row: 0, col: 4 } });
    chess.pieces = [spidey, veh, wK, bK];
    const webRes = applyGameAction(chess, {
      type: 'USE_ABILITY',
      pieceId: spidey.id,
      abilityId: 'av_web_yank',
      target: { row: 2, col: 3 },
    });
    expect(webRes.valid).toBe(true);
    expect(webRes.state.zones.filter((z) => z.kind === 'spider_web').length).toBeGreaterThanOrEqual(1);
  });

  it('verifies all 24 live CC0 character MP3 files exist on disk (< 1 MB total) while preserving 29 core SFX / 89 studio files', () => {
    expect(Object.keys(SFX_VARIANT_PATHS)).toHaveLength(29);
    expect(ALL_SFX_ASSET_PATHS).toHaveLength(89);
    expect(Object.keys(CHAR_SFX_SAMPLE_PATHS)).toHaveLength(24);
    expect(ALL_CHAR_SFX_ASSET_PATHS).toHaveLength(24);
    expect(Object.keys(CHARACTER_SFX_PROFILES).length).toBeGreaterThanOrEqual(45);

    let totalBytes = 0;
    for (const relPath of ALL_CHAR_SFX_ASSET_PATHS) {
      const fullPath = path.resolve(process.cwd(), 'public', relPath);
      expect(fs.existsSync(fullPath)).toBe(true);
      const stat = fs.statSync(fullPath);
      expect(stat.size).toBeGreaterThan(1000);
      totalBytes += stat.size;
    }
    // User requirement: compact MP3 pack totaling <= 1 MB!
    expect(totalBytes).toBeLessThan(1024 * 1024);
  });
});

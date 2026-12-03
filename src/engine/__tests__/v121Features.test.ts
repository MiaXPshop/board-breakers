import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import React from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import {
  ALL_SFX_ASSET_PATHS,
  MUSIC_TRACK_CATALOG,
  SFX_VARIANT_PATHS,
} from '../../audio/soundEngine';
import { BossSprite } from '../../components/svg/BossIcons';
import { CharacterIcon } from '../../components/svg/CharacterIcons';
import { PROTOCOL_VERSION, parseP2PMessage, serializeP2PMessage } from '../../network/protocol';
import { normalizeSvgForCanvas } from '../../platform/matchRecorder';
import { getAbilityAvailability } from '../abilities';
import { damageHeroInRaid, isImmuneToKnockback } from '../combat';
import { ALL_RANDOM_EVENT_IDS, triggerRandomEventById } from '../events';
import { applyGameAction, createBossGame, createChessGame } from '../gameReducer';
import { getLegalMoves } from '../moves';
import { GameEvent, Piece, SfxName } from '../types';

function findPiece(pieces: Piece[], predicate: (p: Piece) => boolean): Piece {
  const found = pieces.find(predicate);
  if (!found) throw new Error('Expected piece not found in test');
  return found;
}

describe('Board Breakers v1.2.1 — Boss Raid Factions (TF2 & Madness + Preserved Crossover)', () => {
  it('preserves Crossover Boss Raid squad stats 100% unchanged and spawns balanced TF2 & Madness squads', () => {
    const crossover = createBossGame('eye_of_cthulhu', 101, 'crossover');
    expect(crossover.pieces).toHaveLength(7);
    expect(findPiece(crossover.pieces, (p) => p.type === 'king').unitId).toBe('myers');
    expect(findPiece(crossover.pieces, (p) => p.type === 'king').maxHp).toBe(50);
    expect(findPiece(crossover.pieces, (p) => p.type === 'queen').maxHp).toBe(45);

    const tf2 = createBossGame('eye_of_cthulhu', 102, 'tf2');
    expect(tf2.pieces).toHaveLength(7);
    expect(tf2.factions.white).toBe('tf2');
    expect(findPiece(tf2.pieces, (p) => p.type === 'king').unitId).toBe('tf2_heavy');
    expect(findPiece(tf2.pieces, (p) => p.type === 'king').maxHp).toBe(65);
    expect(tf2.pieces.some((p) => p.unitId === 'tf2_medic')).toBe(true);
    expect(tf2.pieces.some((p) => p.unitId === 'tf2_engineer')).toBe(true);
    expect(tf2.pieces.some((p) => p.unitId === 'tf2_demoman')).toBe(true);
    expect(tf2.pieces.some((p) => p.unitId === 'tf2_sniper')).toBe(true);

    const madness = createBossGame('wall_of_flesh', 103, 'madness');
    expect(madness.pieces).toHaveLength(7);
    expect(madness.factions.white).toBe('madness');
    expect(findPiece(madness.pieces, (p) => p.type === 'king').unitId).toBe('mc_jebus');
    expect(findPiece(madness.pieces, (p) => p.type === 'king').maxHp).toBe(54);
    expect(isImmuneToKnockback(findPiece(madness.pieces, (p) => p.unitId === 'mc_tank'))).toBe(true);
  });

  it('TF2 Boss Raid: Medic dual-mode Uber heals ally & burns Sans dodge; Heavy spun-up -25% armor & Minigun range 3; Demoman spares allies; Turret fires in raid', () => {
    const sansRaid = createBossGame('sans', 201, 'tf2');
    const medic = findPiece(sansRaid.pieces, (p) => p.unitId === 'tf2_medic');
    const heavy = findPiece(sansRaid.pieces, (p) => p.unitId === 'tf2_heavy');
    const engineer = findPiece(sansRaid.pieces, (p) => p.unitId === 'tf2_engineer');
    const demoman = findPiece(sansRaid.pieces, (p) => p.unitId === 'tf2_demoman');

    // Position squad near Sans (pos 0,3 -> move Sans to 3,3 for clear test; Medic offset to 4,2 so Heavy has clear line of sight!)
    sansRaid.boss!.pos = { row: 3, col: 3 };
    medic.pos = { row: 4, col: 2 };
    heavy.pos = { row: 5, col: 3 };
    heavy.hp = 40;
    engineer.pos = { row: 5, col: 4 };
    demoman.pos = { row: 4, col: 4 };

    // 1. Medic heals damaged Heavy (+22 HP -> 62 HP)
    const healAvail = getAbilityAvailability(sansRaid, medic, 'tf2_uber_charge');
    expect(healAvail.canUse).toBe(true);
    expect(healAvail.targets.some((t) => t.row === 5 && t.col === 3)).toBe(true);
    expect(healAvail.targets.some((t) => t.row === 3 && t.col === 3)).toBe(true);

    const afterHeal = applyGameAction(sansRaid, {
      type: 'USE_ABILITY',
      pieceId: medic.id,
      abilityId: 'tf2_uber_charge',
      target: { row: 5, col: 3 },
    });
    expect(afterHeal.valid).toBe(true);
    expect(findPiece(afterHeal.state.pieces, (p) => p.id === heavy.id).hp).toBe(62);

    // 2. Heavy Minigun fires at range 2..3 onto Sans -> burns 1 dodge charge!
    const prevDodges = afterHeal.state.boss!.dodgeCharges;
    const afterMinigun = applyGameAction(afterHeal.state, {
      type: 'USE_ABILITY',
      pieceId: heavy.id,
      abilityId: 'tf2_minigun',
      target: { row: 3, col: 3 },
    });
    expect(afterMinigun.valid).toBe(true);
    expect(afterMinigun.state.boss!.dodgeCharges).toBe(prevDodges - 1);
    expect(afterMinigun.events.some((e) => e.type === 'sound' && e.sfx === 'minigun')).toBe(true);

    // 3. Demoman blast deals 40 dmg to Eye of Cthulhu and SPARES adjacent allies!
    const eyeRaid = createBossGame('eye_of_cthulhu', 202, 'tf2');
    eyeRaid.boss!.pos = { row: 1, col: 3 }; // occupies (1..2, 3..4)
    const demo2 = findPiece(eyeRaid.pieces, (p) => p.unitId === 'tf2_demoman');
    const ally2 = findPiece(eyeRaid.pieces, (p) => p.unitId === 'tf2_medic');
    demo2.pos = { row: 3, col: 3 };
    ally2.pos = { row: 3, col: 2 };
    const allyHpBefore = ally2.hp;
    const eyeHpBefore = eyeRaid.boss!.hp;
    const blast = applyGameAction(eyeRaid, {
      type: 'USE_ABILITY',
      pieceId: demo2.id,
      abilityId: 'tf2_detonate',
    });
    expect(blast.valid).toBe(true);
    expect(blast.state.boss!.hp).toBe(eyeHpBefore - 40);
    expect(findPiece(blast.state.pieces, (p) => p.id === ally2.id).hp).toBe(allyHpBefore);

    // 4. Heavy Spun-Up passive reduces Boss damage by 25%
    const heavy2 = findPiece(blast.state.pieces, (p) => p.unitId === 'tf2_heavy');
    heavy2.heavySpunUp = true;
    const hBefore = heavy2.hp;
    const dmgEvents: GameEvent[] = [];
    damageHeroInRaid(blast.state, heavy2, 40, 'Лазер босса', dmgEvents);
    expect(heavy2.hp).toBe(hBefore - 30); // 40 * 0.75 = 30!

    // 5. Engineer Turret auto-fires on Eye of Cthulhu at end of raid round
    const engRaid = createBossGame('eye_of_cthulhu', 203, 'tf2');
    engRaid.boss!.pos = { row: 1, col: 3 };
    const eng = findPiece(engRaid.pieces, (p) => p.unitId === 'tf2_engineer');
    eng.pos = { row: 4, col: 3 };
    const built = applyGameAction(engRaid, {
      type: 'USE_ABILITY',
      pieceId: eng.id,
      abilityId: 'tf2_build_turret',
      target: { row: 3, col: 3 },
    });
    expect(built.valid).toBe(true);
    const bossHpBeforeTurret = built.state.boss!.hp;
    const ended = applyGameAction(built.state, { type: 'END_TURN' });
    expect(ended.valid).toBe(true);
    expect(ended.state.boss!.hp).toBe(bossHpBeforeTurret - 14);
  });

  it('Madness Boss Raid: Jebus Resurrect restores fallen non-King ally at 60% HP & Heavy King defeat ends raid dynamically', () => {
    const madnessRaid = createBossGame('eye_of_cthulhu', 301, 'madness');
    const hank = findPiece(madnessRaid.pieces, (p) => p.unitId === 'mc_hank');
    const jebus = findPiece(madnessRaid.pieces, (p) => p.unitId === 'mc_jebus');

    // Kill Hank in raid -> recorded in fallenPieces -> Jebus resurrects Hank at 60% HP!
    const killEvents: GameEvent[] = [];
    damageHeroInRaid(madnessRaid, hank, 999, 'Рывок Глаза', killEvents);
    expect(madnessRaid.pieces.find((p) => p.id === hank.id)).toBeUndefined();
    expect(madnessRaid.fallenPieces.some((f) => f.unitId === 'mc_hank')).toBe(true);

    const resAvail = getAbilityAvailability(madnessRaid, jebus, 'mc_resurrect');
    expect(resAvail.canUse).toBe(true);
    const targetCell = resAvail.targets[0];
    const revived = applyGameAction(madnessRaid, {
      type: 'USE_ABILITY',
      pieceId: jebus.id,
      abilityId: 'mc_resurrect',
      target: targetCell,
    });
    expect(revived.valid).toBe(true);
    const newHank = findPiece(revived.state.pieces, (p) => p.unitId === 'mc_hank');
    expect(newHank.hp).toBe(Math.round(newHank.maxHp * 0.6));

    // TF2 Heavy King death triggers Boss victory with Heavy's name (NOT hardcoded Myers!)
    const tf2Raid = createBossGame('eye_of_cthulhu', 302, 'tf2');
    const heavyKing = findPiece(tf2Raid.pieces, (p) => p.type === 'king');
    const evs: GameEvent[] = [];
    damageHeroInRaid(tf2Raid, heavyKing, 999, 'Смертельный рывок', evs);
    expect(tf2Raid.winner).toBe('boss');
    expect(tf2Raid.winReason).toContain('Пулемётчик');
    expect(tf2Raid.winReason).not.toContain('Майерс');
  });

  it('TF2 Sniper and Scout have ranged / boss-raid attack moves', () => {
    const raid = createBossGame('eye_of_cthulhu', 303, 'tf2');
    raid.boss!.pos = { row: 1, col: 3 };
    const sniper = findPiece(raid.pieces, (p) => p.unitId === 'tf2_sniper');
    sniper.pos = { row: 5, col: 3 }; // distance 3 straight down from (2,3) boss cell
    const moves = getLegalMoves(raid, sniper);
    expect(moves.some((m) => m.isAttack && m.to.row === 2 && m.to.col === 3)).toBe(true);
  });
});

describe('Board Breakers v1.2.1 — 100%-Controlled Neutral Corpse (Zero 50/50 RNG)', () => {
  it('guarantees 100% move to free green cell, 100% attack on red enemy cell, rejects own ally, and prevents wild betrayal when tamed', () => {
    // Test across 12 different seeds: EVERY single move succeeds 100% (never 50/50!)
    for (let seed = 1; seed <= 12; seed++) {
      const s = createChessGame('chess_pvp', {
        customSetup: {
          boardSize: 8,
          pieces: [
            { team: 'white', unitId: 'mc_jebus', pos: { row: 7, col: 7 } },
            { team: 'white', unitId: 'mc_grunt', pos: { row: 3, col: 2 } }, // ally adjacent to corpse
            { team: 'black', unitId: 'mc_jebus', pos: { row: 0, col: 7 } },
            { team: 'black', unitId: 'mc_grunt', pos: { row: 3, col: 4 } }, // enemy adjacent to corpse
          ],
          neutrals: [{ kind: 'corpse', pos: { row: 3, col: 3 } }],
        },
        seed: 800 + seed,
      });

      const corpse = s.neutrals[0];

      // 1. Move to free green cell (2,3) -> 100% guaranteed!
      const moved = applyGameAction(s, {
        type: 'LURE_CORPSE',
        neutralId: corpse.id,
        to: { row: 2, col: 3 },
      });
      expect(moved.valid).toBe(true);
      expect(moved.state.neutrals[0].pos).toEqual({ row: 2, col: 3 });
      expect(moved.state.neutrals[0].tamedThisTurn).toBe(true);
      expect(moved.state.neutrals[0].tamedByTeam).toBe('white');

      // 2. Attack adjacent enemy on red cell (3,4) -> 100% guaranteed kill + corpseBite SFX + VFX!
      const attacked = applyGameAction(s, {
        type: 'LURE_CORPSE',
        neutralId: corpse.id,
        to: { row: 3, col: 4 },
      });
      expect(attacked.valid).toBe(true);
      expect(attacked.state.pieces.some((p) => p.team === 'black' && p.unitId === 'mc_grunt')).toBe(
        false
      );
      expect(attacked.state.neutrals[0].pos).toEqual({ row: 3, col: 4 });
      expect(attacked.state.neutrals[0].tamedThisTurn).toBe(true);
      expect(attacked.events.some((e) => e.type === 'vfx_beam' && e.kind === 'corpse_lunge')).toBe(
        true
      );
      expect(attacked.events.some((e) => e.type === 'vfx_burst' && e.kind === 'corpse_bite')).toBe(
        true
      );
      expect(attacked.events.some((e) => e.type === 'sound' && e.sfx === 'corpseBite')).toBe(true);

      // 3. Cannot order Corpse to attack own ally at (3,2)!
      const friendlyFire = applyGameAction(s, {
        type: 'LURE_CORPSE',
        neutralId: corpse.id,
        to: { row: 3, col: 2 },
      });
      expect(friendlyFire.valid).toBe(false);
    }

    // 4. Tamed Corpse stays put at end of round (does NOT betray commander's adjacent ally!)
    const safeTest = createChessGame('chess_pvp', {
      customSetup: {
        boardSize: 8,
        pieces: [
          { team: 'white', unitId: 'mc_jebus', pos: { row: 7, col: 7 } },
          { team: 'white', unitId: 'mc_grunt', pos: { row: 2, col: 2 } }, // right next to target (2,3)!
          { team: 'black', unitId: 'mc_jebus', pos: { row: 0, col: 7 } },
        ],
        neutrals: [{ kind: 'corpse', pos: { row: 3, col: 3 } }],
      },
      seed: 912,
    });
    const afterCmd = applyGameAction(safeTest, {
      type: 'LURE_CORPSE',
      neutralId: safeTest.neutrals[0].id,
      to: { row: 2, col: 3 },
    });
    const bKing = findPiece(afterCmd.state.pieces, (p) => p.team === 'black');
    const afterBlackTurn = applyGameAction(afterCmd.state, {
      type: 'MOVE_PIECE',
      pieceId: bKing.id,
      to: { row: 0, col: 6 },
    });
    expect(afterBlackTurn.valid).toBe(true);
    // White Grunt at (2,2) MUST STILL BE ALIVE and Corpse stayed at (2,3) with tamedThisTurn reset!
    expect(afterBlackTurn.state.pieces.some((p) => p.team === 'white' && p.unitId === 'mc_grunt')).toBe(
      true
    );
    expect(afterBlackTurn.state.neutrals[0].pos).toEqual({ row: 2, col: 3 });
    expect(afterBlackTurn.state.neutrals[0].tamedThisTurn).toBe(false);
  });
});

describe('Board Breakers v1.2.1 — VFX/SFX Audit, Menu Tracks 4-5, P2P v3 & SVG Canvas Rasterizer', () => {
  it('all 14 random events emit real VFX & SFX with zero Sandevistan/revive placeholders', () => {
    for (const evId of ALL_RANDOM_EVENT_IDS) {
      const state = createChessGame('chess_pvp', { seed: 400 });
      const events: GameEvent[] = [];
      triggerRandomEventById(state, evId, 'white', events);

      const hasVfx = events.some((e) => e.type === 'vfx_burst' || e.type === 'vfx_beam');
      const hasSfx = events.some((e) => e.type === 'sound');
      expect(hasVfx, `Event ${evId} should emit VFX`).toBe(true);
      expect(hasSfx, `Event ${evId} should emit SFX`).toBe(true);
      expect(
        events.some((e) => e.type === 'vfx_burst' && e.kind === 'sandevistan'),
        `Event ${evId} must NOT reuse sandevistan burst`
      ).toBe(false);
      expect(
        events.some((e) => e.type === 'sound' && e.sfx === 'revive'),
        `Event ${evId} must NOT emit false revive sound`
      ).toBe(false);
    }
  });

  it('has all 86 studio MP3 SFX files and updated menu_4 (Trace Agent) / menu_5 (Subspace) tracks physically on disk', () => {
    expect(PROTOCOL_VERSION).toBe(3);
    expect(MUSIC_TRACK_CATALOG.menu[3].title).toBe('Trace Agent');
    expect(MUSIC_TRACK_CATALOG.menu[3].artist).toBe('Vitalezzz');
    expect(MUSIC_TRACK_CATALOG.menu[4].title).toBe('Subspace');
    expect(MUSIC_TRACK_CATALOG.menu[4].artist).toBe('Vitalezzz');

    const newSfxNames: SfxName[] = [
      'iceFreeze',
      'explosion',
      'sniperShot',
      'minigun',
      'lightning',
      'webSnap',
      'disguise',
      'hypnosis',
      'waterWind',
      'buffFestive',
      'corpseBite',
    ];
    for (const name of newSfxNames) {
      expect(SFX_VARIANT_PATHS[name]).toHaveLength(3);
    }

    const publicDir = path.resolve(process.cwd(), 'public');
    for (const relPath of ALL_SFX_ASSET_PATHS) {
      const fullPath = path.join(publicDir, relPath);
      expect(fs.existsSync(fullPath), `Missing studio SFX asset: ${relPath}`).toBe(true);
      expect(fs.statSync(fullPath).size).toBeGreaterThan(1000);
    }
    // Verify upgraded firearm SFX (sniperShot_1..3 & 3-phase minigun_1..3) are substantial studio MP3s
    for (const relPath of [...SFX_VARIANT_PATHS.sniperShot, ...SFX_VARIANT_PATHS.minigun]) {
      const fullPath = path.join(publicDir, relPath);
      expect(fs.statSync(fullPath).size, `${relPath} should be >10KB mastered MP3`).toBeGreaterThan(
        10_000
      );
    }
    expect(fs.existsSync(path.join(publicDir, 'audio/music/menu_4.mp3'))).toBe(true);
    const menu5Path = path.join(publicDir, 'audio/music/menu_5.mp3');
    expect(fs.existsSync(menu5Path)).toBe(true);
    const menu5Hash = crypto
      .createHash('sha256')
      .update(fs.readFileSync(menu5Path))
      .digest('hex')
      .toUpperCase();
    // Ensure old Maximum Overdrive hash was genuinely replaced
    expect(menu5Hash).not.toBe('712E2BB855AE9A1FA8966C6DCE2CAE01B6A905A7357B7DEC91F60EBA55C2534E');
  });

  it('round-trips NeutralEntity.tamedThisTurn & tamedByTeam cleanly in P2P v3 sync_state', () => {
    const state = createChessGame('chess_online', {
      customSetup: {
        boardSize: 8,
        pieces: [
          { team: 'white', unitId: 'mc_jebus', pos: { row: 7, col: 4 } },
          { team: 'black', unitId: 'mc_jebus', pos: { row: 0, col: 4 } },
        ],
        neutrals: [{ kind: 'corpse', pos: { row: 3, col: 3 } }],
      },
      seed: 601,
    });
    state.neutrals[0].tamedThisTurn = true;
    state.neutrals[0].tamedByTeam = 'white';

    const packet = {
      type: 'sync_state' as const,
      protocolVersion: PROTOCOL_VERSION,
      rngSeed: state.rngSeed,
      state,
      events: [],
      hostTeam: 'white' as const,
      guestTeam: 'black' as const,
      seq: 2,
    };
    const parsed = parseP2PMessage(serializeP2PMessage(packet));
    expect(parsed).toEqual(packet);
  });

  it('normalizeSvgForCanvas injects explicit numeric width, height and xmlns for reliable canvas drawImage', () => {
    const rawPieceSvg = renderToStaticMarkup(
      React.createElement(CharacterIcon, { type: 'queen', unitId: 'tf2_medic', team: 'white' })
    );
    const normalized = normalizeSvgForCanvas(rawPieceSvg, 128, 128);
    expect(normalized).toMatch(/^<svg\b[^>]*xmlns="http:\/\/www\.w3\.org\/2000\/svg"/);
    expect(normalized).toMatch(/^<svg\b[^>]*width="128"/);
    expect(normalized).toMatch(/^<svg\b[^>]*height="128"/);

    const rawBossSvg = renderToStaticMarkup(
      React.createElement(BossSprite, { bossId: 'wall_of_flesh', phase: 1 })
    );
    const normalizedBoss = normalizeSvgForCanvas(rawBossSvg, 512, 80);
    expect(normalizedBoss).toMatch(/^<svg\b[^>]*width="512"/);
    expect(normalizedBoss).toMatch(/^<svg\b[^>]*height="80"/);
  });
});

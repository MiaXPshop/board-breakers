import fs from 'node:fs';
import path from 'node:path';
import { describe, expect, it } from 'vitest';
import { SFX_VARIANT_PATHS } from '../../audio/soundEngine';
import { chooseAiAction } from '../ai';
import { getAbilityDef } from '../characters';
import { MAX_ACTIVE_CORPSES } from '../combat';
import { getCorpseCommandTargets } from '../factions/madnessLogic';
import { applyGameAction, createBossGame, createChessGame } from '../gameReducer';
import { Piece } from '../types';
import { PROTOCOL_VERSION, parseP2PMessage, serializeP2PMessage } from '../../network/protocol';
import {
  computeWinterVisualState,
  getNewYearSeasonKey,
  initWinterMode,
  isNewYearSeason,
  parseSeasonQueryOverride,
  toggleWinterMode,
} from '../../theme/winterSettings';

function findPiece(pieces: Piece[], pred: (p: Piece) => boolean): Piece {
  const found = pieces.find(pred);
  if (!found) throw new Error('Expected piece not found');
  return found;
}

function createMemoryStorage(initial: Record<string, string> = {}) {
  const map = new Map<string, string>(Object.entries(initial));
  return {
    getItem: (k: string) => map.get(k) ?? null,
    setItem: (k: string, v: string) => {
      map.set(k, v);
    },
  };
}

describe('Board Breakers v1.2.5 — David Martinez Arm Cannon (CD×2 = 6 & armCannon SFX)', () => {
  it('enforces cooldown 6 in both Chess and Boss Raid and emits dedicated armCannon SFX', () => {
    const def = getAbilityDef('david', 'arm_cannon');
    expect(def).toBeDefined();
    expect(def!.cooldown).toBe(6);
    expect(def!.chessDesc).toContain('6');
    expect(def!.bossDesc).toContain('6');

    // Chess check
    const chess = createChessGame('chess_pvp', {
      customSetup: {
        boardSize: 8,
        pieces: [
          { team: 'white', unitId: 'myers', pos: { row: 7, col: 0 } },
          { team: 'white', unitId: 'david', pos: { row: 4, col: 4 } },
          { team: 'black', unitId: 'myers', pos: { row: 0, col: 0 } },
          { team: 'black', unitId: 'david', pos: { row: 2, col: 4 } },
        ],
      },
      seed: 1251,
    });
    const whiteDavid = findPiece(chess.pieces, (p) => p.team === 'white' && p.unitId === 'david');
    const shot = applyGameAction(chess, {
      type: 'USE_ABILITY',
      pieceId: whiteDavid.id,
      abilityId: 'arm_cannon',
      target: { row: 2, col: 4 },
    });
    expect(shot.valid).toBe(true);
    const updatedDavid = findPiece(shot.state.pieces, (p) => p.id === whiteDavid.id);
    expect(updatedDavid.cooldowns.arm_cannon).toBe(6);
    expect(shot.events.some((e) => e.type === 'sound' && e.sfx === 'armCannon')).toBe(true);
    expect(shot.events.some((e) => e.type === 'sound' && e.sfx === 'sniperShot')).toBe(false);

    // Boss Raid check
    const raid = createBossGame('eye_of_cthulhu', 1252, 'crossover');
    const raidDavid = findPiece(raid.pieces, (p) => p.unitId === 'david');
    raidDavid.pos = { row: 4, col: 4 };
    const bossShot = applyGameAction(raid, {
      type: 'USE_ABILITY',
      pieceId: raidDavid.id,
      abilityId: 'arm_cannon',
      target: { row: 2, col: 4 },
    });
    expect(bossShot.valid).toBe(true);
    const raidDavidAfter = findPiece(bossShot.state.pieces, (p) => p.id === raidDavid.id);
    expect(raidDavidAfter.cooldowns.arm_cannon).toBe(6);
    expect(bossShot.events.some((e) => e.type === 'sound' && e.sfx === 'armCannon')).toBe(true);

    // All 3 studio MP3 files exist on disk (> 15 KB)
    const publicDir = path.resolve(process.cwd(), 'public');
    for (const rel of SFX_VARIANT_PATHS.armCannon) {
      const full = path.join(publicDir, rel);
      expect(fs.existsSync(full), `Missing ${rel}`).toBe(true);
      expect(fs.statSync(full).size).toBeGreaterThan(15_000);
    }
  });
});

describe('Board Breakers v1.2.5 — Neutral Corpse Nerf & corpsesEnabled Modifier', () => {
  it('crumbles Corpse immediately after attacking enemy piece or turret, but keeps it after empty move', () => {
    const state = createChessGame('chess_pvp', {
      whiteFaction: 'madness',
      blackFaction: 'madness',
      customSetup: {
        boardSize: 8,
        pieces: [
          { team: 'white', unitId: 'mc_jebus', pos: { row: 7, col: 7 } },
          { team: 'black', unitId: 'mc_jebus', pos: { row: 0, col: 7 } },
          { team: 'black', unitId: 'mc_grunt', pos: { row: 3, col: 4 } },
        ],
        neutrals: [{ kind: 'corpse', pos: { row: 3, col: 3 } }],
      },
      seed: 1253,
    });
    state.obstacles.push({
      id: 'enemy-turret',
      kind: 'turret',
      owner: 'black',
      pos: { row: 4, col: 3 },
      turnsRemaining: 5,
    });

    const corpse = state.neutrals[0];

    // 1. Move to green empty cell -> Corpse stays on board!
    const moved = applyGameAction(state, {
      type: 'LURE_CORPSE',
      neutralId: corpse.id,
      to: { row: 2, col: 3 },
    });
    expect(moved.valid).toBe(true);
    expect(moved.state.neutrals).toHaveLength(1);
    expect(moved.state.neutrals[0].pos).toEqual({ row: 2, col: 3 });

    // 2. Attack enemy Grunt -> Grunt dies AND Corpse immediately crumbles (no replacement Corpse spawned!)
    const attackedPiece = applyGameAction(state, {
      type: 'LURE_CORPSE',
      neutralId: corpse.id,
      to: { row: 3, col: 4 },
    });
    expect(attackedPiece.valid).toBe(true);
    expect(attackedPiece.state.pieces.some((p) => p.unitId === 'mc_grunt')).toBe(false);
    expect(attackedPiece.state.neutrals).toHaveLength(0);

    // 3. Smash enemy Turret -> Turret destroyed AND Corpse immediately crumbles!
    const attackedTurret = applyGameAction(state, {
      type: 'LURE_CORPSE',
      neutralId: corpse.id,
      to: { row: 4, col: 3 },
    });
    expect(attackedTurret.valid).toBe(true);
    expect(attackedTurret.state.obstacles).toHaveLength(0);
    expect(attackedTurret.state.neutrals).toHaveLength(0);
  });

  it('strictly forbids Corpses from attacking Kings (command targets, LURE_CORPSE, AI, and wild mode)', () => {
    const state = createChessGame('chess_pvp', {
      customSetup: {
        boardSize: 8,
        pieces: [
          { team: 'white', unitId: 'myers', pos: { row: 7, col: 7 } },
          { team: 'black', unitId: 'myers', pos: { row: 3, col: 4 } }, // Enemy King right next to Corpse!
        ],
        neutrals: [{ kind: 'corpse', pos: { row: 3, col: 3 } }],
      },
      seed: 1254,
    });
    const corpse = state.neutrals[0];

    // Target helper excludes enemy King
    const targets = getCorpseCommandTargets(state, corpse, 'white');
    expect(targets.attackCells).toEqual([]);

    // Explicit LURE_CORPSE onto enemy King is rejected
    const kingAttack = applyGameAction(state, {
      type: 'LURE_CORPSE',
      neutralId: corpse.id,
      to: { row: 3, col: 4 },
    });
    expect(kingAttack.valid).toBe(false);
    expect(state.pieces.some((p) => p.team === 'black' && p.type === 'king')).toBe(true);

    // Wild Corpse surrounded ONLY by Kings NEVER attacks them!
    const wildBox = createChessGame('chess_pvp', {
      customSetup: {
        boardSize: 8,
        pieces: [
          { team: 'white', unitId: 'myers', pos: { row: 0, col: 1 } },
          { team: 'black', unitId: 'mc_jebus', pos: { row: 1, col: 0 } },
        ],
        neutrals: [{ kind: 'corpse', pos: { row: 0, col: 0 } }],
      },
      seed: 1255,
    });
    // Box in (1,1) with obsidian so wild corpse cannot wander away from the two Kings
    wildBox.obstacles.push({ id: 'obs-1', pos: { row: 1, col: 1 }, owner: 'neutral', turnsRemaining: 5 });
    const wKing = findPiece(wildBox.pieces, (p) => p.team === 'white');
    const bKing = findPiece(wildBox.pieces, (p) => p.team === 'black');
    const t1 = applyGameAction(wildBox, { type: 'MOVE_PIECE', pieceId: wKing.id, to: { row: 0, col: 2 } });
    // Move white king back next to corpse via a full turn cycle: black steps to (2,0) -> white to (0,1) -> wait
    // Simpler: directly set activeTeam = 'black' and let black move away then check Kings stay untouched!
    expect(t1.valid).toBe(true);
    const t2 = applyGameAction(t1.state, { type: 'MOVE_PIECE', pieceId: bKing.id, to: { row: 1, col: 0 } });
    // (1,0) is current square so invalid; move bKing to (2,0) then test wild corpse adjacent to white king
    expect(t2.valid).toBe(false);

    // Put wild Corpse at (0,0), white king at (0,1), black king at (7,7) and obsidian at (1,0),(1,1) -> wild Corpse stuck adjacent ONLY to White King!
    const stuckWild = createChessGame('chess_pvp', {
      customSetup: {
        boardSize: 8,
        pieces: [
          { team: 'white', unitId: 'myers', pos: { row: 0, col: 1 } },
          { team: 'white', unitId: 'david', pos: { row: 6, col: 0 } },
          { team: 'black', unitId: 'myers', pos: { row: 7, col: 7 } },
        ],
        neutrals: [{ kind: 'corpse', pos: { row: 0, col: 0 } }],
      },
      seed: 1256,
    });
    stuckWild.obstacles.push(
      { id: 'o1', pos: { row: 1, col: 0 }, owner: 'neutral', turnsRemaining: 9 },
      { id: 'o2', pos: { row: 1, col: 1 }, owner: 'neutral', turnsRemaining: 9 }
    );
    const wPawn = findPiece(stuckWild.pieces, (p) => p.unitId === 'david');
    const bk = findPiece(stuckWild.pieces, (p) => p.team === 'black');
    const r1 = applyGameAction(stuckWild, { type: 'MOVE_PIECE', pieceId: wPawn.id, to: { row: 5, col: 0 } });
    const r2 = applyGameAction(r1.state, { type: 'MOVE_PIECE', pieceId: bk.id, to: { row: 7, col: 6 } });
    expect(r2.valid).toBe(true);
    // White King still untouched (passiveUsed still false!), and Corpse did NOT crumble!
    const wkAfter = findPiece(r2.state.pieces, (p) => p.team === 'white' && p.type === 'king');
    expect(wkAfter.passiveUsed).toBe(false);
    expect(r2.state.neutrals).toHaveLength(1);

    // AI never picks LURE_CORPSE against enemy King
    const aiState = createChessGame('chess_ai', {
      customSetup: {
        boardSize: 8,
        pieces: [
          { team: 'white', unitId: 'myers', pos: { row: 3, col: 4 } },
          { team: 'black', unitId: 'myers', pos: { row: 0, col: 7 } },
        ],
        neutrals: [{ kind: 'corpse', pos: { row: 3, col: 3 } }],
      },
      seed: 1257,
    });
    aiState.activeTeam = 'black';
    const aiAct = chooseAiAction(aiState, 'black');
    expect(aiAct).not.toEqual({
      type: 'LURE_CORPSE',
      neutralId: aiState.neutrals[0].id,
      to: { row: 3, col: 4 },
    });
  });

  it('wild Corpse crumbles immediately after attacking a non-King piece at end of round', () => {
    const state = createChessGame('chess_pvp', {
      customSetup: {
        boardSize: 8,
        pieces: [
          { team: 'white', unitId: 'myers', pos: { row: 7, col: 7 } },
          { team: 'white', unitId: 'david', pos: { row: 0, col: 1 } }, // non-King victim right next to stuck wild Corpse!
          { team: 'black', unitId: 'myers', pos: { row: 7, col: 0 } },
        ],
        neutrals: [{ kind: 'corpse', pos: { row: 0, col: 0 } }],
      },
      seed: 1258,
    });
    state.obstacles.push(
      { id: 'o1', pos: { row: 1, col: 0 }, owner: 'neutral', turnsRemaining: 9 },
      { id: 'o2', pos: { row: 1, col: 1 }, owner: 'neutral', turnsRemaining: 9 }
    );
    const wk = findPiece(state.pieces, (p) => p.team === 'white' && p.type === 'king');
    const bk = findPiece(state.pieces, (p) => p.team === 'black' && p.type === 'king');
    const t1 = applyGameAction(state, { type: 'MOVE_PIECE', pieceId: wk.id, to: { row: 6, col: 7 } });
    const t2 = applyGameAction(t1.state, { type: 'MOVE_PIECE', pieceId: bk.id, to: { row: 6, col: 0 } });
    expect(t2.valid).toBe(true);
    // Wild Corpse attacked David at (0,1) AND immediately crumbled!
    expect(t2.state.pieces.some((p) => p.unitId === 'david')).toBe(false);
    expect(t2.state.neutrals).toHaveLength(0);
  });

  it('caps active Corpses on the board at MAX_ACTIVE_CORPSES = 2 and respects corpsesEnabled modifier + P2P v4 sync', () => {
    expect(MAX_ACTIVE_CORPSES).toBe(2);

    // With 2 Corpses already on board, a 3rd capture MUST NOT spawn a 3rd Corpse
    const capped = createChessGame('chess_pvp', {
      whiteFaction: 'madness',
      blackFaction: 'madness',
      modifiers: { randomEvents: 'off', twoLives: false, madnessRules: true, corpsesEnabled: true },
      customSetup: {
        boardSize: 8,
        pieces: [
          { team: 'white', unitId: 'mc_jebus', pos: { row: 7, col: 7 } },
          { team: 'white', unitId: 'superman', pos: { row: 4, col: 4 } },
          { team: 'black', unitId: 'mc_jebus', pos: { row: 0, col: 7 } },
          { team: 'black', unitId: 'mc_grunt', pos: { row: 2, col: 4 } },
        ],
        neutrals: [
          { kind: 'corpse', pos: { row: 6, col: 1 } },
          { kind: 'corpse', pos: { row: 6, col: 2 } },
        ],
      },
      seed: 1259,
    });
    const sup = findPiece(capped.pieces, (p) => p.unitId === 'superman');
    const killWithCap = applyGameAction(capped, {
      type: 'USE_ABILITY',
      pieceId: sup.id,
      abilityId: 'heat_vision',
      target: { row: 2, col: 4 },
    });
    expect(killWithCap.valid).toBe(true);
    expect(killWithCap.state.neutrals.filter((n) => n.kind === 'corpse')).toHaveLength(2);

    // corpsesEnabled: false prevents spawning even in Madness + madnessRules!
    const disabled = createChessGame('chess_online', {
      whiteFaction: 'madness',
      blackFaction: 'madness',
      modifiers: { randomEvents: 'off', twoLives: false, madnessRules: true, corpsesEnabled: false },
      customSetup: {
        boardSize: 8,
        pieces: [
          { team: 'white', unitId: 'mc_jebus', pos: { row: 7, col: 7 } },
          { team: 'white', unitId: 'superman', pos: { row: 4, col: 4 } },
          { team: 'black', unitId: 'mc_jebus', pos: { row: 0, col: 7 } },
          { team: 'black', unitId: 'mc_grunt', pos: { row: 2, col: 4 } },
        ],
      },
      seed: 1260,
    });
    expect(disabled.modifiers.corpsesEnabled).toBe(false);
    const sup2 = findPiece(disabled.pieces, (p) => p.unitId === 'superman');
    const killDisabled = applyGameAction(disabled, {
      type: 'USE_ABILITY',
      pieceId: sup2.id,
      abilityId: 'heat_vision',
      target: { row: 2, col: 4 },
    });
    expect(killDisabled.valid).toBe(true);
    expect(killDisabled.state.neutrals).toHaveLength(0);

    // P2P v5 sync_state round-trips modifiers.corpsesEnabled cleanly!
    expect(PROTOCOL_VERSION).toBe(5);
    const packet = {
      type: 'sync_state' as const,
      protocolVersion: PROTOCOL_VERSION,
      rngSeed: disabled.rngSeed,
      state: killDisabled.state,
      events: killDisabled.events,
      hostTeam: 'white' as const,
      guestTeam: 'black' as const,
      seq: 3,
    };
    const parsed = parseP2PMessage(serializeP2PMessage(packet));
    expect(parsed?.type).toBe('sync_state');
    if (parsed?.type === 'sync_state') {
      expect(parsed.state.modifiers.corpsesEnabled).toBe(false);
    }
  });
});

describe('Board Breakers v1.2.5 — Winter Mode & Automatic New Year Season (Dec 24 – Jan 10)', () => {
  it('detects New Year season accurately on calendar boundaries and computes cross-year season key', () => {
    expect(isNewYearSeason(new Date(2026, 11, 23))).toBe(false);
    expect(isNewYearSeason(new Date(2026, 11, 24))).toBe(true);
    expect(isNewYearSeason(new Date(2026, 11, 31))).toBe(true);
    expect(isNewYearSeason(new Date(2027, 0, 1))).toBe(true);
    expect(isNewYearSeason(new Date(2027, 0, 10))).toBe(true);
    expect(isNewYearSeason(new Date(2027, 0, 11))).toBe(false);

    expect(getNewYearSeasonKey(new Date(2026, 11, 24))).toBe('2026-2027');
    expect(getNewYearSeasonKey(new Date(2027, 0, 10))).toBe('2026-2027');
    expect(getNewYearSeasonKey(new Date(2027, 0, 11))).toBeNull();
  });

  it('auto-activates Winter + New Year during Dec 24–Jan 10, allows per-season manual dismiss, and parses ?season= overrides', () => {
    const store = createMemoryStorage();
    const dec28 = new Date(2026, 11, 28);
    const jan5 = new Date(2027, 0, 5);
    const nextSeasonDec24 = new Date(2027, 11, 24);
    const july1 = new Date(2027, 6, 1);

    // 1. Inside Dec 24–Jan 10: auto-enabled!
    const initialHoliday = initWinterMode({ date: dec28, search: '', storage: store });
    expect(initialHoliday.winterEnabled).toBe(true);
    expect(initialHoliday.newYearDecor).toBe(true);
    expect(initialHoliday.seasonKey).toBe('2026-2027');

    // 2. Player manually disables via ❄️ -> stays disabled for the rest of 2026-2027 season (even on Jan 5!)
    const dismissed = toggleWinterMode({ date: dec28, storage: store });
    expect(dismissed.winterEnabled).toBe(false);
    expect(dismissed.newYearDecor).toBe(false);

    const jan5Check = initWinterMode({ date: jan5, search: '', storage: store });
    expect(jan5Check.winterEnabled).toBe(false);
    expect(jan5Check.newYearDecor).toBe(false);

    // 3. Next year's season (Dec 24, 2027) auto-activates fresh!
    const nextYear = initWinterMode({ date: nextSeasonDec24, search: '', storage: store });
    expect(nextYear.winterEnabled).toBe(true);
    expect(nextYear.newYearDecor).toBe(true);

    // 4. Outside holiday season (July 1): manual toggle enables Winter WITHOUT New Year decor
    const summerInit = initWinterMode({ date: july1, search: '', storage: store });
    expect(summerInit.winterEnabled).toBe(false);
    expect(summerInit.newYearDecor).toBe(false);

    const summerToggledOn = toggleWinterMode({ date: july1, storage: store });
    expect(summerToggledOn.winterEnabled).toBe(true);
    expect(summerToggledOn.newYearDecor).toBe(false);

    // 5. Query overrides
    expect(parseSeasonQueryOverride('?season=holiday')).toBe('holiday');
    expect(parseSeasonQueryOverride('?season=winter')).toBe('winter');
    expect(parseSeasonQueryOverride('?season=normal')).toBe('normal');
    const forcedHoliday = computeWinterVisualState(
      { manualWinter: false, dismissedHolidaySeason: null },
      july1,
      'holiday'
    );
    expect(forcedHoliday.winterEnabled).toBe(true);
    expect(forcedHoliday.newYearDecor).toBe(true);
  });
});

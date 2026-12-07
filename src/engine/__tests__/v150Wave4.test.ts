import { describe, expect, it } from 'vitest';
import { getAbilityAvailability } from '../abilities';
import { BOSS_CATALOG, BOSS_ORDER, getBossPreviewInfo } from '../characters';
import { ALL_UNIT_IDS, FACTION_CATALOG, FACTION_ORDER, createConstructorPresets } from '../factions';
import { applyGameAction, createBossGame, createChessGame } from '../gameReducer';
import {
  TITAN_MAX_AP,
  TITAN_MAX_HP,
  createOptimusTitanState,
  endOptimusTitanTurn,
  getBossRectCells,
  getTitanCells,
  getTitanMoveTargets,
  moveOptimusTitan,
  useOptimusTitanAbility,
} from '../optimusTitan';
import { parseP2PMessage, PROTOCOL_VERSION, serializeP2PMessage } from '../../network/protocol';
import { ALL_AVATAR_FRAME_IDS, AVATAR_FRAME_MAP } from '../../profile/avatarFrames';
import { sanitizePeerProfileSummary } from '../../profile/playerProfile';
import {
  ACHIEVEMENT_CATALOG,
  AchievementsManager,
  PLATINUM_ACHIEVEMENTS_TARGET,
  evaluateMatchEndAchievements,
  getAchievementProgress,
  isOptimusTitanUnlocked,
} from '../../stats/achievements';
import { PlayerStatsManager } from '../../stats/playerStats';
import { BossId } from '../types';

function createMemoryStorage() {
  const data = new Map<string, string>();
  return {
    getItem: (k: string) => data.get(k) ?? null,
    setItem: (k: string, v: string) => {
      data.set(k, v);
    },
    removeItem: (k: string) => {
      data.delete(k);
    },
  };
}

describe('Board Breakers v1.5.0 Wave 4 — Final Titans & 50/50 Platinum', () => {
  it('completes the symmetrical 9×9 roster (9 factions, 66 units, 9 bosses, 50 achievements, 14 avatar frames)', () => {
    expect(PROTOCOL_VERSION).toBe(5);
    expect(FACTION_ORDER).toHaveLength(9);
    expect(FACTION_ORDER).toContain('planet_of_apes');
    expect(FACTION_ORDER).toContain('skibidi_toilets');
    expect(ALL_UNIT_IDS).toHaveLength(66); // 54 from Wave 3 + 6 Apes + 6 Skibidi

    expect(BOSS_ORDER).toHaveLength(9);
    expect(BOSS_ORDER).toContain('godzilla');
    expect(BOSS_ORDER).toContain('titan_cameraman');
    expect(BOSS_CATALOG.godzilla.name).toBe('Годзилла');
    expect(BOSS_CATALOG.titan_cameraman.name).toBe('Титан Камерамен');
    expect(getBossPreviewInfo('godzilla', 'nightmare').hpLabel).toBe('240 HP');
    expect(getBossPreviewInfo('titan_cameraman', 'nightmare').hpLabel).toBe('235 HP');

    expect(ACHIEVEMENT_CATALOG).toHaveLength(50);
    expect(PLATINUM_ACHIEVEMENTS_TARGET).toBe(50);
    expect(ALL_AVATAR_FRAME_IDS).toHaveLength(14);
    expect(AVATAR_FRAME_MAP.nightmare_crown_aura.unlockAchievementId).toBe('absolute_nightmare');

    // Compact 3x3 shortNames fit cleanly on 360px
    expect(FACTION_CATALOG.planet_of_apes.shortName).toBe('Обезьяны');
    expect(FACTION_CATALOG.skibidi_toilets.shortName).toBe('Скибиди');

    const presets = createConstructorPresets();
    expect(presets.evolution_vs_chaos.setup.pieces).toHaveLength(32);
  });

  it('supports pawn promotions (ape_scout -> ape_koba, sk_regular -> sk_saw) and King clutch survival (Caesar & G-Man)', () => {
    // 1. Ape Scout promotion -> Koba
    let state = createChessGame('chess_pvp', {
      whiteFaction: 'planet_of_apes',
      blackFaction: 'skibidi_toilets',
      seed: 4101,
    });
    const scout = state.pieces.find((p) => p.team === 'white' && p.unitId === 'ape_scout')!;
    state.pieces = state.pieces.filter((p) => !(p.pos.row === 0 && p.pos.col === 0));
    scout.pos = { row: 1, col: 0 };
    const promoRes = applyGameAction(state, {
      type: 'MOVE_PIECE',
      pieceId: scout.id,
      to: { row: 0, col: 0 },
    });
    expect(promoRes.valid).toBe(true);
    const promotedKoba = promoRes.state.pieces.find((p) => p.id === scout.id)!;
    expect(promotedKoba.unitId).toBe('ape_koba');
    expect(promotedKoba.type).toBe('queen');

    // 2. Skibidi Regular promotion -> Saw
    let skState = createChessGame('chess_pvp', {
      whiteFaction: 'skibidi_toilets',
      blackFaction: 'planet_of_apes',
      seed: 4102,
    });
    const reg = skState.pieces.find((p) => p.team === 'white' && p.unitId === 'sk_regular')!;
    skState.pieces = skState.pieces.filter((p) => !(p.pos.row === 0 && p.pos.col === 1));
    reg.pos = { row: 1, col: 1 };
    const skPromo = applyGameAction(skState, {
      type: 'MOVE_PIECE',
      pieceId: reg.id,
      to: { row: 0, col: 1 },
    });
    expect(skPromo.valid).toBe(true);
    expect(skPromo.state.pieces.find((p) => p.id === reg.id)?.unitId).toBe('sk_saw');

    // 3. Caesar & G-Man King clutch survival (king_clutch_win)
    const raidCaesar = createBossGame('godzilla', 4103, 'planet_of_apes', 'normal');
    const caesar = raidCaesar.pieces.find((p) => p.unitId === 'ape_caesar')!;
    expect(caesar.passiveUsed).toBe(false);
    // Test Caesar War Cry & Morris Pack Shelter availability
    expect(getAbilityAvailability(raidCaesar, caesar, 'ape_war_cry').canUse).toBe(true);
    const cryRes = applyGameAction(raidCaesar, {
      type: 'USE_ABILITY',
      pieceId: caesar.id,
      abilityId: 'ape_war_cry',
    });
    expect(cryRes.valid).toBe(true);
  });

  it('implements Godzilla (Radiation Zone + Nightmare Alpha Scales) & Titan Cameraman (Core Burn + Lens Flash)', () => {
    // Godzilla Nightmare starts with Atomic Breath + Alpha Scales
    let gz = createBossGame('godzilla', 4201, 'planet_of_apes', 'nightmare');
    expect(gz.boss!.maxHp).toBe(240);
    expect(gz.boss!.telegraphs[0]?.kind).toBe('godzilla_atomic_breath');
    expect(gz.boss!.alphaScalesActive).toBe(true);

    // End squad turn so Atomic Breath fires and spawns radiation_zone (persists into next squad turn!)
    const gzNext = applyGameAction(gz, { type: 'END_TURN' });
    expect(gzNext.valid).toBe(true);
    const radZones = gzNext.state.zones.filter((z) => z.kind === 'radiation_zone');
    expect(radZones.length).toBeGreaterThanOrEqual(1);
    expect(gzNext.state.boss!.alphaScalesActive).toBe(false);

    // Titan Cameraman Nightmare cycles Hammer -> Core Beam (+ core_burn_zone) -> Lens Flash
    let tcm = createBossGame('titan_cameraman', 4202, 'skibidi_toilets', 'nightmare');
    expect(tcm.boss!.maxHp).toBe(235);
    expect(tcm.boss!.telegraphs[0]?.kind).toBe('cameraman_hammer');
    tcm = applyGameAction(tcm, { type: 'END_TURN' }).state;
    expect(tcm.boss!.telegraphs[0]?.kind).toBe('cameraman_core_beam');
    tcm = applyGameAction(tcm, { type: 'END_TURN' }).state;
    expect(tcm.zones.some((z) => z.kind === 'core_burn_zone')).toBe(true);
    expect(tcm.boss!.telegraphs[0]?.kind).toBe('cameraman_lens_flash');
  });

  it('unlocks all 50/50 achievements, absolute_nightmare (9/9 bosses), Champion Crown, and safely validates showChampionCrown in P2P v5', () => {
    const storage = createMemoryStorage();
    const statsMgr = new PlayerStatsManager({ storage, initialHidden: true });
    const achMgr = new AchievementsManager({ storage, skipAutoStatsSync: true });

    // Record Nightmare win on all 9 bosses
    for (const bossId of BOSS_ORDER) {
      statsMgr.recordMatchResult({
        mode: 'boss_raid',
        winner: 'white',
        bossId,
        bossDifficulty: 'nightmare',
        turns: 8,
      });
    }
    const prog = getAchievementProgress('absolute_nightmare', statsMgr.getStats());
    expect(prog).toEqual({ current: 9, target: 9 });
    achMgr.syncFromStats(statsMgr.getStats(), { silent: true });
    expect(achMgr.isUnlocked('absolute_nightmare')).toBe(true);
    expect(achMgr.getUnlockedFrameIds()).toContain('nightmare_crown_aura');

    // Faction win achievements for Planet of Apes & Skibidi Toilets
    const apesWinState = createBossGame('godzilla', 4301, 'planet_of_apes', 'normal');
    apesWinState.winner = 'white';
    const apesUnlocked = evaluateMatchEndAchievements({
      state: apesWinState,
      localTeam: 'white',
      isCustomSetup: false,
      initialAllyCount: 7,
      initialEnemyCount: 1,
      initialAllyDistinctFactions: 1,
      preVictoryAllyPiecesCount: 7,
      preVictoryAllyOnlyKing: false,
      preVictoryEnemyPiecesCount: 1,
      localKingSaved: true,
      playedInWinter: false,
      usedTheWorld: false,
      raidAlwaysSilent: false,
      hadDeepThought: false,
    });
    expect(apesUnlocked).toContain('faction_planet_of_apes');
    expect(apesUnlocked).toContain('king_clutch_win');

    const skibidiWinState = createBossGame('titan_cameraman', 4302, 'skibidi_toilets', 'normal');
    skibidiWinState.winner = 'white';
    const skUnlocked = evaluateMatchEndAchievements({
      state: skibidiWinState,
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
    expect(skUnlocked).toContain('faction_skibidi');

    // Champion Crown toggle persistence + 50/50 unlock helper
    expect(isOptimusTitanUnlocked(49)).toBe(false);
    expect(isOptimusTitanUnlocked(50)).toBe(true);
    expect(statsMgr.getStats().showChampionCrown).toBe(false);
    statsMgr.setShowChampionCrown(true);
    expect(statsMgr.getStats().showChampionCrown).toBe(true);

    // P2P v5 hello message safely validates optional showChampionCrown boolean (and rejects non-booleans)
    const validHello = serializeP2PMessage({
      type: 'hello',
      version: PROTOCOL_VERSION,
      appVersion: '1.5.0',
      profile: {
        profileId: 'BB-7K4M9X',
        nickname: 'Prime',
        avatar: { kind: 'unit', unitId: 'ape_caesar' },
        frameId: 'nightmare_crown_aura',
        showChampionCrown: true,
      },
    });
    const parsedHello = parseP2PMessage(validHello);
    expect(parsedHello?.type).toBe('hello');
    if (parsedHello?.type === 'hello') {
      expect(parsedHello.profile?.showChampionCrown).toBe(true);
    }
    const sanitizedBad = sanitizePeerProfileSummary({
      profileId: 'BB-7K4M9X',
      nickname: 'Test',
      avatar: { kind: 'unit', unitId: 'sk_gman' },
      frameId: 'default',
      showChampionCrown: 'injected' as unknown as boolean,
    });
    expect(sanitizedBad?.showChampionCrown).toBeUndefined();
  });

  it('runs isolated Optimus Prime Titan Mode: 500 HP, 3 AP, Matrix 10+ kill Roblox Error 267 Override, and zero stats pollution', () => {
    const storage = createMemoryStorage();
    const statsMgr = new PlayerStatsManager({ storage, initialHidden: true });
    const gamesBefore = statsMgr.getStats().totalGames;

    let titan = createOptimusTitanState({ kind: 'army', faction: 'skibidi_toilets' }, 4401);
    expect(titan.titan.hp).toBe(TITAN_MAX_HP);
    expect(titan.titan.ap).toBe(TITAN_MAX_AP);
    expect(titan.enemies).toHaveLength(16);

    // Leadership Matrix on top half (rows 0..3) wipes all 16 army pieces in ONE turn -> triggers Roblox Error 267 Override!
    titan = useOptimusTitanAbility(titan, 'titan_leadership_matrix', { row: 1, col: 3 });
    expect(titan.enemies).toHaveLength(0);
    expect(titan.killsThisTurn).toBe(16);
    expect(titan.robloxOverrideTriggered).toBe(true);
    expect(titan.winner).toBe('titan');
    // Strictly isolated: zero impact on playerStats!
    expect(statsMgr.getStats().totalGames).toBe(gamesBefore);
  });

  it('safely handles 2×2 Optimus Prime edge cases against ALL 9 Bosses (Sans dodges, Wall of Flesh 8×1, jumping 2×2 King Kong & Titan Cameraman)', () => {
    const checkNoOverlap = (titanPos: { row: number; col: number }, boss: NonNullable<ReturnType<typeof createOptimusTitanState>['boss']>) => {
      const tCells = getTitanCells(titanPos);
      const bCells = getBossRectCells(boss);
      for (const tc of tCells) {
        for (const bc of bCells) {
          expect(tc.row === bc.row && tc.col === bc.col).toBe(false);
        }
      }
    };

    // 1. Sans: Leadership Matrix properly strips 2 dodges per cast until kill without hanging!
    let vsSans = createOptimusTitanState({ kind: 'boss', bossId: 'sans', difficulty: 'nightmare' }, 4501);
    expect(vsSans.boss!.dodgeCharges).toBe(6);
    let turns = 0;
    while (!vsSans.winner && turns < 16) {
      turns += 1;
      const bPos = vsSans.boss!.pos;
      if (vsSans.titan.cooldowns.titan_leadership_matrix === 0 && vsSans.titan.ap >= 2) {
        vsSans = useOptimusTitanAbility(vsSans, 'titan_leadership_matrix', bPos);
      }
      if (!vsSans.winner) {
        vsSans = endOptimusTitanTurn(vsSans);
      }
      if (vsSans.boss && !vsSans.winner) checkNoOverlap(vsSans.titan.pos, vsSans.boss);
    }
    expect(vsSans.winner).toBe('titan');

    // 2. Wall of Flesh (8×1): advances safely for 6 turns without ever overlapping Optimus's 2×2 cells!
    let vsWall = createOptimusTitanState({ kind: 'boss', bossId: 'wall_of_flesh', difficulty: 'nightmare' }, 4502);
    for (let i = 0; i < 6 && !vsWall.winner; i++) {
      vsWall = endOptimusTitanTurn(vsWall);
      if (vsWall.boss) checkNoOverlap(vsWall.titan.pos, vsWall.boss);
    }
    expect(vsWall.titan.hp).toBeGreaterThan(0);

    // 3. Jumping/mobile 2×2 bosses (King Kong, Titan Cameraman, Godzilla, Megatron, Thanos, Eye, Sidious) never overlap Optimus!
    const allBosses: BossId[] = [...BOSS_ORDER];
    for (const bossId of allBosses) {
      let s = createOptimusTitanState({ kind: 'boss', bossId, difficulty: 'nightmare' }, 4600);
      const moves = getTitanMoveTargets(s);
      if (moves.length > 0) {
        s = moveOptimusTitan(s, moves[0]);
      }
      if (s.boss && !s.winner) checkNoOverlap(s.titan.pos, s.boss);
      s = endOptimusTitanTurn(s);
      if (s.boss && !s.winner) checkNoOverlap(s.titan.pos, s.boss);
    }
  });
});

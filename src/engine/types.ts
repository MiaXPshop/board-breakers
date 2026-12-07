export type Team = 'white' | 'black';

export type PieceType = 'king' | 'queen' | 'rook' | 'bishop' | 'knight' | 'pawn';

export type BoardSize = 6 | 8 | 10 | 12;

export type FactionId = 'crossover' | 'tf2' | 'madness' | 'star_wars' | 'black_order';

export type UnitId =
  // Crossover (6 base)
  | 'superman'
  | 'myers'
  | 'scorpion'
  | 'steve'
  | 'jotaro'
  | 'david'
  // TF2 Mercenaries (7)
  | 'tf2_scout'
  | 'tf2_spy'
  | 'tf2_engineer'
  | 'tf2_demoman'
  | 'tf2_sniper'
  | 'tf2_medic'
  | 'tf2_heavy'
  // Madness Combat Base (6 + promoted Grunt w/ Bat)
  | 'mc_grunt'
  | 'mc_grunt_bat'
  | 'mc_tank'
  | 'mc_hank'
  | 'mc_sanford'
  | 'mc_deimos'
  | 'mc_jebus'
  // Madness Combat Specials (9)
  | 'mc_tricky'
  | 'mc_auditor'
  | 'mc_spider'
  | 'mc_spark'
  | 'mc_phobos'
  | 'mc_gol3m'
  | 'mc_atp_sniper'
  | 'mc_bomber'
  | 'mc_clown'
  // Star Wars (6 — Darth Vader moved from Crossover + 5 new heroes)
  | 'sw_stormtrooper'
  | 'sw_chewbacca'
  | 'sw_maul'
  | 'vader'
  | 'sw_obiwan'
  | 'sw_yoda'
  // Black Order (6)
  | 'bo_outrider'
  | 'bo_cull'
  | 'bo_proxima'
  | 'bo_supergiant'
  | 'bo_corvus'
  | 'bo_ebony_maw';

export type AbilityId =
  // Crossover (original 8)
  | 'heat_vision'
  | 'undying'
  | 'shadow_step'
  | 'silent_slash'
  | 'get_over_here'
  | 'obsidian_block'
  | 'force_choke'
  | 'sandevistan'
  // Crossover v1.2.0 upgrades (5 passives + 5 second actives)
  | 'kryptonian_resilience'
  | 'frost_breath'
  | 'hellfire_trail'
  | 'fire_teleport'
  | 'diamond_armor'
  | 'tnt_blast'
  | 'sith_armor'
  | 'saber_throw'
  | 'cyber_implants'
  | 'arm_cannon'
  // Jotaro Kujo (Star Platinum) — Wave 1 v1.5.0
  | 'menacing_aura'
  | 'ora_rush'
  | 'star_platinum_the_world'
  // TF2 Mercenaries
  | 'tf2_double_dash'
  | 'tf2_disguise'
  | 'tf2_backstab'
  | 'tf2_build_turret'
  | 'tf2_detonate'
  | 'tf2_sticky_jump'
  | 'tf2_anchor_scope'
  | 'tf2_swap'
  | 'tf2_uber_charge'
  | 'tf2_spin_up'
  | 'tf2_minigun'
  // Madness Combat Base
  | 'mc_grunt_charge'
  | 'mc_grunt_bat_strike'
  | 'mc_ram'
  | 'mc_adrenaline'
  | 'mc_hook_jump'
  | 'mc_c4_blast'
  | 'mc_recoil'
  | 'mc_resurrect'
  | 'mc_salvation'
  // Madness Combat Specials
  | 'mc_tricky_toggle'
  | 'mc_tricky_phase'
  | 'mc_debt_mark'
  | 'mc_collect_debt'
  | 'mc_spin_web'
  | 'mc_collapse_web'
  | 'mc_chain_lightning'
  | 'mc_hypnosis'
  | 'mc_gol3m_plating'
  | 'mc_gol3m_fortify'
  | 'mc_gol3m_release'
  | 'mc_atp_aim'
  | 'mc_atp_fire'
  | 'mc_place_mine'
  | 'mc_detonate_mines'
  | 'mc_juggle'
  | 'mc_clown_aura'
  // Star Wars (15 new + Vader's 3 existing)
  | 'sw_imperial_drill'
  | 'sw_blaster_shot'
  | 'sw_suppressing_fire'
  | 'sw_wookiee_resilience'
  | 'sw_bowcaster'
  | 'sw_wookiee_roar'
  | 'sw_double_blade'
  | 'sw_saber_spin'
  | 'sw_dark_rage'
  | 'sw_soresu_master'
  | 'sw_force_push'
  | 'sw_jedi_guard'
  | 'sw_force_wisdom'
  | 'sw_ataru_leap'
  | 'sw_force_meditation'
  // Black Order (18)
  | 'bo_feral_rush'
  | 'bo_pounce_bite'
  | 'bo_reckless_charge'
  | 'bo_titan_plate'
  | 'bo_hammer_slam'
  | 'bo_chain_pull'
  | 'bo_apex_hunter'
  | 'bo_energy_spear'
  | 'bo_swift_lunge'
  | 'bo_mental_parasite'
  | 'bo_telepathic_stun'
  | 'bo_mind_siphon'
  | 'bo_immortal_glaive'
  | 'bo_cleaving_dash'
  | 'bo_shadow_strike'
  | 'bo_tk_barrier'
  | 'bo_tk_throw'
  | 'bo_shard_barrage';

export type RandomEventFrequency = 'off' | 'every_3' | 'every_2';

export type RandomEventId =
  | 'mine'
  | 'portal'
  | 'whirlwind'
  | 'fire'
  | 'freeze'
  | 'gift'
  | 'double_turn'
  | 'fog'
  | 'chickens'
  | 'swap'
  | 'black_hole'
  | 'turret_crate'
  | 'holiday'
  | 'flood'
  | 'cat_mutation';

export interface MatchModifiers {
  randomEvents: RandomEventFrequency;
  twoLives: boolean;
  madnessRules: boolean;
  /** Enables spawning Neutral Corpses after non-King kills (defaults to true for Madness faction / madnessRules). */
  corpsesEnabled?: boolean;
}

export const DEFAULT_MATCH_MODIFIERS: MatchModifiers = {
  randomEvents: 'off',
  twoLives: false,
  madnessRules: false,
  corpsesEnabled: false,
};

export interface CustomBoardSetup {
  boardSize: BoardSize;
  pieces: Array<{
    team: Team;
    unitId: UnitId;
    pos: Pos;
  }>;
  neutrals?: Array<{
    kind: 'corpse' | 'chicken';
    pos: Pos;
  }>;
}

export interface ChessMatchOptions {
  boardSize?: BoardSize;
  whiteFaction?: FactionId;
  blackFaction?: FactionId;
  modifiers?: MatchModifiers;
  customSetup?: CustomBoardSetup | null;
  seed?: number;
}

export type GameMode = 'chess_ai' | 'chess_pvp' | 'chess_online' | 'boss_raid';

export type BossId = 'eye_of_cthulhu' | 'wall_of_flesh' | 'sans' | 'sidious' | 'thanos';

export type BossDifficulty = 'normal' | 'nightmare';

export interface Pos {
  row: number;
  col: number;
}

export interface LastMoveInfo {
  from: Pos;
  to: Pos;
  kind?: 'move' | 'capture' | 'teleport' | 'swap';
  pieceId?: string;
}

export interface Piece {
  id: string;
  type: PieceType;
  unitId?: UnitId;
  faction?: FactionId;
  team: Team;
  pos: Pos;
  hp: number;
  maxHp: number;
  attack: number;
  cooldowns: Partial<Record<AbilityId, number>>;
  frozenTurns: number;
  passiveUsed: boolean;
  hasMoved: boolean;
  hasActedThisTurn: boolean;
  sandevistanActive: boolean;
  sandevistanMovesLeft: number;

  // v1.2.0 Combat, Faction & Modifier status fields (all optional for full backward compat)
  facing?: Pos; // unit vector of last move (default forward), used by TF2 Spy Backstab
  lives?: number;
  maxLives?: number;
  stunnedTurns?: number;
  invulnerableTurns?: number; // Holiday event / temporary invulnerability
  disguisedTurns?: number; // TF2 Spy disguise (immune except explosions)
  stickyJumpReady?: boolean; // TF2 Demoman prep -> next turn 3+1 jump
  stickyJumpUsed?: boolean;
  sniperAnchored?: boolean; // TF2 Sniper full-board shot next turn
  heavySpunUp?: boolean; // TF2 Heavy moved last turn -> cannot move this turn, attack only
  adrenalineActive?: boolean; // Madness Hank +1 jump range after capture
  trickyPhase?: 'clown' | 'demon'; // Madness Tricky phase
  trickyReviveUsed?: boolean;
  trickyToggledThisTurn?: boolean;
  debtMarkedBy?: string | null; // Auditor piece id
  noAttackTurns?: number; // Auditor converted target / Spider web stage 2
  webbedStage?: 0 | 1 | 2; // Spider web: 1 = cannot move/act, 2 = can move, cannot attack
  sparkCharges?: number; // Madness Spark chain lightning charges (max 2)
  hypnotizedDir?: Pos | null; // Phobos hypnosis forced move vector
  hypnotizedBy?: string | null;
  mindControlledBy?: Team | null;
  mindControlTurns?: number;
  originalTeam?: Team;
  armorStacks?: number; // GOL3M armor (0..3)
  sniperAimLine?: { dir: Pos; cells: Pos[] } | null; // A.T.P. Sniper sight line
  reloadTurns?: number; // A.T.P. Sniper miss reload penalty
  bloodTrappedTurns?: number; // Madness Rules bloodstain (cannot retreat)
  furyActive?: boolean; // Madness Rules Fury or Holiday (pending 2-move chain for 1 turn)
  extraMovesLeft?: number; // Remaining chained moves for non-Sandevistan sources (Holiday / Madness Rage)
  extraMoveSource?: 'event_holiday' | 'madness_rage' | null;
  kryptonPassiveCd?: number; // Superman Kryptonian Resilience 4-turn passive CD
  sithArmorCd?: number; // Vader Sith Armor 3-turn passive CD
  menacingShieldCd?: number; // Jotaro Menacing (ゴゴゴ) 3-turn passive CD
  catMutationTurns?: number; // Mewgenics Cat Mutation event remaining turns
  catShieldActive?: boolean; // Mewgenics Cat Mutation 1-hit survival shield
  karmaDamage?: number; // Sans Nightmare Karma (KR) delayed damage at start of next squad turn
  // Wave 2 v1.5.0 Star Wars, Black Order & Canonical Boss Allies
  isBossAlly?: boolean; // Canonical faction lieutenant fighting on the Boss's side in Boss Raid
  imperialDrillCd?: number; // Stormtrooper Imperial Drill 3-turn passive CD
  soresuCd?: number; // Obi-Wan Soresu Master 3-turn passive CD
  damageShieldTurns?: number; // Obi-Wan Jedi Guard -70% boss hit shield
  glaiveReviveUsed?: boolean; // Corvus Glaive 1-time Immortal Glaive survival
}

export interface Obstacle {
  id: string;
  pos: Pos;
  owner: Team | 'neutral';
  turnsRemaining: number;
  kind?: 'obsidian' | 'turret' | 'reality_debris';
  sourcePieceId?: string;
}

export type BoardZoneKind =
  | 'hellfire'
  | 'web'
  | 'mine'
  | 'blood'
  | 'portal'
  | 'fire_telegraph'
  | 'fire_active'
  | 'ice'
  | 'black_hole'
  | 'gift'
  | 'turret_crate'
  | 'sniper_sight'
  | 'scorched_lava'
  | 'electrified_tile';

export interface BoardZone {
  id: string;
  kind: BoardZoneKind;
  pos: Pos;
  owner?: Team | 'neutral';
  sourcePieceId?: string;
  turnsRemaining: number;
  pairId?: string;
  radius?: number;
}

export interface NeutralEntity {
  id: string;
  kind: 'corpse' | 'chicken';
  name: string;
  pos: Pos;
  turnsRemaining: number;
  hp: number;
  maxHp: number;
  /** Prevents a newly spawned Corpse from acting & losing a turn on the exact turn it spawned */
  justSpawned?: boolean;
  /** True after a player spends a turn commanding/sicking this Corpse — prevents wild wander/attack at end of round */
  tamedThisTurn?: boolean;
  /** Team that commanded this Corpse in the current round */
  tamedByTeam?: Team | null;
}

export interface PendingRevive {
  id: string;
  piece: Piece;
  turnsRemaining: number;
  preferredPos: Pos;
}

export interface FallenPieceRecord {
  team: Team;
  type: PieceType;
  unitId: UnitId;
  faction: FactionId;
}

export interface Minion {
  id: string;
  name: string;
  kind: 'servant_of_cthulhu';
  pos: Pos;
  hp: number;
  maxHp: number;
  attack: number;
  frozenTurns: number;
}

export type TelegraphKind =
  | 'eye_lunge'
  | 'eye_dash'
  | 'wall_laser'
  | 'wall_advance'
  | 'gaster_beam'
  | 'sidious_lightning'
  | 'thanos_power'
  | 'thanos_space'
  | 'thanos_reality';

export interface TelegraphZone {
  id: string;
  kind: TelegraphKind;
  cells: Pos[];
  damage: number;
  label: string;
  axis?: 'row' | 'col';
  lineIndex?: number;
  direction?: 'left' | 'right' | 'up' | 'down';
}

export interface BossState {
  id: BossId;
  difficulty?: BossDifficulty;
  name: string;
  subtitle: string;
  pos: Pos; // top-left corner of boss hitbox
  width: number;
  height: number;
  hp: number;
  maxHp: number;
  phase: 1 | 2;
  dodgeCharges: number;
  maxDodgeCharges: number;
  turnsUntilAdvance: number;
  nextIntentText: string;
  telegraphs: TelegraphZone[];
  turnCounter: number;
  bossDamagedThisRound?: boolean;
  // Wave 2 Boss fields (Thanos Snap / Stun / Stone Cycle & Sidious reinforcements)
  snapState?: 'idle' | 'charging' | 'interrupted' | 'fired';
  snapTurnsLeft?: number;
  snapDamageRequired?: number;
  snapDamageTaken?: number;
  stunnedTurns?: number;
  stoneCycleIndex?: number;
  phase2ReinforcementSpawned?: boolean;
}

export type LogTone =
  | 'info'
  | 'ability'
  | 'damage'
  | 'boss'
  | 'warning'
  | 'victory'
  | 'defeat';

export interface CombatLogEntry {
  id: string;
  turn: number;
  text: string;
  tone: LogTone;
}

export type SfxName =
  | 'move'
  | 'capture'
  | 'laser'
  | 'harpoon'
  | 'obsidian'
  | 'choke'
  | 'sandevistan'
  | 'shadowStep'
  | 'silentSlash'
  | 'revive'
  | 'bossHit'
  | 'dodge'
  | 'bossLaser'
  | 'bossRoar'
  | 'victory'
  | 'defeat'
  | 'uiClick'
  | 'iceFreeze'
  | 'explosion'
  | 'sniperShot'
  | 'armCannon'
  | 'minigun'
  | 'lightning'
  | 'webSnap'
  | 'disguise'
  | 'hypnosis'
  | 'waterWind'
  | 'buffFestive'
  | 'corpseBite';

export type VfxBeamKind =
  | 'laser'
  | 'harpoon'
  | 'choke'
  | 'gaster'
  | 'wall_laser'
  | 'eye_dash'
  | 'shadow_step'
  | 'silent_slash'
  | 'frost_cone'
  | 'fire_trail'
  | 'saber_throw'
  | 'arm_cannon'
  | 'speed_dash'
  | 'backstab_slash'
  | 'turret_tracer'
  | 'sniper_shot'
  | 'minigun_burst'
  | 'medic_beam'
  | 'chain_lightning'
  | 'dark_tether'
  | 'hypnosis_wave'
  | 'web_strand'
  | 'flood_wave'
  | 'corpse_lunge'
  | 'ora_rush'
  | 'blaster_bolt'
  | 'force_push'
  | 'force_lightning'
  | 'glaive_slash'
  | 'energy_spear'
  | 'chain_pull';

export type VfxBurstKind =
  | 'obsidian'
  | 'revive'
  | 'freeze'
  | 'sandevistan'
  | 'shadow_step'
  | 'silent_slash'
  | 'hit'
  | 'phase2'
  | 'explosion'
  | 'hellfire'
  | 'disguise_smoke'
  | 'turret_deploy'
  | 'sticky_jump'
  | 'medic_heal'
  | 'holy_halo'
  | 'phase_shift'
  | 'web_collapse'
  | 'armor_fortify'
  | 'clown_chaos'
  | 'corpse_bite'
  | 'whirlwind'
  | 'black_hole'
  | 'confetti'
  | 'fog_shroud'
  | 'portal_warp'
  | 'time_stop'
  | 'menacing'
  | 'cat_mutation'
  | 'infinity_snap'
  | 'reality_warp'
  | 'jedi_guard';

export type FloatingColor = 'cyan' | 'red' | 'amber' | 'violet' | 'lime' | 'white';

export type GameEvent =
  | {
      type: 'move';
      pieceId: string;
      from: Pos;
      to: Pos;
      sandevistan?: boolean;
      teleport?: boolean;
    }
  | {
      type: 'bounce_attack';
      pieceId: string;
      from: Pos;
      target: Pos;
      sandevistan?: boolean;
    }
  | {
      type: 'capture';
      pos: Pos;
      victimType: PieceType;
      attackerType: PieceType;
      victimUnitId?: UnitId;
      attackerUnitId?: UnitId;
    }
  | {
      type: 'damage';
      pos: Pos;
      amount: number;
      targetKind: 'hero' | 'boss' | 'minion';
      label?: string;
    }
  | {
      type: 'floating_text';
      pos: Pos;
      text: string;
      color: FloatingColor;
    }
  | {
      type: 'vfx_beam';
      kind: VfxBeamKind;
      from: Pos;
      to: Pos;
      width?: number;
    }
  | {
      type: 'vfx_burst';
      kind: VfxBurstKind;
      pos: Pos;
    }
  | {
      type: 'boss_dodge';
      from: Pos;
      to: Pos;
      remainingDodges: number;
    }
  | {
      type: 'boss_hit';
      bossId: BossId;
      pos: Pos;
      damage: number;
    }
  | {
      type: 'boss_phase';
      bossId: BossId;
      phase: 2;
      pos: Pos;
    }
  | {
      type: 'sound';
      sfx: SfxName;
    }
  | {
      type: 'game_over';
      winner: 'white' | 'black' | 'boss';
      reason: string;
    };

export interface BattleStats {
  turns: number;
  damageDealt: number;
  abilitiesUsed: number;
  enemiesDefeated: number;
}

export interface TeamMatchStats {
  captures: number;
  abilitiesUsed: number;
  abilityCounts: Partial<Record<AbilityId, number>>;
  livesLost: number;
  furyTriggers: number;
  kingSaves: number;
}

export interface MatchStats {
  startedAt: number;
  endedAt: number | null;
  randomEventsTriggered: number;
  eventCounts: Partial<Record<RandomEventId, number>>;
  byTeam: Record<Team, TeamMatchStats>;
}

export type ExtraActionSource =
  | 'sandevistan'
  | 'event_double_turn'
  | 'event_holiday'
  | 'madness_rage';

export interface GameState {
  mode: GameMode;
  bossDifficulty?: BossDifficulty;
  boardSize: BoardSize;
  factions: { white: FactionId; black: FactionId };
  modifiers: MatchModifiers;
  turnNumber: number;
  activeTeam: Team;
  pieces: Piece[];
  obstacles: Obstacle[];
  zones: BoardZone[];
  neutrals: NeutralEntity[];
  pendingRevives: PendingRevive[];
  fallenPieces: FallenPieceRecord[];
  minions: Minion[];
  boss: BossState | null;
  actionPoints: number;
  maxActionPoints: number;
  lockedPieceId: string | null;
  extraActionSource: ExtraActionSource | null;
  inCheckTeam: Team | null;
  lastMove: LastMoveInfo | null;
  winner: 'white' | 'black' | 'boss' | null;
  winReason: string | null;
  log: CombatLogEntry[];
  stats: BattleStats;
  matchStats: MatchStats;
  rngSeed: number;
  rngState: number;
  nextIdCounter: number;
  turnsUntilNextEvent: number;
  lastEventId: RandomEventId | null;
  fogTurns: number;
  extraTurnTeam: Team | null;
  consecutiveLosses: { white: number; black: number };
}

export interface MoveOption {
  to: Pos;
  isAttack: boolean;
  targetKind?: 'piece' | 'boss' | 'minion' | 'obstacle' | 'neutral';
  requiresPromotionChoice?: boolean;
}

export type GameAction =
  | { type: 'MOVE_PIECE'; pieceId: string; to: Pos; promotionUnitId?: UnitId }
  | {
      type: 'USE_ABILITY';
      pieceId: string;
      abilityId: AbilityId;
      target?: Pos;
      secondaryTarget?: Pos;
    }
  | { type: 'LURE_CORPSE'; neutralId: string; to: Pos }
  | { type: 'END_TURN' };

export interface ActionResult {
  state: GameState;
  events: GameEvent[];
  valid: boolean;
}

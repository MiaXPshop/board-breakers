export type Team = 'white' | 'black';

export type PieceType = 'king' | 'queen' | 'rook' | 'bishop' | 'knight' | 'pawn';

export type BoardSize = 6 | 8 | 10 | 12;

export type FactionId =
  | 'crossover'
  | 'tf2'
  | 'madness'
  | 'star_wars'
  | 'black_order'
  | 'avengers'
  | 'cybertron'
  | 'planet_of_apes'
  | 'skibidi_toilets';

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
  | 'bo_ebony_maw'
  // Avengers (6) — Wave 3 v1.5.0
  | 'av_antman'
  | 'av_hulk'
  | 'av_spiderman'
  | 'av_strange'
  | 'av_thor'
  | 'av_ironman'
  // Cybertron (6 playable + 1 Raid NPC Ally) — Wave 3 v1.5.0
  | 'cyb_vehicon'
  | 'cyb_ironhide'
  | 'cyb_bumblebee'
  | 'cyb_starscream'
  | 'cyb_shockwave'
  | 'cyb_soundwave'
  | 'npc_optimus_prime'
  // Planet of the Apes (6) — Wave 4 v1.5.0
  | 'ape_scout'
  | 'ape_morris'
  | 'ape_rocket'
  | 'ape_noa'
  | 'ape_koba'
  | 'ape_caesar'
  // Skibidi Toilets (6) — Wave 4 v1.5.0
  | 'sk_regular'
  | 'sk_armored'
  | 'sk_glitch'
  | 'sk_scientist'
  | 'sk_saw'
  | 'sk_gman';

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
  | 'bo_shard_barrage'
  // Avengers (18) — Wave 3 v1.5.0
  | 'av_quantum_shrink'
  | 'av_micro_strike'
  | 'av_giant_push'
  | 'av_gamma_rage'
  | 'av_hulk_smash'
  | 'av_gamma_leap'
  | 'av_spider_sense'
  | 'av_web_yank'
  | 'av_web_swing'
  | 'av_cloak_levitation'
  | 'av_sling_portal'
  | 'av_mirror_strike'
  | 'av_god_of_thunder'
  | 'av_mjolnir_throw'
  | 'av_stormbreaker'
  | 'av_nano_armor'
  | 'av_repulsor_volley'
  | 'av_unibeam'
  // Cybertron (18) + NPC Optimus Prime (3) — Wave 3 v1.5.0
  | 'cyb_drone_formation'
  | 'cyb_plasma_shot'
  | 'cyb_afterburner'
  | 'cyb_heavy_chassis'
  | 'cyb_twin_cannons'
  | 'cyb_bastion_guard'
  | 'cyb_nimble_scout'
  | 'cyb_stinger_dash'
  | 'cyb_transform_shift'
  | 'cyb_air_superiority'
  | 'cyb_null_ray'
  | 'cyb_airstrike'
  | 'cyb_cold_logic'
  | 'cyb_orbital_beam'
  | 'cyb_logic_disrupt'
  | 'cyb_acoustic_barrier'
  | 'cyb_sonic_wave'
  | 'cyb_cassette_deploy'
  | 'npc_matrix_leadership'
  | 'npc_energon_axe'
  | 'npc_ion_blaster'
  // Planet of the Apes (18) — Wave 4 v1.5.0
  | 'ape_pack_stealth'
  | 'ape_spear_throw'
  | 'ape_flank_leap'
  | 'ape_wise_bastion'
  | 'ape_crushing_slam'
  | 'ape_pack_shelter'
  | 'ape_loyal_bond'
  | 'ape_ambush_pounce'
  | 'ape_fierce_onslaught'
  | 'ape_eagle_eye'
  | 'ape_eagle_strike'
  | 'ape_tactical_regroup'
  | 'ape_ruthless_fury'
  | 'ape_rifle_burst'
  | 'ape_treacherous_lunge'
  | 'ape_together_strong'
  | 'ape_war_cry'
  | 'ape_leader_spear'
  // Skibidi Toilets (18) — Wave 4 v1.5.0
  | 'sk_relentless_rush'
  | 'sk_headbutt_ram'
  | 'sk_disorient_screech'
  | 'sk_steel_cistern'
  | 'sk_breach_ram'
  | 'sk_perimeter_defense'
  | 'sk_hyperspeed'
  | 'sk_glitch_teleport'
  | 'sk_lightning_ricochet'
  | 'sk_cyber_mod'
  | 'sk_acid_emitter'
  | 'sk_paralyze_pulse'
  | 'sk_circular_saws'
  | 'sk_saw_whirlwind'
  | 'sk_cleaving_dash'
  | 'sk_titan_resilience'
  | 'sk_dual_eye_lasers'
  | 'sk_command_roar';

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

export type BossId =
  | 'eye_of_cthulhu'
  | 'wall_of_flesh'
  | 'sans'
  | 'sidious'
  | 'thanos'
  | 'megatron'
  | 'king_kong'
  | 'godzilla'
  | 'titan_cameraman';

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
  damageShieldTurns?: number; // Obi-Wan Jedi Guard / Ironhide Bastion damage reduction shield
  glaiveReviveUsed?: boolean; // Corvus Glaive 1-time Immortal Glaive survival
  // Wave 3 v1.5.0 Avengers, Cybertron & Autonomous NPC Player Ally (Optimus Prime)
  isPlayerAlly?: boolean; // Autonomous NPC fighting on the player's side (cannot be manually controlled)
  matrixCharge?: number; // NPC Optimus Prime Matrix of Leadership charge (fires at 3)
  spiderSenseCd?: number; // Spider-Man Spider Sense 3-turn passive CD
  mysticShieldCd?: number; // Doctor Strange Mystic Shield 3-turn passive CD
  vehiconShieldCd?: number; // Vehicon Drone Formation 3-turn passive CD
  beeDodgeCd?: number; // Bumblebee Nimble Scout 3-turn passive CD
  // Wave 4 v1.5.0 Planet of the Apes & Skibidi Toilets
  apeStealthCd?: number; // Ape Scout Pack Stealth 3-turn passive CD
  glitchDodgeCd?: number; // Glitch Skibidi Hyperspeed 3-turn passive CD
  caesarRallyTurns?: number; // Caesar War Cry empowered strike turns
  // Polish Pass 5A v1.5.0: 2x2 NPC Allied Titan & Signature Faction Statuses
  width?: number; // Multi-tile piece width (e.g. 2 for 2x2 NPC Optimus Prime)
  height?: number; // Multi-tile piece height (e.g. 2 for 2x2 NPC Optimus Prime)
  forceReflectTurns?: number; // Obi-Wan Force Reflection stance (reflects 1st ranged hit/telegraph)
  glaiveCurseTurns?: number; // Corvus Glaive Curse (+30% damage / strips shields)
  quantumRealmTurns?: number; // Ant-Man Quantum Realm (miniature & invulnerable 1 turn)
  quantumEmpowered?: boolean; // Ant-Man Giant-Man bonus strike after emerging from Quantum Realm
  eagleMarkTurns?: number; // Noa Eagle Mark (+35% damage from all allies for 2 turns)
  kobaCounterTurns?: number; // Koba ferocious counter-attack stance
  packOnslaughtTurns?: number; // Caesar Pack Onslaught (+6 bonus damage / surge)
}

export interface Obstacle {
  id: string;
  pos: Pos;
  owner: Team | 'neutral';
  turnsRemaining: number;
  kind?: 'obsidian' | 'turret' | 'reality_debris' | 'boulder';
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
  | 'electrified_tile'
  | 'emp_zone'
  | 'radiation_zone'
  | 'core_burn_zone'
  // Polish Pass 5A v1.5.0: Interactive Faction Board Zones
  | 'overwatch_sector'
  | 'strange_portal'
  | 'spider_web'
  | 'shattered_ground'
  | 'airstrike_telegraph'
  | 'logic_mine'
  | 'laserbeak_drone'
  | 'glitch_hologram'
  | 'acid_pool'
  | 'saw_bleed_strip';

export interface BoardZone {
  id: string;
  kind: BoardZoneKind;
  pos: Pos;
  owner?: Team | 'neutral';
  sourcePieceId?: string;
  turnsRemaining: number;
  pairId?: string;
  radius?: number;
  damage?: number;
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
  | 'thanos_reality'
  | 'megatron_fusion'
  | 'kong_leap'
  | 'kong_boulder'
  | 'kong_axe'
  | 'godzilla_atomic_breath'
  | 'godzilla_tail_sweep'
  | 'godzilla_thermonuclear'
  | 'cameraman_hammer'
  | 'cameraman_core_beam'
  | 'cameraman_lens_flash';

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
  // Wave 3 Boss fields (Megatron Cyber-Shield & King Kong Battle Axe cycle)
  cyberShieldTurns?: number;
  kongAxeCooldown?: number;
  // Wave 4 Boss fields (Godzilla Alpha Scales)
  alphaScalesActive?: boolean;
  // Polish Pass 5A v1.5.0 Boss Debuffs
  eagleMarkTurns?: number; // Noa Eagle Mark (+35% damage taken from all allies for 2 turns)
  glaiveCurseTurns?: number; // Corvus Glaive Curse (+30% damage taken for 2 turns)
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

export type CharacterSfxCue =
  // TF2 Heavy & Mercs
  | 'heavy_spinup'
  | 'heavy_minigun'
  | 'heavy_sandvich'
  | 'tf2_turret_fire'
  // Star Wars
  | 'sw_saber_blue'
  | 'sw_saber_red'
  | 'sw_saber_green'
  | 'sw_blaster'
  | 'sw_chewbacca'
  | 'sw_force'
  // Black Order
  | 'bo_telekinesis'
  | 'bo_psychic'
  | 'bo_glaive'
  | 'bo_chain_hammer'
  | 'bo_spear'
  | 'bo_feral'
  // Avengers
  | 'av_repulsor'
  | 'av_unibeam'
  | 'av_thor_thunder'
  | 'av_hulk_smash'
  | 'av_spider_thwip'
  | 'av_strange_portal'
  | 'av_antman_quantum'
  // Cybertron & Optimus
  | 'cyb_transform'
  | 'cyb_soundwave'
  | 'cyb_shockwave'
  | 'cyb_starscream'
  | 'cyb_ironhide'
  | 'optimus_axe'
  | 'optimus_matrix'
  // Planet of the Apes
  | 'ape_spear'
  | 'ape_eagle_screech'
  | 'ape_war_cry'
  | 'ape_morris_barrier'
  | 'ape_koba_rifle'
  // Skibidi Toilets
  | 'sk_saw'
  | 'sk_glitch'
  | 'sk_acid'
  | 'sk_gman_laser'
  | 'sk_ram'
  // All 9 Bosses
  | 'boss_eye'
  | 'boss_wall'
  | 'boss_sans'
  | 'boss_sidious'
  | 'boss_thanos_snap'
  | 'boss_megatron'
  | 'boss_kong'
  | 'boss_godzilla'
  | 'boss_titan_cameraman';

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
  | 'chain_pull'
  | 'matrix_beam'
  | 'unibeam'
  | 'mjolnir_throw'
  | 'orbital_beam'
  | 'sonic_wave'
  | 'fusion_cannon'
  | 'atomic_breath'
  | 'core_beam'
  // Polish Pass 5A v1.5.0 Signature Faction Beams
  | 'blaster_red'
  | 'blaster_purple'
  | 'bowcaster_bolt'
  | 'saber_blue_arc'
  | 'saber_red_arc'
  | 'saber_green_arc'
  | 'dark_chain'
  | 'psychic_beam'
  | 'glaive_gold_arc'
  | 'telekinesis_throw'
  | 'spider_web_line'
  | 'thor_chain_lightning'
  | 'ironman_unibeam'
  | 'transform_drift'
  | 'airstrike_run'
  | 'twin_cannons'
  | 'shockwave_orbital'
  | 'soundwave_sonic'
  | 'eagle_dive'
  | 'ape_spear'
  | 'koba_tracer_burst'
  | 'rgb_glitch_beam'
  | 'saw_spark_trail'
  | 'gman_dual_laser';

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
  | 'jedi_guard'
  | 'matrix_burst'
  | 'gamma_smash'
  | 'boulder_break'
  | 'emp_pulse'
  | 'cyber_shield'
  | 'sonic_pulse'
  | 'thermonuclear'
  | 'lens_flash'
  | 'saw_whirl'
  | 'war_cry'
  // Polish Pass 5A v1.5.0 Signature Faction Bursts
  | 'saber_whirl_red'
  | 'force_reflect'
  | 'force_push_wave'
  | 'psychic_ring'
  | 'cull_impact'
  | 'glaive_curse'
  | 'quantum_shrink'
  | 'strange_portal_rune'
  | 'hulk_smash_wave'
  | 'bifrost_strike'
  | 'morris_barrier'
  | 'koba_counter'
  | 'caesar_war_cry'
  | 'pack_aura'
  | 'rgb_glitch_burst'
  | 'acid_splash'
  | 'saw_spark_burst';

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
      unitId?: UnitId;
      abilityId?: AbilityId;
      bossId?: BossId;
      cue?: CharacterSfxCue;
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

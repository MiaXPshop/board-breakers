export type Team = 'white' | 'black';

export type PieceType = 'king' | 'queen' | 'rook' | 'bishop' | 'knight' | 'pawn';

export type AbilityId =
  | 'heat_vision'
  | 'undying'
  | 'shadow_step'
  | 'silent_slash'
  | 'get_over_here'
  | 'obsidian_block'
  | 'force_choke'
  | 'sandevistan';

export type GameMode = 'chess_ai' | 'chess_pvp' | 'chess_online' | 'boss_raid';

export type BossId = 'eye_of_cthulhu' | 'wall_of_flesh' | 'sans';

export interface Pos {
  row: number;
  col: number;
}

export interface Piece {
  id: string;
  type: PieceType;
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
}

export interface Obstacle {
  id: string;
  pos: Pos;
  owner: Team;
  turnsRemaining: number;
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
  | 'gaster_beam';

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
  | 'uiClick';

export type FloatingColor = 'cyan' | 'red' | 'amber' | 'violet' | 'lime' | 'white';

export type GameEvent =
  | {
      type: 'move';
      pieceId: string;
      from: Pos;
      to: Pos;
      sandevistan?: boolean;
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
      kind:
        | 'laser'
        | 'harpoon'
        | 'choke'
        | 'gaster'
        | 'wall_laser'
        | 'eye_dash'
        | 'shadow_step'
        | 'silent_slash';
      from: Pos;
      to: Pos;
      width?: number;
    }
  | {
      type: 'vfx_burst';
      kind:
        | 'obsidian'
        | 'revive'
        | 'freeze'
        | 'sandevistan'
        | 'shadow_step'
        | 'silent_slash'
        | 'hit'
        | 'phase2';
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

export interface GameState {
  mode: GameMode;
  turnNumber: number;
  activeTeam: Team;
  pieces: Piece[];
  obstacles: Obstacle[];
  minions: Minion[];
  boss: BossState | null;
  actionPoints: number;
  maxActionPoints: number;
  lockedPieceId: string | null;
  inCheckTeam: Team | null;
  winner: 'white' | 'black' | 'boss' | null;
  winReason: string | null;
  log: CombatLogEntry[];
  stats: BattleStats;
  rngState: number;
  nextIdCounter: number;
}

export interface MoveOption {
  to: Pos;
  isAttack: boolean;
  targetKind?: 'piece' | 'boss' | 'minion';
}

export type GameAction =
  | { type: 'MOVE_PIECE'; pieceId: string; to: Pos }
  | { type: 'USE_ABILITY'; pieceId: string; abilityId: AbilityId; target?: Pos }
  | { type: 'END_TURN' };

export interface ActionResult {
  state: GameState;
  events: GameEvent[];
  valid: boolean;
}

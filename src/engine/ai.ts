import { getAbilityAvailability, getSecondaryAbilityTargets } from './abilities';
import { chebyshevDist, getBoardSize, getPieceAt, manhattanDist } from './board';
import {
  getAbilityCooldown,
  getActiveAbilities,
  getPieceDef,
} from './characters';
import { isKingUnit } from './factions';
import { applyGameAction } from './gameReducer';
import { computeRawMoves, getLegalMoves, isKingThreatened } from './moves';
import { GameAction, GameState, Piece, Team } from './types';

/**
 * Tactical AI for Board Breakers v1.2.0:
 * Supports dynamic NxN boards (6x6..12x12), all 3 factions (Crossover upgraded, TF2, Madness Combat),
 * active abilities, and softlock-safe END_TURN fallback.
 */
export function chooseAiAction(state: GameState, teamOverride?: Team): GameAction | null {
  if (state.winner) return null;
  if (!teamOverride && (state.mode !== 'chess_ai' || state.activeTeam !== 'black')) {
    return null;
  }

  const aiTeam: Team = teamOverride ?? 'black';
  if (state.activeTeam !== aiTeam) return null;

  const candidates = generateCandidateActions(state, aiTeam);
  if (candidates.length === 0) {
    // Softlock guard: always safely skip turn when no move or ability is available!
    return { type: 'END_TURN' };
  }

  let bestScore = -Infinity;
  let bestAction: GameAction = candidates[0];

  for (const action of candidates) {
    const res = applyGameAction(state, action);
    if (!res.valid) continue;

    // Immediate winning move!
    if (res.state.winner === aiTeam) {
      return action;
    }

    let score: number;
    if (res.state.activeTeam === aiTeam && res.state.lockedPieceId) {
      score = evaluateSandevistanContinuation(res.state, aiTeam, 2);
    } else if (res.state.activeTeam === aiTeam) {
      // Free toggle (e.g. Tricky phase switch) or double turn
      score = evaluateBoard(res.state, aiTeam) + 12;
    } else {
      score = evaluateAfterOpponentReply(res.state, aiTeam);
    }

    score += evaluateAbilityActionBonus(state, res.state, action, aiTeam);

    const mix = ((actionHash(action) ^ (state.rngState & 0xffff)) + state.turnNumber * 31) >>> 0;
    score += (mix % 17) * 0.75;

    if (score > bestScore) {
      bestScore = score;
      bestAction = action;
    }
  }

  return bestAction;
}

function generateCandidateActions(state: GameState, team: Team): GameAction[] {
  const actions: GameAction[] = [];
  const boardSize = getBoardSize(state);
  const teamPieces = state.pieces.filter(
    (p) =>
      p.team === team &&
      p.frozenTurns === 0 &&
      (p.stunnedTurns ?? 0) === 0 &&
      (p.reloadTurns ?? 0) === 0 &&
      p.webbedStage !== 1
  );
  const enemies = state.pieces.filter((p) => p.team !== team);
  const kingInDanger = isKingThreatened(state, team);
  const isDense = boardSize >= 10;

  for (const piece of teamPieces) {
    if (state.lockedPieceId && state.lockedPieceId !== piece.id) continue;

    const moves = getLegalMoves(state, piece);
    for (const m of moves) {
      actions.push({
        type: 'MOVE_PIECE',
        pieceId: piece.id,
        to: m.to,
        promotionUnitId: m.requiresPromotionChoice ? 'mc_tricky' : undefined,
      });
    }

    const activeAbilities = getActiveAbilities(piece);
    for (const abDef of activeAbilities) {
      const ab = getAbilityAvailability(state, piece, abDef.id);
      if (!ab.canUse) continue;

      if (ab.isSelfCast) {
        if (abDef.id === 'sandevistan') {
          const advance = team === 'black' ? piece.pos.row : boardSize - 1 - piece.pos.row;
          const canCaptureNow = moves.some((m) => m.isAttack);
          const centerCol = Math.floor(boardSize / 2);
          const isLeadPawn =
            advance >= 3 || (advance >= 1 && Math.abs(piece.pos.col - centerCol) <= 1);
          if (canCaptureNow || isLeadPawn) {
            actions.push({ type: 'USE_ABILITY', pieceId: piece.id, abilityId: abDef.id });
          }
        } else if (abDef.id === 'tf2_detonate' || abDef.id === 'mc_collapse_web') {
          // Only consider self-sacrifice if >= 2 enemies would be hit
          const adjEnemies = enemies.filter((e) => chebyshevDist(e.pos, piece.pos) <= 1).length;
          if (adjEnemies >= 2) {
            actions.push({ type: 'USE_ABILITY', pieceId: piece.id, abilityId: abDef.id });
          }
        } else {
          actions.push({ type: 'USE_ABILITY', pieceId: piece.id, abilityId: abDef.id });
        }
      } else if (abDef.twoStepTarget) {
        // Two-step abilities (Medic Swap, Phobos Hypnosis, Yoda Force Control, Ebony Maw TK Throw, Supergiant Domination, Strange Portal)
        if (abDef.id === 'tf2_swap') {
          const allies = state.pieces.filter((p) => p.team === team);
          if (allies.length >= 2) {
            actions.push({
              type: 'USE_ABILITY',
              pieceId: piece.id,
              abilityId: abDef.id,
              target: allies[0].pos,
              secondaryTarget: allies[1].pos,
            });
          }
        } else if (abDef.id === 'mc_hypnosis') {
          for (const t of ab.targets.slice(0, 2)) {
            actions.push({ type: 'USE_ABILITY', pieceId: piece.id, abilityId: abDef.id, target: t });
          }
        } else {
          // Sample up to 2 smart (step1, best step2) pairs for 2-step abilities (keeps AI fast & sharp!)
          const step1Pool = ab.targets.slice(0, 2);
          for (const t1 of step1Pool) {
            const step2s = getSecondaryAbilityTargets(state, piece, abDef.id, t1);
            if (step2s.length === 0) {
              actions.push({ type: 'USE_ABILITY', pieceId: piece.id, abilityId: abDef.id, target: t1 });
            } else {
              let bestS2 = step2s[0];
              let bestPrio = -Infinity;
              const limit = Math.min(step2s.length, 16);
              for (let i = 0; i < limit; i++) {
                const s2 = step2s[i];
                let prio = 0;
                const occ = getPieceAt(state, s2);
                if (abDef.id === 'bo_tk_throw' || abDef.id === 'bo_telepathic_stun') {
                  if (occ && occ.team !== team) prio += 45;
                } else {
                  const minDist =
                    enemies.length === 0 ? 4 : Math.min(...enemies.map((e) => manhattanDist(s2, e.pos)));
                  prio += minDist * 6;
                }
                if (prio > bestPrio) {
                  bestPrio = prio;
                  bestS2 = s2;
                }
              }
              actions.push({
                type: 'USE_ABILITY',
                pieceId: piece.id,
                abilityId: abDef.id,
                target: t1,
                secondaryTarget: bestS2,
              });
            }
          }
        }
      } else if (abDef.id === 'obsidian_block') {
        const existingOwn = state.obstacles.filter((o) => o.owner === team).length;
        if (existingOwn >= 1) continue;

        const ownKing = state.pieces.find((p) => p.team === team && isKingUnit(p));
        const kingThreatenedNearby =
          ownKing && enemies.some((e) => chebyshevDist(e.pos, ownKing.pos) <= 4);

        const scored = ab.targets
          .map((t) => {
            let prio = 0;
            if (ownKing && kingThreatenedNearby && chebyshevDist(t, ownKing.pos) === 1) prio += 32;
            if (t.row >= 2 && t.row <= boardSize - 3 && t.col >= 2 && t.col <= boardSize - 3) prio += 16;
            for (const e of enemies) {
              if (
                (e.type === 'queen' || e.type === 'rook' || e.type === 'bishop') &&
                chebyshevDist(t, e.pos) <= 2
              ) {
                prio += 24;
              }
            }
            return { t, prio };
          })
          .filter((x) => x.prio >= 16)
          .sort((a, b) => b.prio - a.prio)
          .slice(0, 2);

        for (const { t } of scored) {
          actions.push({ type: 'USE_ABILITY', pieceId: piece.id, abilityId: abDef.id, target: t });
        }
      } else if (
        abDef.id === 'shadow_step' ||
        abDef.id === 'fire_teleport' ||
        abDef.id === 'sw_ataru_leap' ||
        abDef.id === 'sw_saber_spin' ||
        abDef.id === 'sw_wookiee_roar' ||
        abDef.id === 'bo_reckless_charge'
      ) {
        const nearestEnemyDist = (pos: { row: number; col: number }) =>
          enemies.length === 0
            ? boardSize
            : Math.min(...enemies.map((e) => manhattanDist(pos, e.pos)));

        const ownBackRow = team === 'black' ? 0 : boardSize - 1;
        const enemiesNear = enemies.some((e) => chebyshevDist(e.pos, piece.pos) <= 3);
        const isKingEscape = abDef.id === 'shadow_step' || abDef.id === 'sw_ataru_leap';

        if (isKingEscape && !kingInDanger && !enemiesNear && state.turnNumber < 5) {
          continue;
        }

        const scored = ab.targets
          .map((t) => {
            let prio = isKingEscape
              ? nearestEnemyDist(t) * 8
              : (boardSize - nearestEnemyDist(t)) * 6;
            if (isKingEscape && kingInDanger) {
              prio += Math.max(0, 4 - Math.abs(t.row - ownBackRow)) * 5;
            }
            if (abDef.id === 'sw_saber_spin' || abDef.id === 'sw_wookiee_roar') {
              const adjEnemies = enemies.filter((e) => chebyshevDist(e.pos, t) === 1).length;
              prio += adjEnemies * 35;
            }
            if (chebyshevDist(piece.pos, t) >= 2) prio += 6;
            return { t, prio };
          })
          .sort((a, b) => b.prio - a.prio)
          .slice(0, isDense ? 2 : 3);

        for (const { t } of scored) {
          actions.push({ type: 'USE_ABILITY', pieceId: piece.id, abilityId: abDef.id, target: t });
        }
      } else {
        // Targeted offensive / utility abilities: prioritize enemy-occupied cells first & cap cleanly!
        const isWideZoneSkill =
          abDef.id === 'sw_suppressing_fire' ||
          abDef.id === 'cyb_airstrike' ||
          abDef.id === 'av_micro_strike' ||
          abDef.id === 'cyb_transform_shift' ||
          abDef.id === 'cyb_afterburner';
        const cap = isWideZoneSkill ? 2 : isDense ? 3 : 4;
        const prioritized =
          ab.targets.length > cap
            ? [...ab.targets].sort((a, b) => {
                const aEnemy = getPieceAt(state, a)?.team !== team && getPieceAt(state, a) ? 1 : 0;
                const bEnemy = getPieceAt(state, b)?.team !== team && getPieceAt(state, b) ? 1 : 0;
                return bEnemy - aEnemy;
              })
            : ab.targets;
        for (const t of prioritized.slice(0, cap)) {
          actions.push({ type: 'USE_ABILITY', pieceId: piece.id, abilityId: abDef.id, target: t });
        }
      }
    }
  }

  // Opportunistic 100%-controlled Neutral Corpse single-use attack against adjacent non-King enemies!
  if (!state.lockedPieceId && state.neutrals && state.neutrals.length > 0) {
    for (const neutral of state.neutrals) {
      if (neutral.kind !== 'corpse') continue;
      for (const e of enemies) {
        if (!isKingUnit(e) && chebyshevDist(neutral.pos, e.pos) === 1) {
          actions.push({ type: 'LURE_CORPSE', neutralId: neutral.id, to: e.pos });
        }
      }
    }
  }

  return isDense && actions.length > 70 ? actions.slice(0, 70) : actions;
}

function evaluateSandevistanContinuation(
  state: GameState,
  aiTeam: Team,
  depthLeft: number
): number {
  if (state.winner === aiTeam) return 100000;
  if (state.winner && state.winner !== aiTeam) return -100000;
  if (state.activeTeam !== aiTeam || !state.lockedPieceId || depthLeft <= 0) {
    return evaluateAfterOpponentReply(state, aiTeam);
  }

  const david = state.pieces.find((p) => p.id === state.lockedPieceId);
  if (!david) return evaluateAfterOpponentReply(state, aiTeam);

  const moves = getLegalMoves(state, david);
  if (moves.length === 0) {
    const ended = applyGameAction(state, { type: 'END_TURN' });
    return evaluateAfterOpponentReply(ended.state, aiTeam);
  }

  let best = -Infinity;
  for (const m of moves) {
    const res = applyGameAction(state, { type: 'MOVE_PIECE', pieceId: david.id, to: m.to });
    if (!res.valid) continue;
    if (res.state.winner === aiTeam) return 100000;

    const val =
      res.state.activeTeam === aiTeam && res.state.lockedPieceId
        ? evaluateSandevistanContinuation(res.state, aiTeam, depthLeft - 1)
        : evaluateAfterOpponentReply(res.state, aiTeam);

    if (val > best) best = val;
  }

  return best === -Infinity ? evaluateAfterOpponentReply(state, aiTeam) : best;
}

function evaluateAbilityActionBonus(
  prevState: GameState,
  nextState: GameState,
  action: GameAction,
  aiTeam: Team
): number {
  if (action.type !== 'USE_ABILITY') return 0;
  const piece = prevState.pieces.find((p) => p.id === action.pieceId);
  if (!piece) return 0;

  if (action.abilityId === 'shadow_step' || action.abilityId === 'sw_ataru_leap') {
    const wasThreatened = isKingThreatened(prevState, aiTeam);
    const stillThreatened = isKingThreatened(nextState, aiTeam);
    if (wasThreatened && !stillThreatened) return 135;
    if (!wasThreatened && !stillThreatened) {
      const enemiesNearby = prevState.pieces.some(
        (e) => e.team !== aiTeam && chebyshevDist(e.pos, piece.pos) <= 2
      );
      return enemiesNearby ? 32 : -12;
    }
    return -35;
  }

  if (action.abilityId === 'silent_slash') return 28;
  if (action.abilityId === 'ora_rush') return 38;
  if (
    action.abilityId === 'sw_bowcaster' ||
    action.abilityId === 'sw_blaster_shot' ||
    action.abilityId === 'sw_dark_rage' ||
    action.abilityId === 'bo_energy_spear' ||
    action.abilityId === 'bo_shadow_strike' ||
    action.abilityId === 'bo_shard_barrage' ||
    action.abilityId === 'bo_pounce_bite' ||
    action.abilityId === 'bo_cleaving_dash'
  ) {
    return 36;
  }
  if (
    action.abilityId === 'sw_saber_spin' ||
    action.abilityId === 'sw_wookiee_roar' ||
    action.abilityId === 'bo_hammer_slam' ||
    action.abilityId === 'av_hulk_smash' ||
    action.abilityId === 'av_stormbreaker' ||
    action.abilityId === 'av_mjolnir_throw' ||
    action.abilityId === 'av_unibeam' ||
    action.abilityId === 'cyb_orbital_beam' ||
    action.abilityId === 'cyb_twin_cannons' ||
    action.abilityId === 'cyb_airstrike' ||
    action.abilityId === 'ape_rifle_burst' ||
    action.abilityId === 'ape_treacherous_lunge' ||
    action.abilityId === 'ape_crushing_slam' ||
    action.abilityId === 'sk_saw_whirlwind' ||
    action.abilityId === 'sk_cleaving_dash' ||
    action.abilityId === 'sk_dual_eye_lasers' ||
    action.abilityId === 'sk_breach_ram'
  ) {
    return 36;
  }
  if (
    action.abilityId === 'sw_force_push' ||
    action.abilityId === 'bo_chain_pull' ||
    action.abilityId === 'bo_tk_throw' ||
    action.abilityId === 'sw_suppressing_fire' ||
    action.abilityId === 'bo_telepathic_stun' ||
    action.abilityId === 'bo_mind_siphon' ||
    action.abilityId === 'av_web_yank' ||
    action.abilityId === 'av_mirror_strike' ||
    action.abilityId === 'av_micro_strike' ||
    action.abilityId === 'av_repulsor_volley' ||
    action.abilityId === 'cyb_null_ray' ||
    action.abilityId === 'cyb_logic_disrupt' ||
    action.abilityId === 'cyb_stinger_dash' ||
    action.abilityId === 'cyb_cassette_deploy' ||
    action.abilityId === 'cyb_sonic_wave' ||
    action.abilityId === 'cyb_plasma_shot' ||
    action.abilityId === 'ape_eagle_strike' ||
    action.abilityId === 'ape_ambush_pounce' ||
    action.abilityId === 'ape_fierce_onslaught' ||
    action.abilityId === 'ape_leader_spear' ||
    action.abilityId === 'ape_spear_throw' ||
    action.abilityId === 'sk_acid_emitter' ||
    action.abilityId === 'sk_paralyze_pulse' ||
    action.abilityId === 'sk_lightning_ricochet' ||
    action.abilityId === 'sk_disorient_screech' ||
    action.abilityId === 'sk_headbutt_ram'
  ) {
    return 28;
  }
  if (
    action.abilityId === 'sw_jedi_guard' ||
    action.abilityId === 'sw_force_meditation' ||
    action.abilityId === 'av_sling_portal' ||
    action.abilityId === 'cyb_bastion_guard' ||
    action.abilityId === 'ape_pack_shelter' ||
    action.abilityId === 'ape_war_cry' ||
    action.abilityId === 'ape_tactical_regroup' ||
    action.abilityId === 'sk_perimeter_defense' ||
    action.abilityId === 'sk_command_roar' ||
    action.abilityId === 'sk_glitch_teleport'
  ) {
    return 22;
  }
  if (action.abilityId === 'star_platinum_the_world' && action.target) {
    const victim = getPieceAt(prevState, action.target);
    return victim ? 30 + Math.min(80, getPieceDef(victim).aiValue * 0.1) : 18;
  }

  if (action.abilityId === 'get_over_here' && action.target) {
    const victim = getPieceAt(prevState, action.target);
    if (!victim) return 0;
    const victimDef = getPieceDef(victim);
    const pulled = nextState.pieces.find((p) => p.id === victim.id);
    if (!pulled) return 0;

    let bonus = 52 + Math.min(110, victimDef.aiValue * 0.16);
    const friendlyThreat = nextState.pieces.some(
      (ally) =>
        ally.team === aiTeam &&
        ally.id !== piece.id &&
        ally.frozenTurns === 0 &&
        computeRawMoves(nextState, ally).some(
          (m) => m.isAttack && m.to.row === pulled.pos.row && m.to.col === pulled.pos.col
        )
    );
    if (friendlyThreat) bonus += 65;
    return bonus;
  }

  if (action.abilityId === 'obsidian_block' && action.target) {
    const boardSize = getBoardSize(prevState);
    const ownKing = prevState.pieces.find((p) => p.team === aiTeam && isKingUnit(p));
    const enemies = prevState.pieces.filter((p) => p.team !== aiTeam);
    const kingUnderPressure =
      ownKing && enemies.some((e) => chebyshevDist(e.pos, ownKing.pos) <= 4);

    let bonus = 8;
    if (ownKing && kingUnderPressure && chebyshevDist(action.target, ownKing.pos) === 1) {
      bonus += 24;
    }
    if (
      action.target.row >= 2 &&
      action.target.row <= boardSize - 3 &&
      action.target.col >= 2 &&
      action.target.col <= boardSize - 3
    ) {
      bonus += 12;
    }
    const blocksSlider = enemies.some(
      (e) =>
        (e.type === 'queen' || e.type === 'rook' || e.type === 'bishop') &&
        chebyshevDist(action.target!, e.pos) <= 2
    );
    if (blocksSlider) bonus += 20;
    return bonus;
  }

  if (action.abilityId === 'sandevistan') return 4;
  if (action.abilityId === 'tf2_build_turret' || action.abilityId === 'mc_resurrect') return 35;

  return 0;
}

function evaluateAfterOpponentReply(state: GameState, aiTeam: Team): number {
  if (state.winner === aiTeam) return 100000;
  if (state.winner && state.winner !== aiTeam) return -100000;

  const oppTeam: Team = aiTeam === 'white' ? 'black' : 'white';
  const oppPieces = state.pieces.filter(
    (p) => p.team === oppTeam && p.frozenTurns === 0 && (p.stunnedTurns ?? 0) === 0
  );

  let worstForAi = evaluateBoard(state, aiTeam);
  const boardSize = getBoardSize(state);

  for (const p of oppPieces) {
    const moves = getLegalMoves(state, p);
    for (const m of moves) {
      if (!m.isAttack) continue;
      const res = applyGameAction(state, { type: 'MOVE_PIECE', pieceId: p.id, to: m.to });
      if (!res.valid) continue;
      if (res.state.winner === oppTeam) return -90000;
      const val = evaluateBoard(res.state, aiTeam);
      if (val < worstForAi) worstForAi = val;
    }

    if (boardSize <= 8) {
      const threatAbilities = getActiveAbilities(p)
        .filter((a) => !a.selfCast && !a.twoStepTarget && a.id !== 'obsidian_block' && a.id !== 'shadow_step')
        .slice(0, 1);

      for (const abDef of threatAbilities) {
        const ab = getAbilityAvailability(state, p, abDef.id);
        if (!ab.canUse) continue;
        for (const t of ab.targets.slice(0, 3)) {
          const targetPiece = getPieceAt(state, t);
          if (!targetPiece || targetPiece.team !== aiTeam) continue;
          const res = applyGameAction(state, {
            type: 'USE_ABILITY',
            pieceId: p.id,
            abilityId: abDef.id,
            target: t,
          });
          if (!res.valid) continue;
          if (res.state.winner === oppTeam) return -90000;
          const val = evaluateBoard(res.state, aiTeam);
          if (val < worstForAi) worstForAi = val;
        }
      }
    }
  }

  return worstForAi;
}

function evaluateBoard(state: GameState, perspective: Team): number {
  if (state.winner === perspective) return 100000;
  if (state.winner && state.winner !== perspective) return -100000;

  const boardSize = getBoardSize(state);
  const center = (boardSize - 1) / 2;
  const enemyKing = state.pieces.find((p) => p.team !== perspective && isKingUnit(p));
  const ownKing = state.pieces.find((p) => p.team === perspective && isKingUnit(p));

  let score = 0;
  for (const p of state.pieces) {
    const def = getPieceDef(p);
    const sign = p.team === perspective ? 1 : -1;

    let val = def.aiValue;

    if (isKingUnit(p) && !p.passiveUsed) {
      val += 360;
    }
    if (p.lives && p.lives > 1) {
      val += 120;
    }

    if (p.frozenTurns > 0 || (p.stunnedTurns ?? 0) > 0 || p.webbedStage === 1) {
      val -= def.aiValue * 0.35;
    }

    const centerBonus =
      (center - Math.abs(p.pos.col - center)) * 7 + (center - Math.abs(p.pos.row - center)) * 6;
    val += centerBonus;

    if (p.type === 'pawn') {
      const advance = p.team === 'black' ? p.pos.row : boardSize - 1 - p.pos.row;
      val += advance * 16;
    }

    const targetKing: Piece | undefined = p.team === perspective ? enemyKing : ownKing;
    if (targetKing && !isKingUnit(p)) {
      const dist = manhattanDist(p.pos, targetKing.pos);
      if (dist <= 4) {
        val += (5 - dist) * 7;
      }
    }

    for (const ab of getActiveAbilities(p)) {
      if (getAbilityCooldown(p, ab.id) === 0) {
        val += 4;
      }
    }

    score += sign * val;
  }

  for (const obs of state.obstacles) {
    if (obs.owner === 'neutral') continue;
    const sign = obs.owner === perspective ? 1 : -1;
    score += sign * (obs.kind === 'turret' ? 45 : 6);
  }

  return score;
}

function actionHash(action: GameAction): number {
  if (action.type === 'END_TURN') return 7;
  if (action.type === 'MOVE_PIECE') {
    return action.to.row * 31 + action.to.col * 17 + action.pieceId.length * 13;
  }
  if (action.type === 'LURE_CORPSE') {
    return action.to.row * 37 + action.to.col * 23 + action.neutralId.length * 5;
  }
  const t = action.target;
  return (
    (t ? t.row * 29 + t.col * 19 : 53) +
    action.pieceId.length * 11 +
    action.abilityId.length * 7
  );
}

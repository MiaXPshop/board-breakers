import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { soundEngine } from './audio/soundEngine';
import { AchievementToast } from './components/AchievementToast';
import { AudioControl } from './components/AudioControl';
import { BoardConstructorModal } from './components/BoardConstructorModal';
import { BugReportModal } from './components/BugReportModal';
import {
  CURRENT_CHANGELOG_VERSION,
  ChangelogModal,
  ChangelogWelcomeOverlay,
  hasSeenChangelog,
  markChangelogSeen,
} from './components/ChangelogModal';
import { ActiveLungeAnim, ChessBoard } from './components/ChessBoard';
import { ClassicChessView } from './components/ClassicChessView';
import { OptimusTitanView } from './components/OptimusTitanView';
import { FloatingPopup } from './components/FloatingNumbers';
import { FriendsModal } from './components/FriendsModal';
import { GameOverModal, OnlineRematchProps } from './components/GameOverModal';
import { HowToPlayModal } from './components/HowToPlayGuide';
import { MainMenu } from './components/MainMenu';
import {
  MobileBossStrip,
  MobileBottomSlot,
  MobileUtilityBar,
} from './components/MobileGameHud';
import { OnlineLobbyModal } from './components/OnlineLobbyModal';
import { HoveredEntity, PieceTooltip } from './components/PieceTooltip';
import { ProductivityModal } from './components/ProductivityModal';
import { ProfileModal } from './components/ProfileModal';
import { RobloxKickModal } from './components/RobloxKickModal';
import { RoomInviteBanner } from './components/RoomInviteBanner';
import { OnlineHudInfo, Sidebar } from './components/Sidebar';
import { StatsModal } from './components/StatsModal';
import { ThemeControl } from './components/ThemeControl';
import { WinterEffectsLayer } from './components/WinterEffectsLayer';
import { WinterToggleButton } from './components/WinterToggleButton';
import { subscribeRobloxEasterEgg } from './components/svg/IneffableLogo';
import { HolidayGarland } from './components/svg/WinterOverlays';
import { subscribeTheme } from './theme/themeSettings';
import { useWinterMode } from './theme/winterSettings';
import {
  ActiveAfterimageVfx,
  ActiveBeamVfx,
  ActiveBurstVfx,
} from './components/VfxOverlay';
import { getAbilityAvailability, getSecondaryAbilityTargets } from './engine/abilities';
import { chooseAiAction } from './engine/ai';
import {
  getMinionAt,
  getNeutralAt,
  getObstacleAt,
  getPieceAt,
  isBossAt,
  samePos,
} from './engine/board';
import './engine/events';
import { getActiveAbilities } from './engine/characters';
import { UNIT_CATALOG, isKingUnit } from './engine/factions';
import { getCorpseCommandTargets } from './engine/factions/madnessLogic';
import {
  applyGameAction,
  applyResign,
  createBossGame,
  createChessGame,
} from './engine/gameReducer';
import { getLegalMoves } from './engine/moves';
import {
  AbilityId,
  BossDifficulty,
  BossId,
  CustomBoardSetup,
  DEFAULT_MATCH_MODIFIERS,
  FactionId,
  GameAction,
  GameEvent,
  GameState,
  MatchModifiers,
  Pos,
  Team,
  UnitId,
} from './engine/types';
import { FriendEntry, friendsManager } from './network/friends';
import { ResolvedIceConfig } from './network/iceConfig';
import {
  P2PConnectionStatus,
  P2PSession,
  SignalingInfo,
  createHostSession,
  joinGuestSession,
} from './network/p2p';
import {
  FriendPresenceManager,
  IncomingRoomInvite,
  createDefaultFriendPresenceManager,
} from './network/presence';
import {
  P2PMessage,
  PROTOCOL_VERSION,
  PeerRole,
  extractRoomCodeFromSearch,
  generateMatchSeed,
  validateAndApplyGuestAction,
} from './network/protocol';
import {
  PeerProfileSummary,
  playerProfile,
} from './profile/playerProfile';
import {
  PLATINUM_ACHIEVEMENT_ID,
  achievementsManager,
  canUnlockKingDuel,
  evaluateMatchEndAchievements,
  isOptimusTitanUnlocked,
} from './stats/achievements';
import {
  HapticKind,
  dispatchBackNavigation,
  hapticFeedback,
  useBackHandler,
  useIsTouchDevice,
} from './platform/device';
import {
  MatchCanvasRecorder,
  RecordedMatchClip,
  downloadRecordedClip,
  formatBytes,
  formatRecordingClock,
  isRecordingSupported,
} from './platform/matchRecorder';
import { playerStats } from './stats/playerStats';
import {
  AlertTriangle,
  ArrowLeft,
  Circle,
  Flag,
  Home,
  RotateCcw,
  Square,
  WifiOff,
} from 'lucide-react';

type ActiveMatchConfig =
  | { kind: 'chess'; vsAi: boolean }
  | { kind: 'online' }
  | { kind: 'boss'; bossId: BossId; faction: FactionId; difficulty: BossDifficulty };

const ACTION_PENDING_TIMEOUT_MS = 4500;

function getLocalPeerSummaryWithCrown(): PeerProfileSummary {
  const base = playerProfile.getPeerSummary();
  const crownActive =
    achievementsManager.isUnlocked(PLATINUM_ACHIEVEMENT_ID) &&
    Boolean(playerStats.getStats().showChampionCrown);
  return crownActive ? { ...base, showChampionCrown: true } : base;
}

export const App: React.FC = () => {
  const [matchConfig, setMatchConfig] = useState<ActiveMatchConfig | null>(null);
  const [gameState, setGameState] = useState<GameState | null>(null);
  const [selectedPieceId, setSelectedPieceId] = useState<string | null>(null);
  const [activeAbilityId, setActiveAbilityId] = useState<AbilityId | null>(null);
  const [hoveredEntity, setHoveredEntity] = useState<HoveredEntity | null>(null);
  const [inspectedEntity, setInspectedEntity] = useState<HoveredEntity | null>(null);
  const [aiThinking, setAiThinking] = useState(false);
  const [statsOpen, setStatsOpen] = useState(false);
  const [profileOpen, setProfileOpen] = useState(false);
  const [friendsOpen, setFriendsOpen] = useState(false);
  const [productivityOpen, setProductivityOpen] = useState(false);
  const [howToPlayOpen, setHowToPlayOpen] = useState(false);
  const [bugReportOpen, setBugReportOpen] = useState(false);
  const [constructorOpen, setConstructorOpen] = useState(false);
  const [localProfile, setLocalProfile] = useState<PeerProfileSummary>(() =>
    getLocalPeerSummaryWithCrown()
  );
  const [peerProfile, setPeerProfile] = useState<PeerProfileSummary | null>(null);
  const [friendsCount, setFriendsCount] = useState<number>(
    () => friendsManager.getFriends().length
  );
  const [unseenAchievementsCount, setUnseenAchievementsCount] = useState<number>(() =>
    achievementsManager.getUnseenCount()
  );
  const [classicChessUnlocked, setClassicChessUnlocked] = useState<boolean>(() =>
    achievementsManager.isUnlocked('old_school')
  );
  const [classicChessOpen, setClassicChessOpen] = useState<boolean>(false);
  const [optimusTitanUnlocked, setOptimusTitanUnlocked] = useState<boolean>(() =>
    isOptimusTitanUnlocked()
  );
  const [optimusTitanOpen, setOptimusTitanOpen] = useState<boolean>(false);
  const [changelogOpen, setChangelogOpen] = useState<boolean>(false);
  const [robloxKickOpen, setRobloxKickOpen] = useState<boolean>(false);
  const [iceConfigInfo, setIceConfigInfo] = useState<ResolvedIceConfig | null>(null);
  const [signalingInfo, setSignalingInfo] = useState<SignalingInfo | null>(null);
  const [incomingInvite, setIncomingInvite] = useState<IncomingRoomInvite | null>(null);
  const [invitingFriendId, setInvitingFriendId] = useState<string | null>(null);
  const [inviteFeedback, setInviteFeedback] = useState<{
    friendId: string;
    ok: boolean;
    text: string;
  } | null>(null);
  const presenceRef = useRef<FriendPresenceManager | null>(null);
  const pendingInviteFriendRef = useRef<FriendEntry | null>(null);
  const localKingSavedThisMatchRef = useRef<boolean>(false);
  const matchPlayedInWinterRef = useRef<boolean>(false);
  const isCustomSetupThisMatchRef = useRef<boolean>(false);
  const initialAllyCountRef = useRef<number>(0);
  const initialEnemyCountRef = useRef<number>(0);
  const initialAllyDistinctFactionsRef = useRef<number>(1);
  const themeChangesThisMatchRef = useRef<number>(0);
  const trackSwitchesThisMatchRef = useRef<number>(0);
  const usedTheWorldThisMatchRef = useRef<boolean>(false);
  const raidAlwaysSilentRef = useRef<boolean>(false);
  const turnStartedAtRef = useRef<number>(Date.now());
  const hadDeepThoughtRef = useRef<boolean>(false);
  const [isRecording, setIsRecording] = useState(false);
  const [recordingElapsedMs, setRecordingElapsedMs] = useState(0);
  const [recordedClip, setRecordedClip] = useState<RecordedMatchClip | null>(null);
  const recorderRef = useRef<MatchCanvasRecorder | null>(null);
  const recordingSupported = useMemo(() => isRecordingSupported(), []);
  const [whiteFaction, setWhiteFaction] = useState<FactionId>('crossover');
  const [blackFaction, setBlackFaction] = useState<FactionId>('crossover');
  const [bossFaction, setBossFaction] = useState<FactionId>('crossover');
  const [bossDifficulty, setBossDifficulty] = useState<BossDifficulty>('normal');
  const [modifiers, setModifiers] = useState<MatchModifiers>({ ...DEFAULT_MATCH_MODIFIERS });
  const corpsesManualOverrideRef = useRef(false);

  const handleChangeModifiers: React.Dispatch<React.SetStateAction<MatchModifiers>> = useCallback(
    (updater) => {
      setModifiers((prev) => {
        const next = typeof updater === 'function' ? updater(prev) : updater;
        if (next.corpsesEnabled !== prev.corpsesEnabled) {
          corpsesManualOverrideRef.current = true;
        } else if (next.madnessRules !== prev.madnessRules && !corpsesManualOverrideRef.current) {
          const shouldEnable =
            whiteFaction === 'madness' || blackFaction === 'madness' || next.madnessRules;
          return { ...next, corpsesEnabled: shouldEnable };
        }
        return next;
      });
    },
    [whiteFaction, blackFaction]
  );

  // Auto-sync corpsesEnabled default with Madness faction selection unless player manually toggled it
  useEffect(() => {
    if (corpsesManualOverrideRef.current) return;
    setModifiers((prev) => {
      const expected =
        whiteFaction === 'madness' || blackFaction === 'madness' || prev.madnessRules;
      return prev.corpsesEnabled === expected ? prev : { ...prev, corpsesEnabled: expected };
    });
  }, [whiteFaction, blackFaction]);
  const [abilityFirstTarget, setAbilityFirstTarget] = useState<Pos | null>(null);
  const [pendingPromotion, setPendingPromotion] = useState<{ pieceId: string; to: Pos } | null>(null);
  const [selectedCorpseId, setSelectedCorpseId] = useState<string | null>(null);
  const customSetupRef = useRef<CustomBoardSetup | null>(null);
  const isTouch = useIsTouchDevice();
  const { winterEnabled, newYearDecor } = useWinterMode();
  const winterEnabledRef = useRef(winterEnabled);
  useEffect(() => {
    winterEnabledRef.current = winterEnabled;
  }, [winterEnabled]);

  // P2P Online State
  const initialRoomFromUrl = useMemo(
    () => (typeof window !== 'undefined' ? extractRoomCodeFromSearch(window.location.search) : null),
    []
  );
  const [changelogWelcomeOpen, setChangelogWelcomeOpen] = useState<boolean>(
    () => !initialRoomFromUrl && !hasSeenChangelog(CURRENT_CHANGELOG_VERSION)
  );
  const [lobbyOpen, setLobbyOpen] = useState<boolean>(Boolean(initialRoomFromUrl));
  const [lobbyInitialTab, setLobbyInitialTab] = useState<'create' | 'join'>(
    initialRoomFromUrl ? 'join' : 'create'
  );
  const [lobbyInitialCode, setLobbyInitialCode] = useState<string>(initialRoomFromUrl ?? '');
  const [onlineRole, setOnlineRole] = useState<PeerRole | null>(null);
  const [onlineRoomCode, setOnlineRoomCode] = useState<string>('');
  const [onlineStatus, setOnlineStatus] = useState<P2PConnectionStatus | 'idle'>('idle');
  const [onlineError, setOnlineError] = useState<string | null>(null);
  const [onlineDisconnectReason, setOnlineDisconnectReason] = useState<string | null>(null);
  const [onlineNotice, setOnlineNotice] = useState<string | null>(null);
  const [localOnlineTeam, setLocalOnlineTeam] = useState<Team>('white');
  const [isActionPending, setIsActionPending] = useState<boolean>(false);
  const [confirmResign, setConfirmResign] = useState<boolean>(false);
  const [rematchStatus, setRematchStatus] = useState<
    'idle' | 'offered_by_me' | 'offered_by_peer' | 'declined'
  >('idle');
  const [peerOfferSwapColors, setPeerOfferSwapColors] = useState<boolean>(true);

  // Transient VFX & Animation states
  const [lastMove, setLastMove] = useState<{ from: Pos; to: Pos } | null>(null);
  const [lungeAnim, setLungeAnim] = useState<ActiveLungeAnim | null>(null);
  const [bossHitFlash, setBossHitFlash] = useState(false);
  const [sansDodgeAnim, setSansDodgeAnim] = useState(false);
  const [boardShake, setBoardShake] = useState(false);
  const [beams, setBeams] = useState<ActiveBeamVfx[]>([]);
  const [bursts, setBursts] = useState<ActiveBurstVfx[]>([]);
  const [afterimages, setAfterimages] = useState<ActiveAfterimageVfx[]>([]);
  const [popups, setPopups] = useState<FloatingPopup[]>([]);

  // Refs for fresh closures inside PeerJS callbacks
  const sessionRef = useRef<P2PSession | null>(null);
  const stateRef = useRef<GameState | null>(null);
  const teamsRef = useRef<{ hostTeam: Team; guestTeam: Team }>({
    hostTeam: 'white',
    guestTeam: 'black',
  });
  const seqRef = useRef<number>(0);
  const matchIdRef = useRef<number>(0);
  const recordedMatchIdRef = useRef<number>(0);
  const lastGuestActionRef = useRef<GameAction | null>(null);
  const pendingTimerRef = useRef<number | null>(null);
  const noticeTimerRef = useRef<number | null>(null);
  const vfxIdRef = useRef(1);
  const nextVfxId = () => `vfx-${vfxIdRef.current++}`;

  // Initialize player playtime/session tracker once per page load (idempotent under StrictMode)
  useEffect(() => {
    playerStats.initSession();
  }, []);

  // Subscribe to profile, friends, and achievements UI updates + start silent PeerJS presence channel
  useEffect(() => {
    const unsubProfile = playerProfile.subscribe(() => {
      setLocalProfile(getLocalPeerSummaryWithCrown());
    });
    const unsubStatsCrown = playerStats.subscribe(() => {
      setLocalProfile(getLocalPeerSummaryWithCrown());
    });
    const unsubFriends = friendsManager.subscribe((st) => {
      setFriendsCount(st.friends.length);
    });
    const unsubAch = achievementsManager.subscribe(() => {
      setUnseenAchievementsCount(achievementsManager.getUnseenCount());
      setClassicChessUnlocked(achievementsManager.isUnlocked('old_school'));
      setOptimusTitanUnlocked(isOptimusTitanUnlocked());
      setLocalProfile(getLocalPeerSummaryWithCrown());
    });
    const unsubRoblox = subscribeRobloxEasterEgg(() => {
      setRobloxKickOpen(true);
    });
    const unsubTheme = subscribeTheme(() => {
      if (stateRef.current && !stateRef.current.winner) {
        themeChangesThisMatchRef.current += 1;
        if (themeChangesThisMatchRef.current >= 5) {
          achievementsManager.unlock('theme_indecisive');
        }
      }
    });
    const unsubTrack = soundEngine.onTrackSwitch(() => {
      if (stateRef.current && !stateRef.current.winner) {
        trackSwitchesThisMatchRef.current += 1;
        if (trackSwitchesThisMatchRef.current >= 10) {
          achievementsManager.unlock('dj_panic');
        }
      }
    });
    const unsubAudio = soundEngine.subscribe((settings) => {
      if (
        stateRef.current &&
        stateRef.current.mode === 'boss_raid' &&
        !stateRef.current.winner &&
        (!settings.musicMuted || !settings.sfxMuted)
      ) {
        raidAlwaysSilentRef.current = false;
      }
    });

    const presence = createDefaultFriendPresenceManager({
      getLocalProfile: () => getLocalPeerSummaryWithCrown(),
      isInMatch: () => Boolean(stateRef.current && !stateRef.current.winner),
      onRoomInvite: (invite) => {
        soundEngine.play('uiClick');
        hapticFeedback('ability');
        setIncomingInvite(invite);
      },
    });
    presenceRef.current = presence;
    presence.start();

    return () => {
      unsubProfile();
      unsubStatsCrown();
      unsubFriends();
      unsubAch();
      unsubRoblox();
      unsubTheme();
      unsubTrack();
      unsubAudio();
      presence.dispose();
      if (presenceRef.current === presence) {
        presenceRef.current = null;
      }
    };
  }, []);

  useEffect(() => {
    stateRef.current = gameState;
  }, [gameState]);

  const beginNewMatchTracking = useCallback(
    (initialState?: GameState, localTeam: Team = 'white', isCustomSetup = false) => {
      matchIdRef.current += 1;
      lastGuestActionRef.current = null;
      localKingSavedThisMatchRef.current = false;
      matchPlayedInWinterRef.current = winterEnabledRef.current;
      isCustomSetupThisMatchRef.current = isCustomSetup;
      themeChangesThisMatchRef.current = 0;
      trackSwitchesThisMatchRef.current = 0;
      usedTheWorldThisMatchRef.current = false;
      turnStartedAtRef.current = Date.now();
      hadDeepThoughtRef.current = false;

      const audioSettings = soundEngine.getSettings();
      raidAlwaysSilentRef.current = audioSettings.musicMuted && audioSettings.sfxMuted;

      if (initialState) {
        const myTeam: Team = initialState.mode === 'chess_online' ? localTeam : 'white';
        const allies = initialState.pieces.filter((p) => p.team === myTeam);
        const enemies = initialState.pieces.filter((p) => p.team !== myTeam);
        initialAllyCountRef.current = allies.length;
        initialEnemyCountRef.current = enemies.length;
        const distinctFactions = new Set<string>();
        for (const p of allies) {
          const def = p.unitId ? UNIT_CATALOG[p.unitId] : undefined;
          if (def?.faction) distinctFactions.add(def.faction);
        }
        initialAllyDistinctFactionsRef.current = distinctFactions.size;
      } else {
        initialAllyCountRef.current = 0;
        initialEnemyCountRef.current = 0;
        initialAllyDistinctFactionsRef.current = 1;
      }
    },
    []
  );

  const recordCompletedMatchOnce = useCallback(
    (prevState: GameState | null, state: GameState, localTeam: Team) => {
      if (!state.winner) return;
      if (matchIdRef.current === 0 || recordedMatchIdRef.current === matchIdRef.current) return;
      recordedMatchIdRef.current = matchIdRef.current;

      const effectiveBossDifficulty =
        state.mode === 'boss_raid'
          ? state.bossDifficulty ?? state.boss?.difficulty ?? 'normal'
          : undefined;

      playerStats.recordMatchResult({
        mode: state.mode,
        winner: state.winner,
        localTeam,
        bossId: state.boss?.id,
        bossDifficulty: effectiveBossDifficulty,
        turns: state.stats.turns,
      });

      const myTeam: Team = state.mode === 'chess_online' ? localTeam : 'white';
      const preState = prevState ?? state;
      const preAllies = preState.pieces.filter((p) => p.team === myTeam);
      const preEnemies = preState.pieces.filter((p) => p.team !== myTeam);

      const earned = evaluateMatchEndAchievements({
        state,
        localTeam,
        isCustomSetup: isCustomSetupThisMatchRef.current,
        initialAllyCount: initialAllyCountRef.current,
        initialEnemyCount: initialEnemyCountRef.current,
        initialAllyDistinctFactions: initialAllyDistinctFactionsRef.current,
        preVictoryAllyPiecesCount: preAllies.length,
        preVictoryAllyOnlyKing: preAllies.length === 1 && isKingUnit(preAllies[0]),
        preVictoryEnemyPiecesCount: preEnemies.length,
        localKingSaved: localKingSavedThisMatchRef.current,
        playedInWinter: matchPlayedInWinterRef.current || winterEnabledRef.current,
        usedTheWorld: usedTheWorldThisMatchRef.current,
        raidAlwaysSilent: raidAlwaysSilentRef.current,
        hadDeepThought: hadDeepThoughtRef.current,
      });

      for (const achId of earned) {
        achievementsManager.unlock(achId);
      }
    },
    []
  );

  const recordActionStats = useCallback(
    (
      prevState: GameState | null,
      nextState: GameState,
      events: GameEvent[],
      action: GameAction | null,
      localTeam: Team
    ) => {
      if (prevState) {
        // 1. King survival passive saves (Myers / Jebus / Yoda / Ebony Maw — excludes Corvus queen revive)
        const myTeamForSave: Team =
          nextState.mode === 'chess_online'
            ? localTeam
            : nextState.mode === 'chess_pvp'
              ? prevState.activeTeam === 'white'
                ? 'black'
                : 'white'
              : 'white';
        const prevKing = prevState.pieces.find(
          (p) => isKingUnit(p) && (nextState.mode === 'boss_raid' ? !p.isBossAlly : p.team === myTeamForSave)
        );
        const nextKing = nextState.pieces.find(
          (p) => isKingUnit(p) && (nextState.mode === 'boss_raid' ? !p.isBossAlly : p.team === myTeamForSave)
        );
        if (prevKing && !prevKing.passiveUsed && nextKing?.passiveUsed) {
          playerStats.recordUndyingSave(1);
          localKingSavedThisMatchRef.current = true;
        }

        // 2. Local player's active abilities and captures/defeats
        const isLocalHumanAction =
          prevState.mode === 'boss_raid' ||
          prevState.mode === 'chess_pvp' ||
          (prevState.mode === 'chess_ai' && prevState.activeTeam === 'white') ||
          (prevState.mode === 'chess_online' && prevState.activeTeam === localTeam);

        if (isLocalHumanAction) {
          if (action && Date.now() - turnStartedAtRef.current >= 120_000) {
            hadDeepThoughtRef.current = true;
          }

          if (action?.type === 'USE_ABILITY') {
            playerStats.recordAbilityUse(action.abilityId);
            if (action.abilityId === 'star_platinum_the_world') {
              usedTheWorldThisMatchRef.current = true;
            }
          }

          if (action?.type === 'LURE_CORPSE' && events.some((ev) => ev.type === 'capture')) {
            achievementsManager.unlock('corpse_finisher');
          }

          // Special capture achievements (Jotaro vs Vader, King vs King, Cat Mutation kill)
          const captureEvents = events.filter(
            (ev): ev is Extract<GameEvent, { type: 'capture' }> => ev.type === 'capture'
          );
          if (captureEvents.length > 0 && action && ('pieceId' in action)) {
            const attacker = prevState.pieces.find((p) => p.id === action.pieceId);
            if (attacker) {
              if ((attacker.catMutationTurns ?? 0) > 0) {
                achievementsManager.unlock('mewgenics_breeder');
              }
              for (const capEv of captureEvents) {
                const victim = prevState.pieces.find(
                  (p) => p.team !== attacker.team && samePos(p.pos, capEv.pos)
                );
                if (victim) {
                  if (attacker.unitId === 'jotaro' && victim.unitId === 'vader') {
                    achievementsManager.unlock('roster_swap');
                  }
                  if (
                    isKingUnit(attacker) &&
                    isKingUnit(victim) &&
                    canUnlockKingDuel({
                      mode: prevState.mode,
                      boardSize: prevState.boardSize,
                      isCustomSetup: isCustomSetupThisMatchRef.current,
                      attackerTeam: attacker.team,
                      localTeam,
                    })
                  ) {
                    achievementsManager.unlock('king_duel');
                  }
                }
              }
            }
          }

          if (prevState.mode === 'boss_raid') {
            const defeatedDelta = Math.max(
              0,
              nextState.stats.enemiesDefeated - prevState.stats.enemiesDefeated
            );
            if (defeatedDelta > 0) {
              playerStats.recordPiecesCaptured(defeatedDelta);
            }
          } else {
            if (captureEvents.length > 0) {
              playerStats.recordPiecesCaptured(captureEvents.length);
            }
          }
        }

        // Reset local turn stopwatch whenever turn hands back to local player or round advances
        const nextIsLocalTurn =
          nextState.mode === 'boss_raid'
            ? nextState.turnNumber !== prevState.turnNumber
            : nextState.mode === 'chess_online'
              ? nextState.activeTeam === localTeam && prevState.activeTeam !== localTeam
              : nextState.mode === 'chess_ai'
                ? nextState.activeTeam === 'white' && prevState.activeTeam !== 'white'
                : nextState.activeTeam !== prevState.activeTeam;
        if (nextIsLocalTurn) {
          turnStartedAtRef.current = Date.now();
        }
      }

      // 3. Deduplicated match completion recording
      recordCompletedMatchOnce(prevState, nextState, localTeam);
    },
    [recordCompletedMatchOnce]
  );

  const showNotice = useCallback((msg: string) => {
    setOnlineNotice(msg);
    if (noticeTimerRef.current !== null) {
      window.clearTimeout(noticeTimerRef.current);
    }
    noticeTimerRef.current = window.setTimeout(() => {
      setOnlineNotice(null);
      noticeTimerRef.current = null;
    }, 3400);
  }, []);

  const clearPendingLock = useCallback(() => {
    if (pendingTimerRef.current !== null) {
      window.clearTimeout(pendingTimerRef.current);
      pendingTimerRef.current = null;
    }
    lastGuestActionRef.current = null;
    setIsActionPending(false);
  }, []);

  const armPendingLock = useCallback(() => {
    clearPendingLock();
    setIsActionPending(true);
    pendingTimerRef.current = window.setTimeout(() => {
      pendingTimerRef.current = null;
      setIsActionPending(false);
      showNotice('Нет ответа от Хоста — попробуйте выполнить ход ещё раз.');
    }, ACTION_PENDING_TIMEOUT_MS);
  }, [clearPendingLock, showNotice]);

  const stripRoomQueryParam = useCallback(() => {
    if (typeof window === 'undefined') return;
    if (window.location.search.includes('room=')) {
      window.history.replaceState({}, '', window.location.pathname);
    }
  }, []);

  const clearTransientVisuals = useCallback(() => {
    setLastMove(null);
    setLungeAnim(null);
    setBossHitFlash(false);
    setSansDodgeAnim(false);
    setBoardShake(false);
    setBeams([]);
    setBursts([]);
    setAfterimages([]);
    setPopups([]);
    setHoveredEntity(null);
    setInspectedEntity(null);
    setConfirmResign(false);
  }, []);

  const destroyOnlineSession = useCallback(
    (sendLeave = true) => {
      clearPendingLock();
      if (sessionRef.current) {
        sessionRef.current.destroy(sendLeave);
        sessionRef.current = null;
      }
      setOnlineRole(null);
      setOnlineRoomCode('');
      setOnlineStatus('idle');
      setOnlineError(null);
      setOnlineDisconnectReason(null);
      setSignalingInfo(null);
      setPeerProfile(null);
      setRematchStatus('idle');
      setConfirmResign(false);
      seqRef.current = 0;
    },
    [clearPendingLock]
  );

  // Clean up WebRTC & Canvas Recorder on unmount
  useEffect(() => {
    return () => {
      if (pendingTimerRef.current !== null) window.clearTimeout(pendingTimerRef.current);
      if (noticeTimerRef.current !== null) window.clearTimeout(noticeTimerRef.current);
      sessionRef.current?.destroy(true);
      sessionRef.current = null;
      recorderRef.current?.dispose();
      recorderRef.current = null;
    };
  }, []);

  const stopRecordingSafely = useCallback(async (keepClip: boolean) => {
    const rec = recorderRef.current;
    if (!rec || !rec.isRecording()) {
      rec?.dispose();
      setIsRecording(false);
      setRecordingElapsedMs(0);
      return;
    }
    if (!keepClip) {
      rec.dispose();
      setIsRecording(false);
      setRecordingElapsedMs(0);
      return;
    }
    const clip = await rec.stop();
    setIsRecording(false);
    setRecordingElapsedMs(0);
    if (clip) {
      setRecordedClip(clip);
    }
  }, []);

  const handleToggleRecording = useCallback(() => {
    if (!gameState) return;
    hapticFeedback('tap');
    soundEngine.play('uiClick');

    if (isRecording) {
      void stopRecordingSafely(true);
      return;
    }

    if (!recorderRef.current) {
      recorderRef.current = new MatchCanvasRecorder();
    }
    const flipped = gameState.mode === 'chess_online' && onlineRole === 'guest' && localOnlineTeam === 'black';
    void recorderRef.current
      .start(gameState, flipped, (clip) => {
        setIsRecording(false);
        setRecordingElapsedMs(0);
        if (clip) setRecordedClip(clip);
      })
      .then((started) => {
        if (started) {
          setRecordedClip(null);
          setRecordingElapsedMs(0);
          setIsRecording(true);
        } else {
          showNotice('Видеозапись не поддерживается этим браузером.');
        }
      });
  }, [gameState, isRecording, localOnlineTeam, onlineRole, showNotice, stopRecordingSafely]);

  const handleDownloadRecordedClip = useCallback(() => {
    if (!recordedClip) return;
    hapticFeedback('tap');
    downloadRecordedClip(recordedClip);
  }, [recordedClip]);

  // Keep recorder synced with latest GameState, update timer, and auto-stop on match end!
  useEffect(() => {
    if (!isRecording) return;
    if (!gameState) {
      recorderRef.current?.dispose();
      setIsRecording(false);
      setRecordingElapsedMs(0);
      return;
    }
    const flipped = gameState.mode === 'chess_online' && onlineRole === 'guest' && localOnlineTeam === 'black';
    recorderRef.current?.updateState(gameState, flipped);
    if (gameState.winner) {
      void stopRecordingSafely(true);
    }
  }, [gameState, isRecording, localOnlineTeam, onlineRole, stopRecordingSafely]);

  useEffect(() => {
    if (!isRecording) return;
    const timer = window.setInterval(() => {
      setRecordingElapsedMs(recorderRef.current?.getElapsedMs() ?? 0);
    }, 500);
    return () => window.clearInterval(timer);
  }, [isRecording]);

  const triggerEvents = useCallback((events: GameEvent[]) => {
    let strongestHaptic: HapticKind | null = null;
    const hapticRank: Record<HapticKind, number> = { tap: 1, hit: 2, ability: 3, heavy: 4 };
    const queueHaptic = (kind: HapticKind) => {
      if (!strongestHaptic || hapticRank[kind] > hapticRank[strongestHaptic]) {
        strongestHaptic = kind;
      }
    };

    for (const ev of events) {
      switch (ev.type) {
        case 'sound':
          soundEngine.play(ev.sfx, {
            unitId: ev.unitId,
            abilityId: ev.abilityId,
            bossId: ev.bossId,
            cue: ev.cue,
          });
          if (
            ev.sfx === 'sandevistan' ||
            ev.sfx === 'victory' ||
            ev.sfx === 'defeat' ||
            ev.sfx === 'bossRoar' ||
            ev.sfx === 'revive' ||
            ev.sfx === 'explosion'
          ) {
            queueHaptic('heavy');
          } else if (
            ev.sfx === 'laser' ||
            ev.sfx === 'choke' ||
            ev.sfx === 'harpoon' ||
            ev.sfx === 'obsidian' ||
            ev.sfx === 'shadowStep' ||
            ev.sfx === 'silentSlash' ||
            ev.sfx === 'bossLaser' ||
            ev.sfx === 'iceFreeze' ||
            ev.sfx === 'sniperShot' ||
            ev.sfx === 'armCannon' ||
            ev.sfx === 'minigun' ||
            ev.sfx === 'lightning' ||
            ev.sfx === 'webSnap' ||
            ev.sfx === 'disguise' ||
            ev.sfx === 'hypnosis' ||
            ev.sfx === 'waterWind' ||
            ev.sfx === 'buffFestive'
          ) {
            queueHaptic('ability');
          } else if (ev.sfx === 'capture' || ev.sfx === 'bossHit' || ev.sfx === 'corpseBite') {
            queueHaptic('hit');
          }
          break;

        case 'move':
          setLastMove({ from: ev.from, to: ev.to });
          queueHaptic('tap');
          if (ev.sandevistan) {
            const id = nextVfxId();
            setAfterimages((prev) => [...prev, { id, from: ev.from, to: ev.to }]);
            window.setTimeout(() => {
              setAfterimages((prev) => prev.filter((a) => a.id !== id));
            }, 780);
          }
          break;

        case 'bounce_attack': {
          queueHaptic('hit');
          const dxTiles = Math.max(-2, Math.min(2, ev.target.col - ev.from.col));
          const dyTiles = Math.max(-2, Math.min(2, ev.target.row - ev.from.row));
          setLungeAnim({ pieceId: ev.pieceId, dxTiles, dyTiles });
          window.setTimeout(() => setLungeAnim(null), 400);

          if (ev.sandevistan) {
            const id = nextVfxId();
            setAfterimages((prev) => [...prev, { id, from: ev.from, to: ev.target }]);
            window.setTimeout(() => {
              setAfterimages((prev) => prev.filter((a) => a.id !== id));
            }, 780);
          }
          break;
        }

        case 'damage': {
          queueHaptic('hit');
          const id = nextVfxId();
          const text = ev.label ?? `-${ev.amount}`;
          const color = ev.targetKind === 'hero' ? 'red' : 'amber';
          setPopups((prev) => [...prev, { id, pos: ev.pos, text, color }]);
          window.setTimeout(() => {
            setPopups((prev) => prev.filter((p) => p.id !== id));
          }, 1180);
          break;
        }

        case 'floating_text': {
          const id = nextVfxId();
          setPopups((prev) => [
            ...prev,
            { id, pos: ev.pos, text: ev.text, color: ev.color },
          ]);
          window.setTimeout(() => {
            setPopups((prev) => prev.filter((p) => p.id !== id));
          }, 1180);
          break;
        }

        case 'vfx_beam': {
          queueHaptic('ability');
          const id = nextVfxId();
          setBeams((prev) => [
            ...prev,
            {
              id,
              kind: ev.kind,
              from: ev.from,
              to: ev.to,
              width: ev.width,
            },
          ]);
          if (
            ev.kind === 'gaster' ||
            ev.kind === 'eye_dash' ||
            ev.kind === 'laser' ||
            ev.kind === 'minigun_burst' ||
            ev.kind === 'chain_lightning' ||
            ev.kind === 'ironman_unibeam' ||
            ev.kind === 'thor_chain_lightning' ||
            ev.kind === 'shockwave_orbital' ||
            ev.kind === 'gman_dual_laser' ||
            ev.kind === 'airstrike_run'
          ) {
            setBoardShake(true);
            window.setTimeout(() => setBoardShake(false), 340);
          }
          window.setTimeout(() => {
            setBeams((prev) => prev.filter((b) => b.id !== id));
          }, 620);
          break;
        }

        case 'vfx_burst': {
          queueHaptic(ev.kind === 'phase2' || ev.kind === 'explosion' ? 'heavy' : 'ability');
          const id = nextVfxId();
          setBursts((prev) => [...prev, { id, kind: ev.kind, pos: ev.pos }]);
          if (ev.kind === 'phase2' || ev.kind === 'explosion') {
            setBoardShake(true);
            window.setTimeout(() => setBoardShake(false), 400);
          }
          window.setTimeout(() => {
            setBursts((prev) => prev.filter((b) => b.id !== id));
          }, 580);
          break;
        }

        case 'capture':
          if (winterEnabledRef.current) {
            const id = nextVfxId();
            setBursts((prev) => [...prev, { id, kind: 'winter_capture', pos: ev.pos }]);
            window.setTimeout(() => {
              setBursts((prev) => prev.filter((b) => b.id !== id));
            }, 620);
          }
          break;

        case 'boss_hit':
          queueHaptic('heavy');
          setBossHitFlash(true);
          setBoardShake(true);
          window.setTimeout(() => {
            setBossHitFlash(false);
            setBoardShake(false);
          }, 360);
          break;

        case 'boss_dodge':
          setSansDodgeAnim(true);
          window.setTimeout(() => setSansDodgeAnim(false), 440);
          break;

        default:
          break;
      }
    }

    if (strongestHaptic) {
      hapticFeedback(strongestHaptic);
    }
  }, []);

  /**
   * Host helper: commits authoritative state locally and broadcasts sync_state + events to Guest.
   */
  const hostCommitAndBroadcast = useCallback(
    (
      nextState: GameState,
      events: GameEvent[],
      hostTeam: Team,
      guestTeam: Team,
      action: GameAction | null = null
    ) => {
      const prevState = stateRef.current;
      stateRef.current = nextState;
      teamsRef.current = { hostTeam, guestTeam };
      seqRef.current += 1;

      setGameState(nextState);
      setLocalOnlineTeam(hostTeam);
      setActiveAbilityId(null);
      setInspectedEntity(null);
      setConfirmResign(false);

      if (nextState.lockedPieceId && nextState.activeTeam === hostTeam) {
        setSelectedPieceId(nextState.lockedPieceId);
      } else {
        setSelectedPieceId(null);
      }

      if (events.length > 0) {
        triggerEvents(events);
      }

      if (action || events.length > 0 || nextState.winner) {
        recordActionStats(prevState, nextState, events, action, hostTeam);
      }

      sessionRef.current?.send({
        type: 'sync_state',
        protocolVersion: PROTOCOL_VERSION,
        rngSeed: nextState.rngSeed,
        state: nextState,
        events,
        hostTeam,
        guestTeam,
        seq: seqRef.current,
      });
    },
    [recordActionStats, triggerEvents]
  );

  /**
   * Host authoritative rematch launcher (supports optional color swap without reconnecting P2P!).
   */
  const startHostRematch = useCallback(
    (swapColors: boolean) => {
      const prevTeams = teamsRef.current;
      const nextHostTeam: Team = swapColors ? prevTeams.guestTeam : prevTeams.hostTeam;
      const nextGuestTeam: Team = swapColors ? prevTeams.hostTeam : prevTeams.guestTeam;

      clearTransientVisuals();
      setRematchStatus('idle');
      soundEngine.play('uiClick');
      const fresh = createChessGame('chess_online', {
        whiteFaction,
        blackFaction,
        modifiers,
        customSetup: customSetupRef.current,
        seed: generateMatchSeed(),
      });
      beginNewMatchTracking(fresh, nextHostTeam, Boolean(customSetupRef.current));
      hostCommitAndBroadcast(fresh, [], nextHostTeam, nextGuestTeam);
    },
    [
      beginNewMatchTracking,
      blackFaction,
      clearTransientVisuals,
      hostCommitAndBroadcast,
      modifiers,
      whiteFaction,
    ]
  );

  const handleHostIncomingMessage = useCallback(
    (msg: P2PMessage) => {
      const current = stateRef.current;
      const { hostTeam, guestTeam } = teamsRef.current;

      switch (msg.type) {
        case 'hello':
          if (current) {
            sessionRef.current?.send({
              type: 'sync_state',
              protocolVersion: PROTOCOL_VERSION,
              rngSeed: current.rngSeed,
              state: current,
              events: [],
              hostTeam,
              guestTeam,
              seq: seqRef.current,
            });
          }
          break;

        case 'action': {
          if (!current) return;
          const validated = validateAndApplyGuestAction(current, guestTeam, msg.action);
          if (!validated.ok) {
            sessionRef.current?.send({
              type: 'action_rejected',
              reason: validated.reason ?? 'Недопустимый ход.',
            });
            return;
          }
          hostCommitAndBroadcast(validated.state, validated.events, hostTeam, guestTeam);
          break;
        }

        case 'resign': {
          if (!current || current.winner) return;
          const res = applyResign(current, guestTeam);
          if (res.valid) {
            hostCommitAndBroadcast(res.state, res.events, hostTeam, guestTeam);
          }
          break;
        }

        case 'rematch_offer':
          setPeerOfferSwapColors(msg.swapColors);
          setRematchStatus('offered_by_peer');
          soundEngine.play('uiClick');
          break;

        case 'rematch_accept':
          startHostRematch(msg.swapColors);
          break;

        case 'rematch_decline':
          setRematchStatus('declined');
          break;

        default:
          break;
      }
    },
    [hostCommitAndBroadcast, startHostRematch]
  );

  const handleGuestIncomingMessage = useCallback(
    (msg: P2PMessage) => {
      switch (msg.type) {
        case 'sync_state': {
          if (msg.seq <= seqRef.current) return; // drop stale/duplicate packets
          seqRef.current = msg.seq;
          const prevState = stateRef.current;
          const pendingGuestAction = lastGuestActionRef.current;
          clearPendingLock();

          const wasGameOver = Boolean(prevState?.winner);
          const isFreshMatch = !msg.state.winner && (wasGameOver || !prevState);

          if (isFreshMatch) {
            const inferredCustom =
              msg.state.boardSize !== 8 ||
              msg.state.pieces.length !== 32 ||
              msg.state.pieces.some((p) => {
                const def = p.unitId ? UNIT_CATALOG[p.unitId] : undefined;
                return Boolean(def?.isSpecial);
              });
            beginNewMatchTracking(msg.state, msg.guestTeam, inferredCustom);
            clearTransientVisuals();
            setRematchStatus('idle');
          }

          teamsRef.current = { hostTeam: msg.hostTeam, guestTeam: msg.guestTeam };
          stateRef.current = msg.state;
          setLocalOnlineTeam(msg.guestTeam);
          setMatchConfig({ kind: 'online' });
          setGameState(msg.state);
          setLobbyOpen(false);
          setStatsOpen(false);
          setActiveAbilityId(null);
          setInspectedEntity(null);
          setConfirmResign(false);

          if (msg.state.lockedPieceId && msg.state.activeTeam === msg.guestTeam) {
            setSelectedPieceId(msg.state.lockedPieceId);
          } else {
            setSelectedPieceId(null);
          }

          if (msg.events.length > 0) {
            triggerEvents(msg.events);
          }

          if (!isFreshMatch && (pendingGuestAction || msg.events.length > 0 || msg.state.winner)) {
            const guestAction =
              prevState && prevState.activeTeam === msg.guestTeam ? pendingGuestAction : null;
            recordActionStats(prevState, msg.state, msg.events, guestAction, msg.guestTeam);
          }
          break;
        }

        case 'action_rejected':
          clearPendingLock();
          showNotice(msg.reason);
          break;

        case 'rematch_offer':
          setPeerOfferSwapColors(msg.swapColors);
          setRematchStatus('offered_by_peer');
          soundEngine.play('uiClick');
          break;

        case 'rematch_accept':
          setRematchStatus('idle');
          break;

        case 'rematch_decline':
          setRematchStatus('declined');
          break;

        default:
          break;
      }
    },
    [
      beginNewMatchTracking,
      clearPendingLock,
      clearTransientVisuals,
      recordActionStats,
      showNotice,
      triggerEvents,
    ]
  );

  const deliverRoomInviteToFriend = useCallback(
    async (friend: FriendEntry, roomCodeToSend: string) => {
      const presence = presenceRef.current;
      if (!presence) return;
      setInvitingFriendId(friend.id);
      setInviteFeedback(null);
      try {
        const res = await presence.sendRoomInvite(friend.id, roomCodeToSend, {
          boardSize: customSetupRef.current?.boardSize ?? 8,
          whiteFaction,
          blackFaction,
          modifiers,
        });
        setInviteFeedback({
          friendId: friend.id,
          ok: res.ok,
          text: res.ok
            ? `Приглашение отправлено (${roomCodeToSend})!`
            : res.error ?? 'Друг недоступен.',
        });
      } finally {
        setInvitingFriendId(null);
      }
    },
    [blackFaction, modifiers, whiteFaction]
  );

  const handleCreateOnlineRoom = useCallback(() => {
    soundEngine.play('uiClick');
    destroyOnlineSession(false);
    setOnlineRole('host');
    setOnlineError(null);
    setOnlineDisconnectReason(null);

    const session = createHostSession({
      localProfile: getLocalPeerSummaryWithCrown(),
      onIceConfigResolved: (cfg) => {
        setIceConfigInfo(cfg);
      },
      onSignalingChange: (info) => {
        setSignalingInfo(info);
      },
      onPeerProfile: (profile) => {
        setPeerProfile(profile);
        friendsManager.updateFriendProfile(profile, true);
      },
      onRoomReady: (code) => {
        setOnlineRoomCode(code);
        const queuedFriend = pendingInviteFriendRef.current;
        if (queuedFriend) {
          pendingInviteFriendRef.current = null;
          void deliverRoomInviteToFriend(queuedFriend, code);
        }
      },
      onStatusChange: (status) => {
        setOnlineStatus(status);
      },
      onConnected: () => {
        soundEngine.play('uiClick');
        clearTransientVisuals();
        setOnlineError(null);
        setOnlineDisconnectReason(null);
        setLobbyOpen(false);
        setFriendsOpen(false);
        setStatsOpen(false);
        setMatchConfig({ kind: 'online' });
        setRematchStatus('idle');

        const fresh = createChessGame('chess_online', {
          whiteFaction,
          blackFaction,
          modifiers,
          customSetup: customSetupRef.current,
          seed: generateMatchSeed(),
        });
        beginNewMatchTracking(fresh, 'white', Boolean(customSetupRef.current));
        hostCommitAndBroadcast(fresh, [], 'white', 'black');
      },
      onMessage: handleHostIncomingMessage,
      onPeerDisconnected: (reason) => {
        clearPendingLock();
        setOnlineDisconnectReason(reason);
      },
      onError: (message) => {
        pendingInviteFriendRef.current = null;
        setOnlineError(message);
      },
    });

    sessionRef.current = session;
  }, [
    beginNewMatchTracking,
    blackFaction,
    clearPendingLock,
    clearTransientVisuals,
    deliverRoomInviteToFriend,
    destroyOnlineSession,
    handleHostIncomingMessage,
    hostCommitAndBroadcast,
    modifiers,
    whiteFaction,
  ]);

  const handleInviteFriend = useCallback(
    (friend: FriendEntry) => {
      if (onlineRole === 'host' && onlineStatus === 'waiting_guest' && onlineRoomCode) {
        void deliverRoomInviteToFriend(friend, onlineRoomCode);
        return;
      }
      pendingInviteFriendRef.current = friend;
      setFriendsOpen(false);
      setLobbyInitialTab('create');
      setLobbyInitialCode('');
      setLobbyOpen(true);
      handleCreateOnlineRoom();
    },
    [deliverRoomInviteToFriend, handleCreateOnlineRoom, onlineRole, onlineRoomCode, onlineStatus]
  );

  const handleJoinOnlineRoom = useCallback(
    (code: string) => {
      soundEngine.play('uiClick');
      destroyOnlineSession(false);
      setOnlineRole('guest');
      setOnlineRoomCode(code);
      setOnlineError(null);
      setOnlineDisconnectReason(null);

      const session = joinGuestSession(code, {
        localProfile: getLocalPeerSummaryWithCrown(),
        onIceConfigResolved: (cfg) => {
          setIceConfigInfo(cfg);
        },
        onSignalingChange: (info) => {
          setSignalingInfo(info);
        },
        onPeerProfile: (profile) => {
          setPeerProfile(profile);
          friendsManager.updateFriendProfile(profile, true);
        },
        onStatusChange: (status) => {
          setOnlineStatus(status);
        },
        onConnected: () => {
          setOnlineError(null);
          setOnlineDisconnectReason(null);
        },
        onMessage: handleGuestIncomingMessage,
        onPeerDisconnected: (reason) => {
          clearPendingLock();
          setOnlineDisconnectReason(reason);
        },
        onError: (message) => {
          clearPendingLock();
          setOnlineError(message);
        },
      });

      sessionRef.current = session;
    },
    [clearPendingLock, destroyOnlineSession, handleGuestIncomingMessage]
  );

  const handleAcceptRoomInvite = useCallback(
    (invite: IncomingRoomInvite) => {
      setIncomingInvite(null);
      setFriendsOpen(false);
      setProfileOpen(false);
      setStatsOpen(false);
      setProductivityOpen(false);
      clearTransientVisuals();
      setGameState(null);
      setMatchConfig(null);
      setLobbyInitialTab('join');
      setLobbyInitialCode(invite.roomCode);
      setLobbyOpen(true);
      handleJoinOnlineRoom(invite.roomCode);
    },
    [clearTransientVisuals, handleJoinOnlineRoom]
  );

  const handleDeclineRoomInvite = useCallback(() => {
    setIncomingInvite(null);
  }, []);

  const handleAddPeerAsFriend = useCallback(() => {
    if (!peerProfile) return;
    friendsManager.addFriend(peerProfile.profileId, {
      selfProfileId: localProfile.profileId,
      profileHint: peerProfile,
      seenNow: true,
    });
  }, [localProfile.profileId, peerProfile]);

  const handleCancelLobbyPending = useCallback(() => {
    soundEngine.play('uiClick');
    destroyOnlineSession(true);
  }, [destroyOnlineSession]);

  const handleCloseLobby = useCallback(() => {
    soundEngine.play('uiClick');
    destroyOnlineSession(true);
    stripRoomQueryParam();
    setLobbyOpen(false);
  }, [destroyOnlineSession, stripRoomQueryParam]);

  const handleOpenOnlineLobby = useCallback((preserveCustomSetup = false) => {
    soundEngine.play('uiClick');
    destroyOnlineSession(false);
    setStatsOpen(false);
    if (!preserveCustomSetup) {
      customSetupRef.current = null;
    }
    setLobbyInitialTab('create');
    setLobbyInitialCode('');
    setLobbyOpen(true);
  }, [destroyOnlineSession]);

  const handleOpenStats = useCallback(() => {
    soundEngine.play('uiClick');
    setStatsOpen(true);
  }, []);

  const handleCloseStats = useCallback(() => {
    soundEngine.play('uiClick');
    setStatsOpen(false);
  }, []);

  const dispatchAction = useCallback(
    (action: GameAction) => {
      const current = stateRef.current;
      if (!current || current.winner) return;

      // Online P2P Host-Authoritative dispatch
      if (current.mode === 'chess_online') {
        if (!sessionRef.current || onlineStatus !== 'connected') return;
        if (isActionPending) return;
        if (current.activeTeam !== localOnlineTeam) return;

        if (onlineRole === 'host') {
          const result = applyGameAction(current, action);
          if (!result.valid) return;
          const { hostTeam, guestTeam } = teamsRef.current;
          hostCommitAndBroadcast(result.state, result.events, hostTeam, guestTeam, action);
        } else if (onlineRole === 'guest') {
          armPendingLock();
          lastGuestActionRef.current = action;
          setActiveAbilityId(null);
          setInspectedEntity(null);
          const sent = sessionRef.current.send({ type: 'action', action });
          if (!sent) {
            clearPendingLock();
            showNotice('Не удалось отправить ход: канал P2P закрыт.');
          }
        }
        return;
      }

      // Offline / Local modes (computed outside setGameState so React StrictMode never double-counts)
      const result = applyGameAction(current, action);
      if (!result.valid) return;

      stateRef.current = result.state;
      setGameState(result.state);
      triggerEvents(result.events);
      recordActionStats(current, result.state, result.events, action, 'white');

      if (result.state.lockedPieceId) {
        setSelectedPieceId(result.state.lockedPieceId);
      } else if (action.type === 'END_TURN' || result.state.activeTeam !== current.activeTeam) {
        setSelectedPieceId(null);
      } else if (action.type === 'MOVE_PIECE' || action.type === 'USE_ABILITY') {
        if (result.state.mode === 'boss_raid') {
          const updatedPiece = result.state.pieces.find((p) => p.id === action.pieceId);
          setSelectedPieceId(
            updatedPiece && !updatedPiece.hasActedThisTurn ? action.pieceId : null
          );
        } else {
          setSelectedPieceId(null);
        }
      }
      setActiveAbilityId(null);
      setInspectedEntity(null);
    },
    [
      armPendingLock,
      clearPendingLock,
      hostCommitAndBroadcast,
      isActionPending,
      localOnlineTeam,
      onlineRole,
      onlineStatus,
      recordActionStats,
      showNotice,
      triggerEvents,
    ]
  );

  const handleConfirmResign = useCallback(() => {
    const current = stateRef.current;
    if (!current || current.mode !== 'chess_online' || current.winner) return;
    setConfirmResign(false);
    soundEngine.play('uiClick');

    if (onlineRole === 'host') {
      const { hostTeam, guestTeam } = teamsRef.current;
      const res = applyResign(current, hostTeam);
      if (res.valid) {
        hostCommitAndBroadcast(res.state, res.events, hostTeam, guestTeam);
      }
    } else if (onlineRole === 'guest') {
      armPendingLock();
      const sent = sessionRef.current?.send({ type: 'resign' });
      if (!sent) {
        clearPendingLock();
        showNotice('Не удалось отправить сдачу: канал P2P закрыт.');
      }
    }
  }, [armPendingLock, clearPendingLock, hostCommitAndBroadcast, onlineRole, showNotice]);

  const handleOfferRematch = useCallback((swapColors: boolean) => {
    soundEngine.play('uiClick');
    setRematchStatus('offered_by_me');
    sessionRef.current?.send({ type: 'rematch_offer', swapColors });
  }, []);

  const handleAcceptRematch = useCallback(() => {
    soundEngine.play('uiClick');
    if (onlineRole === 'host') {
      sessionRef.current?.send({ type: 'rematch_accept', swapColors: peerOfferSwapColors });
      startHostRematch(peerOfferSwapColors);
    } else {
      setRematchStatus('idle');
      sessionRef.current?.send({ type: 'rematch_accept', swapColors: peerOfferSwapColors });
    }
  }, [onlineRole, peerOfferSwapColors, startHostRematch]);

  const handleDeclineRematch = useCallback(() => {
    soundEngine.play('uiClick');
    setRematchStatus('idle');
    sessionRef.current?.send({ type: 'rematch_decline' });
  }, []);

  const startChessMatch = useCallback(
    (vsAi: boolean, customSetup: CustomBoardSetup | null = null, overrideModifiers?: MatchModifiers) => {
      soundEngine.play('uiClick');
      hapticFeedback('tap');
      destroyOnlineSession(true);
      stripRoomQueryParam();
      clearTransientVisuals();
      setStatsOpen(false);
      setConstructorOpen(false);
      setAbilityFirstTarget(null);
      setPendingPromotion(null);
      setSelectedCorpseId(null);
      customSetupRef.current = customSetup;
      const fresh = createChessGame(vsAi ? 'chess_ai' : 'chess_pvp', {
        whiteFaction,
        blackFaction,
        modifiers: overrideModifiers ?? modifiers,
        customSetup,
        seed: generateMatchSeed(),
      });
      beginNewMatchTracking(fresh, 'white', Boolean(customSetup));
      stateRef.current = fresh;
      setMatchConfig({ kind: 'chess', vsAi });
      setGameState(fresh);
      setSelectedPieceId(null);
      setActiveAbilityId(null);
      setAiThinking(false);
    },
    [
      beginNewMatchTracking,
      blackFaction,
      clearTransientVisuals,
      destroyOnlineSession,
      modifiers,
      stripRoomQueryParam,
      whiteFaction,
    ]
  );

  const handleLaunchFromConstructor = useCallback(
    (
      mode: 'chess_ai' | 'chess_pvp' | 'chess_online',
      setup: CustomBoardSetup,
      nextModifiers: MatchModifiers
    ) => {
      setModifiers(nextModifiers);
      if (mode === 'chess_online') {
        customSetupRef.current = setup;
        setConstructorOpen(false);
        handleOpenOnlineLobby(true);
        return;
      }
      startChessMatch(mode === 'chess_ai', setup, nextModifiers);
    },
    [handleOpenOnlineLobby, startChessMatch]
  );

  const startBossMatch = useCallback(
    (bossId: BossId, factionOverride?: FactionId, difficultyOverride?: BossDifficulty) => {
      const faction = factionOverride ?? bossFaction;
      const difficulty = difficultyOverride ?? bossDifficulty;
      soundEngine.play('uiClick');
      hapticFeedback('tap');
      destroyOnlineSession(true);
      stripRoomQueryParam();
      clearTransientVisuals();
      setStatsOpen(false);
      setSelectedCorpseId(null);
      const fresh = createBossGame(bossId, undefined, faction, difficulty);
      beginNewMatchTracking(fresh, 'white', false);
      stateRef.current = fresh;
      setMatchConfig({ kind: 'boss', bossId, faction, difficulty });
      setGameState(fresh);
      setSelectedPieceId(null);
      setActiveAbilityId(null);
      setAiThinking(false);
    },
    [
      beginNewMatchTracking,
      bossDifficulty,
      bossFaction,
      clearTransientVisuals,
      destroyOnlineSession,
      stripRoomQueryParam,
    ]
  );

  const handleRematch = useCallback(() => {
    if (!matchConfig || matchConfig.kind === 'online') return;
    void stopRecordingSafely(false);
    if (matchConfig.kind === 'chess') {
      startChessMatch(matchConfig.vsAi, customSetupRef.current);
    } else {
      startBossMatch(matchConfig.bossId, matchConfig.faction, matchConfig.difficulty);
    }
  }, [matchConfig, startBossMatch, startChessMatch, stopRecordingSafely]);

  const handleBackToMenu = useCallback(() => {
    soundEngine.play('uiClick');
    void stopRecordingSafely(true);
    destroyOnlineSession(true);
    stripRoomQueryParam();
    clearTransientVisuals();
    lastGuestActionRef.current = null;
    stateRef.current = null;
    setLobbyOpen(false);
    setMatchConfig(null);
    setGameState(null);
    setSelectedPieceId(null);
    setActiveAbilityId(null);
    setAiThinking(false);
  }, [clearTransientVisuals, destroyOnlineSession, stopRecordingSafely, stripRoomQueryParam]);

  // Always reset viewport scroll to top when entering a match or Classic Chess
  useEffect(() => {
    if (typeof window !== 'undefined' && (gameState || classicChessOpen || optimusTitanOpen)) {
      window.scrollTo({ top: 0, behavior: 'auto' });
    }
  }, [Boolean(gameState), classicChessOpen, optimusTitanOpen]);

  // Dynamic music mood & boss intensity sync (menu / chess / boss + Phase 2 adrenaline boost)
  useEffect(() => {
    if (!gameState) {
      soundEngine.setMusicMood('menu');
      soundEngine.setBossIntensity(false);
      return;
    }
    if (gameState.mode === 'boss_raid') {
      soundEngine.setMusicMood('boss');
      const boss = gameState.boss;
      const intense = Boolean(
        boss &&
          (boss.phase === 2 ||
            (boss.id === 'wall_of_flesh' && (boss.hp <= boss.maxHp * 0.5 || boss.pos.row >= 4)) ||
            (boss.id === 'sans' && boss.dodgeCharges <= 2))
      );
      soundEngine.setBossIntensity(intense);
    } else {
      soundEngine.setMusicMood('chess');
      soundEngine.setBossIntensity(false);
    }
  }, [gameState]);

  // AI turn driver for Crossover Chess vs AI
  useEffect(() => {
    if (!gameState || gameState.winner) {
      setAiThinking(false);
      return;
    }
    if (gameState.mode === 'chess_ai' && gameState.activeTeam === 'black') {
      setAiThinking(true);
      const timer = window.setTimeout(() => {
        const aiMove = chooseAiAction(gameState);
        setAiThinking(false);
        if (aiMove) {
          dispatchAction(aiMove);
        }
      }, 460);
      return () => window.clearTimeout(timer);
    }
    setAiThinking(false);
  }, [gameState, dispatchAction]);

  const isOnlineMode = gameState?.mode === 'chess_online';
  const isMyOnlineTurn =
    !isOnlineMode ||
    (onlineStatus === 'connected' && gameState?.activeTeam === localOnlineTeam);
  const inputLocked =
    aiThinking || (isOnlineMode && (!isMyOnlineTurn || isActionPending));
  const boardFlipped = Boolean(isOnlineMode && localOnlineTeam === 'black');

  const selectedPiece = useMemo(() => {
    if (!gameState || !selectedPieceId) return null;
    return gameState.pieces.find((p) => p.id === selectedPieceId) ?? null;
  }, [gameState, selectedPieceId]);

  const legalMoves = useMemo(() => {
    if (!gameState || !selectedPiece || inputLocked) return [];
    return getLegalMoves(gameState, selectedPiece);
  }, [gameState, selectedPiece, inputLocked]);

  const activeAbilityInfo = useMemo(() => {
    if (!gameState || !selectedPiece || !activeAbilityId || inputLocked) {
      return { canUse: false, targets: [] as Pos[], isSelfCast: false, twoStepTarget: false };
    }
    return getAbilityAvailability(gameState, selectedPiece, activeAbilityId);
  }, [gameState, selectedPiece, activeAbilityId, inputLocked]);

  const selectedCorpse = useMemo(() => {
    if (!gameState || !selectedCorpseId) return null;
    return (
      (gameState.neutrals ?? []).find(
        (n) => n.id === selectedCorpseId && n.kind === 'corpse'
      ) ?? null
    );
  }, [gameState, selectedCorpseId]);

  // Compute effective highlight targets (including 2nd-step targeting for Medic Swap / Phobos Hypnosis & 100%-controlled Corpse!)
  const displayedAbilityTargets = useMemo(() => {
    if (!gameState) return [] as Pos[];
    if (selectedCorpse) {
      const { moveCells, attackCells } = getCorpseCommandTargets(
        gameState,
        selectedCorpse,
        gameState.activeTeam
      );
      return [...moveCells, ...attackCells];
    }
    if (!activeAbilityId || !selectedPiece) return [];
    if (abilityFirstTarget && activeAbilityInfo.twoStepTarget) {
      return getSecondaryAbilityTargets(gameState, selectedPiece, activeAbilityId, abilityFirstTarget);
    }
    return activeAbilityInfo.targets;
  }, [gameState, selectedCorpse, activeAbilityId, selectedPiece, abilityFirstTarget, activeAbilityInfo]);

  const handleSelectAbility = useCallback(
    (abilityId: AbilityId) => {
      if (!gameState || !selectedPiece || inputLocked) return;

      if (activeAbilityId === abilityId) {
        soundEngine.play('uiClick');
        hapticFeedback('tap');
        setActiveAbilityId(null);
        setAbilityFirstTarget(null);
        return;
      }

      const check = getAbilityAvailability(gameState, selectedPiece, abilityId);
      if (!check.canUse) return;

      if (check.isSelfCast) {
        setInspectedEntity(null);
        setAbilityFirstTarget(null);
        setSelectedCorpseId(null);
        dispatchAction({
          type: 'USE_ABILITY',
          pieceId: selectedPiece.id,
          abilityId,
        });
        return;
      }

      soundEngine.play('uiClick');
      hapticFeedback('tap');
      setInspectedEntity(null);
      setSelectedCorpseId(null);
      setAbilityFirstTarget(null);
      setActiveAbilityId(abilityId);
    },
    [gameState, selectedPiece, inputLocked, activeAbilityId, dispatchAction]
  );

  // Unified Back stack registrations (Escape now / Android hardware Back in Capacitor later)
  const closeConfirmResign = useCallback(() => setConfirmResign(false), []);
  const closeInspect = useCallback(() => setInspectedEntity(null), []);
  const cancelCorpseSelection = useCallback(() => setSelectedCorpseId(null), []);
  const cancelAbilityTarget = useCallback(() => setActiveAbilityId(null), []);
  const clearPieceSelection = useCallback(() => setSelectedPieceId(null), []);

  useBackHandler(confirmResign, closeConfirmResign, 30);
  useBackHandler(inspectedEntity !== null, closeInspect, 25);
  useBackHandler(selectedCorpseId !== null, cancelCorpseSelection, 22);
  useBackHandler(activeAbilityId !== null, cancelAbilityTarget, 20);
  useBackHandler(
    Boolean(selectedPieceId && gameState && !gameState.lockedPieceId),
    clearPieceSelection,
    10
  );

  // Keyboard shortcuts: Esc -> unified Back stack; Q -> 1st active ability, E -> 2nd active ability
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        if (dispatchBackNavigation()) {
          e.preventDefault();
        }
        return;
      }
      if (!gameState || gameState.winner || inputLocked || !selectedPiece) return;
      const actives = getActiveAbilities(selectedPiece);
      if (e.key === 'q' || e.key === 'Q' || e.key === 'й' || e.key === 'Й') {
        if (actives[0]) handleSelectAbility(actives[0].id);
      } else if (e.key === 'e' || e.key === 'E' || e.key === 'у' || e.key === 'У') {
        if (actives[1]) handleSelectAbility(actives[1].id);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [gameState, inputLocked, selectedPiece, handleSelectAbility]);

  const handleCellClick = useCallback(
    (pos: Pos) => {
      if (!gameState || gameState.winner) return;

      const isBossMode = gameState.mode === 'boss_raid';

      if (!inputLocked) {
        // 0. If currently luring a Neutral Corpse
        if (selectedCorpseId) {
          if (displayedAbilityTargets.some((t) => samePos(t, pos))) {
            dispatchAction({
              type: 'LURE_CORPSE',
              neutralId: selectedCorpseId,
              to: pos,
            });
            setSelectedCorpseId(null);
            return;
          }
          const clickedEnemy = getPieceAt(gameState, pos);
          if (clickedEnemy && clickedEnemy.team !== gameState.activeTeam && isKingUnit(clickedEnemy)) {
            achievementsManager.unlock('corpse_king_try');
          }
          setSelectedCorpseId(null);
        }

        // 1. If currently targeting an active ability (supports 1-step & 2-step abilities!)
        if (activeAbilityId && selectedPiece) {
          if (displayedAbilityTargets.some((t) => samePos(t, pos))) {
            if (activeAbilityInfo.twoStepTarget && !abilityFirstTarget) {
              const step2Targets = getSecondaryAbilityTargets(
                gameState,
                selectedPiece,
                activeAbilityId,
                pos
              );
              if (step2Targets.length <= 1) {
                setInspectedEntity(null);
                dispatchAction({
                  type: 'USE_ABILITY',
                  pieceId: selectedPiece.id,
                  abilityId: activeAbilityId,
                  target: pos,
                  secondaryTarget: step2Targets[0],
                });
                setAbilityFirstTarget(null);
                return;
              }
              soundEngine.play('uiClick');
              hapticFeedback('tap');
              setAbilityFirstTarget(pos);
              return;
            }
            setInspectedEntity(null);
            dispatchAction({
              type: 'USE_ABILITY',
              pieceId: selectedPiece.id,
              abilityId: activeAbilityId,
              target: abilityFirstTarget ?? pos,
              secondaryTarget: abilityFirstTarget ? pos : undefined,
            });
            setAbilityFirstTarget(null);
            return;
          }
          setActiveAbilityId(null);
          setAbilityFirstTarget(null);
        }

        // 2. If a selected piece can legally move/attack `pos`
        if (selectedPiece) {
          const move = legalMoves.find((m) => samePos(m.to, pos));
          if (move) {
            setInspectedEntity(null);
            if (move.requiresPromotionChoice) {
              soundEngine.play('uiClick');
              setPendingPromotion({ pieceId: selectedPiece.id, to: pos });
              return;
            }
            dispatchAction({
              type: 'MOVE_PIECE',
              pieceId: selectedPiece.id,
              to: pos,
            });
            return;
          }
        }

        // 2.5 Click a Neutral Corpse to command it (100% move to green cell or attack red enemy)
        const clickedNeutral = getNeutralAt(gameState, pos);
        if (clickedNeutral && clickedNeutral.kind === 'corpse' && !gameState.lockedPieceId) {
          soundEngine.play('uiClick');
          hapticFeedback('tap');
          setSelectedPieceId(null);
          setActiveAbilityId(null);
          setAbilityFirstTarget(null);
          setInspectedEntity(null);
          setSelectedCorpseId((prev) => (prev === clickedNeutral.id ? null : clickedNeutral.id));
          return;
        }

        // 3. Select a controllable friendly piece on `pos`
        const clickedOwnPiece = getPieceAt(gameState, pos);
        if (clickedOwnPiece) {
          const allowedTeam = isOnlineMode ? localOnlineTeam : gameState.activeTeam;
          const isOwnControllable =
            !clickedOwnPiece.isBossAlly &&
            !clickedOwnPiece.isPlayerAlly &&
            clickedOwnPiece.team === allowedTeam &&
            clickedOwnPiece.team === gameState.activeTeam &&
            (!gameState.lockedPieceId || clickedOwnPiece.id === gameState.lockedPieceId);

          if (isOwnControllable) {
            soundEngine.play('uiClick');
            hapticFeedback('tap');
            setSelectedPieceId(clickedOwnPiece.id);
            setActiveAbilityId(null);
            setAbilityFirstTarget(null);
            setSelectedCorpseId(null);
            setInspectedEntity(null);
            return;
          }
        }
      }

      // 4. Touch / Mobile Entity Inspection (enemy piece, boss, minion, obsidian, or locked unit)
      const inspectPiece = getPieceAt(gameState, pos);
      const inspectMinion = getMinionAt(gameState, pos);
      const inspectObstacle = getObstacleAt(gameState, pos);
      const inspectBoss =
        isBossMode && gameState.boss && isBossAt(gameState.boss, pos) ? gameState.boss : null;
      const inspectLava = (gameState.zones ?? []).find(
        (z) => z.kind === 'scorched_lava' && samePos(z.pos, pos)
      );
      const inspectElectrified = (gameState.zones ?? []).find(
        (z) => z.kind === 'electrified_tile' && samePos(z.pos, pos)
      );
      const inspectEmp = (gameState.zones ?? []).find(
        (z) => z.kind === 'emp_zone' && samePos(z.pos, pos)
      );

      const entityToInspect: HoveredEntity | null = inspectPiece
        ? { kind: 'piece', piece: inspectPiece, isBossMode }
        : inspectMinion
          ? { kind: 'minion', minion: inspectMinion }
          : inspectObstacle
            ? { kind: 'obstacle', obstacle: inspectObstacle }
            : inspectBoss
              ? { kind: 'boss', boss: inspectBoss }
              : inspectLava
                ? { kind: 'lava', turnsRemaining: inspectLava.turnsRemaining }
                : inspectElectrified
                  ? { kind: 'electrified', turnsRemaining: inspectElectrified.turnsRemaining }
                  : inspectEmp
                    ? { kind: 'emp', turnsRemaining: inspectEmp.turnsRemaining }
                    : null;

      if (entityToInspect) {
        soundEngine.play('uiClick');
        hapticFeedback('tap');
        setInspectedEntity(entityToInspect);
        setHoveredEntity(entityToInspect);
        return;
      }

      setInspectedEntity(null);
      if (!inputLocked && !gameState.lockedPieceId) {
        setSelectedPieceId(null);
        setActiveAbilityId(null);
      }
    },
    [
      gameState,
      inputLocked,
      selectedCorpseId,
      activeAbilityId,
      selectedPiece,
      abilityFirstTarget,
      displayedAbilityTargets,
      activeAbilityInfo,
      legalMoves,
      isOnlineMode,
      localOnlineTeam,
      dispatchAction,
    ]
  );

  const handleConfirmPromotion = (unitId: UnitId) => {
    if (!pendingPromotion) return;
    const { pieceId, to } = pendingPromotion;
    setPendingPromotion(null);
    dispatchAction({ type: 'MOVE_PIECE', pieceId, to, promotionUnitId: unitId });
  };

  // Secret Mode #1: Classic FIDE Chess (completely isolated from arcade mechanics/music)
  if (!gameState && classicChessOpen) {
    return (
      <>
        <AchievementToast />
        <ClassicChessView onBackToMenu={() => setClassicChessOpen(false)} />
        <RobloxKickModal isOpen={robloxKickOpen} onClose={() => setRobloxKickOpen(false)} />
      </>
    );
  }

  // Secret Mode #2: Optimus Prime Titan Mode (50/50 Platinum, completely isolated from PvP & stats!)
  if (!gameState && optimusTitanOpen) {
    return (
      <>
        <AchievementToast />
        <OptimusTitanView onBackToMenu={() => setOptimusTitanOpen(false)} />
        <RobloxKickModal isOpen={robloxKickOpen} onClose={() => setRobloxKickOpen(false)} />
      </>
    );
  }

  // Main Menu Screen (+ optional Online P2P Lobby, Profile, Friends, Productivity, Stats, Changelog & Constructor Modals)
  if (!gameState) {
    return (
      <>
        <WinterEffectsLayer enabled={winterEnabled} />
        <AchievementToast />
        <RoomInviteBanner
          invite={incomingInvite}
          onAccept={handleAcceptRoomInvite}
          onDecline={handleDeclineRoomInvite}
        />
        <MainMenu
          whiteFaction={whiteFaction}
          blackFaction={blackFaction}
          bossFaction={bossFaction}
          bossDifficulty={bossDifficulty}
          modifiers={modifiers}
          playerProfile={localProfile}
          friendsCount={friendsCount}
          unseenAchievementsCount={unseenAchievementsCount}
          classicChessUnlocked={classicChessUnlocked}
          optimusTitanUnlocked={optimusTitanUnlocked}
          onChangeWhiteFaction={setWhiteFaction}
          onChangeBlackFaction={setBlackFaction}
          onChangeBossFaction={setBossFaction}
          onChangeBossDifficulty={setBossDifficulty}
          onChangeModifiers={handleChangeModifiers}
          onStartChess={(vsAi) => startChessMatch(vsAi, null)}
          onOpenOnlineLobby={() => handleOpenOnlineLobby(false)}
          onOpenConstructor={() => setConstructorOpen(true)}
          onStartBoss={startBossMatch}
          onOpenClassicChess={() => {
            soundEngine.play('uiClick');
            setClassicChessOpen(true);
          }}
          onOpenOptimusTitan={() => {
            soundEngine.play('bossRoar');
            setOptimusTitanOpen(true);
          }}
          onOpenChangelog={() => {
            soundEngine.unlockAudio();
            setChangelogWelcomeOpen(false);
            setChangelogOpen(true);
          }}
          onOpenProfile={() => {
            soundEngine.play('uiClick');
            setProfileOpen(true);
          }}
          onOpenFriends={() => {
            soundEngine.play('uiClick');
            setFriendsOpen(true);
          }}
          onOpenProductivity={() => {
            soundEngine.play('uiClick');
            setProductivityOpen(true);
          }}
          onOpenStats={handleOpenStats}
          onOpenHowToPlay={() => setHowToPlayOpen(true)}
          onOpenBugReport={() => setBugReportOpen(true)}
        />
        {lobbyOpen && (
          <OnlineLobbyModal
            initialTab={lobbyInitialTab}
            initialCode={lobbyInitialCode}
            status={onlineStatus}
            roomCode={onlineRoomCode}
            errorMessage={onlineError}
            iceConfigInfo={iceConfigInfo}
            signalingInfo={signalingInfo}
            localProfile={localProfile}
            invitingFriendId={invitingFriendId}
            inviteFeedback={inviteFeedback}
            whiteFaction={whiteFaction}
            blackFaction={blackFaction}
            onChangeWhiteFaction={setWhiteFaction}
            onChangeBlackFaction={setBlackFaction}
            modifiers={modifiers}
            onChangeModifiers={handleChangeModifiers}
            onInviteFriend={handleInviteFriend}
            onCreateRoom={handleCreateOnlineRoom}
            onJoinRoom={handleJoinOnlineRoom}
            onCancelPending={handleCancelLobbyPending}
            onClose={handleCloseLobby}
          />
        )}
        <ProfileModal open={profileOpen} onClose={() => setProfileOpen(false)} />
        <FriendsModal
          open={friendsOpen}
          presence={presenceRef.current}
          invitingFriendId={invitingFriendId}
          inviteFeedback={inviteFeedback}
          onInviteFriend={handleInviteFriend}
          onCreateRoom={() => handleOpenOnlineLobby(false)}
          onClose={() => setFriendsOpen(false)}
        />
        <ProductivityModal open={productivityOpen} onClose={() => setProductivityOpen(false)} />
        <StatsModal
          open={statsOpen}
          onOpenProfile={() => setProfileOpen(true)}
          onClose={handleCloseStats}
        />
        <HowToPlayModal open={howToPlayOpen} onClose={() => setHowToPlayOpen(false)} />
        <BugReportModal
          open={bugReportOpen}
          gameState={null}
          recordedClip={recordedClip}
          onClose={() => setBugReportOpen(false)}
        />
        <BoardConstructorModal
          open={constructorOpen}
          initialModifiers={modifiers}
          onClose={() => setConstructorOpen(false)}
          onLaunchMatch={handleLaunchFromConstructor}
        />
        <ChangelogWelcomeOverlay
          isOpen={changelogWelcomeOpen && !changelogOpen && !lobbyOpen}
          onOpenChangelog={() => {
            markChangelogSeen(CURRENT_CHANGELOG_VERSION);
            setChangelogWelcomeOpen(false);
            setChangelogOpen(true);
          }}
          onDismiss={() => setChangelogWelcomeOpen(false)}
        />
        <ChangelogModal isOpen={changelogOpen} onClose={() => setChangelogOpen(false)} />
        <RobloxKickModal isOpen={robloxKickOpen} onClose={() => setRobloxKickOpen(false)} />
      </>
    );
  }

  const onlineHudInfo: OnlineHudInfo | null =
    isOnlineMode && onlineRole
      ? {
          role: onlineRole,
          localTeam: localOnlineTeam,
          roomCode: onlineRoomCode,
          status: onlineStatus === 'idle' ? 'disconnected' : onlineStatus,
          isMyTurn: isMyOnlineTurn,
          isActionPending,
          localProfile,
          peerProfile,
        }
      : null;

  const onlineRematchProps: OnlineRematchProps | null = isOnlineMode
    ? {
        localTeam: localOnlineTeam,
        peerConnected: onlineStatus === 'connected',
        rematchStatus,
        peerOfferSwapColors,
        localProfile,
        peerProfile,
        isPeerFriend: peerProfile ? friendsManager.isFriend(peerProfile.profileId) : false,
        isPeerBlocked: peerProfile ? friendsManager.isBlocked(peerProfile.profileId) : false,
        onAddPeerAsFriend: handleAddPeerAsFriend,
        onOfferRematch: handleOfferRematch,
        onAcceptRematch: handleAcceptRematch,
        onDeclineRematch: handleDeclineRematch,
      }
    : null;

  return (
    <>
      <WinterEffectsLayer enabled={winterEnabled} />
      <AchievementToast />
      <RoomInviteBanner
        invite={incomingInvite}
        onAccept={handleAcceptRoomInvite}
        onDecline={handleDeclineRoomInvite}
      />
      <div className="safe-app-shell relative z-10 mx-auto flex w-full max-w-[1220px] flex-col">
        {/* Top Arcade Header (single non-overflowing row on 360px including Boss Raid status pill + 5 right icons!) */}
        <header className="mb-2 flex items-center justify-between gap-1 rounded-2xl border border-bb-border bg-bb-card px-2 py-1.5 shadow-lg sm:mb-3 sm:gap-2 sm:px-4 sm:py-2.5">
        <div className="flex min-w-0 items-center gap-1 sm:gap-3">
          <button
            type="button"
            aria-label="В меню"
            onClick={handleBackToMenu}
            className="inline-flex min-h-[36px] shrink-0 items-center justify-center gap-1.5 rounded-xl border border-bb-border bg-bb-inset px-2 py-1.5 text-xs font-bold text-bb-text transition hover:border-bb-accent sm:min-h-[38px] sm:px-3 cursor-pointer"
          >
            <ArrowLeft className="h-4 w-4 sm:h-3.5 sm:w-3.5" />
            <span className="hidden sm:inline">Меню</span>
          </button>

          <div className="hidden sm:block">
            <h1 className="bb-hero-title text-lg font-black tracking-wider sm:text-xl">
              BOARD BREAKERS
            </h1>
          </div>

          {/* Compact Mobile Turn / Action Points Status Pill (< lg) */}
          <div
            data-testid="mobile-turn-pill"
            className="flex min-w-0 items-center gap-1 rounded-xl border border-slate-700/80 bg-slate-950/85 px-2 py-1 text-[10.5px] font-black lg:hidden"
          >
            {gameState.mode === 'boss_raid' ? (
              <>
                <span className="shrink-0 font-mono text-[10px] text-slate-400">
                  Х.{gameState.turnNumber}
                </span>
                <span className="shrink-0 whitespace-nowrap rounded-full bg-cyan-500/20 px-1.5 py-0.5 text-[10px] font-black text-cyan-200 ring-1 ring-cyan-400/45">
                  ОД {gameState.actionPoints}/{gameState.maxActionPoints}
                </span>
              </>
            ) : isOnlineMode && onlineHudInfo ? (
              <>
                <span
                  className={`h-2 w-2 shrink-0 rounded-full ${
                    onlineHudInfo.isMyTurn
                      ? 'bg-emerald-400 shadow-[0_0_8px_#34d399]'
                      : 'bg-amber-400 shadow-[0_0_6px_#fbbf24]'
                  }`}
                />
                <span
                  className={`truncate ${
                    onlineHudInfo.isMyTurn ? 'text-emerald-300' : 'text-amber-200'
                  }`}
                >
                  {onlineHudInfo.isActionPending
                    ? 'Отправка...'
                    : onlineHudInfo.isMyTurn
                      ? 'Ваш ход'
                      : 'Соперник'}
                </span>
              </>
            ) : (
              <>
                <span
                  className={`h-2 w-2 shrink-0 rounded-full ${
                    gameState.activeTeam === 'white'
                      ? 'bg-cyan-400 shadow-[0_0_8px_#22d3ee]'
                      : 'bg-rose-500 shadow-[0_0_8px_#f43f5e]'
                  }`}
                />
                <span className="truncate text-white">
                  {aiThinking
                    ? 'ИИ...'
                    : gameState.activeTeam === 'white'
                      ? 'Белые'
                      : 'Чёрные'}
                </span>
                <span className="shrink-0 font-mono text-[10px] text-slate-400">
                  ·Х.{gameState.turnNumber}
                </span>
              </>
            )}
          </div>
        </div>

        <div className="flex shrink-0 items-center gap-1 sm:gap-2">
          {/* Universal Match Video Recorder button (compact icon on 360px, full label on sm+) */}
          {recordingSupported && !gameState.winner && (
            <button
              type="button"
              data-testid="match-rec-btn"
              aria-label={isRecording ? 'Остановить запись партии' : 'Записать видео партии'}
              title={isRecording ? 'Остановить запись видео' : 'Записать видео партии (для сохранения или баг-репорта)'}
              onClick={handleToggleRecording}
              className={`inline-flex min-h-[36px] items-center justify-center gap-1 rounded-xl border px-2 py-1.5 text-[11px] font-black transition sm:min-h-[38px] sm:gap-1.5 sm:px-2.5 cursor-pointer ${
                isRecording
                  ? 'border-rose-500 bg-rose-600/25 text-rose-200 shadow-[0_0_12px_rgba(244,63,94,0.35)]'
                  : 'border-slate-700 bg-slate-900 text-slate-300 hover:border-rose-400/70 hover:text-rose-200'
              }`}
            >
              {isRecording ? (
                <>
                  <Square className="h-3 w-3 shrink-0 fill-rose-400 text-rose-400 animate-pulse" />
                  <span className="font-mono text-[10px]">
                    {formatRecordingClock(recordingElapsedMs)}
                  </span>
                </>
              ) : (
                <>
                  <Circle className="h-3.5 w-3.5 shrink-0 fill-rose-500 text-rose-500" />
                  <span className="hidden sm:inline">Запись</span>
                </>
              )}
            </button>
          )}

          {/* In online mode: hide local "Заново" and provide confirmed "Сдаться" instead */}
          {isOnlineMode ? (
            !gameState.winner &&
            onlineStatus === 'connected' &&
            (confirmResign ? (
              <div className="flex items-center gap-1 rounded-xl border border-rose-500/60 bg-rose-950/60 px-2 py-1 text-xs sm:gap-1.5 sm:px-2.5">
                <span className="hidden font-bold text-rose-200 sm:inline">Сдаться?</span>
                <button
                  type="button"
                  onClick={handleConfirmResign}
                  className="min-h-[30px] rounded-lg bg-rose-500 px-2 py-0.5 font-black text-white transition hover:bg-rose-400 cursor-pointer"
                >
                  Да
                </button>
                <button
                  type="button"
                  onClick={() => setConfirmResign(false)}
                  className="min-h-[30px] rounded-lg bg-slate-800 px-2 py-0.5 font-bold text-slate-200 transition hover:bg-slate-700 cursor-pointer"
                >
                  Нет
                </button>
              </div>
            ) : (
              <button
                type="button"
                data-testid="online-resign-btn"
                aria-label="Сдаться"
                onClick={() => setConfirmResign(true)}
                className="inline-flex min-h-[36px] items-center justify-center gap-1.5 rounded-xl border border-rose-500/45 bg-rose-950/35 px-2 py-1.5 text-xs font-bold text-rose-200 transition hover:border-rose-400 hover:bg-rose-900/50 sm:min-h-[38px] sm:px-3 cursor-pointer"
              >
                <Flag className="h-3.5 w-3.5" />
                <span className="hidden sm:inline">Сдаться</span>
              </button>
            ))
          ) : (
            <button
              type="button"
              aria-label="Начать заново"
              onClick={handleRematch}
              className="inline-flex min-h-[36px] items-center justify-center gap-1.5 rounded-xl border border-slate-700 bg-slate-900 px-2 py-1.5 text-xs font-bold text-slate-200 transition hover:border-amber-400/60 hover:text-amber-200 sm:min-h-[38px] sm:px-3 cursor-pointer"
            >
              <RotateCcw className="h-3.5 w-3.5" />
              <span className="hidden sm:inline">Заново</span>
            </button>
          )}

          <WinterToggleButton compact />
          <ThemeControl />
          <AudioControl />
        </div>
      </header>
      {newYearDecor && (
        <HolidayGarland
          testId="match-holiday-garland"
          className="pointer-events-none -mt-1.5 mb-1.5 w-full overflow-hidden"
        />
      )}

      {/* Non-fatal Online Notice Banner (e.g. rejected action or retry prompt) */}
      {onlineNotice && (
        <div className="mb-2.5 flex items-center gap-2 rounded-xl border border-amber-400/50 bg-obsidian-900 bg-gradient-to-r from-amber-950/70 to-amber-950/50 px-3 py-2 text-xs font-semibold text-amber-200 sm:mb-3 sm:px-3.5">
          <AlertTriangle className="h-4 w-4 shrink-0 text-amber-300" />
          <span>{onlineNotice}</span>
        </div>
      )}

      {/* Main Layout: Mobile Vertical Stack (< lg) / Desktop 2-Column (>= lg) */}
      <main className="flex flex-1 flex-col items-start justify-center gap-3 lg:flex-row lg:gap-4">
        <div className="flex w-full flex-1 flex-col items-center gap-2.5 sm:gap-3 lg:pt-2">
          {/* Compact Mobile Boss Strip (< lg, Boss Raid only) */}
          <MobileBossStrip state={gameState} />

          {/* Extra top/left breathing room for Sans Gaster Blaster edge icons (unclipped at 360px) */}
          <div
            className={`w-full max-w-[660px] ${
              gameState.boss?.id === 'sans' ? 'pt-6 pl-2 sm:pt-7 sm:pl-10' : ''
            }`}
          >
            <ChessBoard
              state={gameState}
              selectedPiece={selectedPiece}
              selectedCorpseId={selectedCorpseId}
              legalMoves={legalMoves}
              abilityMode={Boolean(activeAbilityId || selectedCorpseId)}
              abilityTargets={displayedAbilityTargets}
              lastMove={gameState.lastMove ?? lastMove}
              lungeAnim={lungeAnim}
              bossHitFlash={bossHitFlash}
              sansDodgeAnim={sansDodgeAnim}
              boardShake={boardShake}
              beams={beams}
              bursts={bursts}
              afterimages={afterimages}
              popups={popups}
              flipped={boardFlipped}
              viewerTeam={isOnlineMode ? localOnlineTeam : gameState.mode === 'chess_ai' ? 'white' : gameState.activeTeam}
              winterMode={winterEnabled}
              holidayMode={newYearDecor}
              onCellClick={handleCellClick}
              onHoverEntity={setHoveredEntity}
            />
          </div>

          {/* Mobile Bottom Slot: swaps InspectCard in-place of ActionDock (< lg, zero board shift!) */}
          <MobileBottomSlot
            state={gameState}
            selectedPiece={selectedPiece}
            selectedCorpse={selectedCorpse}
            inspectedEntity={inspectedEntity}
            activeAbilityId={activeAbilityId}
            aiThinking={aiThinking}
            isTouch={isTouch}
            onlineInfo={onlineHudInfo}
            onSelectAbility={handleSelectAbility}
            onCancelCorpse={cancelCorpseSelection}
            onEndTurn={() => dispatchAction({ type: 'END_TURN' })}
            onCloseInspect={() => setInspectedEntity(null)}
          />

          {/* Mobile Collapsible Bottom Sheet Triggers: Combat Log, Guide & Bug Report (< lg) */}
          <MobileUtilityBar
            state={gameState}
            isTouch={isTouch}
            onlineInfo={onlineHudInfo}
            hasRecordedClip={Boolean(recordedClip)}
            onDownloadRecording={handleDownloadRecordedClip}
            onOpenBugReport={() => setBugReportOpen(true)}
          />

          {/* Desktop Hover Tooltip Strip (>= lg) */}
          <div className="hidden w-full max-w-[660px] lg:block">
            <PieceTooltip entity={hoveredEntity} />
          </div>
        </div>

        {/* Desktop Right Tactical HUD (>= lg) */}
        <Sidebar
          state={gameState}
          selectedPiece={selectedPiece}
          selectedCorpse={selectedCorpse}
          activeAbilityId={activeAbilityId}
          aiThinking={aiThinking}
          onlineInfo={onlineHudInfo}
          hasRecordedClip={Boolean(recordedClip)}
          onDownloadRecording={handleDownloadRecordedClip}
          onOpenBugReport={() => setBugReportOpen(true)}
          onSelectAbility={handleSelectAbility}
          onCancelCorpse={cancelCorpseSelection}
          onEndTurn={() => dispatchAction({ type: 'END_TURN' })}
        />
      </main>

      {/* Mid-match Peer Disconnect Overlay */}
      {isOnlineMode && onlineDisconnectReason && !gameState.winner && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/85 p-3 backdrop-blur-sm sm:p-4">
          <div className="arcade-scroll max-h-[calc(100dvh-1.5rem)] w-full max-w-md overflow-y-auto rounded-3xl border-2 border-rose-500/65 bg-obsidian-900 p-5 text-center shadow-[0_0_50px_rgba(244,63,94,0.3)] sm:p-6">
            <div className="mx-auto flex h-14 w-14 items-center justify-center rounded-2xl bg-rose-500/20 text-rose-400 ring-2 ring-rose-500/50">
              <WifiOff className="h-8 w-8" />
            </div>
            <h2 className="mt-4 text-2xl font-black text-rose-300">Соединение прервано</h2>
            <p className="mt-2 text-sm text-slate-300">{onlineDisconnectReason}</p>
            <button
              type="button"
              onClick={handleBackToMenu}
              className="mt-6 inline-flex min-h-[44px] w-full items-center justify-center gap-2 rounded-xl bg-gradient-to-r from-cyan-500 to-blue-600 px-4 py-3 text-xs font-black uppercase tracking-wider text-white shadow-lg transition hover:brightness-110 cursor-pointer"
            >
              <Home className="h-4 w-4" />
              Вернуться в меню
            </button>
          </div>
        </div>
      )}

      {/* Madness Grunt Atomic Promotion Choice Overlay */}
      {pendingPromotion && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 p-4 backdrop-blur-sm">
          <div className="w-full max-w-sm rounded-2xl border border-bb-border bg-bb-card p-4 text-center shadow-2xl">
            <h3 className="text-base font-black text-bb-text">Превращение Грайндхеда</h3>
            <p className="mt-1 text-xs text-bb-muted">
              Выберите улучшение на последней линии:
            </p>
            <div className="mt-4 grid grid-cols-2 gap-2.5">
              <button
                type="button"
                onClick={() => handleConfirmPromotion('mc_grunt_bat')}
                className="bb-btn-primary rounded-xl px-3 py-3 text-xs font-black transition cursor-pointer"
              >
                Грайндхед с битой
                <span className="mt-0.5 block text-[10px] font-normal opacity-85">
                  + бой по диагонали
                </span>
              </button>
              <button
                type="button"
                onClick={() => handleConfirmPromotion('mc_tricky')}
                className="rounded-xl border border-rose-500/60 bg-rose-600/20 px-3 py-3 text-xs font-black text-rose-200 transition hover:bg-rose-600/35 cursor-pointer"
              >
                Трики
                <span className="mt-0.5 block text-[10px] font-normal text-rose-300/85">
                  Клоун ⇄ Демон
                </span>
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Victory / Defeat Overlay + Match Report */}
      <GameOverModal
        state={gameState}
        online={onlineRematchProps}
        hasRecordedClip={Boolean(recordedClip)}
        recordedClipSizeLabel={recordedClip ? formatBytes(recordedClip.sizeBytes) : null}
        onDownloadRecording={handleDownloadRecordedClip}
        onOpenBugReport={() => setBugReportOpen(true)}
        onRematch={handleRematch}
        onBackToMenu={handleBackToMenu}
      />

      {/* In-Match Bug Report Modal (can attach recorded match video + live turn log!) */}
      <BugReportModal
        open={bugReportOpen}
        gameState={gameState}
        recordedClip={recordedClip}
        onClose={() => setBugReportOpen(false)}
      />
      <RobloxKickModal isOpen={robloxKickOpen} onClose={() => setRobloxKickOpen(false)} />
      </div>
    </>
  );
};

export default App;

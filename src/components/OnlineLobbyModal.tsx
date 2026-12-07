import React, { useEffect, useState } from 'react';
import { FactionId, MatchModifiers } from '../engine/types';
import { FriendEntry, friendsManager } from '../network/friends';
import { ResolvedIceConfig, getCachedRtcConfiguration, resolveRtcConfiguration } from '../network/iceConfig';
import { P2PConnectionStatus, SignalingInfo } from '../network/p2p';
import { buildRoomInviteUrl, normalizeRoomCode } from '../network/protocol';
import { PeerProfileSummary } from '../profile/playerProfile';
import {
  canNativeShare,
  hapticFeedback,
  isNativeApp,
  shareOrCopy,
  useBackHandler,
  useIsTouchDevice,
} from '../platform/device';
import {
  AlertCircle,
  ArrowLeft,
  Check,
  Copy,
  Link2,
  Loader2,
  LogIn,
  PlusCircle,
  Send,
  Share2,
  ShieldCheck,
  Users,
  Wifi,
} from 'lucide-react';
import { FactionSelector } from './FactionSelector';
import { InfoTooltip } from './InfoTooltip';
import { PlayerAvatar } from './PlayerAvatar';

interface OnlineLobbyModalProps {
  initialTab?: 'create' | 'join';
  initialCode?: string;
  status: P2PConnectionStatus | 'idle';
  roomCode: string;
  errorMessage: string | null;
  iceConfigInfo?: ResolvedIceConfig | null;
  signalingInfo?: SignalingInfo | null;
  localProfile?: PeerProfileSummary;
  invitingFriendId?: string | null;
  inviteFeedback?: { friendId: string; ok: boolean; text: string } | null;
  whiteFaction?: FactionId;
  blackFaction?: FactionId;
  onChangeWhiteFaction?: (faction: FactionId) => void;
  onChangeBlackFaction?: (faction: FactionId) => void;
  modifiers?: MatchModifiers;
  onChangeModifiers?: React.Dispatch<React.SetStateAction<MatchModifiers>>;
  onInviteFriend?: (friend: FriendEntry) => void;
  onCreateRoom: () => void;
  onJoinRoom: (code: string) => void;
  onCancelPending: () => void;
  onClose: () => void;
}

export const OnlineLobbyModal: React.FC<OnlineLobbyModalProps> = ({
  initialTab = 'create',
  initialCode = '',
  status,
  roomCode,
  errorMessage,
  iceConfigInfo = null,
  signalingInfo = null,
  localProfile,
  invitingFriendId = null,
  inviteFeedback = null,
  whiteFaction,
  blackFaction,
  onChangeWhiteFaction,
  onChangeBlackFaction,
  modifiers,
  onChangeModifiers,
  onInviteFriend,
  onCreateRoom,
  onJoinRoom,
  onCancelPending,
  onClose,
}) => {
  const [tab, setTab] = useState<'create' | 'join'>(initialTab);
  const [inputCode, setInputCode] = useState(initialCode);
  const [localValidationError, setLocalValidationError] = useState<string | null>(null);
  const [copiedMode, setCopiedMode] = useState<'none' | 'code' | 'link' | 'shared'>('none');
  const [friends, setFriends] = useState<FriendEntry[]>(() => friendsManager.getFriends());
  const [resolvedIce, setResolvedIce] = useState<ResolvedIceConfig>(
    () => iceConfigInfo ?? getCachedRtcConfiguration()
  );
  const [iceLoading, setIceLoading] = useState<boolean>(!iceConfigInfo);
  const [showDiagnostics, setShowDiagnostics] = useState<boolean>(false);
  const isTouch = useIsTouchDevice();
  const showNativeShare = (isTouch || isNativeApp()) && canNativeShare();

  useBackHandler(true, onClose, 30);

  useEffect(() => {
    if (iceConfigInfo && iceConfigInfo.fetchedAt > 0) {
      setResolvedIce(iceConfigInfo);
      setIceLoading(false);
      return;
    }
    let active = true;
    setIceLoading(true);
    void resolveRtcConfiguration().then((cfg) => {
      if (active) {
        setResolvedIce(cfg);
        setIceLoading(false);
      }
    });
    return () => {
      active = false;
    };
  }, [iceConfigInfo]);

  useEffect(() => {
    return friendsManager.subscribe((st) => setFriends(st.friends));
  }, []);

  useEffect(() => {
    setTab(initialTab);
  }, [initialTab]);

  useEffect(() => {
    if (initialCode) {
      setInputCode(initialCode);
    }
  }, [initialCode]);

  const isBusy = status === 'creating' || status === 'waiting_guest' || status === 'connecting';

  const handleSwitchTab = (nextTab: 'create' | 'join') => {
    if (nextTab === tab) return;
    hapticFeedback('tap');
    if (isBusy) {
      onCancelPending();
    }
    setLocalValidationError(null);
    setTab(nextTab);
  };

  const handleCopyCode = async () => {
    if (!roomCode) return;
    const res = await shareOrCopy({ text: roomCode }, { preferNativeShare: false });
    if (res === 'copied') {
      hapticFeedback('tap');
      setCopiedMode('code');
      window.setTimeout(() => setCopiedMode('none'), 2000);
    }
  };

  const handleCopyLink = async () => {
    if (!roomCode || typeof window === 'undefined') return;
    const url = buildRoomInviteUrl(window.location.origin, window.location.pathname, roomCode, {
      isNative: isNativeApp(),
    });
    const res = await shareOrCopy(
      {
        title: 'Board Breakers — Онлайн P2P',
        text: `Заходи в партию Board Breakers! Код комнаты: ${roomCode}`,
        url,
      },
      { preferNativeShare: showNativeShare }
    );
    if (res === 'shared' || res === 'copied') {
      hapticFeedback('tap');
      setCopiedMode(res === 'shared' ? 'shared' : 'link');
      window.setTimeout(() => setCopiedMode('none'), 2000);
    }
  };

  const handleSubmitJoin = (e: React.FormEvent) => {
    e.preventDefault();
    const normalized = normalizeRoomCode(inputCode);
    if (!normalized) {
      setLocalValidationError('Введите корректный код комнаты (4–5 латинских букв или цифр).');
      return;
    }
    setLocalValidationError(null);
    onJoinRoom(normalized);
  };

  const displayedError = localValidationError ?? errorMessage;

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/85 p-3 backdrop-blur-md sm:p-4">
      <div className="arcade-scroll max-h-[calc(100dvh-1.5rem)] w-full max-w-lg overflow-y-auto rounded-3xl border border-bb-border bg-bb-card p-4 shadow-2xl sm:p-6">
        {/* Header */}
        <div className="flex items-start justify-between gap-2">
          <div className="flex min-w-0 items-start gap-2.5">
            <div className="mt-0.5 flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-cyan-500/15 text-cyan-300 ring-1 ring-cyan-400/40 sm:h-10 sm:w-10">
              <Wifi className="h-4 w-4 sm:h-5 sm:w-5" />
            </div>
            <div className="min-w-0">
              <div className="flex items-center gap-1.5">
                <h2 className="whitespace-nowrap text-[15px] font-black tracking-tight text-white sm:text-lg sm:tracking-wide">
                  Онлайн по коду
                </h2>
                <InfoTooltip
                  testId="help-online-p2p"
                  title="Онлайн P2P v5 (без VPN)"
                  ariaLabel="Подробнее о P2P v5"
                  content="Прямое WebRTC-соединение с двойным сигналингом (PeerJS + резервный WSS-MQTT Relay для мобильных сетей без VPN) и поддержкой TURN Relay. Протокол v5 проверяет совпадение версий и синхронизирует все модификаторы."
                />
              </div>
              <div className="mt-0.5 flex flex-wrap items-center gap-1.5">
                <p className="text-[11px] text-slate-400">
                  WebRTC P2P v5 • {signalingInfo ? signalingInfo.label : 'PeerJS + WSS'}
                </p>
                <button
                  type="button"
                  data-testid="lobby-ice-badge"
                  aria-expanded={showDiagnostics}
                  onClick={() => {
                    hapticFeedback('tap');
                    setShowDiagnostics((prev) => !prev);
                  }}
                  title="Нажмите для диагностики сигналинга и TURN"
                  className={`inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-[10px] font-bold transition cursor-pointer ${
                    resolvedIce.hasTurn
                      ? 'bg-emerald-500/15 text-emerald-300 ring-1 ring-emerald-400/35 hover:bg-emerald-500/25'
                      : 'bg-amber-500/15 text-amber-200 ring-1 ring-amber-400/35 hover:bg-amber-500/25'
                  }`}
                >
                  <ShieldCheck className="h-3 w-3 shrink-0" />
                  <span>{iceLoading ? 'Проверка TURN...' : resolvedIce.label}</span>
                </button>
              </div>
            </div>
          </div>

          <button
            type="button"
            onClick={onClose}
            className="inline-flex min-h-[38px] shrink-0 items-center gap-1 rounded-xl border border-slate-700 bg-slate-900 px-2.5 py-1.5 text-xs font-bold text-slate-300 transition hover:border-cyan-400/60 hover:text-cyan-200 sm:min-h-[40px] sm:px-3 cursor-pointer"
          >
            <ArrowLeft className="h-3.5 w-3.5" />
            Меню
          </button>
        </div>

        {/* Clickable TURN & Signaling Diagnostics Strip */}
        {showDiagnostics && (
          <div
            data-testid="lobby-ice-diagnostics"
            className="mt-2.5 rounded-xl border border-slate-800 bg-slate-950/90 px-3 py-2 text-[11px] leading-relaxed text-slate-300"
          >
            <span className="font-bold text-cyan-300">Сигналинг:</span>{' '}
            {signalingInfo ? signalingInfo.label : 'Авто (PeerJS → WSS Relay без VPN)'}
            <span className="mx-1.5 text-slate-600">•</span>
            <span className="font-bold text-amber-300">TURN API:</span>{' '}
            {iceLoading ? 'запрос (до 6с)...' : resolvedIce.turnDiagnostic}
            <span className="mx-1.5 text-slate-600">•</span>
            <span className="text-slate-400">STUN: {resolvedIce.stunCount}</span>
          </div>
        )}

        {/* Local Player Identity Strip */}
        {localProfile && (
          <div
            data-testid="lobby-local-profile"
            className="mt-3.5 flex items-center justify-between gap-2 rounded-2xl border border-slate-800 bg-slate-950/80 px-3 py-2"
          >
            <div className="flex min-w-0 items-center gap-2.5">
              <PlayerAvatar
                avatar={localProfile.avatar}
                frameId={localProfile.frameId}
                showChampionCrown={Boolean(localProfile.showChampionCrown)}
                nickname={localProfile.nickname}
                size="sm"
              />
              <div className="min-w-0">
                <div className="truncate text-xs font-black text-white">
                  {localProfile.nickname}
                </div>
                <div className="font-mono text-[10px] text-slate-400">{localProfile.profileId}</div>
              </div>
            </div>
            <span className="shrink-0 rounded-md bg-cyan-500/15 px-2 py-0.5 text-[10px] font-bold text-cyan-200 ring-1 ring-cyan-400/35">
              Ваш профиль
            </span>
          </div>
        )}

        {/* Tab Selector */}
        <div className="mt-4 grid grid-cols-2 gap-2 rounded-2xl border border-slate-800 bg-slate-950/80 p-1.5 sm:mt-5">
          <button
            type="button"
            onClick={() => handleSwitchTab('create')}
            className={`flex min-h-[44px] items-center justify-center gap-1.5 rounded-xl px-2.5 py-2.5 text-xs font-black uppercase tracking-wider transition cursor-pointer sm:gap-2 sm:px-3 ${
              tab === 'create'
                ? 'bg-gradient-to-r from-cyan-500/25 to-blue-500/25 text-cyan-200 ring-1 ring-cyan-400/50'
                : 'text-slate-400 hover:text-slate-200'
            }`}
          >
            <PlusCircle className="h-4 w-4 shrink-0" />
            <span>Создать</span>
          </button>
          <button
            type="button"
            onClick={() => handleSwitchTab('join')}
            className={`flex min-h-[44px] items-center justify-center gap-1.5 rounded-xl px-2.5 py-2.5 text-xs font-black uppercase tracking-wider transition cursor-pointer sm:gap-2 sm:px-3 ${
              tab === 'join'
                ? 'bg-gradient-to-r from-fuchsia-500/25 to-purple-500/25 text-fuchsia-200 ring-1 ring-fuchsia-400/50'
                : 'text-slate-400 hover:text-slate-200'
            }`}
          >
            <LogIn className="h-4 w-4 shrink-0" />
            <span>Войти</span>
          </button>
        </div>

        {/* Error Alert + Friendly VPN/NAT Hint */}
        {displayedError && (
          <div
            role="alert"
            data-testid="lobby-error-alert"
            className="mt-4 space-y-2 rounded-2xl border border-rose-500/50 bg-rose-950/40 px-3.5 py-2.5 text-xs text-rose-200"
          >
            <div className="flex items-start gap-2.5">
              <AlertCircle className="mt-0.5 h-4 w-4 shrink-0 text-rose-400" />
              <span>{displayedError}</span>
            </div>
            <div className="rounded-xl border border-amber-400/25 bg-slate-950/60 px-2.5 py-2 text-[11px] leading-relaxed text-amber-200/90">
              <strong>Совет при VPN / разных сетях:</strong>{' '}
              {resolvedIce.hasTurn
                ? 'TURN Relay включён, но строгий корпоративный фаервол или нестабильный VPN могут блокировать UDP/WebRTC. Попробуйте сменить сервер VPN или переподключиться к Wi-Fi.'
                : 'Сейчас активен режим «Только STUN». Если вы и соперник используете VPN или мобильный 4G/5G NAT, отключите VPN на одном устройстве или подключитесь к Wi-Fi.'}
            </div>
          </div>
        )}

        {/* Tab 1: Host Create Room */}
        {tab === 'create' && (
          <div className="mt-5 space-y-4">
            {status === 'waiting_guest' && roomCode ? (
              <div className="rounded-2xl border border-cyan-500/40 bg-slate-950/90 p-5 text-center">
                <div className="text-[11px] font-bold uppercase tracking-widest text-slate-400">
                  Код вашей комнаты (Вы — Хост • Белые)
                </div>
                <div
                  data-testid="room-code-display"
                  className="mt-2 font-mono text-3xl font-black tracking-[0.2em] text-cyan-300 drop-shadow-[0_0_16px_rgba(34,211,238,0.5)] sm:text-4xl sm:tracking-[0.28em]"
                >
                  {roomCode}
                </div>

                <div className="mt-4 flex flex-wrap justify-center gap-2">
                  <button
                    type="button"
                    onClick={handleCopyCode}
                    className="inline-flex min-h-[44px] items-center gap-1.5 rounded-xl border border-cyan-400/50 bg-cyan-500/15 px-3.5 py-2 text-xs font-bold text-cyan-200 transition hover:bg-cyan-500/25 cursor-pointer"
                  >
                    {copiedMode === 'code' ? (
                      <>
                        <Check className="h-3.5 w-3.5 text-emerald-300" />
                        Код скопирован!
                      </>
                    ) : (
                      <>
                        <Copy className="h-3.5 w-3.5" />
                        Скопировать код
                      </>
                    )}
                  </button>

                  <button
                    type="button"
                    onClick={handleCopyLink}
                    className="inline-flex min-h-[44px] items-center gap-1.5 rounded-xl border border-fuchsia-400/50 bg-fuchsia-500/15 px-3.5 py-2 text-xs font-bold text-fuchsia-200 transition hover:bg-fuchsia-500/25 cursor-pointer"
                  >
                    {copiedMode === 'shared' ? (
                      <>
                        <Check className="h-3.5 w-3.5 text-emerald-300" />
                        Отправлено!
                      </>
                    ) : copiedMode === 'link' ? (
                      <>
                        <Check className="h-3.5 w-3.5 text-emerald-300" />
                        Ссылка скопирована!
                      </>
                    ) : showNativeShare ? (
                      <>
                        <Share2 className="h-3.5 w-3.5" />
                        Поделиться
                      </>
                    ) : (
                      <>
                        <Link2 className="h-3.5 w-3.5" />
                        Скопировать ссылку
                      </>
                    )}
                  </button>
                </div>

                <div className="mt-5 flex items-center justify-center gap-2 text-xs font-semibold text-amber-200">
                  <Loader2 className="h-4 w-4 animate-spin text-amber-300" />
                  Ожидание подключения соперника...
                </div>

                {onInviteFriend && friends.length > 0 && (
                  <div className="mt-4 rounded-xl border border-slate-800 bg-slate-900/75 p-2.5 text-left">
                    <div className="mb-2 flex items-center gap-1.5 text-[10.5px] font-black uppercase tracking-wider text-emerald-300">
                      <Users className="h-3.5 w-3.5" />
                      <span>Пригласить друга в комнату</span>
                    </div>
                    <div className="space-y-1.5">
                      {friends.slice(0, 5).map((friend) => {
                        const isInviting = invitingFriendId === friend.id;
                        const fb = inviteFeedback?.friendId === friend.id ? inviteFeedback : null;
                        return (
                          <div key={friend.id} className="space-y-1">
                            <div className="flex items-center justify-between gap-2 rounded-lg border border-slate-800 bg-slate-950/80 px-2 py-1.5">
                              <div className="flex min-w-0 items-center gap-2">
                                <PlayerAvatar
                                  avatar={friend.avatar}
                                  frameId={friend.frameId}
                                  nickname={friend.nickname}
                                  size="xs"
                                />
                                <span className="truncate text-xs font-bold text-white">
                                  {friend.nickname}
                                </span>
                              </div>
                              <button
                                type="button"
                                data-testid={`lobby-invite-friend-${friend.id}`}
                                disabled={isInviting}
                                onClick={() => {
                                  hapticFeedback('tap');
                                  onInviteFriend(friend);
                                }}
                                className="inline-flex min-h-[28px] shrink-0 items-center gap-1 rounded-lg bg-emerald-500/20 px-2 py-0.5 text-[10.5px] font-black text-emerald-200 ring-1 ring-emerald-400/45 transition hover:bg-emerald-500/30 disabled:opacity-55 cursor-pointer"
                              >
                                {isInviting ? (
                                  <Loader2 className="h-3 w-3 animate-spin" />
                                ) : (
                                  <Send className="h-3 w-3" />
                                )}
                                <span>Пригласить</span>
                              </button>
                            </div>
                            {fb && (
                              <div
                                className={`text-[10px] font-semibold ${
                                  fb.ok ? 'text-emerald-300' : 'text-amber-300'
                                }`}
                              >
                                {fb.text}
                              </div>
                            )}
                          </div>
                        );
                      })}
                    </div>
                  </div>
                )}

                <button
                  type="button"
                  onClick={onCancelPending}
                  className="mt-4 text-xs font-bold text-slate-400 underline underline-offset-4 hover:text-rose-300 cursor-pointer"
                >
                  Закрыть комнату
                </button>
              </div>
            ) : status === 'creating' ? (
              <div className="flex flex-col items-center justify-center rounded-2xl border border-slate-800 bg-slate-950/80 py-10 text-center">
                <Loader2 className="h-8 w-8 animate-spin text-cyan-400" />
                <p className="mt-3 text-sm font-bold text-slate-200">
                  Регистрация комнаты (PeerJS / WSS без VPN)...
                </p>
                <p className="mt-1 text-xs text-slate-400">
                  {resolvedIce.hasTurn
                    ? 'Используем STUN + TURN Relay для обхода NAT/VPN'
                    : 'Подключаемся через расширенный пул STUN-серверов'}
                </p>
              </div>
            ) : (
              <div className="rounded-2xl border border-slate-800 bg-slate-950/75 p-4 text-center sm:p-5">
                <p className="text-xs leading-relaxed text-slate-300">
                  Вы станете <strong className="text-cyan-300">Хостом (Белые)</strong>. После создания комнаты отправьте другу 5-значный код или прямую ссылку с <code className="text-cyan-300">?room=...</code>.
                </p>

                {whiteFaction && blackFaction && onChangeWhiteFaction && onChangeBlackFaction && (
                  <div className="mt-3.5 grid grid-cols-1 gap-2 rounded-xl border border-slate-800 bg-slate-900/75 p-2.5 text-left">
                    <div>
                      <div className="mb-1 text-[10px] font-black uppercase tracking-wider text-cyan-300">
                        Фракция Белых (Хост)
                      </div>
                      <FactionSelector
                        value={whiteFaction}
                        onChange={onChangeWhiteFaction}
                        variant="grid"
                        tone="accent"
                        testIdPrefix="lobby-white-faction"
                      />
                    </div>
                    <div>
                      <div className="mb-1 text-[10px] font-black uppercase tracking-wider text-rose-300">
                        Фракция Чёрных (Гость)
                      </div>
                      <FactionSelector
                        value={blackFaction}
                        onChange={onChangeBlackFaction}
                        variant="grid"
                        tone="rose"
                        testIdPrefix="lobby-black-faction"
                      />
                    </div>
                  </div>
                )}

                {modifiers && onChangeModifiers && (
                  <div
                    data-testid="p2p-modifiers-bar"
                    className="mt-3.5 rounded-xl border border-slate-800 bg-slate-900/75 p-2.5 text-left"
                  >
                    <div className="mb-2 flex items-center justify-between gap-2 text-[10.5px] font-black uppercase tracking-wider text-slate-400">
                      <span>Модификаторы матча (Хост)</span>
                      <div className="flex gap-1">
                        {(
                          [
                            ['off', 'Соб: Выкл'],
                            ['every_3', '3х'],
                            ['every_2', '2х'],
                          ] as const
                        ).map(([freq, lbl]) => (
                          <button
                            key={freq}
                            type="button"
                            onClick={() => {
                              hapticFeedback('tap');
                              onChangeModifiers((prev) => ({ ...prev, randomEvents: freq }));
                            }}
                            className={`rounded-md px-1.5 py-0.5 text-[10px] font-bold transition cursor-pointer ${
                              modifiers.randomEvents === freq
                                ? 'bg-cyan-500 text-slate-950'
                                : 'bg-slate-800 text-slate-400 hover:text-slate-200'
                            }`}
                          >
                            {lbl}
                          </button>
                        ))}
                      </div>
                    </div>
                    <div className="flex flex-wrap gap-1.5">
                      <button
                        type="button"
                        data-testid="p2p-mod-two-lives"
                        onClick={() => {
                          hapticFeedback('tap');
                          onChangeModifiers((prev) => ({ ...prev, twoLives: !prev.twoLives }));
                        }}
                        className={`min-h-[30px] flex-1 rounded-lg border px-2 py-1 text-[11px] font-bold transition cursor-pointer ${
                          modifiers.twoLives
                            ? 'border-cyan-400 bg-cyan-500/20 text-cyan-100'
                            : 'border-slate-700 bg-slate-950 text-slate-400 hover:text-slate-200'
                        }`}
                      >
                        ♥ 2 жизни
                      </button>
                      <button
                        type="button"
                        data-testid="p2p-mod-madness"
                        onClick={() => {
                          hapticFeedback('tap');
                          onChangeModifiers((prev) => ({ ...prev, madnessRules: !prev.madnessRules }));
                        }}
                        className={`min-h-[30px] flex-1 rounded-lg border px-2 py-1 text-[11px] font-bold transition cursor-pointer ${
                          modifiers.madnessRules
                            ? 'border-rose-500 bg-rose-500/20 text-rose-200'
                            : 'border-slate-700 bg-slate-950 text-slate-400 hover:text-slate-200'
                        }`}
                      >
                        🩸 Маднесс
                      </button>
                      <button
                        type="button"
                        data-testid="p2p-mod-corpses"
                        aria-pressed={Boolean(modifiers.corpsesEnabled)}
                        onClick={() => {
                          hapticFeedback('tap');
                          onChangeModifiers((prev) => ({
                            ...prev,
                            corpsesEnabled: !prev.corpsesEnabled,
                          }));
                        }}
                        className={`min-h-[30px] flex-1 rounded-lg border px-2 py-1 text-[11px] font-bold transition cursor-pointer ${
                          modifiers.corpsesEnabled
                            ? 'border-amber-400 bg-amber-500/20 text-amber-200'
                            : 'border-slate-700 bg-slate-950 text-slate-400 hover:text-slate-200'
                        }`}
                      >
                        💀 Трупы: {modifiers.corpsesEnabled ? 'Вкл' : 'Выкл'}
                      </button>
                    </div>
                  </div>
                )}

                <button
                  type="button"
                  onClick={onCreateRoom}
                  className="bb-btn-primary mt-4 inline-flex min-h-[44px] w-full items-center justify-center gap-2 rounded-xl px-4 py-3 text-xs font-black uppercase tracking-wider transition active:scale-[0.99] cursor-pointer"
                >
                  <PlusCircle className="h-4 w-4" />
                  Создать комнату
                </button>
              </div>
            )}
          </div>
        )}

        {/* Tab 2: Guest Join Room */}
        {tab === 'join' && (
          <form onSubmit={handleSubmitJoin} className="mt-5 space-y-4">
            <div className="rounded-2xl border border-slate-800 bg-slate-950/75 p-5">
              <label
                htmlFor="p2p-room-code-input"
                className="block text-[11px] font-bold uppercase tracking-widest text-slate-400"
              >
                Код комнаты от Хоста (Вы — Гость • Чёрные)
              </label>
              <input
                id="p2p-room-code-input"
                data-testid="room-code-input"
                type="text"
                maxLength={10}
                value={inputCode}
                disabled={status === 'connecting'}
                onChange={(e) => {
                  setLocalValidationError(null);
                  setInputCode(e.target.value.toUpperCase());
                }}
                placeholder="Напр. K7M9X"
                autoComplete="off"
                spellCheck={false}
                className="mt-2 w-full rounded-xl border border-slate-700 bg-obsidian-950 px-4 py-3 text-center font-mono text-2xl font-black tracking-[0.22em] text-fuchsia-200 placeholder:text-slate-600 focus:border-fuchsia-400 focus:outline-none focus:ring-2 focus:ring-fuchsia-500/30 disabled:opacity-60"
              />
              <p className="mt-2 text-center text-[11px] text-slate-400">
                Ваша доска и координаты автоматически перевернутся, чтобы чёрные фигуры были снизу.
              </p>

              <button
                type="submit"
                disabled={status === 'connecting'}
                className="bb-btn-primary mt-4 inline-flex min-h-[44px] w-full items-center justify-center gap-2 rounded-xl px-4 py-3 text-xs font-black uppercase tracking-wider transition active:scale-[0.99] disabled:cursor-not-allowed disabled:opacity-60 cursor-pointer"
              >
                {status === 'connecting' ? (
                  <>
                    <Loader2 className="h-4 w-4 animate-spin" />
                    Подключение к комнате...
                  </>
                ) : (
                  <>
                    <LogIn className="h-4 w-4" />
                    Подключиться
                  </>
                )}
              </button>

              {status === 'connecting' && (
                <button
                  type="button"
                  onClick={onCancelPending}
                  className="mt-3 block w-full text-center text-xs font-bold text-slate-400 underline underline-offset-4 hover:text-rose-300 cursor-pointer"
                >
                  Отменить подключение
                </button>
              )}
            </div>
          </form>
        )}
      </div>
    </div>
  );
};

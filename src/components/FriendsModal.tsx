import React, { useEffect, useRef, useState } from 'react';
import { hapticFeedback, shareOrCopy, useBackHandler } from '../platform/device';
import { playerProfile } from '../profile/playerProfile';
import { achievementsManager } from '../stats/achievements';
import { formatStatDate } from '../stats/playerStats';
import { FriendEntry, FriendsPersistedState, friendsManager } from '../network/friends';
import { FriendPresenceManager, PresenceChannelState } from '../network/presence';
import {
  AlertCircle,
  Ban,
  Check,
  Copy,
  EyeOff,
  Loader2,
  PlusCircle,
  RefreshCw,
  Send,
  ShieldAlert,
  Trash2,
  UserPlus,
  Users,
  Wifi,
  X,
} from 'lucide-react';
import { PlayerAvatar } from './PlayerAvatar';

interface FriendsModalProps {
  open: boolean;
  presence: FriendPresenceManager | null;
  invitingFriendId?: string | null;
  inviteFeedback?: { friendId: string; ok: boolean; text: string } | null;
  onInviteFriend: (friend: FriendEntry) => void;
  onCreateRoom: () => void;
  onClose: () => void;
}

export const FriendsModal: React.FC<FriendsModalProps> = ({
  open,
  presence,
  invitingFriendId = null,
  inviteFeedback = null,
  onInviteFriend,
  onCreateRoom,
  onClose,
}) => {
  const [friendsState, setFriendsState] = useState<FriendsPersistedState>(() =>
    friendsManager.getState()
  );
  const [channelState, setChannelState] = useState<PresenceChannelState>(
    () => presence?.getChannelState() ?? 'idle'
  );
  const [, setPresenceTick] = useState(0);
  const [inputId, setInputId] = useState('');
  const [addError, setAddError] = useState<string | null>(null);
  const [copiedSelfId, setCopiedSelfId] = useState(false);
  const [checkingAll, setCheckingAll] = useState(false);
  const [cooldownSec, setCooldownSec] = useState(0);
  const [showBlocked, setShowBlocked] = useState(false);
  const inputRef = useRef<HTMLInputElement | null>(null);

  useBackHandler(open, onClose, 34);

  useEffect(() => {
    if (!open) return;
    setFriendsState(friendsManager.getState());
    setChannelState(presence?.getChannelState() ?? 'idle');
    setAddError(null);

    const unsubFriends = friendsManager.subscribe(setFriendsState);
    const unsubPresence = presence?.subscribe(() => {
      setChannelState(presence.getChannelState());
      setPresenceTick((n) => n + 1);
    });

    const cdTimer = window.setInterval(() => {
      const rem = presence?.getBulkCheckCooldownRemainingMs() ?? 0;
      setCooldownSec(Math.ceil(rem / 1000));
    }, 500);

    return () => {
      unsubFriends();
      unsubPresence?.();
      window.clearInterval(cdTimer);
    };
  }, [open, presence]);

  if (!open) return null;

  const myProfile = playerProfile.getProfile();

  const handleCopySelfId = async () => {
    const res = await shareOrCopy({ text: myProfile.profileId }, { preferNativeShare: false });
    if (res === 'copied') {
      hapticFeedback('tap');
      setCopiedSelfId(true);
      window.setTimeout(() => setCopiedSelfId(false), 1800);
    }
  };

  const handleAddFriend = (e: React.FormEvent) => {
    e.preventDefault();
    hapticFeedback('tap');
    const res = friendsManager.addFriend(inputId, { selfProfileId: myProfile.profileId });
    if (!res.ok) {
      if (res.selfAttempt) {
        achievementsManager.unlock('self_friend');
      }
      setAddError(res.error ?? 'Не удалось добавить друга.');
      return;
    }
    setInputId('');
    setAddError(null);
  };

  const handleCheckOnline = async () => {
    if (!presence || checkingAll || cooldownSec > 0) return;
    hapticFeedback('tap');
    setCheckingAll(true);
    try {
      const res = await presence.checkAllFriendsOnline();
      if (!res.ran && res.cooldownRemainingSec) {
        setCooldownSec(res.cooldownRemainingSec);
      }
    } finally {
      setCheckingAll(false);
    }
  };

  const handleTogglePrivacy = () => {
    hapticFeedback('tap');
    friendsManager.setPrivacyHidePresence(!friendsState.privacyHidePresence);
  };

  const transports = presence?.getActiveTransports() ?? { peerjs: false, mqtt: false };
  const channelLabel =
    friendsState.privacyHidePresence || channelState === 'hidden'
      ? 'Скрыт (приватность)'
      : channelState === 'ready'
        ? transports.peerjs && transports.mqtt
          ? 'Канал активен (PeerJS + WSS без VPN)'
          : transports.mqtt
            ? 'Канал активен (WSS без VPN)'
            : 'Канал приёма активен'
        : channelState === 'standby_conflict'
          ? 'Приём занят 2-й вкладкой (исходящие работают)'
          : channelState === 'connecting'
            ? 'Подключение (PeerJS / WSS без VPN)...'
            : 'Офлайн / ожидание сети';

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/85 p-2.5 backdrop-blur-md sm:p-4"
      onClick={(e) => {
        if (e.target === e.currentTarget) {
          hapticFeedback('tap');
          onClose();
        }
      }}
    >
      <div
        data-testid="friends-modal"
        role="dialog"
        aria-modal="true"
        aria-label="Друзья и приглашения"
        className="arcade-scroll flex max-h-[calc(100dvh-1.5rem)] w-full max-w-lg flex-col overflow-hidden rounded-3xl border border-bb-border bg-bb-card shadow-2xl"
      >
        {/* Header */}
        <div className="flex items-center justify-between gap-2 border-b border-bb-border px-4 py-3 sm:px-5">
          <div className="flex min-w-0 items-center gap-2.5">
            <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-emerald-500/15 text-emerald-300 ring-1 ring-emerald-400/40">
              <Users className="h-4 w-4" />
            </div>
            <div className="min-w-0">
              <h2 className="truncate text-base font-black text-bb-text sm:text-lg">
                Друзья ({friendsState.friends.length})
              </h2>
              <p className="truncate text-[10.5px] text-bb-muted">{channelLabel}</p>
            </div>
          </div>

          <button
            type="button"
            data-testid="friends-close-btn"
            aria-label="Закрыть список друзей"
            onClick={() => {
              hapticFeedback('tap');
              onClose();
            }}
            className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl border border-bb-border bg-bb-inset text-bb-muted transition hover:border-bb-accent hover:text-bb-text cursor-pointer"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        {/* Body */}
        <div className="arcade-scroll flex-1 space-y-3.5 overflow-y-auto p-4 sm:p-5">
          {/* Self ID & Add Friend Form */}
          <div className="space-y-2.5 rounded-2xl border border-bb-border bg-bb-inset p-3">
            <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
              <div className="flex items-center gap-1.5">
                <span className="font-bold text-bb-muted">Ваш ID:</span>
                <span className="font-mono font-black tracking-wider text-bb-accent">
                  {myProfile.profileId}
                </span>
              </div>
              <button
                type="button"
                data-testid="friends-copy-self-id"
                onClick={handleCopySelfId}
                className="inline-flex min-h-[28px] items-center gap-1 rounded-lg border border-bb-border bg-bb-card px-2 py-0.5 text-[11px] font-bold text-bb-text transition hover:border-bb-accent cursor-pointer"
              >
                {copiedSelfId ? (
                  <>
                    <Check className="h-3 w-3 text-emerald-400" />
                    Скопировано
                  </>
                ) : (
                  <>
                    <Copy className="h-3 w-3 text-bb-muted" />
                    Скопировать
                  </>
                )}
              </button>
            </div>

            <form onSubmit={handleAddFriend} className="flex items-center gap-1.5">
              <input
                ref={inputRef}
                type="text"
                data-testid="friends-add-input"
                aria-label="ID друга"
                maxLength={12}
                value={inputId}
                onChange={(e) => {
                  setInputId(e.target.value.toUpperCase());
                  setAddError(null);
                }}
                placeholder="ID друга (напр. BB-7K4M9X)"
                autoComplete="off"
                spellCheck={false}
                className="min-h-[38px] min-w-0 flex-1 rounded-xl border border-bb-border bg-bb-card px-3 py-1.5 font-mono text-xs font-bold text-bb-text placeholder:font-sans placeholder:font-normal placeholder:text-bb-muted/70 focus:border-bb-accent focus:outline-none"
              />
              <button
                type="submit"
                data-testid="friends-add-btn"
                className="bb-btn-primary inline-flex min-h-[38px] shrink-0 items-center gap-1 rounded-xl px-3 py-1.5 text-xs font-black transition cursor-pointer"
              >
                <UserPlus className="h-3.5 w-3.5" />
                <span>Добавить</span>
              </button>
            </form>

            {addError && (
              <div
                role="alert"
                data-testid="friends-add-error"
                className="flex items-center gap-1.5 text-[11px] font-semibold text-rose-300"
              >
                <AlertCircle className="h-3.5 w-3.5 shrink-0" />
                <span>{addError}</span>
              </div>
            )}
          </div>

          {/* Privacy Toggle & Online Check Controls */}
          <div className="flex flex-col gap-2 rounded-2xl border border-bb-border bg-bb-inset p-2.5 sm:flex-row sm:items-center sm:justify-between">
            <label className="flex min-w-0 flex-1 items-center gap-2 text-[11px] font-bold text-bb-text cursor-pointer">
              <input
                type="checkbox"
                data-testid="friends-privacy-toggle"
                checked={friendsState.privacyHidePresence}
                onChange={handleTogglePrivacy}
                className="h-4 w-4 shrink-0 rounded accent-amber-400"
              />
              <EyeOff className="h-3.5 w-3.5 shrink-0 text-amber-300" />
              <span className="leading-snug">Скрыть меня от проверок и приглашений</span>
            </label>

            {friendsState.friends.length > 0 && (
              <button
                type="button"
                data-testid="friends-check-online-btn"
                disabled={checkingAll || cooldownSec > 0}
                onClick={() => void handleCheckOnline()}
                className="inline-flex min-h-[34px] shrink-0 items-center justify-center gap-1.5 rounded-xl border border-cyan-400/45 bg-cyan-500/15 px-2.5 py-1 text-[11px] font-black text-cyan-200 transition hover:bg-cyan-500/25 disabled:cursor-not-allowed disabled:opacity-55 cursor-pointer"
              >
                {checkingAll ? (
                  <Loader2 className="h-3.5 w-3.5 animate-spin" />
                ) : (
                  <RefreshCw className="h-3.5 w-3.5" />
                )}
                <span>
                  {checkingAll
                    ? 'Проверка...'
                    : cooldownSec > 0
                      ? `Кэш (${cooldownSec}с)`
                      : 'Проверить онлайн'}
                </span>
              </button>
            )}
          </div>

          {/* Empty State OR Friends List */}
          {friendsState.friends.length === 0 ? (
            <div
              data-testid="friends-empty-state"
              className="rounded-2xl border border-dashed border-bb-border bg-bb-inset/60 px-4 py-6 text-center"
            >
              <Wifi className="mx-auto h-7 w-7 text-bb-muted/70" />
              <p className="mt-2 text-xs font-black text-bb-text">Список друзей пока пуст</p>
              <p className="mt-1 text-[11px] leading-relaxed text-bb-muted">
                Добавьте друга по его ID (<span className="font-mono text-bb-accent">BB-XXXXXX</span>) или сыграйте партию по P2P и нажмите «Добавить в друзья» в итогах.
              </p>
              <div className="mt-4 flex flex-wrap justify-center gap-2">
                <button
                  type="button"
                  data-testid="friends-empty-add-btn"
                  onClick={() => {
                    hapticFeedback('tap');
                    inputRef.current?.focus();
                  }}
                  className="inline-flex min-h-[36px] items-center gap-1.5 rounded-xl border border-bb-border bg-bb-card px-3 py-1.5 text-xs font-bold text-bb-text transition hover:border-bb-accent cursor-pointer"
                >
                  <UserPlus className="h-3.5 w-3.5 text-bb-accent" />
                  Добавить по ID
                </button>
                <button
                  type="button"
                  data-testid="friends-empty-create-room-btn"
                  onClick={() => {
                    hapticFeedback('tap');
                    onClose();
                    onCreateRoom();
                  }}
                  className="bb-btn-primary inline-flex min-h-[36px] items-center gap-1.5 rounded-xl px-3 py-1.5 text-xs font-black transition cursor-pointer"
                >
                  <PlusCircle className="h-3.5 w-3.5" />
                  Создать комнату
                </button>
              </div>
            </div>
          ) : (
            <div className="space-y-2">
              {friendsState.friends.map((friend) => {
                const record = presence?.getFriendStatus(friend.id) ?? {
                  status: 'unknown',
                  checkedAt: null,
                };
                const isInviting = invitingFriendId === friend.id;
                const fb = inviteFeedback?.friendId === friend.id ? inviteFeedback : null;

                return (
                  <div
                    key={friend.id}
                    data-testid={`friend-row-${friend.id}`}
                    className="space-y-2 rounded-2xl border border-bb-border bg-bb-inset p-2.5"
                  >
                    <div className="flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
                      <div className="flex min-w-0 flex-1 items-center gap-2.5">
                        <PlayerAvatar
                          avatar={friend.avatar}
                          frameId={friend.frameId}
                          nickname={friend.nickname}
                          size="sm"
                        />
                        <div className="min-w-0 flex-1">
                          <div className="flex flex-wrap items-center gap-1.5">
                            <span className="truncate text-xs font-black text-bb-text">
                              {friend.nickname}
                            </span>
                            <span className="font-mono text-[10px] text-bb-muted">{friend.id}</span>
                          </div>

                          <div className="mt-0.5 flex flex-wrap items-center gap-1.5 text-[10px]">
                            {record.status === 'online' ? (
                              <span className="inline-flex items-center gap-1 font-bold text-emerald-300">
                                <span className="h-1.5 w-1.5 rounded-full bg-emerald-400 shadow-[0_0_6px_#34d399]" />
                                {record.inMatch ? 'В сети (в партии)' : 'В сети'}
                              </span>
                            ) : record.status === 'checking' ? (
                              <span className="inline-flex items-center gap-1 font-bold text-cyan-300">
                                <Loader2 className="h-2.5 w-2.5 animate-spin" />
                                Проверка...
                              </span>
                            ) : record.status === 'unreachable' ? (
                              <span className="font-bold text-slate-400">Недоступен</span>
                            ) : (
                              <span className="text-slate-500">Статус не проверялся</span>
                            )}

                            {friend.lastSeenAt && record.status !== 'online' && (
                              <span className="text-slate-500">
                                • Был замечен: {formatStatDate(friend.lastSeenAt)}
                              </span>
                            )}
                          </div>
                        </div>
                      </div>

                      <div className="flex shrink-0 items-center justify-end gap-1.5 sm:gap-1">
                        <button
                          type="button"
                          data-testid={`friend-invite-${friend.id}`}
                          disabled={isInviting}
                          onClick={() => {
                            hapticFeedback('tap');
                            onInviteFriend(friend);
                          }}
                          className="inline-flex min-h-[32px] flex-1 items-center justify-center gap-1 rounded-lg border border-emerald-400/45 bg-emerald-500/15 px-2.5 py-1 text-[10.5px] font-black text-emerald-200 transition hover:bg-emerald-500/25 disabled:opacity-55 sm:flex-none cursor-pointer"
                        >
                          {isInviting ? (
                            <Loader2 className="h-3 w-3 animate-spin" />
                          ) : (
                            <Send className="h-3 w-3" />
                          )}
                          <span>Пригласить</span>
                        </button>

                        <button
                          type="button"
                          data-testid={`friend-block-${friend.id}`}
                          title="Заблокировать"
                          aria-label={`Заблокировать ${friend.nickname}`}
                          onClick={() => {
                            hapticFeedback('tap');
                            friendsManager.blockId(friend.id);
                          }}
                          className="flex h-8 w-8 items-center justify-center rounded-lg border border-bb-border bg-bb-card text-bb-muted transition hover:border-amber-400 hover:text-amber-300 cursor-pointer"
                        >
                          <Ban className="h-3.5 w-3.5" />
                        </button>

                        <button
                          type="button"
                          data-testid={`friend-remove-${friend.id}`}
                          title="Удалить из друзей"
                          aria-label={`Удалить ${friend.nickname}`}
                          onClick={() => {
                            hapticFeedback('tap');
                            friendsManager.removeFriend(friend.id);
                          }}
                          className="flex h-8 w-8 items-center justify-center rounded-lg border border-rose-500/35 bg-rose-950/30 text-rose-300 transition hover:border-rose-400 cursor-pointer"
                        >
                          <Trash2 className="h-3.5 w-3.5" />
                        </button>
                      </div>
                    </div>

                    {fb && (
                      <div
                        className={`rounded-lg px-2.5 py-1 text-[10.5px] font-semibold ${
                          fb.ok
                            ? 'bg-emerald-950/45 text-emerald-200 ring-1 ring-emerald-500/35'
                            : 'bg-amber-950/45 text-amber-200 ring-1 ring-amber-500/35'
                        }`}
                      >
                        {fb.text}
                      </div>
                    )}
                  </div>
                );
              })}
            </div>
          )}

          {/* Blocked List Accordion */}
          {friendsState.blockedIds.length > 0 && (
            <div className="rounded-2xl border border-bb-border bg-bb-inset p-2.5">
              <button
                type="button"
                data-testid="friends-blocked-toggle"
                onClick={() => setShowBlocked((v) => !v)}
                className="flex w-full items-center justify-between text-[11px] font-bold text-bb-muted hover:text-bb-text cursor-pointer"
              >
                <span className="inline-flex items-center gap-1.5">
                  <ShieldAlert className="h-3.5 w-3.5 text-rose-400" />
                  Заблокированные ID ({friendsState.blockedIds.length})
                </span>
                <span>{showBlocked ? 'Скрыть' : 'Показать'}</span>
              </button>
              {showBlocked && (
                <div className="mt-2 space-y-1.5">
                  {friendsState.blockedIds.map((id) => (
                    <div
                      key={id}
                      className="flex items-center justify-between rounded-xl border border-bb-border bg-bb-card px-2.5 py-1.5 text-xs"
                    >
                      <span className="font-mono font-bold text-bb-muted">{id}</span>
                      <button
                        type="button"
                        data-testid={`friends-unblock-${id}`}
                        onClick={() => {
                          hapticFeedback('tap');
                          friendsManager.unblockId(id);
                        }}
                        className="rounded-lg border border-bb-border bg-bb-inset px-2 py-0.5 text-[10.5px] font-bold text-bb-text hover:border-emerald-400 cursor-pointer"
                      >
                        Разблокировать
                      </button>
                    </div>
                  ))}
                </div>
              )}
            </div>
          )}
        </div>
      </div>
    </div>
  );
};

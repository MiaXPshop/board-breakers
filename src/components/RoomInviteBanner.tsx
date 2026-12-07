import React, { useEffect, useState } from 'react';
import { FACTION_CATALOG } from '../engine/factions';
import { IncomingRoomInvite } from '../network/presence';
import { hapticFeedback, useBackHandler } from '../platform/device';
import { Check, Wifi, X } from 'lucide-react';
import { PlayerAvatar } from './PlayerAvatar';

interface RoomInviteBannerProps {
  invite: IncomingRoomInvite | null;
  onAccept: (invite: IncomingRoomInvite) => void;
  onDecline: () => void;
}

/**
 * Incoming P2P room invite banner:
 * Auto-dismisses after 45 seconds, wired to unified Back stack (`useBackHandler`).
 */
export const RoomInviteBanner: React.FC<RoomInviteBannerProps> = ({
  invite,
  onAccept,
  onDecline,
}) => {
  const [remainingSec, setRemainingSec] = useState(45);

  useBackHandler(Boolean(invite), onDecline, 42);

  useEffect(() => {
    if (!invite) return;
    const update = () => {
      const rem = Math.max(0, Math.ceil((invite.expiresAt - Date.now()) / 1000));
      setRemainingSec(rem);
      if (rem <= 0) {
        onDecline();
      }
    };
    update();
    const timer = window.setInterval(update, 500);
    return () => window.clearInterval(timer);
  }, [invite, onDecline]);

  if (!invite) return null;

  const whiteName = FACTION_CATALOG[invite.summary.whiteFaction]?.shortName ?? 'Кроссовер';
  const blackName = FACTION_CATALOG[invite.summary.blackFaction]?.shortName ?? 'Кроссовер';

  return (
    <div
      data-testid="room-invite-banner"
      role="dialog"
      aria-label="Приглашение в онлайн-комнату"
      className="fixed inset-x-3 top-[max(0.75rem,env(safe-area-inset-top))] z-[65] flex justify-center"
    >
      <div className="w-full max-w-md rounded-2xl border border-emerald-400/65 bg-obsidian-900 p-3 shadow-[0_14px_40px_rgba(0,0,0,0.78),0_0_24px_rgba(52,211,153,0.22)]">
        <div className="flex items-center gap-3">
          <PlayerAvatar
            avatar={invite.from.avatar}
            frameId={invite.from.frameId}
            showChampionCrown={Boolean(invite.from.showChampionCrown)}
            nickname={invite.from.nickname}
            size="md"
          />

          <div className="min-w-0 flex-1">
            <div className="flex items-center justify-between gap-2">
              <span className="inline-flex items-center gap-1 text-[10px] font-black uppercase tracking-wider text-emerald-300">
                <Wifi className="h-3 w-3" />
                Приглашение в P2P
              </span>
              <span className="font-mono text-[10px] font-bold text-slate-400">
                {remainingSec}с
              </span>
            </div>
            <div className="truncate text-xs font-black text-white sm:text-sm">
              {invite.from.nickname} приглашает в комнату
            </div>
            <div className="mt-0.5 truncate text-[10.5px] text-slate-300">
              {invite.summary.boardSize}×{invite.summary.boardSize} • {whiteName} vs {blackName} • Код{' '}
              <span className="font-mono font-bold text-cyan-300">{invite.roomCode}</span>
            </div>
          </div>
        </div>

        <div className="mt-2.5 flex gap-2">
          <button
            type="button"
            data-testid="room-invite-accept"
            onClick={() => {
              hapticFeedback('ability');
              onAccept(invite);
            }}
            className="inline-flex min-h-[38px] flex-1 items-center justify-center gap-1.5 rounded-xl bg-emerald-500 px-3 py-1.5 text-xs font-black text-slate-950 transition hover:brightness-110 cursor-pointer"
          >
            <Check className="h-4 w-4" />
            Принять
          </button>
          <button
            type="button"
            data-testid="room-invite-decline"
            onClick={() => {
              hapticFeedback('tap');
              onDecline();
            }}
            className="inline-flex min-h-[38px] flex-1 items-center justify-center gap-1.5 rounded-xl border border-slate-700 bg-slate-900 px-3 py-1.5 text-xs font-bold text-slate-200 transition hover:border-rose-400 hover:text-rose-200 cursor-pointer"
          >
            <X className="h-4 w-4" />
            Отклонить
          </button>
        </div>
      </div>
    </div>
  );
};

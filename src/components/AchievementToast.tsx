import React, { useEffect, useRef, useState } from 'react';
import { soundEngine } from '../audio/soundEngine';
import { hapticFeedback } from '../platform/device';
import { AVATAR_FRAME_MAP } from '../profile/avatarFrames';
import { AchievementDef, achievementsManager } from '../stats/achievements';
import { Award, Sparkles, X } from 'lucide-react';
import { AchievementIcon } from './AchievementIcon';

const TOAST_DURATION_MS = 4200;

/**
 * Non-blocking top-center Achievement unlock toast:
 * - Outer container is strictly pointer-events-none so it NEVER blocks board clicks!
 * - Queues simultaneous unlocks one-by-one with gentle festive chime + light haptic.
 */
export const AchievementToast: React.FC = () => {
  const [queue, setQueue] = useState<AchievementDef[]>([]);
  const timerRef = useRef<number | null>(null);

  useEffect(() => {
    return achievementsManager.onUnlock((achievement) => {
      setQueue((prev) => [...prev, achievement]);
    });
  }, []);

  const active = queue[0] ?? null;

  useEffect(() => {
    if (!active) return;

    soundEngine.play('buffFestive');
    hapticFeedback('ability');

    if (timerRef.current !== null) {
      window.clearTimeout(timerRef.current);
    }
    timerRef.current = window.setTimeout(() => {
      timerRef.current = null;
      setQueue((prev) => prev.slice(1));
    }, TOAST_DURATION_MS);

    return () => {
      if (timerRef.current !== null) {
        window.clearTimeout(timerRef.current);
        timerRef.current = null;
      }
    };
  }, [active]);

  if (!active) return null;

  const rewardFrame = active.rewardFrameId ? AVATAR_FRAME_MAP[active.rewardFrameId] : null;

  return (
    <div
      data-testid="achievement-toast"
      role="status"
      aria-live="polite"
      className="pointer-events-none fixed inset-x-3 top-[max(0.75rem,env(safe-area-inset-top))] z-[70] flex justify-center"
    >
      <div className="flex w-full max-w-sm items-center gap-3 rounded-2xl border border-amber-400/70 bg-obsidian-900 px-3.5 py-2.5 shadow-[0_12px_36px_rgba(0,0,0,0.7),0_0_24px_rgba(251,191,36,0.28)]">
        <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl border border-amber-400/50 bg-amber-500/15 text-amber-300">
          <AchievementIcon icon={active.icon} className="h-5 w-5" />
        </div>

        <div className="min-w-0 flex-1">
          <div className="flex items-center gap-1 text-[10px] font-black uppercase tracking-wider text-amber-300">
            <Award className="h-3 w-3 shrink-0" />
            <span>Достижение открыто!</span>
          </div>
          <div className="truncate text-xs font-black text-white sm:text-sm">
            {active.title}
          </div>
          {rewardFrame ? (
            <div className="mt-0.5 inline-flex items-center gap-1 text-[10.5px] font-bold text-cyan-300">
              <Sparkles className="h-3 w-3 shrink-0" />
              <span className="truncate">Награда: рамка «{rewardFrame.name}»</span>
            </div>
          ) : (
            <div className="truncate text-[10.5px] text-slate-300">{active.description}</div>
          )}
        </div>

        <button
          type="button"
          data-testid="achievement-toast-dismiss"
          aria-label="Скрыть уведомление о достижении"
          onClick={() => setQueue((prev) => prev.slice(1))}
          className="pointer-events-auto flex h-7 w-7 shrink-0 items-center justify-center rounded-lg border border-slate-700 bg-slate-900 text-slate-400 transition hover:border-amber-400 hover:text-white cursor-pointer"
        >
          <X className="h-3.5 w-3.5" />
        </button>
      </div>
    </div>
  );
};

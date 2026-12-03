import React, { useCallback, useEffect, useId, useLayoutEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { hapticFeedback, useBackHandler } from '../platform/device';
import { HelpCircle, X } from 'lucide-react';

interface InfoTooltipProps {
  title?: string;
  content: React.ReactNode;
  ariaLabel?: string;
  size?: 'xs' | 'sm';
  testId?: string;
  className?: string;
  children?: React.ReactNode;
}

interface PopoverCoords {
  top: number;
  left: number;
  width: number;
  placement: 'top' | 'bottom';
}

/**
 * Accessible, viewport-clamped InfoTooltip / HelpBadge:
 * - Desktop: hover/focus opens with smooth leave tolerance + click toggles pinned state
 * - Mobile (360px / Capacitor APK): tap toggles, always clamped within [12px .. vw - 12px],
 *   dismisses on outside tap, Escape, or Android hardware back (`useBackHandler`).
 * - Uses React portal (`document.body`, z-70) so parent `overflow-hidden` never clips it.
 */
export const InfoTooltip: React.FC<InfoTooltipProps> = ({
  title,
  content,
  ariaLabel = 'Подсказка',
  size = 'xs',
  testId,
  className = '',
  children,
}) => {
  const [open, setOpen] = useState(false);
  const [pinned, setPinned] = useState(false);
  const [coords, setCoords] = useState<PopoverCoords | null>(null);
  const triggerRef = useRef<HTMLButtonElement | null>(null);
  const popoverRef = useRef<HTMLDivElement | null>(null);
  const closeTimerRef = useRef<number | null>(null);
  const tooltipId = useId();

  const closeAll = useCallback(() => {
    setOpen(false);
    setPinned(false);
  }, []);

  useBackHandler(open, closeAll, 60);

  const clearCloseTimer = () => {
    if (closeTimerRef.current !== null) {
      window.clearTimeout(closeTimerRef.current);
      closeTimerRef.current = null;
    }
  };

  const updatePosition = useCallback(() => {
    if (!triggerRef.current || typeof window === 'undefined') return;
    const rect = triggerRef.current.getBoundingClientRect();
    const vw = window.innerWidth;
    const vh = window.innerHeight;
    const margin = 12;
    const width = Math.min(310, vw - margin * 2);

    const estHeight = popoverRef.current?.offsetHeight ?? 130;
    const spaceBelow = vh - rect.bottom - margin;
    const spaceAbove = rect.top - margin;
    const placement: 'top' | 'bottom' =
      spaceBelow >= estHeight || spaceBelow >= spaceAbove ? 'bottom' : 'top';

    const rawLeft = rect.left + rect.width / 2 - width / 2;
    const clampedLeft = Math.max(margin, Math.min(rawLeft, vw - width - margin));
    const rawTop = placement === 'bottom' ? rect.bottom + 8 : rect.top - estHeight - 8;
    const clampedTop = Math.max(margin, Math.min(rawTop, vh - estHeight - margin));

    setCoords({ top: clampedTop, left: clampedLeft, width, placement });
  }, []);

  useLayoutEffect(() => {
    if (!open) return;
    updatePosition();
    // Re-measure once popover height settles
    const raf = window.requestAnimationFrame(updatePosition);
    window.addEventListener('resize', updatePosition);
    window.addEventListener('scroll', updatePosition, true);
    return () => {
      window.cancelAnimationFrame(raf);
      window.removeEventListener('resize', updatePosition);
      window.removeEventListener('scroll', updatePosition, true);
    };
  }, [open, updatePosition]);

  useEffect(() => {
    if (!open) return;
    const onPointerDown = (e: PointerEvent) => {
      const target = e.target as Node | null;
      if (
        target &&
        (triggerRef.current?.contains(target) || popoverRef.current?.contains(target))
      ) {
        return;
      }
      closeAll();
    };
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') closeAll();
    };
    document.addEventListener('pointerdown', onPointerDown);
    document.addEventListener('keydown', onKeyDown);
    return () => {
      document.removeEventListener('pointerdown', onPointerDown);
      document.removeEventListener('keydown', onKeyDown);
    };
  }, [open, closeAll]);

  useEffect(() => () => clearCloseTimer(), []);

  const handleMouseEnter = () => {
    clearCloseTimer();
    setOpen(true);
  };

  const handleMouseLeave = () => {
    if (pinned) return;
    clearCloseTimer();
    closeTimerRef.current = window.setTimeout(() => {
      setOpen(false);
    }, 130);
  };

  const handleClick = (e: React.MouseEvent) => {
    e.stopPropagation();
    hapticFeedback('tap');
    clearCloseTimer();
    if (open && pinned) {
      closeAll();
    } else {
      setOpen(true);
      setPinned(true);
    }
  };

  return (
    <>
      <button
        ref={triggerRef}
        type="button"
        data-testid={testId}
        aria-label={ariaLabel}
        aria-expanded={open}
        aria-describedby={open ? tooltipId : undefined}
        onClick={handleClick}
        onMouseEnter={handleMouseEnter}
        onMouseLeave={handleMouseLeave}
        onFocus={handleMouseEnter}
        onBlur={() => {
          if (!pinned) handleMouseLeave();
        }}
        className={`inline-flex shrink-0 items-center justify-center rounded-full border border-bb-border bg-bb-inset text-bb-muted transition hover:border-bb-accent hover:text-bb-accent focus:outline-none focus:ring-1 focus:ring-bb-accent cursor-pointer ${
          children
            ? 'px-1.5 py-0.5 gap-1'
            : size === 'sm'
              ? 'h-5 w-5'
              : 'h-4 w-4'
        } ${open ? 'border-bb-accent text-bb-accent' : ''} ${className}`}
      >
        {children ?? <HelpCircle className={size === 'sm' ? 'h-3.5 w-3.5' : 'h-3 w-3'} />}
      </button>

      {open &&
        typeof document !== 'undefined' &&
        createPortal(
          <div
            ref={popoverRef}
            id={tooltipId}
            role="tooltip"
            data-testid={testId ? `${testId}-popover` : 'info-tooltip-popover'}
            onMouseEnter={clearCloseTimer}
            onMouseLeave={handleMouseLeave}
            style={
              coords
                ? {
                    position: 'fixed',
                    top: `${coords.top}px`,
                    left: `${coords.left}px`,
                    width: `${coords.width}px`,
                  }
                : { position: 'fixed', top: '-9999px', left: '-9999px', width: '280px' }
            }
            className="z-[70] rounded-2xl border border-bb-accent/55 bg-bb-card p-3 text-left text-[11.5px] leading-relaxed text-bb-text shadow-[0_12px_40px_rgba(0,0,0,0.75)]"
          >
            <div className="flex items-start justify-between gap-2">
              {title ? (
                <div className="text-xs font-black text-bb-accent">{title}</div>
              ) : (
                <span />
              )}
              <button
                type="button"
                aria-label="Закрыть подсказку"
                onClick={(e) => {
                  e.stopPropagation();
                  closeAll();
                }}
                className="flex h-5 w-5 shrink-0 items-center justify-center rounded-md text-bb-muted transition hover:bg-bb-inset hover:text-bb-text cursor-pointer"
              >
                <X className="h-3.5 w-3.5" />
              </button>
            </div>
            <div className={`${title ? 'mt-1.5' : ''} text-bb-muted`}>{content}</div>
          </div>,
          document.body
        )}
    </>
  );
};

export const HelpBadge = InfoTooltip;

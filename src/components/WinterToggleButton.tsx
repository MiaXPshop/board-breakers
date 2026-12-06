import React from 'react';
import { soundEngine } from '../audio/soundEngine';
import { hapticFeedback } from '../platform/device';
import { toggleWinterMode, useWinterMode } from '../theme/winterSettings';
import { Snowflake } from 'lucide-react';

interface WinterToggleButtonProps {
  compact?: boolean;
}

/**
 * Header Winter Mode toggle button (❄️).
 * Local visual preference layered over any of the 3 themes (Slate / Neon / Wood); never affects P2P state.
 */
export const WinterToggleButton: React.FC<WinterToggleButtonProps> = ({ compact = false }) => {
  const { winterEnabled, newYearDecor } = useWinterMode();

  const handleToggle = () => {
    soundEngine.play('uiClick');
    hapticFeedback('tap');
    toggleWinterMode();
  };

  return (
    <button
      type="button"
      data-testid="winter-toggle-btn"
      data-winter-active={winterEnabled ? 'true' : 'false'}
      data-holiday-active={newYearDecor ? 'true' : 'false'}
      aria-pressed={winterEnabled}
      aria-label={
        newYearDecor
          ? 'Выключить новогодний зимний режим'
          : winterEnabled
            ? 'Выключить зимний режим'
            : 'Включить зимний режим'
      }
      title={
        newYearDecor
          ? 'Новогодний зимний режим (активен — нажмите, чтобы выключить)'
          : winterEnabled
            ? 'Зимний режим включён (нажмите, чтобы выключить)'
            : 'Включить зимний режим ❄️'
      }
      onClick={handleToggle}
      className={`inline-flex items-center justify-center gap-1 rounded-xl border text-xs font-bold transition cursor-pointer ${
        compact
          ? 'min-h-[36px] px-2 py-1.5 sm:min-h-[38px] sm:px-2.5'
          : 'min-h-[36px] px-2 py-1.5 sm:min-h-[38px] sm:px-3'
      } ${
        newYearDecor
          ? 'border-sky-300/80 bg-bb-card bg-gradient-to-br from-sky-500/25 to-sky-500/15 text-sky-100 shadow-[0_0_14px_rgba(56,189,248,0.3)] hover:border-amber-300'
          : winterEnabled
            ? 'border-sky-400/75 bg-bb-card bg-gradient-to-br from-sky-500/25 to-sky-500/15 text-sky-200 shadow-[0_0_12px_rgba(56,189,248,0.24)] hover:border-sky-300'
            : 'border-bb-border bg-bb-card text-bb-muted hover:border-sky-400/60 hover:text-sky-200'
      }`}
    >
      <Snowflake
        className={`h-4 w-4 shrink-0 transition-transform ${
          winterEnabled ? 'text-sky-300 rotate-45' : 'text-sky-400/80'
        }`}
      />
      {!compact && (
        <span className="hidden md:inline">
          {newYearDecor ? 'Новый год' : 'Зима'}
        </span>
      )}
    </button>
  );
};

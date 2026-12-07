import React from 'react';
import { FACTION_CATALOG, FACTION_ORDER } from '../engine/factions';
import { FactionId } from '../engine/types';
import { hapticFeedback } from '../platform/device';

export interface FactionSelectorProps {
  value: FactionId;
  onChange: (faction: FactionId) => void;
  variant?: 'grid' | 'tabs';
  tone?: 'accent' | 'rose';
  testIdPrefix?: string;
  fullNames?: boolean;
  className?: string;
}

/**
 * Clean, uniform faction picker scalable from 3 -> 9 factions with zero horizontal overflow on 360px.
 * Uses neutral inactive fills and solid accent active fill with no extra dots or colored underlines.
 */
export const FactionSelector: React.FC<FactionSelectorProps> = ({
  value,
  onChange,
  variant = 'grid',
  tone = 'accent',
  testIdPrefix,
  fullNames = false,
  className = '',
}) => {
  const activeClass =
    tone === 'rose'
      ? 'bg-rose-600 text-white shadow-sm'
      : 'bg-bb-accent text-white shadow-sm';

  if (variant === 'tabs') {
    return (
      <div className={`flex flex-wrap gap-1 rounded-xl border border-bb-border bg-bb-card p-1 ${className}`}>
        {FACTION_ORDER.map((fid) => {
          const meta = FACTION_CATALOG[fid];
          const selected = value === fid;
          return (
            <button
              key={fid}
              type="button"
              data-testid={testIdPrefix ? `${testIdPrefix}-${fid}` : undefined}
              onClick={() => {
                hapticFeedback('tap');
                onChange(fid);
              }}
              className={`min-h-[30px] rounded-lg px-2.5 py-1 text-[11px] font-bold transition cursor-pointer ${
                selected ? activeClass : 'text-bb-muted hover:text-bb-text'
              }`}
            >
              {fullNames ? meta.name : meta.shortName}
            </button>
          );
        })}
      </div>
    );
  }

  return (
    <div className={`grid grid-cols-3 gap-1 ${className}`}>
      {FACTION_ORDER.map((fid) => {
        const meta = FACTION_CATALOG[fid];
        const selected = value === fid;
        return (
          <button
            key={fid}
            type="button"
            data-testid={testIdPrefix ? `${testIdPrefix}-${fid}` : undefined}
            onClick={() => {
              hapticFeedback('tap');
              onChange(fid);
            }}
            className={`min-h-[32px] min-w-0 rounded-lg px-1 py-1 text-[10.5px] font-bold transition cursor-pointer sm:text-[11px] ${
              selected
                ? activeClass
                : 'bg-bb-card text-bb-muted hover:text-bb-text'
            }`}
          >
            <span className="block truncate">{fullNames ? meta.name : meta.shortName}</span>
          </button>
        );
      })}
    </div>
  );
};

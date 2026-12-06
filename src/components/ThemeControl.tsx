import React, { useEffect, useRef, useState } from 'react';
import { soundEngine } from '../audio/soundEngine';
import { hapticFeedback, useBackHandler } from '../platform/device';
import {
  THEME_CATALOG,
  THEME_ORDER,
  ThemeId,
  applyTheme,
  getActiveTheme,
  subscribeTheme,
} from '../theme/themeSettings';
import { Check, Palette, X } from 'lucide-react';

/**
 * Compact theme selector button placed in the top header beside Stats & Audio.
 * Supports Slate (Rochess default), Cyberpunk Neon, and Classic Wood.
 */
export const ThemeControl: React.FC = () => {
  const [open, setOpen] = useState(false);
  const [theme, setTheme] = useState<ThemeId>(() => getActiveTheme());
  const containerRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => subscribeTheme(setTheme), []);

  useBackHandler(open, () => setOpen(false), 48);

  useEffect(() => {
    if (!open) return;
    const onOutside = (e: MouseEvent) => {
      if (containerRef.current && !containerRef.current.contains(e.target as Node)) {
        setOpen(false);
      }
    };
    document.addEventListener('mousedown', onOutside);
    return () => document.removeEventListener('mousedown', onOutside);
  }, [open]);

  const activeMeta = THEME_CATALOG[theme];

  const handleSelect = (next: ThemeId) => {
    soundEngine.play('uiClick');
    hapticFeedback('tap');
    applyTheme(next, true);
    setOpen(false);
  };

  return (
    <div ref={containerRef} className="relative">
      <button
        type="button"
        data-testid="theme-toggle-btn"
        aria-label={`Тема оформления: ${activeMeta.name}`}
        aria-expanded={open}
        onClick={() => {
          soundEngine.play('uiClick');
          hapticFeedback('tap');
          setOpen((v) => !v);
        }}
        className="inline-flex min-h-[36px] items-center justify-center gap-1.5 rounded-xl border border-bb-border bg-bb-card px-2 py-1.5 text-xs font-bold text-bb-text transition hover:border-bb-accent sm:min-h-[38px] sm:px-3 cursor-pointer"
        title={`Тема: ${activeMeta.name}`}
      >
        <Palette className="h-4 w-4 shrink-0 text-bb-accent" />
        <span className="hidden sm:inline">{activeMeta.shortName}</span>
      </button>

      {open && (
        <>
          <div
            className="fixed inset-0 z-40 bg-black/60 backdrop-blur-[2px] sm:hidden"
            onClick={() => setOpen(false)}
          />
          <div
            data-testid="theme-popover"
            role="dialog"
            aria-label="Выбор темы оформления"
            className="fixed inset-x-3 top-1/2 z-50 -translate-y-1/2 rounded-2xl border border-bb-border bg-bb-card p-3.5 shadow-2xl sm:absolute sm:inset-x-auto sm:top-full sm:right-0 sm:mt-2 sm:w-72 sm:translate-y-0"
          >
            <div className="mb-2.5 flex items-center justify-between">
              <div className="flex items-center gap-2">
                <Palette className="h-4 w-4 text-bb-accent" />
                <span className="text-xs font-black uppercase tracking-wider text-bb-text">
                  Тема интерфейса
                </span>
              </div>
              <button
                type="button"
                aria-label="Закрыть выбор темы"
                onClick={() => setOpen(false)}
                className="flex h-7 w-7 items-center justify-center rounded-lg border border-bb-border bg-bb-inset text-bb-muted transition hover:text-bb-text cursor-pointer"
              >
                <X className="h-3.5 w-3.5" />
              </button>
            </div>

            <div className="space-y-2">
              {THEME_ORDER.map((id) => {
                const meta = THEME_CATALOG[id];
                const selected = id === theme;
                return (
                  <button
                    key={id}
                    type="button"
                    data-testid={`theme-option-${id}`}
                    onClick={() => handleSelect(id)}
                    className={`flex w-full items-center gap-3 rounded-xl border p-2.5 text-left transition cursor-pointer ${
                      selected
                        ? 'border-bb-accent bg-bb-accent/15'
                        : 'border-bb-border bg-bb-inset hover:border-bb-accent/60'
                    }`}
                  >
                    {/* Mini 2x2 Chessboard + Accent Swatch */}
                    <div
                      className="grid h-10 w-10 shrink-0 grid-cols-2 grid-rows-2 overflow-hidden rounded-lg border"
                      style={{ borderColor: meta.previewAccent }}
                    >
                      <span style={{ backgroundColor: meta.previewTileLight }} />
                      <span style={{ backgroundColor: meta.previewTileDark }} />
                      <span style={{ backgroundColor: meta.previewTileDark }} />
                      <span style={{ backgroundColor: meta.previewTileLight }} />
                    </div>

                    <div className="min-w-0 flex-1">
                      <div className="flex items-center justify-between gap-1">
                        <span className="truncate text-xs font-black text-bb-text">
                          {meta.name}
                        </span>
                        {selected && <Check className="h-4 w-4 shrink-0 text-bb-accent" />}
                      </div>
                      <p className="mt-0.5 line-clamp-2 text-[10.5px] leading-snug text-bb-muted">
                        {meta.description}
                      </p>
                    </div>
                  </button>
                );
              })}
            </div>
          </div>
        </>
      )}
    </div>
  );
};

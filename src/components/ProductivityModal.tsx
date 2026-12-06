import React, { useEffect, useState } from 'react';
import { ALLNOTE_PACKAGE_NAME, launchExternalApp } from '../platform/appLauncher';
import { useBackHandler } from '../platform/device';
import { achievementsManager } from '../stats/achievements';
import { X } from 'lucide-react';

interface ProductivityModalProps {
  open: boolean;
  onClose: () => void;
}

/**
 * Deadpan, austere full-screen Productivity view (mirror gag to Allnote's "Mini-games" screen).
 * Deliberately minimal: generous empty space, serious heading, single plain grey button in the center.
 */
export const ProductivityModal: React.FC<ProductivityModalProps> = ({ open, onClose }) => {
  const [notFoundMessage, setNotFoundMessage] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  useBackHandler(open, onClose, 35);

  useEffect(() => {
    if (!open) {
      setNotFoundMessage(null);
      setBusy(false);
    }
  }, [open]);

  if (!open) return null;

  const handleOpenAllnote = async () => {
    if (busy) return;
    setBusy(true);
    achievementsManager.unlock('allnote_focus');
    try {
      const res = await launchExternalApp(ALLNOTE_PACKAGE_NAME);
      if (!res.launched) {
        setNotFoundMessage(
          'Приложение Allnote (com.allnote.app) не обнаружено на этом устройстве. Продуктивность временно отложена.'
        );
      } else {
        setNotFoundMessage(null);
      }
    } finally {
      setBusy(false);
    }
  };

  return (
    <div
      data-testid="productivity-modal"
      role="dialog"
      aria-modal="true"
      aria-label="Продуктивность"
      className="fixed inset-0 z-50 flex flex-col bg-bb-bg text-bb-text"
    >
      {/* Austere Minimal Top Header */}
      <header className="flex items-center justify-between border-b border-bb-border/70 px-4 py-3 sm:px-6">
        <h2 className="text-sm font-semibold tracking-wide text-bb-text">Продуктивность</h2>
        <button
          type="button"
          data-testid="productivity-close-btn"
          aria-label="Закрыть раздел Продуктивность"
          onClick={onClose}
          className="flex h-8 w-8 items-center justify-center rounded-lg border border-bb-border/70 bg-bb-card text-bb-muted transition hover:text-bb-text cursor-pointer"
        >
          <X className="h-4 w-4" />
        </button>
      </header>

      {/* Vast Empty Space with a Single Unassuming Grey Button Dead Center */}
      <main className="flex flex-1 flex-col items-center justify-center px-6 text-center">
        <button
          type="button"
          data-testid="productivity-note-btn"
          disabled={busy}
          onClick={() => void handleOpenAllnote()}
          className="rounded-md border border-neutral-600/60 bg-neutral-800/85 px-3.5 py-1.5 text-xs font-medium text-neutral-300 transition hover:border-neutral-500 hover:bg-neutral-700/80 hover:text-neutral-100 disabled:opacity-60 cursor-pointer"
        >
          записать заметку
        </button>

        {notFoundMessage && (
          <p
            data-testid="productivity-fallback-msg"
            role="status"
            className="mt-4 max-w-sm text-xs leading-relaxed text-bb-muted"
          >
            {notFoundMessage}
          </p>
        )}
      </main>
    </div>
  );
};

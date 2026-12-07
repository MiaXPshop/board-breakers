import React from 'react';
import ReactDOM from 'react-dom/client';
import App from './App';
import './engine/events';
import './index.css';
import { initNativeAppShell, initScreenWakeLock } from './platform/device';
import { initTheme } from './theme/themeSettings';
import { initWinterMode } from './theme/winterSettings';
import { ACHIEVEMENT_CATALOG, achievementsManager } from './stats/achievements';

if (import.meta.env.DEV && typeof window !== 'undefined') {
  const params = new URLSearchParams(window.location.search);
  if (params.get('devUnlock50') === '1') {
    for (const ach of ACHIEVEMENT_CATALOG) {
      achievementsManager.unlock(ach.id, { silent: true });
    }
    achievementsManager.markAllSeen();
  } else if (params.get('devUnlockClassic') === '1') {
    achievementsManager.unlock('old_school', { silent: true });
    achievementsManager.markAllSeen();
  }
}

initNativeAppShell();
initScreenWakeLock();
initTheme();
initWinterMode();

ReactDOM.createRoot(document.getElementById('root')!).render(
  <React.StrictMode>
    <App />
  </React.StrictMode>
);

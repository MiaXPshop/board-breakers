import React from 'react';
import ReactDOM from 'react-dom/client';
import App from './App';
import './engine/events';
import './index.css';
import { initNativeAppShell, initScreenWakeLock } from './platform/device';
import { initTheme } from './theme/themeSettings';
import { initWinterMode } from './theme/winterSettings';

initNativeAppShell();
initScreenWakeLock();
initTheme();
initWinterMode();

ReactDOM.createRoot(document.getElementById('root')!).render(
  <React.StrictMode>
    <App />
  </React.StrictMode>
);

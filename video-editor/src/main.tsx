import React from 'react';
import ReactDOM from 'react-dom/client';
import './fonts';
import './index.css';
import App from './App';
import { initPwa } from './pwa';
import { requestPersist } from './storage/persist';
import { loadCustomFonts } from './library/fonts';
import { loadCustomLuts, onLutLoaded } from './library/lut';
import { notify as notifyMedia } from './engine/media';

initPwa();
requestPersist();
loadCustomFonts().catch(() => {});
loadCustomLuts().catch(() => {});
onLutLoaded(() => notifyMedia());

ReactDOM.createRoot(document.getElementById('root')!).render(
  <React.StrictMode>
    <App />
  </React.StrictMode>,
);

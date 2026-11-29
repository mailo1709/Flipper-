import React from 'react';
import ReactDOM from 'react-dom/client';
import './fonts';
import './index.css';
import App from './App';
import { initPwa } from './pwa';
import { requestPersist } from './storage/persist';
import { loadCustomFonts } from './library/fonts';

initPwa();
requestPersist();
loadCustomFonts().catch(() => {});

ReactDOM.createRoot(document.getElementById('root')!).render(
  <React.StrictMode>
    <App />
  </React.StrictMode>,
);

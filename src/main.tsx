import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import { BrowserRouter } from 'react-router-dom';
import App from './App';
import { initTelemetry } from './lib/telemetry';
import { initPwa } from './lib/pwa';
import { initSync } from './lib/sync';
import './styles/global.css';

initTelemetry();
initPwa();
initSync();

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <BrowserRouter>
      <App />
    </BrowserRouter>
  </StrictMode>,
);

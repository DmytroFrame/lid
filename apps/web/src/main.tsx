import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import { App } from '@/app/App';
import { loadQuestions } from '@/lib/questions';
import { startLive } from '@/lib/live';
import { pullProgress, scheduleFlush } from '@/lib/sync';
import '@/lib/pwa';
import '@/styles/global.css';

// Weak devices (little memory, few cores) or data-saver mode get a lighter UI: no blur or decorative animation.
const device = navigator as Navigator & { deviceMemory?: number; connection?: { saveData?: boolean } };
const LITE =
  (device.deviceMemory ?? 8) <= 2 || (navigator.hardwareConcurrency ?? 8) <= 2 || device.connection?.saveData === true;
if (LITE) document.documentElement.classList.add('lite');

loadQuestions();
scheduleFlush(500);
pullProgress();
startLive();

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <App />
  </StrictMode>,
);

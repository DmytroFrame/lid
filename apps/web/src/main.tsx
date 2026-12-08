import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import { App } from '@/app/App';
import { QueryClientProvider } from '@tanstack/react-query';
import { initCore } from '@lid/core/init';
import { createQueryClient } from '@lid/core/queries';
import { webPlatform } from '@/lib/platform';
import '@/lib/pwa';
import '@/styles/global.css';

// Weak devices (little memory, few cores) or data-saver mode get a lighter UI: no blur or decorative animation.
const device = navigator as Navigator & { deviceMemory?: number; connection?: { saveData?: boolean } };
const LITE =
  (device.deviceMemory ?? 8) <= 2 || (navigator.hardwareConcurrency ?? 8) <= 2 || device.connection?.saveData === true;
if (LITE) document.documentElement.classList.add('lite');

initCore(webPlatform);
const queryClient = createQueryClient();

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <QueryClientProvider client={queryClient}>
      <App />
    </QueryClientProvider>
  </StrictMode>,
);

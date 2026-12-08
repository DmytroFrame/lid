import { startLive } from './live';
import { setPlatform, type Platform } from './platform';
import { initStore } from './store';
import { bindQueryManagers } from './queries';
import { loadQuestions } from './questions';
import { pullProgress, scheduleFlush, startSync } from './sync';

let started = false;

/**
 * Starts core on a platform: loads the persisted state, then begins syncing and the live-test
 * connection. Call once, before the first render.
 */
export function initCore(p: Platform, { live = true }: { live?: boolean } = {}) {
  if (started) return;
  started = true;
  setPlatform(p);
  initStore();
  bindQueryManagers();
  startSync();
  loadQuestions().catch(() => {});
  scheduleFlush(500);
  void pullProgress();
  if (live) startLive();
}

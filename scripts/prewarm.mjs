// Fills the D1 cache with AI question translations (th, ro, es) and memory hints for every language,
// so no user ever waits for generation. Safe to re-run: cached entries return immediately.
// Usage: node scripts/prewarm.mjs https://lid-app.pages.dev [--hints] [--langs=th,ro,es]
import { readFileSync } from 'node:fs';

const base = process.argv[2]?.replace(/\/$/, '');
if (!base) {
  console.error('Usage: node scripts/prewarm.mjs <base-url> [--hints] [--langs=th,ro,es]');
  process.exit(1);
}
const hints = process.argv.includes('--hints');
const langsArg = process.argv.find((a) => a.startsWith('--langs='));
const ids = Object.keys(JSON.parse(readFileSync('packages/api/data/solutions.json', 'utf8')));

const jobs = [];
for (const lang of langsArg ? langsArg.slice(8).split(',') : ['th', 'ro', 'es']) {
  for (const id of ids) jobs.push(`/api/qtr/${lang}/${encodeURIComponent(id)}`);
}
if (hints) {
  for (const lang of ['uk', 'en', 'ar', 'th', 'ro', 'es']) {
    for (const id of ids) jobs.push(`/api/hint/${lang}/${encodeURIComponent(id)}`);
  }
}

let done = 0;
let failed = 0;
const CONCURRENCY = 4;
async function worker() {
  while (jobs.length) {
    const path = jobs.shift();
    for (let attempt = 0; attempt < 3; attempt++) {
      const res = await fetch(base + path).catch(() => null);
      if (res?.ok) break;
      if (attempt === 2) {
        failed++;
        console.warn(`failed ${path} (${res?.status ?? 'network'})`);
      }
    }
    if (++done % 50 === 0) console.log(`${done} done, ${jobs.length} left`);
  }
}
await Promise.all(Array.from({ length: CONCURRENCY }, worker));
console.log(`Finished: ${done} requests, ${failed} failed.`);

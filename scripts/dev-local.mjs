// Runs the whole system locally against one local D1 database:
//   - apps/live   the live-test Durable Object worker            (http://localhost:8790)
//   - apps/web    the learner app + API                          (http://localhost:8788)
//   - apps/admin  the admin panel + admin API                    (http://localhost:8789)
// Admin password: ADMIN_PASSWORD env var, default "local-admin-password". Push notifications use a local
// VAPID key generated on first start; the cron can be triggered with curl "http://localhost:8790/__scheduled".
// Workers AI has no local mode, so the app runs without it here (AI translation answers 503).
// Usage: npm run dev:local   (builds first)
import { existsSync, mkdirSync, readFileSync, rmSync, symlinkSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { resolve } from 'node:path';
import { spawn } from 'node:child_process';

const root = resolve('.');
const state = resolve(root, '.wrangler/state');
// A private dev registry, wiped on every start: entries left behind by killed processes would otherwise
// point the Durable Object binding at a dead port ("Network connection lost").
const registry = resolve(tmpdir(), 'lid-wrangler-registry');
rmSync(registry, { recursive: true, force: true });
mkdirSync(registry, { recursive: true });

const run = (cwd, args, env = {}) =>
  new Promise((ok, fail) =>
    spawn('npx', ['wrangler', ...args, '--persist-to', state], {
      cwd,
      stdio: 'inherit',
      env: { ...process.env, WRANGLER_REGISTRY_PATH: registry, ...env },
    }).on('exit', (code) => (code === 0 ? ok() : fail(new Error(`wrangler ${args.join(' ')} exited with ${code}`)))),
  );

// The web app's config minus the [ai] binding (which needs a Cloudflare session), in a temp dir.
const webDir = resolve(tmpdir(), 'lid-local-web');
rmSync(webDir, { recursive: true, force: true });
mkdirSync(webDir, { recursive: true });
for (const name of ['functions', 'dist']) symlinkSync(resolve(root, 'apps/web', name), resolve(webDir, name));
symlinkSync(resolve(root, 'node_modules'), resolve(webDir, 'node_modules'));
writeFileSync(
  resolve(webDir, 'wrangler.toml'),
  readFileSync('apps/web/wrangler.toml', 'utf8')
    .replace(/\[ai\][^[]*/s, '')
    .replace('migrations_dir = "../../packages/api/migrations"', `migrations_dir = "${resolve(root, 'packages/api/migrations')}"`),
);
writeFileSync(resolve(root, 'apps/admin/.dev.vars'), `ADMIN_PASSWORD=${process.env.ADMIN_PASSWORD ?? 'local-admin-password'}\n`);

// A local VAPID key pair for push notifications, generated once (apps/live/.dev.vars is gitignored).
const liveVars = resolve(root, 'apps/live/.dev.vars');
if (!existsSync(liveVars)) {
  const { privateKey } = await crypto.subtle.generateKey({ name: 'ECDSA', namedCurve: 'P-256' }, true, ['sign', 'verify']);
  const jwk = await crypto.subtle.exportKey('jwk', privateKey);
  writeFileSync(liveVars, `VAPID_PRIVATE_JWK=${JSON.stringify({ kty: jwk.kty, crv: jwk.crv, x: jwk.x, y: jwk.y, d: jwk.d })}\n`);
}

await run(webDir, ['d1', 'migrations', 'apply', 'lid-db', '--local']);
// Start the live worker first so both Pages apps find it in the registry; separate inspector ports.
const live = run(resolve(root, 'apps/live'), ['dev', '--port', '8790', '--inspector-port', '9230', '--test-scheduled']);
for (let i = 0; i < 120 && !(await fetch('http://localhost:8790/').then(() => true, () => false)); i++) {
  await new Promise((r) => setTimeout(r, 500));
}
await Promise.all([
  live,
  run(webDir, ['pages', 'dev', 'dist', '--port', '8788', '--inspector-port', '9231']),
  run(resolve(root, 'apps/admin'), ['pages', 'dev', 'dist', '--port', '8789', '--inspector-port', '9232']),
]);

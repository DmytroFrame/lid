// Rasterizes the web branding (apps/web/public/icon.svg) and the federal-state coats of arms
// (apps/web/public/states/*.svg) into the native app's launcher icons, splash images and assets,
// and writes src/data/states.ts. The generated PNGs are committed; run again after the artwork changes.
//
// Needs playwright-core and a Chromium build (no project dependency):
//   PLAYWRIGHT_CORE=/path/to/node_modules/playwright-core CHROME=/path/to/chrome node scripts/gen-icons.mjs
import { mkdirSync, readFileSync, readdirSync, writeFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const require = createRequire(import.meta.url);
const { chromium } = require(process.env.PLAYWRIGHT_CORE || 'playwright-core');

const appRoot = join(dirname(fileURLToPath(import.meta.url)), '..');
const publicDir = join(appRoot, '../web/public');
const res = join(appRoot, 'android/app/src/main/res');
const xcassets = join(appRoot, 'ios/LebenInDE/Images.xcassets');

const BRAND = '#ff8a00';
const BG_LIGHT = '#ffffff';
const BG_DARK = '#131f24';

// The glyph of icon.svg (512 units) without its rounded orange tile.
const GLYPH = `
  <rect x="96" y="150" width="320" height="44" rx="22" fill="#1f1f1f"/>
  <rect x="96" y="234" width="320" height="44" rx="22" fill="#ff4b4b"/>
  <rect x="96" y="318" width="320" height="44" rx="22" fill="#ffc800"/>
  <circle cx="380" cy="380" r="84" fill="#fff"/>
  <path d="M338 382l28 28 56-60" fill="none" stroke="${BRAND}" stroke-width="26" stroke-linecap="round" stroke-linejoin="round"/>`;

const svg = (body, viewBox = '0 0 512 512') => `<svg xmlns="http://www.w3.org/2000/svg" viewBox="${viewBox}">${body}</svg>`;
/** Full-bleed square (iOS masks the corners itself; must have no alpha). */
const square = svg(`<rect width="512" height="512" fill="${BRAND}"/>${GLYPH}`);
/** Legacy Android launcher icons: rounded tile and circle, with a little margin like the system icons. */
const rounded = svg(`<rect x="24" y="24" width="464" height="464" rx="100" fill="${BRAND}"/><g transform="translate(24 24) scale(0.90625)">${GLYPH}</g>`);
const round = svg(`<circle cx="256" cy="256" r="232" fill="${BRAND}"/><g transform="translate(48 48) scale(0.8125)">${GLYPH}</g>`);
// Adaptive icon layer: 108 dp canvas, the 512-unit artwork in the middle 72 dp (inside the 66 dp safe zone).
const adaptive = (body) => svg(`<g transform="translate(18 18) scale(${72 / 512})">${body}</g>`, '0 0 108 108');
const foreground = adaptive(GLYPH);
/** Android 13 themed icon: one-colour silhouette, the check cut out of the circle. */
const monochrome = adaptive(`
  <defs><mask id="m"><rect width="512" height="512" fill="#fff"/>
    <path d="M338 382l28 28 56-60" fill="none" stroke="#000" stroke-width="26" stroke-linecap="round" stroke-linejoin="round"/>
  </mask></defs>
  <g fill="#fff"><rect x="96" y="150" width="320" height="44" rx="22"/><rect x="96" y="234" width="320" height="44" rx="22"/>
  <rect x="96" y="318" width="200" height="44" rx="22"/><circle cx="380" cy="380" r="84" mask="url(#m)"/></g>`);
/** iOS launch screen image: the rounded web icon. */
const launch = readFileSync(join(publicDir, 'icon.svg'), 'utf8');
/**
 * Android 12+ splash icon: 240 dp canvas whose centre 160 dp circle stays visible; the rounded tile (128 dp)
 * fits inside that circle, rounded corners included, so it looks like the iOS launch screen.
 */
const splash = svg(`<image href="data:image/svg+xml;base64,${Buffer.from(launch).toString('base64')}" x="56" y="56" width="128" height="128"/>`, '0 0 240 240');

const browser = await chromium.launch({ executablePath: process.env.CHROME || undefined });
const page = await browser.newPage();

async function render(source, size, file, { opaque = false } = {}) {
  await page.setViewportSize({ width: size, height: size });
  const html = `<html><body style="margin:0;background:${opaque ? '#fff' : 'transparent'}">
    <img src="data:image/svg+xml;base64,${Buffer.from(source).toString('base64')}" width="${size}" height="${size}" style="display:block"></body></html>`;
  await page.setContent(html);
  await page.waitForFunction(() => [...document.images].every((i) => i.complete));
  mkdirSync(dirname(file), { recursive: true });
  await page.screenshot({ path: file, omitBackground: !opaque, clip: { x: 0, y: 0, width: size, height: size } });
}

// Android launcher icons.
const DENSITIES = { mdpi: 1, hdpi: 1.5, xhdpi: 2, xxhdpi: 3, xxxhdpi: 4 };
for (const [d, k] of Object.entries(DENSITIES)) {
  await render(rounded, 48 * k, join(res, `mipmap-${d}/ic_launcher.png`));
  await render(round, 48 * k, join(res, `mipmap-${d}/ic_launcher_round.png`));
  await render(foreground, 108 * k, join(res, `mipmap-${d}/ic_launcher_foreground.png`));
  await render(monochrome, 108 * k, join(res, `mipmap-${d}/ic_launcher_monochrome.png`));
  await render(splash, 240 * k, join(res, `drawable-${d}/splash_icon.png`));
}

// iOS app icons (iPhone + iPad) and the launch screen image.
const IOS = [
  ['iphone', 20, [2, 3]],
  ['iphone', 29, [2, 3]],
  ['iphone', 40, [2, 3]],
  ['iphone', 60, [2, 3]],
  ['ipad', 20, [1, 2]],
  ['ipad', 29, [1, 2]],
  ['ipad', 40, [1, 2]],
  ['ipad', 76, [1, 2]],
  ['ipad', 83.5, [2]],
  ['ios-marketing', 1024, [1]],
];
const iconDir = join(xcassets, 'AppIcon.appiconset');
const images = [];
for (const [idiom, pt, scales] of IOS) {
  for (const scale of scales) {
    const px = Math.round(pt * scale);
    const filename = `icon-${px}.png`;
    await render(square, px, join(iconDir, filename), { opaque: true });
    images.push({ filename, idiom, scale: `${scale}x`, size: `${pt}x${pt}` });
  }
}
writeFileSync(join(iconDir, 'Contents.json'), JSON.stringify({ images, info: { author: 'xcode', version: 1 } }, null, 2) + '\n');

const launchDir = join(xcassets, 'LaunchIcon.imageset');
for (const scale of [1, 2, 3]) await render(launch, 120 * scale, join(launchDir, `launch-icon@${scale}x.png`));
writeFileSync(
  join(launchDir, 'Contents.json'),
  JSON.stringify(
    {
      images: [1, 2, 3].map((s) => ({ filename: `launch-icon@${s}x.png`, idiom: 'universal', scale: `${s}x` })),
      info: { author: 'xcode', version: 1 },
    },
    null,
    2,
  ) + '\n',
);
const color = (hex) => ({
  'color-space': 'srgb',
  components: { alpha: '1.000', red: `0x${hex.slice(1, 3)}`, green: `0x${hex.slice(3, 5)}`, blue: `0x${hex.slice(5, 7)}` },
});
mkdirSync(join(xcassets, 'LaunchBackground.colorset'), { recursive: true });
writeFileSync(
  join(xcassets, 'LaunchBackground.colorset/Contents.json'),
  JSON.stringify(
    {
      colors: [
        { idiom: 'universal', color: color(BG_LIGHT) },
        { idiom: 'universal', appearances: [{ appearance: 'luminosity', value: 'dark' }], color: color(BG_DARK) },
      ],
      info: { author: 'xcode', version: 1 },
    },
    null,
    2,
  ) + '\n',
);

// Coats of arms for 28 pt (2x and 3x), keyed by state code in src/data/states.ts.
const STATES = {
  BW: 'Baden-Württemberg',
  BY: 'Bayern',
  BE: 'Berlin',
  BB: 'Brandenburg',
  HB: 'Bremen',
  HH: 'Hamburg',
  HE: 'Hessen',
  MV: 'Mecklenburg-Vorpommern',
  NI: 'Niedersachsen',
  NW: 'Nordrhein-Westfalen',
  RP: 'Rheinland-Pfalz',
  SL: 'Saarland',
  SN: 'Sachsen',
  ST: 'Sachsen-Anhalt',
  SH: 'Schleswig-Holstein',
  TH: 'Thüringen',
};
const statesDir = join(publicDir, 'states');
const available = new Set(readdirSync(statesDir));
const armsDir = join(appRoot, 'assets/states');
const lines = [];
for (const [code, name] of Object.entries(STATES)) {
  if (!available.has(`${name}.svg`)) throw new Error(`missing coat of arms: ${name}.svg`);
  const source = readFileSync(join(statesDir, `${name}.svg`), 'utf8');
  // Metro picks @2x/@3x by density; ASCII file names keep the bundle portable.
  for (const scale of [2, 3]) await render(contain(source), 28 * scale, join(armsDir, `${code.toLowerCase()}@${scale}x.png`));
  lines.push(`  ${code}: require('../../assets/states/${code.toLowerCase()}.png'),`);
}
writeFileSync(
  join(appRoot, 'src/data/states.ts'),
  `// Generated by scripts/gen-icons.mjs. Do not edit.
/* eslint-disable */
import type { ImageSourcePropType } from 'react-native';

/** Coats of arms of the federal states (apps/web/public/states), keyed by code from STATES in @lid/shared. */
export const STATE_ARMS: Record<string, ImageSourcePropType> = {
${lines.join('\n')}
};
`,
);

/** Wraps an SVG so it is scaled to fit a square without distortion (like <img width=28 height=28>). */
function contain(source) {
  return svg(`<image href="data:image/svg+xml;base64,${Buffer.from(source).toString('base64')}" width="100" height="100" preserveAspectRatio="xMidYMid meet"/>`, '0 0 100 100');
}

await browser.close();
console.log(`gen-icons: android + ios icons, launch image, ${lines.length} coats of arms`);

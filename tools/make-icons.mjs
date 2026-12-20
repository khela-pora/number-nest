// Draws the Number Nest app icons (the bird in its nest) as PNGs in icons/.
// Run: node tools/make-icons.mjs   (uses your installed Chrome)
import { chromium } from 'playwright-core';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
const out = path.join(path.dirname(fileURLToPath(import.meta.url)), '..', 'icons');
const BIRD = `<svg viewBox="0 0 130 110" xmlns="http://www.w3.org/2000/svg"><circle cx="64" cy="50" r="32" fill="#ff5a5f"/><path d="M60 20q-6-12 6-16q-2 8 2 16z" fill="#ff5a5f"/><circle cx="75" cy="42" r="9" fill="#fff"/><circle cx="78" cy="43" r="4.5" fill="#18213d"/><path d="M94 47l18 6-18 7z" fill="#ffc93c"/><path d="M44 56q-18 4-10 20q16-4 22-14z" fill="#d93f45"/><ellipse cx="64" cy="86" rx="56" ry="20" fill="#b07a40"/><path d="M12 80q52 26 104 0M16 90q48 20 96 0M30 72l10 22M50 76l6 22M78 76l-6 22M98 72l-10 22" stroke="#7a4b1f" stroke-width="4" fill="none" stroke-linecap="round"/></svg>`;
// name, size, how much of the square the bird fills, rounded corners
const ICONS = [
  ['icon-192.png', 192, .78, true],
  ['icon-512.png', 512, .78, true],
  ['icon-maskable-512.png', 512, .62, false], // Android crops these into circles/squircles: keep the bird in the middle
  ['apple-touch-icon.png', 180, .74, false],   // iOS rounds the corners itself
  ['favicon-64.png', 64, .9, true],
];
const browser = await chromium.launch({ channel: 'chrome' });
const page = await browser.newPage();
for (const [name, size, fill, round] of ICONS) {
  await page.setViewportSize({ width: size, height: size });
  await page.setContent(`<html><body style="margin:0;background:transparent"><div style="width:${size}px;height:${size}px;display:grid;place-items:center;background:#8fd4ff;border-radius:${round ? size * .22 : 0}px"><div style="width:${size * fill}px">${BIRD.replace('<svg', '<svg style="width:100%;height:auto;display:block"')}</div></div></body></html>`);
  await page.screenshot({ path: path.join(out, name), omitBackground: true });
  console.log('made', name);
}
await browser.close();

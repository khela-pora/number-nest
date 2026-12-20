// Checks the live GitHub Pages site: it loads, can be installed on a phone, and works offline.
// Run after each deploy:  npm run test:live   (or pass another URL: node tests/check-live.mjs https://...)
import { chromium } from 'playwright-core';

const URL_ = process.argv[2] || 'https://khela-pora.github.io/number-nest/';
let failed = 0;
const ok = (c, msg) => { console.log(`  ${c ? '✓' : '✗'} ${msg}`); if (!c) failed++; };

const browser = await chromium.launch({ channel: 'chrome' });
const context = await browser.newContext({ viewport: { width: 390, height: 800 }, isMobile: true, hasTouch: true });
const page = await context.newPage();
const errors = [];
page.on('pageerror', e => errors.push(e.message));

const res = await page.goto(URL_, { waitUntil: 'networkidle' });
ok(res && res.ok(), `page loads (${res && res.status()})`);
ok(await page.locator('.gc[data-game]').count() === 10, 'home shows 10 games');

const manifest = await page.evaluate(async () => {
  const href = document.querySelector('link[rel=manifest]')?.href; if (!href) return null;
  const m = await (await fetch(href)).json();
  const icons = await Promise.all(m.icons.map(async i => (await fetch(new URL(i.src, href))).ok));
  return { name: m.name, display: m.display, icons };
});
ok(manifest && manifest.name === 'Number Nest' && manifest.display === 'standalone', 'manifest is found and says standalone');
ok(manifest && manifest.icons.every(Boolean), 'all manifest icons load');
ok(await page.evaluate(async () => (await fetch(document.querySelector('link[rel=apple-touch-icon]').href)).ok), 'iPhone home-screen icon loads');

const sw = await page.evaluate(async () => {
  const reg = await Promise.race([navigator.serviceWorker.ready, new Promise(r => setTimeout(() => r(null), 10000))]);
  return reg ? reg.active?.state : null;
});
ok(sw === 'activated', `offline helper is running (${sw})`);

// Offline: reload with the network cut off.
await page.reload({ waitUntil: 'networkidle' }); // make sure this page is controlled and cached
await context.setOffline(true);
let offlineOk = false;
try { await page.reload({ waitUntil: 'load' }); offlineOk = await page.locator('.gc[data-game]').count() === 10; } catch (e) {}
ok(offlineOk, 'works offline after the first visit');
if (offlineOk) {
  await page.locator('[data-game="missing"]').click();
  ok(await page.locator('#chs .ch').count() >= 2, 'a game starts offline');
}
await context.setOffline(false);
ok(errors.length === 0, `no script errors${errors.length ? ': ' + errors.join(' | ') : ''}`);

await browser.close();
console.log(failed ? `\n${failed} check(s) failed for ${URL_}` : `\nAll live checks passed for ${URL_}`);
process.exit(failed ? 1 : 0);

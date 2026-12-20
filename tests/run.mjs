// Number Nest end-to-end tests.
// Plays every game at every level, on a laptop-sized and a phone-sized screen, in your installed Chrome.
// Checks: no script errors, the right answer is always offered and is mathematically correct,
// wrong answers show a hint, rounds finish, nothing overflows sideways on a phone, and the
// home and grown-ups pages work. Saves screenshots to tests/screenshots/.
// Run:  npm test            (headless)
//       npm run test:headed (watch it play)
import { chromium } from 'playwright-core';
import { fileURLToPath, pathToFileURL } from 'node:url';
import path from 'node:path';
import fs from 'node:fs';

const here = path.dirname(fileURLToPath(import.meta.url));
const URL_ = pathToFileURL(path.join(here, '..', 'index.html')).href;
const SHOTS = path.join(here, 'screenshots');
fs.mkdirSync(SHOTS, { recursive: true });
const headed = process.argv.includes('--headed');
const only = process.argv.find(a => a.startsWith('--game='))?.slice(7);

const VIEWPORTS = [
  { name: 'laptop', viewport: { width: 1280, height: 800 } },
  { name: 'phone', viewport: { width: 360, height: 740 }, isMobile: true, hasTouch: true, deviceScaleFactor: 2 },
];
const GAMES = ['partners', 'balloon', 'monster', 'frog', 'more', 'house', 'balance', 'shop', 'missing', 'story'];

let failures = 0, checks = 0;
const fail = (ctx, msg) => { failures++; console.log(`  ✗ [${ctx}] ${msg}`); };
const ok = (cond, ctx, msg) => { checks++; if (!cond) fail(ctx, msg); return cond; };

// ---- helpers that run inside the page ----
const evalExpr = s => { // "7 + 3" or "9 − 4"
  const m = s.trim().match(/^(\d+)\s*([+−])\s*(\d+)$/); if (!m) return NaN;
  return m[2] === '+' ? +m[1] + +m[3] : +m[1] - +m[3];
};

async function stageProblems(page, ctx) {
  const t = await page.locator('#stage').innerText();
  ok(!/NaN|undefined|null|\[object/.test(t), ctx, `bad text on stage: ${t.slice(0, 120)}`);
  ok(!/(^|\s)-\d/.test(t), ctx, `negative number on stage: ${t.slice(0, 120)}`);
  if (ctx.includes('phone')) {
    const [sw, iw] = await page.evaluate(() => [document.documentElement.scrollWidth, innerWidth]);
    ok(sw <= iw + 1, ctx, `page scrolls sideways on phone (${sw} > ${iw})`);
  }
}

async function boldNums(page, sel) {
  return (await page.locator(`${sel} b`).allInnerTexts()).map(Number).filter(n => !isNaN(n));
}

// Works out the expected answer for multiple-choice games from what is on screen.
async function expected(page, game) {
  if (game === 'missing') {
    const eq = (await page.locator('.eq').innerText()).replace(/\s+/g, ' ').trim(); // "4 + ? = 9"
    const m = eq.match(/^(\?|\d+) ([+−]) (\?|\d+) = (\d+)$/);
    const [, x, op, y, z] = m;
    if (op === '+') return x === '?' ? +z - +y : +z - +x;
    return x === '?' ? +z + +y : +x - +z;
  }
  if (game === 'monster') { const [a, b] = await boldNums(page, '#mq'); return a - b; }
  if (game === 'more') { const c = (await page.locator('.cnt').allInnerTexts()).map(Number); return Math.abs(c[0] - c[1]); }
  if (game === 'balance') return evalExpr(await page.locator('.pan.l .bowl').innerText());
  if (game === 'shop') {
    const q = await page.locator('.stage .q').innerText(); const n = await boldNums(page, '.stage .q');
    if (/gives you/.test(q)) return n[0] + n[1];
    if (/need/.test(q)) return n[1] - n[0];
    if (/earn/.test(q)) return n[0] - n[1] + n[2];
    if (n.length === 3) return n[0] - n[1] - n[2];
    return n[0] - n[1];
  }
  if (game === 'story') {
    return page.evaluate(() => {
      const steps = [...document.querySelectorAll('#book .stp')];
      let total = +steps[0].querySelector('b').textContent;
      for (const s of steps.slice(1)) {
        const b = s.querySelector('b'), em = s.querySelector('.pics em');
        if (!b || !em) continue; // the final question line
        total += (em.textContent === '+' ? 1 : -1) * +b.textContent;
      }
      return total;
    });
  }
}

async function setup(page, game, level) {
  await page.goto(URL_);
  await page.evaluate(({ game, level }) => {
    localStorage.setItem('numberNest.v1', JSON.stringify({ stars: 0, lvl: { [game]: level }, missed: {}, speak: false, sound: false, name: 'Tester' }));
  }, { game, level });
  await page.goto(URL_);
  await page.locator(`[data-game="${game}"]`).click();
}

async function tick(page, ms) { await page.clock.runFor(ms); }

// ---- per-game players ----
async function playChoiceGame(page, game, ctx) {
  for (let q = 0; q < 10; q++) {
    await tick(page, 12000); // let animations / story reveal finish and choices appear
    if (await page.locator('.end').count()) return;
    await stageProblems(page, ctx);
    const exp = await expected(page, game);
    const btns = page.locator('#chs .ch');
    const vals = (await btns.evaluateAll(bs => bs.map(b => +b.dataset.v)));
    if (!ok(vals.length >= 2, ctx, `no answer buttons (q${q + 1})`)) return;
    ok(vals.includes(exp), ctx, `expected answer ${exp} not offered; choices ${vals} (q${q + 1})`);
    ok(new Set(vals).size === vals.length, ctx, `duplicate choices ${vals}`);
    if (q === 0) { // try one wrong answer first to exercise the hint
      const wi = vals.findIndex(v => v !== exp);
      await btns.nth(wi).click();
      await tick(page, 300);
      ok((await page.locator('#fb').innerText()).trim().length > 0, ctx, 'no hint after wrong answer');
      await page.waitForTimeout(700); // let CSS fades finish (they run on real time)
      if (ctx.includes('L1')) await page.screenshot({ path: path.join(SHOTS, `${ctx.replace(/[^\w]+/g, '_')}_hint.png`), fullPage: true });
      await tick(page, 2000);
    }
    const ri = vals.indexOf(exp);
    if (ri < 0) return;
    await btns.nth(ri).click();
    await tick(page, 400);
    ok(await btns.nth(ri).evaluate(b => b.classList.contains('right')), ctx, `answer ${exp} was not accepted as right`);
  }
}

async function playFrog(page, ctx) {
  for (let q = 0; q < 10; q++) {
    await tick(page, 2000);
    if (await page.locator('.end').count()) return;
    await stageProblems(page, ctx);
    const [a, b] = await boldNums(page, '.stage .q');
    const exp = a - b;
    ok(exp >= 0, ctx, `frog lands below zero (${a} − ${b})`);
    if (q === 0) {
      const wrong = page.locator(`.pad:not([data-v="${exp}"])`).first();
      await wrong.click(); await tick(page, 300);
      ok((await page.locator('#fb').innerText()).length > 0, ctx, 'no hint after wrong pad');
      await tick(page, 10000);
    }
    const pad = page.locator(`.pad[data-v="${exp}"]`);
    if (!ok(await pad.count() === 1, ctx, `pad ${exp} not on the line`)) return;
    await pad.click();
    await tick(page, 12000);
  }
}

async function playHouse(page, ctx) {
  for (let q = 0; q < 5; q++) {
    await tick(page, 2000);
    if (await page.locator('.end').count()) return;
    await stageProblems(page, ctx);
    const [c, a, b] = (await page.locator('.rt').allInnerTexts()).map(Number);
    ok(a + b === c, ctx, `roof numbers don't make a family: ${a}, ${b}, ${c}`);
    const want = [[a, b, c], [b, a, c], [c, a, b], [c, b, a]];
    const fill = async (w, triple) => {
      for (let k = 0; k < 3; k++) {
        const slot = page.locator(`.slot[data-w="${w}"][data-k="${k}"]`);
        if (await slot.isDisabled()) continue;
        await slot.click();
        await page.locator(`.rt[data-v="${triple[k]}"]`).first().click();
      }
    };
    // L1 prefills the first box: window 0 starts with a, 1 with b, 2 and 3 with c.
    await fill(0, want[0]);
    if (q === 0) { // a wrong window must be refused: a repeat of window 0 (L2+), or b + b = c (L1, first box prefilled)
      const l1 = ctx.includes('L1');
      await fill(1, l1 ? [b, b, c] : want[0]);
      await tick(page, 300);
      const t = await page.locator('#fb').innerText();
      ok(l1 ? /each roof/.test(t) : /already/.test(t), ctx, `wrong window not refused properly: "${t}"`);
      ok(!(await page.locator('.win[data-w="1"]').evaluate(e => e.classList.contains('ok'))), ctx, 'wrong window was accepted');
      await tick(page, 1500);
    }
    for (let w = 0; w < 4; w++) if (!(await page.locator(`.win[data-w="${w}"]`).evaluate(e => e.classList.contains('ok')))) await fill(w, want[w]);
    await tick(page, 300);
    ok(await page.locator('.win.ok').count() === 4, ctx, 'house not completed with all 4 facts');
    await tick(page, 2000);
  }
}

async function playPartners(page, ctx) {
  await tick(page, 500);
  await stageProblems(page, ctx);
  const target = +(await page.locator('.stage .q b').innerText());
  const vals = await page.locator('.card .fc').evaluateAll(fs => fs.map(f => +f.firstChild.textContent));
  ok(vals.length % 2 === 0 && vals.length >= 8, ctx, `odd number of cards ${vals.length}`);
  const left = vals.map((v, i) => i);
  // first, one mismatch if possible
  const mi = left.find(i => left.some(j => j !== i && vals[i] + vals[j] !== target));
  const mj = left.find(j => j !== mi && vals[mi] + vals[j] !== target);
  if (mj !== undefined) { await page.locator(`.card[data-i="${mi}"]`).click(); await page.locator(`.card[data-i="${mj}"]`).click(); await tick(page, 1500); }
  const used = new Set();
  for (const i of left) {
    if (used.has(i)) continue;
    const j = left.find(j => j !== i && !used.has(j) && vals[i] + vals[j] === target);
    if (!ok(j !== undefined, ctx, `card ${vals[i]} has no partner to ${target}`)) return;
    used.add(i); used.add(j);
    await page.locator(`.card[data-i="${i}"]`).click();
    await page.locator(`.card[data-i="${j}"]`).click();
    await tick(page, 200);
  }
  await tick(page, 2000);
}

async function playBalloon(page, ctx) {
  const target = +(await page.locator('.tgt').innerText());
  let wrongTried = false;
  for (let t = 0; t < 120 && !(await page.locator('.end').count()); t++) {
    await tick(page, 1400);
    const bals = await page.locator('.bal:not(.pop):not(.no)').evaluateAll(bs => bs.map(b => ({ e: b.dataset.e, v: +b.dataset.v, text: b.textContent })));
    for (const [i, b] of bals.entries()) {
      ok(evalExpr(b.e) === b.v, ctx, `balloon "${b.e}" says it equals ${b.v}`);
      ok(evalExpr(b.e) >= 0, ctx, `balloon has negative value "${b.e}"`);
    }
    const hit = bals.findIndex(b => b.v === target), miss = bals.findIndex(b => b.v !== target);
    if (!wrongTried && miss >= 0) { wrongTried = true; await page.locator('.bal:not(.pop):not(.no)').nth(miss).evaluate(b => b.click()); }
    else if (hit >= 0) await page.locator('.bal:not(.pop):not(.no)').filter({ hasText: bals[hit].e }).first().evaluate(b => b.click());
    if (t === 3) await stageProblems(page, ctx);
  }
}

// ---- pages ----
async function testHomeAndGrownups(page, ctx) {
  await page.goto(URL_);
  await page.evaluate(() => localStorage.clear());
  await page.goto(URL_);
  await tick(page, 200);
  ok(await page.locator('.gc[data-game]').count() === 10, ctx, 'home should show 10 games');
  await stageProblemsHome(page, ctx);
  await page.screenshot({ path: path.join(SHOTS, `${ctx}_home.png`), fullPage: true });
  await page.locator('[data-act="grown"]').click();
  await page.locator('#nm').fill('Sam');
  await page.locator('[data-act="setlv"][data-g="story"][data-n="3"]').click();
  await page.goto(URL_);
  ok((await page.locator('.hero .sub').innerText()).includes('Sam'), ctx, 'name not remembered');
  ok((await page.locator('[data-game="story"] .lv').innerText()).includes('3'), ctx, 'manual level not remembered');
  await page.locator('[data-act="grown"]').click();
  await page.screenshot({ path: path.join(SHOTS, `${ctx}_grownups.png`), fullPage: true });
  await page.locator('[data-act="reset"]').click();
  await page.locator('[data-act="reset2"]').click();
  const saved = await page.evaluate(() => JSON.parse(localStorage.getItem('numberNest.v1')));
  ok(saved.stars === 0 && Object.keys(saved.lvl).length === 0 && saved.name === 'Sam', ctx, 'reset should clear progress but keep name');
}
async function stageProblemsHome(page, ctx) {
  if (ctx.includes('phone')) {
    const [sw, iw] = await page.evaluate(() => [document.documentElement.scrollWidth, innerWidth]);
    ok(sw <= iw + 1, ctx, `home scrolls sideways on phone (${sw} > ${iw})`);
  }
}

// ---- main ----
const browser = await chromium.launch({ channel: 'chrome', headless: !headed });
for (const vp of VIEWPORTS) {
  const { name, ...opts } = vp;
  const context = await browser.newContext(opts);
  const page = await context.newPage();
  const errors = [];
  page.on('pageerror', e => errors.push(e.message));
  page.on('console', m => { if (m.type() === 'error' && !/fonts\.g/.test(m.text())) errors.push(m.text()); });
  await page.clock.install();

  console.log(`\n== ${name} ==`);
  if (!only) await testHomeAndGrownups(page, name);
  for (const game of GAMES.filter(g => !only || g === only)) {
    for (const level of [1, 2, 3]) {
      const ctx = `${name} ${game} L${level}`;
      const before = failures;
      await setup(page, game, level);
      await tick(page, 300); await page.waitForTimeout(700);
      await page.screenshot({ path: path.join(SHOTS, `${name}_${game}_L${level}.png`), fullPage: true });
      if (game === 'partners') await playPartners(page, ctx);
      else if (game === 'balloon') await playBalloon(page, ctx);
      else if (game === 'frog') await playFrog(page, ctx);
      else if (game === 'house') await playHouse(page, ctx);
      else await playChoiceGame(page, game, ctx);
      await tick(page, 3000);
      ok(await page.locator('.end').count() === 1, ctx, 'round did not reach the "Great job" screen');
      const stars = await page.evaluate(() => JSON.parse(localStorage.getItem('numberNest.v1')).stars);
      ok(stars > 0, ctx, 'no stars earned');
      if (failures === before) console.log(`  ✓ ${ctx}  (${stars} stars)`);
    }
  }
  ok(errors.length === 0, name, `script errors:\n    ${[...new Set(errors)].join('\n    ')}`);
  await context.close();
}
await browser.close();
console.log(`\n${checks} checks, ${failures} failed. Screenshots in tests/screenshots/`);
process.exit(failures ? 1 : 0);

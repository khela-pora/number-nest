# Number Nest

A math practice web app for a first grader. She uses it on a laptop and on phones. Right now it covers addition, subtraction, mixed problems and multi-step story problems. **Multiplication and division come next.**

**Status (2026-12-20):** live, and she is playing it daily. Next features will come from her progress and feedback. Ask the parent what they've seen; the grown-ups page "Tricky facts" list is a good source.

## First job next session: split into separate files

The parent asked to do this **before any other change**.
- **New layout:** `index.html` (markup only), `css/styles.css`, and `js/app.js` (plain script, no bundler, no build step). Optionally split `js/` further by game, e.g. `js/games/*.js`.
- **Watch out:** `sw.js` only does network-first for page navigations. Everything else is cache-first, so split-out CSS/JS would stay stale on her phone after updates. When splitting:
  - make `sw.js` network-first (with cache fallback) for same-origin `.css`/`.js`, and
  - add the new files to `CORE`, and
  - bump `VERSION`.
- **Update the tests:** `tests/run.mjs` extracts nothing from the HTML, so it should keep working. Re-run `npm test` and `npm run test:live` after deploying.
- **Claude artifact copy:** if it's kept, republish with `publish_files` listing every file, not just `index.html`.

## Where it lives

- **Main home: GitHub Pages.** https://khela-pora.github.io/number-nest/
  - Repo: https://github.com/khela-pora/number-nest (public, branch `main`, served from the root).
  - This is the address installed on her phone with Add to Home Screen.
  - **To deploy:** run `npm test`, commit, `git push`, wait about a minute for Pages, then run `npm run test:live`.
- **GitHub account rules:**
  - Repos belong in the **khela-pora** org, pushed as **m-nasif** (personal).
  - **Never use the work account nasif-enosis.**
  - Before any `gh` action that creates or pushes, run `gh api user --jq .login` and check it prints `m-nasif`. The CLI label once said m-nasif while the token was really nasif-enosis.
  - This repo's local git config uses the m-nasif no-reply email. The global git email is a work address, so don't commit with it here.

- **Source:** `index.html` in this folder. It is currently one self-contained file (HTML, CSS and JS, no build step); see "First job next session". It loads only the "Baloo 2" font from Google Fonts.
- **Second copy (optional, currently behind):** a Claude artifact (good on the laptop; it can't go on a phone home screen). It does not have the phone-app files. Updating it is optional; GitHub Pages is what she uses. at https://claude.ai/artifact/1RZF4thcGLPUkyDCZWQtWo (slug `036db87c-7187-451f-98e9-5ad277ead214`). It is private to the owner.
  - After editing, republish with the claude-artifacts `publish_files` tool. Pass the slug and the current version (get it from `get_artifact`). Map `index.html` to `as: "index.html"`.
  - Never create a new artifact for updates, or the link the child uses will change.
- **Before deploying anywhere, run `npm test`** (first time: `npm install`).

## Phone app (PWA)

- **`manifest.webmanifest` and `icons/`** give the app its name, the bird icon, and a full-screen launch.
  - `tools/make-icons.mjs` redraws the icons.
- **`sw.js`** is the offline helper:
  - It tries the network first for the page and falls back to the saved copy.
  - Icons and fonts are cache-first.
  - **Bump `VERSION` in sw.js** when icons or the manifest change.
- **Registration:** `index.html` registers `sw.js` only on https and outside the claude.ai frame (where `window.claude.hot` is absent).
- **Saved progress is separate per web address and per device.**

## Testing

- **What `tests/run.mjs` does:**
  - Uses `playwright-core` with the **installed Chrome** (`channel: 'chrome'`), so no browser download is needed.
  - Plays every game at levels 1, 2 and 3, on a laptop screen (1280×800) and a phone screen (360×740, touch).
  - Uses Playwright's fake clock (`page.clock.runFor`) so timed animations don't slow the tests down. CSS transitions still run on real time, which is why there are a few `waitForTimeout` calls before screenshots.
- **What it checks:**
  - No script errors.
  - The expected answer is offered and is accepted. The expected answer is worked out independently from what's on screen: equations, bold numbers, tower counts, balance pans, and story steps with their +/− signs.
  - No duplicate choices, and no NaN, undefined or negative numbers.
  - A wrong answer shows a hint.
  - Fact Family House refuses a repeated or wrong window.
  - Every balloon's sum is correct.
  - Every round reaches the "Great job" screen and earns stars.
  - Nothing scrolls sideways on a phone.
  - On the home and grown-ups pages: the name and manual levels are remembered, and reset keeps the name.
- **`tests/check-live.mjs`** (`npm run test:live`) checks the deployed site: it loads, the manifest and icons load, the offline helper runs, and it reloads and starts a game offline.
- **Commands:**
  - `npm test` runs headless.
  - `npm run test:headed` lets you watch it play.
  - `node tests/run.mjs --game=story` runs one game only.
- **Screenshots** go to `tests/screenshots/` and are overwritten on each run. Look at the phone ones after layout changes: the automated checks can't see clipping or ugly wrapping.
- **When adding a game:**
  - Add its id to `GAMES` in `run.mjs`.
  - Multiple-choice games just need an `expected()` case. Others need a `playXxx()` function.

## Design decisions (already agreed, don't re-ask)

- **Audience:** about 6–7 years old, may not read fluently. So:
  - Questions are read aloud with `speechSynthesis`.
  - Buttons are big (at least 44px, answer buttons 84px).
  - There are no countdown timers.
  - Feedback is gentle.
- **Wrong answer:** show a hint (dots in ten-frames, through `hint()`/`dots()`), never just ✗. The child then retries.
- **Adaptive levels per game (1–3):**
  - 3 right on the first try in a row moves up a level. 2 misses moves down.
  - Level 1 is numbers to 10 with pictures. Level 2 adds harder question types. Level 3 is numbers to 20.
- **Rewards:** 1 star for each answer right on the first try. Every 10 stars unlocks a sticker (30 in the `STICK` array).
- **Grown-ups page:**
  - Settings: child's name, read-aloud, sound.
  - Manual level setters.
  - "Tricky facts": every first-try miss is saved in `S.missed` under a key like `"8 + 5"` or `"9 − 3 + 4"`.
  - Reset progress, with an in-page confirm.
- **Saving:** progress is kept in `localStorage` under the key **`numberNest.v1`**, one per device. Keep this key and its shape (`stars`, `lvl`, `missed`, `speak`, `sound`, `name`) so saved progress still loads. Only add new fields; never rename or remove them.
- **Minus sign:** use the Unicode minus `−` in all displayed facts. `spoken()` turns `−`, `+`, `=` and a lone `?` into words for speech.
- **Look:** sky blue background, white cards, coral, sun-yellow, teal and violet accents. Emoji are used as game sprites. Light and dark themes come from `light-dark()`.
- **Artifact sandbox limits:** no `alert`/`confirm`, no downloads, and no remote images. Inline SVG and emoji are fine.

## Code map (inside the single `<script>` block)

- **Helpers:**
  - `rnd`, `pick`, `shuf`, `esc`
  - `say(text)` for speech, `tone()` / `sndOK` / `sndNo` / `sndPop` / `sndWin` for sounds
  - `toast()`, `fb(html, cls)` for the feedback area, `prog()` for the progress dots
- **Round flow:**
  - `startGame(id)` builds the game shell, then calls `nextQ()`.
  - `nextQ()` calls `G.make(stage)` once per question.
  - Correct answer: call `good()`. It awards a star, changes the level if due, and moves on after 1.5s.
  - Wrong answer: call `bad(fact)`. It logs the miss and lowers the level if due. Then show a hint.
  - `endRound()` shows confetti, the stars earned, and "Play again".
- **`choices(el, answer, list, fact, onRight?, onWrong?)`:** the standard multiple-choice buttons. `numOpts(ans, max)` makes the distractors.
- **`fact`:** either `{a, op, b}`, or `{key, steps:[[x,op,y],...]}` for multi-step problems. For multi-step, the hint shows the first step worked out.
- **Board games** (`board: true`, such as Partners and Balloon Pop) run their own flow. They set `R.n`, bump `R.cnt` and call `prog()`, call `star()` themselves, and call `endRound()`.
  - Use `later(fn, ms)` for timeouts and set `R.cleanup` for intervals, so leaving the game stops them.
- **`GAMES` array:** `{id, g: group, name, blurb, art: emoji, make, n?: questions per round (default 8), board?}`.
  - **Groups** (`GROUPS`): `add`, `sub`, `mix`, `story`.
  - **To add a game:** write `mkXxx(st)` and add an entry to `GAMES`. Add a new group to `GROUPS` if needed. The home page, levels and grown-ups page pick it up automatically.
- **Live reload:** the claude.hot snapshot keeps `{view, game}` so a republish reopens the same screen.

## Games so far

| Group | Game | What it teaches |
|---|---|---|
| add | Partners of 10 (memory match) | Pairs that make 10. Level 1 has 4 pairs with dot cards. Level 3 is partners of 20. |
| add | Balloon Pop | Pop expressions equal to a target. Ops get mixed at higher levels. |
| sub | Hungry Monster | Take-away with cookies. A napkin hides the plate from level 2. |
| sub | Froggy Hops Back | Subtraction on a number line. A wrong answer replays the hops with counting. |
| sub | Who Has More? | Comparing / difference ("how many more / fewer"). |
| mix | Fact Family House | Fill 2 addition and 2 subtraction windows from 3 roof numbers. |
| mix | Balance Scale | Meaning of "=". The beam tilts toward the heavier side. Level 3 matches expressions. |
| mix | Toy Shop | Money word problems: change, "need more", gifts, two-item and buy-then-earn. |
| mix | Missing Number | `a + ? = c`, `? − b = a`, and so on. |
| story | Story Time | Multi-step word problems. 14 themed templates in `STORIES` (birds, bus, pirate, aliens, dragons, penguins, elevator and more). 2 steps at levels 1–2, 3 steps at level 3. |

To add a story, add one object to `STORIES`:

```js
{e: emoji, start: '... {n} ...', add: ['...{n}...', ...], sub: ['...{n}...', ...], q: 'How many ... now?'}
```

## Ideas backlog (discussed, not built yet)

- **Multiplication:**
  - "Equal Groups" (baskets of apples)
  - Arrays (rows of cookies on a tray)
  - Skip-count hops on the number line
- **Division:** "Fair Share" (deal candies to friends).
- These two already have placeholder "Coming later" cards in `home()`. Swap them for real `GAMES` entries in a new group.
- **Other ideas from the first brainstorm:**
  - Ten-Frame Flash (quick look, then say how many)
  - Doubles Mirror (ladybug spots)
  - Treasure-map progress path
  - Optional "beat your best" timed mode, for later only
- **Tested 2026-12-20** with the automated suite (all checks pass). These fixes were made after looking at the screenshots:
  - The Fact Family House roof was clipping its number tiles.
  - The shop price tags were wrapping.
  - On phones, the monster's cookies now fly up into its mouth.
  - Balloons start already in the sky and stay inside it.
- **Not yet done:** a hands-on try by the child on a real phone, and checking that read-aloud sounds right.

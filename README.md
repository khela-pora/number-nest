# Number Nest

Math games for young kids: adding, taking away, mixed facts and multi-step story problems.
Questions are read aloud, levels adjust by themselves, and stars unlock stickers.

Play it at the GitHub Pages address of this repository. On a phone, use the browser's
**Add to Home Screen** to install it as an app. It works offline after the first visit.

Everything runs in the browser. Progress is saved only on the device that plays.

## Development

- `index.html` is the whole app (no build step).
- `npm install` once, then `npm test` plays every game at every level on laptop- and phone-sized screens in your installed Chrome.
- `node tools/make-icons.mjs` redraws the app icons.

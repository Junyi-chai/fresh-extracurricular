# Fresh Extracurricular

Clubs and activities for [Fresh](https://gisfresh.me), served by GitHub Pages at https://junyi-chai.github.io/fresh-extracurricular/.
It has its own repo so it gets its own 1 GB GitHub Pages budget as more clubs are added.

- `index.html`, `extra.css`, `extra.js`: the hub (light green, calm; canvas animations, no video files)
- `chess/`: Capture (v1.1.2), the chess club's learning site: one self-contained `index.html`
- `five-in-a-row/`: Five in a Row (五子棋) mode hub. Play the computer at `computer/`, share a board in `friend/`, or solve six positions in `puzzles/`.

Run this command after changing the Five in a Row JavaScript modules to rebuild the direct HTML preview bundle.

```sh
npx --yes esbuild@0.25.12 five-in-a-row/app.mjs --bundle --format=iife --target=es2020 --banner:js='/* Generated from app.mjs for file previews. See README.md. */' --outfile=five-in-a-row/app.local.js
```

Adding a club: make a folder (e.g. `debate/`), give its pages the Fresh back button
(`<script src="https://gisfresh.me/fresh-back.js" defer></script>` or the Fresh header bar), and add a card to `index.html`.
Keep big media small: MP3 only for audio, and draw animations in code where you can.

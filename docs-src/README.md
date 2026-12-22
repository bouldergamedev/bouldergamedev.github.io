# Homepage

The source of the homepage and its climbing game. The other pages are edited directly in `docs/`. With Node 24 and Bun, run:

```sh
bun install --frozen-lockfile
bun run build --base /
```

Then copy `dist/index.html` and `dist/_astro/` into `docs/`. The Docs page runs the same game from `docs/assets/climb.js`, which is `src/game/climb.ts` bundled for the browser.

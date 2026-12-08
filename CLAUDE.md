# Incipit: working rules for agents

Mobile-first SvelteKit PWA for learning Bach's BWV works by ear. Read the README first.

## Before you finish any change

Run `npm run verify`. It runs the same checks as CI. Run `npm run test:e2e` if you changed
UI or routing. Do not report work as done if one of these fails.

## Hard rules (from the product brief)

- Never write, guess or complete musical notes. Note data comes only from the ingest
  pipeline, which reads licensed source files. If a work has no usable source, skip it and log it.
- Allowed source licenses: public domain, CC0, CC BY, CC BY-SA. Never use MuseData or
  KernScores (CCARH) data.
- No invented facts. Every work records `factSources`. If you cannot source a fact, leave it
  empty and add it to `content/OPEN_QUESTIONS.md`.
- Write descriptions and translations yourself. Never copy a published English translation.
- Generated files in `content/excerpts/` are never edited by hand.
- Ask the owner before you add a dependency, screen, mode or data-model change that is not in
  the brief. Do not push to the remote unless the owner asks.

## Stack facts that differ from older docs

- SvelteKit 3: import from `#lib/...` with the file extension (`#lib/config.ts`), not `$lib`.
  Use `resolve()` and `asset()` from `$app/paths`. `base` was removed.
- SvelteKit options are passed in `vite.config.ts` through `withPwa(kitOptions, pwaOptions)`
  from `@vite-pwa/sveltekit` v2. There is no `svelte.config.js`.
- Scripts in `scripts/` are TypeScript and run directly with `node` (type stripping).
- Local Node may be newer than 24. Then use `npm install --engine-strict=false`. CI uses `.nvmrc`.

## UI conventions

- All visible strings go through `t()` in `src/lib/i18n`. A unit test fails on unused keys
  and on em or en dashes.
- Design tokens live in `src/lib/ui/tokens.css`. Use one accent (`--accent`). Tap targets
  are at least 44 px. The primary action sits in the lower half of the screen.
- Icons: add Phosphor path data to `src/lib/ui/icons.ts`. Do not draw icons by hand.

# Incipit

Incipit helps you learn Bach's works by ear and learn their BWV numbers. Each card plays a
short excerpt. You name the work and its number. Then the card shows the key, period, scoring,
text and meaning of the piece. Cards that you miss come back sooner (spaced repetition).

The app is a mobile-first PWA. It is free, has no accounts, ads or tracking, and works
offline. Your progress stays in your browser (IndexedDB). You can export it to a JSON file.

> Status: milestone M5. Today, the session, the catalog map, the Library (search, filters,
> work pages with per-voice playback and sources), Settings (sound check, session size,
> progress export and import) and Credits are in place. M6 adds content (60 to 80 works).

## Run it

You need Node 24 LTS (see `.nvmrc`) and npm.

```sh
npm install
npm run dev          # http://localhost:5173
```

| Command                   | What it does                                                                          |
| ------------------------- | ------------------------------------------------------------------------------------- |
| `npm run verify`          | Everything CI runs before a deploy (content, lint, types, unit tests, build, budget). |
| `npm run test:unit`       | Unit tests (Vitest).                                                                  |
| `npm run test:e2e`        | Smoke tests on a phone-sized viewport (Playwright).                                   |
| `npm run content`         | Verify source hashes offline, ingest, select excerpts, validate. CI content gate.     |
| `npm run fetch`           | Download missing source files; verify every hash and license.                         |
| `npm run preview:content` | Listen to excerpts and movements with per-voice solo and mute (localhost:4174).       |
| `npm run prototype-diff`  | Compare the prototype's hand-typed themes with the sources.                           |
| `npm run budget`          | Checks the first-load size against the 300 KB budget.                                 |
| `npm run samples`         | Rebuilds `static/samples/` from the CC0 libraries (needs ffmpeg).                     |
| `npm run icons`           | Renders the PWA PNG icons from `static/icons/*.svg`.                                  |

To build for a sub-path the way GitHub Pages serves it:

```sh
BASE_PATH=/incipit npm run build && npm run preview
```

## Deploy

Every push to `main` runs `.github/workflows/deploy.yml`. The workflow validates content,
lints, type-checks, runs unit tests, builds and checks the size budget. Then it deploys to
GitHub Pages with the official Pages actions. If a check fails, the deploy does not occur.

One-time setup: in the repository settings, open **Pages** and set **Source** to
**GitHub Actions**. The site is then served at `https://<user>.github.io/<repo>/`. The
workflow sets `BASE_PATH` from the repository name.

## Add a work

Note data comes only from licensed source files. Nobody types or completes notes.

1. Find the work in the [Mutopia Project](https://www.mutopiaproject.org/) archive and register
   each movement. The script downloads the MIDI, LilyPond and `.rdf` files, records their
   SHA-256, and reads the license, editor and edition from the record. It refuses any license
   other than public domain, CC0, CC BY or CC BY-SA.

   ```sh
   node scripts/add-source.ts BachJS/BWV846/wtk1-prelude1 \
     --work bwv-0846 --movement Prelude --order 1 --instrument harpsichord
   ```

2. Write `content/works/bwv-NNNN.json` from named sources and record each one in
   `factSources`. If no source states a fact, leave it empty and add a line such as
   ``- `bwv-0846` **year**: reason`` to `content/OPEN_QUESTIONS.md`.
3. Run `npm run content` and read `content/PIPELINE_REPORT.md`. A work that fails a check is
   excluded and listed there. Never fix it by hand.
4. Commit the source files, `sources.json`, the work file, `content/excerpts/` and the report.
   CI regenerates excerpts and fails if they differ from the committed ones.
   `content/ingested/` is rebuilt on every run and is not committed.

## License

- Code: MIT (see `LICENSE`).
- Excerpt data made from CC BY-SA sources: CC BY-SA. The in-app Credits page names each
  source, editor and license.
- Instrument samples: each set has its own license, recorded in `static/samples/LICENSE.json`.
- Icons: path data from [Phosphor Icons](https://github.com/phosphor-icons/core) (MIT),
  vendored in `src/lib/ui/icons.ts`.

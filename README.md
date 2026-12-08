# Incipit

Incipit helps you learn Bach's works by ear and learn their BWV numbers. Each card plays a
short excerpt. You name the work and its number. Then the card shows the key, period, scoring,
text and meaning of the piece. Cards that you miss come back sooner (spaced repetition).

The app is a mobile-first PWA. It is free, has no accounts, ads or tracking, and works
offline. Your progress stays in your browser (IndexedDB). You can export it to a JSON file.

> Status: milestone M0 (scaffold). The content pipeline, audio and game loop arrive in M1 to M4.

## Run it

You need Node 24 LTS (see `.nvmrc`) and npm.

```sh
npm install
npm run dev          # http://localhost:5173
```

| Command             | What it does                                                                           |
| ------------------- | -------------------------------------------------------------------------------------- |
| `npm run verify`    | Everything CI runs before a deploy (validate, lint, types, unit tests, build, budget). |
| `npm run test:unit` | Unit tests (Vitest).                                                                   |
| `npm run test:e2e`  | Smoke tests on a phone-sized viewport (Playwright).                                    |
| `npm run validate`  | Content validation gate.                                                               |
| `npm run budget`    | Checks the first-load size against the 300 KB budget.                                  |
| `npm run icons`     | Renders the PWA PNG icons from `static/icons/*.svg`.                                   |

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

The content pipeline arrives in M1. The planned steps are:

1. Add the source file (MusicXML, or MIDI made from LilyPond) to
   `content/sources/sources.json` with its URL, license, editor and hash. Only public domain,
   CC0, CC BY and CC BY-SA are allowed.
2. Write `content/works/bwv-NNNN.json` from named sources and record them in `factSources`.
   If you cannot find a source for a fact, leave the fact empty and add it to
   `content/OPEN_QUESTIONS.md`.
3. Run the pipeline (`fetch`, `ingest`, `excerpt`, `validate`). Do not edit generated
   excerpts by hand.

## License

- Code: MIT (see `LICENSE`).
- Excerpt data made from CC BY-SA sources: CC BY-SA. The in-app Credits page names each
  source, editor and license.
- Instrument samples: each set has its own license, recorded in `static/samples/LICENSE.json`.
- Icons: path data from [Phosphor Icons](https://github.com/phosphor-icons/core) (MIT),
  vendored in `src/lib/ui/icons.ts`.

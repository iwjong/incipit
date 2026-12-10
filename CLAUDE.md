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

## Content pipeline (M1)

- `npm run content` = `fetch --offline` (hashes, licenses) → `ingest` → `excerpt` → `validate`.
  CI runs it, then fails if `content/excerpts/` or the report differ from the commit.
- Sources: Mutopia Project LilyPond MIDI, parsed with `@tonejs/midi`. Register a movement with
  `scripts/add-source.ts`; never edit hashes by hand. `content/sources/mutopia/**` is `-text`
  in `.gitattributes` so git keeps the bytes the hashes cover.
- `@tonejs/midi` names a minor key signature by its relative major (D minor arrives as
  `{ key: "F", scale: "minor" }`). Use `midiKeyToName` in `scripts/ingest.ts`.
- LilyPond merges the voices of one staff into one MIDI track. Ingest splits overlapping notes
  into voices by pitch proximity (`splitOverlaps`). It never changes or drops a note.
- Time is in quarter-note beats. Measure 0 is a pickup, read from `\partial` in the `.ly` file.
- Tempo source: `score` (printed mark), `editor` (MIDI-only `\tempo`), or `default`
  (`DEFAULT_TEMPO` in config). The report lists every default.
- `validate.ts` errors fail CI. A work that fails a content rule (notes, key check, excerpts)
  is excluded and listed in `content/PIPELINE_REPORT.md`. Do not tune a check to make a work pass.
- When the only edition is a transposition or an arrangement, the work says so in `editionNote`
  (shown on the work page) and needs the owner's go-ahead: BWV 997, 999 (transposed, with a
  `keyCheckWaiver`), BWV 508, 1031, 1056, 1087 (arranged; no key stated), BWV 1041 (solo part
  only) and BWV 1056R (a reconstruction). Never add one yourself.
- Only the owner can waive the key check for a work: `keyCheckWaiver` in the work file holds the
  reason, and the report then shows "waived" and a warning. Never add one yourself.
- The organ range runs from C1 to C8 for editions that write a 16-foot pedal stop an octave low
  or 4-foot and 2-foot stops above C7; those notes play from the nearest samples shifted up to an
  octave (owner's decision, the only exception in the sample test).
- A work below `EXCERPT.minPerWork` gets filler excerpts from plain bar lines (role `other`),
  under the same length and overlap rules. This is for short pieces with no structural point
  beside the opening.
- Ensembles: a source names its main `instrument` and, in `tracks`, the instrument of each MIDI
  track that differs (`add-source.ts --track "Track name=instrument"`, repeatable). Track names
  differ between movements of one edition: check them in `content/ingested/` after ingest.
- Instruments: harpsichord, organ, piano, violin, viola, cello, flute, oboe, bassoon, trumpet,
  horn, and voice (the organ samples as a stand-in). Continuo lines play on the cello; recorder on
  the flute; oboe d'amore and oboe da caccia on the oboe or viola. A work says so in `editionNote`.
- `node scripts/samples.ts <instrument ...>` builds only the named sets. A set with very uneven
  notes can set `levelLufs` (the horn does). The horn set mixes sustained and muted notes: the
  library has no sustained horn notes between C4 and D5. New instruments have no glyph: `Icon`
  shows Phosphor's music-notes for them.
- A source may name any instrument the edition allows: BWV 878 plays on the piano because its
  edition goes one key past the harpsichord range at both ends.

## Excerpts (M2)

- `scripts/excerpt.ts` is deterministic. Weights and thresholds live in `EXCERPT`,
  `EXCERPT_WEIGHTS` and `ROLE_WEIGHT` in `src/lib/config.ts`; explain every change in the report.
- An excerpt ends on the downbeat of the first likely phrase end 6 to 20 s after its start and
  keeps the notes that arrive there. Phrase cues: motion stops or slows, bass on the local tonic
  or dominant, bar 4 or 8 of the phrase, a section change, the end of the movement.
- The key check reads the difficulty-1 excerpt. Excerpt `listenFor` is generated only from
  structure (which voice states the subject).

## Audio (M3)

- `src/lib/audio/engine.svelte.ts` is the only place that touches Tone.js. It imports `tone`
  dynamically, so Tone stays out of the first-load bundle (`npm run budget`).
- Schedule notes on the Transport and drive visuals with `Tone.getDraw()`, never `setTimeout`.
  Pure timing logic lives in `schedule.ts` (unit-tested).
- Inside a Svelte `$effect`, wrap `engine.stop()` in `untrack`: it reads `engine.state`.
- Samples: `npm run samples` (ffmpeg). VCSL and VSCO-2-CE name some octaves one lower than they
  sound; `octaveShift` corrects it and a YIN pitch check fails the build if a set is off.
  Every instrument range in config stays within 6 semitones of a sample (unit-tested).
- Workbox `runtimeCaching` patterns must be RegExps: functions lose their closures in the SW.

## Game loop (M4)

- The session is a flash-card deck (owner's decision, overrides the brief's play button): a card
  plays its excerpt the moment it appears; no play button, replay or voice controls on the front.
  A swipe left (or "Next card") brings the next card, and that tap/swipe is the gesture that lets
  sound start. Only a page opened directly shows a one-time "Tap to start listening" overlay.
- One card asks one question, answered with one tap from three options (owner's decision,
  overrides the brief's work, number and movement steps). Each option is a work of the app, shown
  as "BWV n" with its title and no collection name (it names the instrument). Wrong options are
  the works most like the right one: same scoring, then same section, then the nearest numbers;
  two are drawn from the four best (`workDistractors`). The front does not name the instrument.
  Grades: right = `full`, else `wrong` (`gradeOf`). There is no typed answer and no movement
  question. While the question is open the piano roll takes at most half the screen and the
  options fill the rest.
- The card back states the right answer once (`WorkFacts`, large). A wrong choice is one row
  above it. Each has a play button: the back may replay sound, the front never has controls.
- Pure logic, unit-tested: `src/lib/srs/scheduler.ts` (SM-2 behind a `Scheduler` interface),
  `session.ts` (session mix, excerpt by level, answer options), `streak.ts`.
- IndexedDB through Dexie in `src/lib/store/`. Open it lazily (`db()`): pages are prerendered.
  Never store a `$state` proxy (structured clone fails): use `$state.raw` or plain objects.
- Backup files are checked by hand in `backup.ts` so Zod stays out of the app bundle.
- e2e tests emulate the phone autoplay rule (context suspended until a tap); test Chromium
  would otherwise play without one.

## Map, Library, Settings (M5)

- Map fill levels come from `src/lib/srs/levels.ts`: heard (any answer), learned
  (`SRS.learnedRepetitions` right in a row), mastered (right on a difficulty-3 excerpt).
- `/library/[workId]` is prerendered from `entries()` in its `+page.ts`; link to it with
  `resolve('/library/[workId]', { workId })`. Work facts render through `WorkFacts.svelte`,
  shared with the card back.
- Credits read `content/sources/sources.json` (`src/lib/content/sources.ts`) and
  `static/samples/LICENSE.json`. Only shipped works are listed.
- Label form controls with `for`/`id`: a wrapping `<label>` adds the selected option to the
  accessible name.

## BWV tab

- `/bwv` is the one place for the catalog (it replaced the Map and Numbers tabs; three tabs in
  all). It explains how BWV numbers are grouped by kind of music as one table (the number
  always on the left, the name and note on the right) and ends with a test of the groups (one
  number, three groups, one tap; nothing is stored). It shows no learning progress: that is in
  the Library rows and the strip on Today. Chapters come from `content/catalogs/bwv.json`, the
  sets inside them from `content/guides/bwv-groups.json` (not in `catalogs/`: validate reads every
  file there as a catalog). Logic and tests: `src/lib/content/groups.ts`.
- A group is listed only when its first and last number are checked against the source named in
  the file's `factSources`. Do not add a range from memory.
- The portrait `src/lib/ui/bach.webp` was made by the owner in the theme colours. It needs no credit.

## UI conventions

- All visible strings go through `t()` in `src/lib/i18n`. A unit test fails on unused keys
  and on em or en dashes.
- Design rules live in the header of `src/lib/ui/tokens.css`; read it before any UI change.
  Colour: orange paper (`--bg`), black ink (`--text`, all text: there is no grey), red (`--accent`)
  only for a button that replaces or erases data, white (`--signal`) only for sound that plays now
  and the focus ring. Every button, the primary one too, is an empty frame in ink that fills with
  ink when hovered or pressed. Selected or pressed = ink and paper swapped. Lines are 1 px: `--line` for dividers,
  `--text` for control borders. Type: Schibsted Grotesk (self-hosted, no italic), weights 400 and
  700, three sizes. Every title, heading, label and body text is `--text-base` (14 px, line height
  1.6; titles in bold); `.quiz` (28) is for quiz content and `.display` (48 to 80) for BWV numbers
  and scores. A work number is always written "BWV 1004" on one line in one size. Do not size up
  navigation or the app name. 2 px corners, no pills, no shadows. Fields have a `.label` above
  them and no placeholder. Use the shared classes (`.page-head`, `.section`, `.rows`/`.row`,
  `.btn`, `.btn-primary`, `.btn-icon`, `.field`, `.field-group`, `.label`, `.small`, `.surface`,
  `.level-0..3`) before you write local styles, and do not reuse their names for scoped classes:
  global rules still apply. Tap targets are at least 44 px. The primary action sits in the lower
  half of the screen.
- Icons: add Phosphor path data to `src/lib/ui/icons.ts`. Do not draw icons by hand. Phosphor
  has no instrument glyphs: those are in `instrumentIcons`, copied from IconOven and UIX Icons
  (both MIT) and listed in Credits.

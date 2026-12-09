# Incipit

Incipit helps you learn Bach's works by ear and learn their BWV numbers. A card plays a short
excerpt. You name the work and its number. The card then shows the key, period, scoring, text,
and meaning. Cards you miss come back sooner.

The app is a mobile-first PWA. It is free, has no accounts, and works offline. Progress stays in
the browser. You can export it to a JSON file.

## Run

You need Node 24 (see `.nvmrc`) and npm.

```sh
npm install
npm run dev
```

Open http://localhost:5173.

`npm run verify` runs the same checks as CI.

## License

Code is MIT. See `LICENSE`.

Excerpt data made from CC BY-SA sources is CC BY-SA. The in-app Credits page names each source,
editor, and license. Instrument samples are listed in `static/samples/LICENSE.json`.

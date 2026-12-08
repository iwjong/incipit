/**
 * Local listening page for ingested movements (and, from M2, excerpts): a piano roll per
 * movement, play/stop, and solo or mute per voice. Plays with a plain Web Audio synth until the
 * M3 engine exists. Writes content/preview/index.html (not committed) and serves it.
 *
 * Usage: node scripts/preview.ts [--measures 24] [--port 4174] [--no-serve]
 */
import { createServer } from 'node:http';
import { readdir, readFile } from 'node:fs/promises';
import { join } from 'node:path';
import { parseArgs } from 'node:util';
import { existsSync } from 'node:fs';
import { Excerpt, IngestedMovement } from '#lib/content/schema.ts';
import { CONTENT, EXCERPTS_DIR, INGESTED_DIR, readJson, writeText } from './lib/io.ts';
import type { SelectionReport } from './excerpt.ts';

const { values } = parseArgs({
	options: {
		measures: { type: 'string', default: '24' },
		port: { type: 'string', default: '4174' },
		'no-serve': { type: 'boolean', default: false }
	}
});
const maxMeasures = Number(values.measures);

interface PreviewItem {
	id: string;
	label: string;
	bpm: number;
	tempoSource: string;
	measures: { number: number; t: number }[];
	voices: { name: string; notes: [number, number, number][] }[];
	warnings: string[];
}

const items: PreviewItem[] = [];

// Excerpts first: these are what the app will play. The reasons come from selection.json.
const selectionPath = join(EXCERPTS_DIR, 'selection.json');
const selection = existsSync(selectionPath)
	? (JSON.parse(await readFile(selectionPath, 'utf8')) as SelectionReport)
	: { works: [] };
for (const work of selection.works)
	for (const kept of work.kept) {
		const e = await readJson(join(EXCERPTS_DIR, work.workId, `${kept.id}.json`), Excerpt);
		const bar = (e.timeSig[0] * 4) / e.timeSig[1];
		const end = Math.max(...e.voices.flatMap((v) => v.notes.map((n) => n.t + n.d)));
		items.push({
			id: e.id,
			label: `★ ${e.id} · d${e.difficulty} · ${e.durationSec}s`,
			bpm: e.tempoBpm,
			tempoSource: `${e.role}, measures ${e.measures.join('-')}, key ${e.keyAtStart ?? '?'}`,
			// Bar lines assume the time signature at the start; a pickup start is not shown.
			measures: Array.from({ length: Math.ceil(end / bar) }, (_, i) => ({
				number: e.measures[0] + i,
				t: i * bar
			})),
			voices: e.voices.map((v) => ({
				name: v.name,
				notes: v.notes.map((n): [number, number, number] => [n.t, n.d, n.midi])
			})),
			warnings: [
				`Why: ${kept.why}.`,
				`End: ${kept.end}.`,
				...(e.listenFor ? [`Listen for: ${e.listenFor}`] : [])
			]
		});
	}

for (const dir of (await readdir(INGESTED_DIR)).sort())
	for (const file of (await readdir(join(INGESTED_DIR, dir))).sort((a, b) =>
		a.localeCompare(b, 'en', { numeric: true })
	)) {
		const m = await readJson(join(INGESTED_DIR, dir, file), IngestedMovement);
		const end = m.measures.find((x) => x.number === maxMeasures + 1)?.t ?? Infinity;
		items.push({
			id: m.sourceId,
			label: `${m.workId.toUpperCase().replace('-', ' ')} · ${m.movement}`,
			bpm: m.tempo.bpm,
			tempoSource: m.tempo.source,
			measures: m.measures.filter((x) => x.t < end).map(({ number, t }) => ({ number, t })),
			voices: m.voices.map((v) => ({
				name: v.name,
				notes: v.notes
					.filter((n) => n.t < end)
					.map((n): [number, number, number] => [n.t, n.d, n.midi])
			})),
			warnings: m.warnings
		});
	}

const html = `<!doctype html>
<html lang="en">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>Incipit pipeline preview</title>
<style>
:root { color-scheme: light dark; font: 15px/1.5 system-ui, sans-serif; }
body { margin: 0; display: grid; grid-template-columns: minmax(200px, 300px) 1fr; height: 100vh; }
nav { overflow: auto; border-right: 1px solid #8884; padding: 8px; }
nav button { display: block; width: 100%; text-align: left; padding: 6px 8px; border: 0; background: none; color: inherit; border-radius: 6px; cursor: pointer; font: inherit; }
nav button[aria-current="true"] { background: #b3311b22; }
main { padding: 16px; overflow: auto; }
canvas { width: 100%; height: 320px; border: 1px solid #8884; border-radius: 8px; display: block; }
.row { display: flex; flex-wrap: wrap; gap: 8px 16px; align-items: center; margin: 12px 0; }
label { display: inline-flex; gap: 6px; align-items: center; }
.muted { opacity: .7; font-size: 13px; }
</style>
</head>
<body>
<nav id="list"></nav>
<main>
<h1 id="title" style="margin:0;font-size:20px">Pick a movement</h1>
<p class="muted" id="meta"></p>
<div class="row"><button id="play">Play</button><button id="stop">Stop</button>
<label>Tempo <input id="tempo" type="number" min="20" max="240" style="width:5em"></label>
<label>From measure <input id="from" type="number" min="0" style="width:4em" value="1"></label></div>
<canvas id="roll"></canvas>
<div class="row" id="voices"></div>
<ul class="muted" id="warnings"></ul>
</main>
<script>
const ITEMS = ${JSON.stringify(items).replace(/</g, '\u003c')};
const COLORS = ['#b3311b','#1b6fb3','#2e8b57','#8a4fb3','#b38a1b','#1bb3a6','#b31b6f','#555'];
let item = null, ctx = null, nodes = [], raf = 0, startAt = 0, startBeat = 0;
const state = {};
const $ = (id) => document.getElementById(id);
$('list').innerHTML = ITEMS.map((x, i) => '<button data-i="' + i + '">' + x.label + '</button>').join('');
$('list').onclick = (e) => { const b = e.target.closest('button'); if (b) select(+b.dataset.i); };
function select(i) {
  stop(); item = ITEMS[i];
  document.querySelectorAll('nav button').forEach((b) => b.setAttribute('aria-current', String(+b.dataset.i === i)));
  $('title').textContent = item.label;
  $('meta').textContent = item.voices.length + ' voices · tempo ' + item.bpm + ' (' + item.tempoSource + ') · first ' + item.measures.length + ' measures';
  $('tempo').value = item.bpm;
  $('voices').innerHTML = item.voices.map((v, k) => '<span><b style="color:' + COLORS[k % 8] + '">' + v.name + '</b> (' + v.notes.length + ') <label><input type="radio" name="v' + k + '" value="on" checked>on</label><label><input type="radio" name="v' + k + '" value="solo">solo</label><label><input type="radio" name="v' + k + '" value="mute">mute</label></span>').join('');
  $('warnings').innerHTML = item.warnings.map((w) => '<li>' + w.replace(/</g, '&lt;') + '</li>').join('');
  draw(-1);
}
function modes() { return item.voices.map((_, k) => document.querySelector('input[name="v' + k + '"]:checked').value); }
function audible() { const m = modes(); const solo = m.includes('solo'); return m.map((x) => solo ? x === 'solo' : x !== 'mute'); }
function bounds() { const all = item.voices.flatMap((v) => v.notes); return { lo: Math.min(...all.map((n) => n[2])) - 1, hi: Math.max(...all.map((n) => n[2])) + 1, end: Math.max(...all.map((n) => n[0] + n[1])) }; }
function draw(beat) {
  const c = $('roll'), g = c.getContext('2d'), W = c.width = c.clientWidth * devicePixelRatio, H = c.height = c.clientHeight * devicePixelRatio;
  const { lo, hi, end } = bounds(), x = (t) => t / end * W, y = (m) => H - (m - lo) / (hi - lo) * H, h = Math.max(2, H / (hi - lo) - 1);
  g.clearRect(0, 0, W, H); g.fillStyle = '#8884';
  for (const m of item.measures) { g.fillRect(x(m.t), 0, 1, H); g.fillText(m.number, x(m.t) + 3, 12 * devicePixelRatio); }
  const on = audible();
  item.voices.forEach((v, k) => { g.fillStyle = COLORS[k % 8]; g.globalAlpha = on[k] ? 0.9 : 0.15;
    for (const [t, d, m] of v.notes) { g.globalAlpha = on[k] ? (beat >= t && beat < t + d ? 1 : 0.55) : 0.12; g.fillRect(x(t), y(m) - h / 2, Math.max(1, x(d) - 1), h); } });
  g.globalAlpha = 1; if (beat >= 0) { g.fillStyle = '#000a'; g.fillRect(x(beat), 0, 2, H); }
}
function play() {
  stop(); if (!item) return;
  ctx = ctx || new AudioContext(); ctx.resume();
  const bpm = +$('tempo').value || item.bpm, spb = 60 / bpm, on = audible();
  const from = item.measures.find((m) => m.number === +$('from').value) || item.measures[0];
  startBeat = from.t; startAt = ctx.currentTime + 0.1;
  const master = ctx.createGain(); master.gain.value = 0.18; master.connect(ctx.destination); nodes.push(master);
  item.voices.forEach((v, k) => { if (!on[k]) return;
    for (const [t, d, m] of v.notes) { if (t < startBeat) continue;
      const at = startAt + (t - startBeat) * spb, dur = Math.max(0.05, d * spb), o = ctx.createOscillator(), gn = ctx.createGain();
      o.type = 'triangle'; o.frequency.value = 440 * Math.pow(2, (m - 69) / 12);
      gn.gain.setValueAtTime(0, at); gn.gain.linearRampToValueAtTime(0.5, at + 0.01); gn.gain.setTargetAtTime(0, at + dur * 0.9, 0.03);
      o.connect(gn).connect(master); o.start(at); o.stop(at + dur + 0.2); nodes.push(o); } });
  const tick = () => { const beat = startBeat + (ctx.currentTime - startAt) / spb; draw(beat); if (beat < bounds().end) raf = requestAnimationFrame(tick); };
  raf = requestAnimationFrame(tick);
}
function stop() { cancelAnimationFrame(raf); for (const n of nodes) { try { n.stop ? n.stop() : n.disconnect(); } catch {} } nodes = []; if (item) draw(-1); }
$('play').onclick = play; $('stop').onclick = stop;
$('voices').onchange = () => draw(-1);
addEventListener('resize', () => item && draw(-1));
if (ITEMS.length) select(0);
</script>
</body>
</html>
`;

const out = join(CONTENT, 'preview', 'index.html');
await writeText(out, html);
console.log(
	`preview: ${items.length} movements (first ${maxMeasures} measures each) → content/preview/index.html`
);

if (!values['no-serve']) {
	const port = Number(values.port);
	createServer((_, res) => {
		void readFile(out).then((body) =>
			res.writeHead(200, { 'content-type': 'text/html; charset=utf-8' }).end(body)
		);
	}).listen(port, () => console.log(`preview: http://localhost:${port}/ (Ctrl+C to stop)`));
}

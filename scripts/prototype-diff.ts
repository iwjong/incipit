/**
 * Compare the prototype's hand-typed themes with the notes ingested from licensed sources and
 * write content/PROTOTYPE_DIFF.md. The prototype notes are only read for this report; they are
 * never used as content (brief rule 1).
 *
 * Usage: node scripts/prototype-diff.ts [path to prototype HTML]
 */
import { existsSync } from 'node:fs';
import { readdir, readFile } from 'node:fs/promises';
import { join } from 'node:path';
import { runInNewContext } from 'node:vm';
import { IngestedMovement } from '#lib/content/schema.ts';
import type { IngestedMovement as Movement, Note } from '#lib/content/types.ts';
import { midiToName, nameToMidi } from '#lib/content/music.ts';
import { CONTENT, INGESTED_DIR, ROOT, readJson, writeText } from './lib/io.ts';

/** Prototype card id → ingested source id (movement the theme comes from). */
const MAP: Record<string, string | null> = {
	'147': null,
	'565': 'bwv-0565-1',
	'772': 'bwv-0772-1',
	'846': 'bwv-0846-1',
	'988': 'bwv-0988-1',
	'1006': 'bwv-1006-1',
	'1007': 'bwv-1007-1',
	'1067': null,
	'1079': 'bwv-1079-1',
	'1080': 'bwv-1080-1',
	a114: 'bwv-anh-0114-1'
};

interface ProtoCard {
	id: string;
	bwv: string;
	title: string;
	from: string;
	tempo: number;
	notes: string;
}

interface Tone {
	midi: number;
	t: number;
	d: number;
}

/** Read CARDS from the prototype's script in an isolated context (no DOM, no globals). */
export function readPrototype(html: string): ProtoCard[] {
	const start = html.indexOf('const P=');
	const end = html.indexOf('];', html.indexOf('const CARDS=')) + 2;
	if (start < 0 || end < 2) throw new Error('CARDS not found in the prototype');
	return runInNewContext(`${html.slice(start, end)}\nCARDS`, {}, { timeout: 1000 }) as ProtoCard[];
}

/** "G4:.333 R:.3 A4:1" → tones with onsets in the prototype's beats (rests advance time). */
export function parseProtoNotes(s: string): Tone[] {
	let t = 0;
	const out: Tone[] = [];
	for (const token of s.trim().split(/\s+/)) {
		const [name, dur] = token.split(':');
		const d = Number(dur);
		const midi = name === 'R' ? null : nameToMidi(name);
		if (midi !== null) out.push({ midi, t, d });
		t += d;
	}
	return out;
}

/** A monophonic line: per onset keep the highest (or lowest) note. */
export function line(notes: readonly Note[], pick: 'top' | 'bottom'): Tone[] {
	const byOnset = new Map<number, Note>();
	for (const n of notes) {
		const cur = byOnset.get(n.t);
		if (!cur || (pick === 'top' ? n.midi > cur.midi : n.midi < cur.midi)) byOnset.set(n.t, n);
	}
	return [...byOnset.values()].sort((a, b) => a.t - b.t).map(({ midi, t, d }) => ({ midi, t, d }));
}

/** Longest common subsequence of pitches with an optional transposition; returns aligned index pairs. */
export function align(a: readonly Tone[], b: readonly Tone[], shift = 0): [number, number][] {
	const dp = Array.from({ length: a.length + 1 }, () => new Array<number>(b.length + 1).fill(0));
	for (let i = a.length - 1; i >= 0; i--)
		for (let j = b.length - 1; j >= 0; j--)
			dp[i][j] =
				a[i].midi + shift === b[j].midi
					? dp[i + 1][j + 1] + 1
					: Math.max(dp[i + 1][j], dp[i][j + 1]);
	const pairs: [number, number][] = [];
	let i = 0;
	let j = 0;
	while (i < a.length && j < b.length) {
		if (a[i].midi + shift === b[j].midi) pairs.push([i++, j++]);
		else if (dp[i + 1][j] >= dp[i][j + 1]) i++;
		else j++;
	}
	return pairs;
}

interface Comparison {
	candidate: string;
	shift: number;
	pairs: [number, number][];
	source: Tone[];
}

function compare(proto: Tone[], m: Movement): Comparison {
	const candidates: [string, Tone[]][] = [
		[
			'top line of all voices',
			line(
				m.voices.flatMap((v) => v.notes),
				'top'
			)
		],
		[
			'bottom line of all voices',
			line(
				m.voices.flatMap((v) => v.notes),
				'bottom'
			)
		],
		...m.voices.map((v): [string, Tone[]] => [`voice "${v.name}"`, line(v.notes, 'top')])
	];
	let best: Comparison | null = null;
	for (const [candidate, full] of candidates) {
		const source = full.slice(0, proto.length + 12);
		for (const shift of [0, -12, 12, -24, 24]) {
			const pairs = align(proto, source, shift);
			// More matches win; an octave shift costs half a match, and so does every source note
			// skipped before the first match (the prototype claims to be the opening).
			const rank = (c: Comparison) =>
				c.pairs.length - (c.shift ? 0.5 : 0) - 0.5 * (c.pairs[0]?.[1] ?? 0);
			const next = { candidate, shift, pairs, source };
			if (!best || rank(next) > rank(best)) best = next;
		}
	}
	return best!;
}

/** Most common duration ratio source/prototype among matched pairs, and the share that agrees with it. */
function rhythm(
	proto: Tone[],
	source: Tone[],
	pairs: [number, number][]
): { scale: number; agree: number } {
	const ratios = pairs
		.map(([i, j]) => source[j].d / proto[i].d)
		.filter((r) => Number.isFinite(r) && r > 0);
	if (!ratios.length) return { scale: 1, agree: 0 };
	const counts = new Map<number, number>();
	for (const r of ratios) {
		const key = Number(r.toFixed(2));
		counts.set(key, (counts.get(key) ?? 0) + 1);
	}
	const scale = [...counts.entries()].sort((a, b) => b[1] - a[1] || a[0] - b[0])[0][0];
	const agree = ratios.filter((r) => Math.abs(r / scale - 1) <= 0.1).length / ratios.length;
	return { scale, agree };
}

const names = (tones: readonly Tone[], n = 16) =>
	tones
		.slice(0, n)
		.map((x) => midiToName(x.midi))
		.join(' ');

async function main() {
	const path = process.argv[2] ?? join(ROOT, 'prototype', 'Bach BWV Listening Cards.html');
	if (!existsSync(path)) throw new Error(`Prototype not found: ${path}`);
	const cards = readPrototype(await readFile(path, 'utf8'));
	const movements = new Map<string, Movement>();
	for (const dir of await readdir(INGESTED_DIR))
		for (const file of await readdir(join(INGESTED_DIR, dir))) {
			const m = await readJson(join(INGESTED_DIR, dir, file), IngestedMovement);
			movements.set(m.sourceId, m);
		}

	const out = [
		'# Prototype themes compared with the licensed sources',
		'',
		'Generated by `node scripts/prototype-diff.ts`. The prototype typed its themes by hand. This',
		'report compares them with the notes ingested from the Mutopia Project files. Only the',
		'ingested notes are used by the app.',
		'',
		'How to read it: the source line is the opening of the movement in the voice that matches the',
		'prototype best (top line, bottom line or one voice). "Pitch match" is the share of prototype',
		'notes found in order in that line (longest common subsequence). "Rhythm" compares the',
		"durations of the matched notes after one common scale factor (the prototype's beat unit is",
		'its own).',
		'',
		'| Card | Source movement | Best line | Pitch match | Prototype octave | Rhythm agrees | Tempo (prototype → source) |',
		'| --- | --- | --- | --- | --- | --- | --- |'
	];
	const details: string[] = [];
	for (const card of cards) {
		const sourceId = MAP[card.id];
		const proto = parseProtoNotes(card.notes);
		if (!sourceId) {
			out.push(`| ${card.bwv} | no licensed source | - | - | - | - | ${card.tempo} → - |`);
			details.push(
				`## ${card.bwv} ${card.title}`,
				'',
				'Skipped: no licensed source (see OPEN_QUESTIONS.md).',
				''
			);
			continue;
		}
		const m = movements.get(sourceId);
		if (!m) throw new Error(`${sourceId} not ingested (run npm run ingest)`);
		const c = compare(proto, m);
		const r = rhythm(proto, c.source, c.pairs);
		const pct = Math.round((c.pairs.length / proto.length) * 100);
		const firstDiff = proto.findIndex((p, i) => c.source[i]?.midi !== p.midi + c.shift);
		out.push(
			`| ${card.bwv} | ${m.movement} | ${c.candidate} | ${c.pairs.length}/${proto.length} (${pct}%) | ${c.shift ? `${Math.abs(c.shift / 12)} octave ${c.shift > 0 ? 'lower' : 'higher'}` : 'same'} | ${Math.round(r.agree * 100)}% | ${card.tempo} → ${m.tempo.bpm} (${m.tempo.source}) |`
		);
		details.push(
			`## ${card.bwv} ${card.title}`,
			'',
			`- Prototype (${proto.length} notes): \`${names(proto)}\`${proto.length > 16 ? ' …' : ''}`,
			`- Source, ${m.movement}, ${c.candidate}: \`${names(c.source)}\` …`,
			firstDiff === -1
				? `- Every prototype note matches the source in order${c.shift ? `, ${Math.abs(c.shift / 12)} octave ${c.shift > 0 ? 'lower' : 'higher'}` : ''}.`
				: `- First difference at note ${firstDiff + 1}: prototype ${midiToName(proto[firstDiff].midi)}, source ${c.source[firstDiff] ? midiToName(c.source[firstDiff].midi - c.shift) : 'nothing'}${c.shift ? ' (octave-corrected)' : ''}.`,
			`- Matched durations agree after scaling by ${r.scale}: ${Math.round(r.agree * 100)}%.`,
			''
		);
	}
	await writeText(join(CONTENT, 'PROTOTYPE_DIFF.md'), [...out, '', ...details].join('\n'));
	console.log('prototype-diff: wrote content/PROTOTYPE_DIFF.md');
}

if (import.meta.main) await main();

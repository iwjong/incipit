/**
 * Ingest: read each licensed source file and write normalized multi-voice note data to
 * content/ingested/<workId>/<sourceId>.json. Nothing is added, guessed or completed: every
 * note comes from the MIDI file the source's editor produced with LilyPond. The LilyPond text
 * is only read for things MIDI cannot carry: the pickup length, printed tempo marks and repeats.
 *
 * Units: time in quarter-note beats from the start of the movement.
 * Usage: node scripts/ingest.ts
 */
import { readFile, rm } from 'node:fs/promises';
import { join } from 'node:path';
import tonejsMidi from '@tonejs/midi';
import { DEFAULT_TEMPO, DEFAULT_TEMPO_FALLBACK } from '#lib/config.ts';
import { IngestedMovement, SourcesFile } from '#lib/content/schema.ts';
import type { IngestedMovement as Movement, Note, Source, Voice } from '#lib/content/types.ts';
import {
	buildMeasures,
	hasOverlap,
	keyName,
	parsePartials,
	splitOverlaps
} from '#lib/content/music.ts';
import { INGESTED_DIR, SOURCES_DIR, SOURCES_JSON, readJson, round, writeJson } from './lib/io.ts';
import { listZip } from './lib/zip.ts';

const { Midi } = tonejsMidi;

const MAJOR_PC: Record<string, number> = {
	Cb: 11,
	Gb: 6,
	Db: 1,
	Ab: 8,
	Eb: 3,
	Bb: 10,
	F: 5,
	C: 0,
	G: 7,
	D: 2,
	A: 9,
	E: 4,
	B: 11,
	'F#': 6,
	'C#': 1
};

/**
 * @tonejs/midi reports a key signature as the name of its major key plus the MIDI mode flag,
 * so D minor (one flat, minor) arrives as { key: "F", scale: "minor" }. Convert to the real tonic.
 */
export function midiKeyToName(
	key: string,
	scale: string
): { key: string; scale: 'major' | 'minor' } | null {
	const pc = MAJOR_PC[key];
	if (pc === undefined) return null;
	const mode = scale === 'minor' ? 'minor' : 'major';
	return { key: keyName(mode === 'minor' ? (pc + 9) % 12 : pc, mode), scale: mode };
}

/** Remove `\midi { ... }` blocks (balanced braces) so only printed markings remain. */
export function stripMidiBlocks(ly: string): string {
	let out = '';
	let i = 0;
	for (;;) {
		const at = ly.indexOf('\\midi', i);
		if (at === -1) return out + ly.slice(i);
		out += ly.slice(i, at);
		const open = ly.indexOf('{', at);
		if (open === -1) return out;
		let depth = 0;
		let j = open;
		for (; j < ly.length; j++) {
			if (ly[j] === '{') depth++;
			else if (ly[j] === '}' && --depth === 0) break;
		}
		i = j + 1;
	}
}

const withoutComments = (ly: string) => ly.replace(/%\{[\s\S]*?%\}/g, '').replace(/%.*$/gm, '');

export function tempoSource(ly: string): 'score' | 'editor' | 'default' {
	const text = withoutComments(ly);
	const hidden = /tempoHideNote\s*=\s*##t/.test(text);
	if (!hidden && /\\tempo[^\n=]*\d+\.?\s*=\s*\d+/.test(stripMidiBlocks(text))) return 'score';
	if (hidden && /\\tempo[^\n=]*\d+\.?\s*=\s*\d+/.test(text)) return 'editor';
	if (/\\midi\s*\{[^}]*(\\tempo|tempoWholesPerMinute)/.test(text)) return 'editor';
	return 'default';
}

function defaultTempo(movement: string): number {
	return DEFAULT_TEMPO.find(([re]) => re.test(movement))?.[1] ?? DEFAULT_TEMPO_FALLBACK;
}

interface SourceFiles {
	midi: Uint8Array;
	/** LilyPond text of this movement (pickups, repeats). */
	ly: string;
	/** All LilyPond text of the piece (tempo blocks may sit in a shared main file). */
	allLy: string;
}

async function loadFiles(source: Source): Promise<SourceFiles> {
	const decoder = new TextDecoder();
	let midi: Uint8Array | undefined;
	const lyFiles = new Map<string, string>();
	for (const file of source.files) {
		const bytes = new Uint8Array(await readFile(join(SOURCES_DIR, file.name)));
		if (file.role === 'midi') midi = bytes;
		else if (file.role === 'lilypond') lyFiles.set(file.name, decoder.decode(bytes));
		else if (file.role === 'archive') {
			for (const [name, data] of listZip(bytes)) {
				const base = name.split('/').pop();
				if (name.endsWith('.mid') && (base === source.entry || (!source.entry && !midi)))
					midi = data;
				if (/\.i?ly$/.test(name)) lyFiles.set(name, decoder.decode(data));
			}
		}
	}
	if (!midi)
		throw new Error(`${source.id}: no MIDI file${source.entry ? ` (entry ${source.entry})` : ''}`);
	const allLy = [...lyFiles.values()].join('\n');
	const ly = source.lilypondEntry ? lyFiles.get(source.lilypondEntry) : allLy;
	if (ly === undefined)
		throw new Error(`${source.id}: LilyPond entry ${source.lilypondEntry} not found`);
	return { midi, ly, allLy };
}

function ingest(source: Source, files: SourceFiles): Movement {
	const warnings: string[] = [];
	const midi = new Midi(files.midi);
	const ppq = midi.header.ppq;
	const beat = (ticks: number) => round(ticks / ppq);

	// Tempo: printed mark > editor's MIDI tempo > default table.
	const source_ = tempoSource(files.allLy);
	const tempos = [...new Map(midi.header.tempos.map((t) => [t.ticks, t.bpm])).entries()].sort(
		(a, b) => a[0] - b[0]
	);
	const midiBpm = round(tempos[0]?.[1] ?? 60, 2);
	const bpm = source_ === 'default' ? defaultTempo(source.movement) : midiBpm;
	if (source_ === 'default')
		warnings.push(`No tempo in the source; default ${bpm} quarter notes per minute from config.`);
	const tempoChanges =
		source_ === 'default'
			? []
			: tempos
					.slice(1)
					.map(([ticks, b]) => ({ t: beat(ticks), bpm: round(b, 2) }))
					.filter((c) => c.bpm !== midiBpm || c.t > 0);

	// Key signatures, deduplicated (LilyPond writes one per staff).
	const keySignatures = [
		...new Map(midi.header.keySignatures.map((k) => [`${k.ticks}`, k])).values()
	]
		.map((k) => {
			const name = midiKeyToName(k.key, k.scale);
			if (!name) warnings.push(`Unknown key signature ${k.key} ${k.scale} at tick ${k.ticks}.`);
			return name ? { t: beat(k.ticks), key: name.key, scale: name.scale } : null;
		})
		.filter((k) => k !== null)
		.sort((a, b) => a.t - b.t);

	// Voices: one per track; a track whose notes overlap (two voices on one staff) is split.
	const voices: Voice[] = [];
	midi.tracks.forEach((track, index) => {
		if (!track.notes.length) return;
		const name =
			track.name
				.replace(/[:\\]+$/, '')
				.replace(/^\\new$/, '')
				.trim() || `Part ${index}`;
		const notes: Note[] = track.notes
			.map((n) => ({
				t: beat(n.ticks),
				d: beat(n.durationTicks),
				midi: n.midi,
				v: round(n.velocity, 2)
			}))
			.filter((n) => n.d > 0);
		const parts = hasOverlap(notes) ? splitOverlaps(notes) : [notes];
		if (parts.length > 1)
			warnings.push(
				`Track "${name}" holds ${parts.length} overlapping lines; split into voices by onset and pitch.`
			);
		const own = source.tracks?.[name];
		parts.forEach((part, k) =>
			voices.push({
				name: parts.length > 1 ? `${name} ${k + 1}` : name,
				...(own && own !== source.instrument ? { instrument: own } : {}),
				notes: part.sort((a, b) => a.t - b.t || b.midi - a.midi)
			})
		);
	});

	const durationBeats = round(Math.max(...voices.flatMap((v) => v.notes.map((n) => n.t + n.d))));

	// Measures from time signatures plus the pickup declared in the LilyPond file.
	const ly = withoutComments(files.ly);
	const partials = parsePartials(ly);
	if (partials.length > 1)
		warnings.push(
			`Several \\partial values (${partials.join(', ')} beats); the first is used for measure numbers.`
		);
	const timeSigs = [
		...new Map(midi.header.timeSignatures.map((t) => [t.ticks, t.timeSignature])).entries()
	].map(([ticks, sig]) => ({ t: beat(ticks), timeSig: [sig[0], sig[1]] as [number, number] }));
	if (!timeSigs.length)
		warnings.push('No time signature in the MIDI file; 4/4 assumed for measure numbers.');
	const measures = buildMeasures(timeSigs, partials[0] ?? 0, durationBeats).map((m) => ({
		...m,
		t: round(m.t),
		beats: round(m.beats)
	}));

	// \unfoldRepeats on inline music changes print and MIDI alike. Applied to a variable or a whole
	// simultaneous block it usually feeds a MIDI-only score, so MIDI and printed measures differ.
	if (/\\unfoldRepeats\s*(<<|\\[A-Za-z])/.test(ly))
		warnings.push(
			'The MIDI output unfolds repeats; measure numbers after the first repeat do not match the score.'
		);
	else if (/\\alternative/.test(ly))
		warnings.push(
			'The score has volta endings; MIDI plays every ending once in a row, as printed.'
		);

	const markers = midi.header.meta
		.filter((m) => m.type === 'marker' || m.type === 'cuePoint')
		.map((m) => ({ t: beat(m.ticks), text: m.text.trim() }));

	return IngestedMovement.parse({
		sourceId: source.id,
		workId: source.workId,
		movement: source.movement,
		order: source.order,
		instrument: source.instrument,
		tempo: { bpm, source: source_ },
		tempoChanges,
		keySignatures,
		measures,
		markers,
		durationBeats,
		voices,
		warnings
	});
}

if (import.meta.main) {
	const { sources } = await readJson(SOURCES_JSON, SourcesFile);
	await rm(INGESTED_DIR, { recursive: true, force: true });
	let notes = 0;
	for (const source of sources) {
		const movement = ingest(source, await loadFiles(source));
		notes += movement.voices.reduce((s, v) => s + v.notes.length, 0);
		await writeJson(join(INGESTED_DIR, source.workId, `${source.id}.json`), movement);
	}
	console.log(`ingest: ${sources.length} movements, ${notes} notes → content/ingested/`);
}

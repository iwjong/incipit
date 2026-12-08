/**
 * Pure music helpers shared by the pipeline and the app. No note is ever created here:
 * these functions only read, measure and regroup notes that came from a source file.
 */
import type { Note } from './types.ts';

const SHARP_NAMES = ['C', 'C#', 'D', 'D#', 'E', 'F', 'F#', 'G', 'G#', 'A', 'A#', 'B'] as const;

/** 60 → "C4". Sharps only; this is for reports, not for engraving. */
export function midiToName(midi: number): string {
	return `${SHARP_NAMES[midi % 12]}${Math.floor(midi / 12) - 1}`;
}

/** "C4", "F#5", "Eb4" → MIDI number, or null. */
export function nameToMidi(name: string): number | null {
	const m = /^([A-G])([#b]?)(-?\d)$/.exec(name);
	if (!m) return null;
	const base = { C: 0, D: 2, E: 4, F: 5, G: 7, A: 9, B: 11 }[m[1] as 'C'];
	const accidental = m[2] === '#' ? 1 : m[2] === 'b' ? -1 : 0;
	return 12 * (Number(m[3]) + 1) + base + accidental;
}

const TONIC_NAMES = [
	'C',
	'D-flat',
	'D',
	'E-flat',
	'E',
	'F',
	'F-sharp',
	'G',
	'A-flat',
	'A',
	'B-flat',
	'B'
] as const;
const MINOR_TONIC_NAMES = [
	'C',
	'C-sharp',
	'D',
	'E-flat',
	'E',
	'F',
	'F-sharp',
	'G',
	'G-sharp',
	'A',
	'B-flat',
	'B'
] as const;

export type Mode = 'major' | 'minor';

/** Pitch class and mode → "E-flat major", "C-sharp minor". */
export function keyName(pc: number, mode: Mode): string {
	const names = mode === 'major' ? TONIC_NAMES : MINOR_TONIC_NAMES;
	return `${names[((pc % 12) + 12) % 12]} ${mode}`;
}

/** "E-flat major" → { pc: 3, mode: "major" }, or null. */
export function parseKeyName(key: string): { pc: number; mode: Mode } | null {
	const m = /^([A-G])(-flat|-sharp)? (major|minor)$/.exec(key);
	if (!m) return null;
	const base = { C: 0, D: 2, E: 4, F: 5, G: 7, A: 9, B: 11 }[m[1] as 'C'];
	const shift = m[2] === '-flat' ? -1 : m[2] === '-sharp' ? 1 : 0;
	return { pc: (base + shift + 12) % 12, mode: m[3] as Mode };
}

/** Same key, written differently ("A-sharp minor" vs "B-flat minor")? */
export function sameKey(a: string, b: string): boolean {
	const x = parseKeyName(a);
	const y = parseKeyName(b);
	return x !== null && y !== null && x.pc === y.pc && x.mode === y.mode;
}

// Krumhansl-Kessler key profiles (Krumhansl 1990, Cognitive Foundations of Musical Pitch).
const KK_MAJOR = [6.35, 2.23, 3.48, 2.33, 4.38, 4.09, 2.52, 5.19, 2.39, 3.66, 2.29, 2.88];
const KK_MINOR = [6.33, 2.68, 3.52, 5.38, 2.6, 3.53, 2.54, 4.75, 3.98, 2.69, 3.34, 3.17];

function pearson(a: readonly number[], b: readonly number[]): number {
	const n = a.length;
	const ma = a.reduce((s, x) => s + x, 0) / n;
	const mb = b.reduce((s, x) => s + x, 0) / n;
	let num = 0;
	let da = 0;
	let db = 0;
	for (let i = 0; i < n; i++) {
		num += (a[i] - ma) * (b[i] - mb);
		da += (a[i] - ma) ** 2;
		db += (b[i] - mb) ** 2;
	}
	return da === 0 || db === 0 ? 0 : num / Math.sqrt(da * db);
}

export interface KeyEstimate {
	key: string;
	r: number;
}

/**
 * Krumhansl-Schmuckler key finding: correlate the duration-weighted pitch-class profile with
 * the 24 rotated key profiles. Returns all 24 keys, best first.
 */
export function findKey(notes: readonly Pick<Note, 'midi' | 'd'>[]): KeyEstimate[] {
	const profile = new Array<number>(12).fill(0);
	for (const n of notes) profile[n.midi % 12] += n.d;
	const out: KeyEstimate[] = [];
	for (let tonic = 0; tonic < 12; tonic++) {
		for (const [mode, ref] of [
			['major', KK_MAJOR],
			['minor', KK_MINOR]
		] as const) {
			const rotated = ref.map((_, i) => ref[(i - tonic + 12) % 12]);
			out.push({ key: keyName(tonic, mode), r: pearson(profile, rotated) });
		}
	}
	return out.sort((a, b) => b.r - a.r || a.key.localeCompare(b.key));
}

/**
 * Split one track into voices so no voice has overlapping notes. Notes are taken in onset
 * order, highest pitch first, and each goes to the free voice with the nearest last pitch.
 * Deterministic, and no note is changed or dropped. Voices come back highest first.
 */
export function splitOverlaps(notes: readonly Note[], epsilon = 1e-6): Note[][] {
	const sorted = [...notes].sort((a, b) => a.t - b.t || b.midi - a.midi);
	const voices: Note[][] = [];
	const ends: number[] = [];
	const last: number[] = [];
	for (const note of sorted) {
		// Among voices that are free at this onset, continue the one whose last pitch is nearest
		// (pitch proximity keeps each contrapuntal line in one voice). Ties go to the lower index.
		let i = -1;
		for (let k = 0; k < voices.length; k++) {
			if (ends[k] > note.t + epsilon) continue;
			if (i === -1 || Math.abs(last[k] - note.midi) < Math.abs(last[i] - note.midi)) i = k;
		}
		if (i === -1) {
			i = voices.length;
			voices.push([]);
			ends.push(0);
			last.push(note.midi);
		}
		voices[i].push(note);
		ends[i] = note.t + note.d;
		last[i] = note.midi;
	}
	// Order voices from highest to lowest average pitch, so voice 1 is the top line.
	const mean = (v: Note[]) => v.reduce((s, n) => s + n.midi, 0) / v.length;
	return voices.sort((a, b) => mean(b) - mean(a));
}

/** True if any two notes in the list overlap in time. */
export function hasOverlap(notes: readonly Note[], epsilon = 1e-6): boolean {
	const sorted = [...notes].sort((a, b) => a.t - b.t);
	for (let i = 1; i < sorted.length; i++) {
		if (sorted[i].t < sorted[i - 1].t + sorted[i - 1].d - epsilon) return true;
	}
	return false;
}

export interface TimeSigChange {
	t: number;
	timeSig: [number, number];
}

export interface Measure {
	number: number;
	t: number;
	beats: number;
	timeSig: [number, number];
}

/**
 * Bar lines from time-signature changes, in quarter-note beats. A pickup of `pickupBeats`
 * becomes measure 0; full measures are numbered from 1, as engraved editions number them.
 */
export function buildMeasures(
	changes: readonly TimeSigChange[],
	pickupBeats: number,
	endBeat: number
): Measure[] {
	const sigs = changes.length
		? [...changes].sort((a, b) => a.t - b.t)
		: [{ t: 0, timeSig: [4, 4] as [number, number] }];
	const sigAt = (t: number) => {
		let current = sigs[0].timeSig;
		for (const s of sigs) if (s.t <= t + 1e-6) current = s.timeSig;
		return current;
	};
	const barBeats = (sig: [number, number]) => (sig[0] * 4) / sig[1];
	const measures: Measure[] = [];
	let t = 0;
	let number = 1;
	if (pickupBeats > 0) {
		measures.push({ number: 0, t: 0, beats: pickupBeats, timeSig: sigAt(0) });
		t = pickupBeats;
	}
	while (t < endBeat - 1e-6) {
		const timeSig = sigAt(t);
		let beats = barBeats(timeSig);
		// A time-signature change that falls inside this bar starts a new bar there.
		const next = sigs.find((s) => s.t > t + 1e-6 && s.t < t + beats - 1e-6);
		if (next) beats = next.t - t;
		measures.push({ number: number++, t, beats, timeSig });
		t += beats;
	}
	return measures;
}

/** Index of the measure that contains beat `t`. */
export function measureAt(measures: readonly Measure[], t: number): Measure | undefined {
	let found: Measure | undefined;
	for (const m of measures) {
		if (m.t <= t + 1e-6) found = m;
		else break;
	}
	return found;
}

/**
 * LilyPond `\partial` durations in quarter-note beats: "4" → 1, "8." → 0.75, "4*3" → 3,
 * "16*3/2" → 0.375. Returns every distinct pickup the file declares, in file order.
 */
export function parsePartials(lilypond: string): number[] {
	const found: number[] = [];
	const re = /\\partial\s+(\d+)(\.*)(?:\s*\*\s*(\d+)(?:\s*\/\s*(\d+))?)?/g;
	for (const m of lilypond.matchAll(re)) {
		const value = Number(m[1]);
		if (!value) continue;
		let beats = 4 / value;
		let dot = beats / 2;
		for (let i = 0; i < m[2].length; i++) {
			beats += dot;
			dot /= 2;
		}
		if (m[3]) beats *= Number(m[3]) / (m[4] ? Number(m[4]) : 1);
		if (!found.some((b) => Math.abs(b - beats) < 1e-9)) found.push(beats);
	}
	return found;
}

/** Share of measures two inclusive measure ranges have in common, relative to the shorter one. */
export function measureOverlap(a: readonly [number, number], b: readonly [number, number]): number {
	const common = Math.min(a[1], b[1]) - Math.max(a[0], b[0]) + 1;
	if (common <= 0) return 0;
	const shorter = Math.min(a[1] - a[0] + 1, b[1] - b[0] + 1);
	return common / shorter;
}

/** Seconds from beat 0 to beat `t`, honoring tempo changes (quarter notes per minute). */
export function beatsToSeconds(
	t: number,
	startBpm: number,
	changes: readonly { t: number; bpm: number }[]
): number {
	let seconds = 0;
	let at = 0;
	let bpm = startBpm;
	for (const c of [...changes].sort((a, b) => a.t - b.t)) {
		if (c.t >= t) break;
		seconds += ((c.t - at) * 60) / bpm;
		at = c.t;
		bpm = c.bpm;
	}
	return seconds + ((t - at) * 60) / bpm;
}

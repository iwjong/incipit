import { describe, expect, it } from 'vitest';
import type { Note } from './types.ts';
import {
	beatsToSeconds,
	buildMeasures,
	findKey,
	hasOverlap,
	keyName,
	measureOverlap,
	midiToName,
	nameToMidi,
	parseKeyName,
	parsePartials,
	sameKey,
	splitOverlaps
} from './music.ts';

const n = (t: number, d: number, midi: number): Note => ({ t, d, midi });

describe('pitch names', () => {
	it('round-trips MIDI numbers', () => {
		expect(midiToName(60)).toBe('C4');
		expect(midiToName(61)).toBe('C#4');
		expect(nameToMidi('C4')).toBe(60);
		expect(nameToMidi('Eb4')).toBe(63);
		expect(nameToMidi('B2')).toBe(47);
		expect(nameToMidi('H4')).toBeNull();
	});
});

describe('key names', () => {
	it('spells keys the way work files do', () => {
		expect(keyName(3, 'major')).toBe('E-flat major');
		expect(keyName(1, 'minor')).toBe('C-sharp minor');
		expect(keyName(10, 'minor')).toBe('B-flat minor');
	});
	it('parses and compares enharmonic spellings', () => {
		expect(parseKeyName('F-sharp minor')).toEqual({ pc: 6, mode: 'minor' });
		expect(parseKeyName('Fis moll')).toBeNull();
		expect(sameKey('A-sharp minor', 'B-flat minor')).toBe(true);
		expect(sameKey('C major', 'C minor')).toBe(false);
	});
});

describe('findKey', () => {
	it('finds C major from a C major scale and triad', () => {
		const notes = [60, 62, 64, 65, 67, 69, 71, 72, 60, 64, 67].map((m, i) => n(i, 1, m));
		expect(findKey(notes)[0].key).toBe('C major');
	});
	it('finds D minor from a D minor scale with a raised seventh', () => {
		const notes = [62, 64, 65, 67, 69, 70, 73, 74, 62, 65, 69].map((m, i) => n(i, 1, m));
		expect(findKey(notes)[0].key).toBe('D minor');
	});
	it('returns all 24 keys, best first', () => {
		const ranking = findKey([n(0, 1, 60)]);
		expect(ranking).toHaveLength(24);
		expect(ranking[0].r).toBeGreaterThanOrEqual(ranking[23].r);
	});
});

describe('voice splitting', () => {
	it('keeps a monophonic line as one voice', () => {
		const line = [n(0, 1, 60), n(1, 1, 62), n(2, 1, 64)];
		expect(hasOverlap(line)).toBe(false);
		expect(splitOverlaps(line)).toHaveLength(1);
	});
	it('splits a held bass under a moving line, top note first', () => {
		const notes = [n(0, 4, 48), n(0, 1, 72), n(1, 1, 74), n(2, 1, 76)];
		expect(hasOverlap(notes)).toBe(true);
		const voices = splitOverlaps(notes);
		expect(voices).toHaveLength(2);
		expect(voices[0].map((x) => x.midi)).toEqual([72, 74, 76]);
		expect(voices[1].map((x) => x.midi)).toEqual([48]);
		for (const v of voices) expect(hasOverlap(v)).toBe(false);
	});
	it('never drops or changes a note', () => {
		const notes = [n(0, 2, 60), n(0, 2, 64), n(0, 2, 67), n(1, 1, 72), n(2, 1, 60)];
		const flat = splitOverlaps(notes).flat();
		expect(flat).toHaveLength(notes.length);
		expect(new Set(flat)).toEqual(new Set(notes));
	});
});

describe('measures', () => {
	it('numbers full measures from 1 and a pickup as 0', () => {
		const m = buildMeasures([{ t: 0, timeSig: [3, 4] }], 1, 10);
		expect(m.map((x) => [x.number, x.t, x.beats])).toEqual([
			[0, 0, 1],
			[1, 1, 3],
			[2, 4, 3],
			[3, 7, 3]
		]);
	});
	it('follows time-signature changes and assumes 4/4 when there is none', () => {
		const m = buildMeasures(
			[
				{ t: 0, timeSig: [2, 2] },
				{ t: 8, timeSig: [6, 8] }
			],
			0,
			14
		);
		expect(m.map((x) => [x.t, x.beats])).toEqual([
			[0, 4],
			[4, 4],
			[8, 3],
			[11, 3]
		]);
		expect(buildMeasures([], 0, 8).map((x) => x.beats)).toEqual([4, 4]);
	});
	it('reads LilyPond pickups', () => {
		expect(parsePartials('\\partial 4 c4')).toEqual([1]);
		expect(parsePartials('\\partial 8. c8.')).toEqual([0.75]);
		expect(parsePartials('\\partial 4*3')).toEqual([3]);
		expect(parsePartials('\\partial 16*3/2')).toEqual([0.375]);
		expect(parsePartials('\\partial 8 a \\partial 8 b \\partial 4 c')).toEqual([0.5, 1]);
		expect(parsePartials('no pickup')).toEqual([]);
	});
	it('measures overlap relative to the shorter range', () => {
		expect(measureOverlap([1, 4], [5, 8])).toBe(0);
		expect(measureOverlap([1, 4], [4, 8])).toBe(0.25);
		expect(measureOverlap([1, 8], [3, 4])).toBe(1);
	});
	it('converts beats to seconds across tempo changes', () => {
		expect(beatsToSeconds(4, 60, [])).toBe(4);
		expect(beatsToSeconds(8, 60, [{ t: 4, bpm: 120 }])).toBe(6);
	});
});

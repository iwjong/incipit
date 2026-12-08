import { describe, expect, it } from 'vitest';
import type { IngestedMovement, Note } from '#lib/content/types.ts';
import { EXCERPT } from '#lib/config.ts';
import {
	build,
	cadenceAt,
	candidates,
	chooseEnd,
	findMotif,
	listenFor,
	openingMotif,
	select,
	similarity,
	slice,
	startFor
} from './excerpt.ts';

/** A 4/4 movement of `bars` bars at 120 bpm (one bar = 2 s). */
function movement(
	voices: { name: string; notes: Note[] }[],
	bars = 24,
	extra: Partial<IngestedMovement> = {}
): IngestedMovement {
	return {
		sourceId: 'test-1',
		workId: 'bwv-0001',
		movement: 'Fuga',
		order: 1,
		instrument: 'harpsichord',
		tempo: { bpm: 120, source: 'editor' },
		tempoChanges: [],
		keySignatures: [],
		measures: Array.from({ length: bars }, (_, i) => ({
			number: i + 1,
			t: i * 4,
			beats: 4,
			timeSig: [4, 4] as [number, number]
		})),
		markers: [],
		durationBeats: bars * 4,
		voices,
		warnings: [],
		...extra
	};
}

/** A C major subject of 8 quarter notes, transposed by `shift`, starting at beat `t`. */
const subject = (t: number, shift = 0): Note[] =>
	[60, 62, 64, 65, 67, 65, 64, 62].map((midi, i) => ({ t: t + i, d: 1, midi: midi + shift }));

/** Steady eighth notes on the tonic triad, holding a whole-note tonic every fourth bar. */
function accompaniment(bars: number): Note[] {
	const out: Note[] = [];
	for (let b = 0; b < bars; b++) {
		if (b % 4 === 3) out.push({ t: b * 4, d: 4, midi: 48 });
		else
			for (let k = 0; k < 8; k++)
				out.push({ t: b * 4 + k / 2, d: 0.5, midi: [48, 52, 55, 52][k % 4] });
	}
	return out;
}

describe('motifs', () => {
	const m = movement([
		{ name: 'upper', notes: [...subject(0), ...subject(40, 7), ...subject(80)] },
		{ name: 'lower', notes: [...subject(16, -12)] }
	]);
	it('takes the opening motif from the voice that starts first', () => {
		const motif = openingMotif(m)!;
		expect(motif.voice).toBe('upper');
		expect(motif.intervals).toEqual([2, 2, 1, 2, -2, -1, -2]);
	});
	it('finds every later entry in any voice and transposition', () => {
		const found = findMotif(m, openingMotif(m)!);
		expect(found.map((f) => [f.voice, f.t])).toEqual([
			['lower', 16],
			['upper', 40],
			['upper', 80]
		]);
	});
	it('accepts one changed interval (a tonal answer) but not two', () => {
		const answer = subject(16, 7);
		answer[0] = { ...answer[0], midi: answer[0].midi + 2 };
		const twice = subject(48, 7);
		twice[0] = { ...twice[0], midi: twice[0].midi + 2 };
		twice[4] = { ...twice[4], midi: twice[4].midi + 1 };
		const mm = movement([
			{ name: 'a', notes: subject(0) },
			{ name: 'b', notes: [...answer, ...twice] }
		]);
		expect(findMotif(mm, openingMotif(mm)!).map((f) => f.t)).toEqual([16]);
	});
});

describe('starts and ends', () => {
	const m = movement([
		{ name: 'upper', notes: [...subject(0), ...subject(40)] },
		{ name: 'lower', notes: accompaniment(24) }
	]);
	it('starts on the bar line, or on the note itself when it is a late pickup', () => {
		expect(startFor(m, 9)).toBe(8);
		expect(startFor(m, 11)).toBe(11);
	});
	it('ends on the first likely phrase end between 6 and 20 s', () => {
		const cut = chooseEnd(m, 0)!;
		expect(cut.fallback).toBe(false);
		expect(cut.durationSec).toBeGreaterThanOrEqual(EXCERPT.minSec);
		expect(cut.durationSec).toBeLessThanOrEqual(EXCERPT.maxSec);
		expect(cut.endBar.number).toBe(4); // the held tonic in bar 4
		expect(cut.cadence.reasons).toContain('motion stops after the downbeat');
	});
	it('scores a held tonic higher than a bar in full motion', () => {
		expect(cadenceAt(m, m.measures[3]).score).toBeGreaterThan(cadenceAt(m, m.measures[1]).score);
	});
	it('falls back to the bar line nearest 12 s when no phrase ends', () => {
		const flat = movement([
			{
				name: 'a',
				notes: Array.from({ length: 96 * 2 }, (_, i) => ({ t: i / 2, d: 0.5, midi: 60 + (i % 7) }))
			}
		]);
		const cut = chooseEnd(flat, 0)!;
		expect(cut.fallback).toBe(true);
		expect(Math.abs(cut.durationSec - 12)).toBeLessThanOrEqual(2);
	});
	it('only selects and trims notes, never changes a pitch or onset order', () => {
		const cut = chooseEnd(m, 0)!;
		const voices = slice(m, 0, cut);
		const original = new Set(m.voices.flatMap((v) => v.notes.map((n) => `${n.t}:${n.midi}`)));
		for (const v of voices)
			for (const n of v.notes) {
				expect(original.has(`${n.t}:${n.midi}`)).toBe(true);
				expect(n.t + n.d).toBeLessThanOrEqual(cut.end + 1e-6);
			}
	});
});

describe('selection', () => {
	const m = movement(
		[
			{ name: 'upper', notes: [...subject(0), ...subject(32, 7), ...subject(64)] },
			{ name: 'middle', notes: subject(16, -5) },
			{ name: 'lower', notes: accompaniment(24) }
		],
		24
	);
	it('lists the opening and every subject entry as candidates', () => {
		const roles = candidates(m, true).map((c) => [c.role, c.start]);
		expect(roles).toContainEqual(['opening', 0]);
		expect(roles).toContainEqual(['fugue-entry', 16]);
		expect(roles).toContainEqual(['fugue-entry', 32]);
	});
	it('keeps the first-movement opening first, with no excessive overlaps', () => {
		const sel = select([m]);
		expect(sel.kept[0].built.candidate.role).toBe('opening');
		expect(sel.kept.length).toBeGreaterThanOrEqual(EXCERPT.minPerWork);
		const ranges = sel.kept.map((k) => k.built.measures);
		for (let i = 0; i < ranges.length; i++)
			for (let j = i + 1; j < ranges.length; j++) {
				const common =
					Math.min(ranges[i][1], ranges[j][1]) - Math.max(ranges[i][0], ranges[j][0]) + 1;
				const shorter = Math.min(ranges[i][1] - ranges[i][0], ranges[j][1] - ranges[j][0]) + 1;
				expect(common / shorter).toBeLessThanOrEqual(EXCERPT.maxMeasureOverlap);
			}
	});
	it('is deterministic', () => {
		const ids = (s: ReturnType<typeof select>) => s.kept.map((k) => [k.built.measures, k.score]);
		expect(ids(select([m]))).toEqual(ids(select([m])));
	});
	it('describes a fugue entry only from what sounds in the excerpt', () => {
		const entry = candidates(m, true).find((c) => c.role === 'fugue-entry' && c.start === 16)!;
		// The upper voice is silent here, so the middle voice is the highest one sounding.
		expect(listenFor(build(entry)!)).toBe('The subject enters in the highest voice.');
	});
	it('measures similarity of interval sequences', () => {
		expect(similarity([2, 2, 1], [2, 2, 1])).toBe(1);
		expect(similarity([2, 2, 1], [-3, 5, 7])).toBe(0);
		expect(similarity([], [1])).toBe(0);
	});
});

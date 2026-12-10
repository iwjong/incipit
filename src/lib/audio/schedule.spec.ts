import { describe, expect, it } from 'vitest';
import type { Excerpt } from '../content/types.ts';
import { audible, noteKey, panFor, plan } from './schedule.ts';
import { INSTRUMENTS, sampleUrls } from './instruments.ts';
import { SAMPLED_NOTES } from './samples.generated.ts';
import { INSTRUMENT_RANGES } from '../config.ts';

const excerpt = (voices: Excerpt['voices'], tempoBpm = 60): Excerpt => ({
	id: 'x',
	workId: 'bwv-0001',
	measures: [1, 2],
	role: 'opening',
	difficulty: 1,
	tempoBpm,
	timeSig: [4, 4],
	durationSec: 8,
	instrument: 'harpsichord',
	voices,
	source: { file: 'x.mid', origin: 'Test', url: 'https://example.org/', license: 'Public Domain' },
	score: 1
});

describe('plan', () => {
	it('turns beats into seconds at the excerpt tempo', () => {
		const p = plan(
			excerpt(
				[
					{
						name: 'a',
						notes: [
							{ t: 0, d: 1, midi: 60 },
							{ t: 2, d: 0.5, midi: 62 }
						]
					}
				],
				120
			),
			48
		);
		expect(p.notes.map((n) => [n.time, n.duration])).toEqual([
			[0, 0.5],
			[1, 0.25]
		]);
		expect(p.length).toBe(1.25);
		expect(p.dropped).toBe(0);
	});
	it('caps simultaneous notes, dropping inner voices before outer ones', () => {
		const chord = (midi: number) => ({ name: `v${midi}`, notes: [{ t: 0, d: 4, midi }] });
		const p = plan(excerpt([chord(72), chord(67), chord(64), chord(48)]), 2);
		expect(p.notes.map((n) => n.midi).sort()).toEqual([48, 72]);
		expect(p.dropped).toBe(2);
	});
	it('frees capacity when notes end', () => {
		const p = plan(
			excerpt([
				{
					name: 'a',
					notes: [
						{ t: 0, d: 1, midi: 60 },
						{ t: 1, d: 1, midi: 62 }
					]
				},
				{ name: 'b', notes: [{ t: 1, d: 1, midi: 50 }] }
			]),
			2
		);
		expect(p.dropped).toBe(0);
	});
});

describe('voice modes and pan', () => {
	it('solo wins over on; mute silences', () => {
		expect(audible(['on', 'on', 'mute'])).toEqual([true, true, false]);
		expect(audible(['solo', 'on', 'mute'])).toEqual([true, false, false]);
		expect(audible(['solo', 'solo', 'on'])).toEqual([true, true, false]);
	});
	it('spreads voices from left to right, centered for one voice', () => {
		expect(panFor(0, 1)).toBe(0);
		expect([panFor(0, 3), panFor(1, 3), panFor(2, 3)]).toEqual([-0.3, 0, 0.3]);
	});
	it('keys notes by voice and index', () => {
		expect(noteKey(2, 7)).toBe('2:7');
	});
});

describe('instruments', () => {
	it('has samples for every instrument, the voice substitute on organ', () => {
		for (const [id, def] of Object.entries(INSTRUMENTS)) {
			expect(Object.keys(sampleUrls(id as keyof typeof INSTRUMENTS)).length).toBeGreaterThan(3);
			expect(def.substitute).toBe(id === 'voice');
		}
		expect(INSTRUMENTS.voice.samples).toBe('organ');
	});
	it('samples no more than half an octave from any note in the playback range', () => {
		for (const [id, def] of Object.entries(INSTRUMENTS)) {
			const notes = SAMPLED_NOTES[def.samples];
			const [lo, hi] = INSTRUMENT_RANGES[id as keyof typeof INSTRUMENT_RANGES];
			for (let midi = lo; midi <= hi; midi++) {
				const gap = Math.min(...notes.map((n) => Math.abs(n - midi)));
				// Two exceptions, decided by the owner (2026-12-09 and 2026-12-10): the 16-foot pedal
				// octave of the organ (C1 to B1) and the octave of its 4-foot and 2-foot stops (above
				// C7, up to C8) have no samples and play from the nearest ones, up to an octave away.
				const limit = id === 'organ' && (midi < 36 || midi > 96) ? 12 : 6;
				expect(gap, `${id} note ${midi}`).toBeLessThanOrEqual(limit);
			}
		}
	});
});

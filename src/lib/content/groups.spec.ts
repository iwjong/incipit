import { describe, expect, it } from 'vitest';
import { chapters, numberQuestion } from './groups.ts';

function seeded(seed: number) {
	return () => {
		seed = (seed + 0x6d2b79f5) | 0;
		let x = Math.imul(seed ^ (seed >>> 15), 1 | seed);
		x = (x + Math.imul(x ^ (x >>> 7), 61 | x)) ^ x;
		return ((x ^ (x >>> 14)) >>> 0) / 4294967296;
	};
}

describe('BWV number groups', () => {
	it('keeps every group inside its chapter, in order and without overlap', () => {
		for (const c of chapters) {
			let last = c.from - 1;
			for (const g of c.groups) {
				expect(g.from, `${g.name} starts in ${c.name}`).toBeGreaterThan(last);
				expect(g.to).toBeGreaterThanOrEqual(g.from);
				expect(g.to, `${g.name} ends in ${c.name}`).toBeLessThanOrEqual(c.to);
				last = g.to;
			}
		}
	});

	it('asks a number with three different options, one of them right', () => {
		for (let seed = 0; seed < 200; seed++) {
			const q = numberQuestion(chapters, seeded(seed));
			expect(new Set(q.options).size).toBe(3);
			expect(q.options).toContain(q.answer.name);
			const n = Number(q.number.replace('Anh. ', ''));
			expect(n).toBeGreaterThanOrEqual(q.answer.from);
			expect(n).toBeLessThanOrEqual(q.answer.to);
		}
	});

	it('offers neighbours as wrong options', () => {
		const names = chapters.flatMap((c) => c.groups).map((g) => g.name);
		for (let seed = 0; seed < 200; seed++) {
			const q = numberQuestion(chapters, seeded(seed));
			if (q.answer.name !== 'Cello Suites') continue;
			const at = names.indexOf('Cello Suites');
			for (const o of q.options) expect(Math.abs(names.indexOf(o) - at)).toBeLessThanOrEqual(3);
		}
	});
});

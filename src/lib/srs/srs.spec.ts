import { describe, expect, it } from 'vitest';
import { SRS } from '../config.ts';
import { difficultiesFor, levelOf, quality, sm2, type CardState } from './scheduler.ts';
import {
	buildSession,
	chooseWorks,
	movementOptions,
	normalizeNumber,
	numberDistractors,
	numberMatches,
	pickExcerpt,
	workByNumber,
	workDistractors,
	type SessionExcerpt,
	type SessionWork,
	type WorkProgress
} from './session.ts';
import { dayKey, streak } from './streak.ts';

const DAY = 86_400_000;
const NOW = new Date(2026, 11, 8, 12).getTime();

/** Deterministic random numbers (mulberry32). */
function seeded(seed: number) {
	return () => {
		seed = (seed + 0x6d2b79f5) | 0;
		let x = Math.imul(seed ^ (seed >>> 15), 1 | seed);
		x = (x + Math.imul(x ^ (x >>> 7), 61 | x)) ^ x;
		return ((x ^ (x >>> 14)) >>> 0) / 4294967296;
	};
}

const ex = (id: string, difficulty: 1 | 2 | 3, movement = 'I'): SessionExcerpt => ({
	id,
	difficulty,
	movement
});

function work(id: string, number: string, section: string, extra: Partial<SessionWork> = {}) {
	return {
		id,
		number,
		altNumbers: [],
		title: `Work ${number}`,
		section,
		movements: [],
		excerpts: [ex(`${id}-a`, 1), ex(`${id}-b`, 2), ex(`${id}-c`, 3)],
		...extra
	} satisfies SessionWork;
}

const WORKS: SessionWork[] = [
	work('w772', '772', 'Keyboard'),
	work('w846', '846', 'Keyboard'),
	work('w988', '988', 'Keyboard'),
	work('w1006', '1006', 'Chamber music', { altNumbers: ['1006.1'] }),
	work('w1007', '1007', 'Chamber music'),
	work('wanh', 'Anh. 114', 'Appendix (Anhang)')
];
const SECTIONS = [
	{ from: 772, to: 994, label: 'Keyboard' },
	{ from: 1001, to: 1040, label: 'Chamber music' },
	{ series: 'Anh.', from: 1, to: 213, label: 'Appendix (Anhang)' }
];

function state(partial: Partial<CardState>): CardState {
	return {
		repetitions: 1,
		lapses: 0,
		ease: 2.5,
		intervalDays: 1,
		due: NOW,
		lastReview: NOW - DAY,
		lastGrade: 'full',
		...partial
	};
}

const progress = (workId: string, card: Partial<CardState>, heard = {}): WorkProgress => ({
	workId,
	card: state(card),
	heard,
	best: 1
});

describe('SM-2 scheduler', () => {
	it('maps grades to SM-2 quality, typed numbers highest', () => {
		expect(quality({ grade: 'full', difficulty: 1, typed: true })).toBe(5);
		expect(quality({ grade: 'full', difficulty: 1, typed: false })).toBe(4);
		expect(quality({ grade: 'work', difficulty: 1, typed: false })).toBe(3);
		expect(quality({ grade: 'wrong', difficulty: 1, typed: false })).toBe(1);
	});

	it('grows intervals 1, 6, then by ease', () => {
		const a = { grade: 'full', difficulty: 1, typed: true } as const;
		const s1 = sm2.review(undefined, a, NOW);
		expect(s1.intervalDays).toBe(1);
		expect(s1.due).toBe(NOW + DAY);
		const s2 = sm2.review(s1, a, NOW);
		expect(s2.intervalDays).toBe(6);
		const s3 = sm2.review(s2, a, NOW);
		expect(s3.intervalDays).toBe(Math.round(6 * s3.ease));
		expect(s3.ease).toBeCloseTo(2.8);
	});

	it('restarts a lapse at one day and lowers ease, never below the floor', () => {
		let s = sm2.review(undefined, { grade: 'full', difficulty: 1, typed: false }, NOW);
		for (let i = 0; i < 10; i++)
			s = sm2.review(s, { grade: 'wrong', difficulty: 1, typed: false }, NOW);
		expect(s.repetitions).toBe(0);
		expect(s.intervalDays).toBe(1);
		expect(s.lapses).toBe(10);
		expect(s.ease).toBe(SRS.minEase);
	});

	it('counts a right answer on a harder excerpt more', () => {
		const prev = state({ repetitions: 2, intervalDays: 6 });
		const easy = sm2.review(prev, { grade: 'full', difficulty: 1, typed: false }, NOW);
		const hard = sm2.review(prev, { grade: 'full', difficulty: 3, typed: false }, NOW);
		expect(hard.intervalDays).toBeGreaterThan(easy.intervalDays);
	});

	it('derives the level and the allowed excerpt difficulties', () => {
		expect(levelOf(undefined)).toBe('new');
		expect(levelOf(state({ lastGrade: 'wrong', intervalDays: 30 }))).toBe('missed');
		expect(levelOf(state({ intervalDays: 6 }))).toBe('learning');
		expect(levelOf(state({ intervalDays: SRS.knownDays }))).toBe('known');
		expect(difficultiesFor('new')).toEqual([1]);
		expect(difficultiesFor('missed')).toEqual([1]);
		expect(difficultiesFor('learning')).toEqual([1, 2]);
		expect(difficultiesFor('known')).toEqual([2, 3]);
	});
});

describe('excerpt choice by level', () => {
	const excerpts = [ex('a', 1), ex('b', 2), ex('c', 2), ex('d', 3)];

	it('gives new and missed works the opening', () => {
		expect(pickExcerpt(excerpts, 'new').id).toBe('a');
		expect(pickExcerpt(excerpts, 'missed', { a: NOW }).id).toBe('a');
	});

	it('prefers the excerpt heard least recently', () => {
		expect(pickExcerpt(excerpts, 'learning', { a: NOW, b: NOW - 5 }).id).toBe('c');
		expect(pickExcerpt(excerpts, 'known', { b: NOW, c: NOW - 9, d: NOW - 1 }).id).toBe('c');
	});

	it('falls back to the deepest easier excerpt when none fits the level', () => {
		expect(pickExcerpt([ex('a', 1), ex('b', 2)], 'known', { b: NOW }).id).toBe('b');
		expect(pickExcerpt([ex('a', 1)], 'known').id).toBe('a');
	});
});

describe('answer options', () => {
	it('takes work distractors from the same section first', () => {
		const ids = workDistractors(WORKS[0], WORKS, seeded(1));
		expect(ids).toHaveLength(3);
		expect(ids.slice(0, 2).sort()).toEqual(['w846', 'w988']);
		expect(ids).not.toContain('w772');
	});

	it('never offers a right number as a distractor, and stays in the section range', () => {
		for (let seed = 0; seed < 30; seed++) {
			const nums = numberDistractors(WORKS[3], WORKS, SECTIONS, seeded(seed));
			expect(nums).toHaveLength(3);
			expect(nums).toContain('1007');
			expect(nums).not.toContain('1006');
			expect(nums).not.toContain('1006.1');
			for (const n of nums) expect(Number(n)).toBeGreaterThanOrEqual(1001);
		}
		const anh = numberDistractors(WORKS[5], WORKS, SECTIONS, seeded(3));
		expect(anh.every((n) => /^Anh\. \d+$/.test(n) && n !== 'Anh. 114')).toBe(true);
	});

	it('accepts typed numbers loosely, including BWV3 numbers', () => {
		expect(normalizeNumber(' BWV 846 ')).toBe('846');
		expect(numberMatches(WORKS[5], 'anh 114')).toBe(true);
		expect(numberMatches(WORKS[5], 'Anh. 114')).toBe(true);
		expect(numberMatches(WORKS[3], '1006.1')).toBe(true);
		expect(numberMatches(WORKS[3], '10061')).toBe(false);
		expect(numberMatches(WORKS[3], '')).toBe(false);
	});

	it('finds the work a chosen number belongs to, for feedback on a wrong number', () => {
		expect(workByNumber(WORKS, 'Anh. 114')).toBe(WORKS[5]);
		expect(workByNumber(WORKS, 'bwv 1006.1')).toBe(WORKS[3]);
		expect(workByNumber(WORKS, '9999')).toBeUndefined();
		expect(workByNumber(WORKS, '')).toBeUndefined();
	});

	it('asks for the movement only for deep excerpts of multi-movement works', () => {
		const w = work('x', '1', 'S', {
			movements: ['Prelude', 'Fugue'],
			excerpts: [ex('p', 1, 'Prelude'), ex('f', 2, 'Fugue')]
		});
		expect(movementOptions(w, w.excerpts[0], seeded(1))).toBeNull();
		expect(movementOptions(w, w.excerpts[1], seeded(1))?.sort()).toEqual(['Fugue', 'Prelude']);
		const single = work('y', '2', 'S', { excerpts: [ex('a', 1, 'Menuet'), ex('b', 2, 'Menuet')] });
		expect(movementOptions(single, single.excerpts[1], seeded(1))).toBeNull();
	});
});

describe('session', () => {
	const settings = { cardsPerSession: 10, maxNewPerSession: 3 };

	it('starts a first session with at most the new-work limit', () => {
		const cards = buildSession(WORKS, SECTIONS, new Map(), settings, NOW, seeded(4));
		expect(cards).toHaveLength(3);
		for (const c of cards) {
			expect(c.excerpt.difficulty).toBe(1);
			expect(c.workOptions).toContain(c.workId);
			expect(new Set(c.workOptions).size).toBe(4);
			expect(new Set(c.numberOptions).size).toBe(4);
		}
	});

	it('puts due reviews first, then new works, then works ahead of time; one card per work', () => {
		const p = new Map([
			['w772', progress('w772', { due: NOW - 2 * DAY })],
			['w846', progress('w846', { due: NOW - DAY })],
			['w988', progress('w988', { due: NOW + 3 * DAY })]
		]);
		const small = { cardsPerSession: 4, maxNewPerSession: 1 };
		const chosen = chooseWorks(WORKS, p, small, NOW, seeded(2)).map((w) => w.id);
		expect(chosen.slice(0, 2)).toEqual(['w772', 'w846']);
		expect(['w1006', 'w1007', 'wanh']).toContain(chosen[2]);
		expect(chosen[3]).toBe('w988');
		const all = chooseWorks(WORKS, p, settings, NOW, seeded(2));
		expect(new Set(all.map((w) => w.id)).size).toBe(all.length);
	});

	it('is deterministic for the same random source', () => {
		const a = buildSession(WORKS, SECTIONS, new Map(), settings, NOW, seeded(9));
		const b = buildSession(WORKS, SECTIONS, new Map(), settings, NOW, seeded(9));
		expect(a).toEqual(b);
	});
});

describe('streak', () => {
	const day = (offset: number) => dayKey(NOW + offset * DAY);

	it('counts consecutive days ending today or yesterday', () => {
		expect(streak([], NOW)).toBe(0);
		expect(streak([day(0)], NOW)).toBe(1);
		expect(streak([day(-1), day(-2)], NOW)).toBe(2);
		expect(streak([day(0), day(-1), day(-2), day(-4)], NOW)).toBe(3);
	});

	it('resets after a missed day', () => {
		expect(streak([day(-2), day(-3)], NOW)).toBe(0);
	});

	it('crosses month and year ends', () => {
		const jan1 = new Date(2027, 0, 1, 9).getTime();
		expect(streak(['2026-12-30', '2026-12-31', '2027-01-01'], jan1)).toBe(3);
	});
});

describe('map levels', () => {
	it('fills heard, learned and mastered', async () => {
		const { mapLevel, countLevels } = await import('./levels.ts');
		expect(mapLevel(undefined)).toBe(0);
		expect(mapLevel(progress('w', { repetitions: 1 }))).toBe(1);
		expect(mapLevel(progress('w', { repetitions: 2 }))).toBe(2);
		expect(mapLevel(progress('w', { repetitions: 3, lastGrade: 'wrong' }))).toBe(1);
		expect(mapLevel({ ...progress('w', { repetitions: 0, lastGrade: 'wrong' }), best: 3 })).toBe(3);
		expect(countLevels([0, 1, 2, 3, 3])).toEqual({ total: 5, heard: 4, learned: 3, mastered: 2 });
	});
});

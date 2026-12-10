import { describe, expect, it } from 'vitest';
import { SRS } from '../config.ts';
import { difficultiesFor, levelOf, quality, sm2, type CardState } from './scheduler.ts';
import {
	buildCard,
	buildSession,
	chooseWorks,
	gradeOf,
	pickExcerpt,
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
		scoring: '',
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
	it('takes work distractors from the most similar works, nearest numbers first', () => {
		// For 772 the four best candidates are its two section mates, then 1006 and 1007.
		for (let seed = 0; seed < 20; seed++) {
			const ids = workDistractors(WORKS[0], WORKS, seeded(seed));
			expect(ids).toHaveLength(2);
			for (const id of ids) expect(['w846', 'w988', 'w1006', 'w1007']).toContain(id);
		}
	});

	it('keeps to works for the same instruments when there are enough of them', () => {
		const violin = (id: string, n: string) =>
			work(id, n, 'Chamber music', { scoring: 'Solo violin' });
		const all = [
			...WORKS,
			violin('v1', '1001'),
			violin('v2', '1002'),
			violin('v3', '1003'),
			violin('v4', '1004'),
			violin('v5', '1005')
		];
		for (let seed = 0; seed < 20; seed++) {
			const ids = workDistractors(all.at(-1)!, all, seeded(seed));
			for (const id of ids) expect(['v1', 'v2', 'v3', 'v4']).toContain(id);
		}
	});

	it('grades one tap: the right work is full, anything else wrong', () => {
		const card = buildCard(WORKS[0], WORKS, undefined, seeded(1));
		expect(gradeOf(card, 'w772')).toBe('full');
		expect(gradeOf(card, 'w846')).toBe('wrong');
	});
});

describe('session', () => {
	const settings = { cardsPerSession: 10, maxNewPerSession: 3 };

	it('starts a first session with at most the new-work limit', () => {
		const cards = buildSession(WORKS, new Map(), settings, NOW, seeded(4));
		expect(cards).toHaveLength(3);
		for (const c of cards) {
			expect(c.excerpt.difficulty).toBe(1);
			expect(c.options).toContain(c.workId);
			expect(new Set(c.options).size).toBe(3);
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
		const a = buildSession(WORKS, new Map(), settings, NOW, seeded(9));
		const b = buildSession(WORKS, new Map(), settings, NOW, seeded(9));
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

describe('often missed', () => {
	it('lists the works with wrong answers, most misses first, then the latest review', async () => {
		const { oftenMissed } = await import('./levels.ts');
		const p = new Map([
			['w772', progress('w772', { lapses: 1, lastReview: NOW - DAY })],
			['w846', progress('w846', { lapses: 3 })],
			['w988', progress('w988', { lapses: 0 })],
			['w1006', progress('w1006', { lapses: 1, lastReview: NOW })],
			['w1007', progress('w1007', { lapses: 2 })]
		]);
		const got = oftenMissed(WORKS, p, 3);
		expect(got.map((x) => [x.work.id, x.misses])).toEqual([
			['w846', 3],
			['w1007', 2],
			['w1006', 1]
		]);
		expect(oftenMissed(WORKS, new Map(), 3)).toEqual([]);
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

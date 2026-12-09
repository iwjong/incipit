/**
 * Builds a session (brief section 8): up to N cards mixing due reviews and new works (at most M
 * new), one card per work. Each card carries its excerpt, chosen by the user's level on the work,
 * and the answer options. Pure: pass `now` and `random` so tests are deterministic.
 */
import { SRS } from '../config.ts';
import {
	difficultiesFor,
	isDue,
	levelOf,
	type CardState,
	type Difficulty,
	type Grade,
	type Level
} from './scheduler.ts';

export interface SessionExcerpt {
	id: string;
	difficulty: Difficulty;
	movement: string;
}

export interface SessionWork {
	id: string;
	/** Display number without the catalog prefix: "846", "Anh. 114". */
	number: string;
	/** Other numbers that count as right (BWV3 numbers). */
	altNumbers: readonly string[];
	title: string;
	section: string;
	movements: readonly string[];
	excerpts: readonly SessionExcerpt[];
}

export interface SectionRange {
	series?: string;
	from: number;
	to: number;
	label: string;
}

export interface WorkProgress {
	workId: string;
	card: CardState;
	/** Excerpt id → epoch ms when it was last heard. */
	heard: Record<string, number>;
	/** Highest difficulty answered with the right work (0 = none). For the map: 3 = mastered. */
	best: 0 | Difficulty;
}

export interface Card {
	workId: string;
	excerpt: SessionExcerpt;
	level: Level;
	/** Four work ids, shuffled, one of them right. */
	workOptions: string[];
	/** Four catalog numbers, shuffled, one of them right. */
	numberOptions: string[];
	/** Movement step for deep excerpts of multi-movement works; null when not asked. */
	movementOptions: string[] | null;
}

/** What the user answered on one card. */
export interface AnswerResult {
	grade: Grade;
	/** The number was typed, not chosen. */
	typed: boolean;
	chosenWorkId: string;
	/** The number the user chose or typed, as entered; null when the number step was not reached. */
	chosenNumber: string | null;
	/** Null when the movement step was not asked. */
	movementRight: boolean | null;
	/** The movement the user chose; null when the movement step was not asked. */
	chosenMovement: string | null;
}

/** What the user picked, shown beside the right answer when the two differ. */
export interface Chosen {
	/** As shown: "BWV 847", or the raw text the user typed when it is no catalog number. */
	number: string;
	/** Title of the work that number belongs to; empty when the app has no such work. */
	title: string;
	key?: string;
}

export interface SessionSettings {
	cardsPerSession: number;
	maxNewPerSession: number;
}

export type Random = () => number;

export function shuffle<T>(items: readonly T[], random: Random): T[] {
	const out = [...items];
	for (let i = out.length - 1; i > 0; i--) {
		const j = Math.floor(random() * (i + 1));
		[out[i], out[j]] = [out[j], out[i]];
	}
	return out;
}

/** Split "Anh. 114" into its series and number. */
export function parseNumber(value: string): { series: string; n: number } | null {
	const m = /^\s*(Anh\.)?\s*(\d+)/i.exec(value);
	return m ? { series: m[1] ? 'Anh.' : '', n: Number(m[2]) } : null;
}

/** Normalise a typed catalog number: "BWV 846", "bwv846", "anh 114". */
export function normalizeNumber(value: string): string {
	return value
		.toLowerCase()
		.replace(/bwv/g, '')
		.replace(/anh\.?/g, 'anh')
		.replace(/\s+/g, '');
}

export function numberMatches(work: SessionWork, typed: string): boolean {
	const answer = normalizeNumber(typed);
	return (
		answer !== '' && [work.number, ...work.altNumbers].some((n) => normalizeNumber(n) === answer)
	);
}

/** The work a catalog number belongs to, if the app has it. For feedback on a wrong number. */
export function workByNumber<W extends SessionWork>(
	all: readonly W[],
	value: string
): W | undefined {
	return all.find((w) => numberMatches(w, value));
}

/**
 * Pick the excerpt for a work at the user's level, preferring the one heard least recently.
 * When the work has no excerpt at the allowed difficulties, take the nearest easier one.
 */
export function pickExcerpt(
	excerpts: readonly SessionExcerpt[],
	level: Level,
	heard: Record<string, number> = {}
): SessionExcerpt {
	const allowed = difficultiesFor(level);
	let pool = excerpts.filter((e) => allowed.includes(e.difficulty));
	if (!pool.length) {
		const max = Math.max(...allowed);
		const easier = excerpts.filter((e) => e.difficulty <= max);
		const top = Math.max(...easier.map((e) => e.difficulty));
		pool = easier.length ? easier.filter((e) => e.difficulty === top) : [...excerpts];
	}
	// Stable sort: never heard first, then least recently heard; ties keep manifest order.
	return [...pool].sort((a, b) => (heard[a.id] ?? -1) - (heard[b.id] ?? -1))[0];
}

/** Three wrong works: same catalog section first, then the rest. */
export function workDistractors(
	work: SessionWork,
	all: readonly SessionWork[],
	random: Random
): string[] {
	const others = all.filter((w) => w.id !== work.id);
	const same = shuffle(
		others.filter((w) => w.section === work.section),
		random
	);
	const rest = shuffle(
		others.filter((w) => w.section !== work.section),
		random
	);
	return [...same, ...rest].slice(0, SRS.options - 1).map((w) => w.id);
}

/**
 * Three wrong numbers: other works' numbers in the same section first, then numbers near the
 * right one inside the section's range. A distractor never equals a number that counts as right.
 */
export function numberDistractors(
	work: SessionWork,
	all: readonly SessionWork[],
	sections: readonly SectionRange[],
	random: Random
): string[] {
	const right = new Set([work.number, ...work.altNumbers].map(normalizeNumber));
	const picked: string[] = [];
	const add = (n: string) => {
		if (!right.has(normalizeNumber(n)) && !picked.includes(n)) picked.push(n);
	};
	for (const w of shuffle(
		all.filter((w) => w.section === work.section && w.id !== work.id),
		random
	))
		add(w.number);

	const parsed = parseNumber(work.number);
	if (parsed) {
		const range = sections.find(
			(s) => (s.series ?? '') === parsed.series && parsed.n >= s.from && parsed.n <= s.to
		);
		const from = range?.from ?? 1;
		const to = range?.to ?? parsed.n + 20;
		const near: number[] = [];
		for (let d = 1; d <= 20; d++) near.push(parsed.n - d, parsed.n + d);
		for (const n of shuffle(
			near.filter((n) => n >= from && n <= to),
			random
		))
			add(parsed.series ? `${parsed.series} ${n}` : String(n));
	}
	return picked.slice(0, SRS.options - 1);
}

export function movementOptions(
	work: SessionWork,
	excerpt: SessionExcerpt,
	random: Random
): string[] | null {
	if (excerpt.difficulty < 2) return null;
	const names = [...new Set([...work.movements, ...work.excerpts.map((e) => e.movement)])];
	if (names.length < 2) return null;
	const wrong = shuffle(
		names.filter((n) => n !== excerpt.movement),
		random
	).slice(0, SRS.options - 1);
	return shuffle([excerpt.movement, ...wrong], random);
}

export function buildCard(
	work: SessionWork,
	all: readonly SessionWork[],
	sections: readonly SectionRange[],
	progress: WorkProgress | undefined,
	random: Random
): Card {
	const level = levelOf(progress?.card);
	const excerpt = pickExcerpt(work.excerpts, level, progress?.heard);
	return {
		workId: work.id,
		excerpt,
		level,
		workOptions: shuffle([work.id, ...workDistractors(work, all, random)], random),
		numberOptions: shuffle(
			[work.number, ...numberDistractors(work, all, sections, random)],
			random
		),
		movementOptions: movementOptions(work, excerpt, random)
	};
}

/** Works due now, most overdue first. */
export function dueWorks(
	works: readonly SessionWork[],
	progress: ReadonlyMap<string, WorkProgress>,
	now: number
): SessionWork[] {
	return works
		.filter((w) => {
			const p = progress.get(w.id);
			return p && isDue(p.card, now);
		})
		.sort((a, b) => progress.get(a.id)!.card.due - progress.get(b.id)!.card.due);
}

/**
 * Choose the works for a session: due reviews first, then up to `maxNewPerSession` new works,
 * then, if the session is still short, works reviewed ahead of time (soonest due first).
 */
export function chooseWorks(
	works: readonly SessionWork[],
	progress: ReadonlyMap<string, WorkProgress>,
	settings: SessionSettings,
	now: number,
	random: Random
): SessionWork[] {
	const size = settings.cardsPerSession;
	const due = dueWorks(works, progress, now);
	const fresh = shuffle(
		works.filter((w) => !progress.has(w.id)),
		random
	);
	const ahead = works
		.filter((w) => progress.has(w.id) && !isDue(progress.get(w.id)!.card, now))
		.sort((a, b) => progress.get(a.id)!.card.due - progress.get(b.id)!.card.due);
	const chosen = due.slice(0, size);
	chosen.push(...fresh.slice(0, Math.min(settings.maxNewPerSession, size - chosen.length)));
	chosen.push(...ahead.slice(0, size - chosen.length));
	return chosen;
}

export function buildSession(
	works: readonly SessionWork[],
	sections: readonly SectionRange[],
	progress: ReadonlyMap<string, WorkProgress>,
	settings: SessionSettings,
	now: number,
	random: Random = Math.random
): Card[] {
	const chosen = shuffle(chooseWorks(works, progress, settings, now, random), random);
	return chosen.map((w) => buildCard(w, works, sections, progress.get(w.id), random));
}

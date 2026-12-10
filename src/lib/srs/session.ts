/**
 * Builds a session (brief section 8): up to N cards mixing due reviews and new works (at most M
 * new), one card per work. Each card carries its excerpt, chosen by the user's level on the work,
 * and one question with its options. Pure: pass `now` and `random` so tests are deterministic.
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

/** What a card asks: the name of the work, or its catalog number. */
export type QuestionKind = 'work' | 'number';

export interface Card {
	workId: string;
	excerpt: SessionExcerpt;
	level: Level;
	/** One question per card, answered with one tap. */
	kind: QuestionKind;
	/** Work ids, shuffled, one of them right. Shown as titles or as numbers, by `kind`. */
	options: string[];
}

/** What the user answered on one card. */
export interface AnswerResult {
	grade: Grade;
	kind: QuestionKind;
	chosenWorkId: string;
}

/** What can be played on the back of a card: the wrong choice, the excerpt heard, the opening. */
export type Heard = 'chosen' | 'answer' | 'opening';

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

/** The wrong options: works of the same catalog section first, then the rest. */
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
 * A new or missed work is asked by name, a well-known one by number, and one being learned
 * by either. Every option is a work of the app, so a wrong choice can be played back.
 */
export function questionKind(level: Level, random: Random): QuestionKind {
	if (level === 'known') return 'number';
	if (level === 'learning') return random() < 0.5 ? 'work' : 'number';
	return 'work';
}

/** One tap answers the card: right on the number is the full grade, right on the name the work grade. */
export function gradeOf(card: Card, chosenWorkId: string): Grade {
	if (chosenWorkId !== card.workId) return 'wrong';
	return card.kind === 'number' ? 'full' : 'work';
}

export function buildCard(
	work: SessionWork,
	all: readonly SessionWork[],
	progress: WorkProgress | undefined,
	random: Random
): Card {
	const level = levelOf(progress?.card);
	return {
		workId: work.id,
		excerpt: pickExcerpt(work.excerpts, level, progress?.heard),
		level,
		kind: questionKind(level, random),
		options: shuffle([work.id, ...workDistractors(work, all, random)], random)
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
	progress: ReadonlyMap<string, WorkProgress>,
	settings: SessionSettings,
	now: number,
	random: Random = Math.random
): Card[] {
	const chosen = shuffle(chooseWorks(works, progress, settings, now, random), random);
	return chosen.map((w) => buildCard(w, works, progress.get(w.id), random));
}

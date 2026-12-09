/**
 * Spaced repetition (brief section 8). The scheduler tracks the work, not the excerpt.
 *
 * Classic SM-2 (Wozniak 1990) behind a small interface, so FSRS can replace it later:
 *   quality q in 0..5; q < 3 is a lapse (repetitions restart, interval 1 day);
 *   EF' = max(1.3, EF + 0.1 - (5 - q) * (0.08 + (5 - q) * 0.02));
 *   interval: 1 day, then 6 days, then previous * EF.
 * Our grades map to q in config (`SRS.quality`). A correct answer on a harder excerpt
 * multiplies the new interval by `SRS.difficultyBonus`.
 */
import { SRS } from '../config.ts';

export type Grade = 'full' | 'work' | 'wrong';
export type Difficulty = 1 | 2 | 3;

export interface Answer {
	grade: Grade;
	/** Difficulty of the excerpt that was heard. */
	difficulty: Difficulty;
	/** The number was typed, not chosen (bonus). */
	typed: boolean;
}

export interface CardState {
	repetitions: number;
	lapses: number;
	ease: number;
	intervalDays: number;
	/** Epoch ms when the work is next due. */
	due: number;
	lastReview: number;
	lastGrade: Grade;
}

export interface Scheduler {
	review(prev: CardState | undefined, answer: Answer, now: number): CardState;
}

const DAY = 24 * 60 * 60 * 1000;

export function quality(answer: Answer): number {
	if (answer.grade === 'wrong') return SRS.quality.wrong;
	if (answer.grade === 'work') return SRS.quality.work;
	return answer.typed ? SRS.quality.typed : SRS.quality.full;
}

export const sm2: Scheduler = {
	review(prev, answer, now) {
		const q = quality(answer);
		const ease = Math.max(
			SRS.minEase,
			(prev?.ease ?? SRS.initialEase) + 0.1 - (5 - q) * (0.08 + (5 - q) * 0.02)
		);
		let repetitions: number;
		let intervalDays: number;
		if (q < 3) {
			repetitions = 0;
			intervalDays = 1;
		} else {
			repetitions = (prev?.repetitions ?? 0) + 1;
			const base = repetitions === 1 ? 1 : repetitions === 2 ? 6 : (prev?.intervalDays ?? 1) * ease;
			intervalDays = Math.max(1, Math.round(base * SRS.difficultyBonus[answer.difficulty]));
		}
		return {
			repetitions,
			lapses: (prev?.lapses ?? 0) + (q < 3 ? 1 : 0),
			ease,
			intervalDays,
			due: now + intervalDays * DAY,
			lastReview: now,
			lastGrade: answer.grade
		};
	}
};

/** The user's level on a work, which decides how deep the excerpt may be. */
export type Level = 'new' | 'missed' | 'learning' | 'known';

export function levelOf(state: CardState | undefined): Level {
	if (!state) return 'new';
	if (state.lastGrade === 'wrong') return 'missed';
	return state.intervalDays >= SRS.knownDays ? 'known' : 'learning';
}

/** new or recently missed: 1; learning: 1 to 2; well known: 2 to 3. */
export function difficultiesFor(level: Level): readonly Difficulty[] {
	if (level === 'known') return [2, 3];
	if (level === 'learning') return [1, 2];
	return [1];
}

export function isDue(state: CardState, now: number): boolean {
	return state.due <= now;
}

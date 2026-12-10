/**
 * Catalog map fill levels (brief section 8): heard, learned, mastered (right on a
 * difficulty-3 excerpt). 0 means not heard yet.
 */
import { SRS } from '../config.ts';
import type { WorkProgress } from './session.ts';

export type MapLevel = 0 | 1 | 2 | 3;

export function mapLevel(progress: WorkProgress | undefined): MapLevel {
	if (!progress) return 0;
	if (progress.best === 3) return 3;
	const { repetitions, lastGrade } = progress.card;
	if (lastGrade !== 'wrong' && repetitions >= SRS.learnedRepetitions) return 2;
	return 1;
}

export interface LevelCounts {
	total: number;
	heard: number;
	learned: number;
	mastered: number;
}

/** Works at each level or above. */
export function countLevels(levels: readonly MapLevel[]): LevelCounts {
	return {
		total: levels.length,
		heard: levels.filter((l) => l >= 1).length,
		learned: levels.filter((l) => l >= 2).length,
		mastered: levels.filter((l) => l === 3).length
	};
}

/**
 * The works the user gets wrong most: most wrong answers first, then the most recently reviewed.
 * For Today, so the weak spots are in view before a session.
 */
export function oftenMissed<W extends { id: string }>(
	works: readonly W[],
	progress: ReadonlyMap<string, WorkProgress>,
	limit: number
): { work: W; misses: number }[] {
	return works
		.map((work) => ({ work, card: progress.get(work.id)?.card }))
		.filter((x) => (x.card?.lapses ?? 0) > 0)
		.sort((a, b) => b.card!.lapses - a.card!.lapses || b.card!.lastReview - a.card!.lastReview)
		.slice(0, limit)
		.map((x) => ({ work: x.work, misses: x.card!.lapses }));
}

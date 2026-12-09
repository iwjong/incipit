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

/**
 * Progress lives in IndexedDB through Dexie (brief section 2). Pages are prerendered, so the
 * database opens lazily on first use in the browser, never during the build.
 */
import { Dexie, type EntityTable } from 'dexie';
import type { Difficulty, Grade } from '../srs/scheduler.ts';
import type { WorkProgress } from '../srs/session.ts';

export interface ReviewRow {
	id: number;
	workId: string;
	excerptId: string;
	at: number;
	grade: Grade;
	difficulty: Difficulty;
	typed: boolean;
}

/** One completed session. Streak days come from here. */
export interface SessionRow {
	id: number;
	/** Local date, YYYY-MM-DD. */
	day: string;
	at: number;
	cards: number;
	correct: number;
}

export interface SettingRow {
	key: string;
	value: unknown;
}

export type IncipitDb = Dexie & {
	progress: EntityTable<WorkProgress, 'workId'>;
	reviews: EntityTable<ReviewRow, 'id'>;
	sessions: EntityTable<SessionRow, 'id'>;
	settings: EntityTable<SettingRow, 'key'>;
};

let instance: IncipitDb | null = null;

export function db(): IncipitDb {
	if (!instance) {
		instance = new Dexie('incipit') as IncipitDb;
		instance.version(1).stores({
			progress: 'workId, card.due',
			reviews: '++id, workId, at',
			sessions: '++id, day',
			settings: 'key'
		});
	}
	return instance;
}

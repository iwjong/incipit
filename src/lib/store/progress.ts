/** Reading and writing learning progress. All writes for one answer run in one transaction. */
import { sm2, type Answer, type Scheduler } from '../srs/scheduler.ts';
import type { WorkProgress } from '../srs/session.ts';
import { dayKey, streak } from '../srs/streak.ts';
import { BACKUP_FORMAT, BACKUP_VERSION, type Backup } from './backup.ts';
import { db } from './db.ts';
import { loadSettings } from './settings.ts';

export const scheduler: Scheduler = sm2;

export async function loadProgress(): Promise<Map<string, WorkProgress>> {
	const rows = await db().progress.toArray();
	return new Map(rows.map((p) => [p.workId, p]));
}

/** The progress row after one answer. Pure, so the session screen can show it right away. */
export function applyAnswer(
	prev: WorkProgress | undefined,
	workId: string,
	excerptId: string,
	answer: Answer,
	now: number
): WorkProgress {
	const best = prev?.best ?? 0;
	return {
		workId,
		card: scheduler.review(prev?.card, answer, now),
		heard: { ...prev?.heard, [excerptId]: now },
		best: answer.grade !== 'wrong' && answer.difficulty > best ? answer.difficulty : best
	};
}

export async function recordAnswer(
	workId: string,
	excerptId: string,
	answer: Answer,
	now = Date.now()
): Promise<WorkProgress> {
	const d = db();
	return d.transaction('rw', d.progress, d.reviews, async () => {
		const next = applyAnswer(await d.progress.get(workId), workId, excerptId, answer, now);
		await d.progress.put(next);
		await d.reviews.add({ workId, excerptId, at: now, ...answer });
		return next;
	});
}

/** Record a completed session; its day counts toward the streak. */
export async function recordSession(
	cards: number,
	correct: number,
	now = Date.now()
): Promise<void> {
	await db().sessions.add({ day: dayKey(now), at: now, cards, correct });
}

export async function currentStreak(now = Date.now()): Promise<number> {
	const days = (await db().sessions.orderBy('day').uniqueKeys()) as string[];
	return streak(days, now);
}

export async function exportBackup(now = Date.now()): Promise<Backup> {
	const d = db();
	return d.transaction('r', [d.progress, d.reviews, d.sessions, d.settings], async () => ({
		format: BACKUP_FORMAT,
		version: BACKUP_VERSION,
		exportedAt: new Date(now).toISOString(),
		progress: await d.progress.toArray(),
		reviews: await d.reviews.toArray(),
		sessions: await d.sessions.toArray(),
		settings: await loadSettings()
	}));
}

/** Replace all progress with a parsed backup. */
export async function importBackup(backup: Backup): Promise<void> {
	const d = db();
	await d.transaction('rw', [d.progress, d.reviews, d.sessions, d.settings], async () => {
		await Promise.all([
			d.progress.clear(),
			d.reviews.clear(),
			d.sessions.clear(),
			d.settings.clear()
		]);
		await d.progress.bulkPut(backup.progress);
		await d.reviews.bulkPut(backup.reviews);
		await d.sessions.bulkPut(backup.sessions);
		await d.settings.bulkPut(
			Object.entries(backup.settings as unknown as Record<string, unknown>).map(([key, value]) => ({
				key,
				value
			}))
		);
	});
}

import { describe, expect, it } from 'vitest';
import { BACKUP_FORMAT, BackupError, parseBackup } from './backup.ts';
import { applyAnswer } from './progress.ts';
import { DEFAULT_SETTINGS } from './settings.ts';

const NOW = Date.UTC(2026, 11, 8);

function sample() {
	const p = applyAnswer(
		undefined,
		'bwv-0846',
		'bwv-0846-prelude-m1',
		{
			grade: 'full',
			difficulty: 1,
			typed: false
		},
		NOW
	);
	return {
		format: BACKUP_FORMAT,
		version: 1,
		exportedAt: new Date(NOW).toISOString(),
		progress: [p],
		reviews: [
			{
				id: 1,
				workId: 'bwv-0846',
				excerptId: 'bwv-0846-prelude-m1',
				at: NOW,
				grade: 'full',
				difficulty: 1,
				typed: false
			}
		],
		sessions: [{ id: 1, day: '2026-12-08', at: NOW, cards: 3, correct: 2 }],
		settings: { cardsPerSession: 12, maxNewPerSession: 2, iosTipSeen: true }
	};
}

describe('progress after an answer', () => {
	it('records the heard excerpt and the best difficulty answered right', () => {
		const a = applyAnswer(
			undefined,
			'w',
			'w-a',
			{ grade: 'work', difficulty: 2, typed: false },
			NOW
		);
		expect(a.heard).toEqual({ 'w-a': NOW });
		expect(a.best).toBe(2);
		const b = applyAnswer(a, 'w', 'w-c', { grade: 'wrong', difficulty: 3, typed: false }, NOW + 1);
		expect(b.best).toBe(2);
		expect(b.heard).toEqual({ 'w-a': NOW, 'w-c': NOW + 1 });
		const c = applyAnswer(b, 'w', 'w-c', { grade: 'full', difficulty: 3, typed: true }, NOW + 2);
		expect(c.best).toBe(3);
	});
});

describe('backup files', () => {
	it('round-trips an export', () => {
		const data = sample();
		const parsed = parseBackup(JSON.stringify(data));
		expect(parsed).toEqual(data);
	});

	it('rejects files that are not Incipit progress, naming the first bad field', () => {
		expect(() => parseBackup('not json')).toThrow(BackupError);
		expect(() => parseBackup('{"format":"other"}')).toThrow('format');
		const bad = sample();
		(bad.progress[0].card as { due: unknown }).due = 'soon';
		expect(() => parseBackup(JSON.stringify(bad))).toThrow('progress[0].card');
		const badSession = sample();
		badSession.sessions[0].day = '8 Dec';
		expect(() => parseBackup(JSON.stringify(badSession))).toThrow('sessions[0]');
	});

	it('falls back to default settings for missing or out-of-range values', () => {
		const data = { ...sample(), settings: { cardsPerSession: 0, maxNewPerSession: 'x' } };
		expect(parseBackup(JSON.stringify(data)).settings).toEqual(DEFAULT_SETTINGS);
	});
});

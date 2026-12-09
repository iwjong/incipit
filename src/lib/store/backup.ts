/**
 * Progress export and import as one JSON file (brief section 2). Pure: the parser checks every
 * field by hand so Zod stays out of the app bundle, and a bad file never reaches the database.
 */
import type { ReviewRow, SessionRow } from './db.ts';
import type { WorkProgress } from '../srs/session.ts';
import { sanitizeSettings, type Settings } from './settings.ts';

export const BACKUP_FORMAT = 'incipit-progress';
export const BACKUP_VERSION = 1;

export interface Backup {
	format: typeof BACKUP_FORMAT;
	version: typeof BACKUP_VERSION;
	exportedAt: string;
	progress: WorkProgress[];
	reviews: ReviewRow[];
	sessions: SessionRow[];
	settings: Settings;
}

export class BackupError extends Error {}

type Obj = Record<string, unknown>;
const isObj = (v: unknown): v is Obj => typeof v === 'object' && v !== null && !Array.isArray(v);
const isNum = (v: unknown): v is number => typeof v === 'number' && Number.isFinite(v);
const isStr = (v: unknown): v is string => typeof v === 'string';
const GRADES = ['full', 'work', 'wrong'];
const isDifficulty = (v: unknown) => v === 1 || v === 2 || v === 3;

function check(ok: boolean, what: string): void {
	if (!ok) throw new BackupError(what);
}

function progressRow(v: unknown, i: number): WorkProgress {
	const at = `progress[${i}]`;
	check(isObj(v) && isStr(v.workId) && isObj(v.card) && isObj(v.heard), at);
	const p = v as Obj;
	const c = p.card as Obj;
	check(
		isNum(c.repetitions) &&
			isNum(c.lapses) &&
			isNum(c.ease) &&
			isNum(c.intervalDays) &&
			isNum(c.due) &&
			isNum(c.lastReview) &&
			GRADES.includes(c.lastGrade as string),
		`${at}.card`
	);
	check(Object.values(p.heard as Obj).every(isNum), `${at}.heard`);
	check(p.best === 0 || isDifficulty(p.best), `${at}.best`);
	return {
		workId: p.workId as string,
		card: {
			repetitions: c.repetitions as number,
			lapses: c.lapses as number,
			ease: c.ease as number,
			intervalDays: c.intervalDays as number,
			due: c.due as number,
			lastReview: c.lastReview as number,
			lastGrade: c.lastGrade as WorkProgress['card']['lastGrade']
		},
		heard: { ...(p.heard as Record<string, number>) },
		best: p.best as WorkProgress['best']
	};
}

function reviewRow(v: unknown, i: number): ReviewRow {
	check(
		isObj(v) &&
			isNum(v.id) &&
			isStr(v.workId) &&
			isStr(v.excerptId) &&
			isNum(v.at) &&
			GRADES.includes(v.grade as string) &&
			isDifficulty(v.difficulty) &&
			typeof v.typed === 'boolean',
		`reviews[${i}]`
	);
	const r = v as Obj;
	return {
		id: r.id as number,
		workId: r.workId as string,
		excerptId: r.excerptId as string,
		at: r.at as number,
		grade: r.grade as ReviewRow['grade'],
		difficulty: r.difficulty as ReviewRow['difficulty'],
		typed: r.typed as boolean
	};
}

function sessionRow(v: unknown, i: number): SessionRow {
	check(
		isObj(v) &&
			isNum(v.id) &&
			isStr(v.day) &&
			/^\d{4}-\d{2}-\d{2}$/.test(v.day) &&
			isNum(v.at) &&
			isNum(v.cards) &&
			isNum(v.correct),
		`sessions[${i}]`
	);
	const s = v as Obj;
	return {
		id: s.id as number,
		day: s.day as string,
		at: s.at as number,
		cards: s.cards as number,
		correct: s.correct as number
	};
}

/** Parse and check a backup file's text. Throws BackupError naming the first bad field. */
export function parseBackup(text: string): Backup {
	let data: unknown;
	try {
		data = JSON.parse(text);
	} catch {
		throw new BackupError('JSON');
	}
	check(isObj(data) && data.format === BACKUP_FORMAT, 'format');
	const d = data as Obj;
	check(d.version === BACKUP_VERSION, 'version');
	check(
		Array.isArray(d.progress) && Array.isArray(d.reviews) && Array.isArray(d.sessions),
		'lists'
	);
	return {
		format: BACKUP_FORMAT,
		version: BACKUP_VERSION,
		exportedAt: isStr(d.exportedAt) ? d.exportedAt : '',
		progress: (d.progress as unknown[]).map(progressRow),
		reviews: (d.reviews as unknown[]).map(reviewRow),
		sessions: (d.sessions as unknown[]).map(sessionRow),
		settings: sanitizeSettings(isObj(d.settings) ? d.settings : {})
	};
}

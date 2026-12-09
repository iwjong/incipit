/** User settings in IndexedDB. Defaults come from config (section 8). */
import { SESSION } from '../config.ts';
import { db } from './db.ts';

export interface Settings {
	cardsPerSession: number;
	maxNewPerSession: number;
	/** The one-time iOS "turn off silent mode" tip was dismissed. */
	iosTipSeen: boolean;
}

export const DEFAULT_SETTINGS: Settings = {
	cardsPerSession: SESSION.cardsPerSession,
	maxNewPerSession: SESSION.maxNewPerSession,
	iosTipSeen: false
};

export function sanitizeSettings(raw: Record<string, unknown>): Settings {
	const int = (v: unknown, fallback: number, min: number, max: number) =>
		typeof v === 'number' && Number.isInteger(v) && v >= min && v <= max ? v : fallback;
	return {
		cardsPerSession: int(raw.cardsPerSession, DEFAULT_SETTINGS.cardsPerSession, 1, 50),
		maxNewPerSession: int(raw.maxNewPerSession, DEFAULT_SETTINGS.maxNewPerSession, 0, 20),
		iosTipSeen: raw.iosTipSeen === true
	};
}

export async function loadSettings(): Promise<Settings> {
	const rows = await db().settings.toArray();
	return sanitizeSettings(Object.fromEntries(rows.map((r) => [r.key, r.value])));
}

export async function saveSetting<K extends keyof Settings>(
	key: K,
	value: Settings[K]
): Promise<void> {
	await db().settings.put({ key, value });
}

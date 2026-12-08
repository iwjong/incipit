/**
 * App-wide constants. Values that the brief says are tunable live here so the
 * pipeline (scripts/) and the app (src/) read one source of truth.
 */

export const APP_NAME = 'Incipit';
export const APP_DESCRIPTION = "Learn Bach's works by ear, with their BWV numbers.";

/** Theme colours used by the web manifest and <meta name="theme-color">. Keep in step with tokens.css. */
export const THEME = {
	light: '#f6f6f4',
	dark: '#141413'
} as const;

/** Session defaults (section 8). The user can change these in Settings. */
export const SESSION = {
	cardsPerSession: 10,
	maxNewPerSession: 3
} as const;

/** Audio limits (section 7). */
export const AUDIO = {
	maxSoundingNotes: 48,
	maxBytesPerInstrument: 3 * 1024 * 1024
} as const;

/** Excerpt limits (sections 6.3 and 6.4). */
export const EXCERPT = {
	minSec: 6,
	maxSec: 20,
	fallbackCutSec: 12,
	minPerWork: 2,
	maxPerWork: 5,
	maxVoices: 6,
	maxSimultaneousNotes: 48,
	maxMeasureOverlap: 0.25
} as const;

/** First-load budget in bytes, excluding samples (section 7). Checked in CI. */
export const FIRST_LOAD_BUDGET_BYTES = 300 * 1024;

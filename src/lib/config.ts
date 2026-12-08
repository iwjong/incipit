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

/**
 * Playback ranges per instrument as MIDI numbers (inclusive). Validation rejects notes outside
 * them. These are the nominal ranges of each instrument; M3 narrows them to the sampled ranges.
 */
export const INSTRUMENT_RANGES = {
	harpsichord: [29, 89],
	organ: [24, 96],
	piano: [21, 108],
	violin: [55, 103],
	cello: [36, 84],
	flute: [59, 98],
	voice: [36, 84]
} as const satisfies Record<string, readonly [number, number]>;

/**
 * Default playback tempo in quarter notes per minute, used only when the source file has no
 * tempo mark (section 6.2). The movement title is matched against these keys in order; the
 * first match wins. Every use is recorded as `tempo.source: "default"` and listed in the report.
 */
export const DEFAULT_TEMPO: readonly (readonly [RegExp, number])[] = [
	[/\baria\b/i, 60],
	[/sarabande/i, 60],
	[/toccata/i, 66],
	[/ricercar/i, 66],
	[/allemande/i, 72],
	[/loure/i, 72],
	[/fug|contrapunctus|canon/i, 72],
	[/invention|sinfonia/i, 76],
	[/pr(a|ä|e)lud/i, 76],
	[/courante|corrente/i, 100],
	[/menuet|minuet|gavotte|bourr/i, 120],
	[/gigue|giga/i, 132]
];
export const DEFAULT_TEMPO_FALLBACK = 80;

/** Content pipeline settings (section 6). */
export const PIPELINE = {
	/**
	 * Until M2 ships opening excerpts, the key check reads whole measures from the start of
	 * movement 1 up to this many seconds at the playback tempo (the excerpt fallback length).
	 */
	keyCheckSeconds: 12,
	/** The stated key passes if it ranks first, or within this correlation of the best key. */
	keyCheckTolerance: 0.05
} as const;

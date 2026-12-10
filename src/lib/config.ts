/**
 * App-wide constants. Values that the brief says are tunable live here so the
 * pipeline (scripts/) and the app (src/) read one source of truth.
 */

export const APP_NAME = 'Incipit';
export const APP_DESCRIPTION = "Learn Bach's works by ear, with their BWV numbers.";

/** Theme colours used by the web manifest and <meta name="theme-color">. Keep in step with tokens.css. */
export const THEME = {
	light: '#d83e03',
	dark: '#0a0a0a'
} as const;

/** Session defaults (section 8). The user can change these in Settings. */
export const SESSION = {
	cardsPerSession: 10,
	maxNewPerSession: 3
} as const;

/**
 * Spaced repetition (section 8). SM-2 with three grades; see src/lib/srs/scheduler.ts.
 * A correct answer on a harder excerpt grows the interval more (`difficultyBonus`).
 */
export const SRS = {
	initialEase: 2.5,
	minEase: 1.3,
	/** SM-2 quality per answer: work and number (typed or chosen), work only, wrong. */
	quality: { typed: 5, full: 4, work: 3, wrong: 1 },
	difficultyBonus: { 1: 1, 2: 1.2, 3: 1.4 },
	/** Catalog map: a work counts as "learned" after this many right answers in a row. */
	learnedRepetitions: 2,
	/** A work is "well known" once its interval reaches this many days. */
	knownDays: 21,
	/** Options per answer step: the right one plus distractors. */
	options: 3
} as const;

/** Swipe distance in CSS pixels that counts as "next card". */
export const SWIPE_THRESHOLD_PX = 72;

/** Audio limits (section 7). */
export const AUDIO = {
	/** Seconds the music takes to die away when the card turns over. */
	fadeOutSec: 0.8,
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
	maxMeasureOverlap: 0.25,
	/** Notes of the opening line used to find fugue entries and theme returns. */
	motifNotes: 8,
	/** Interval mismatches allowed in a motif match (tonal answers change the head). */
	motifIntervalSlack: 1,
	/** A candidate end counts as a phrase end at this cadence score or higher (0 to 1). */
	minCadence: 0.4
} as const;

/**
 * Excerpt scoring weights (section 6.3). Each component is 0 to 1; the score is the weighted sum.
 * Tuned on the prototype works; every change is explained in PIPELINE_REPORT.md.
 */
export const EXCERPT_WEIGHTS = {
	/** Structural importance by role, below. */
	structure: 3,
	/** Interval and rhythm variety of the top line. */
	distinctiveness: 1.5,
	/** How clearly the excerpt ends on a phrase end. */
	cadence: 1.5,
	/** Penalty: similarity of the top line to an excerpt already kept for the work. */
	similarity: 2.5,
	/** Penalty: the movement already has a kept excerpt. */
	sameMovement: 0.75,
	/** Penalty: more voices or simultaneous notes than EXCERPT allows. */
	clutter: 3
} as const;

/** Structural importance per role: opening > fugue entry > theme return > section start > other. */
export const ROLE_WEIGHT = {
	opening: 1,
	'fugue-entry': 0.8,
	theme: 0.6,
	'section-start': 0.45,
	climax: 0.4,
	other: 0.2
} as const;

/** First-load budget in bytes, excluding samples (section 7). Checked in CI. */
export const FIRST_LOAD_BUDGET_BYTES = 300 * 1024;

/**
 * Playback ranges per instrument as MIDI numbers (inclusive). Validation rejects notes outside
 * them. Each is the nominal range of the instrument, narrowed so no note lies more than 6
 * semitones from a sample (brief section 7: pitches inside the sampled range; unit-tested).
 */
export const INSTRUMENT_RANGES = {
	harpsichord: [29, 89],
	// The lowest pedal and manual key is C2 (MIDI 36). Editions that add a 16-foot pedal stop
	// write that line an octave lower, down to C1 (MIDI 24): it plays from the lowest samples,
	// shifted down (owner's decision, 2026-12-09; see the exception in instruments.spec.ts).
	// At the top, editions that add 4-foot or 2-foot stops write above C7, up to C8 (MIDI 108):
	// those notes play from the highest samples, shifted up (owner's decision, 2026-12-10; same
	// exception in instruments.spec.ts).
	organ: [24, 108],
	piano: [21, 108],
	violin: [55, 102],
	cello: [36, 83],
	flute: [59, 98],
	viola: [48, 88],
	// Down to G3 for the oboe d'amore and oboe da caccia parts, which the oboe samples play.
	oboe: [55, 91],
	bassoon: [34, 75],
	trumpet: [52, 90],
	horn: [34, 80],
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

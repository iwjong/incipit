/**
 * Zod schemas for every content file (brief section 6.1). The pipeline scripts validate with
 * these; the app imports only the inferred types (see types.ts), so Zod is not in the bundle.
 */
import { z } from 'zod';

export const CatalogId = z.enum(['BWV', 'K', 'D', 'Hob']);

export const InstrumentId = z.enum([
	'harpsichord',
	'organ',
	'piano',
	'violin',
	'cello',
	'flute',
	'voice',
	'viola',
	'oboe',
	'bassoon',
	'trumpet',
	'horn'
]);

/** A named source for one or more facts. `fields` are Work field names. */
export const FactSource = z.strictObject({
	fields: z.array(z.string().min(1)).min(1),
	source: z.string().min(1),
	url: z.url().optional()
});

export const Catalog = z.strictObject({
	id: CatalogId,
	composer: z.string().min(1),
	/** Edition the section ranges follow, for example "BWV2a". */
	edition: z.string().min(1),
	sections: z
		.array(
			z.strictObject({
				/** Numbering series. Absent for the main catalog; "Anh." for the appendix. */
				series: z.literal('Anh.').optional(),
				from: z.int().positive(),
				to: z.int().positive(),
				label: z.string().min(1),
				hint: z.string().min(1)
			})
		)
		.min(1),
	factSources: z.array(FactSource).min(1)
});

/** "C major", "D minor", "E-flat major", "F-sharp minor". */
export const KeyName = z.string().regex(/^[A-G](-flat|-sharp)? (major|minor)$/);

export const Work = z.strictObject({
	id: z.string().regex(/^[a-z]+-(anh-)?\d{4}[a-z]?$/),
	catalog: CatalogId,
	number: z.string().min(1),
	numberEdition: z.enum(['BWV2a', 'BWV3']),
	altNumbers: z
		.array(z.strictObject({ edition: z.string(), number: z.string(), note: z.string() }))
		.optional(),
	title: z.string().min(1),
	collection: z.string().optional(),
	movements: z.array(z.string().min(1)).optional(),
	/** Empty when no source states it; then OPEN_QUESTIONS.md must list it. */
	key: z.union([KeyName, z.literal('')]),
	period: z.enum(['Arnstadt/Mühlhausen', 'Weimar', 'Köthen', 'Leipzig', 'Unknown']).optional(),
	year: z.string().optional(),
	scoring: z.string(),
	section: z.string().min(1),
	liturgical: z.string().optional(),
	text: z
		.strictObject({
			incipit: z.string().min(1),
			language: z.enum(['de', 'la']),
			author: z.string().optional(),
			translation: z.string().min(1),
			translationBy: z.literal('Incipit')
		})
		.optional(),
	form: z.string().optional(),
	/** Original writing, 2 to 4 factual sentences. Empty until written; validate warns. */
	whyItMatters: z.string(),
	listenFor: z.string(),
	attributionNote: z.string().optional(),
	/**
	 * Says so when what the app plays is not the piece as written: a transposition or an
	 * arrangement (such a work also needs the owner's `keyCheckWaiver`), a part played on another
	 * instrument's samples, or only one movement of a large work. Shown with the work.
	 */
	editionNote: z.string().optional(),
	/**
	 * The owner's reason for shipping the work although the key check reads its opening as another
	 * key. Only the owner grants this; the stated key must have a fact source. The report lists it.
	 */
	keyCheckWaiver: z.string().min(20).optional(),
	factSources: z.array(FactSource),
	reviewedBy: z.string().optional()
});

const Sha256 = z.string().regex(/^[a-f0-9]{64}$/);

export const SourceFile = z.strictObject({
	/** Path under content/sources/, for example "mutopia/BachJS/BWV846/wtk1-prelude1/wtk1-prelude1.mid". Pieces share files. */
	name: z.string().min(1),
	url: z.url(),
	role: z.enum(['midi', 'lilypond', 'metadata', 'archive']),
	sha256: Sha256
});

/** One licensed source file set for one movement (or one file that holds several movements). */
export const Source = z.strictObject({
	id: z.string().regex(/^[a-z0-9-]+$/),
	workId: z.string().min(1),
	/** Movement title as the source names it, in English where the source uses English. */
	movement: z.string().min(1),
	/** Position of the movement within the work, from 1. */
	order: z.int().positive(),
	/** For archives: the MIDI entry to read, for example "bwv1007-1.mid". */
	entry: z.string().optional(),
	/** For archives: the LilyPond file of this movement, read for pickups, tempo marks and repeats. */
	lilypondEntry: z.string().optional(),
	instrument: InstrumentId,
	/**
	 * For ensembles: the instrument of a MIDI track when it is not `instrument`, by track name as
	 * ingest reports it. An instrument the app has no samples for is given the nearest one, and
	 * the work says so in `editionNote`.
	 */
	tracks: z.record(z.string(), InstrumentId).optional(),
	origin: z.string().min(1),
	/** Human page for the source, shown on the Credits page. */
	page: z.url(),
	pieceId: z.string().optional(),
	license: z.string().min(1),
	editor: z.string().optional(),
	edition: z.string().optional(),
	files: z.array(SourceFile).min(1)
});

export const SourcesFile = z.strictObject({
	sources: z.array(Source)
});

export const Note = z.strictObject({
	/** Onset in quarter-note beats from the start of the movement. */
	t: z.number().nonnegative(),
	/** Duration in quarter-note beats. */
	d: z.number().positive(),
	midi: z.int().min(0).max(127),
	/** Velocity 0 to 1, when the source has it. */
	v: z.number().min(0).max(1).optional()
});

export const Voice = z.strictObject({
	name: z.string().min(1),
	instrument: InstrumentId.optional(),
	notes: z.array(Note)
});

/** Output of scripts/ingest.ts: one movement, all voices, measure map. Not shipped to the app. */
export const IngestedMovement = z.strictObject({
	sourceId: z.string(),
	workId: z.string(),
	movement: z.string(),
	order: z.int().positive(),
	instrument: InstrumentId,
	tempo: z.strictObject({
		bpm: z.number().positive(),
		/** score: printed tempo mark. editor: MIDI tempo set by the source's editor. default: config table. */
		source: z.enum(['score', 'editor', 'default'])
	}),
	/** Tempo changes after the start, in quarter-note beats. */
	tempoChanges: z.array(z.strictObject({ t: z.number(), bpm: z.number().positive() })),
	keySignatures: z.array(
		z.strictObject({ t: z.number(), key: z.string(), scale: z.enum(['major', 'minor']) })
	),
	/** Bar lines. Measure 0 is a pickup when the source has one. */
	measures: z.array(
		z.strictObject({
			number: z.int().nonnegative(),
			t: z.number().nonnegative(),
			beats: z.number().positive(),
			timeSig: z.tuple([z.int().positive(), z.int().positive()])
		})
	),
	markers: z.array(z.strictObject({ t: z.number(), text: z.string() })),
	durationBeats: z.number().positive(),
	voices: z.array(Voice).min(1),
	warnings: z.array(z.string())
});

export const Excerpt = z.strictObject({
	id: z.string().min(1),
	workId: z.string().min(1),
	movement: z.string().optional(),
	measures: z.tuple([z.int().nonnegative(), z.int().nonnegative()]),
	role: z.enum(['opening', 'theme', 'fugue-entry', 'section-start', 'climax', 'other']),
	difficulty: z.union([z.literal(1), z.literal(2), z.literal(3)]),
	tempoBpm: z.number().positive(),
	timeSig: z.tuple([z.int().positive(), z.int().positive()]),
	keyAtStart: z.string().optional(),
	durationSec: z.number().positive(),
	instrument: InstrumentId,
	voices: z.array(Voice).min(1),
	listenFor: z.string().optional(),
	source: z.strictObject({
		file: z.string(),
		origin: z.string(),
		url: z.url(),
		license: z.string(),
		editor: z.string().optional()
	}),
	score: z.number()
});

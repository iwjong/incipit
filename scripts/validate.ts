/**
 * Content validation gate (brief section 6.4). Run after ingest.
 *
 * Errors (exit 1, block the deploy): a file breaks its schema, a license is not on the
 * allow-list, a source is missing its ingest output, or a work states key, scoring or year
 * without a source and without an entry in OPEN_QUESTIONS.md.
 *
 * Exclusions (reported, never silently fixed): a work whose notes or excerpts break a rule is
 * left out of the build and listed in PIPELINE_REPORT.md with the reason.
 *
 * Usage: node scripts/validate.ts
 */
import { existsSync } from 'node:fs';
import { readdir, readFile } from 'node:fs/promises';
import { join } from 'node:path';
import { EXCERPT, EXCERPT_WEIGHTS, INSTRUMENT_RANGES, PIPELINE } from '#lib/config.ts';
import type { SelectionReport } from './excerpt.ts';
import { Catalog, Excerpt, IngestedMovement, SourcesFile, Work } from '#lib/content/schema.ts';
import type {
	Excerpt as ExcerptT,
	IngestedMovement as Movement,
	Source as SourceT,
	Work as WorkT
} from '#lib/content/types.ts';
import { BANNED_ORIGINS, isAllowedLicense } from '#lib/content/licenses.ts';
import {
	findKey,
	hasOverlap,
	measureOverlap,
	midiToName,
	parseKeyName,
	sameKey
} from '#lib/content/music.ts';
import {
	CATALOGS_DIR,
	EXCERPTS_DIR,
	INGESTED_DIR,
	OPEN_QUESTIONS,
	PIPELINE_REPORT,
	MANIFEST,
	SOURCES_JSON,
	WORKS_DIR,
	readJson,
	writeJson,
	writeText
} from './lib/io.ts';

/** Fields every work must source or log (rule 3 and section 6.4). */
const REQUIRED_FACTS = ['key', 'scoring', 'year'] as const;

export interface KeyCheck {
	stated: string;
	found: string;
	rank: number;
	r: number;
	best: number;
	pass: boolean;
}

/** Key check: the stated key must rank first, or lie within the configured tolerance of the best. */
export function checkKey(notes: Movement['voices'][number]['notes'], stated: string): KeyCheck {
	const ranking = findKey(notes);
	const rank = ranking.findIndex((k) => sameKey(k.key, stated)) + 1;
	const r = ranking[rank - 1]?.r ?? 0;
	const best = ranking[0].r;
	return {
		stated,
		found: ranking[0].key,
		rank,
		r,
		best,
		pass: rank === 1 || best - r <= PIPELINE.keyCheckTolerance
	};
}

/**
 * End beat of the opening window for the key check: whole measures (after any pickup) that
 * end within PIPELINE.keyCheckSeconds at the playback tempo, and never fewer than two.
 */
export function openingEnd(m: Movement): number {
	const limit = (PIPELINE.keyCheckSeconds * m.tempo.bpm) / 60;
	const full = m.measures.filter((x) => x.number > 0);
	let end = 0;
	full.forEach((x, i) => {
		if (i < 2 || x.t + x.beats <= limit + 1e-6) end = x.t + x.beats;
	});
	return end;
}

/** Problems with the notes of one movement. Empty when it passes. */
export function checkMovement(m: Movement): string[] {
	const problems: string[] = [];
	for (const voice of m.voices) {
		if (!voice.notes.length) problems.push(`${m.sourceId}: voice "${voice.name}" has no notes`);
		if (hasOverlap(voice.notes))
			problems.push(`${m.sourceId}: voice "${voice.name}" has overlapping notes`);
		const [lo, hi] = INSTRUMENT_RANGES[voice.instrument ?? m.instrument];
		const out = voice.notes.filter((n) => n.midi < lo || n.midi > hi);
		if (out.length)
			problems.push(
				`${m.sourceId}: voice "${voice.name}" has ${out.length} note(s) outside the ${voice.instrument ?? m.instrument} range ${midiToName(lo)}-${midiToName(hi)} (first: ${midiToName(out[0].midi)} at beat ${out[0].t})`
			);
	}
	return problems;
}

/** Problems with the excerpts of one work. Empty when they pass. */
export function checkExcerpts(excerpts: readonly ExcerptT[]): string[] {
	const problems: string[] = [];
	for (const e of excerpts) {
		if (e.durationSec < EXCERPT.minSec || e.durationSec > EXCERPT.maxSec)
			problems.push(
				`${e.id}: length ${e.durationSec.toFixed(1)} s is outside ${EXCERPT.minSec}-${EXCERPT.maxSec} s`
			);
		for (const v of e.voices) {
			if (!v.notes.length) problems.push(`${e.id}: voice "${v.name}" has no notes`);
			if (hasOverlap(v.notes)) problems.push(`${e.id}: voice "${v.name}" has overlapping notes`);
			const [lo, hi] = INSTRUMENT_RANGES[v.instrument ?? e.instrument];
			if (v.notes.some((n) => n.midi < lo || n.midi > hi))
				problems.push(`${e.id}: voice "${v.name}" leaves the instrument range`);
		}
	}
	for (let i = 0; i < excerpts.length; i++)
		for (let j = i + 1; j < excerpts.length; j++) {
			const a = excerpts[i];
			const b = excerpts[j];
			if (a.movement !== b.movement) continue;
			const overlap = measureOverlap(a.measures, b.measures);
			if (overlap > EXCERPT.maxMeasureOverlap)
				problems.push(`${a.id} and ${b.id} share ${Math.round(overlap * 100)}% of their measures`);
		}
	return problems;
}

/** Work ids and fields listed in OPEN_QUESTIONS.md as "- `bwv-0565` **year**: ...". */
export function parseOpenQuestions(markdown: string): Set<string> {
	const listed = new Set<string>();
	for (const m of markdown.matchAll(/^- `([a-z0-9-]+)` \*\*([a-zA-Z]+)\*\*/gm))
		listed.add(`${m[1]}:${m[2]}`);
	return listed;
}

async function jsonFiles(dir: string): Promise<string[]> {
	if (!existsSync(dir)) return [];
	const out: string[] = [];
	for (const entry of await readdir(dir, { withFileTypes: true })) {
		const path = join(dir, entry.name);
		if (entry.isDirectory()) out.push(...(await jsonFiles(path)));
		else if (entry.name.endsWith('.json')) out.push(path);
	}
	return out.sort();
}

async function main() {
	const errors: string[] = [];
	const warnings: string[] = [];
	const excluded = new Map<string, string[]>();
	const exclude = (workId: string, problems: string[]) => {
		if (problems.length) excluded.set(workId, [...(excluded.get(workId) ?? []), ...problems]);
	};
	const load = async <T>(path: string, fn: () => Promise<T>): Promise<T | null> => {
		try {
			return await fn();
		} catch (error) {
			errors.push(error instanceof Error ? error.message : `${path}: ${String(error)}`);
			return null;
		}
	};

	if (!existsSync(SOURCES_JSON)) {
		console.log(
			'validate: no content yet (content/sources/sources.json is missing). Nothing to check.'
		);
		return;
	}

	const sourcesFile = await load(SOURCES_JSON, () => readJson(SOURCES_JSON, SourcesFile));
	const sources = sourcesFile?.sources ?? [];
	const catalogs = (
		await Promise.all(
			(await jsonFiles(CATALOGS_DIR)).map((p) => load(p, () => readJson(p, Catalog)))
		)
	).filter((c) => c !== null);
	const works = new Map<string, WorkT>();
	for (const path of await jsonFiles(WORKS_DIR)) {
		const work = await load(path, () => readJson(path, Work));
		if (!work) continue;
		if (!path.endsWith(`${work.id}.json`))
			errors.push(`${path}: file name does not match id "${work.id}"`);
		works.set(work.id, work);
	}
	const openQuestions = parseOpenQuestions(
		existsSync(OPEN_QUESTIONS) ? await readFile(OPEN_QUESTIONS, 'utf8') : ''
	);

	// Licenses and origins.
	for (const s of sources) {
		if (!isAllowedLicense(s.license))
			errors.push(`${s.id}: license "${s.license}" is not on the allow-list`);
		if (BANNED_ORIGINS.test(`${s.origin} ${s.edition ?? ''} ${s.page}`))
			errors.push(`${s.id}: banned origin`);
		if (!works.has(s.workId)) errors.push(`${s.id}: no work file content/works/${s.workId}.json`);
	}

	// Works: section, fact sources.
	const labels = new Set(catalogs.flatMap((c) => c.sections.map((s) => s.label)));
	for (const work of works.values()) {
		if (!labels.has(work.section))
			errors.push(`${work.id}: section "${work.section}" is not in any catalog`);
		const sourced = new Set(work.factSources.flatMap((f) => f.fields));
		for (const field of REQUIRED_FACTS) {
			const value = work[field] ?? '';
			if (value && !sourced.has(field))
				errors.push(`${work.id}: ${field} "${value}" has no entry in factSources`);
			if (!value && !openQuestions.has(`${work.id}:${field}`))
				errors.push(`${work.id}: ${field} is empty and not listed in content/OPEN_QUESTIONS.md`);
		}
		for (const field of ['whyItMatters', 'listenFor'] as const)
			if (!work[field]) warnings.push(`${work.id}: ${field} is not written yet`);
		if (!sources.some((s) => s.workId === work.id))
			warnings.push(`${work.id}: no source; the work cannot ship`);
	}

	// Ingested movements: notes and key.
	const movements = new Map<string, Movement[]>();
	for (const s of sources) {
		const path = join(INGESTED_DIR, s.workId, `${s.id}.json`);
		if (!existsSync(path)) {
			errors.push(`${s.id}: no ingest output (run npm run ingest)`);
			continue;
		}
		const m = await load(path, () => readJson(path, IngestedMovement));
		if (!m) continue;
		movements.set(s.workId, [...(movements.get(s.workId) ?? []), m]);
		exclude(s.workId, checkMovement(m));
		for (const w of m.warnings) if (/default|unfolds/.test(w)) warnings.push(`${s.id}: ${w}`);
	}

	// Excerpts (generated by excerpt.ts). selection.json holds the reasons, not an excerpt.
	const excerptsByWork = new Map<string, ExcerptT[]>();
	for (const path of await jsonFiles(EXCERPTS_DIR)) {
		if (path.endsWith('selection.json')) continue;
		const e = await load(path, () => readJson(path, Excerpt));
		if (e) excerptsByWork.set(e.workId, [...(excerptsByWork.get(e.workId) ?? []), e]);
	}
	const selectionPath = join(EXCERPTS_DIR, 'selection.json');
	const selection: SelectionReport | null = existsSync(selectionPath)
		? (JSON.parse(await readFile(selectionPath, 'utf8')) as SelectionReport)
		: null;
	for (const workId of movements.keys()) {
		const list = excerptsByWork.get(workId) ?? [];
		if (selection && list.length < EXCERPT.minPerWork)
			exclude(workId, [
				`only ${list.length} excerpt(s); at least ${EXCERPT.minPerWork} are needed`
			]);
		exclude(workId, checkExcerpts(list));
	}

	const keyChecks = new Map<string, KeyCheck | null>();
	for (const [workId, list] of movements) {
		const work = works.get(workId);
		const first = [...list].sort((a, b) => a.order - b.order)[0];
		if (!work?.key || !parseKeyName(work.key)) {
			keyChecks.set(workId, null);
			continue;
		}
		// The opening excerpt of the first movement (brief 6.4); before M2, an excerpt-length window.
		const opening = (excerptsByWork.get(workId) ?? []).find((e) => e.difficulty === 1);
		const end = openingEnd(first);
		const notes = opening
			? opening.voices.flatMap((v) => v.notes)
			: first.voices.flatMap((v) => v.notes.filter((n) => n.t < end));
		const check = checkKey(notes, work.key);
		keyChecks.set(workId, check);
		const failure = `key check: ${opening ? `the opening excerpt ${opening.id}` : `the opening of ${first.movement}`} reads as ${check.found} (r ${check.best.toFixed(2)}); stated ${check.stated} ranks ${check.rank} (r ${check.r.toFixed(2)})`;
		if (!check.pass && work.keyCheckWaiver)
			warnings.push(`${workId}: ${failure}. Waived by the owner: ${work.keyCheckWaiver}`);
		else if (!check.pass) exclude(workId, [failure]);
	}

	await writeText(
		PIPELINE_REPORT,
		report({
			sources,
			works,
			movements,
			keyChecks,
			excluded,
			warnings,
			errors,
			selection,
			excerptsByWork
		})
	);

	const shipping = [...works.keys()]
		.filter((id) => movements.has(id) && !excluded.has(id) && excerptsByWork.has(id))
		.sort();
	// The app ships only what passed: the manifest is the single list it loads from.
	await writeJson(MANIFEST, {
		note: 'Generated by scripts/validate.ts. Works and excerpts that passed validation.',
		works: shipping.map((id) => ({
			id,
			excerpts: (excerptsByWork.get(id) ?? [])
				.map((e) => ({ id: e.id, difficulty: e.difficulty, movement: e.movement ?? '' }))
				.sort((a, b) => a.difficulty - b.difficulty || a.id.localeCompare(b.id))
		}))
	});
	console.log(
		`validate: ${works.size} works, ${sources.length} sources, ${shipping.length} pass, ${excluded.size} excluded, ${warnings.length} warnings, ${errors.length} errors. See content/PIPELINE_REPORT.md.`
	);
	if (errors.length) {
		console.error(`  ${errors.join('\n  ')}`);
		process.exit(1);
	}
}

function report(r: {
	sources: SourceT[];
	works: Map<string, WorkT>;
	movements: Map<string, Movement[]>;
	keyChecks: Map<string, KeyCheck | null>;
	excluded: Map<string, string[]>;
	warnings: string[];
	errors: string[];
	selection: SelectionReport | null;
	excerptsByWork: Map<string, ExcerptT[]>;
}): string {
	const lines = [
		'# Pipeline report',
		'',
		'Generated by `npm run content` (fetch, ingest, excerpt, validate). Do not edit by hand.',
		'',
		'## Works',
		'',
		'| Work | Movements | Voices (movement 1) | Notes | Tempo source | Excerpts | Key check | Status |',
		'| --- | --- | --- | --- | --- | --- | --- | --- |'
	];
	for (const work of [...r.works.values()].sort((a, b) => a.id.localeCompare(b.id))) {
		const list = (r.movements.get(work.id) ?? []).sort((a, b) => a.order - b.order);
		const notes = list.reduce((s, m) => s + m.voices.reduce((t, v) => t + v.notes.length, 0), 0);
		const tempo = [...new Set(list.map((m) => m.tempo.source))].join(', ') || '-';
		const kc = r.keyChecks.get(work.id);
		const key = kc
			? `${kc.pass ? 'pass' : work.keyCheckWaiver ? 'waived' : 'FAIL'}: ${kc.stated} rank ${kc.rank}, best ${kc.found}`
			: 'no stated key';
		const status = !list.length ? 'no source' : r.excluded.has(work.id) ? 'excluded' : 'pass';
		lines.push(
			`| BWV ${work.number} ${work.title} | ${list.length} | ${list[0]?.voices.length ?? 0} | ${notes} | ${tempo} | ${r.excerptsByWork.get(work.id)?.length ?? 0} | ${key} | ${status} |`
		);
	}
	lines.push('', '## Excluded works', '');
	if (!r.excluded.size) lines.push('None.');
	for (const [id, problems] of r.excluded)
		lines.push(`- \`${id}\``, ...problems.map((p) => `  - ${p}`));
	if (r.selection) lines.push(...selectionSection(r.selection));
	lines.push('', '## Ingest notes', '');
	for (const list of r.movements.values())
		for (const m of list)
			for (const w of m.warnings) lines.push(`- \`${m.sourceId}\` ${m.movement}: ${w}`);
	lines.push(
		'',
		'## Warnings',
		'',
		...(r.warnings.length ? r.warnings.map((w) => `- ${w}`) : ['None.'])
	);
	lines.push('', '## Errors', '', ...(r.errors.length ? r.errors.map((e) => `- ${e}`) : ['None.']));
	return lines.join('\n');
}

/** Excerpt choices with their reasons, and the listening checklist (brief 6.3). */
export function selectionSection(sel: SelectionReport): string[] {
	const w = EXCERPT_WEIGHTS;
	const lines = [
		'',
		'## Excerpt selection',
		'',
		`Score = ${w.structure} × structure + ${w.distinctiveness} × distinctiveness + ${w.cadence} × cadence`,
		`- ${w.similarity} × similarity to a kept excerpt - ${w.sameMovement} × same movement - ${w.clutter} × clutter`,
		'(weights in `src/lib/config.ts`). Starts are bar lines or the pickup to one. Each excerpt',
		'ends on the downbeat of the first likely phrase end 6 to 20 s after the start and keeps the',
		'notes that arrive there (cut to one bar); without one it is cut at the bar line nearest 12 s.',
		'',
		'Tuning log (M2, on the prototype works):',
		'',
		'1. The best-scoring end in 6-20 s gave long, strong endings, but the brief asks for the',
		'   nearest phrase end after 6 s. Switched to the first qualifying end.',
		'2. "Long note in the top voice" fired on every bar of the C major Prelude, because its held',
		'   bass starts alone on the downbeat. Replaced by "motion stops or slows after the downbeat",',
		"   measured against the movement's own onset rate. Fallback cuts rose from 4 to 20 of 38.",
		'3. Added a bonus for arriving in bar 4 or 8 of the phrase. A tonic bass there now counts',
		'   as a phrase end, which suits continuous-motion preludes. Fallback cuts fell to 4 of 39.',
		'4. Added general pauses (every voice silent for a beat) as section starts, so the fugue of',
		'   BWV 565 is found although toccata and fugue share one MIDI file.',
		'5. The selection kept candidates that overlap the opening, and end-of-movement candidates',
		'   too short to cut to 6-20 s. The validator then excluded the whole work (seven of the',
		'   works added on 2026-12-09). Selection now drops both kinds first. No check and no',
		'   threshold changed; the excerpts of works that passed before are the same.',
		'6. Short pieces (chorale preludes, little preludes) had one structural candidate, the',
		'   opening, and failed the two-excerpt minimum. When a work is below the minimum, selection',
		'   now fills up from plain bar lines (role "other"), under the same length and overlap',
		'   rules. Works that already had enough excerpts are not touched.'
	];
	for (const work of sel.works) {
		lines.push('', `### ${work.workId} (${work.candidates} candidates)`, '');
		lines.push(
			'| Excerpt | Role | Measures | Seconds | Score | Why | End |',
			'| --- | --- | --- | --- | --- | --- | --- |'
		);
		for (const k of work.kept)
			lines.push(
				`| \`${k.id}\` | ${k.role} | ${k.measures.join('-')} | ${k.durationSec} | ${k.score} | ${k.why} | ${k.end} |`
			);
		if (work.rejected.length)
			lines.push(
				'',
				`Best rejected: ${work.rejected.map((r) => `\`${r.id}\` (${r.role}, ${r.score}, ${r.why})`).join('; ')}.`
			);
	}
	const all = sel.works.flatMap((x) => x.kept);
	const suspect = all.filter((k) => k.fallback || k.cadence < 0.5);
	const sample = listeningSample(sel, 20);
	lines.push(
		'',
		'## Listening check',
		'',
		`Ends that may cut mid-phrase (no phrase end found, or cadence below 0.5): ${suspect.length} of ${all.length}.`,
		'A person must listen to these. Run `npm run preview:content` and tick each one.',
		'',
		'| Excerpt | Seconds | Cadence | End | Heard, ends on a phrase? |',
		'| --- | --- | --- | --- | --- |',
		...sample.map(
			(k) => `| \`${k.id}\` | ${k.durationSec} | ${k.fallback ? 'none' : k.cadence} | ${k.end} | |`
		)
	);
	return lines;
}

/** 20 excerpts to listen to: every suspect end first, then one per work in turn. Deterministic. */
export function listeningSample(
	sel: SelectionReport,
	size: number
): SelectionReport['works'][number]['kept'] {
	const all = sel.works.flatMap((x) => x.kept);
	const out = all.filter((k) => k.fallback || k.cadence < 0.5).slice(0, size);
	for (let round = 0; out.length < size; round++) {
		const before = out.length;
		for (const work of sel.works) {
			const k = work.kept[round];
			if (k && !out.includes(k) && out.length < size) out.push(k);
		}
		if (out.length === before && round > EXCERPT.maxPerWork) break;
	}
	return out;
}

if (import.meta.main) await main();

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
import { EXCERPT, INSTRUMENT_RANGES, PIPELINE } from '#lib/config.ts';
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
	SOURCES_JSON,
	WORKS_DIR,
	readJson,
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

	const keyChecks = new Map<string, KeyCheck | null>();
	for (const [workId, list] of movements) {
		const work = works.get(workId);
		const first = [...list].sort((a, b) => a.order - b.order)[0];
		if (!work?.key || !parseKeyName(work.key)) {
			keyChecks.set(workId, null);
			continue;
		}
		const end = openingEnd(first);
		const notes = first.voices.flatMap((v) => v.notes.filter((n) => n.t < end));
		const check = checkKey(notes, work.key);
		keyChecks.set(workId, check);
		if (!check.pass)
			exclude(workId, [
				`key check: the opening of ${first.movement} reads as ${check.found} (r ${check.best.toFixed(2)}); stated ${check.stated} ranks ${check.rank} (r ${check.r.toFixed(2)})`
			]);
	}

	// Excerpts (generated from M2 on).
	const excerptsByWork = new Map<string, ExcerptT[]>();
	for (const path of await jsonFiles(EXCERPTS_DIR)) {
		const e = await load(path, () => readJson(path, Excerpt));
		if (e) excerptsByWork.set(e.workId, [...(excerptsByWork.get(e.workId) ?? []), e]);
	}
	for (const [workId, list] of excerptsByWork) exclude(workId, checkExcerpts(list));

	await writeText(
		PIPELINE_REPORT,
		report({ sources, works, movements, keyChecks, excluded, warnings, errors })
	);

	const shipping = [...works.keys()].filter((id) => movements.has(id) && !excluded.has(id));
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
}): string {
	const lines = [
		'# Pipeline report',
		'',
		'Generated by `npm run content` (fetch, ingest, validate). Do not edit by hand.',
		'',
		'## Works',
		'',
		'| Work | Movements | Voices (movement 1) | Notes | Tempo source | Key check | Status |',
		'| --- | --- | --- | --- | --- | --- | --- |'
	];
	for (const work of [...r.works.values()].sort((a, b) => a.id.localeCompare(b.id))) {
		const list = (r.movements.get(work.id) ?? []).sort((a, b) => a.order - b.order);
		const notes = list.reduce((s, m) => s + m.voices.reduce((t, v) => t + v.notes.length, 0), 0);
		const tempo = [...new Set(list.map((m) => m.tempo.source))].join(', ') || '-';
		const kc = r.keyChecks.get(work.id);
		const key = kc
			? `${kc.pass ? 'pass' : 'FAIL'}: ${kc.stated} rank ${kc.rank}, best ${kc.found}`
			: 'no stated key';
		const status = !list.length ? 'no source' : r.excluded.has(work.id) ? 'excluded' : 'pass';
		lines.push(
			`| BWV ${work.number} ${work.title} | ${list.length} | ${list[0]?.voices.length ?? 0} | ${notes} | ${tempo} | ${key} | ${status} |`
		);
	}
	lines.push('', '## Excluded works', '');
	if (!r.excluded.size) lines.push('None.');
	for (const [id, problems] of r.excluded)
		lines.push(`- \`${id}\``, ...problems.map((p) => `  - ${p}`));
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

if (import.meta.main) await main();

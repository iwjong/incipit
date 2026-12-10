/**
 * Add one Mutopia piece (or one movement inside a multi-movement piece) to sources.json.
 * Downloads the MIDI, LilyPond and .rdf files, records their SHA-256, and reads the license,
 * editor and source edition from the .rdf record. Refuses licenses outside the allow-list.
 *
 * Usage:
 *   node scripts/add-source.ts <Mutopia path> --work bwv-0846 --movement Prelude --order 1 \
 *     --instrument harpsichord [--entry bwv1007_prelude.mid] [--id bwv-0846-1]
 *   <Mutopia path> is relative to https://www.mutopiaproject.org/ftp/, e.g. BachJS/BWV846/wtk1-prelude1
 */
import { mkdir, readFile, writeFile } from 'node:fs/promises';
import { existsSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { parseArgs } from 'node:util';
import { InstrumentId, SourcesFile } from '#lib/content/schema.ts';
import type { Source } from '#lib/content/types.ts';
import { BANNED_ORIGINS, isAllowedLicense } from '#lib/content/licenses.ts';
import { SOURCES_DIR, SOURCES_JSON, download, readJson, sha256, writeJson } from './lib/io.ts';
import { MUTOPIA_FTP, parseListing, parseRdf, pieceInfoUrl } from './lib/mutopia.ts';

const { values, positionals } = parseArgs({
	allowPositionals: true,
	options: {
		work: { type: 'string' },
		movement: { type: 'string' },
		order: { type: 'string' },
		instrument: { type: 'string' },
		entry: { type: 'string' },
		/** Repeatable: "Track name=instrument" for a track that is not the main instrument. */
		track: { type: 'string', multiple: true },
		id: { type: 'string' }
	}
});

const path = positionals[0]?.replace(/^\/+|\/+$/g, '');
if (!path || !values.work || !values.movement || !values.order || !values.instrument) {
	console.error('Missing arguments. See the usage at the top of scripts/add-source.ts.');
	process.exit(2);
}
const instrument = InstrumentId.parse(values.instrument);
const tracks = values.track?.length
	? Object.fromEntries(
			values.track.map((pair) => {
				const at = pair.lastIndexOf('=');
				return [pair.slice(0, at), InstrumentId.parse(pair.slice(at + 1))];
			})
		)
	: undefined;
const order = Number(values.order);
const id = values.id ?? `${values.work}-${order}`;
const base = `${MUTOPIA_FTP}${path}/`;

const text = async (url: string) => new TextDecoder().decode(await download(url));
const listing = parseListing(await text(base));
const rdfName = listing.find((f) => f.endsWith('.rdf'));
if (!rdfName) throw new Error(`No .rdf record in ${base}`);
const rdfBytes = await download(base + rdfName);
const record = parseRdf(new TextDecoder().decode(rdfBytes));

if (!isAllowedLicense(record.licence)) {
	console.error(`Refused: license "${record.licence}" is not on the allow-list.`);
	process.exit(1);
}
if (BANNED_ORIGINS.test(`${record.source} ${record.maintainer}`)) {
	console.error(`Refused: source "${record.source}" is on the banned list.`);
	process.exit(1);
}

const wanted: { name: string; role: Source['files'][number]['role'] }[] = [
	{ name: rdfName, role: 'metadata' },
	{ name: record.midFile, role: record.midFile.endsWith('.zip') ? 'archive' : 'midi' },
	{ name: record.lyFile, role: record.lyFile.endsWith('.zip') ? 'archive' : 'lilypond' }
];
for (const w of wanted) if (!listing.includes(w.name)) throw new Error(`${w.name} not in ${base}`);

const files: Source['files'] = [];
for (const w of wanted) {
	const local = join('mutopia', path, w.name).split(/[\\/]/).join('/');
	const target = join(SOURCES_DIR, local);
	const data =
		w.name === rdfName
			? rdfBytes
			: existsSync(target)
				? new Uint8Array(await readFile(target))
				: await download(base + w.name);
	await mkdir(dirname(target), { recursive: true });
	await writeFile(target, data);
	files.push({ name: local, url: base + w.name, role: w.role, sha256: sha256(data) });
}

const source: Source = {
	id,
	workId: values.work,
	movement: values.movement,
	order,
	...(values.entry ? { entry: values.entry } : {}),
	...(tracks ? { tracks } : {}),
	instrument,
	origin: 'Mutopia Project',
	page: pieceInfoUrl(record.id) ?? base,
	pieceId: record.id,
	license: record.licence,
	...(record.maintainer ? { editor: record.maintainer } : {}),
	...(record.source ? { edition: record.source } : {}),
	files
};

const current = existsSync(SOURCES_JSON)
	? await readJson(SOURCES_JSON, SourcesFile)
	: { sources: [] };
const sources = [...current.sources.filter((s) => s.id !== id), source].sort(
	(a, b) => a.workId.localeCompare(b.workId) || a.order - b.order
);
await writeJson(SOURCES_JSON, SourcesFile.parse({ sources }));
console.log(
	`${id}: ${record.title} · ${record.licence} · ${record.maintainer || 'no editor named'}`
);

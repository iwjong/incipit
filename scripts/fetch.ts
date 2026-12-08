/**
 * Download every file listed in content/sources/sources.json that is not on disk yet, then
 * verify the SHA-256 of every file and re-check each license against its .rdf record.
 * With --offline (used in CI) nothing is downloaded: a missing file is an error.
 *
 * Usage: node scripts/fetch.ts [--offline]
 */
import { existsSync } from 'node:fs';
import { mkdir, readFile, writeFile } from 'node:fs/promises';
import { dirname, join } from 'node:path';
import { SourcesFile } from '#lib/content/schema.ts';
import { BANNED_ORIGINS, isAllowedLicense } from '#lib/content/licenses.ts';
import { SOURCES_DIR, SOURCES_JSON, download, readJson, sha256 } from './lib/io.ts';
import { parseRdf } from './lib/mutopia.ts';

const offline = process.argv.includes('--offline');
const { sources } = await readJson(SOURCES_JSON, SourcesFile);
const errors: string[] = [];
const checked = new Set<string>();
let downloaded = 0;

const ids = new Set<string>();
for (const source of sources) {
	if (ids.has(source.id)) errors.push(`${source.id}: duplicate source id`);
	ids.add(source.id);
	if (!isAllowedLicense(source.license))
		errors.push(`${source.id}: license "${source.license}" not allowed`);
	if (BANNED_ORIGINS.test(`${source.origin} ${source.edition ?? ''} ${source.page}`))
		errors.push(`${source.id}: origin is on the banned list (MuseData/KernScores)`);

	for (const file of source.files) {
		const path = join(SOURCES_DIR, file.name);
		if (!checked.has(file.name)) {
			checked.add(file.name);
			if (!existsSync(path)) {
				if (offline) {
					errors.push(`${source.id}: ${file.name} is missing (run npm run fetch)`);
					continue;
				}
				await mkdir(dirname(path), { recursive: true });
				await writeFile(path, await download(file.url));
				downloaded++;
			}
			const hash = sha256(new Uint8Array(await readFile(path)));
			if (hash !== file.sha256)
				errors.push(`${source.id}: ${file.name} hash ${hash} ≠ recorded ${file.sha256}`);
		}
		if (file.role === 'metadata' && existsSync(path)) {
			const record = parseRdf(await readFile(path, 'utf8'));
			if (record.licence !== source.license)
				errors.push(
					`${source.id}: license in record "${record.licence}" ≠ sources.json "${source.license}"`
				);
		}
	}
}

if (errors.length) {
	console.error(`fetch: ${errors.length} problem(s)\n  ${errors.join('\n  ')}`);
	process.exit(1);
}
console.log(
	`fetch: ${sources.length} sources, ${checked.size} files verified${downloaded ? `, ${downloaded} downloaded` : ''}.`
);

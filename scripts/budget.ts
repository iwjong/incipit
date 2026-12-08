/**
 * First-load budget check (brief section 7: first load <= 300 KB excluding samples).
 * Sums the gzip size of index.html plus every script, modulepreload and stylesheet it
 * references. Run after `npm run build`. Exits 1 when over budget.
 */
import { readFile } from 'node:fs/promises';
import { resolve } from 'node:path';
import { gzipSync } from 'node:zlib';
import { FIRST_LOAD_BUDGET_BYTES } from '../src/lib/config.ts';

const buildDir = resolve(import.meta.dirname, '../build');
const html = await readFile(resolve(buildDir, 'index.html'));
const refs = new Set(
	[...html.toString().matchAll(/(?:href|src|import\()\s*=?\s*["'](\.?\/?_app\/[^"']+)["']/g)].map(
		(m) => m[1].replace(/^\.?\//, '')
	)
);

let total = gzipSync(html).length;
const rows: [string, number][] = [['index.html', total]];
for (const ref of refs) {
	const size = gzipSync(await readFile(resolve(buildDir, ref))).length;
	rows.push([ref, size]);
	total += size;
}

for (const [name, size] of rows) console.log(`${(size / 1024).toFixed(1).padStart(7)} KB  ${name}`);
const verdict = total <= FIRST_LOAD_BUDGET_BYTES ? 'OK' : 'OVER BUDGET';
console.log(
	`${(total / 1024).toFixed(1).padStart(7)} KB  total gzip (budget ${FIRST_LOAD_BUDGET_BYTES / 1024} KB) ${verdict}`
);
if (total > FIRST_LOAD_BUDGET_BYTES) process.exit(1);

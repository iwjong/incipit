/**
 * Content validation gate (brief section 6.4). CI runs this before every deploy.
 *
 * M0: there is no content yet, so this only confirms the content folder is absent
 * or empty. M1 replaces it with the schema, license, fact-source and excerpt checks.
 */
import { existsSync, readdirSync } from 'node:fs';
import { resolve } from 'node:path';

const contentDir = resolve(import.meta.dirname, '../content');
const entries = existsSync(contentDir) ? readdirSync(contentDir) : [];

if (entries.length > 0) {
	console.error(
		'content/ has files but the validator is still the M0 stub. Implement scripts/validate.ts (M1) before shipping content.'
	);
	process.exit(1);
}
console.log('validate: no content yet (M0). Nothing to check.');

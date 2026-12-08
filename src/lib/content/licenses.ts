/**
 * License allow-list (brief rule 2): public domain, CC0, CC BY and CC BY-SA only.
 * Anything else, including NonCommercial or NoDerivatives variants, is rejected.
 */

export type LicenseCode = 'PD' | 'CC0' | `CC-BY-${string}` | `CC-BY-SA-${string}`;

/** Normalize a license string as written by a source (for example a Mutopia record). */
export function normalizeLicense(raw: string): LicenseCode | null {
	const text = raw.trim().replace(/\s+/g, ' ');
	if (/^public domain$/i.test(text)) return 'PD';
	if (/^(cc0|creative commons zero|cc0 1\.0( universal)?)$/i.test(text)) return 'CC0';
	if (/noncommercial|non-commercial|noderiv|no derivatives|\bnc\b|\bnd\b/i.test(text)) return null;
	const sa = text.match(/^creative commons attribution[- ]share ?alike (\d\.\d)$/i);
	if (sa) return `CC-BY-SA-${sa[1]}`;
	const by = text.match(/^creative commons attribution (\d\.\d)$/i);
	if (by) return `CC-BY-${by[1]}`;
	const code = text.match(/^cc by(-sa)? (\d\.\d)$/i);
	if (code) return code[1] ? `CC-BY-SA-${code[2]}` : `CC-BY-${code[2]}`;
	return null;
}

export function isAllowedLicense(raw: string): boolean {
	return normalizeLicense(raw) !== null;
}

/** True when derived data must be shared alike (drives the CC BY-SA notice on Credits). */
export function isShareAlike(raw: string): boolean {
	return normalizeLicense(raw)?.startsWith('CC-BY-SA') ?? false;
}

/** Origins that are never allowed, whatever license they state (brief rule 2). */
export const BANNED_ORIGINS = /musedata|kernscores|ccarh/i;

import { describe, expect, it } from 'vitest';
import { BANNED_ORIGINS, isAllowedLicense, isShareAlike, normalizeLicense } from './licenses.ts';

describe('license allow-list', () => {
	it('accepts public domain, CC0, CC BY and CC BY-SA as Mutopia writes them', () => {
		expect(normalizeLicense('Public Domain')).toBe('PD');
		expect(normalizeLicense('CC0 1.0 Universal')).toBe('CC0');
		expect(normalizeLicense('Creative Commons Attribution 4.0')).toBe('CC-BY-4.0');
		expect(normalizeLicense('Creative Commons Attribution-ShareAlike 3.0')).toBe('CC-BY-SA-3.0');
		expect(normalizeLicense('CC BY-SA 4.0')).toBe('CC-BY-SA-4.0');
	});
	it('rejects non-commercial, no-derivatives and unknown terms', () => {
		expect(isAllowedLicense('Creative Commons Attribution-NonCommercial-ShareAlike 3.0')).toBe(
			false
		);
		expect(isAllowedLicense('CC BY-NC-ND 4.0')).toBe(false);
		expect(isAllowedLicense('Creative Commons Attribution-NoDerivs 3.0')).toBe(false);
		expect(isAllowedLicense('CPDL')).toBe(false);
		expect(isAllowedLicense('')).toBe(false);
	});
	it('flags share-alike sources', () => {
		expect(isShareAlike('Creative Commons Attribution-ShareAlike 3.0')).toBe(true);
		expect(isShareAlike('Public Domain')).toBe(false);
	});
	it('bans MuseData and KernScores whatever they claim', () => {
		expect(BANNED_ORIGINS.test('KernScores (CCARH)')).toBe(true);
		expect(BANNED_ORIGINS.test('MuseData')).toBe(true);
		expect(BANNED_ORIGINS.test('Mutopia Project')).toBe(false);
	});
});

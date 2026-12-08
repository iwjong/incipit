import { describe, expect, it } from 'vitest';
import { readdir, readFile } from 'node:fs/promises';
import { join, resolve } from 'node:path';
import { en } from './en.ts';
import { t } from './index.ts';

describe('t()', () => {
	it('returns the English string', () => {
		expect(t('nav.today')).toBe('Today');
	});

	it('fills placeholders', () => {
		expect(t('today.start', { count: 10 })).toBe('Start session · 10 cards');
	});

	it('leaves unknown placeholders visible instead of dropping them', () => {
		expect(t('today.start', {})).toBe('Start session · {count} cards');
	});
});

describe('en messages', () => {
	it('has no empty strings', () => {
		const empty = Object.entries(en).filter(([, v]) => v.trim() === '');
		expect(empty).toEqual([]);
	});

	it('contains no em or en dashes (house style)', () => {
		const dashed = Object.entries(en).filter(([, v]) => /[–—]/.test(v));
		expect(dashed).toEqual([]);
	});

	it('every key is used somewhere in src', async () => {
		const root = resolve(import.meta.dirname, '../..');
		const sources: string[] = [];
		async function walk(dir: string) {
			for (const entry of await readdir(dir, { withFileTypes: true })) {
				const path = join(dir, entry.name);
				if (entry.isDirectory()) await walk(path);
				else if (/\.(svelte|ts)$/.test(entry.name) && !path.includes(`i18n`))
					sources.push(await readFile(path, 'utf8'));
			}
		}
		await walk(root);
		const all = sources.join('\n');
		const unused = Object.keys(en).filter((key) => !all.includes(`'${key}'`));
		expect(unused).toEqual([]);
	});
});

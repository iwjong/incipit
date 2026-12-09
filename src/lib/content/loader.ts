/**
 * Content for the app: only what passed validation (content/manifest.json). Excerpt files are
 * emitted by Vite as hashed static assets and fetched on demand, so they stay out of the
 * first-load bundle and are cached by the service worker after first use.
 */
import manifest from '../../../content/manifest.json';
import type { Excerpt } from './types.ts';

export interface ManifestExcerpt {
	id: string;
	difficulty: 1 | 2 | 3;
	movement: string;
}
export interface ManifestWork {
	id: string;
	excerpts: ManifestExcerpt[];
}

export const works: readonly ManifestWork[] = manifest.works as ManifestWork[];

const urls = import.meta.glob<string>('../../../content/excerpts/*/*.json', {
	query: '?url',
	import: 'default'
});

const byId = new Map<string, () => Promise<string>>();
for (const [path, load] of Object.entries(urls)) {
	const id = path
		.split('/')
		.pop()!
		.replace(/\.json$/, '');
	byId.set(id, load);
}

const cache = new Map<string, Promise<Excerpt>>();

/** Every shipped excerpt id, work by work, easiest first. */
export const excerptIds: readonly string[] = works.flatMap((w) => w.excerpts.map((e) => e.id));

export function loadExcerpt(id: string): Promise<Excerpt> {
	let hit = cache.get(id);
	if (!hit) {
		const url = byId.get(id);
		if (!url || !excerptIds.includes(id)) return Promise.reject(new Error(`Unknown excerpt ${id}`));
		hit = url()
			.then((u) => fetch(u))
			.then((res) => {
				if (!res.ok) throw new Error(`${id}: HTTP ${res.status}`);
				return res.json() as Promise<Excerpt>;
			});
		hit.catch(() => cache.delete(id));
		cache.set(id, hit);
	}
	return hit;
}

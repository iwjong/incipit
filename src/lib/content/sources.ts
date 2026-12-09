/** Score sources for credits: who edited each movement, which edition, under which license. */
import sourcesJson from '../../../content/sources/sources.json';
import { works } from './loader.ts';
import type { SourcesFile } from './types.ts';

export interface SourceCredit {
	movement: string;
	order: number;
	origin: string;
	page: string;
	pieceId: string;
	license: string;
	editor: string;
	edition: string;
}

const shipped = new Set(works.map((w) => w.id));

/** Sources of shipped works only, by work id, in movement order. */
export const creditsByWork: ReadonlyMap<string, SourceCredit[]> = (() => {
	const map = new Map<string, SourceCredit[]>();
	for (const s of (sourcesJson as SourcesFile).sources) {
		if (!shipped.has(s.workId)) continue;
		const list = map.get(s.workId) ?? [];
		list.push({
			movement: s.movement,
			order: s.order,
			origin: s.origin,
			page: s.page,
			pieceId: s.pieceId ?? '',
			license: s.license,
			editor: s.editor ?? '',
			edition: s.edition ?? ''
		});
		map.set(s.workId, list);
	}
	for (const list of map.values()) list.sort((a, b) => a.order - b.order);
	return map;
})();

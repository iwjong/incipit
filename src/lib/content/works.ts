/**
 * Work metadata and the catalog for the shipped works (those in content/manifest.json). Imported
 * only by routes that need it, so it stays out of the shared first-load bundle.
 */
import catalogJson from '../../../content/catalogs/bwv.json';
import type { SectionRange, SessionWork } from '../srs/session.ts';
import { works as shipped } from './loader.ts';
import type { Catalog, Work } from './types.ts';

const files = import.meta.glob<Work>('../../../content/works/*.json', {
	eager: true,
	import: 'default'
});
const byFileId = new Map(Object.values(files).map((w) => [w.id, w]));

export const catalog = catalogJson as Catalog;

/** Shipped works with their metadata, in manifest (catalog) order. */
export const workList: readonly Work[] = shipped.map((m) => {
	const work = byFileId.get(m.id);
	if (!work) throw new Error(`No metadata for ${m.id}`);
	return work;
});

export const workById = new Map(workList.map((w) => [w.id, w]));

export const sections: readonly SectionRange[] = catalog.sections;

export function sectionOf(work: Work) {
	return catalog.sections.find((s) => s.label === work.section);
}

/** The scheduler's view of every shipped work. */
export const sessionWorks: readonly SessionWork[] = shipped.map((m) => {
	const w = workById.get(m.id)!;
	return {
		id: w.id,
		number: w.number,
		altNumbers: (w.altNumbers ?? []).map((a) => a.number),
		title: w.title,
		section: w.section,
		scoring: w.scoring ?? '',
		movements: w.movements ?? [],
		excerpts: m.excerpts
	};
});

/** The opening excerpt (difficulty 1) of a work, for "hear the opening". */
export function openingOf(workId: string): string | undefined {
	return shipped.find((w) => w.id === workId)?.excerpts.find((e) => e.difficulty === 1)?.id;
}

import { error } from '@sveltejs/kit';
import { works } from '#lib/content/loader.ts';
import type { EntryGenerator, PageLoad } from './$types';

/** Every shipped work gets a prerendered page. */
export const entries: EntryGenerator = () => works.map((w) => ({ workId: w.id }));

export const load: PageLoad = ({ params }) => {
	if (!works.some((w) => w.id === params.workId)) error(404, 'Unknown work');
	return { workId: params.workId };
};

/**
 * The BWV number groups for the Numbers tab: the catalog chapters (content/catalogs/bwv.json)
 * with the well-known sets inside them (content/guides/bwv-groups.json), and the quiz built
 * on them. Pure: pass `random` so tests are deterministic.
 */
import catalogJson from '../../../content/catalogs/bwv.json';
import groupsJson from '../../../content/guides/bwv-groups.json';

export interface NumberGroup {
	series?: string;
	from: number;
	to: number;
	name: string;
	note?: string;
}

export interface Chapter extends NumberGroup {
	groups: NumberGroup[];
}

const notes = new Map(groupsJson.chapters.map((c) => [c.label, c]));

/** Every catalog chapter in order, with its groups. */
export const chapters: readonly Chapter[] = catalogJson.sections.map((s) => {
	const extra = notes.get(s.label);
	return {
		...('series' in s && s.series ? { series: s.series } : {}),
		from: s.from,
		to: s.to,
		name: s.label,
		note: extra?.note ?? s.hint,
		groups: extra?.groups ?? []
	};
});

export interface NumberQuestion {
	/** As shown: "1004", "Anh. 114". */
	number: string;
	/** Three names, shuffled. */
	options: string[];
	answer: NumberGroup;
}

type Random = () => number;

const pick = <T>(items: readonly T[], random: Random): T =>
	items[Math.floor(random() * items.length)];

const order = (g: NumberGroup) => (g.series ? 100_000 : 0) + g.from;

/**
 * One question: a number, and three groups it could belong to. Half the questions ask for the
 * chapter, half for a set inside a chapter. The wrong options are the nearest groups of the same
 * kind, because neighbours are what people mix up.
 */
export function numberQuestion(all: readonly Chapter[], random: Random): NumberQuestion {
	const sets = all.flatMap((c) => c.groups);
	const pool: readonly NumberGroup[] = random() < 0.5 && sets.length >= 3 ? sets : all;
	const answer = pick(pool, random);
	const n = answer.from + Math.floor(random() * (answer.to - answer.from + 1));
	const near = pool
		.filter((g) => g !== answer)
		.sort((a, b) => Math.abs(order(a) - order(answer)) - Math.abs(order(b) - order(answer)))
		.slice(0, 4);
	const wrong: NumberGroup[] = [];
	while (wrong.length < 2 && near.length) {
		wrong.push(...near.splice(Math.floor(random() * near.length), 1));
	}
	const options = [answer, ...wrong].map((g) => g.name);
	for (let i = options.length - 1; i > 0; i--) {
		const j = Math.floor(random() * (i + 1));
		[options[i], options[j]] = [options[j], options[i]];
	}
	return { number: answer.series ? `${answer.series} ${n}` : String(n), options, answer };
}

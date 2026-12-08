/** Helpers for the Mutopia Project archive (https://www.mutopiaproject.org). */

export const MUTOPIA_FTP = 'https://www.mutopiaproject.org/ftp/';

export interface MutopiaRecord {
	title: string;
	opus: string;
	for: string;
	date: string;
	source: string;
	licence: string;
	lyFile: string;
	midFile: string;
	id: string;
	maintainer: string;
}

const decodeEntities = (s: string) =>
	s
		.replace(/&amp;/g, '&')
		.replace(/&lt;/g, '<')
		.replace(/&gt;/g, '>')
		.replace(/&quot;/g, '"')
		.replace(/&#39;/g, "'");

/** Read the fields we use from a Mutopia .rdf record. Missing fields are empty strings. */
export function parseRdf(xml: string): MutopiaRecord {
	const field = (name: string) => {
		const m = new RegExp(`<mp:${name}>([\\s\\S]*?)</mp:${name}>`).exec(xml);
		// Some records double-encode ampersands ("&amp;amp;").
		return m ? decodeEntities(decodeEntities(m[1].trim())) : '';
	};
	return {
		title: field('title'),
		opus: field('opus'),
		for: field('for'),
		date: field('date'),
		source: field('source'),
		licence: field('licence'),
		lyFile: field('lyFile'),
		midFile: field('midFile'),
		id: field('id'),
		maintainer: field('maintainer')
	};
}

/** File names in an Apache directory listing. Sub-directories end with "/". */
export function parseListing(html: string): string[] {
	return [...html.matchAll(/href="([^"?/][^"]*)"/g)].map((m) => decodeURIComponent(m[1]));
}

/** Human page for a piece, from its Mutopia id ("Mutopia-2011/09/12-5" → piece-info?id=5). */
export function pieceInfoUrl(id: string): string | null {
	const m = /-(\d+)$/.exec(id);
	return m ? `https://www.mutopiaproject.org/cgibin/piece-info.cgi?id=${m[1]}` : null;
}

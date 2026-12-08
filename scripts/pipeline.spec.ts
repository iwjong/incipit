import { deflateRawSync } from 'node:zlib';
import { describe, expect, it } from 'vitest';
import type { Excerpt, IngestedMovement } from '#lib/content/types.ts';
import { midiKeyToName, stripMidiBlocks, tempoSource } from './ingest.ts';
import {
	checkExcerpts,
	checkKey,
	checkMovement,
	openingEnd,
	parseOpenQuestions
} from './validate.ts';
import { align, line, parseProtoNotes, readPrototype } from './prototype-diff.ts';
import { parseListing, parseRdf, pieceInfoUrl } from './lib/mutopia.ts';
import { listZip } from './lib/zip.ts';

describe('ingest helpers', () => {
	it('turns @tonejs/midi key signatures into real tonics', () => {
		// D minor arrives as one flat plus the minor flag: { key: "F", scale: "minor" }.
		expect(midiKeyToName('F', 'minor')).toEqual({ key: 'D minor', scale: 'minor' });
		expect(midiKeyToName('Eb', 'minor')).toEqual({ key: 'C minor', scale: 'minor' });
		expect(midiKeyToName('G', 'major')).toEqual({ key: 'G major', scale: 'major' });
		expect(midiKeyToName('X', 'major')).toBeNull();
	});
	it('tells printed tempo marks from MIDI-only ones', () => {
		expect(tempoSource('\\tempo "Allegro" 4 = 120 c4')).toBe('score');
		expect(tempoSource('\\score { c4 \\midi { \\tempo 4 = 80 } }')).toBe('editor');
		expect(tempoSource('\\tempo 4=60 \\set Score.tempoHideNote = ##t')).toBe('editor');
		expect(tempoSource('\\tempo Adagio c4')).toBe('default');
		expect(tempoSource('% \\tempo 4 = 99\nc4')).toBe('default');
	});
	it('strips nested midi blocks', () => {
		expect(stripMidiBlocks('a \\midi { \\context { x } } b')).toBe('a  b');
	});
});

const movement = (
	voices: IngestedMovement['voices'],
	extra: Partial<IngestedMovement> = {}
): IngestedMovement => ({
	sourceId: 'test-1',
	workId: 'bwv-0001',
	movement: 'Test',
	order: 1,
	instrument: 'harpsichord',
	tempo: { bpm: 60, source: 'editor' },
	tempoChanges: [],
	keySignatures: [],
	measures: [1, 2, 3, 4, 5].map((number) => ({
		number,
		t: (number - 1) * 4,
		beats: 4,
		timeSig: [4, 4] as [number, number]
	})),
	markers: [],
	durationBeats: 20,
	voices,
	warnings: [],
	...extra
});

describe('validation rules', () => {
	it('passes clean voices and reports empty, overlapping and out-of-range ones', () => {
		expect(checkMovement(movement([{ name: 'a', notes: [{ t: 0, d: 1, midi: 60 }] }]))).toEqual([]);
		const problems = checkMovement(
			movement([
				{ name: 'empty', notes: [] },
				{
					name: 'overlap',
					notes: [
						{ t: 0, d: 2, midi: 60 },
						{ t: 1, d: 1, midi: 62 }
					]
				},
				{ name: 'low', notes: [{ t: 0, d: 1, midi: 20 }] }
			])
		);
		expect(problems).toHaveLength(3);
		expect(problems.join('\n')).toMatch(
			/no notes[\s\S]*overlapping[\s\S]*outside the harpsichord range/
		);
	});
	it('checks the stated key against the opening', () => {
		const cMajor = [60, 62, 64, 65, 67, 69, 71, 72, 60, 64, 67].map((midi, t) => ({
			t,
			d: 1,
			midi
		}));
		expect(checkKey(cMajor, 'C major').pass).toBe(true);
		const wrong = checkKey(cMajor, 'F-sharp minor');
		expect(wrong.pass).toBe(false);
		expect(wrong.found).toBe('C major');
	});
	it('reads an excerpt-length opening window of whole measures, at least two', () => {
		expect(openingEnd(movement([]))).toBe(12); // 12 s at 60 bpm = 3 measures of 4/4
		expect(openingEnd(movement([], { tempo: { bpm: 20, source: 'editor' } }))).toBe(8);
	});
	it('rejects excerpts that are too short, too long or overlap too much', () => {
		const e = (id: string, measures: [number, number], durationSec: number): Excerpt => ({
			id,
			workId: 'bwv-0001',
			movement: 'Test',
			measures,
			role: 'opening',
			difficulty: 1,
			tempoBpm: 60,
			timeSig: [4, 4],
			durationSec,
			instrument: 'harpsichord',
			voices: [{ name: 'a', notes: [{ t: 0, d: 1, midi: 60 }] }],
			source: {
				file: 'x.mid',
				origin: 'Test',
				url: 'https://example.org/',
				license: 'Public Domain'
			},
			score: 1
		});
		expect(checkExcerpts([e('a', [1, 4], 10), e('b', [9, 12], 10)])).toEqual([]);
		expect(checkExcerpts([e('a', [1, 4], 3)])[0]).toMatch(/outside 6-20 s/);
		expect(checkExcerpts([e('a', [1, 4], 10), e('b', [3, 6], 10)])[0]).toMatch(/share 50%/);
	});
	it('reads machine-checked entries from OPEN_QUESTIONS.md', () => {
		const set = parseOpenQuestions(
			'- `bwv-0565` **year**: unknown\n- not an entry\n- `bwv-1080` **scoring**: x'
		);
		expect([...set]).toEqual(['bwv-0565:year', 'bwv-1080:scoring']);
	});
});

describe('prototype diff', () => {
	it('reads CARDS without a DOM and parses the note strings', () => {
		const html = `<script>{const P=(a)=>a;const CARDS=[{id:'1',bwv:'BWV 1',title:'T',from:'',tempo:60,notes:'C4:1 R:.5 D4:.5'}];\nconst x=1;}</script>`;
		const [card] = readPrototype(html);
		expect(card.bwv).toBe('BWV 1');
		expect(parseProtoNotes(card.notes)).toEqual([
			{ midi: 60, t: 0, d: 1 },
			{ midi: 62, t: 1.5, d: 0.5 }
		]);
	});
	it('aligns with transposition and builds top and bottom lines', () => {
		const proto = parseProtoNotes('C4:1 D4:1 E4:1');
		const src = parseProtoNotes('C5:1 X:1 D5:1 E5:1');
		expect(align(proto, src, 12)).toHaveLength(3);
		const chord = [
			{ t: 0, d: 1, midi: 60 },
			{ t: 0, d: 1, midi: 67 }
		];
		expect(line(chord, 'top')[0].midi).toBe(67);
		expect(line(chord, 'bottom')[0].midi).toBe(60);
	});
});

describe('Mutopia and ZIP helpers', () => {
	it('parses an .rdf record, double-encoded ampersands included', () => {
		const rec = parseRdf(
			'<mp:title>Ricercare</mp:title><mp:licence>Public Domain</mp:licence><mp:source>Breitkopf &amp;amp; Härtel</mp:source><mp:date/>'
		);
		expect(rec.title).toBe('Ricercare');
		expect(rec.source).toBe('Breitkopf & Härtel');
		expect(rec.date).toBe('');
	});
	it('lists directory entries and builds piece pages', () => {
		expect(
			parseListing(
				'<a href="?C=N">x</a><a href="/ftp/">up</a><a href="a.mid">a</a><a href="sub/">s</a>'
			)
		).toEqual(['a.mid', 'sub/']);
		expect(pieceInfoUrl('Mutopia-2011/09/12-5')).toBe(
			'https://www.mutopiaproject.org/cgibin/piece-info.cgi?id=5'
		);
	});
	it('reads stored and deflated ZIP entries', () => {
		const zip = makeZip([
			['a.txt', new TextEncoder().encode('hello'), 0],
			['dir/b.txt', new TextEncoder().encode('world world world'), 8]
		]);
		const entries = listZip(zip);
		expect(new TextDecoder().decode(entries.get('a.txt'))).toBe('hello');
		expect(new TextDecoder().decode(entries.get('dir/b.txt'))).toBe('world world world');
	});
});

/** Build a small ZIP in memory (no CRC check is done by the reader, so CRC is left 0). */
function makeZip(files: [string, Uint8Array, 0 | 8][]): Uint8Array {
	const parts: Uint8Array[] = [];
	const central: Uint8Array[] = [];
	let offset = 0;
	for (const [name, raw, method] of files) {
		const data = method === 8 ? new Uint8Array(deflateRawSync(raw)) : raw;
		const nameBytes = new TextEncoder().encode(name);
		const local = new DataView(new ArrayBuffer(30));
		local.setUint32(0, 0x04034b50, true);
		local.setUint16(8, method, true);
		local.setUint32(18, data.length, true);
		local.setUint32(22, raw.length, true);
		local.setUint16(26, nameBytes.length, true);
		const header = new DataView(new ArrayBuffer(46));
		header.setUint32(0, 0x02014b50, true);
		header.setUint16(10, method, true);
		header.setUint32(20, data.length, true);
		header.setUint32(24, raw.length, true);
		header.setUint16(28, nameBytes.length, true);
		header.setUint32(42, offset, true);
		parts.push(new Uint8Array(local.buffer), nameBytes, data);
		central.push(new Uint8Array(header.buffer), nameBytes);
		offset += 30 + nameBytes.length + data.length;
	}
	const size = central.reduce((s, p) => s + p.length, 0);
	const end = new DataView(new ArrayBuffer(22));
	end.setUint32(0, 0x06054b50, true);
	end.setUint16(8, files.length, true);
	end.setUint16(10, files.length, true);
	end.setUint32(12, size, true);
	end.setUint32(16, offset, true);
	const all = [...parts, ...central, new Uint8Array(end.buffer)];
	const out = new Uint8Array(all.reduce((s, p) => s + p.length, 0));
	let at = 0;
	for (const p of all) {
		out.set(p, at);
		at += p.length;
	}
	return out;
}

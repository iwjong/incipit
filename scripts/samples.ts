/**
 * Build the instrument sample sets in static/samples/ from CC0 libraries (brief section 7).
 * For each instrument: download the chosen WAV files from a pinned commit, keep only notes
 * inside the playback range (about every third semitone, as the libraries are sampled), trim
 * leading silence, cut to a maximum length with a fade, encode mono MP3 with ffmpeg, enforce the
 * per-instrument size budget, and write static/samples/LICENSE.json and the note map used by
 * the engine (src/lib/audio/samples.generated.ts).
 *
 * Usage: node scripts/samples.ts [instrument ...]   (needs ffmpeg on PATH; downloads are cached
 * in .cache/). With names, only those sets are built and the others keep their files.
 */
import { execFileSync, spawnSync } from 'node:child_process';
import { existsSync } from 'node:fs';
import { mkdir, readFile, rm, stat, writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import { AUDIO, INSTRUMENT_RANGES } from '#lib/config.ts';
import { nameToMidi } from '#lib/content/music.ts';
import { ROOT, download, sha256, writeJson, writeText } from './lib/io.ts';
import { yinMidi } from './lib/pitch.ts';

interface Library {
	name: string;
	repo: string;
	commit: string;
	license: string;
	licenseUrl: string;
	note?: string;
}

const LIBRARIES = {
	vcsl: {
		name: 'Versilian Community Sample Library (VCSL)',
		repo: 'sgossner/VCSL',
		commit: 'c1ea7bcc3c7309650ab0da9d15c9cd1fbc4a4c7e',
		license: 'CC0-1.0',
		licenseUrl:
			'https://github.com/sgossner/VCSL/blob/c1ea7bcc3c7309650ab0da9d15c9cd1fbc4a4c7e/LICENSE'
	},
	vsco: {
		name: 'VSCO 2: Community Edition',
		repo: 'sgossner/VSCO-2-CE',
		commit: '440300901dfe9275fd84e0b7763af1f8443ae62e',
		license: 'CC0-1.0',
		licenseUrl:
			'https://github.com/sgossner/VSCO-2-CE/blob/440300901dfe9275fd84e0b7763af1f8443ae62e/LICENSE',
		note: 'The readme asks users not to sell the samples directly and to credit Versilian Studios.'
	}
} satisfies Record<string, Library>;

interface SampleSet {
	library: keyof typeof LIBRARIES;
	/** Folders in the repository, searched in order (later folders fill notes the first lacks). */
	dirs: string[];
	/** File name pattern; group 1 is the note name ("A#3"). */
	pattern: RegExp;
	/** Seconds kept per sample; longer notes fade at the end of the sample. */
	maxSec: number;
	/** Description for the Credits page. */
	label: string;
	/** When the notes of a set differ much in level: the loudness every note is brought to. */
	levelLufs?: number;
	/**
	 * Semitones from the note in the file name to the pitch the file sounds. Some libraries
	 * name octaves one lower (C3 = middle C). Measured with YIN and checked on every build.
	 */
	octaveShift: 0 | 12;
	note?: string;
}

/** The "voice" instrument reuses the organ samples (a labeled substitute), so it has no set. */
const SETS: Record<Exclude<keyof typeof INSTRUMENT_RANGES, 'voice'>, SampleSet> = {
	harpsichord: {
		library: 'vcsl',
		octaveShift: 12,
		dirs: ['Chordophones/Zithers/Harpsichord, French/Sustains'],
		pattern: /^Harpsi2_Normal_([A-G]#?-?\d)_rr1_Main\.wav$/,
		maxSec: 3,
		label: 'French harpsichord, normal register'
	},
	organ: {
		library: 'vcsl',
		octaveShift: 12,
		dirs: [
			'Aerophones/Edge-blown Aerophones/Pipe Organ/Quiet',
			'Aerophones/Edge-blown Aerophones/Pipe Organ/Quiet Pedal'
		],
		pattern: /^NT5_(?:Man3Quiet|PedalQuiet)_([A-G]#?-?\d)_rr1\.wav$/,
		maxSec: 4,
		label: 'Pipe organ, quiet manual and pedal stops',
		note: 'Organ sampled by Simon Dalzell of Ivy Audio; redistribution granted by Versilian Studios (Info.txt).'
	},
	piano: {
		library: 'vcsl',
		octaveShift: 0,
		dirs: ['Chordophones/Zithers/Grand Piano, Steinway B/Sus'],
		pattern: /^JHPiano_Sus_Close_([A-G]#?-?\d)_vl3_rr1\.wav$/,
		maxSec: 3.5,
		label: 'Steinway B grand piano, middle velocity'
	},
	violin: {
		library: 'vsco',
		octaveShift: 0,
		dirs: ['Strings/Solo Violin/Arco Vib'],
		pattern: /^LLVln_ArcoVib_([A-G]#?-?\d)_f\.wav$/,
		maxSec: 4,
		label: 'Solo violin, arco with vibrato'
	},
	cello: {
		library: 'vsco',
		octaveShift: 12,
		dirs: ['Strings/Cello Section/susvib'],
		pattern: /^susvib_([A-G]#?-?\d)_v1_1\.wav$/,
		maxSec: 4,
		label: 'Cello section, sustained with vibrato',
		note: 'A cello section, not a solo cello: no CC0 solo cello set was found.'
	},
	flute: {
		library: 'vsco',
		octaveShift: 12,
		dirs: ['Woodwinds/Flute/susvib'],
		pattern: /^LDFlute_susvib_([A-G]#?-?\d)_v1_1\.wav$/,
		maxSec: 4,
		label: 'Flute, sustained with vibrato'
	},
	viola: {
		library: 'vsco',
		octaveShift: 12,
		dirs: ['Strings/Viola Section/susvib'],
		pattern: /^ViolaEns_susvib_([A-G]#?-?\d)_v1_1\.wav$/,
		maxSec: 4,
		label: 'Viola section, sustained with vibrato',
		note: 'A viola section, not a solo viola.'
	},
	oboe: {
		library: 'vsco',
		octaveShift: 12,
		dirs: ['Woodwinds/Oboe/Sus'],
		pattern: /^Oboe_Sus_([A-G]#?-?\d)_v1_Main\.wav$/,
		maxSec: 4,
		label: 'Oboe, sustained'
	},
	bassoon: {
		library: 'vsco',
		octaveShift: 12,
		dirs: ['Woodwinds/Bassoon/sus'],
		pattern: /^PSBassoon_([A-G]#?-?\d)_v1_1\.wav$/,
		maxSec: 4,
		label: 'Bassoon, sustained'
	},
	trumpet: {
		library: 'vsco',
		octaveShift: 12,
		dirs: ['Brass/Trumpet/sus'],
		pattern: /^Sum_SHTrumpet_sus_([A-G]#?-?\d)_v1_rr1\.wav$/,
		maxSec: 4,
		label: 'Trumpet, sustained'
	},
	horn: {
		library: 'vsco',
		octaveShift: 12,
		dirs: ['Brass/F Horn/sus', 'Brass/F Horn/mute'],
		pattern: /^MOHorn_(?:sus|mute)_([A-G]#?-?\d)_v1_1\.wav$/,
		maxSec: 4,
		label: 'Horn in F, sustained',
		levelLufs: -30,
		note: 'The library has no sustained notes between C4 and D5: muted notes fill that gap.'
	}
};

/** Build only the instruments named on the command line; the others keep their files. */
const only = process.argv.slice(2);
const previous = existsSync(join(ROOT, 'static', 'samples', 'LICENSE.json'))
	? (JSON.parse(await readFile(join(ROOT, 'static', 'samples', 'LICENSE.json'), 'utf8')) as {
			instruments: Record<string, { files?: { midi: number }[] }>;
		})
	: null;

const CACHE = join(ROOT, '.cache', 'samples');
const OUT = join(ROOT, 'static', 'samples');
const GENERATED = join(ROOT, 'src', 'lib', 'audio', 'samples.generated.ts');
/** Keep a margin of a few semitones around the range so pitch-shifting stays small at the edges. */
const MARGIN = 3;

async function listTree(lib: Library): Promise<string[]> {
	const res = await fetch(
		`https://api.github.com/repos/${lib.repo}/git/trees/${lib.commit}?recursive=1`,
		{
			headers: { 'user-agent': 'incipit-content-pipeline/0.1' }
		}
	);
	if (!res.ok) throw new Error(`GitHub tree ${lib.repo}: ${res.status}`);
	const json = (await res.json()) as { tree: { path: string; type: string }[] };
	return json.tree.filter((t) => t.type === 'blob').map((t) => t.path);
}

/** Loudness of the first second of a file, in LUFS (ffmpeg ebur128). */
function loudness(file: string): number {
	const out = spawnSync(
		'ffmpeg',
		['-hide_banner', '-nostats', '-t', '1', '-i', file, '-af', 'ebur128', '-f', 'null', '-'],
		{ encoding: 'utf8' }
	).stderr;
	const all = [...out.matchAll(/^\s+I:\s+(-?[\d.]+) LUFS/gm)];
	return Number(all.at(-1)?.[1] ?? NaN);
}

function ffmpeg(input: string, output: string, maxSec: number, gainDb = 0): void {
	const fade = 0.25;
	execFileSync(
		'ffmpeg',
		[
			'-v',
			'error',
			'-y',
			'-i',
			input,
			'-af',
			`silenceremove=start_periods=1:start_threshold=-55dB,atrim=0:${maxSec},afade=t=out:st=${maxSec - fade}:d=${fade}${gainDb ? `,volume=${gainDb.toFixed(1)}dB` : ''}`,
			'-ac',
			'1',
			'-ar',
			'44100',
			'-c:a',
			'libmp3lame',
			'-b:a',
			'96k',
			output
		],
		{ stdio: 'inherit' }
	);
}

const trees = new Map<string, string[]>();
const license: Record<string, unknown> = {};
const notesByInstrument: Record<string, number[]> = {};

for (const [instrument, set] of Object.entries(SETS)) {
	const kept = previous?.instruments[instrument];
	if (only.length && !only.includes(instrument) && kept?.files) {
		license[instrument] = kept;
		notesByInstrument[instrument] = kept.files.map((f) => f.midi);
		continue;
	}
	const lib: Library = LIBRARIES[set.library];
	if (!trees.has(lib.repo)) trees.set(lib.repo, await listTree(lib));
	const [lo, hi] = INSTRUMENT_RANGES[instrument as keyof typeof SETS];
	const chosen = new Map<number, string>();
	for (const dir of set.dirs)
		for (const path of trees.get(lib.repo)!) {
			if (!path.startsWith(`${dir}/`) || path.slice(dir.length + 1).includes('/')) continue;
			const m = set.pattern.exec(path.slice(dir.length + 1));
			const named = m ? nameToMidi(m[1]) : null;
			const midi = named === null ? null : named + set.octaveShift;
			if (midi === null || midi < lo - MARGIN || midi > hi + MARGIN || chosen.has(midi)) continue;
			chosen.set(midi, path);
		}
	// About every third semitone (brief section 7): drop a note closer than 3 semitones to the last kept.
	let last = -Infinity;
	for (const midi of [...chosen.keys()].sort((a, b) => a - b)) {
		if (midi - last < 3) chosen.delete(midi);
		else last = midi;
	}
	if (chosen.size < 4) throw new Error(`${instrument}: only ${chosen.size} samples match`);

	const dir = join(OUT, instrument);
	await rm(dir, { recursive: true, force: true });
	await mkdir(dir, { recursive: true });
	await mkdir(CACHE, { recursive: true });
	const files: { midi: number; file: string; source: string; sha256: string }[] = [];
	let bytes = 0;
	for (const [midi, path] of [...chosen].sort((a, b) => a[0] - b[0])) {
		const cached = join(
			CACHE,
			`${set.library}-${sha256(new TextEncoder().encode(path)).slice(0, 16)}.wav`
		);
		if (!existsSync(cached)) {
			const url = `https://raw.githubusercontent.com/${lib.repo}/${lib.commit}/${path.split('/').map(encodeURIComponent).join('/')}`;
			await writeFile(cached, await download(url));
		}
		const out = join(dir, `${midi}.mp3`);
		ffmpeg(cached, out, set.maxSec);
		if (set.levelLufs !== undefined) {
			// A set recorded at very uneven levels: bring each note to one loudness.
			const gain = set.levelLufs - loudness(out);
			if (Number.isFinite(gain) && Math.abs(gain) > 0.5) ffmpeg(cached, out, set.maxSec, gain);
		}
		bytes += (await stat(out)).size;
		files.push({
			midi,
			file: `${instrument}/${midi}.mp3`,
			source: path,
			sha256: sha256(new Uint8Array(await readFile(cached)))
		});
	}
	// Every file must sound at its MIDI number. YIN can slip an octave on very high notes, so the
	// set passes when the median error is under half a semitone; single outliers are reported.
	const errors = files.map((f) => ({ f, e: yinMidi(join(OUT, f.file)) - f.midi }));
	const median = [...errors.map((x) => x.e)].sort((a, b) => a - b)[Math.floor(errors.length / 2)];
	if (Math.abs(median) > 0.5)
		throw new Error(`${instrument}: samples sound ${median.toFixed(2)} semitones off their names`);
	for (const { f, e } of errors)
		if (Math.abs(e) > 0.5)
			console.warn(
				`samples: ${instrument} ${f.midi} measures ${e.toFixed(1)} semitones off (pitch-detector outlier?)`
			);
	if (bytes > AUDIO.maxBytesPerInstrument)
		throw new Error(
			`${instrument}: ${(bytes / 1e6).toFixed(2)} MB is over the ${AUDIO.maxBytesPerInstrument / 1e6} MB budget`
		);
	notesByInstrument[instrument] = files.map((f) => f.midi);
	license[instrument] = {
		label: set.label,
		library: lib.name,
		repository: `https://github.com/${lib.repo}`,
		commit: lib.commit,
		license: lib.license,
		licenseUrl: lib.licenseUrl,
		...(lib.note || set.note ? { notes: [lib.note, set.note].filter(Boolean) } : {}),
		processing: `Trimmed leading silence, cut to ${set.maxSec} s with a fade, mono MP3 96 kbit/s (ffmpeg).${set.levelLufs !== undefined ? ` Each note is brought to ${set.levelLufs} LUFS: the library records them at very different levels.` : ''}${set.octaveShift ? ' File names in the library are one octave below the sounding pitch (checked with a pitch detector); files here are named by sounding MIDI note.' : ''}`,
		bytes,
		files
	};
	console.log(`samples: ${instrument} ${files.length} notes, ${(bytes / 1024).toFixed(0)} KB`);
}

license.voice = {
	label: 'Substitute for vocal lines: the organ samples, played softly',
	sameFilesAs: 'organ'
};
await writeJson(join(OUT, 'LICENSE.json'), {
	note: 'Every sample set below is CC0 1.0 (public domain dedication). Credit is given on the Credits page.',
	instruments: license
});
await writeText(
	GENERATED,
	`// Generated by scripts/samples.ts. Do not edit.\n// Sampled MIDI notes per instrument; files are static/samples/<instrument>/<midi>.mp3.\nexport const SAMPLED_NOTES = ${JSON.stringify(notesByInstrument, null, '\t')} as const;\n`
);

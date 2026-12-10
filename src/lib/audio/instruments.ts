/**
 * Instrument definitions (brief section 7). Sample files come from scripts/samples.ts; their
 * licenses are in static/samples/LICENSE.json. "voice" is a labeled substitute for vocal lines
 * and plays the organ samples softly.
 */
import type { InstrumentId } from '../content/types.ts';
import type { MessageKey } from '../i18n/en.ts';
import { SAMPLED_NOTES } from './samples.generated.ts';

export interface InstrumentDef {
	/** Folder in static/samples/. */
	samples: keyof typeof SAMPLED_NOTES;
	label: MessageKey;
	/** Played on another instrument's samples; the card says so. */
	substitute: boolean;
	/**
	 * Decibels, to balance instruments against each other. The sample sets are recorded at very
	 * different levels, so each value brings its set to about -28 LUFS. Measured over the first
	 * second of every file (ffmpeg ebur128), mean per set: harpsichord -31.1, organ -36.4,
	 * piano -20.7, violin -23.9, cello -35.8, flute -22.6. "voice" sits 4 dB under the organ.
	 * Measure again when a sample set changes.
	 */
	volume: number;
	attack: number;
	release: number;
}

export const INSTRUMENTS: Record<InstrumentId, InstrumentDef> = {
	harpsichord: {
		samples: 'harpsichord',
		label: 'instrument.harpsichord',
		substitute: false,
		volume: 5,
		attack: 0,
		release: 0.4
	},
	organ: {
		samples: 'organ',
		label: 'instrument.organ',
		substitute: false,
		volume: 14,
		attack: 0.02,
		release: 0.25
	},
	piano: {
		samples: 'piano',
		label: 'instrument.piano',
		substitute: false,
		volume: -7,
		attack: 0,
		release: 0.6
	},
	violin: {
		samples: 'violin',
		label: 'instrument.violin',
		substitute: false,
		volume: -4,
		attack: 0.03,
		release: 0.3
	},
	cello: {
		samples: 'cello',
		label: 'instrument.cello',
		substitute: false,
		volume: 20,
		attack: 0.03,
		release: 0.3
	},
	flute: {
		samples: 'flute',
		label: 'instrument.flute',
		substitute: false,
		volume: -5,
		attack: 0.03,
		release: 0.25
	},
	voice: {
		samples: 'organ',
		label: 'instrument.voice',
		substitute: true,
		volume: 4,
		attack: 0.08,
		release: 0.4
	}
};

/** Sample URLs relative to the samples folder, keyed by MIDI note (Tone.Sampler accepts numbers). */
export function sampleUrls(id: InstrumentId): Record<number, string> {
	const folder = INSTRUMENTS[id].samples;
	return Object.fromEntries(SAMPLED_NOTES[folder].map((midi) => [midi, `${folder}/${midi}.mp3`]));
}

/**
 * Pure scheduling logic for the audio engine: excerpt beats → seconds, voice modes, pan spread
 * and the simultaneous-note cap. No Tone.js here, so it is unit-tested without audio.
 */
import type { Excerpt } from '../content/types.ts';

export type VoiceMode = 'on' | 'solo' | 'mute';

export interface ScheduledNote {
	voice: number;
	index: number;
	midi: number;
	/** Seconds from the start of playback. */
	time: number;
	duration: number;
	velocity: number;
}

export interface Plan {
	notes: ScheduledNote[];
	/** Seconds until the last note ends. */
	length: number;
	/** Notes left out by the cap, for diagnostics. */
	dropped: number;
}

/**
 * Turn an excerpt into timed notes. When more than `maxSounding` notes would sound at once, the
 * notes that start later are left out, inner voices first (outer voices carry the music).
 */
export function plan(excerpt: Excerpt, maxSounding: number): Plan {
	const spb = 60 / excerpt.tempoBpm;
	const outer = new Set([0, excerpt.voices.length - 1]);
	const all: ScheduledNote[] = excerpt.voices.flatMap((v, voice) =>
		v.notes.map((n, index) => ({
			voice,
			index,
			midi: n.midi,
			time: n.t * spb,
			duration: Math.max(0.05, n.d * spb),
			velocity: n.v ?? 0.8
		}))
	);
	all.sort(
		(a, b) =>
			a.time - b.time ||
			Number(outer.has(b.voice)) - Number(outer.has(a.voice)) ||
			a.voice - b.voice
	);
	const kept: ScheduledNote[] = [];
	const ends: number[] = [];
	let dropped = 0;
	for (const note of all) {
		for (let i = ends.length - 1; i >= 0; i--) if (ends[i] <= note.time + 1e-6) ends.splice(i, 1);
		if (ends.length >= maxSounding) {
			dropped++;
			continue;
		}
		ends.push(note.time + note.duration);
		kept.push(note);
	}
	const length = Math.max(0, ...kept.map((n) => n.time + n.duration));
	return { notes: kept, length, dropped };
}

/** Which voices sound: with any solo, only soloed voices; otherwise all but muted ones. */
export function audible(modes: readonly VoiceMode[]): boolean[] {
	const solo = modes.includes('solo');
	return modes.map((m) => (solo ? m === 'solo' : m !== 'mute'));
}

/** Spread voices gently across the stereo field, top voice to the left (-0.3 .. 0.3). */
export function panFor(voice: number, count: number): number {
	if (count < 2) return 0;
	return Number((-0.3 + (0.6 * voice) / (count - 1)).toFixed(3));
}

/** A stable key for one note, used by the piano roll to light it up. */
export const noteKey = (voice: number, index: number) => `${voice}:${index}`;

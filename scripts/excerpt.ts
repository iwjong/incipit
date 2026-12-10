/**
 * Automatic excerpt selection (brief section 6.3). Reads content/ingested/, writes
 * content/excerpts/<workId>/<excerptId>.json and content/excerpts/selection.json (the reasons
 * behind every choice, rendered into PIPELINE_REPORT.md by validate.ts).
 *
 * Deterministic: no randomness, every sort has a tie-break, same input gives the same output.
 * Notes are only selected and cut at the excerpt edges, never added or changed in pitch.
 *
 * Usage: node scripts/excerpt.ts
 */
import { existsSync } from 'node:fs';
import { readdir, rm } from 'node:fs/promises';
import { join } from 'node:path';
import { EXCERPT, EXCERPT_WEIGHTS, ROLE_WEIGHT } from '#lib/config.ts';
import { Excerpt as ExcerptSchema, IngestedMovement, SourcesFile } from '#lib/content/schema.ts';
import type {
	Excerpt,
	IngestedMovement as Movement,
	Note,
	Source,
	Voice
} from '#lib/content/types.ts';
import { beatsToSeconds, findKey, keyName, parseKeyName } from '#lib/content/music.ts';
import { EXCERPTS_DIR, INGESTED_DIR, SOURCES_JSON, readJson, round, writeJson } from './lib/io.ts';

type Role = Excerpt['role'];
type MeasureT = Movement['measures'][number];
const EPS = 1e-6;

export const isFugal = (movement: string) => /fug|contrapunctus|ricercar|canon/i.test(movement);

// ---------------------------------------------------------------- lines and motifs

/** Highest (or lowest) note per onset across the given notes. */
export function skyline(notes: readonly Note[], pick: 'top' | 'bottom' = 'top'): Note[] {
	const at = new Map<number, Note>();
	for (const n of notes) {
		const cur = at.get(n.t);
		if (!cur || (pick === 'top' ? n.midi > cur.midi : n.midi < cur.midi)) at.set(n.t, n);
	}
	return [...at.values()].sort((a, b) => a.t - b.t);
}

export const intervals = (line: readonly Note[]) =>
	line.slice(1).map((n, i) => n.midi - line[i].midi);
const iois = (line: readonly Note[]) => line.slice(1).map((n, i) => round(n.t - line[i].t));

export interface Motif {
	voice: string;
	intervals: number[];
	iois: number[];
	t: number;
}

/** The opening motif: the first notes of the voice that sounds first (highest on a tie). */
export function openingMotif(m: Movement, length: number = EXCERPT.motifNotes): Motif | null {
	const first = [...m.voices]
		.filter((v) => v.notes.length >= length)
		.sort((a, b) => a.notes[0].t - b.notes[0].t || b.notes[0].midi - a.notes[0].midi)[0];
	if (!first) return null;
	const line = skyline(first.notes).slice(0, length);
	return { voice: first.name, intervals: intervals(line), iois: iois(line), t: line[0].t };
}

export interface MotifMatch {
	voice: string;
	t: number;
}

/**
 * Every place a voice states the motif again: same rhythm, same intervals in any transposition,
 * with up to EXCERPT.motifIntervalSlack intervals off by at most two semitones (tonal answers).
 */
export function findMotif(m: Movement, motif: Motif): MotifMatch[] {
	const out: MotifMatch[] = [];
	const n = motif.intervals.length + 1;
	for (const voice of m.voices) {
		const line = skyline(voice.notes);
		for (let i = 0; i + n <= line.length; i++) {
			if (voice.name === motif.voice && Math.abs(line[i].t - motif.t) < EPS) continue;
			let ok = true;
			let slack = EXCERPT.motifIntervalSlack;
			for (let k = 0; k < n - 1 && ok; k++) {
				if (Math.abs(line[i + k + 1].t - line[i + k].t - motif.iois[k]) > EPS) ok = false;
				else {
					const diff = Math.abs(line[i + k + 1].midi - line[i + k].midi - motif.intervals[k]);
					if (diff > 0 && (diff > 2 || slack-- <= 0)) ok = false;
				}
			}
			if (ok) out.push({ voice: voice.name, t: line[i].t });
		}
	}
	return out.sort((a, b) => a.t - b.t || a.voice.localeCompare(b.voice));
}

// ---------------------------------------------------------------- time helpers

const seconds = (m: Movement, from: number, to: number) =>
	beatsToSeconds(to, m.tempo.bpm, m.tempoChanges) -
	beatsToSeconds(from, m.tempo.bpm, m.tempoChanges);

export function measureAt(m: Movement, t: number): MeasureT {
	let found = m.measures[0];
	for (const x of m.measures) if (x.t <= t + EPS) found = x;
	return found;
}

/** Bar-line start for an event at beat t: its bar, or the event itself if it is a late pickup. */
export function startFor(m: Movement, t: number): number {
	const bar = measureAt(m, t);
	return t - bar.t <= bar.beats / 2 + EPS ? bar.t : t;
}

// ---------------------------------------------------------------- phrase ends

const allNotes = (m: Movement) => m.voices.flatMap((v) => v.notes);

/** Local key near beat t: Krumhansl-Schmuckler over the preceding four bars. */
function localKey(m: Movement, t: number): { pc: number; mode: 'major' | 'minor' } {
	const bar = measureAt(m, t);
	const from = m.measures[Math.max(0, m.measures.indexOf(bar) - 4)].t;
	const notes = allNotes(m).filter((n) => n.t >= from && n.t < t + bar.beats);
	return parseKeyName(findKey(notes.length ? notes : allNotes(m))[0].key)!;
}

const rateCache = new WeakMap<Movement, number>();
/** Distinct note onsets per beat over the whole movement. */
function onsetRate(m: Movement): number {
	let rate = rateCache.get(m);
	if (rate === undefined) {
		rate = new Set(allNotes(m).map((n) => n.t)).size / m.durationBeats;
		rateCache.set(m, rate);
	}
	return rate;
}

export interface Cadence {
	score: number;
	reasons: string[];
}

/**
 * How likely a phrase ends on the downbeat of `bar`: a long note or a rest in the top voice,
 * the bass on the local tonic or dominant, a section change at the next bar, or the end.
 */
export function cadenceAt(m: Movement, bar: MeasureT, barsPlayed = 0): Cadence {
	const reasons: string[] = [];
	let score = 0;
	const notes = allNotes(m);
	const bottom = skyline(
		notes.filter((n) => n.t <= bar.t + EPS && n.t + n.d > bar.t + EPS),
		'bottom'
	);
	// Rhythmic arrival: after the downbeat, the music stops or slows well below its usual pace.
	const half = bar.beats / 2;
	const onsets = new Set(
		notes.filter((n) => n.t > bar.t + EPS && n.t < bar.t + half - EPS).map((n) => n.t)
	).size;
	const usual = onsetRate(m) * half;
	if (notes.some((n) => Math.abs(n.t - bar.t) < EPS) && onsets === 0) {
		score += 0.5;
		reasons.push('motion stops after the downbeat');
	} else if (onsets <= Math.max(1, usual / 4)) {
		score += 0.3;
		reasons.push('motion slows after the downbeat');
	}
	if (barsPlayed === 4 || barsPlayed === 8) {
		score += 0.15;
		reasons.push(`arrives in bar ${barsPlayed} of the phrase`);
	}
	const key = localKey(m, bar.t);
	const bass = bottom[0];
	if (bass && bass.midi % 12 === key.pc) {
		score += 0.3;
		reasons.push(`bass on the tonic of ${keyName(key.pc, key.mode)}`);
	} else if (bass && bass.midi % 12 === (key.pc + 7) % 12) {
		score += 0.15;
		reasons.push('bass on the dominant');
	}
	const next = bar.t + bar.beats;
	if (
		m.keySignatures.some((k) => Math.abs(k.t - next) < EPS && k.t > 0) ||
		m.tempoChanges.some((c) => Math.abs(c.t - next) < EPS) ||
		m.markers.some((c) => Math.abs(c.t - next) < EPS)
	) {
		score += 0.2;
		reasons.push('section change at the next bar');
	}
	if (next >= m.durationBeats - EPS) {
		score += 0.4;
		reasons.push('end of the movement');
	}
	return { score: Math.min(1, round(score, 2)), reasons };
}

export interface Cut {
	end: number;
	endBar: MeasureT;
	durationSec: number;
	cadence: Cadence;
	fallback: boolean;
}

/**
 * The excerpt runs to the downbeat of a bar where a phrase likely ends and keeps the notes that
 * arrive on that downbeat (cut to one bar). Chooses the first phrase end that lies 6 to 20 s
 * after the start. Without one, cuts at the bar line nearest 12 s.
 */
export function chooseEnd(m: Movement, start: number): Cut | null {
	const options: Cut[] = [];
	// Full bars counted from the first bar line at or after the start (a pickup is not counted).
	const first = m.measures.findIndex((b) => b.number > 0 && b.t >= start - EPS);
	for (const bar of m.measures) {
		if (bar.t <= start + EPS) continue;
		const arrivals = allNotes(m).filter((n) => Math.abs(n.t - bar.t) < EPS);
		const end = arrivals.length
			? bar.t + Math.min(bar.beats, Math.max(...arrivals.map((n) => n.d)))
			: bar.t;
		const durationSec = seconds(m, start, end);
		if (durationSec > EXCERPT.maxSec + EPS) break;
		if (durationSec < EXCERPT.minSec - EPS) continue;
		options.push({
			end,
			endBar: bar,
			durationSec,
			cadence: cadenceAt(m, bar, m.measures.indexOf(bar) - first + 1),
			fallback: false
		});
	}
	// The brief asks for the nearest phrase end after 6 s: the first option that qualifies.
	const near12 = (c: Cut) => Math.abs(c.durationSec - EXCERPT.fallbackCutSec);
	const phrase = options.find((c) => c.cadence.score >= EXCERPT.minCadence);
	if (phrase) return phrase;
	if (options.length) {
		const best = [...options].sort((a, b) => near12(a) - near12(b) || a.end - b.end)[0];
		return { ...best, fallback: true };
	}
	// Slow music: no bar line between 6 and 20 s. Take the bar line nearest 12 s anyway; the
	// validator rejects it if it is out of range.
	const bars = m.measures.filter((b) => b.t > start + EPS);
	if (!bars.length) return null;
	const bar = [...bars].sort(
		(a, b) => Math.abs(seconds(m, start, a.t) - 12) - Math.abs(seconds(m, start, b.t) - 12)
	)[0];
	return {
		end: bar.t,
		endBar: bar,
		durationSec: seconds(m, start, bar.t),
		cadence: { score: 0, reasons: [] },
		fallback: true
	};
}

// ---------------------------------------------------------------- candidates

export interface Candidate {
	movement: Movement;
	role: Role;
	start: number;
	reason: string;
	/** The voice a fugue entry or theme return is in, for listenFor. */
	voice?: string;
}

export function candidates(m: Movement, isFirstMovement: boolean): Candidate[] {
	const out: Candidate[] = [];
	const add = (role: Role, t: number, reason: string, voice?: string) => {
		const start = startFor(m, t);
		if (!out.some((c) => Math.abs(c.start - start) < EPS))
			out.push({ movement: m, role, start, reason, voice });
	};
	add('opening', 0, isFirstMovement ? 'opening of the first movement' : 'opening of the movement');

	const motif = openingMotif(m);
	if (motif) {
		const fugal = isFugal(m.movement);
		for (const match of findMotif(m, motif)) {
			if (match.t < (m.measures[2]?.t ?? 0) && !fugal) continue; // the opening itself
			add(
				fugal ? 'fugue-entry' : 'theme',
				match.t,
				fugal
					? `subject entry in voice "${match.voice}"`
					: `opening motif returns in voice "${match.voice}"`,
				match.voice
			);
		}
	}
	for (const k of m.keySignatures)
		if (k.t > 0) add('section-start', k.t, `key signature changes to ${k.key}`);
	for (const c of m.tempoChanges) add('section-start', c.t, `tempo changes to ${c.bpm}`);
	for (const c of m.markers) add('section-start', c.t, `marker "${c.text}"`);
	m.measures.forEach((bar, i) => {
		const prev = m.measures[i - 1];
		if (prev && (prev.timeSig[0] !== bar.timeSig[0] || prev.timeSig[1] !== bar.timeSig[1]))
			add('section-start', bar.t, `time signature changes to ${bar.timeSig.join('/')}`);
	});

	// General pauses: every voice is silent for at least a beat. The next entry starts a section
	// (for example the fugue after the toccata when both share one file).
	{
		const notes = [...allNotes(m)].sort((a, b) => a.t - b.t);
		let reach = 0;
		for (const n of notes) {
			if (n.t - reach >= 1 - EPS && reach > 0)
				add('section-start', n.t, `after a general pause at beat ${reach}`);
			reach = Math.max(reach, n.t + n.d);
		}
	}

	// Binary forms: the bar after the strongest cadence in the middle of the movement, which
	// usually starts the second half (MIDI carries no repeat signs or double bars).
	const middle = m.measures.filter(
		(b) => b.t > m.durationBeats * 0.35 && b.t < m.durationBeats * 0.65
	);
	const strongest = middle
		.map((b) => ({ b, c: cadenceAt(m, b) }))
		.sort((a, b) => b.c.score - a.c.score || a.b.t - b.b.t)[0];
	if (strongest && strongest.c.score >= 0.6) {
		const next = m.measures[m.measures.indexOf(strongest.b) + 1];
		if (next)
			add(
				'section-start',
				next.t,
				`bar after the strongest middle cadence (${strongest.c.reasons.join(', ')})`
			);
	}

	// Climax: the densest and highest bar in the last third.
	const late = m.measures.filter(
		(b) => b.t >= m.durationBeats * 0.66 && b.t + b.beats < m.durationBeats - EPS
	);
	if (late.length) {
		const notes = allNotes(m);
		const stats = late.map((b) => {
			const inBar = notes.filter((n) => n.t >= b.t - EPS && n.t < b.t + b.beats - EPS);
			return { b, density: inBar.length / b.beats, high: Math.max(0, ...inBar.map((n) => n.midi)) };
		});
		const maxD = Math.max(...stats.map((s) => s.density)) || 1;
		const maxH = Math.max(...stats.map((s) => s.high)) || 1;
		const top = stats.sort(
			(a, b) =>
				b.density / maxD + b.high / maxH - (a.density / maxD + a.high / maxH) || a.b.t - b.b.t
		)[0];
		add('climax', top.b.t, `densest and highest bar in the last third (bar ${top.b.number})`);
	}
	return out.sort((a, b) => a.start - b.start);
}

// ---------------------------------------------------------------- building and scoring

export interface Built {
	candidate: Candidate;
	cut: Cut;
	measures: [number, number];
	voices: Voice[];
	topIntervals: number[];
	distinctiveness: number;
	clutter: number;
	maxVoices: number;
	maxSimultaneous: number;
}

/** Notes from start up to the cut; onsets relative to the start; durations cut at the end. */
export function slice(m: Movement, start: number, cut: Cut): Voice[] {
	return m.voices
		.map((v) => ({
			name: v.name,
			...(v.instrument ? { instrument: v.instrument } : {}),
			notes: v.notes
				.filter(
					(n) =>
						n.t >= start - EPS && (n.t < cut.endBar.t - EPS || Math.abs(n.t - cut.endBar.t) < EPS)
				)
				.map((n) => ({ ...n, t: round(n.t - start), d: round(Math.min(n.d, cut.end - n.t)) }))
				.filter((n) => n.d > 0)
		}))
		.filter((v) => v.notes.length);
}

function maxSounding(voices: readonly Voice[]): { voices: number; notes: number } {
	const events: [number, number, string][] = [];
	for (const v of voices)
		for (const n of v.notes) {
			events.push([n.t, 1, v.name], [n.t + n.d, -1, v.name]);
		}
	events.sort((a, b) => a[0] - b[0] || a[1] - b[1]);
	let notes = 0;
	let maxNotes = 0;
	let maxVoices = 0;
	const active = new Map<string, number>();
	for (const [, delta, name] of events) {
		notes += delta;
		active.set(name, (active.get(name) ?? 0) + delta);
		maxNotes = Math.max(maxNotes, notes);
		maxVoices = Math.max(maxVoices, [...active.values()].filter((x) => x > 0).length);
	}
	return { voices: maxVoices, notes: maxNotes };
}

export function build(c: Candidate): Built | null {
	const m = c.movement;
	const cut = chooseEnd(m, c.start);
	if (!cut) return null;
	const voices = slice(m, c.start, cut);
	if (!voices.length) return null;
	const top = skyline(voices.flatMap((v) => v.notes));
	const ints = intervals(top);
	const rhythms = iois(top);
	const distinctiveness = round(
		0.5 * Math.min(1, new Set(ints).size / Math.min(12, Math.max(1, ints.length))) +
			0.5 * Math.min(1, new Set(rhythms).size / Math.min(6, Math.max(1, rhythms.length))),
		3
	);
	const sounding = maxSounding(voices);
	const clutter =
		sounding.voices > EXCERPT.maxVoices || sounding.notes > EXCERPT.maxSimultaneousNotes ? 1 : 0;
	const startBar = measureAt(m, c.start);
	const endBar = cut.end > cut.endBar.t + EPS ? cut.endBar : measureAt(m, cut.endBar.t - EPS);
	return {
		candidate: c,
		cut,
		measures: [startBar.t < c.start - EPS ? startBar.number : startBar.number, endBar.number],
		voices,
		topIntervals: ints,
		distinctiveness,
		clutter,
		maxVoices: sounding.voices,
		maxSimultaneous: sounding.notes
	};
}

/** Share of the shorter interval sequence found in order in the other (LCS), first 24 intervals. */
export function similarity(a: readonly number[], b: readonly number[]): number {
	const x = a.slice(0, 24);
	const y = b.slice(0, 24);
	if (!x.length || !y.length) return 0;
	const dp = Array.from({ length: x.length + 1 }, () => new Array<number>(y.length + 1).fill(0));
	for (let i = 1; i <= x.length; i++)
		for (let j = 1; j <= y.length; j++)
			dp[i][j] =
				x[i - 1] === y[j - 1] ? dp[i - 1][j - 1] + 1 : Math.max(dp[i - 1][j], dp[i][j - 1]);
	return round(dp[x.length][y.length] / Math.min(x.length, y.length), 3);
}

export interface Scored {
	built: Built;
	score: number;
	parts: Record<keyof typeof EXCERPT_WEIGHTS, number>;
}

export function score(b: Built, kept: readonly Built[]): Scored {
	const sim = Math.max(0, ...kept.map((k) => similarity(b.topIntervals, k.topIntervals)));
	const same = kept.some((k) => k.candidate.movement.sourceId === b.candidate.movement.sourceId)
		? 1
		: 0;
	const parts = {
		structure: ROLE_WEIGHT[b.candidate.role],
		distinctiveness: b.distinctiveness,
		cadence: b.cut.fallback ? 0 : b.cut.cadence.score,
		similarity: sim,
		sameMovement: same,
		clutter: b.clutter
	};
	const w = EXCERPT_WEIGHTS;
	const total =
		w.structure * parts.structure +
		w.distinctiveness * parts.distinctiveness +
		w.cadence * parts.cadence -
		w.similarity * parts.similarity -
		w.sameMovement * parts.sameMovement -
		w.clutter * parts.clutter;
	return { built: b, score: round(total, 3), parts };
}

function overlaps(a: Built, b: Built): boolean {
	if (a.candidate.movement.sourceId !== b.candidate.movement.sourceId) return false;
	const common =
		Math.min(a.measures[1], b.measures[1]) - Math.max(a.measures[0], b.measures[0]) + 1;
	if (common <= 0) return false;
	const shorter = Math.min(a.measures[1] - a.measures[0] + 1, b.measures[1] - b.measures[0] + 1);
	return common / shorter > EXCERPT.maxMeasureOverlap;
}

export interface Selection {
	kept: Scored[];
	rejected: { built: Built; score: number; why: string }[];
	candidates: number;
}

/** Keep the first-movement opening, then the best non-overlapping candidates, up to the maximum. */
export function select(movements: readonly Movement[]): Selection {
	const ordered = [...movements].sort((a, b) => a.order - b.order);
	const built = ordered
		.flatMap((m, i) => candidates(m, i === 0))
		.map(build)
		.filter((b): b is Built => b !== null);
	const kept: Scored[] = [];
	const rejected: Selection['rejected'] = [];
	const opening = built.find(
		(b) => b.candidate.movement === ordered[0] && b.candidate.role === 'opening'
	);
	if (opening) kept.push(score(opening, []));
	// A candidate the validator would reject must not be kept: it would exclude the whole work.
	// So drop what overlaps the opening (the loop below only compares with later picks) and what
	// could not be cut to the allowed length (the last bars of a movement).
	let pool = built.filter((b) => {
		if (b === opening) return false;
		const why =
			opening && overlaps(b, opening)
				? `overlaps ${idFor(opening)}`
				: b.cut.durationSec < EXCERPT.minSec - EPS || b.cut.durationSec > EXCERPT.maxSec + EPS
					? `length outside ${EXCERPT.minSec}-${EXCERPT.maxSec} s`
					: null;
		if (why) rejected.push({ built: b, score: score(b, opening ? [opening] : []).score, why });
		return !why;
	});
	while (kept.length < EXCERPT.maxPerWork && pool.length) {
		const ranked = pool
			.map((b) =>
				score(
					b,
					kept.map((k) => k.built)
				)
			)
			.sort(
				(a, b) =>
					b.score - a.score ||
					a.built.candidate.movement.order - b.built.candidate.movement.order ||
					a.built.candidate.start - b.built.candidate.start
			);
		const best = ranked[0];
		if (best.score <= 0 && kept.length >= EXCERPT.minPerWork) break;
		kept.push(best);
		pool = pool.filter((b) => {
			if (b === best.built) return false;
			if (overlaps(b, best.built)) {
				rejected.push({
					built: b,
					score: score(
						b,
						kept.map((k) => k.built)
					).score,
					why: `overlaps ${idFor(best.built)}`
				});
				return false;
			}
			return true;
		});
	}
	// Short movements can have no structural point beside the opening (no motif return, no
	// middle cadence, a climax too near the end to cut). A work needs EXCERPT.minPerWork
	// excerpts, so fill up from plain bar lines: role "other", lowest structural weight, same
	// length and overlap rules as every other excerpt.
	if (kept.length < EXCERPT.minPerWork) {
		const taken = new Set(
			built.map((b) => `${b.candidate.movement.sourceId}@${b.candidate.start}`)
		);
		let fillers = ordered
			.flatMap((m) =>
				m.measures
					.filter((bar) => bar.number > 0)
					.map((bar): Candidate => ({
						movement: m,
						role: 'other',
						start: startFor(m, bar.t),
						reason: `bar ${bar.number}: a short movement with no other structural point`
					}))
			)
			.filter((c) => !taken.has(`${c.movement.sourceId}@${c.start}`))
			.map(build)
			.filter((b): b is Built => b !== null)
			.filter(
				(b) =>
					b.cut.durationSec >= EXCERPT.minSec - EPS && b.cut.durationSec <= EXCERPT.maxSec + EPS
			);
		while (kept.length < EXCERPT.minPerWork) {
			fillers = fillers.filter((b) => !kept.some((k) => overlaps(b, k.built)));
			const best = fillers
				.map((b) =>
					score(
						b,
						kept.map((k) => k.built)
					)
				)
				.sort(
					(x, y) =>
						y.score - x.score ||
						x.built.candidate.movement.order - y.built.candidate.movement.order ||
						x.built.candidate.start - y.built.candidate.start
				)[0];
			if (!best) break;
			kept.push(best);
		}
	}
	for (const b of pool)
		rejected.push({
			built: b,
			score: score(
				b,
				kept.map((k) => k.built)
			).score,
			why: 'lower score'
		});
	rejected.sort((a, b) => b.score - a.score || a.built.candidate.start - b.built.candidate.start);
	return { kept, rejected, candidates: built.length };
}

// ---------------------------------------------------------------- output

const slug = (s: string) =>
	s
		.normalize('NFD')
		.replace(/[̀-ͯ]/g, '')
		.toLowerCase()
		.replace(/\([^)]*\)/g, '')
		.replace(/[^a-z0-9]+/g, '-')
		.replace(/^-|-$/g, '');

export const idFor = (b: Built) =>
	`${b.candidate.movement.workId}-${slug(b.candidate.movement.movement)}-m${b.measures[0]}`;

export function difficulty(b: Built, isFirstMovement: boolean): 1 | 2 | 3 {
	const role = b.candidate.role;
	if (role === 'opening') return isFirstMovement ? 1 : 2;
	if (role === 'theme') return 2;
	return 3;
}

/** Key at the start: the key signature (or C major) read as major or relative minor, whichever fits. */
export function keyAtStart(m: Movement, start: number, voices: readonly Voice[]): string {
	const sig = [...m.keySignatures].filter((k) => k.t <= start + EPS).pop();
	const parsed = sig ? parseKeyName(sig.key) : { pc: 0, mode: 'major' as const };
	if (!parsed) return '';
	const major = parsed.mode === 'major' ? parsed.pc : (parsed.pc + 3) % 12;
	const options = [keyName(major, 'major'), keyName((major + 9) % 12, 'minor')];
	const ranking = findKey(voices.flatMap((v) => v.notes));
	return options.sort(
		(a, b) => ranking.findIndex((k) => k.key === a) - ranking.findIndex((k) => k.key === b)
	)[0];
}

/** listenFor from structural facts only: which voice states the subject or theme. */
export function listenFor(b: Built): string | undefined {
	const { role, voice } = b.candidate;
	if (!voice || b.voices.length < 2 || (role !== 'fugue-entry' && role !== 'theme'))
		return undefined;
	const mean = (v: Voice) => v.notes.reduce((s, n) => s + n.midi, 0) / v.notes.length;
	const ranked = [...b.voices].sort((x, y) => mean(y) - mean(x)).map((v) => v.name);
	const at = ranked.indexOf(voice);
	if (at === -1) return undefined;
	const where =
		at === 0
			? 'the highest voice'
			: at === ranked.length - 1
				? 'the lowest voice'
				: 'an inner voice';
	return role === 'fugue-entry'
		? `The subject enters in ${where}.`
		: `The opening theme returns in ${where}.`;
}

export function toExcerpt(s: Scored, source: Source, isFirstMovement: boolean): Excerpt {
	const b = s.built;
	const m = b.candidate.movement;
	const bar = measureAt(m, b.candidate.start);
	const midi = source.files.find((f) => f.role === 'midi' || f.role === 'archive')!;
	const tempo =
		[...m.tempoChanges].filter((c) => c.t <= b.candidate.start + EPS).pop()?.bpm ?? m.tempo.bpm;
	const lf = listenFor(b);
	return ExcerptSchema.parse({
		id: idFor(b),
		workId: m.workId,
		movement: m.movement,
		measures: b.measures,
		role: b.candidate.role,
		difficulty: difficulty(b, isFirstMovement),
		tempoBpm: tempo,
		timeSig: bar.timeSig,
		keyAtStart: keyAtStart(m, b.candidate.start, b.voices),
		durationSec: round(b.cut.durationSec, 2),
		instrument: m.instrument,
		voices: b.voices,
		...(lf ? { listenFor: lf } : {}),
		source: {
			file: source.entry ? `${midi.name}#${source.entry}` : midi.name,
			origin: source.origin,
			url: source.page,
			license: source.license,
			...(source.editor ? { editor: source.editor } : {})
		},
		score: s.score
	});
}

/** Machine-readable reasons for the report. */
export interface SelectionReport {
	works: {
		workId: string;
		candidates: number;
		kept: {
			id: string;
			role: Role;
			movement: string;
			measures: [number, number];
			durationSec: number;
			score: number;
			parts: Scored['parts'];
			why: string;
			end: string;
			cadence: number;
			fallback: boolean;
		}[];
		rejected: { id: string; role: Role; score: number; why: string }[];
	}[];
}

const endReason = (cut: Cut) =>
	cut.fallback
		? `no phrase end found in 6-20 s; cut at the bar line nearest 12 s (cadence ${cut.cadence.score})`
		: `phrase end at bar ${cut.endBar.number}: ${cut.cadence.reasons.join(', ')} (cadence ${cut.cadence.score})`;

if (import.meta.main) {
	const { sources } = await readJson(SOURCES_JSON, SourcesFile);
	const byWork = new Map<string, Movement[]>();
	for (const dir of existsSync(INGESTED_DIR) ? (await readdir(INGESTED_DIR)).sort() : [])
		for (const file of (await readdir(join(INGESTED_DIR, dir))).sort()) {
			const m = await readJson(join(INGESTED_DIR, dir, file), IngestedMovement);
			byWork.set(m.workId, [...(byWork.get(m.workId) ?? []), m]);
		}
	if (!byWork.size) throw new Error('Nothing ingested. Run npm run ingest first.');

	await rm(EXCERPTS_DIR, { recursive: true, force: true });
	const report: SelectionReport = { works: [] };
	let total = 0;
	for (const [workId, movements] of [...byWork].sort((a, b) => a[0].localeCompare(b[0]))) {
		const firstOrder = Math.min(...movements.map((m) => m.order));
		const sel = select(movements);
		for (const s of sel.kept) {
			const m = s.built.candidate.movement;
			const source = sources.find((x) => x.id === m.sourceId)!;
			const excerpt = toExcerpt(s, source, m.order === firstOrder);
			await writeJson(join(EXCERPTS_DIR, workId, `${excerpt.id}.json`), excerpt);
			total++;
		}
		report.works.push({
			workId,
			candidates: sel.candidates,
			kept: sel.kept.map((s) => ({
				id: idFor(s.built),
				role: s.built.candidate.role,
				movement: s.built.candidate.movement.movement,
				measures: s.built.measures,
				durationSec: round(s.built.cut.durationSec, 2),
				score: s.score,
				parts: s.parts,
				why: s.built.candidate.reason,
				end: endReason(s.built.cut),
				cadence: s.built.cut.cadence.score,
				fallback: s.built.cut.fallback
			})),
			rejected: sel.rejected.slice(0, 5).map((r) => ({
				id: idFor(r.built),
				role: r.built.candidate.role,
				score: r.score,
				why: r.why
			}))
		});
	}
	await writeJson(join(EXCERPTS_DIR, 'selection.json'), report);
	console.log(`excerpt: ${total} excerpts for ${byWork.size} works → content/excerpts/`);
}

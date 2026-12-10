/**
 * The audio engine (brief section 7): one singleton wrapping Tone.js, loaded on first use so it
 * stays out of the first-load bundle.
 *
 *   load(instruments)   fetch and decode sample sets (lazy, per instrument)
 *   play(excerpt, opts) schedule every note on the Transport; each voice has its own channel
 *                        (volume, pan, solo, mute); a synth stands in while samples load
 *   stop()
 *   onNote(cb)          visual sync, driven by Tone.Draw at the scheduled time
 *   state               idle | loading | playing (reactive)
 */
import { resolve } from '$app/paths';
import { AUDIO } from '../config.ts';
import type { Excerpt, InstrumentId } from '../content/types.ts';
import { INSTRUMENTS, sampleUrls } from './instruments.ts';
import { audible, panFor, plan, type VoiceMode } from './schedule.ts';
import { requestPlaybackSession } from './unlock.ts';

type ToneModule = typeof import('tone');
type Channel = InstanceType<ToneModule['Channel']>;
type Sampler = InstanceType<ToneModule['Sampler']>;
type PolySynth = InstanceType<ToneModule['PolySynth']>;
type Buffers = InstanceType<ToneModule['ToneAudioBuffers']>;

export type EngineState = 'idle' | 'loading' | 'playing';

export interface NoteEvent {
	voice: number;
	index: number;
	on: boolean;
}

export interface PlayOptions {
	/** Mode per voice name. Missing voices are "on". */
	voices?: Record<string, VoiceMode>;
}

class AudioEngine {
	state = $state<EngineState>('idle');
	/** The context was running and the system suspended it (for example a phone call). */
	suspended = $state(false);
	/** Instruments whose samples are decoded. */
	ready = $state<Partial<Record<InstrumentId, boolean>>>({});

	#tone: ToneModule | null = null;
	#unlocked = false;
	#wired = false;
	#buffers = new Map<string, Promise<Buffers>>();
	#decoded = new Map<string, Buffers>();
	#listeners = new Set<(e: NoteEvent) => void>();
	#channels: Channel[] = [];
	#instruments: (Sampler | PolySynth)[] = [];
	#voiceNames: string[] = [];
	#run = 0;

	async #loadTone(): Promise<ToneModule> {
		if (!this.#tone) {
			const tone = await import('tone');
			// Larger buffers suit listening on phones better than the default "interactive".
			tone.setContext(new tone.Context({ latencyHint: 'playback', lookAhead: 0.1 }));
			this.#tone = tone;
		}
		return this.#tone;
	}

	/**
	 * Load Tone.js ahead of the first tap, so that `unlock()` inside the tap handler does not wait
	 * on the network (Safari only lets audio start close to the gesture).
	 */
	async prepare(): Promise<void> {
		await this.#loadTone();
	}

	/** Sound can start without a tap: a tap already unlocked the context and it is running. */
	get unlocked(): boolean {
		return this.#unlocked && this.#tone?.getContext().state === 'running';
	}

	/**
	 * Try to start sound without a new tap (an earlier tap on this page may allow it). Resolves
	 * false if the browser still waits for a tap; then call `unlock()` from one.
	 */
	async tryUnlock(ms = 400): Promise<boolean> {
		await this.#loadTone();
		if (this.unlocked) return true;
		const started = this.unlock().then(
			() => true,
			() => false
		);
		return Promise.race([started, new Promise<boolean>((done) => setTimeout(done, ms, false))]);
	}

	/** Must run inside a user gesture (tap). Safe to call on every tap. */
	async unlock(): Promise<void> {
		const tone = await this.#loadTone();
		if (!this.#wired) {
			this.#wired = true;
			requestPlaybackSession();
			document.addEventListener('visibilitychange', () => void this.#resume());
			tone.getContext().on('statechange', () => {
				this.suspended = this.#unlocked && tone.getContext().state !== 'running';
			});
		}
		await tone.start();
		this.#unlocked = true;
		this.suspended = false;
	}

	async #resume(): Promise<void> {
		if (document.visibilityState !== 'visible' || !this.#tone || !this.#unlocked) return;
		try {
			await this.#tone.getContext().resume();
		} catch {
			// Needs a tap; the layout shows the resume banner while `suspended` is true.
		}
		this.suspended = this.#tone.getContext().state !== 'running';
	}

	/** Fetch and decode the sample sets. Resolves when all are ready; failures reject. */
	async load(ids: readonly InstrumentId[]): Promise<void> {
		const tone = await this.#loadTone();
		await Promise.all(
			[...new Set(ids)].map((id) => {
				const folder = INSTRUMENTS[id].samples;
				let pending = this.#buffers.get(folder);
				if (!pending) {
					pending = new Promise<Buffers>((done, fail) => {
						const buffers: Buffers = new tone.ToneAudioBuffers({
							urls: sampleUrls(id),
							baseUrl: `${resolve('/')}samples/`,
							onload: () => done(buffers),
							onerror: fail
						});
					});
					this.#buffers.set(folder, pending);
					pending.then(
						(b) => {
							this.#decoded.set(folder, b);
							for (const [key, def] of Object.entries(INSTRUMENTS))
								if (def.samples === folder) this.ready[key as InstrumentId] = true;
						},
						() => this.#buffers.delete(folder)
					);
				}
				return pending;
			})
		);
	}

	onNote(cb: (e: NoteEvent) => void): () => void {
		this.#listeners.add(cb);
		return () => this.#listeners.delete(cb);
	}

	#emit(e: NoteEvent): void {
		for (const cb of this.#listeners) cb(e);
	}

	/** One voice's sound source: the sampler if its samples are decoded, else a soft synth. */
	#source(tone: ToneModule, id: InstrumentId): Sampler | PolySynth {
		const def = INSTRUMENTS[id];
		const buffers = this.#decoded.get(def.samples);
		if (buffers) {
			const urls = Object.fromEntries(
				Object.keys(sampleUrls(id)).map((midi) => [midi, buffers.get(Number(midi))])
			);
			return new tone.Sampler({
				urls,
				attack: def.attack,
				release: def.release,
				volume: def.volume
			});
		}
		return new tone.PolySynth(tone.Synth, {
			volume: def.volume - 8,
			oscillator: { type: 'triangle' },
			envelope: { attack: 0.005, decay: 0.4, sustain: 0.25, release: 0.3 }
		});
	}

	/**
	 * Play an excerpt from the start. Resolves when playback is scheduled. Calls made while a
	 * previous call is still loading win over it (the earlier one is dropped).
	 */
	async play(excerpt: Excerpt, opts: PlayOptions = {}): Promise<void> {
		const run = ++this.#run;
		this.stop();
		const tone = await this.#loadTone();
		await this.unlock();
		const ids = [...new Set(excerpt.voices.map((v) => v.instrument ?? excerpt.instrument))];
		const missing = ids.filter((id) => !this.ready[id]);
		if (missing.length) {
			this.state = 'loading';
			// Wait briefly for samples; if they are slow, start with the synth stand-in.
			await Promise.race([
				this.load(missing).catch(() => undefined),
				new Promise((r) => setTimeout(r, 2500))
			]);
		}
		if (run !== this.#run) return;

		const transport = tone.getTransport();
		const draw = tone.getDraw();
		const { notes, length } = plan(excerpt, AUDIO.maxSoundingNotes);
		this.#voiceNames = excerpt.voices.map((v) => v.name);
		const modes = this.#voiceNames.map((name) => opts.voices?.[name] ?? 'on');
		const on = audible(modes);

		this.#channels = excerpt.voices.map((_, i) =>
			new tone.Channel({ pan: panFor(i, excerpt.voices.length), mute: !on[i] }).toDestination()
		);
		this.#instruments = excerpt.voices.map((v, i) =>
			this.#source(tone, v.instrument ?? excerpt.instrument).connect(this.#channels[i])
		);

		for (const n of notes) {
			const source = this.#instruments[n.voice];
			const freq = tone.Frequency(n.midi, 'midi').toFrequency();
			transport.schedule((time) => {
				source.triggerAttackRelease(freq, n.duration, time, n.velocity);
				draw.schedule(() => this.#emit({ voice: n.voice, index: n.index, on: true }), time);
				draw.schedule(
					() => this.#emit({ voice: n.voice, index: n.index, on: false }),
					time + n.duration
				);
			}, n.time);
		}
		transport.schedule((time) => {
			draw.schedule(() => {
				if (run === this.#run) this.stop();
			}, time);
		}, length + 0.4);
		transport.start('+0.05');
		this.state = 'playing';
	}

	/** Change one voice's mode while playing (solo, mute or on). */
	setVoices(voices: Record<string, VoiceMode>): void {
		const on = audible(this.#voiceNames.map((name) => voices[name] ?? 'on'));
		this.#channels.forEach((c, i) => (c.mute = !on[i]));
	}

	stop(): void {
		const tone = this.#tone;
		if (tone) {
			const transport = tone.getTransport();
			transport.stop();
			transport.cancel(0);
			tone.getDraw().cancel(0);
			for (const i of this.#instruments) i.dispose();
			for (const c of this.#channels) c.dispose();
		}
		this.#instruments = [];
		this.#channels = [];
		this.#emit({ voice: -1, index: -1, on: false });
		if (this.state !== 'idle') this.state = 'idle';
	}

	/**
	 * Let what plays die away and then stop. Used when the card turns over: the answer is given,
	 * the music should leave, not break off. A new play() during the fade wins over it.
	 */
	fadeOut(seconds: number = AUDIO.fadeOutSec): void {
		if (!this.#channels.length) return this.stop();
		const run = this.#run;
		for (const c of this.#channels) c.volume.rampTo(-60, seconds);
		setTimeout(
			() => {
				if (run === this.#run) this.stop();
			},
			seconds * 1000 + 50
		);
	}

	/** Settings sound check: one sustained test tone in the middle of the instrument's range. */
	async soundCheck(id: InstrumentId): Promise<void> {
		const run = ++this.#run;
		this.stop();
		const tone = await this.#loadTone();
		await this.unlock();
		this.state = 'loading';
		await this.load([id]);
		if (run !== this.#run) return;
		const channel = new tone.Channel().toDestination();
		const source = this.#source(tone, id).connect(channel);
		this.#channels = [channel];
		this.#instruments = [source];
		const midi = id === 'cello' ? 48 : id === 'violin' || id === 'flute' ? 72 : 60;
		this.state = 'playing';
		source.triggerAttackRelease(tone.Frequency(midi, 'midi').toFrequency(), 1.5);
		setTimeout(() => {
			if (run === this.#run) this.stop();
		}, 2200);
	}
}

/** The one engine for the whole app. */
export const engine = new AudioEngine();

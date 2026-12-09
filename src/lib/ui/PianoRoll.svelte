<script lang="ts">
	import { onDestroy } from 'svelte';
	import { SvelteSet } from 'svelte/reactivity';
	import { engine } from '#lib/audio/engine.svelte.ts';
	import { audible, noteKey, type VoiceMode } from '#lib/audio/schedule.ts';
	import type { Excerpt } from '#lib/content/types.ts';
	import { t } from '#lib/i18n/index.ts';

	interface Props {
		excerpt: Excerpt;
		/** Voice modes, so muted voices fade. */
		modes?: readonly VoiceMode[];
		/** Light notes up while the engine plays (off for rolls that are not playing). */
		live?: boolean;
	}
	let { excerpt, modes = [], live = true }: Props = $props();

	// Drawing units: 24 per beat across, 6 per semitone down; the SVG scales to its box.
	const UX = 24;
	const UY = 6;

	const all = $derived(excerpt.voices.flatMap((v) => v.notes));
	const lo = $derived(Math.min(...all.map((n) => n.midi)) - 2);
	const hi = $derived(Math.max(...all.map((n) => n.midi)) + 2);
	const end = $derived(Math.max(...all.map((n) => n.t + n.d)));
	const width = $derived(end * UX);
	const height = $derived((hi - lo + 1) * UY);
	const bar = $derived((excerpt.timeSig[0] * 4) / excerpt.timeSig[1]);
	const bars = $derived(Array.from({ length: Math.floor(end / bar) }, (_, i) => (i + 1) * bar));
	const on = $derived(audible(excerpt.voices.map((_, i) => modes[i] ?? 'on')));

	const active = new SvelteSet<string>();
	const unsubscribe = engine.onNote((e) => {
		if (e.voice < 0) active.clear();
		else if (!live) return;
		else if (e.on) active.add(noteKey(e.voice, e.index));
		else active.delete(noteKey(e.voice, e.index));
	});
	onDestroy(unsubscribe);
	// A roll that stops being the live one drops its highlights.
	$effect(() => {
		if (!live) active.clear();
	});
</script>

<figure class="roll">
	<svg
		viewBox="0 0 {width} {height}"
		preserveAspectRatio="none"
		role="img"
		aria-label={t('play.roll')}
	>
		{#each bars as x (x)}
			<line x1={x * UX} x2={x * UX} y1="0" y2={height} class="bar" />
		{/each}
		{#each excerpt.voices as voice, v (v)}
			<g class="voice" class:silent={!on[v]}>
				{#each voice.notes as n, i (i)}
					<rect
						x={n.t * UX}
						y={(hi - n.midi) * UY}
						width={Math.max(2, n.d * UX - 2)}
						height={UY}
						rx="2"
						class:lit={active.has(noteKey(v, i))}
					/>
				{/each}
			</g>
		{/each}
	</svg>
</figure>

<style>
	.roll {
		margin: 0;
		height: clamp(150px, 34vh, 240px);
		padding: var(--space-3);
		border: 1px solid var(--line);
		border-radius: var(--radius-surface);
		background: var(--surface);
	}

	svg {
		display: block;
		width: 100%;
		height: 100%;
	}

	.bar {
		stroke: var(--line);
		stroke-width: 1;
		vector-effect: non-scaling-stroke;
	}

	rect {
		fill: var(--text);
		opacity: 0.3;
		transition:
			fill var(--dur-fast) linear,
			opacity var(--dur-fast) linear;
	}

	rect.lit {
		fill: var(--accent);
		opacity: 1;
	}

	.silent rect {
		opacity: 0.08;
	}
</style>

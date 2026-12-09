<script lang="ts">
	import { untrack } from 'svelte';
	import { resolve } from '$app/paths';
	import { engine } from '#lib/audio/engine.svelte.ts';
	import { INSTRUMENTS } from '#lib/audio/instruments.ts';
	import type { VoiceMode } from '#lib/audio/schedule.ts';
	import { APP_NAME } from '#lib/config.ts';
	import { excerptIds, loadExcerpt } from '#lib/content/loader.ts';
	import type { Excerpt } from '#lib/content/types.ts';
	import { t } from '#lib/i18n/index.ts';
	import Icon from '#lib/ui/Icon.svelte';
	import PianoRoll from '#lib/ui/PianoRoll.svelte';
	import PlayButton from '#lib/ui/PlayButton.svelte';
	import VoiceControls from '#lib/ui/VoiceControls.svelte';

	// M3 preview of the audio engine on every shipped excerpt. M4 replaces this with the session.
	let index = $state(0);
	let excerpt = $state<Excerpt | null>(null);
	let failed = $state(false);
	let modes = $state<VoiceMode[]>([]);
	let audioError = $state(false);

	$effect(() => {
		const id = excerptIds[index];
		// Untracked: stop() reads engine.state, which must not re-run this effect.
		untrack(() => engine.stop());
		excerpt = null;
		failed = false;
		modes = [];
		loadExcerpt(id).then(
			(e) => {
				if (excerptIds[index] === id) excerpt = e;
			},
			() => (failed = true)
		);
	});

	$effect(() => () => untrack(() => engine.stop()));

	const instrument = $derived(excerpt ? t(INSTRUMENTS[excerpt.instrument].label) : '');
	const voiceModes = $derived(
		excerpt ? Object.fromEntries(excerpt.voices.map((v, i) => [v.name, modes[i] ?? 'on'])) : {}
	);

	async function toggle() {
		if (!excerpt) return;
		if (engine.state !== 'idle') return engine.stop();
		audioError = false;
		try {
			await engine.play(excerpt, { voices: voiceModes });
		} catch (error) {
			console.error(error);
			audioError = true;
			engine.stop();
		}
	}

	function setModes(next: VoiceMode[]) {
		modes = next;
		engine.setVoices(voiceModes);
	}

	const step = (delta: number) => (index = (index + delta + excerptIds.length) % excerptIds.length);
</script>

<svelte:head>
	<title>{t('play.title')} · {APP_NAME}</title>
</svelte:head>

<main class="page stack">
	<a class="close" href={resolve('/')} aria-label={t('nav.back')}>
		<Icon name="x" />
	</a>
	<h1 class="page-title">{t('play.title')}</h1>
	<p class="muted">{t('play.placeholder')}</p>

	<div class="pager">
		<button type="button" class="nav prev" aria-label={t('play.previous')} onclick={() => step(-1)}>
			<Icon name="caret-right" />
		</button>
		<span class="num muted">{t('play.position', { n: index + 1, total: excerptIds.length })}</span>
		<button type="button" class="nav" aria-label={t('play.next')} onclick={() => step(1)}>
			<Icon name="caret-right" />
		</button>
	</div>

	{#if failed}
		<p role="alert">{t('play.loadError')}</p>
	{:else if excerpt}
		<PianoRoll {excerpt} {modes} />
		<p class="muted small">{t('play.playedOn', { instrument })}</p>
		{#if excerpt.voices.length > 1}
			<VoiceControls count={excerpt.voices.length} {modes} onchange={setModes} />
		{/if}
	{:else}
		<div class="roll-placeholder" aria-hidden="true"></div>
	{/if}

	<div class="primary">
		{#if audioError}
			<p role="alert" class="small">{t('audio.error')}</p>
		{/if}
		<PlayButton
			playing={engine.state === 'playing'}
			loading={engine.state === 'loading'}
			onclick={toggle}
		/>
	</div>
</main>

<style>
	.stack {
		display: grid;
		gap: var(--space-3);
		align-content: start;
		min-height: 100dvh;
		padding-bottom: calc(var(--safe-bottom) + var(--space-8));
	}

	.close {
		display: grid;
		place-items: center;
		justify-self: end;
		width: var(--tap);
		height: var(--tap);
		margin-right: calc(var(--space-2) * -1);
		border-radius: var(--radius-pill);
		color: var(--text-muted);
	}

	.pager {
		display: flex;
		align-items: center;
		justify-content: space-between;
	}

	.nav {
		display: grid;
		place-items: center;
		width: var(--tap);
		height: var(--tap);
		border: 1px solid var(--line-control);
		border-radius: var(--radius-pill);
		background: none;
		color: var(--text);
		cursor: pointer;
	}

	.prev :global(svg) {
		transform: scaleX(-1);
	}

	.small {
		font-size: var(--text-sm);
	}

	.roll-placeholder {
		height: clamp(150px, 34vh, 240px);
		border-radius: var(--radius-surface);
		background: var(--surface-sunken);
	}

	/* The primary action sits low on the screen, in thumb reach. */
	.primary {
		display: grid;
		justify-items: center;
		gap: var(--space-3);
		margin-top: auto;
		padding-top: var(--space-4);
	}
</style>

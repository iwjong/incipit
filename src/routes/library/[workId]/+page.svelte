<script lang="ts">
	import { untrack } from 'svelte';
	import { resolve } from '$app/paths';
	import { engine } from '#lib/audio/engine.svelte.ts';
	import { INSTRUMENTS } from '#lib/audio/instruments.ts';
	import type { VoiceMode } from '#lib/audio/schedule.ts';
	import { APP_NAME } from '#lib/config.ts';
	import { loadExcerpt, works } from '#lib/content/loader.ts';
	import { creditsByWork } from '#lib/content/sources.ts';
	import type { Excerpt } from '#lib/content/types.ts';
	import { workById } from '#lib/content/works.ts';
	import type { MessageKey } from '#lib/i18n/en.ts';
	import { t } from '#lib/i18n/index.ts';
	import Icon from '#lib/ui/Icon.svelte';
	import PianoRoll from '#lib/ui/PianoRoll.svelte';
	import PlayButton from '#lib/ui/PlayButton.svelte';
	import VoiceControls from '#lib/ui/VoiceControls.svelte';
	import WorkFacts from '#lib/ui/WorkFacts.svelte';
	import type { PageProps } from './$types';

	let { data }: PageProps = $props();

	const work = $derived(workById.get(data.workId)!);
	const entries = $derived(works.find((w) => w.id === data.workId)?.excerpts ?? []);
	const credits = $derived(creditsByWork.get(data.workId) ?? []);

	const ROLE: Record<Excerpt['role'], MessageKey> = {
		opening: 'role.opening',
		'fugue-entry': 'role.fugueEntry',
		theme: 'role.theme',
		'section-start': 'role.sectionStart',
		climax: 'role.climax',
		other: 'role.other'
	};

	let excerpts = $state<Record<string, Excerpt>>({});
	let failed = $state(false);
	/** The excerpt that plays or last played; it shows the voice controls. */
	let active = $state<string | null>(null);
	let modes = $state<Record<string, VoiceMode[]>>({});
	let audioError = $state(false);

	$effect(() => {
		const ids = entries.map((e) => e.id);
		excerpts = {};
		failed = false;
		for (const id of ids)
			loadExcerpt(id).then(
				(e) => (excerpts[id] = e),
				() => (failed = true)
			);
		return () => untrack(() => engine.stop());
	});

	const voiceModes = (e: Excerpt) =>
		Object.fromEntries(e.voices.map((v, i) => [v.name, modes[e.id]?.[i] ?? 'on']));

	async function toggle(e: Excerpt) {
		if (active === e.id && engine.state !== 'idle') return engine.stop();
		active = e.id;
		audioError = false;
		try {
			await engine.play(e, { voices: voiceModes(e) });
		} catch (error) {
			console.error(error);
			audioError = true;
			engine.stop();
		}
	}

	function setModes(e: Excerpt, next: VoiceMode[]) {
		modes[e.id] = next;
		if (active === e.id) engine.setVoices(voiceModes(e));
	}
</script>

<svelte:head>
	<title>BWV {work.number} {work.title} · {APP_NAME}</title>
</svelte:head>

<main class="page stack">
	<a class="back" href={resolve('/library')}>
		<Icon name="arrow-left" size={20} />
		{t('nav.library')}
	</a>

	<WorkFacts {work} titleTag="h1" />

	<section class="stack" aria-labelledby="excerpts-title">
		<h2 id="excerpts-title">{t('library.excerpts')}</h2>
		{#if failed}<p role="alert">{t('play.loadError')}</p>{/if}
		{#if audioError}<p role="alert">{t('audio.error')}</p>{/if}
		<ol class="excerpts" role="list">
			{#each entries as entry (entry.id)}
				{@const e = excerpts[entry.id]}
				<li class="excerpt">
					<div class="excerpt-head">
						<div>
							<h3>{entry.movement}</h3>
							{#if e}
								<p class="muted small">
									{t('back.measures', { from: e.measures[0], to: e.measures[1] })} · {t(
										ROLE[e.role]
									)} · {t('library.difficulty', { n: e.difficulty })} · {t(
										INSTRUMENTS[e.instrument].label
									)}
								</p>
							{/if}
						</div>
						{#if e}
							<PlayButton
								playing={active === e.id && engine.state === 'playing'}
								loading={active === e.id && engine.state === 'loading'}
								onclick={() => toggle(e)}
							/>
						{/if}
					</div>
					{#if e}
						<PianoRoll excerpt={e} modes={modes[e.id] ?? []} live={active === e.id} />
						{#if e.listenFor}<p class="small">{e.listenFor}</p>{/if}
						{#if active === e.id && e.voices.length > 1}
							<VoiceControls
								count={e.voices.length}
								modes={modes[e.id] ?? []}
								onchange={(next: VoiceMode[]) => setModes(e, next)}
							/>
						{/if}
					{/if}
				</li>
			{/each}
		</ol>
	</section>

	<section class="stack" aria-labelledby="sources-title">
		<h2 id="sources-title">{t('library.sources')}</h2>
		<ul class="list" role="list">
			{#each credits as c (c.pieceId + c.movement)}
				<li>
					<strong>{c.movement}</strong>:
					{t('library.sourceLine', {
						origin: c.origin,
						editor: c.editor || t('library.editorUnknown'),
						license: c.license
					})}
					{#if c.edition}{t('library.edition', { edition: c.edition })}{/if}
					<a href={c.page} rel="external noopener" target="_blank">{c.pieceId || c.page}</a>
				</li>
			{/each}
		</ul>
		<h3>{t('library.facts')}</h3>
		<ul class="list" role="list">
			{#each work.factSources as f, i (i)}
				<li>
					<span class="muted">{f.fields.join(', ')}:</span>
					{#if f.url}<a href={f.url} rel="external noopener" target="_blank">
							{f.source}
						</a>{:else}{f.source}{/if}
				</li>
			{/each}
		</ul>
	</section>
</main>

<style>
	.stack {
		display: grid;
		gap: var(--space-3);
		align-content: start;
	}

	main > section {
		margin-top: var(--space-6);
	}

	h2 {
		font-size: var(--text-lg);
	}

	h3 {
		font-family: var(--font-sans);
		font-size: var(--text-base);
		font-weight: 600;
	}

	.back {
		display: inline-flex;
		align-items: center;
		gap: var(--space-2);
		justify-self: start;
		min-height: var(--tap);
		margin-left: calc(var(--space-2) * -1);
		padding: 0 var(--space-2);
		color: var(--text-muted);
		text-decoration: none;
	}

	.excerpts {
		display: grid;
		gap: var(--space-4);
		margin: 0;
		padding: 0;
		list-style: none;
	}

	.excerpt {
		display: grid;
		gap: var(--space-3);
		padding: var(--space-4);
		border-radius: var(--radius-surface);
		background: var(--surface);
		box-shadow: var(--shadow-1);
	}

	.excerpt-head {
		display: flex;
		align-items: center;
		justify-content: space-between;
		gap: var(--space-3);
	}

	.excerpt-head p {
		margin: 2px 0 0;
	}

	.excerpt :global(.roll) {
		height: 140px;
	}

	.small {
		font-size: var(--text-sm);
	}

	.list {
		display: grid;
		gap: var(--space-2);
		margin: 0;
		padding: 0;
		list-style: none;
		font-size: var(--text-sm);
		overflow-wrap: anywhere;
	}

	a[target] {
		color: var(--accent);
	}
</style>

<script lang="ts">
	import { resolve } from '$app/paths';
	import samples from '../../../../static/samples/LICENSE.json';
	import { INSTRUMENTS } from '#lib/audio/instruments.ts';
	import { APP_NAME } from '#lib/config.ts';
	import { creditsByWork } from '#lib/content/sources.ts';
	import type { InstrumentId } from '#lib/content/types.ts';
	import { workList } from '#lib/content/works.ts';
	import { t } from '#lib/i18n/index.ts';
	import Icon from '#lib/ui/Icon.svelte';

	/** Brief rule 2: a Credits page listing every source, editor and license. */
	interface SampleSet {
		label: string;
		library: string;
		repository: string;
		commit: string;
		license: string;
		licenseUrl: string;
	}
	const sets = samples.instruments as unknown as Record<string, SampleSet>;
	const instruments = (Object.keys(INSTRUMENTS) as InstrumentId[]).map((id) => ({
		id,
		def: INSTRUMENTS[id],
		set: sets[INSTRUMENTS[id].samples]
	}));

	const SOFTWARE = [
		{ name: 'Tone.js', license: 'MIT', url: 'https://github.com/Tonejs/Tone.js' },
		{ name: 'Dexie.js', license: 'Apache-2.0', url: 'https://github.com/dexie/Dexie.js' },
		{ name: 'Svelte and SvelteKit', license: 'MIT', url: 'https://github.com/sveltejs/kit' },
		{ name: 'Phosphor Icons', license: 'MIT', url: 'https://github.com/phosphor-icons/core' }
	];
</script>

<svelte:head>
	<title>{t('credits.title')} · {APP_NAME}</title>
</svelte:head>

<main class="page stack">
	<a class="back" href={resolve('/settings')}>
		<Icon name="arrow-left" size={20} />
		{t('nav.settings')}
	</a>
	<h1 class="page-title">{t('credits.title')}</h1>

	<section class="stack" aria-labelledby="licenses-title">
		<h2 id="licenses-title">{t('credits.licenses')}</h2>
		<ul class="list" role="list">
			<li>{t('credits.code')}</li>
			<li>{t('credits.data')}</li>
			<li>{t('credits.samplesLicense')}</li>
			<li>{t('credits.writing')}</li>
		</ul>
	</section>

	<section class="stack" aria-labelledby="scores-title">
		<h2 id="scores-title">{t('credits.scores')}</h2>
		<p class="muted small">{t('credits.scoresBody')}</p>
		{#each workList as work (work.id)}
			<div class="group">
				<h3>BWV {work.number} · {work.title}</h3>
				<ul class="list" role="list">
					{#each creditsByWork.get(work.id) ?? [] as c (c.pieceId + c.movement)}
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
			</div>
		{/each}
	</section>

	<section class="stack" aria-labelledby="samples-title">
		<h2 id="samples-title">{t('credits.samples')}</h2>
		<ul class="list" role="list">
			{#each instruments as { id, def, set } (id)}
				<li>
					<strong>{t(def.label)}</strong>:
					{set.label}, {set.library}, {set.license}.
					<a href="{set.repository}/tree/{set.commit}" rel="external noopener" target="_blank">
						{t('credits.commit', { commit: set.commit.slice(0, 7) })}
					</a>
				</li>
			{/each}
		</ul>
	</section>

	<section class="stack" aria-labelledby="software-title">
		<h2 id="software-title">{t('credits.software')}</h2>
		<ul class="list" role="list">
			{#each SOFTWARE as s (s.name)}
				<li>
					<a href={s.url} rel="external noopener" target="_blank">{s.name}</a>, {s.license}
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

	.group {
		display: grid;
		gap: var(--space-2);
		padding-top: var(--space-3);
		border-top: 1px solid var(--line);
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

	.small {
		margin: 0;
		font-size: var(--text-sm);
	}

	a[target] {
		color: var(--accent);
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
</style>

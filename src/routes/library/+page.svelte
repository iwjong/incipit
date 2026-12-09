<script lang="ts">
	import { onMount } from 'svelte';
	import { resolve } from '$app/paths';
	import { APP_NAME } from '#lib/config.ts';
	import { catalog, workList } from '#lib/content/works.ts';
	import type { MessageKey } from '#lib/i18n/en.ts';
	import { t } from '#lib/i18n/index.ts';
	import { mapLevel, type MapLevel } from '#lib/srs/levels.ts';
	import type { WorkProgress } from '#lib/srs/session.ts';
	import { loadProgress } from '#lib/store/progress.ts';
	import Icon from '#lib/ui/Icon.svelte';

	let progress = $state.raw<ReadonlyMap<string, WorkProgress>>(new Map());
	let query = $state('');
	let section = $state('');
	let key = $state('');

	onMount(() => {
		loadProgress().then(
			(p) => (progress = p),
			(error: unknown) => console.error(error)
		);
	});

	const LEVEL: Record<MapLevel, MessageKey> = {
		0: 'map.level0',
		1: 'map.level1',
		2: 'map.level2',
		3: 'map.level3'
	};

	// Only sections and keys that have works, in catalog order and A to Z.
	const sectionOptions = catalog.sections
		.map((s) => s.label)
		.filter((label) => workList.some((w) => w.section === label));
	const keyOptions = [...new Set(workList.map((w) => w.key).filter(Boolean))].sort();

	const normalize = (s: string) =>
		s.toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '').replace(/bwv/g, '').trim();

	const shown = $derived.by(() => {
		const q = normalize(query);
		return workList.filter(
			(w) =>
				(!section || w.section === section) &&
				(!key || w.key === key) &&
				(!q ||
					normalize(`${w.number} ${w.title} ${w.collection ?? ''} ${w.key}`).includes(q) ||
					normalize(w.number.replace(/\s+/g, '')).includes(q.replace(/\s+/g, '')))
		);
	});
</script>

<svelte:head>
	<title>{t('library.title')} · {APP_NAME}</title>
</svelte:head>

<main class="page stack">
	<h1 class="page-title">{t('library.title')}</h1>

	<div class="filters">
		<label class="search">
			<span class="visually-hidden">{t('library.search')}</span>
			<input
				type="search"
				bind:value={query}
				placeholder={t('library.search')}
				autocomplete="off"
				enterkeyhint="search"
			/>
		</label>
		<div class="selects">
			<div class="field">
				<label class="label" for="section">{t('library.section')}</label>
				<select id="section" bind:value={section}>
					<option value="">{t('library.all')}</option>
					{#each sectionOptions as label (label)}<option value={label}>{label}</option>{/each}
				</select>
			</div>
			<div class="field">
				<label class="label" for="key">{t('library.key')}</label>
				<select id="key" bind:value={key}>
					<option value="">{t('library.all')}</option>
					{#each keyOptions as k (k)}<option value={k}>{k}</option>{/each}
				</select>
			</div>
		</div>
	</div>

	<p class="muted small" role="status">{t('library.count', { count: shown.length })}</p>

	{#if shown.length}
		<ul class="works" role="list">
			{#each shown as w (w.id)}
				{@const level = mapLevel(progress.get(w.id))}
				<li>
					<a class="row" href={resolve('/library/[workId]', { workId: w.id })}>
						<span class="num number">{w.number}</span>
						<span class="text">
							<span class="title">{w.title}</span>
							<span class="sub muted">
								{[w.collection, w.key].filter(Boolean).join(' · ')}
							</span>
						</span>
						<span class="level level-{level}">{t(LEVEL[level])}</span>
						<Icon name="caret-right" size={16} />
					</a>
				</li>
			{/each}
		</ul>
	{:else}
		<p>{t('library.none')}</p>
	{/if}
</main>

<style>
	.stack {
		display: grid;
		gap: var(--space-3);
		align-content: start;
	}

	.filters {
		display: grid;
		gap: var(--space-3);
	}

	input,
	select {
		width: 100%;
		min-height: var(--tap);
		padding: 0 var(--space-3);
		border: 1px solid var(--line-control);
		border-radius: var(--radius-control);
		background: var(--surface);
		color: var(--text);
		font: inherit;
		font-size: max(16px, var(--text-base));
	}

	.selects {
		display: grid;
		grid-template-columns: 1fr 1fr;
		gap: var(--space-3);
	}

	.field {
		display: grid;
		gap: var(--space-1);
		min-width: 0;
	}

	.label {
		color: var(--text-muted);
		font-size: var(--text-sm);
	}

	.small {
		margin: 0;
		font-size: var(--text-sm);
	}

	.works {
		margin: 0;
		padding: 0;
		list-style: none;
		border-top: 1px solid var(--line);
	}

	.row {
		display: grid;
		grid-template-columns: 4.5rem 1fr auto auto;
		align-items: center;
		gap: var(--space-3);
		min-height: 64px;
		padding: var(--space-2) 0;
		border-bottom: 1px solid var(--line);
		color: var(--text);
		text-decoration: none;
	}

	.number {
		font-family: var(--font-serif);
		font-size: var(--text-lg);
		color: var(--accent);
	}

	.text {
		display: grid;
		min-width: 0;
	}

	.title {
		font-weight: 600;
		line-height: var(--leading-tight);
	}

	.sub {
		font-size: var(--text-xs);
	}

	.level {
		padding: 2px var(--space-2);
		border-radius: var(--radius-pill);
		font-size: var(--text-xs);
		white-space: nowrap;
	}

	.level-0 {
		color: var(--text-muted);
	}

	.level-1 {
		background: var(--accent-soft);
	}

	.level-2 {
		background: color-mix(in srgb, var(--accent) 35%, var(--surface));
	}

	.level-3 {
		background: var(--accent);
		color: var(--on-accent);
	}
</style>

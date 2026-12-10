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
	<header class="page-head"><h1>{t('library.title')}</h1></header>

	<div class="filters">
		<div class="field-group">
			<label class="label" for="search">{t('library.search')}</label>
			<input
				class="field"
				id="search"
				type="search"
				bind:value={query}
				autocomplete="off"
				enterkeyhint="search"
			/>
		</div>
		<div class="selects">
			<div class="field-group">
				<label class="label" for="section">{t('library.section')}</label>
				<select class="field" id="section" bind:value={section}>
					<option value="">{t('library.all')}</option>
					{#each sectionOptions as label (label)}<option value={label}>{label}</option>{/each}
				</select>
			</div>
			<div class="field-group">
				<label class="label" for="key">{t('library.key')}</label>
				<select class="field" id="key" bind:value={key}>
					<option value="">{t('library.all')}</option>
					{#each keyOptions as k (k)}<option value={k}>{k}</option>{/each}
				</select>
			</div>
		</div>
	</div>

	<p class="small count" role="status">{t('library.count', { count: shown.length })}</p>

	{#if shown.length}
		<ul class="rows works" role="list">
			{#each shown as w (w.id)}
				{@const level = mapLevel(progress.get(w.id))}
				<li>
					<a class="row work" href={resolve('/library/[workId]', { workId: w.id })}>
						<span class="quiz num">{w.number}</span>
						<span class="text">
							<span class="title">{w.title}</span>
							<span class="label">
								{[w.collection, w.key].filter(Boolean).join(' · ')}
							</span>
						</span>
						<span class="level label">
							<i class="swatch level-{level}" aria-hidden="true"></i>
							{t(LEVEL[level])}
						</span>
					</a>
				</li>
			{/each}
		</ul>
	{:else}
		<p>{t('library.none')}</p>
	{/if}
</main>

<style>
	.filters {
		display: grid;
		gap: var(--space-3);
	}

	.selects {
		display: grid;
		grid-template-columns: 1fr 1fr;
		gap: var(--space-3);
	}

	.count {
		margin-top: var(--space-3);
	}

	/* One work per row: the number at quiz size, then its name, then how well it is known. */
	.work {
		display: grid;
		grid-template-columns: minmax(4.75rem, auto) 1fr;
		align-items: baseline;
		gap: var(--space-1) var(--space-3);
		min-height: 64px;
		padding: var(--space-3) 0;
	}

	.text {
		display: grid;
		gap: 2px;
		min-width: 0;
	}

	.title {
		font-weight: var(--weight-bold);
		line-height: var(--leading-small);
	}

	.level {
		display: inline-flex;
		align-items: center;
		gap: var(--space-2);
		grid-column: 2;
	}

	.swatch {
		width: 12px;
		height: 12px;
		border-radius: var(--radius);
		font-size: 9px;
	}
</style>

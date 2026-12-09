<script lang="ts">
	import { resolve } from '$app/paths';
	import { catalog, workList } from '#lib/content/works.ts';
	import type { MessageKey } from '#lib/i18n/en.ts';
	import { t } from '#lib/i18n/index.ts';
	import { countLevels, mapLevel, type MapLevel } from '#lib/srs/levels.ts';
	import type { WorkProgress } from '#lib/srs/session.ts';

	interface Props {
		progress: ReadonlyMap<string, WorkProgress>;
	}
	let { progress }: Props = $props();

	const LEVEL_LABEL = {
		0: 'map.level0',
		1: 'map.level1',
		2: 'map.level2',
		3: 'map.level3'
	} as const satisfies Record<MapLevel, MessageKey>;

	/** The catalog as a strip of sections (brief section 8), each with its works as cells. */
	const rows = $derived(
		catalog.sections.map((s) => {
			const works = workList
				.filter((w) => w.section === s.label)
				.map((w) => ({ work: w, level: mapLevel(progress.get(w.id)) }));
			return { section: s, works, counts: countLevels(works.map((w) => w.level)) };
		})
	);

	const range = (s: (typeof catalog.sections)[number]) =>
		s.series
			? t('map.rangeSeries', { series: s.series, from: s.from, to: s.to })
			: t('map.range', { from: s.from, to: s.to });
</script>

<ol class="map" role="list">
	{#each rows as { section, works, counts } (section.label)}
		<li class="group" class:empty={!works.length}>
			<div class="head">
				<h2>{section.label}</h2>
				<span class="range label num">{range(section)}</span>
			</div>
			{#if works.length}
				<p class="counts muted small">
					{t('map.counts', { learned: counts.learned, total: counts.total })}
				</p>
				<ul class="cells" role="list">
					{#each works as { work, level } (work.id)}
						<li>
							<a
								class="cell level-{level}"
								href={resolve('/library/[workId]', { workId: work.id })}
								aria-label={t('map.cell', {
									number: work.number,
									title: work.title,
									level: t(LEVEL_LABEL[level])
								})}
							>
								<span class="num">{work.number}</span>
							</a>
						</li>
					{/each}
				</ul>
			{:else}
				<span class="visually-hidden">{t('map.noWorks')}</span>
			{/if}
		</li>
	{/each}
</ol>

<ul class="legend" role="list" aria-label={t('map.legend')}>
	{#each [0, 1, 2, 3] as const as level (level)}
		<li><span class="swatch level-{level}" aria-hidden="true"></span>{t(LEVEL_LABEL[level])}</li>
	{/each}
</ul>

<style>
	.map {
		display: grid;
		margin: 0;
		padding: 0;
		list-style: none;
		border-top: 1px solid var(--text);
	}

	.group {
		display: grid;
		gap: var(--space-2);
		padding: var(--space-4) 0;
		border-bottom: 1px solid var(--line);
	}

	.head {
		display: flex;
		align-items: baseline;
		justify-content: space-between;
		gap: var(--space-3);
	}

	h2 {
		font-size: var(--text-lg);
	}

	/* Sections without works stay in the strip, as one quiet line, so the catalog reads whole. */
	.group.empty {
		padding: var(--space-2) 0;
	}

	.empty h2 {
		font-size: var(--text-sm);
		font-weight: var(--weight-regular);
		letter-spacing: 0;
		color: var(--text-muted);
	}

	.range {
		flex: none;
	}

	.counts {
		margin: 0;
	}

	.cells {
		display: flex;
		flex-wrap: wrap;
		gap: var(--space-2);
		margin: 0;
		padding: 0;
		list-style: none;
	}

	.cell {
		display: grid;
		place-items: center;
		min-width: 56px;
		height: var(--tap);
		padding: 0 var(--space-2);
		border-radius: var(--radius);
		font-size: var(--text-sm);
		font-weight: var(--weight-medium);
		text-decoration: none;
	}

	.legend {
		display: flex;
		flex-wrap: wrap;
		gap: var(--space-2) var(--space-4);
		margin: var(--space-4) 0 0;
		padding: 0;
		list-style: none;
		color: var(--text-muted);
		font-size: var(--text-xs);
	}

	.legend li {
		display: inline-flex;
		align-items: center;
		gap: var(--space-2);
	}

	.swatch {
		width: 16px;
		height: 16px;
		border-radius: var(--radius);
	}
</style>

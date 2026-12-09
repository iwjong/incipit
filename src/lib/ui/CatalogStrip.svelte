<script lang="ts">
	import { catalog, workList } from '#lib/content/works.ts';
	import { t } from '#lib/i18n/index.ts';
	import { countLevels, mapLevel } from '#lib/srs/levels.ts';
	import type { WorkProgress } from '#lib/srs/session.ts';

	interface Props {
		progress: ReadonlyMap<string, WorkProgress>;
	}
	let { progress }: Props = $props();

	/** Compact map for Today: one segment per catalog section, one mark per work. */
	const segments = $derived(
		catalog.sections.map((s) => ({
			label: s.label,
			levels: workList.filter((w) => w.section === s.label).map((w) => mapLevel(progress.get(w.id)))
		}))
	);
	const counts = $derived(countLevels(segments.flatMap((s) => s.levels)));
</script>

<div
	class="strip"
	role="img"
	aria-label={t('map.summary', {
		heard: counts.heard,
		learned: counts.learned,
		mastered: counts.mastered,
		total: counts.total
	})}
>
	{#each segments as s (s.label)}
		<span class="segment" title={s.label}>
			{#each s.levels as level, i (i)}<i class="level-{level}"></i>{/each}
		</span>
	{/each}
</div>
<p class="caption muted">
	{t('map.counts', { learned: counts.learned, total: counts.total })}
</p>

<style>
	.strip {
		display: flex;
		gap: 3px;
		height: 32px;
	}

	.segment {
		display: flex;
		flex: 1;
		align-items: stretch;
		justify-content: center;
		gap: 2px;
		padding: 3px;
		border-radius: 4px;
		background: var(--surface-sunken);
	}

	i {
		width: 4px;
		border-radius: 2px;
	}

	.level-0 {
		background: var(--line-control);
		opacity: 0.5;
	}

	.level-1 {
		background: color-mix(in srgb, var(--accent) 35%, transparent);
	}

	.level-2 {
		background: color-mix(in srgb, var(--accent) 65%, transparent);
	}

	.level-3 {
		background: var(--accent);
	}

	.caption {
		margin: var(--space-2) 0 0;
		font-size: var(--text-sm);
	}
</style>

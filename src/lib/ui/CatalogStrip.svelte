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
		<span class="segment" title={s.label} style:--n={s.levels.length}>
			{#each s.levels as level, i (i)}<i class="mark-{level}"></i>{/each}
		</span>
	{/each}
</div>
<p class="small caption">
	{t('map.counts', { learned: counts.learned, total: counts.total })}
</p>

<style>
	/* One tick per work, grouped by catalog section. A tick grows as the work is learned. The
	   ticks share the width, so the strip fits the screen however many works there are. */
	.strip {
		display: flex;
		gap: 3px;
		height: 24px;
		padding-bottom: var(--space-1);
		border-bottom: 1px solid var(--line);
		overflow: hidden;
	}

	.segment {
		display: flex;
		flex: var(--n) 1 0;
		align-items: flex-end;
		justify-content: flex-start;
		gap: 1px;
		min-width: 3px;
	}

	i {
		flex: 1 1 0;
		min-width: 1px;
		max-width: 4px;
		background: var(--text);
	}

	.mark-0 {
		height: 100%;
		background: var(--line);
	}

	.mark-1 {
		height: 34%;
	}

	.mark-2 {
		height: 67%;
	}

	.mark-3 {
		height: 100%;
	}

	.caption {
		margin-top: var(--space-3);
	}
</style>

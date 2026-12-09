<script lang="ts">
	import type { Excerpt, Work } from '#lib/content/types.ts';
	import { sectionOf } from '#lib/content/works.ts';
	import { t } from '#lib/i18n/index.ts';

	/** A work's facts and writing: the card back and the Library work page show the same. */
	interface Props {
		work: Work;
		/** The excerpt heard, for its movement and bars. */
		excerpt?: Excerpt | null;
		titleTag?: 'h1' | 'h2';
	}
	let { work, excerpt = null, titleTag = 'h2' }: Props = $props();

	const section = $derived(sectionOf(work));
</script>

<div class="facts-root">
	<p class="number display-num"><span class="label">BWV</span> {work.number}</p>
	<svelte:element this={titleTag} class="title">{work.title}</svelte:element>
	{#if work.collection}<p class="muted">{work.collection}</p>{/if}
	{#each work.altNumbers ?? [] as alt (alt.number)}
		<p class="note">
			{alt.note}
		</p>
	{/each}
	{#if work.attributionNote}<p class="note">{work.attributionNote}</p>{/if}

	<dl class="facts">
		{#if excerpt?.movement}
			<div>
				<dt class="label">{t('back.movement')}</dt>
				<dd>{excerpt.movement}</dd>
			</div>
		{/if}
		{#if excerpt}
			<div>
				<dt class="label">{t('back.excerpt')}</dt>
				<dd>{t('back.measures', { from: excerpt.measures[0], to: excerpt.measures[1] })}</dd>
			</div>
		{/if}
		{#if work.key}<div>
				<dt class="label">{t('back.key')}</dt>
				<dd>{work.key}</dd>
			</div>{/if}
		{#if work.year}<div>
				<dt class="label">{t('back.year')}</dt>
				<dd>{work.year}</dd>
			</div>{/if}
		{#if work.period}<div>
				<dt class="label">{t('back.period')}</dt>
				<dd>{work.period}</dd>
			</div>{/if}
		{#if work.scoring}<div>
				<dt class="label">{t('back.scoring')}</dt>
				<dd>{work.scoring}</dd>
			</div>{/if}
	</dl>

	{#if work.text}
		<section>
			<h3 class="label">{t('back.text')}</h3>
			<p lang={work.text.language} class="incipit">{work.text.incipit}</p>
			<p>{work.text.translation}</p>
			<p class="muted small">{t('back.translationBy')}</p>
		</section>
	{/if}
	{#if work.whyItMatters}
		<section>
			<h3 class="label">{t('back.whyItMatters')}</h3>
			<p>{work.whyItMatters}</p>
		</section>
	{/if}
	{#if work.listenFor || excerpt?.listenFor}
		<section>
			<h3 class="label">{t('back.listenFor')}</h3>
			{#if excerpt?.listenFor}<p>{excerpt.listenFor}</p>{/if}
			{#if work.listenFor}<p>{work.listenFor}</p>{/if}
		</section>
	{/if}

	{#if section}
		<section class="section-hint">
			<h3 class="label">{t('back.section')}</h3>
			<p><strong>{section.label}</strong>. {section.hint}</p>
		</section>
	{/if}
</div>

<style>
	.facts-root {
		display: grid;
		align-content: start;
		gap: var(--space-2);
	}

	.number {
		display: flex;
		align-items: baseline;
		gap: var(--space-2);
		margin: 0;
	}

	.number .label {
		font-size: var(--text-sm);
		letter-spacing: 0;
	}

	.title {
		font-size: var(--text-xl);
		line-height: var(--leading-tight);
	}

	.note {
		font-size: var(--text-sm);
		color: var(--text-muted);
	}

	.facts {
		display: grid;
		grid-template-columns: 1fr 1fr;
		gap: var(--space-3) var(--space-4);
		margin: var(--space-3) 0;
		padding: var(--space-3) 0;
		border-block: 1px solid var(--line);
	}

	dd {
		margin: 2px 0 0;
		line-height: var(--leading-tight);
	}

	section {
		display: grid;
		gap: var(--space-1);
		margin-top: var(--space-2);
	}

	section p {
		margin: 0;
		max-width: 65ch;
	}

	/* The sung text in its own language: heavier, not slanted. */
	.incipit {
		font-size: var(--text-lg);
		font-weight: var(--weight-medium);
		line-height: var(--leading-tight);
	}
</style>

<script lang="ts">
	import { engine } from '#lib/audio/engine.svelte.ts';
	import { INSTRUMENTS } from '#lib/audio/instruments.ts';
	import type { Excerpt, Work } from '#lib/content/types.ts';
	import { sectionOf } from '#lib/content/works.ts';
	import { t } from '#lib/i18n/index.ts';
	import type { AnswerResult } from '#lib/srs/session.ts';
	import PianoRoll from './PianoRoll.svelte';

	interface Props {
		work: Work;
		excerpt: Excerpt | null;
		/** Set once the user has answered: the card turns to its back. */
		result: AnswerResult | null;
		chosenTitle?: string;
		/** Plays the work's opening; absent when this excerpt is the opening. */
		onopening?: () => void;
	}
	let { work, excerpt, result, chosenTitle = '', onopening }: Props = $props();

	const revealed = $derived(result !== null);
	const section = $derived(sectionOf(work));
	const instrument = $derived(excerpt ? t(INSTRUMENTS[excerpt.instrument].label) : '');
	const playing = $derived(engine.state === 'playing');

	const verdict = $derived.by(() => {
		if (!result) return '';
		if (result.grade === 'wrong') return t('verdict.wrong', { chosen: chosenTitle });
		if (result.grade === 'work') return t('verdict.work', { number: work.number });
		return result.typed ? t('verdict.fullTyped') : t('verdict.full');
	});
</script>

<div class="card" class:revealed>
	<!-- Front: no title, no controls. The excerpt plays as soon as the card arrives. -->
	<div class="face front" inert={revealed} aria-hidden={revealed}>
		<div class="front-head">
			<span class="listen" class:playing>
				<span class="bars" aria-hidden="true"><i></i><i></i><i></i></span>
				{t('play.listening')}
			</span>
			{#if instrument}<span class="muted small">{t('play.playedOn', { instrument })}</span>{/if}
		</div>
		{#if excerpt}
			<PianoRoll {excerpt} />
		{:else}
			<div class="roll-placeholder" aria-hidden="true"></div>
		{/if}
	</div>

	<!-- The back is rendered only after the answer, so nothing gives the work away early. -->
	<div class="face back" inert={!revealed} aria-hidden={!revealed}>
		{#if result}
			<p class="verdict" class:wrong={result.grade === 'wrong'} role="status">
				{verdict}
				{#if result.movementRight !== null && excerpt?.movement}
					<span class="muted">
						{result.movementRight
							? t('verdict.movementRight')
							: t('verdict.movementWrong', { movement: excerpt.movement })}
					</span>
				{/if}
			</p>

			<p class="number">BWV {work.number}</p>
			<h2 class="title">{work.title}</h2>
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
						<dt>{t('back.movement')}</dt>
						<dd>{excerpt.movement}</dd>
					</div>
				{/if}
				{#if excerpt}
					<div>
						<dt>{t('back.excerpt')}</dt>
						<dd>{t('back.measures', { from: excerpt.measures[0], to: excerpt.measures[1] })}</dd>
					</div>
				{/if}
				{#if work.key}<div>
						<dt>{t('back.key')}</dt>
						<dd>{work.key}</dd>
					</div>{/if}
				{#if work.year}<div>
						<dt>{t('back.year')}</dt>
						<dd>{work.year}</dd>
					</div>{/if}
				{#if work.period}<div>
						<dt>{t('back.period')}</dt>
						<dd>{work.period}</dd>
					</div>{/if}
				{#if work.scoring}<div>
						<dt>{t('back.scoring')}</dt>
						<dd>{work.scoring}</dd>
					</div>{/if}
			</dl>

			{#if work.text}
				<section>
					<h3>{t('back.text')}</h3>
					<p lang={work.text.language} class="incipit">{work.text.incipit}</p>
					<p>{work.text.translation}</p>
					<p class="muted small">{t('back.translationBy')}</p>
				</section>
			{/if}
			{#if work.whyItMatters}
				<section>
					<h3>{t('back.whyItMatters')}</h3>
					<p>{work.whyItMatters}</p>
				</section>
			{/if}
			{#if work.listenFor || excerpt?.listenFor}
				<section>
					<h3>{t('back.listenFor')}</h3>
					{#if excerpt?.listenFor}<p>{excerpt.listenFor}</p>{/if}
					{#if work.listenFor}<p>{work.listenFor}</p>{/if}
				</section>
			{/if}

			{#if section}
				<section class="section-hint">
					<h3>{t('back.section')}</h3>
					<p><strong>{section.label}</strong>. {section.hint}</p>
				</section>
			{/if}

			{#if onopening}
				<button type="button" class="opening" onclick={onopening}>{t('back.hearOpening')}</button>
			{/if}
		{/if}
	</div>
</div>

<style>
	.card {
		display: grid;
		min-height: 0;
		perspective: 1600px;
	}

	.face {
		grid-area: 1 / 1;
		min-height: 0;
		padding: var(--space-4);
		border: 1px solid var(--line);
		border-radius: var(--radius-surface);
		background: var(--surface);
		box-shadow: var(--shadow-1);
		backface-visibility: hidden;
		transition: transform var(--dur-slow) var(--ease-out);
	}

	.front {
		display: grid;
		grid-template-rows: auto 1fr;
		gap: var(--space-3);
	}

	.back {
		display: grid;
		align-content: start;
		gap: var(--space-2);
		overflow-y: auto;
		overscroll-behavior: contain;
		transform: rotateY(-180deg);
	}

	.revealed .front {
		transform: rotateY(180deg);
	}

	.revealed .back {
		transform: rotateY(0);
	}

	/* Reduced motion: no turn, the back simply replaces the front. */
	@media (prefers-reduced-motion: reduce) {
		.face {
			backface-visibility: visible;
			transform: none !important;
		}
		.revealed .front,
		.back {
			visibility: hidden;
		}
		.revealed .back {
			visibility: visible;
		}
	}

	.front-head {
		display: flex;
		align-items: center;
		justify-content: space-between;
		gap: var(--space-3);
	}

	.listen {
		display: inline-flex;
		align-items: center;
		gap: var(--space-2);
		font-weight: 600;
	}

	.bars {
		display: inline-flex;
		align-items: end;
		gap: 2px;
		height: 14px;
	}

	.bars i {
		width: 3px;
		height: 4px;
		border-radius: 1px;
		background: var(--text-muted);
	}

	.playing .bars i {
		background: var(--accent);
		animation: level 900ms var(--ease-in-out) infinite alternate;
	}

	.playing .bars i:nth-child(2) {
		animation-delay: -300ms;
	}

	.playing .bars i:nth-child(3) {
		animation-delay: -600ms;
	}

	@keyframes level {
		to {
			height: 14px;
		}
	}

	@media (prefers-reduced-motion: reduce) {
		.playing .bars i {
			animation: none;
			height: 10px;
		}
	}

	.front :global(.roll) {
		height: auto;
		min-height: 140px;
		padding: 0;
		border: 0;
	}

	.roll-placeholder {
		border-radius: var(--radius-control);
		background: var(--surface-sunken);
	}

	.small {
		font-size: var(--text-sm);
	}

	.verdict {
		display: grid;
		gap: 2px;
		margin: 0 0 var(--space-2);
		padding: var(--space-3);
		border-radius: var(--radius-control);
		background: var(--surface-sunken);
		font-weight: 600;
	}

	.verdict.wrong {
		background: var(--accent-soft);
	}

	.verdict span {
		font-weight: 400;
		font-size: var(--text-sm);
	}

	.number {
		margin: 0;
		color: var(--accent);
		font-family: var(--font-serif);
		font-size: var(--text-2xl);
		line-height: 1;
		font-variant-numeric: tabular-nums;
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

	dt {
		color: var(--text-muted);
		font-size: var(--text-xs);
	}

	dd {
		margin: 0;
	}

	section {
		display: grid;
		gap: var(--space-1);
	}

	h3 {
		font-family: var(--font-sans);
		font-size: var(--text-sm);
		font-weight: 600;
		color: var(--text-muted);
	}

	section p {
		margin: 0;
	}

	.incipit {
		font-family: var(--font-serif);
		font-style: italic;
	}

	.opening {
		justify-self: start;
		min-height: var(--tap);
		margin-top: var(--space-2);
		padding: 0 var(--space-5);
		border: 1px solid var(--line-control);
		border-radius: var(--radius-pill);
		background: none;
		color: var(--text);
		font: inherit;
		font-weight: 600;
		cursor: pointer;
	}
</style>

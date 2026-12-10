<script lang="ts">
	import type { Work } from '#lib/content/types.ts';
	import { t } from '#lib/i18n/index.ts';
	import { gradeOf, type AnswerResult, type Card } from '#lib/srs/session.ts';

	interface Props {
		card: Card;
		works: ReadonlyMap<string, Work>;
		onanswer: (result: AnswerResult) => void;
	}
	let { card, works, onanswer }: Props = $props();

	const uid = $props.id();

	// One question, three choices, one tap. The card turns over at once.
	function choose(id: string) {
		onanswer({ grade: gradeOf(card, id), chosenWorkId: id });
	}
</script>

<section class="sheet" aria-labelledby="{uid}-q">
	<h2 id="{uid}-q">{t('answer.whichWork')}</h2>
	<ul class="options" role="list">
		{#each card.options as id (id)}
			{@const w = works.get(id)!}
			<li>
				<button type="button" class="option" onclick={() => choose(id)}>
					<span class="quiz num">BWV {w.number}</span>
					<span>{w.title}</span>
				</button>
			</li>
		{/each}
	</ul>
</section>

<style>
	/* The sheet takes all the room under the card; the three choices share it equally. */
	.sheet {
		display: grid;
		grid-template-rows: auto 1fr;
		gap: var(--space-3);
		height: 100%;
		min-height: 0;
	}

	h2 {
		text-align: center;
	}

	/* The choices are rows of one ruled table. A pressed row turns to ink. */
	.options {
		display: grid;
		grid-auto-rows: 1fr;
		min-height: 0;
		margin: 0;
		padding: 0;
		list-style: none;
		border: 1px solid var(--line);
		border-bottom: 0;
		border-radius: var(--radius);
	}

	.option {
		display: grid;
		align-content: center;
		justify-items: center;
		gap: var(--space-1);
		width: 100%;
		height: 100%;
		min-height: 64px;
		padding: var(--space-2) var(--space-3);
		border: 0;
		border-bottom: 1px solid var(--line);
		background: transparent;
		color: var(--text);
		text-align: center;
		cursor: pointer;
	}

	.option:active {
		background: var(--text);
		color: var(--bg);
	}

	@media (hover: hover) {
		.option:hover {
			background: var(--text);
			color: var(--bg);
		}
	}

	.option:focus-visible {
		outline-offset: -2px;
	}
</style>

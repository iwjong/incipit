<script lang="ts">
	import { engine } from '#lib/audio/engine.svelte.ts';
	import { INSTRUMENTS } from '#lib/audio/instruments.ts';
	import type { Excerpt, Work } from '#lib/content/types.ts';
	import { t } from '#lib/i18n/index.ts';
	import type { AnswerResult, Chosen } from '#lib/srs/session.ts';
	import Icon from './Icon.svelte';
	import PianoRoll from './PianoRoll.svelte';
	import WorkFacts from './WorkFacts.svelte';

	interface Props {
		work: Work;
		excerpt: Excerpt | null;
		/** Set once the user has answered: the card turns to its back. */
		result: AnswerResult | null;
		/** Present when the answer was wrong. */
		chosen?: Chosen | null;
		/** Plays the work's opening; absent when this excerpt is the opening. */
		onopening?: () => void;
	}
	let { work, excerpt, result, chosen = null, onopening }: Props = $props();

	const revealed = $derived(result !== null);
	const instrument = $derived(excerpt ? t(INSTRUMENTS[excerpt.instrument].label) : '');
	const playing = $derived(engine.state === 'playing');

	const verdict = $derived.by(() => {
		if (!result) return null;
		if (result.grade === 'wrong')
			return { right: false, title: t('verdict.wrongTitle'), body: t('verdict.wrong') };
		if (result.grade === 'work')
			return { right: false, title: t('verdict.numberTitle'), body: t('verdict.number') };
		return {
			right: true,
			title: t('verdict.fullTitle'),
			body: result.typed ? t('verdict.fullTyped') : t('verdict.full')
		};
	});
	const keysDiffer = $derived(
		result?.grade === 'wrong' && !!chosen?.key && !!work.key && chosen.key !== work.key
	);
</script>

<div class="card" class:revealed>
	<!-- Front: no title, no controls. The excerpt plays as soon as the card arrives. -->
	<div class="face front surface" inert={revealed} aria-hidden={revealed}>
		<div class="front-head">
			<span class="listen" class:playing>
				<span class="bars" aria-hidden="true"><i></i><i></i><i></i></span>
				{t('play.listening')}
			</span>
			{#if instrument}<span class="label">{t('play.playedOn', { instrument })}</span>{/if}
		</div>
		{#if excerpt}
			<PianoRoll {excerpt} />
		{:else}
			<div class="roll-placeholder" aria-hidden="true"></div>
		{/if}
	</div>

	<!-- The back is rendered only after the answer, so nothing gives the work away early. -->
	<div class="face back surface" inert={!revealed} aria-hidden={!revealed}>
		{#if result && verdict}
			<div class="verdict" class:wrong={!verdict.right} role="status">
				<p class="verdict-title quiz">
					<Icon name={verdict.right ? 'check-circle' : 'x-circle'} size={32} />
					{verdict.title}
				</p>
				<p>{verdict.body}</p>

				{#if chosen}
					<dl class="compare">
						<div>
							<dt class="label">{result.typed ? t('verdict.youTyped') : t('verdict.youChose')}</dt>
							<dd>
								<span class="pick num">{chosen.number}</span>
								<span class="small">{chosen.title || t('verdict.notInApp')}</span>
							</dd>
						</div>
						<div>
							<dt class="label">{t('verdict.answer')}</dt>
							<dd>
								<span class="pick num">BWV {work.number}</span>
								<span class="small">{work.title}</span>
							</dd>
						</div>
					</dl>
					{#if keysDiffer}
						<p>{t('verdict.keys', { chosen: chosen.key!, right: work.key })}</p>
					{/if}
				{/if}

				{#if result.movementRight !== null && excerpt?.movement}
					<p>
						{result.movementRight
							? t('verdict.movementRight')
							: t('verdict.movementWrong', {
									chosen: result.chosenMovement ?? '',
									movement: excerpt.movement
								})}
					</p>
				{/if}
			</div>

			<WorkFacts {work} {excerpt} />

			{#if onopening}
				<button type="button" class="btn opening" onclick={onopening}>
					<Icon name="play" size={20} />
					{t('back.hearOpening')}
				</button>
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
		gap: var(--space-6);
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
		align-items: baseline;
		justify-content: space-between;
		gap: var(--space-3);
	}

	.listen {
		display: inline-flex;
		align-items: baseline;
		gap: var(--space-2);
		font-weight: var(--weight-bold);
	}

	.bars {
		display: inline-flex;
		align-items: end;
		gap: 2px;
		height: 12px;
	}

	.bars i {
		width: 3px;
		height: 4px;
		background: var(--text);
	}

	/* White means sound is playing now. */
	.playing .bars i {
		background: var(--signal);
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
			height: 12px;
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
		border-radius: var(--radius);
		background: var(--fill);
	}

	/* The verdict says in words what happened, at quiz size. The icon only repeats it. */
	.verdict {
		display: grid;
		gap: var(--space-3);
	}

	.verdict-title {
		display: flex;
		align-items: center;
		gap: var(--space-2);
	}

	/* What you chose against the right answer: two ruled rows, number in bold. */
	.compare {
		display: grid;
		border-top: 1px solid var(--line);
	}

	.compare > div {
		display: grid;
		grid-template-columns: 6.5rem 1fr;
		align-items: baseline;
		gap: var(--space-3);
		padding: var(--space-3) 0;
		border-bottom: 1px solid var(--line);
	}

	.compare dd {
		display: grid;
		gap: 2px;
	}

	.pick {
		font-weight: var(--weight-bold);
	}

	.opening {
		justify-self: start;
	}
</style>

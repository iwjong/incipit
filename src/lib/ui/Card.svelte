<script lang="ts">
	import { engine } from '#lib/audio/engine.svelte.ts';
	import { INSTRUMENTS } from '#lib/audio/instruments.ts';
	import type { Excerpt, Work } from '#lib/content/types.ts';
	import { t } from '#lib/i18n/index.ts';
	import type { AnswerResult, Heard } from '#lib/srs/session.ts';
	import Icon from './Icon.svelte';
	import PianoRoll from './PianoRoll.svelte';
	import PlayButton from './PlayButton.svelte';
	import WorkFacts from './WorkFacts.svelte';

	interface Props {
		work: Work;
		excerpt: Excerpt | null;
		/** Set once the user has answered: the card turns to its back. */
		result: AnswerResult | null;
		/** The work the user chose, when it was the wrong one. */
		chosen?: Work | null;
		/** What the back can play: the wrong choice and the opening only when they have an excerpt. */
		canHear: Record<Heard, boolean>;
		/** What plays now, started from the back. */
		hearing: Heard | null;
		onhear: (what: Heard) => void;
	}
	let { work, excerpt, result, chosen = null, canHear, hearing, onhear }: Props = $props();

	const revealed = $derived(result !== null);
	const instrument = $derived(excerpt ? t(INSTRUMENTS[excerpt.instrument].label) : '');
	const playing = $derived(engine.state === 'playing');
	const right = $derived(result !== null && result.grade !== 'wrong');
	const title = $derived(
		right
			? t('verdict.fullTitle')
			: result?.kind === 'number'
				? t('verdict.numberTitle')
				: t('verdict.wrongTitle')
	);
	const keysDiffer = $derived(!!chosen?.key && !!work.key && chosen.key !== work.key);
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

	<!-- The back is rendered only after the answer, so nothing gives the work away early.
	     The right answer is stated once, large; a wrong choice is one row above it. -->
	<div class="face back surface" inert={!revealed} aria-hidden={!revealed}>
		{#if result}
			<p class="verdict-title quiz" role="status">
				<Icon name={right ? 'check-circle' : 'x-circle'} size={32} />
				{title}
			</p>

			{#if chosen}
				<div class="hear">
					<div>
						<p>{t('verdict.youChose')}</p>
						<p><strong class="num">BWV {chosen.number}</strong> {chosen.title}</p>
						{#if keysDiffer}
							<p>{t('verdict.keys', { chosen: chosen.key, right: work.key })}</p>
						{/if}
					</div>
					{#if canHear.chosen}
						<PlayButton
							label={t('verdict.hearChoice')}
							playing={hearing === 'chosen' && engine.state === 'playing'}
							loading={hearing === 'chosen' && engine.state === 'loading'}
							onclick={() => onhear('chosen')}
						/>
					{/if}
				</div>
			{/if}

			<div class="answer">
				<div class="hear">
					<p>{chosen ? t('verdict.answer') : t('verdict.heard')}</p>
					<PlayButton
						label={chosen ? t('verdict.hearAnswer') : t('verdict.hearAgain')}
						playing={hearing === 'answer' && engine.state === 'playing'}
						loading={hearing === 'answer' && engine.state === 'loading'}
						onclick={() => onhear('answer')}
					/>
				</div>
				<WorkFacts {work} {excerpt} />
			</div>

			{#if canHear.opening}
				<button type="button" class="btn opening" onclick={() => onhear('opening')}>
					<Icon
						name={hearing === 'opening' && engine.state !== 'idle' ? 'pause' : 'play'}
						size={20}
					/>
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

	/* The verdict in words, at quiz size. The icon only repeats it. */
	.verdict-title {
		display: flex;
		align-items: center;
		gap: var(--space-2);
	}

	/* A line of text with the button that plays it. */
	.hear {
		display: flex;
		align-items: center;
		justify-content: space-between;
		gap: var(--space-3);
		min-height: var(--tap-primary);
	}

	.back > .hear {
		padding: var(--space-3) 0;
		border-block: 1px solid var(--line);
	}

	.answer {
		display: grid;
		gap: var(--space-2);
	}

	.opening {
		justify-self: start;
	}
</style>

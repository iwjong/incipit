<script lang="ts">
	import type { Work } from '#lib/content/types.ts';
	import { t } from '#lib/i18n/index.ts';
	import type { Grade } from '#lib/srs/scheduler.ts';
	import {
		numberMatches,
		type AnswerResult,
		type Card,
		type SessionWork
	} from '#lib/srs/session.ts';

	interface Props {
		card: Card;
		works: ReadonlyMap<string, Work>;
		sessionWork: SessionWork;
		onanswer: (result: AnswerResult) => void;
	}
	let { card, works, sessionWork, onanswer }: Props = $props();

	// Two steps on one sheet (brief section 8): the work, then its number; a third for the
	// movement of a deep excerpt. A wrong work ends the card at once.
	let step = $state<'work' | 'number' | 'movement'>('work');
	let grade = $state<Grade>('wrong');
	let typed = $state(false);
	let typedValue = $state('');

	const uid = $props.id();

	function chooseWork(id: string) {
		if (id !== card.workId) {
			onanswer({ grade: 'wrong', typed: false, chosenWorkId: id, movementRight: null });
			return;
		}
		step = 'number';
	}

	function finishNumber(right: boolean, byTyping: boolean) {
		grade = right ? 'full' : 'work';
		typed = right && byTyping;
		if (card.movementOptions) step = 'movement';
		else onanswer({ grade, typed, chosenWorkId: card.workId, movementRight: null });
	}

	function submitTyped(event: SubmitEvent) {
		event.preventDefault();
		if (typedValue.trim() === '') return;
		finishNumber(numberMatches(sessionWork, typedValue), true);
	}

	function chooseMovement(name: string) {
		onanswer({
			grade,
			typed,
			chosenWorkId: card.workId,
			movementRight: name === card.excerpt.movement
		});
	}
</script>

<section class="sheet" aria-labelledby="{uid}-q" aria-live="polite">
	{#if step === 'work'}
		<h2 id="{uid}-q" class="question">{t('answer.whichWork')}</h2>
		<ul class="options" role="list">
			{#each card.workOptions as id (id)}
				{@const w = works.get(id)!}
				<li>
					<button type="button" class="option" onclick={() => chooseWork(id)}>
						<span class="title">{w.title}</span>
						{#if w.collection}<span class="sub">{w.collection}</span>{/if}
					</button>
				</li>
			{/each}
		</ul>
	{:else if step === 'number'}
		<h2 id="{uid}-q" class="question">{t('answer.whichNumber')}</h2>
		<ul class="options grid" role="list">
			{#each card.numberOptions as n (n)}
				<li>
					<button
						type="button"
						class="option num-option"
						onclick={() => finishNumber(numberMatches(sessionWork, n), false)}
					>
						<span class="bwv">BWV</span>
						<span class="num">{n}</span>
					</button>
				</li>
			{/each}
		</ul>
		<form class="type" onsubmit={submitTyped}>
			<label for="{uid}-typed" class="type-label">{t('answer.typeNumber')}</label>
			<div class="type-row">
				<input
					id="{uid}-typed"
					bind:value={typedValue}
					placeholder={t('answer.typeLabel')}
					autocomplete="off"
					autocapitalize="off"
					spellcheck="false"
					enterkeyhint="done"
				/>
				<button type="submit" class="check" disabled={typedValue.trim() === ''}>
					{t('answer.check')}
				</button>
			</div>
		</form>
	{:else}
		<h2 id="{uid}-q" class="question">{t('answer.whichMovement')}</h2>
		<ul class="options" role="list">
			{#each card.movementOptions ?? [] as name (name)}
				<li>
					<button type="button" class="option" onclick={() => chooseMovement(name)}>
						<span class="title">{name}</span>
					</button>
				</li>
			{/each}
		</ul>
	{/if}
</section>

<style>
	.sheet {
		display: grid;
		gap: var(--space-3);
	}

	.question {
		font-size: var(--text-lg);
	}

	.options {
		display: grid;
		gap: var(--space-2);
		margin: 0;
		padding: 0;
		list-style: none;
	}

	.options.grid {
		grid-template-columns: 1fr 1fr;
	}

	.option {
		display: grid;
		align-content: center;
		width: 100%;
		min-height: 52px;
		padding: var(--space-2) var(--space-4);
		border: 1px solid var(--line);
		border-radius: var(--radius-control);
		background: var(--surface);
		color: var(--text);
		font: inherit;
		text-align: left;
		cursor: pointer;
		transition:
			border-color var(--dur-fast) linear,
			background-color var(--dur-fast) linear;
	}

	.option:active {
		background: var(--accent-soft);
		border-color: var(--accent);
	}

	@media (hover: hover) {
		.option:hover {
			border-color: var(--line-control);
		}
	}

	.title {
		font-weight: 600;
		line-height: var(--leading-tight);
	}

	.sub {
		margin-top: 2px;
		color: var(--text-muted);
		font-size: var(--text-xs);
	}

	.num-option {
		grid-auto-flow: column;
		justify-content: center;
		align-items: baseline;
		gap: var(--space-2);
		text-align: center;
	}

	.bwv {
		color: var(--text-muted);
		font-size: var(--text-xs);
		letter-spacing: 0.06em;
	}

	.num-option .num {
		font-family: var(--font-serif);
		font-size: var(--text-lg);
		font-variant-numeric: tabular-nums;
	}

	.type {
		display: grid;
		gap: var(--space-1);
	}

	.type-label {
		color: var(--text-muted);
		font-size: var(--text-sm);
	}

	.type-row {
		display: flex;
		gap: var(--space-2);
	}

	input {
		flex: 1;
		min-width: 0;
		min-height: var(--tap);
		padding: 0 var(--space-3);
		border: 1px solid var(--line-control);
		border-radius: var(--radius-control);
		background: var(--surface);
		color: var(--text);
		/* 16 px or more stops iOS from zooming into the field. */
		font: inherit;
		font-size: max(16px, var(--text-base));
	}

	.check {
		min-height: var(--tap);
		padding: 0 var(--space-5);
		border: 0;
		border-radius: var(--radius-pill);
		background: var(--text);
		color: var(--bg);
		font: inherit;
		font-weight: 600;
		cursor: pointer;
	}

	.check:disabled {
		opacity: 0.4;
		cursor: default;
	}
</style>

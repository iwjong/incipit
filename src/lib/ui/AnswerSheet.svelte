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

	let chosenNumber = $state<string | null>(null);

	function chooseWork(id: string) {
		if (id !== card.workId) {
			onanswer({
				grade: 'wrong',
				typed: false,
				chosenWorkId: id,
				chosenNumber: null,
				movementRight: null,
				chosenMovement: null
			});
			return;
		}
		step = 'number';
	}

	function finishNumber(value: string, byTyping: boolean) {
		const right = numberMatches(sessionWork, value);
		grade = right ? 'full' : 'work';
		typed = byTyping;
		chosenNumber = value.trim();
		if (card.movementOptions) step = 'movement';
		else
			onanswer({
				grade,
				typed,
				chosenWorkId: card.workId,
				chosenNumber,
				movementRight: null,
				chosenMovement: null
			});
	}

	function submitTyped(event: SubmitEvent) {
		event.preventDefault();
		if (typedValue.trim() === '') return;
		finishNumber(typedValue, true);
	}

	function chooseMovement(name: string) {
		onanswer({
			grade,
			typed,
			chosenWorkId: card.workId,
			chosenNumber,
			movementRight: name === card.excerpt.movement,
			chosenMovement: name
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
					<button type="button" class="option num-option" onclick={() => finishNumber(n, false)}>
						<span class="label">BWV</span>
						<span class="num">{n}</span>
					</button>
				</li>
			{/each}
		</ul>
		<form class="type" onsubmit={submitTyped}>
			<label for="{uid}-typed" class="label">{t('answer.typeNumber')}</label>
			<div class="type-row">
				<input
					class="field"
					id="{uid}-typed"
					bind:value={typedValue}
					placeholder={t('answer.typeLabel')}
					autocomplete="off"
					autocapitalize="off"
					spellcheck="false"
					enterkeyhint="done"
				/>
				<button type="submit" class="btn check" disabled={typedValue.trim() === ''}>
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
		font-size: var(--text-xl);
	}

	/* Options are rows of one bordered block, not separate cards. */
	.options {
		display: grid;
		margin: 0;
		padding: 0;
		list-style: none;
		border-top: 1px solid var(--text);
	}

	.options.grid {
		grid-template-columns: 1fr 1fr;
	}

	.options.grid li:nth-child(odd) {
		border-right: 1px solid var(--line);
	}

	.option {
		display: grid;
		align-content: center;
		width: 100%;
		min-height: 52px;
		padding: var(--space-2) 0;
		border: 0;
		border-bottom: 1px solid var(--line);
		background: transparent;
		color: var(--text);
		text-align: left;
		cursor: pointer;
		transition: background-color var(--dur-fast) linear;
	}

	.option:active {
		background: var(--surface-sunken);
	}

	@media (hover: hover) {
		.option:hover {
			background: var(--surface-sunken);
		}
	}

	.option:focus-visible {
		outline-offset: -2px;
	}

	.title {
		font-weight: var(--weight-medium);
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
		min-height: 64px;
		text-align: center;
	}

	.num-option .num {
		font-size: var(--text-xl);
		font-weight: var(--weight-medium);
		letter-spacing: var(--tracking-heading);
	}

	.type {
		display: grid;
		gap: var(--space-1);
	}

	.type-row {
		display: flex;
		gap: var(--space-2);
	}

	.type-row .field {
		flex: 1;
		min-width: 0;
	}

	.check {
		flex: none;
	}
</style>

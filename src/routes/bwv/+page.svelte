<script lang="ts">
	import { APP_NAME } from '#lib/config.ts';
	import { chapters, numberQuestion, type NumberGroup } from '#lib/content/groups.ts';
	import { t } from '#lib/i18n/index.ts';
	import portrait from '#lib/ui/bach.webp';
	import Icon from '#lib/ui/Icon.svelte';

	/*
	 * The BWV numbers are ordered by kind of music. This tab explains that order: every chapter
	 * of the catalog with the sets inside it, and at the end a test (one number, three groups,
	 * one tap). It shows no learning progress: that is in the Library. The test stores nothing;
	 * its score lasts for the visit.
	 */
	let testing = $state(false);
	let question = $state.raw(numberQuestion(chapters, Math.random));
	let chosen = $state<string | null>(null);
	let right = $state(0);
	let total = $state(0);

	const correct = $derived(chosen === question.answer.name);

	const range = (g: NumberGroup) =>
		g.series
			? t('map.rangeSeries', { series: g.series, from: g.from, to: g.to })
			: g.from === g.to
				? t('numbers.single', { number: g.from })
				: t('map.range', { from: g.from, to: g.to });

	function start() {
		right = 0;
		total = 0;
		next();
		testing = true;
		scrollTo(0, 0);
	}

	function next() {
		chosen = null;
		question = numberQuestion(chapters, Math.random);
	}

	function choose(name: string) {
		if (chosen !== null) return;
		chosen = name;
		total++;
		if (name === question.answer.name) right++;
	}
</script>

<svelte:head>
	<title>{t('numbers.title')} · {APP_NAME}</title>
</svelte:head>

{#if testing}
	<main class="page test">
		<header class="page-head">
			<button
				type="button"
				class="btn-icon"
				aria-label={t('numbers.back')}
				onclick={() => (testing = false)}
			>
				<Icon name="arrow-left" />
			</button>
			<h1>{t('numbers.title')}</h1>
			<p class="num" role="status">{t('numbers.score', { right, total })}</p>
		</header>

		<p class="display asked">BWV {question.number}</p>

		{#if chosen === null}
			<section class="sheet" aria-labelledby="numbers-q">
				<h2 id="numbers-q">{t('numbers.question', { number: question.number })}</h2>
				<ul class="options" role="list">
					{#each question.options as name (name)}
						<li>
							<button type="button" class="option" onclick={() => choose(name)}>{name}</button>
						</li>
					{/each}
				</ul>
			</section>
		{:else}
			<section class="feedback" aria-live="polite">
				<p class="verdict quiz">
					<Icon name={correct ? 'check-circle' : 'x-circle'} size={32} />
					{correct ? t('numbers.right') : t('numbers.wrong')}
				</p>
				{#if !correct}<p>{t('numbers.youChose', { name: chosen })}</p>{/if}
				<p>{t('numbers.answer', { number: question.number, name: question.answer.name })}</p>
				<p><strong class="num">{range(question.answer)}</strong></p>
				{#if question.answer.note}<p>{question.answer.note}</p>{/if}
			</section>
			<button type="button" class="btn-primary next" onclick={next}>
				{t('numbers.next')}
				<Icon name="caret-right" size={20} />
			</button>
		{/if}
	</main>
{:else}
	<main class="page stack">
		<header class="page-head"><h1>{t('numbers.title')}</h1></header>

		<img class="portrait" src={portrait} alt={t('numbers.portrait')} width="640" height="640" />
		<p>{t('numbers.intro')}</p>

		<!-- One table: the number always on the left, what it is on the right. A chapter is a row
		     under a rule with its name in bold; its sets follow as plain rows. -->
		<h2 class="visually-hidden">{t('numbers.guide')}</h2>
		{#each chapters as chapter (chapter.name)}
			<section class="chapter">
				<div class="entry">
					<strong>{range(chapter)}</strong>
					<div>
						<h3>{chapter.name}</h3>
						{#if chapter.note}<p>{chapter.note}</p>{/if}
					</div>
				</div>
				{#each chapter.groups as group (group.from)}
					<div class="entry">
						<span>{range(group)}</span>
						<div>
							<p>{group.name}</p>
							{#if group.note}<p>{group.note}</p>{/if}
						</div>
					</div>
				{/each}
			</section>
		{/each}

		<button type="button" class="btn-primary start" onclick={start}>{t('numbers.start')}</button>
	</main>
{/if}

<style>
	.portrait {
		display: block;
		width: 100%;
		height: auto;
		border-radius: var(--radius);
	}

	/* A chapter opens with a rule; the rows inside it are divided by hairlines. */
	.chapter {
		margin-top: var(--space-6);
		border-top: 1px solid var(--text);
	}

	.entry {
		display: grid;
		grid-template-columns: 8.5rem 1fr;
		align-items: baseline;
		gap: var(--space-3);
		padding: var(--space-3) 0;
		border-bottom: 1px solid var(--line);
	}

	.start {
		margin-top: var(--space-8);
	}

	/* The test fills the screen like a session card: number, question, three choices. */
	.test {
		display: flex;
		flex-direction: column;
		gap: var(--space-4);
		min-height: 100dvh;
	}

	.asked {
		padding: var(--space-8) 0;
		border-block: 1px solid var(--line);
		text-align: center;
	}

	.sheet {
		display: grid;
		grid-template-rows: auto 1fr;
		flex: 1;
		gap: var(--space-3);
	}

	.sheet h2 {
		text-align: center;
	}

	.options {
		display: grid;
		grid-auto-rows: 1fr;
		margin: 0;
		padding: 0;
		list-style: none;
		border: 1px solid var(--line);
		border-bottom: 0;
		border-radius: var(--radius);
	}

	.option {
		width: 100%;
		height: 100%;
		min-height: 64px;
		padding: var(--space-2) var(--space-3);
		border: 0;
		border-bottom: 1px solid var(--line);
		background: transparent;
		color: var(--text);
		font-weight: var(--weight-bold);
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

	.feedback {
		display: grid;
		flex: 1;
		align-content: start;
		gap: var(--space-2);
	}

	.verdict {
		display: flex;
		align-items: center;
		gap: var(--space-2);
		margin-bottom: var(--space-2);
	}

	.next {
		margin-top: auto;
	}
</style>

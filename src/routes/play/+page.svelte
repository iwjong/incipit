<script lang="ts">
	import { onMount, untrack } from 'svelte';
	import { fly } from 'svelte/transition';
	import { resolve } from '$app/paths';
	import { engine } from '#lib/audio/engine.svelte.ts';
	import { APP_NAME, SWIPE_THRESHOLD_PX } from '#lib/config.ts';
	import { loadExcerpt } from '#lib/content/loader.ts';
	import type { Excerpt, InstrumentId } from '#lib/content/types.ts';
	import { openingOf, sessionWorks, workById } from '#lib/content/works.ts';
	import { t } from '#lib/i18n/index.ts';
	import {
		buildSession,
		type AnswerResult,
		type Card as SessionCard,
		type Heard
	} from '#lib/srs/session.ts';
	import { currentStreak, loadProgress, recordAnswer, recordSession } from '#lib/store/progress.ts';
	import { loadSettings } from '#lib/store/settings.ts';
	import AnswerSheet from '#lib/ui/AnswerSheet.svelte';
	import Card from '#lib/ui/Card.svelte';
	import Icon from '#lib/ui/Icon.svelte';
	import { owner } from '#lib/ui/owner.ts';

	/*
	 * The session as a deck of flash cards: each card plays its excerpt the moment it arrives
	 * (no play button, no voice controls), the user answers one question with one tap, the card
	 * turns over, and a
	 * swipe brings the next card, which starts playing at once. Browsers allow sound only after a
	 * tap; the swipe or "Next" tap that brings a card is that tap. The very first card needs one
	 * only when the page was opened directly, without the tap on "Start session".
	 */
	let cards = $state<SessionCard[]>([]);
	let status = $state<'loading' | 'ready' | 'empty' | 'done'>('loading');
	let index = $state(0);
	let excerpt = $state<Excerpt | null>(null);
	let result = $state<AnswerResult | null>(null);
	let needsTap = $state(false);
	let loadError = $state(false);
	let audioError = $state(false);
	let correct = $state(0);
	let streakDays = $state(0);
	let hearing = $state<Heard | null>(null);
	/** The cards answered wrong, for the list on the results screen. */
	let wrong = $state<{ workId: string; chosenWorkId: string }[]>([]);

	const card = $derived(cards[index]);
	const work = $derived(card ? workById.get(card.workId) : undefined);
	const opening = $derived(
		card && card.excerpt.difficulty !== 1 ? openingOf(card.workId) : undefined
	);
	const last = $derived(index === cards.length - 1);

	/** The work the user chose, when it was the wrong one, and its opening to play back. */
	const chosen = $derived(
		result?.grade === 'wrong' ? (workById.get(result.chosenWorkId) ?? null) : null
	);
	const chosenOpening = $derived(chosen ? openingOf(chosen.id) : undefined);

	const reduceMotion =
		typeof matchMedia === 'function' && matchMedia('(prefers-reduced-motion: reduce)').matches;

	const instrumentsOf = (e: Excerpt): InstrumentId[] => [
		...new Set(e.voices.map((v) => v.instrument ?? e.instrument))
	];

	/** Fetch the excerpt and its samples ahead of time, so the next swipe plays at once. */
	function preload(i: number) {
		const c = cards[i];
		if (!c) return;
		loadExcerpt(c.excerpt.id)
			.then((e) => engine.load(instrumentsOf(e)))
			.catch(() => undefined);
	}

	async function play(e: Excerpt) {
		audioError = false;
		try {
			await engine.play(e);
		} catch (error) {
			console.error(error);
			audioError = true;
			untrack(() => engine.stop());
		}
	}

	/** Show card i and play it. Call from a tap or swipe so the browser lets sound start. */
	async function show(i: number, autoplay: boolean) {
		untrack(() => engine.stop());
		index = i;
		result = null;
		hearing = null;
		excerpt = null;
		loadError = false;
		try {
			const e = await loadExcerpt(cards[i].excerpt.id);
			if (index !== i) return;
			excerpt = e;
			if (autoplay) void play(e);
		} catch {
			loadError = true;
		}
		preload(i + 1);
	}

	onMount(() => {
		void (async () => {
			const [settings, progress] = await Promise.all([loadSettings(), loadProgress()]);
			cards = buildSession(sessionWorks, progress, settings, Date.now());
			if (!cards.length) {
				status = 'empty';
				return;
			}
			status = 'ready';
			const unlocked = await engine.tryUnlock();
			needsTap = !unlocked;
			await show(0, unlocked);
		})();
		return () => untrack(() => engine.stop());
	});

	function startListening() {
		needsTap = false;
		void engine.unlock();
		if (excerpt) void play(excerpt);
	}

	async function answer(r: AnswerResult) {
		result = r;
		engine.fadeOut();
		if (r.grade !== 'wrong') correct++;
		else wrong.push({ workId: card.workId, chosenWorkId: r.chosenWorkId });
		if (owner.on) return;
		try {
			await recordAnswer(card.workId, card.excerpt.id, {
				grade: r.grade,
				difficulty: card.excerpt.difficulty,
				typed: false
			});
		} catch (error) {
			console.error(error);
		}
	}

	async function finish() {
		untrack(() => engine.stop());
		status = 'done';
		try {
			if (!owner.on) await recordSession(cards.length, correct);
			streakDays = await currentStreak();
		} catch (error) {
			console.error(error);
		}
	}

	function next() {
		if (!result) return;
		if (last) void finish();
		else void show(index + 1, true);
	}

	/** Play from the back of the card; a second tap on the same button stops it. */
	async function hear(what: Heard) {
		if (hearing === what && engine.state !== 'idle') {
			hearing = null;
			untrack(() => engine.stop());
			return;
		}
		const id = what === 'answer' ? card.excerpt.id : what === 'chosen' ? chosenOpening : opening;
		if (!id) return;
		hearing = what;
		try {
			await play(await loadExcerpt(id));
		} catch {
			audioError = true;
		}
	}

	// Swipe left on an answered card for the next one. touch-action: pan-y leaves vertical
	// scrolling of the card back to the browser; a vertical pan cancels the gesture.
	let dragX = $state(0);
	let dragging = $state(false);
	/** Finger movement below this is still a tap. */
	const TAP_SLOP_PX = 8;
	let startX = 0;
	/** A drag that began on a button is a swipe, not a tap: its click is dropped. */
	let swiped = false;

	function down(event: PointerEvent) {
		if (!result || event.button > 0) return;
		startX = event.clientX;
		dragging = true;
		swiped = false;
	}

	function move(event: PointerEvent) {
		if (!dragging) return;
		dragX = Math.min(0, event.clientX - startX);
		if (dragX < -TAP_SLOP_PX) swiped = true;
	}

	function click(event: MouseEvent) {
		if (!swiped) return;
		swiped = false;
		event.preventDefault();
		event.stopPropagation();
	}

	function up() {
		if (!dragging) return;
		dragging = false;
		const go = dragX < -SWIPE_THRESHOLD_PX;
		dragX = 0;
		if (go) next();
	}

	function cancel() {
		dragging = false;
		dragX = 0;
	}
</script>

<svelte:head>
	<title>{t('play.title')} · {APP_NAME}</title>
</svelte:head>

<main class="session">
	<header class="top">
		<a class="btn-icon close" href={resolve('/')} aria-label={t('play.close')}>
			<Icon name="x" />
		</a>
		{#if status === 'ready'}
			<p class="count label num">{t('play.progress', { n: index + 1, total: cards.length })}</p>
			<div
				class="meter"
				role="progressbar"
				aria-label={t('play.title')}
				aria-valuemin={0}
				aria-valuemax={cards.length}
				aria-valuenow={index + (result ? 1 : 0)}
			>
				<span style:width="{((index + (result ? 1 : 0)) / cards.length) * 100}%"></span>
			</div>
		{/if}
	</header>

	{#if status === 'loading'}
		<p class="center">{t('play.preparing')}</p>
	{:else if status === 'empty'}
		<p class="center">{t('play.empty')}</p>
	{:else if status === 'done'}
		<section class="summary" aria-labelledby="summary-title">
			<h1 id="summary-title">{t('summary.title')}</h1>
			<p class="display" aria-hidden="true">{correct}/{cards.length}</p>
			<p>{t('summary.score', { correct, total: cards.length })}</p>
			{#if streakDays > 0}
				<p>
					{streakDays === 1 ? t('summary.streakOne') : t('summary.streak', { days: streakDays })}
				</p>
			{/if}
			{#if wrong.length}
				<section class="section" aria-labelledby="review-title">
					<h2 id="review-title">{t('summary.reviewTitle')}</h2>
					<ul class="rows" role="list">
						{#each wrong as { workId, chosenWorkId }, i (i)}
							{@const right = workById.get(workId)!}
							{@const picked = workById.get(chosenWorkId)!}
							<li>
								<a class="row" href={resolve('/library/[workId]', { workId })}>
									<span class="missed">
										<span><strong class="num">BWV {right.number}</strong> {right.title}</span>
										<span>
											{t('summary.youChose', { number: picked.number, title: picked.title })}
										</span>
									</span>
									<Icon name="caret-right" size={20} />
								</a>
							</li>
						{/each}
					</ul>
				</section>
			{/if}
			<a class="btn-primary done" href={resolve('/')}>{t('summary.done')}</a>
		</section>
	{:else if card && work}
		<h1 class="visually-hidden">{t('play.title')}</h1>
		{#key index}
			<div
				class="stage"
				class:asking={!result}
				class:dragging
				role="group"
				aria-label={t('play.progress', { n: index + 1, total: cards.length })}
				style:--drag="{dragX}px"
				onpointerdown={down}
				onpointermove={move}
				onpointerup={up}
				onpointercancel={cancel}
				onclickcapture={click}
				in:fly={{ x: reduceMotion ? 0 : 48, duration: reduceMotion ? 0 : 260 }}
			>
				<Card
					{work}
					{excerpt}
					{result}
					{chosen}
					canHear={{ chosen: !!chosenOpening, answer: true, opening: !!opening }}
					{hearing}
					lead={owner.on ? card.options.indexOf(card.workId) : -1}
					onhear={hear}
				/>
			</div>
		{/key}

		<div class="lower" class:asking={!result}>
			{#if loadError}
				<p role="alert">{t('play.loadError')}</p>
			{/if}
			{#if audioError}
				<p role="alert" class="small">
					{t('audio.error')}
					<button type="button" class="retry" onclick={() => excerpt && play(excerpt)}>
						{t('audio.retry')}
					</button>
				</p>
			{/if}
			{#if result}
				<button type="button" class="btn-primary" onclick={next}>
					{last ? t('play.finish') : t('play.next')}
					<Icon name="caret-right" size={20} />
				</button>
				<p class="small center">{t('play.swipeHint')}</p>
			{:else}
				{#key index}
					<AnswerSheet {card} works={workById} onanswer={answer} />
				{/key}
			{/if}
		</div>

		{#if needsTap}
			<button type="button" class="tap" onclick={startListening}>
				<span class="tap-icon"><Icon name="play" size={32} /></span>
				<span class="quiz">{t('play.tapToStart')}</span>
				<span>{t('play.tapToStartHint')}</span>
			</button>
		{/if}
	{/if}
</main>

<style>
	.session {
		display: flex;
		flex-direction: column;
		gap: var(--space-3);
		width: 100%;
		max-width: var(--content-max);
		height: 100dvh;
		margin: 0 auto;
		padding: var(--safe-top) var(--space-4) calc(var(--safe-bottom) + var(--space-4));
		overflow: hidden;
	}

	.top {
		display: grid;
		grid-template-columns: var(--tap) 1fr;
		grid-template-rows: auto auto;
		align-items: center;
		column-gap: var(--space-1);
		min-height: var(--tap);
	}

	.close {
		grid-row: 1 / 3;
		margin-left: -10px;
	}

	.count {
		margin-bottom: var(--space-1);
	}

	/* A hairline that turns to ink as the session goes on. */
	.meter {
		height: 2px;
		background: var(--line);
		overflow: hidden;
	}

	.meter span {
		display: block;
		height: 100%;
		background: var(--text);
		transition: width var(--dur-base) var(--ease-out);
	}

	.stage {
		display: grid;
		flex: 1 1 0;
		min-height: 160px;
		touch-action: pan-y;
		transform: translateX(var(--drag, 0)) rotate(calc(var(--drag, 0px) / 40px * 1deg));
		transition: transform var(--dur-base) var(--ease-out);
	}

	.stage.dragging {
		transition: none;
	}

	/* While the question is open the notes never take more than half the screen; the three
	   choices get the rest. Once answered, the card back takes the room. */
	.stage.asking {
		flex: 0 1 46dvh;
		max-height: 50dvh;
	}

	.lower.asking {
		flex: 1 1 0;
		min-height: 0;
	}

	.lower {
		display: grid;
		gap: var(--space-2);
	}

	.center {
		justify-self: center;
		text-align: center;
	}

	.retry {
		min-height: var(--tap);
		padding: 0 var(--space-2);
		border: 0;
		background: none;
		text-decoration: underline;
		cursor: pointer;
	}

	/* Only when the page was opened without a tap: one tap starts sound for the session. */
	.tap {
		position: fixed;
		inset: 0;
		z-index: var(--z-sheet);
		display: grid;
		place-content: center;
		justify-items: center;
		gap: var(--space-2);
		padding: var(--space-6);
		border: 0;
		background: var(--bg);
		color: var(--text);
		text-align: center;
		cursor: pointer;
	}

	.tap-icon {
		display: grid;
		place-items: center;
		width: 72px;
		height: 72px;
		margin-bottom: var(--space-4);
		border-radius: var(--radius);
		background: var(--text);
		color: var(--bg);
	}

	/* The score is the result of the session: the largest thing on the screen. */
	.summary {
		display: flex;
		flex: 1;
		flex-direction: column;
		gap: var(--space-2);
		min-height: 0;
		overflow-y: auto;
	}

	/* Centred while it fits; with a long list it scrolls from the top (auto margins hide nothing). */
	.summary > * {
		flex: none;
	}

	.summary > :first-child {
		margin-top: auto;
	}

	.summary .section {
		margin-top: var(--space-6);
	}

	/* The work that played, and under it the work the user took it for. */
	.missed {
		display: grid;
		min-width: 0;
		padding: var(--space-2) 0;
	}

	.summary .display {
		margin: var(--space-4) 0 var(--space-2);
	}

	.done {
		margin-top: var(--space-8);
		margin-bottom: auto;
	}
</style>

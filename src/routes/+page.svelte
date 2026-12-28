<script lang="ts">
	import { onMount } from 'svelte';
	import { resolve } from '$app/paths';
	import { engine } from '#lib/audio/engine.svelte.ts';
	import { APP_NAME, SESSION } from '#lib/config.ts';
	import { sessionWorks } from '#lib/content/works.ts';
	import { t } from '#lib/i18n/index.ts';
	import { workList } from '#lib/content/works.ts';
	import { countLevels, mapLevel, oftenMissed } from '#lib/srs/levels.ts';
	import { chooseWorks, dueWorks } from '#lib/srs/session.ts';
	import { currentStreak, loadProgress } from '#lib/store/progress.ts';
	import { loadSettings } from '#lib/store/settings.ts';
	import type { WorkProgress } from '#lib/srs/session.ts';
	import portrait from '#lib/ui/bach-small.webp';
	import CatalogStrip from '#lib/ui/CatalogStrip.svelte';
	import Icon from '#lib/ui/Icon.svelte';
	import { owner } from '#lib/ui/owner.ts';
	import ThemeToggle from '#lib/ui/ThemeToggle.svelte';

	let due = $state(0);
	let fresh = $state(0);
	let streak = $state(0);
	let size = $state<number>(SESSION.cardsPerSession);
	let progressMap = $state.raw<ReadonlyMap<string, WorkProgress>>(new Map());

	const levels = $derived(countLevels(workList.map((w) => mapLevel(progressMap.get(w.id)))));
	/** The three works with the most wrong answers. */
	const missed = $derived(oftenMissed(workList, progressMap, 3));

	onMount(() => {
		void (async () => {
			const now = Date.now();
			const [settings, progress, days] = await Promise.all([
				loadSettings(),
				loadProgress(),
				currentStreak(now)
			]);
			progressMap = progress;
			due = dueWorks(sessionWorks, progress, now).length;
			fresh = sessionWorks.filter((w) => !progress.has(w.id)).length;
			streak = days;
			size = chooseWorks(sessionWorks, progress, settings, now, Math.random).length;
		})();
		// Fetch the audio library while the user reads this screen, so the tap on "Start" can
		// unlock sound at once.
		const idle = setTimeout(() => void engine.prepare().catch(() => undefined), 600);
		return () => clearTimeout(idle);
	});

	let taps = 0;
	function tapPortrait() {
		if (++taps % 5 === 0) owner.on = !owner.on;
	}

	/** The tap on Start is the gesture that lets the session play sound without asking again. */
	function start() {
		void engine.unlock().catch(() => undefined);
	}
</script>

<svelte:head>
	<title>{t('today.title')} · {APP_NAME}</title>
</svelte:head>

<main class="page today">
	<header class="page-head">
		<!-- Decorative: the name beside it says what the app is. -->
		<!-- svelte-ignore a11y_click_events_have_key_events, a11y_no_noninteractive_element_interactions -->
		<img class="portrait" src={portrait} alt="" width="32" height="32" onclick={tapPortrait} />
		<h1>{APP_NAME}</h1>
		<ThemeToggle />
		<a class="btn-icon" href={resolve('/settings')} aria-label={t('nav.settings')}>
			<Icon name="gear-six" />
		</a>
	</header>
	<p class="tagline">{t('app.tagline')}</p>

	<dl class="stats">
		<div>
			<dt class="label">{t('today.dueLabel')}</dt>
			<dd class="display">{due}</dd>
		</div>
		<div>
			<dt class="label">{t('today.streakLabel')}</dt>
			<dd class="display">{streak}</dd>
		</div>
	</dl>

	<dl class="levels">
		<div>
			<dt class="label">{t('map.level1')}</dt>
			<dd class="quiz num">{levels.heard}</dd>
		</div>
		<div>
			<dt class="label">{t('map.level2')}</dt>
			<dd class="quiz num">{levels.learned}</dd>
		</div>
		<div>
			<dt class="label">{t('map.level3')}</dt>
			<dd class="quiz num">{levels.mastered}</dd>
		</div>
	</dl>

	<a class="btn-primary cta" href={resolve('/play')} onclick={start}>
		<Icon name="play" size={20} />
		{t('today.start', { count: size })}
	</a>

	<div class="progress">
		<CatalogStrip progress={progressMap} />
		{#if fresh > 0}<p class="small waiting">{t('today.newLabel', { count: fresh })}</p>{/if}
	</div>

	<section class="section missed" aria-labelledby="missed-title">
		<h2 id="missed-title">{t('today.missedTitle')}</h2>
		{#if missed.length}
			<ul class="rows" role="list">
				{#each missed as { work, misses } (work.id)}
					<li>
						<a class="row" href={resolve('/library/[workId]', { workId: work.id })}>
							<span class="name">
								<strong>BWV {work.number}</strong>
								{work.title}
							</span>
							<span class="count">
								{misses === 1 ? t('today.missedOnce') : t('today.missedCount', { count: misses })}
							</span>
						</a>
					</li>
				{/each}
			</ul>
		{:else}
			<p>{t('today.missedNone')}</p>
		{/if}
	</section>
</main>

<style>
	.today {
		display: flex;
		flex-direction: column;
		min-height: 100dvh;
	}

	/* The two numbers the user checks before a session, set as large as the screen allows. */
	.stats {
		display: grid;
		grid-template-columns: 1fr 1fr;
		margin-top: var(--space-6);
		border-block: 1px solid var(--line);
	}

	.stats > div {
		display: grid;
		gap: var(--space-3);
		padding: var(--space-3) 0 var(--space-4);
	}

	.stats > div + div {
		padding-left: var(--space-4);
		border-left: 1px solid var(--line);
	}

	/* How far the user is: three counts in one ruled row. */
	.levels {
		display: grid;
		grid-template-columns: repeat(3, 1fr);
		border-bottom: 1px solid var(--line);
	}

	.levels > div {
		display: grid;
		gap: var(--space-1);
		padding: var(--space-3) 0;
	}

	.levels > div + div {
		padding-left: var(--space-4);
		border-left: 1px solid var(--line);
	}

	/* The two caption lines sit midway between the strip and this rule: 16 px above and below. */
	.missed {
		margin-top: var(--space-4);
	}

	.name {
		min-width: 0;
		padding: var(--space-2) 0;
	}

	.count {
		flex: none;
	}

	.waiting {
		max-width: none;
	}

	/* Room between the header line and the sentence under it. */
	.tagline {
		margin-top: var(--space-3);
	}

	.portrait {
		flex: none;
		margin-right: var(--space-2);
		border-radius: var(--radius);
	}

	.progress {
		display: grid;
		gap: var(--space-1);
		margin-top: var(--space-6);
	}

	/* Owner's decision: right under the numbers, in view without a scroll (it was last on the page). */
	.cta {
		margin-top: var(--space-6);
	}
</style>

<script lang="ts">
	import { onMount } from 'svelte';
	import { resolve } from '$app/paths';
	import { engine } from '#lib/audio/engine.svelte.ts';
	import { APP_NAME, SESSION } from '#lib/config.ts';
	import { sessionWorks } from '#lib/content/works.ts';
	import { t } from '#lib/i18n/index.ts';
	import { chooseWorks, dueWorks } from '#lib/srs/session.ts';
	import { currentStreak, loadProgress } from '#lib/store/progress.ts';
	import { loadSettings } from '#lib/store/settings.ts';
	import type { WorkProgress } from '#lib/srs/session.ts';
	import CatalogStrip from '#lib/ui/CatalogStrip.svelte';
	import Icon from '#lib/ui/Icon.svelte';
	import ThemeToggle from '#lib/ui/ThemeToggle.svelte';

	let due = $state(0);
	let fresh = $state(0);
	let streak = $state(0);
	let size = $state<number>(SESSION.cardsPerSession);
	let progressMap = $state.raw<ReadonlyMap<string, WorkProgress>>(new Map());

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
		<h1>{APP_NAME}</h1>
		<ThemeToggle />
		<a class="btn-icon" href={resolve('/settings')} aria-label={t('nav.settings')}>
			<Icon name="gear-six" />
		</a>
	</header>
	<p>{t('app.tagline')}</p>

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

	<div class="progress">
		<CatalogStrip progress={progressMap} />
		{#if fresh > 0}<p class="small">{t('today.newLabel', { count: fresh })}</p>{/if}
	</div>

	<a class="btn-primary cta" href={resolve('/play')} onclick={start}>
		<Icon name="play" size={20} />
		{t('today.start', { count: size })}
	</a>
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

	.progress {
		display: grid;
		gap: var(--space-1);
		margin-top: var(--space-6);
	}

	/* The one primary action sits low on the screen for one-handed use. */
	.cta {
		margin-top: auto;
	}
</style>

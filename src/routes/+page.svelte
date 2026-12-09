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
	<header class="bar">
		<h1 class="wordmark display">{APP_NAME}</h1>
		<a class="btn-icon settings" href={resolve('/settings')} aria-label={t('nav.settings')}>
			<Icon name="gear-six" />
		</a>
	</header>

	<p class="tagline muted">{t('app.tagline')}</p>

	<dl class="stats">
		<div>
			<dt class="label">{t('today.dueLabel')}</dt>
			<dd class="display-num">{due}</dd>
		</div>
		<div>
			<dt class="label">{t('today.streakLabel')}</dt>
			<dd class="display-num">{streak}</dd>
		</div>
	</dl>

	<section class="section map-preview" aria-labelledby="map-preview-title">
		<h2 id="map-preview-title">{t('today.mapPreview')}</h2>
		<CatalogStrip progress={progressMap} />
		<div class="map-foot">
			{#if fresh > 0}<p class="muted small">{t('today.newLabel', { count: fresh })}</p>{/if}
			<a class="map-link" href={resolve('/map')}>
				{t('today.openMap')}
				<Icon name="caret-right" size={16} />
			</a>
		</div>
	</section>

	<div class="cta">
		<a class="btn-primary" href={resolve('/play')} onclick={start}>
			<Icon name="play" size={20} />
			{t('today.start', { count: size })}
		</a>
	</div>
</main>

<style>
	.today {
		display: flex;
		flex-direction: column;
		gap: var(--space-6);
		min-height: 100dvh;
	}

	.bar {
		display: flex;
		align-items: flex-start;
		justify-content: space-between;
		gap: var(--space-4);
	}

	.wordmark {
		font-size: var(--text-4xl);
	}

	.settings {
		margin-right: calc(var(--space-2) * -1);
		color: var(--text-muted);
	}

	.tagline {
		margin-top: calc(var(--space-4) * -1);
		max-width: 30ch;
	}

	.stats {
		display: grid;
		grid-template-columns: 1fr 1fr;
		margin: 0;
		border-top: 1px solid var(--text);
	}

	.stats > div {
		padding: var(--space-3) 0 var(--space-2);
	}

	.stats > div + div {
		padding-left: var(--space-5);
		border-left: 1px solid var(--line);
	}

	dd {
		margin: var(--space-2) 0 0;
	}

	.map-preview {
		margin-top: 0;
	}

	.map-foot {
		display: flex;
		align-items: center;
		justify-content: space-between;
		gap: var(--space-3);
	}

	.map-link {
		display: inline-flex;
		align-items: center;
		gap: var(--space-1);
		min-height: var(--tap);
		margin-left: auto;
		font-size: var(--text-sm);
		font-weight: var(--weight-medium);
		text-decoration: none;
	}

	/* The one primary action sits low on the screen for one-handed use. */
	.cta {
		margin-top: auto;
		display: grid;
	}
</style>

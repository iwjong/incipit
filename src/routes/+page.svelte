<script lang="ts">
	import { resolve } from '$app/paths';
	import { APP_NAME, SESSION } from '#lib/config.ts';
	import { t } from '#lib/i18n/index.ts';
	import Icon from '#lib/ui/Icon.svelte';

	// M4 replaces these with values from the scheduler and IndexedDB.
	const due = 0;
	const streak = 0;
</script>

<svelte:head>
	<title>{t('today.title')} · {APP_NAME}</title>
</svelte:head>

<main class="page today">
	<header class="bar">
		<h1 class="wordmark">{APP_NAME}</h1>
		<a class="icon-link" href={resolve('/settings')} aria-label={t('nav.settings')}>
			<Icon name="gear-six" />
		</a>
	</header>

	<p class="tagline muted">{t('app.tagline')}</p>

	<dl class="stats">
		<div>
			<dt>{t('today.dueLabel')}</dt>
			<dd class="num">{due}</dd>
		</div>
		<div>
			<dt>{t('today.streakLabel')}</dt>
			<dd class="num">{streak}</dd>
		</div>
	</dl>

	<section class="map-preview" aria-labelledby="map-preview-title">
		<h2 id="map-preview-title">{t('today.mapPreview')}</h2>
		<p class="muted">{t('today.empty')}</p>
	</section>

	<div class="cta">
		<a class="btn-primary" href={resolve('/play')}>
			<Icon name="play" size={20} />
			{t('today.start', { count: SESSION.cardsPerSession })}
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
		align-items: center;
		justify-content: space-between;
		gap: var(--space-4);
	}

	.wordmark {
		font-size: var(--text-3xl);
		font-style: italic;
		font-weight: 500;
		line-height: 1.1;
		padding-bottom: var(--space-1);
	}

	.icon-link {
		display: grid;
		place-items: center;
		width: var(--tap);
		height: var(--tap);
		margin-right: calc(var(--space-2) * -1);
		border-radius: var(--radius-pill);
		color: var(--text-muted);
	}

	.tagline {
		margin-top: calc(var(--space-4) * -1);
		max-width: 32ch;
	}

	.stats {
		display: grid;
		grid-template-columns: 1fr 1fr;
		margin: 0;
		border-top: 1px solid var(--line);
	}

	.stats > div {
		padding: var(--space-4) 0;
	}

	.stats > div + div {
		padding-left: var(--space-5);
		border-left: 1px solid var(--line);
	}

	dt {
		font-size: var(--text-sm);
		color: var(--text-muted);
	}

	dd {
		margin: var(--space-1) 0 0;
		font-family: var(--font-serif);
		font-size: var(--text-3xl);
		line-height: 1;
	}

	.map-preview {
		display: grid;
		gap: var(--space-2);
		padding: var(--space-5);
		border-radius: var(--radius-surface);
		background: var(--surface);
		box-shadow: var(--shadow-1);
	}

	.map-preview h2 {
		font-size: var(--text-lg);
	}

	/* The one primary action sits low on the screen for one-handed use. */
	.cta {
		margin-top: auto;
		display: grid;
	}
</style>

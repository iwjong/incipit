<script lang="ts">
	import { resolve } from '$app/paths';
	import { APP_NAME } from '#lib/config.ts';
	import { t } from '#lib/i18n/index.ts';
	import Icon from '#lib/ui/Icon.svelte';
</script>

<svelte:head>
	<title>{t('settings.title')} · {APP_NAME}</title>
</svelte:head>

<main class="page stack">
	<a class="back" href={resolve('/')}>
		<Icon name="arrow-left" size={20} />
		{t('nav.today')}
	</a>
	<h1 class="page-title">{t('settings.title')}</h1>
	<p class="muted">{t('settings.placeholder')}</p>

	<section class="stack" aria-labelledby="about-title">
		<h2 id="about-title">{t('settings.about')}</h2>
		<p>{t('settings.aboutBody')}</p>
	</section>
</main>

<style>
	.stack {
		display: grid;
		gap: var(--space-3);
		align-content: start;
	}

	section {
		margin-top: var(--space-6);
	}

	h2 {
		font-size: var(--text-lg);
	}

	.back {
		display: inline-flex;
		align-items: center;
		gap: var(--space-2);
		justify-self: start;
		min-height: var(--tap);
		margin-left: calc(var(--space-2) * -1);
		padding: 0 var(--space-2);
		color: var(--text-muted);
		text-decoration: none;
	}
</style>

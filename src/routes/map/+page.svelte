<script lang="ts">
	import { APP_NAME } from '#lib/config.ts';
	import { t } from '#lib/i18n/index.ts';
</script>

<svelte:head>
	<title>{t('map.title')} · {APP_NAME}</title>
</svelte:head>

<main class="page stack">
	<h1 class="page-title">{t('map.title')}</h1>
	<p class="muted">{t('map.placeholder')}</p>
</main>

<style>
	.stack {
		display: grid;
		gap: var(--space-3);
		align-content: start;
	}
</style>

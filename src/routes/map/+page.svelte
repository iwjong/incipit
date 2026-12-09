<script lang="ts">
	import { onMount } from 'svelte';
	import { APP_NAME } from '#lib/config.ts';
	import { t } from '#lib/i18n/index.ts';
	import type { WorkProgress } from '#lib/srs/session.ts';
	import { loadProgress } from '#lib/store/progress.ts';
	import CatalogMap from '#lib/ui/CatalogMap.svelte';

	let progress = $state.raw<ReadonlyMap<string, WorkProgress>>(new Map());

	onMount(() => {
		loadProgress().then(
			(p) => (progress = p),
			(error: unknown) => console.error(error)
		);
	});
</script>

<svelte:head>
	<title>{t('map.title')} · {APP_NAME}</title>
</svelte:head>

<main class="page stack">
	<h1 class="page-title">{t('map.title')}</h1>
	<p class="muted">{t('map.intro')}</p>
	<CatalogMap {progress} />
</main>

<style>
	.stack {
		display: grid;
		gap: var(--space-3);
		align-content: start;
	}
</style>

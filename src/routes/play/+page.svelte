<script lang="ts">
	import { resolve } from '$app/paths';
	import { APP_NAME } from '#lib/config.ts';
	import { t } from '#lib/i18n/index.ts';
	import Icon from '#lib/ui/Icon.svelte';
</script>

<svelte:head>
	<title>{t('play.title')} · {APP_NAME}</title>
</svelte:head>

<main class="page stack">
	<a class="close" href={resolve('/')} aria-label={t('nav.back')}>
		<Icon name="x" />
	</a>
	<h1 class="page-title">{t('play.title')}</h1>
	<p class="muted">{t('play.placeholder')}</p>
</main>

<style>
	.stack {
		display: grid;
		gap: var(--space-3);
		align-content: start;
		padding-bottom: calc(var(--safe-bottom) + var(--space-8));
	}

	.close {
		display: grid;
		place-items: center;
		justify-self: end;
		width: var(--tap);
		height: var(--tap);
		margin-right: calc(var(--space-2) * -1);
		border-radius: var(--radius-pill);
		color: var(--text-muted);
	}
</style>

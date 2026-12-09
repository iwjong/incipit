<script lang="ts">
	import { t } from '#lib/i18n/index.ts';
	import Icon from './Icon.svelte';

	interface Props {
		playing: boolean;
		loading?: boolean;
		onclick: () => void;
	}
	let { playing, loading = false, onclick }: Props = $props();

	const label = $derived(loading ? t('play.loading') : playing ? t('play.stop') : t('play.play'));
</script>

<button
	type="button"
	class="play"
	class:loading
	aria-label={label}
	aria-pressed={playing}
	aria-busy={loading}
	{onclick}
>
	<Icon name={playing || loading ? 'pause' : 'play'} />
</button>

<style>
	.play {
		position: relative;
		display: grid;
		place-items: center;
		flex: none;
		width: 64px;
		height: 64px;
		border: 0;
		border-radius: var(--radius-pill);
		background: var(--accent);
		color: var(--on-accent);
		box-shadow: var(--shadow-2);
		cursor: pointer;
		font-size: 28px;
		transition: transform var(--dur-fast) var(--ease-out);
	}

	.play:active {
		transform: scale(0.96);
	}

	.play:focus-visible {
		outline: 3px solid var(--focus);
		outline-offset: 3px;
	}

	/* A ring that turns while samples load. Static under reduced motion. */
	.loading::after {
		content: '';
		position: absolute;
		inset: -5px;
		border: 2px solid transparent;
		border-top-color: var(--accent);
		border-radius: var(--radius-pill);
		animation: spin 0.9s linear infinite;
	}

	@media (prefers-reduced-motion: reduce) {
		.loading::after {
			animation: none;
			border-color: var(--accent-soft);
		}
	}

	@keyframes spin {
		to {
			transform: rotate(1turn);
		}
	}
</style>

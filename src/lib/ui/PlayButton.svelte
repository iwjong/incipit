<script lang="ts">
	import { t } from '#lib/i18n/index.ts';
	import Icon from './Icon.svelte';

	interface Props {
		playing: boolean;
		loading?: boolean;
		/** What the button plays, when the page has more than one. */
		label?: string;
		onclick: () => void;
	}
	let { playing, loading = false, label = t('play.play'), onclick }: Props = $props();

	const name = $derived(loading ? t('play.loading') : playing ? t('play.stop') : label);
</script>

<button
	type="button"
	class="btn-icon outlined play"
	class:loading
	aria-label={name}
	aria-pressed={playing}
	aria-busy={loading}
	{onclick}
>
	<Icon name={playing || loading ? 'pause' : 'play'} />
</button>

<style>
	.play {
		position: relative;
		width: var(--tap-primary);
		height: var(--tap-primary);
	}

	/* A line under the button that moves while samples load. Static under reduced motion. */
	.loading::after {
		content: '';
		position: absolute;
		inset: auto 0 -6px;
		height: 2px;
		background: var(--signal);
		transform-origin: left;
		animation: load 0.9s var(--ease-in-out) infinite alternate;
	}

	@media (prefers-reduced-motion: reduce) {
		.loading::after {
			animation: none;
		}
	}

	@keyframes load {
		from {
			transform: scaleX(0.1);
		}
	}
</style>

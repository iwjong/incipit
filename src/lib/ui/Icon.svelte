<script lang="ts">
	import type { InstrumentId } from '../content/types.ts';
	import { icons, instrumentIcons, type IconName } from './icons.ts';

	interface Props {
		/** A Phosphor icon. */
		name?: IconName;
		/** An instrument glyph, drawn as strokes. Give this or `name`. */
		instrument?: InstrumentId;
		size?: number;
	}
	let { name, instrument, size = 24 }: Props = $props();
</script>

<!-- Decorative: every control that uses an icon carries its own text label. -->
{#if instrument}
	<svg
		xmlns="http://www.w3.org/2000/svg"
		viewBox="0 0 24 24"
		width={size}
		height={size}
		fill="none"
		stroke="currentColor"
		stroke-linecap="round"
		stroke-linejoin="round"
		aria-hidden="true"
		focusable="false"
	>
		<!-- eslint-disable-next-line svelte/no-at-html-tags -- static, vendored path data -->
		{@html instrumentIcons[instrument]}
	</svg>
{:else if name}
	<svg
		xmlns="http://www.w3.org/2000/svg"
		viewBox="0 0 256 256"
		width={size}
		height={size}
		fill="currentColor"
		aria-hidden="true"
		focusable="false"
	>
		<!-- eslint-disable-next-line svelte/no-at-html-tags -- static, vendored path data -->
		{@html icons[name]}
	</svg>
{/if}

<style>
	svg {
		flex: none;
		display: block;
	}
</style>

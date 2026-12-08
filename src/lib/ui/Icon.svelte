<script lang="ts">
	import { icons, type IconName } from './icons.ts';

	let { name, size = 24 }: { name: IconName; size?: number } = $props();
</script>

<!-- Decorative: every control that uses an icon carries its own text label. -->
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

<style>
	svg {
		flex: none;
		display: block;
	}
</style>

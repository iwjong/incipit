<script lang="ts">
	import { onMount } from 'svelte';
	import { t } from '#lib/i18n/index.ts';
	import { initTheme, theme, toggleTheme } from '#lib/theme.svelte.ts';
	import Icon from './Icon.svelte';

	onMount(initTheme);
</script>

<button
	type="button"
	class="btn-icon"
	aria-label={theme.mode === 'dark' ? t('theme.toLight') : t('theme.toDark')}
	onclick={toggleTheme}
>
	<Icon name="circle-half" />
</button>

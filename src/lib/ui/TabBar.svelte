<script lang="ts">
	import { resolve } from '$app/paths';
	import { page } from '$app/state';
	import { t, type MessageKey } from '#lib/i18n/index.ts';
	import Icon from './Icon.svelte';
	import type { IconName } from './icons.ts';

	type TabIcon = 'sun-horizon' | 'squares-four' | 'books';

	type Tab = { route: '/' | '/map' | '/library'; label: MessageKey; icon: TabIcon };

	const tabs: Tab[] = [
		{ route: '/', label: 'nav.today', icon: 'sun-horizon' },
		{ route: '/map', label: 'nav.map', icon: 'squares-four' },
		{ route: '/library', label: 'nav.library', icon: 'books' }
	];

	function isActive(route: Tab['route']): boolean {
		const id = page.route.id ?? '';
		return route === '/' ? id === '/' : id === route || id.startsWith(`${route}/`);
	}
</script>

<nav class="tabbar" aria-label={t('nav.label')}>
	<ul>
		{#each tabs as tab (tab.route)}
			{@const active = isActive(tab.route)}
			<li>
				<a href={resolve(tab.route)} aria-current={active ? 'page' : undefined}>
					<Icon name={(active ? `${tab.icon}-fill` : tab.icon) satisfies IconName} />
					<span>{t(tab.label)}</span>
				</a>
			</li>
		{/each}
	</ul>
</nav>

<style>
	.tabbar {
		position: fixed;
		inset: auto 0 0 0;
		z-index: var(--z-sticky);
		padding-bottom: var(--safe-bottom);
		background: color-mix(in srgb, var(--bg) 88%, transparent);
		backdrop-filter: saturate(160%) blur(16px);
		-webkit-backdrop-filter: saturate(160%) blur(16px);
		border-top: 1px solid var(--line);
	}

	@media (prefers-reduced-transparency: reduce) {
		.tabbar {
			background: var(--bg);
			backdrop-filter: none;
			-webkit-backdrop-filter: none;
		}
	}

	ul {
		display: grid;
		grid-template-columns: repeat(3, 1fr);
		max-width: var(--content-max);
		margin: 0 auto;
		padding: 0;
		list-style: none;
	}

	a {
		display: flex;
		flex-direction: column;
		align-items: center;
		justify-content: center;
		gap: 2px;
		min-height: var(--tabbar-h);
		color: var(--text-muted);
		font-size: var(--text-xs);
		font-weight: 500;
		text-decoration: none;
		transition: color var(--dur-fast) var(--ease-out);
	}

	a[aria-current='page'] {
		color: var(--accent);
	}

	a:focus-visible {
		outline-offset: -4px;
	}
</style>

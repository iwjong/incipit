import process from 'node:process';
import { defineConfig } from 'vitest/config';
import adapter from '@sveltejs/adapter-static';
import { withPwa } from '@vite-pwa/sveltekit';
import { APP_NAME, APP_DESCRIPTION, THEME } from './src/lib/config.ts';

/**
 * Base path. GitHub Pages serves a project site at https://<user>.github.io/<repo>/,
 * so CI sets BASE_PATH=/<repo>. Locally and in dev it is empty (served at /).
 * SvelteKit requires it to start with "/" and not end with one.
 */
function readBasePath(): '' | `/${string}` {
	if (process.argv.includes('dev')) return '';
	const raw = process.env.BASE_PATH ?? '';
	if (raw === '') return '';
	if (!raw.startsWith('/') || raw.endsWith('/')) {
		throw new Error(`BASE_PATH must start with "/" and not end with one, got "${raw}"`);
	}
	return raw as `/${string}`;
}
const basePath = readBasePath();

/** SPA fallback for routes that are not prerendered. GitHub Pages serves 404.html for unknown paths. */
const FALLBACK = '404.html';

/** Escape text for use inside a RegExp. */
const escapeRe = (s: string) => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');

/**
 * Runtime caching for files that are not precached: samples (about 4 MB in all) and excerpt
 * JSON are cached the first time they are used, so installing the app stays light. Both are
 * immutable per URL. Patterns are RegExps because Workbox copies them into the service worker
 * as source text, where a function's closure would be lost.
 */
const RUNTIME_CACHING = [
	{
		urlPattern: new RegExp(`^[^?#]*${escapeRe(basePath)}/samples/`),
		handler: 'CacheFirst' as const,
		options: {
			cacheName: 'incipit-samples',
			expiration: { maxEntries: 200 },
			cacheableResponse: { statuses: [200] }
		}
	},
	{
		urlPattern: new RegExp(`^[^?#]*${escapeRe(basePath)}/_app/immutable/assets/[^?#]+[.]json$`),
		handler: 'CacheFirst' as const,
		options: {
			cacheName: 'incipit-content',
			expiration: { maxEntries: 500 },
			cacheableResponse: { statuses: [200] }
		}
	}
];

export default defineConfig({
	plugins: [
		withPwa(
			{
				compilerOptions: {
					// Force runes mode for the project, except for libraries. Can be removed in svelte 6.
					runes: ({ filename }) =>
						filename.split(/[/\\]/).includes('node_modules') ? undefined : true
				},
				adapter: adapter({ fallback: FALLBACK }),
				paths: { base: basePath }
			},
			{
				strategies: 'generateSW',
				// Absolute, so the SW URL and scope never resolve against a deep route.
				base: `${basePath}/`,
				scope: `${basePath}/`,
				registerType: 'prompt',
				injectRegister: false,
				manifest: {
					id: './',
					name: APP_NAME,
					short_name: APP_NAME,
					description: APP_DESCRIPTION,
					lang: 'en',
					start_url: './',
					scope: './',
					display: 'standalone',
					orientation: 'portrait',
					theme_color: THEME.light,
					background_color: THEME.light,
					icons: [
						{ src: 'icons/icon-192.png', sizes: '192x192', type: 'image/png' },
						{ src: 'icons/icon-512.png', sizes: '512x512', type: 'image/png' },
						{
							src: 'icons/maskable-512.png',
							sizes: '512x512',
							type: 'image/png',
							purpose: 'maskable'
						}
					]
				},
				generateSW: {
					cleanupOutdatedCaches: true,
					// The plugin's default patterns, plus woff2 so the typeface works offline.
					globPatterns: [
						'client/**/*.{js,css,ico,png,svg,webp,webmanifest,woff2}',
						'prerendered/**/*.{html,json}'
					],
					runtimeCaching: RUNTIME_CACHING
				},
				kit: {
					adapterFallback: FALLBACK,
					spa: true,
					includeVersionFile: true
				}
			}
		)
	],
	test: {
		expect: { requireAssertions: true },
		projects: [
			{
				extends: './vite.config.ts',
				test: {
					name: 'unit',
					environment: 'node',
					include: ['src/**/*.{test,spec}.{js,ts}', 'scripts/**/*.{test,spec}.{js,ts}'],
					exclude: ['src/**/*.svelte.{test,spec}.{js,ts}']
				}
			}
		]
	}
});

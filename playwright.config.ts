import { defineConfig, devices } from '@playwright/test';

// The e2e suite runs against a production build served the way GitHub Pages serves it
// (scripts/serve-pages.ts), under a project-site base path, so base-path and SPA-fallback
// bugs show up here rather than after deploy.
const BASE_PATH = '/incipit';
const PORT = 4173;

export default defineConfig({
	testDir: 'tests',
	testMatch: '**/*.e2e.ts',
	forbidOnly: !!process.env.CI,
	reporter: process.env.CI ? 'github' : 'list',
	webServer: {
		command: `npm run build && node scripts/serve-pages.ts ${PORT}`,
		env: { BASE_PATH },
		url: `http://localhost:${PORT}${BASE_PATH}/`,
		reuseExistingServer: !process.env.CI
	},
	// Trailing slash matters: tests navigate with relative paths ('map', './').
	use: { baseURL: `http://localhost:${PORT}${BASE_PATH}/` },
	projects: [
		// Mobile-first: the smoke test runs on a phone-sized Chromium viewport.
		{ name: 'mobile', use: { ...devices['Pixel 7'] } }
	]
});

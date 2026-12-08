/**
 * Render the PWA PNG icons from the SVG sources in static/icons.
 * Run after changing an icon: `npm run icons`. The PNGs are committed.
 * Uses Playwright's Chromium (already a dev dependency) so no image library is needed.
 */
import { chromium } from '@playwright/test';
import { readFile } from 'node:fs/promises';
import { resolve } from 'node:path';

const dir = resolve(import.meta.dirname, '../static/icons');
const jobs = [
	{ src: 'icon.svg', out: 'icon-192.png', size: 192 },
	{ src: 'icon.svg', out: 'icon-512.png', size: 512 },
	{ src: 'maskable.svg', out: 'apple-touch-icon.png', size: 180 },
	{ src: 'maskable.svg', out: 'maskable-512.png', size: 512 }
];

const browser = await chromium.launch();
try {
	for (const job of jobs) {
		const svg = await readFile(resolve(dir, job.src), 'utf8');
		const page = await browser.newPage({ viewport: { width: job.size, height: job.size } });
		await page.setContent(
			`<style>html,body{margin:0;background:transparent}svg{display:block;width:100vw;height:100vh}</style>${svg}`
		);
		await page.screenshot({ path: resolve(dir, job.out), omitBackground: true });
		await page.close();
		console.log(`wrote static/icons/${job.out}`);
	}
} finally {
	await browser.close();
}

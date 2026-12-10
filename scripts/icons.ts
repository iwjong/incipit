/**
 * Render the PWA PNG icons from the home-header portrait (src/lib/ui/bach.webp).
 * Run after changing that image: `npm run icons`. The PNGs are committed.
 * Uses Playwright's Chromium (already a dev dependency) so no image library is needed.
 */
import { chromium } from '@playwright/test';
import { readFile } from 'node:fs/promises';
import { resolve } from 'node:path';

const portraitPath = resolve(import.meta.dirname, '../src/lib/ui/bach.webp');
const dir = resolve(import.meta.dirname, '../static/icons');
const jobs = [
	{ out: 'icon-192.png', size: 192 },
	{ out: 'icon-512.png', size: 512 },
	{ out: 'apple-touch-icon.png', size: 180 },
	{ out: 'maskable-512.png', size: 512 }
];

const portrait = `data:image/webp;base64,${(await readFile(portraitPath)).toString('base64')}`;

const browser = await chromium.launch();
try {
	for (const job of jobs) {
		const page = await browser.newPage({
			viewport: { width: job.size, height: job.size },
			deviceScaleFactor: 1
		});
		await page.setContent(
			`<style>html,body{margin:0}img{display:block;width:100vw;height:100vh;object-fit:cover}</style>` +
				`<img src="${portrait}" alt="" onload="document.body.dataset.ready='1'">`
		);
		await page.waitForFunction(() => document.body.dataset.ready === '1');
		await page.screenshot({ path: resolve(dir, job.out), omitBackground: true });
		await page.close();
		console.log(`wrote static/icons/${job.out}`);
	}
} finally {
	await browser.close();
}

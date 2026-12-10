import { expect, test } from '@playwright/test';

test('Today shows one primary action and the tab bar', async ({ page }) => {
	await page.goto('./');
	await expect(page.getByRole('heading', { level: 1, name: 'Incipit' })).toBeVisible();
	await expect(page.getByRole('link', { name: /Start session/ })).toBeVisible();
	const nav = page.getByRole('navigation', { name: 'Main' });
	await expect(nav.getByRole('link')).toHaveCount(3);
	await expect(nav.getByRole('link', { name: 'Today' })).toHaveAttribute('aria-current', 'page');
});

test('tabs navigate and mark the current page', async ({ page }) => {
	await page.goto('./');
	const nav = page.getByRole('navigation', { name: 'Main' });
	await nav.getByRole('link', { name: 'Map' }).click();
	await expect(page).toHaveURL(/\/map$/);
	await expect(page.getByRole('heading', { level: 1 })).toHaveText('Catalog map');
	await expect(nav.getByRole('link', { name: 'Map' })).toHaveAttribute('aria-current', 'page');

	await nav.getByRole('link', { name: 'Library' }).click();
	await expect(page.getByRole('heading', { level: 1 })).toHaveText('Library');
});

test('settings opens from the gear and the session hides the tab bar', async ({ page }) => {
	await page.goto('./');
	await page.getByRole('link', { name: 'Settings' }).click();
	await expect(page.getByRole('heading', { level: 1 })).toHaveText('Settings');
	await expect(page.getByText(/not yet been reviewed by a musician/)).toBeVisible();

	await page.goto('play');
	await expect(page.getByRole('navigation', { name: 'Main' })).toHaveCount(0);
});

test('deep links survive a reload', async ({ page }) => {
	await page.goto('library');
	await page.reload();
	await expect(page.getByRole('heading', { level: 1 })).toHaveText('Library');
});

test('tap targets are at least 44 px and nothing overflows horizontally', async ({ page }) => {
	await page.goto('./');
	for (const link of await page.getByRole('link').all()) {
		const box = await link.boundingBox();
		expect(box, (await link.textContent()) ?? undefined).not.toBeNull();
		expect(box!.height).toBeGreaterThanOrEqual(44);
	}
	const overflow = await page.evaluate(
		() => document.documentElement.scrollWidth - document.documentElement.clientWidth
	);
	expect(overflow).toBe(0);
});

test('the web manifest is linked and valid', async ({ page, request }) => {
	await page.goto('./');
	const href = await page.locator('link[rel="manifest"]').getAttribute('href');
	expect(href).toBeTruthy();
	const res = await request.get(new URL(href!, page.url()).toString());
	expect(res.ok()).toBe(true);
	const manifest = (await res.json()) as { name: string; display: string };
	expect(manifest.name).toBe('Incipit');
	expect(manifest.display).toBe('standalone');
});

test('works offline once the service worker is installed', async ({ page, context }) => {
	await page.goto('library');
	// expect.poll, not waitForFunction: an async predicate returns a Promise, which is always truthy.
	await expect
		.poll(() =>
			page.evaluate(async () => {
				const registration = await navigator.serviceWorker.getRegistration();
				return registration?.active?.state;
			})
		)
		.toBe('activated');
	// A second visit: the page is now controlled by the service worker.
	await page.reload();
	await page.waitForFunction(() => navigator.serviceWorker.controller !== null);
	await context.setOffline(true);
	for (const [path, heading] of [
		['map', 'Catalog map'],
		['./', 'Incipit'],
		['settings', 'Settings']
	]) {
		await page.goto(path);
		await expect(page.getByRole('heading', { level: 1 })).toHaveText(heading);
	}
});

test('the theme button switches light and dark and the choice survives a reload', async ({
	page
}) => {
	await page.goto('./');
	await page.getByRole('button', { name: 'Switch to dark mode' }).click();
	await expect(page.locator('html')).toHaveAttribute('data-theme', 'dark');
	await expect(page.locator('body')).toHaveCSS('background-color', 'rgb(10, 10, 10)');
	await page.reload();
	await expect(page.locator('html')).toHaveAttribute('data-theme', 'dark');
	await page.getByRole('button', { name: 'Switch to light mode' }).click();
	await expect(page.locator('body')).toHaveCSS('background-color', 'rgb(216, 62, 3)');
});

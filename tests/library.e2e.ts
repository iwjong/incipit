import { expect, test } from '@playwright/test';

test('the BWV tab lists every catalog section; a work opens from the Library', async ({ page }) => {
	await page.goto('bwv');
	await expect(page.getByRole('heading', { level: 1 })).toHaveText('BWV');
	await expect(page.getByRole('heading', { name: 'Cantatas' })).toBeVisible();
	await expect(page.getByRole('heading', { name: 'Appendix (Anhang)' })).toBeVisible();
	await expect(page.getByText('BWV 1 to 224')).toBeVisible();
	// No learning progress here: that is in the Library.
	await expect(page.getByText(/learned|Not heard yet/)).toHaveCount(0);

	await page.goto('library');
	await page.getByRole('link', { name: /BWV 846/ }).click();
	await expect(page.getByRole('heading', { level: 1 })).toHaveText(
		'Prelude and Fugue No. 1 in C major'
	);
	await expect(page.getByText('BWV 846', { exact: true })).toBeVisible();
});

test('the Library searches and filters by section and key', async ({ page }) => {
	await page.goto('library');
	const rows = page.locator('.works li');
	await expect(rows).toHaveCount(31);
	await page.getByRole('searchbox').fill('bwv 1007');
	await expect(rows).toHaveCount(1);
	await expect(rows.first()).toContainText('Cello Suite No. 1');
	await page.getByRole('searchbox').fill('');
	await page.getByLabel('Section').selectOption('Keyboard');
	await expect(rows).toHaveCount(13);
	await page.getByLabel('Key', { exact: true }).selectOption('G major');
	await expect(rows).toHaveCount(2);
	await expect(rows.last()).toContainText('988');
	await page.getByLabel('Key', { exact: true }).selectOption('E major');
	await expect(page.getByText('No works match.')).toBeVisible();
});

test('a work page plays each excerpt with solo and mute, and lists its sources', async ({
	page
}) => {
	const samples: number[] = [];
	page.on('response', (res) => {
		if (res.url().includes('/samples/')) samples.push(res.status());
	});
	await page.goto('library/bwv-0846');
	await page.reload(); // deep link survives a reload
	await expect(page.getByRole('heading', { level: 1 })).toHaveText(
		'Prelude and Fugue No. 1 in C major'
	);
	const items = page.locator('.excerpt');
	await expect(items).toHaveCount(5);

	const fugue = items.filter({ hasText: 'Fugue' }).first();
	await fugue.getByRole('button', { name: 'Play excerpt' }).click();
	const roll = fugue.getByRole('img', { name: 'Notes of the excerpt, drawn as a piano roll' });
	await expect(roll.locator('rect.lit').first()).toBeAttached({ timeout: 10_000 });
	expect(samples.length).toBeGreaterThan(0);
	expect(samples.every((s) => s === 200)).toBe(true);
	// Other rolls stay dark.
	await expect(items.first().locator('rect.lit')).toHaveCount(0);

	const voices = fugue.getByRole('group', { name: 'Voices' });
	await voices.getByRole('radiogroup', { name: 'Voice 1' }).getByText('Solo').click();
	await expect(roll.locator('g:not(.silent)')).toHaveCount(1);
	await fugue.getByRole('button', { name: 'Stop' }).click();
	await expect(roll.locator('rect.lit')).toHaveCount(0);

	await expect(page.getByRole('heading', { name: 'Sources' })).toBeVisible();
	await expect(page.getByRole('link', { name: /Mutopia-/ }).first()).toBeVisible();
});

test('settings: sound check, session size, and credits', async ({ page }) => {
	await page.goto('settings');
	await page.getByRole('button', { name: 'Test Harpsichord' }).click();
	// The button keeps one size; its state is announced in a status line.
	await expect(
		page.getByRole('status').filter({ hasText: /Playing Harpsichord|Loading Harpsichord/ })
	).toBeVisible();

	await page.getByLabel('Cards per session').selectOption('5');
	await page.getByLabel('New works per session').selectOption('1');
	await page.getByRole('navigation', { name: 'Main' }).getByRole('link', { name: 'Today' }).click();
	await expect(page.getByRole('link', { name: /Start session · 1 cards/ })).toBeVisible();

	await page.goto('settings');
	await expect(page.getByLabel('Cards per session')).toHaveValue('5');
	await page.getByRole('link', { name: 'Credits and licenses' }).click();
	await expect(page.getByRole('heading', { level: 1 })).toHaveText('Credits and licenses');
	await expect(page.getByText(/Versilian Community Sample Library/).first()).toBeVisible();
	await expect(page.getByRole('heading', { name: /BWV Anh\. 114/ })).toBeVisible();
	await expect(page.getByText(/CC BY-SA/).first()).toBeVisible();
});

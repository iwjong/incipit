import { expect, test } from '@playwright/test';

/**
 * Audio engine smoke test (M3 preview on /play): samples load from the base path, the piano roll
 * lights up from Tone.Draw while the Transport plays, solo/mute dims voices, and stop clears.
 */
test('plays an excerpt with sampled sound and a synced piano roll', async ({ page }) => {
	const samples: number[] = [];
	page.on('response', (res) => {
		if (res.url().includes('/samples/')) samples.push(res.status());
	});
	await page.goto('play');
	const roll = page.getByRole('img', { name: 'Notes of the excerpt, drawn as a piano roll' });
	await expect(roll).toBeVisible();
	await expect(page.getByText(/Excerpt 1 of \d+/)).toBeVisible();

	await page.getByRole('button', { name: 'Play excerpt' }).click();
	await expect(page.getByRole('button', { name: 'Stop' })).toBeVisible({ timeout: 10_000 });
	// Notes light up in time with the audio (Tone.Draw), not all at once.
	await expect(roll.locator('rect.lit').first()).toBeAttached({ timeout: 10_000 });
	const lit = await roll.locator('rect.lit').count();
	const total = await roll.locator('rect').count();
	expect(lit).toBeLessThan(total);

	expect(samples.length).toBeGreaterThan(3);
	expect(samples.every((s) => s === 200)).toBe(true);

	await page.getByRole('button', { name: 'Stop' }).click();
	await expect(page.getByRole('button', { name: 'Play excerpt' })).toBeVisible();
	await expect(roll.locator('rect.lit')).toHaveCount(0);
});

test('solo dims the other voices and the pager moves between excerpts', async ({ page }) => {
	await page.goto('play');
	// Find a multi-voice excerpt.
	const next = page.getByRole('button', { name: 'Next excerpt' });
	for (let i = 0; i < 10 && !(await page.getByRole('group', { name: 'Voices' }).isVisible()); i++) {
		await next.click();
	}
	const voices = page.getByRole('group', { name: 'Voices' });
	await expect(voices).toBeVisible();
	await voices.getByRole('radiogroup', { name: 'Voice 1' }).getByText('Solo').click();
	const roll = page.getByRole('img', { name: 'Notes of the excerpt, drawn as a piano roll' });
	await expect(roll.locator('g.silent').first()).toBeAttached();
	await expect(roll.locator('g:not(.silent)')).toHaveCount(1);
	await expect(page.getByText(/Excerpt \d+ of \d+/)).not.toHaveText(/Excerpt 1 of/);
});

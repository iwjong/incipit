import { expect, test, type Page } from '@playwright/test';

/**
 * The core loop on a phone: Start → each card plays at once (no play button) → answer → the card
 * turns → swipe for the next card, which plays at once → results → streak on Today.
 */

// Test Chromium lets audio start without a tap. Phones do not: emulate their rule, so sound
// starts only once the page has had a tap (a context starts suspended and resume() waits).
test.beforeEach(async ({ page }) => {
	await page.addInitScript(() => {
		let tapped = false;
		for (const type of ['pointerup', 'click', 'keydown'])
			addEventListener(type, () => (tapped = true), { capture: true });
		// eslint-disable-next-line @typescript-eslint/unbound-method -- called with .call(this)
		const resume = AudioContext.prototype.resume;
		AudioContext.prototype.resume = function (this: AudioContext) {
			return tapped ? resume.call(this) : new Promise<void>(() => undefined);
		};
		// A context made before the first tap starts suspended.
		const Native = AudioContext;
		window.AudioContext = class extends Native {
			constructor(options?: AudioContextOptions) {
				super(options);
				if (!tapped) void this.suspend();
			}
		};
	});
});

const roll = (page: Page) =>
	page.getByRole('img', { name: 'Notes of the excerpt, drawn as a piano roll' });

/** One question per card, three options, one tap: take the first option. */
async function answer(page: Page) {
	await page.getByRole('heading', { name: 'Which work is this?' }).waitFor();
	await expect(page.locator('.sheet .option')).toHaveCount(3);
	await page.locator('.sheet .option').first().click();
	await expect(
		page.getByRole('button', { name: /Hear it again|Hear the right answer/ })
	).toBeVisible();
	await expect(page.getByRole('button', { name: /Next card|See results/ })).toBeVisible();
}

async function swipeLeft(page: Page) {
	const box = (await page.locator('.stage').boundingBox())!;
	// Start on the text of the card back, clear of its play buttons (a drag from a button is a tap).
	const y = box.y + box.height * 0.6;
	await page.mouse.move(box.x + box.width * 0.6, y);
	await page.mouse.down();
	await page.mouse.move(box.x + box.width * 0.4, y, { steps: 4 });
	await page.mouse.move(box.x + box.width * 0.1, y, { steps: 4 });
	await page.mouse.up();
}

test('a session plays each card on arrival and moves on by swipe', async ({ page }) => {
	const samples: number[] = [];
	page.on('response', (res) => {
		if (res.url().includes('/samples/')) samples.push(res.status());
	});
	await page.goto('./');
	await page.getByRole('link', { name: /Start session · 3 cards/ }).click();

	// No play button and no tap overlay: the tap on Start already allowed sound.
	await expect(page.getByText('Card 1 of 3')).toBeVisible();
	await expect(page.getByRole('button', { name: 'Tap to start listening' })).toHaveCount(0);
	await expect(page.getByRole('button', { name: /Play/ })).toHaveCount(0);
	await expect(roll(page).locator('rect.lit').first()).toBeAttached({ timeout: 10_000 });
	expect(samples.length).toBeGreaterThan(3);
	expect(samples.every((s) => s === 200)).toBe(true);

	await answer(page);
	await expect(page.locator('.facts-root .number')).toHaveText(
		/^BWV (\d+(\.\d+)?[A-Za-z]?|Anh\. \d+)$/
	);
	await expect(page.locator('.verdict-title')).toHaveText(/^\s*(Correct|Wrong)$/);
	await expect(page.getByText('Right answer')).toHaveCount(
		(await page.getByRole('button', { name: 'Hear your choice' }).count()) > 0 ? 1 : 0
	);
	await expect(page.getByText('Catalog section')).toBeVisible();

	// Swipe brings the next card, which plays at once.
	await swipeLeft(page);
	await expect(page.getByText('Card 2 of 3')).toBeVisible();
	await expect(roll(page).locator('rect.lit').first()).toBeAttached({ timeout: 10_000 });

	await answer(page);
	await page.getByRole('button', { name: 'Next card' }).click();
	await expect(page.getByText('Card 3 of 3')).toBeVisible();
	await answer(page);
	await page.getByRole('button', { name: 'See results' }).click();

	await expect(page.getByRole('heading', { name: 'Session complete' })).toBeVisible();
	await expect(page.getByText(/of 3 works named/)).toBeVisible();
	// Every card answered wrong is one row of the list under the score.
	const named = Number((await page.getByText(/of 3 works named/).textContent())!.match(/\d+/)![0]);
	await expect(page.locator('.summary .row')).toHaveCount(3 - named);
	await expect(page.getByText('Streak: 1 day')).toBeVisible();
	await page.getByRole('link', { name: 'Done' }).click();

	// Today now reads progress from IndexedDB.
	const streak = page.locator('dt', { hasText: 'Streak' }).locator('+ dd');
	await expect(streak).toHaveText('1');
	await expect(page.getByText('220 new works waiting')).toBeVisible();
});

test('a swipe that starts on a play button still brings the next card', async ({ page }) => {
	await page.goto('play');
	await page.getByRole('button', { name: /Tap to start listening/ }).click();
	await answer(page);
	const button = page.getByRole('button', { name: /Hear it again|Hear the right answer/ });
	// The card is still turning: wait until the button has come round to the right-hand side.
	await expect.poll(async () => (await button.boundingBox())?.x ?? 0).toBeGreaterThan(250);
	const box = (await button.boundingBox())!;
	const y = box.y + box.height / 2;
	await page.mouse.move(box.x + box.width / 2, y);
	await page.mouse.down();
	await page.mouse.move(box.x - 60, y, { steps: 4 });
	await page.mouse.move(box.x - 240, y, { steps: 4 });
	await page.mouse.up();
	await expect(page.getByText('Card 2 of')).toBeVisible();
});

test('opened directly, the session asks for one tap before sound', async ({ page }) => {
	await page.goto('play');
	const tap = page.getByRole('button', { name: /Tap to start listening/ });
	await expect(tap).toBeVisible();
	await tap.click();
	await expect(tap).toHaveCount(0);
	await expect(roll(page).locator('rect.lit').first()).toBeAttached({ timeout: 10_000 });
});

test('progress exports to a file and imports back', async ({ page }) => {
	await page.goto('play');
	await page.getByRole('button', { name: /Tap to start listening/ }).click();
	await answer(page);

	// Leave through the app (client-side navigation), as a user would.
	await page.getByRole('link', { name: 'End session' }).click();
	await page.getByRole('link', { name: 'Settings' }).click();
	const [download] = await Promise.all([
		page.waitForEvent('download'),
		page.getByRole('button', { name: 'Export progress' }).click()
	]);
	const path = await download.path();
	const { readFile } = await import('node:fs/promises');
	const backup = JSON.parse(await readFile(path, 'utf8')) as {
		format: string;
		progress: { workId: string }[];
		reviews: unknown[];
	};
	expect(backup.format).toBe('incipit-progress');
	expect(backup.progress).toHaveLength(1);
	expect(backup.reviews).toHaveLength(1);

	await page.locator('input[type="file"]').setInputFiles(path);
	await expect(page.getByText(/holds 1 works/)).toBeVisible();
	await page.getByRole('button', { name: 'Replace' }).click();
	await expect(page.getByText('Progress imported.')).toBeVisible();

	await page.locator('input[type="file"]').setInputFiles({
		name: 'other.json',
		mimeType: 'application/json',
		buffer: Buffer.from('{"format":"something-else"}')
	});
	await expect(page.getByText(/not an Incipit progress file \(format\)/)).toBeVisible();
});

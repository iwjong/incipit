import { describe, expect, it } from 'vitest';
import { APP_NAME, EXCERPT, SESSION } from './config.ts';

describe('config', () => {
	it('keeps the app name in one constant', () => {
		expect(APP_NAME).toBe('Incipit');
	});

	it('has coherent excerpt limits', () => {
		expect(EXCERPT.minSec).toBeLessThan(EXCERPT.fallbackCutSec);
		expect(EXCERPT.fallbackCutSec).toBeLessThan(EXCERPT.maxSec);
		expect(EXCERPT.minPerWork).toBeLessThanOrEqual(EXCERPT.maxPerWork);
	});

	it('never allows more new works than cards in a session', () => {
		expect(SESSION.maxNewPerSession).toBeLessThanOrEqual(SESSION.cardsPerSession);
	});
});

/**
 * Light or dark, chosen in the app. Without a choice the app follows the system setting.
 * The choice is kept in localStorage (not IndexedDB) so an inline script in app.html can set
 * `data-theme` on <html> before the first paint.
 */
export type ThemeMode = 'light' | 'dark';

export const THEME_KEY = 'incipit-theme';

export const theme = $state<{ mode: ThemeMode }>({ mode: 'light' });

const isMode = (value: unknown): value is ThemeMode => value === 'light' || value === 'dark';

/** Read what is shown now. Call on mount: the server render does not know. */
export function initTheme() {
	const set = document.documentElement.dataset.theme;
	theme.mode = isMode(set)
		? set
		: matchMedia('(prefers-color-scheme: dark)').matches
			? 'dark'
			: 'light';
}

export function toggleTheme() {
	theme.mode = theme.mode === 'dark' ? 'light' : 'dark';
	document.documentElement.dataset.theme = theme.mode;
	try {
		localStorage.setItem(THEME_KEY, theme.mode);
	} catch {
		// Private mode: the choice lasts for this visit only.
	}
}

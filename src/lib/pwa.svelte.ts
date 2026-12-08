/**
 * Service-worker registration state. Uses the "prompt" update flow so a new
 * version never reloads the page in the middle of a listening session.
 */
export const pwa = $state({ needRefresh: false, offlineReady: false });

let updateSW: ((reload?: boolean) => Promise<void>) | undefined;

export async function registerServiceWorker(): Promise<void> {
	if (!('serviceWorker' in navigator)) return;
	const { registerSW } = await import('virtual:pwa-register');
	updateSW = registerSW({
		immediate: true,
		onNeedRefresh() {
			pwa.needRefresh = true;
		},
		onOfflineReady() {
			pwa.offlineReady = true;
		},
		onRegisterError(error: unknown) {
			console.error('Service worker registration failed', error);
		}
	});
}

export async function applyUpdate(): Promise<void> {
	await updateSW?.(true);
}

export function dismissOfflineReady(): void {
	pwa.offlineReady = false;
}

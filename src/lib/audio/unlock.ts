/**
 * Mobile audio rules (brief section 7): the AudioContext starts only from a user tap and is
 * resumed when the page becomes visible again. On iOS, Web Audio follows the ringer switch by
 * default; asking for the "playback" audio session (Audio Session API, Safari only) makes it
 * behave like media playback. Other browsers do not have the API, so this is a no-op there.
 */

interface AudioSessionNavigator {
	audioSession?: { type: string };
}

/** Ask the browser to treat our audio as media playback (iOS ringer switch). */
export function requestPlaybackSession(): boolean {
	const nav = navigator as Navigator & AudioSessionNavigator;
	if (!nav.audioSession) return false;
	try {
		nav.audioSession.type = 'playback';
		return true;
	} catch {
		return false;
	}
}

/** iPhone, iPod, or iPad (which reports itself as a Mac with touch). */
export function isIOS(): boolean {
	if (typeof navigator === 'undefined') return false;
	return (
		/iP(hone|od|ad)/.test(navigator.userAgent) ||
		(navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1)
	);
}

const IOS_TIP_KEY = 'incipit.iosSoundTipSeen';

/** The one-time "No sound? Turn off silent mode." tip. Moves to settings storage in M4. */
export function shouldShowIOSTip(): boolean {
	try {
		return isIOS() && localStorage.getItem(IOS_TIP_KEY) !== '1';
	} catch {
		return false;
	}
}

export function markIOSTipSeen(): void {
	try {
		localStorage.setItem(IOS_TIP_KEY, '1');
	} catch {
		// Private mode: the tip may show again next time, which is harmless.
	}
}

/**
 * Streak (brief section 8): consecutive days with at least one completed session. A missed day
 * resets it, nothing more. Days are local calendar dates, "YYYY-MM-DD".
 */

export function dayKey(time: number): string {
	const d = new Date(time);
	const mm = String(d.getMonth() + 1).padStart(2, '0');
	const dd = String(d.getDate()).padStart(2, '0');
	return `${d.getFullYear()}-${mm}-${dd}`;
}

function previousDay(key: string): string {
	const [y, m, d] = key.split('-').map(Number);
	// Noon avoids daylight-saving edges.
	return dayKey(new Date(y, m - 1, d - 1, 12).getTime());
}

/**
 * The current streak. It still counts if today has no session yet but yesterday did, so the
 * number does not drop to 0 in the morning before the first session.
 */
export function streak(days: Iterable<string>, now: number): number {
	const set = new Set(days);
	let day = dayKey(now);
	if (!set.has(day)) day = previousDay(day);
	let count = 0;
	while (set.has(day)) {
		count++;
		day = previousDay(day);
	}
	return count;
}

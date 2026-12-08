import { en, type MessageKey } from './en.ts';

export type { MessageKey };
export type Messages = Record<MessageKey, string>;

/** Only English ships (section 2). Adding a locale means adding a file of the same shape. */
const messages: Messages = en;

export const locale = 'en';

/**
 * Look up a UI string and fill {placeholders}.
 * Unknown placeholders are left in place so a missing value is visible, not silent.
 */
export function t(key: MessageKey, params?: Record<string, string | number>): string {
	const template = messages[key];
	if (!params) return template;
	return template.replace(/\{(\w+)\}/g, (match, name: string) =>
		name in params ? String(params[name]) : match
	);
}

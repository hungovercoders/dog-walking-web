import type { Client, Walk } from '$lib/api';
import { formatDay, formatDuration, formatTime, localDayKey, shiftDay } from '$lib/api';
import { dialable } from './clients';
import type { WalkParty } from './roster';

export interface WalkUpdate {
	client: Client;
	text: string;
	/** The report names someone else's dog or another client, so it was left out. */
	reportLeftOut: boolean;
}

interface Context {
	locale: string;
	tz: string;
	/** The walker's local day, YYYY-MM-DD. */
	today: string;
}

function whenWords(iso: string, { locale, tz, today }: Context): string {
	const day = localDayKey(iso, tz);
	if (day === today) return 'today';
	if (day === shiftDay(today, -1)) return 'yesterday';
	return `on ${formatDay(day, locale)}`;
}

/** Whether `text` has any of `names` as whole words, whatever the case. */
function mentions(text: string, names: string[]): boolean {
	return names.some((name) => {
		const escaped = name.trim().replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
		return escaped !== '' && new RegExp(`(?<![\\p{L}\\p{N}])${escaped}(?![\\p{L}\\p{N}])`, 'iu').test(text);
	});
}

/**
 * One message per client about a completed walk: "Biscuit had a 45 min walk
 * today, 09:02 to 09:47. Found a stick." Only that client's dogs are named, and
 * a report that names anyone else on the walk is left for the walker to
 * reword. Booking notes are never used: they can hold access details. A walk
 * completed without being started has no real times, so its booked length is given.
 */
export function walkUpdates(walk: Walk, party: WalkParty, context: Context): WalkUpdate[] {
	const { locale, tz } = context;
	const report = walk.completion_notes?.trim();
	const started = walk.started_at;
	const completed = walk.completed_at;
	const actual = started && completed ? Math.round((Date.parse(completed) - Date.parse(started)) / 60_000) : 0;

	return party.clients.map(({ client, dogs }) => {
		const names = new Intl.ListFormat(locale).format(dogs.map((d) => d.name));
		const when = whenWords(started ?? walk.scheduled_at, context);
		const times = actual > 0 ? `, ${formatTime(started!, locale, tz)} to ${formatTime(completed!, locale, tz)}` : '';
		const sentence = `${names} had a ${formatDuration(actual > 0 ? actual : walk.duration_minutes)} walk ${when}${times}.`;

		const own = new Set([client.name, ...dogs.map((d) => d.name)].map((n) => n.toLocaleLowerCase()));
		const others = party.clients
			.filter((g) => g.client.client_id !== client.client_id)
			.flatMap((g) => [g.client.name, ...g.client.name.split(/\s+/).filter((w) => w.length > 2), ...g.dogs.map((d) => d.name)])
			.filter((n) => !own.has(n.toLocaleLowerCase()));
		const reportLeftOut = Boolean(report && mentions(report, others));
		return { client, reportLeftOut, text: report && !reportLeftOut ? `${sentence} ${report}` : sentence };
	});
}

/** An sms: link with the text filled in. "?&body=" is read by both iOS and Android. */
export function smsLink(phone: string, text: string): string {
	return `sms:${dialable(phone)}?&body=${encodeURIComponent(text)}`;
}

export function mailtoLink(email: string, subject: string, text: string): string {
	const to = encodeURIComponent(email.trim()).replace('%40', '@');
	return `mailto:${to}?subject=${encodeURIComponent(subject)}&body=${encodeURIComponent(text)}`;
}

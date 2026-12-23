import type { Walk } from '$lib/api';
import { formatDateTime, formatTime, localDayKey } from '$lib/api';
import { isOpen } from './walk';
import type { Roster } from './roster';

/** A booking to compare with the walks already there. `walk_id` is set when it
 * is an existing walk being moved, so that it never clashes with itself. */
export interface Booking {
	scheduled_at: string;
	duration_minutes: number;
	dog_ids: readonly string[];
	walk_id?: string;
}

export interface Clash {
	walk: Walk;
	/** Dogs that would have to be on both walks at once. */
	sharedDogIds: string[];
}

const MINUTE = 60_000;
const DAY = 24 * 60 * MINUTE;

const span = (w: Pick<Walk, 'scheduled_at' | 'duration_minutes'>) => {
	const start = Date.parse(w.scheduled_at);
	return { start, end: start + w.duration_minutes * MINUTE };
};

/** The open walks a booking overlaps, earliest first. Two walks overlap when
 * each starts before the other ends, so back-to-back walks do not. */
export function findClashes(booking: Booking, walks: readonly Walk[]): Clash[] {
	const wanted = span(booking);
	return walks
		.filter((w) => {
			if (w.walk_id === booking.walk_id || !isOpen(w.status)) return false;
			const { start, end } = span(w);
			return start < wanted.end && wanted.start < end;
		})
		.sort((a, b) => Date.parse(a.scheduled_at) - Date.parse(b.scheduled_at))
		.map((walk) => ({ walk, sharedDogIds: walk.dog_ids.filter((id) => booking.dog_ids.includes(id)) }));
}

/** The walks to fetch for `findClashes`: any that start before the booking
 * ends, going back a day to catch a long walk already under way. */
export function clashWindow(booking: Pick<Booking, 'scheduled_at' | 'duration_minutes'>): { from: string; to: string } {
	const { start, end } = span(booking);
	return { from: new Date(start - DAY).toISOString(), to: new Date(end).toISOString() };
}

const list = (names: string[], locale: string) => new Intl.ListFormat(locale).format(names);

/** "Overlaps your 09:00 walk with Biscuit.", and more firmly when a dog would
 * be on both walks. The day is named when it is not the booking's own. */
export function clashMessage(
	clashes: readonly Clash[],
	booking: Pick<Booking, 'scheduled_at'>,
	roster: Roster,
	locale: string,
	tz: string
): string {
	const nameOf = (id: string) => roster.dogs[id]?.name ?? 'a removed dog';
	const day = localDayKey(booking.scheduled_at, tz);
	return clashes
		.map(({ walk, sharedDogIds }) => {
			const format = localDayKey(walk.scheduled_at, tz) === day ? formatTime : formatDateTime;
			const theWalk = `your ${format(walk.scheduled_at, locale, tz)} walk with ${list(walk.dog_ids.map(nameOf), locale)}`;
			if (sharedDogIds.length === 0) return `Overlaps ${theWalk}.`;
			const already = `${list(sharedDogIds.map(nameOf), locale)} ${sharedDogIds.length === 1 ? 'is' : 'are'} already booked at that time`;
			return `${already}: this overlaps ${theWalk}.`;
		})
		.join(' ');
}

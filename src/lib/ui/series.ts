import { shiftDay, WEEKDAYS, type Series, type Weekday } from '$lib/api';

const list = (items: string[], locale: string) => new Intl.ListFormat(locale).format(items);

/** 1 January 2024 was a Monday. */
const dayName = (day: Weekday, locale: string, width: 'long' | 'short') =>
	new Intl.DateTimeFormat(locale, { weekday: width, timeZone: 'UTC' }).format(Date.UTC(2024, 0, 1 + WEEKDAYS.indexOf(day)));

export function weekdayLabel(day: Weekday, locale: string): string {
	return dayName(day, locale, 'short');
}

/** "Monday and Wednesday", "Monday to Friday", "Every day". */
export function weekdaysLine(days: readonly Weekday[], locale: string): string {
	if (days.length === 7) return 'Every day';
	const at = days.map((day) => WEEKDAYS.indexOf(day)).sort((a, b) => a - b);
	const names = at.map((i) => dayName(WEEKDAYS[i], locale, 'long'));
	const inARow = at.length > 2 && at.every((i, n) => i === at[0] + n);
	return inARow ? `${names[0]} to ${names.at(-1)}` : list(names, locale);
}

/** The weekday of a YYYY-MM-DD day. */
export function weekdayOf(day: string): Weekday {
	return WEEKDAYS[(new Date(`${day}T00:00:00Z`).getUTCDay() + 6) % 7];
}

/** The first day from `day` on that is one of `weekdays`. */
export function firstDay(day: string, weekdays: readonly Weekday[]): string {
	let date = day;
	for (let n = 0; n < 7 && !weekdays.includes(weekdayOf(date)); n++) date = shiftDay(date, 1);
	return date;
}

/** The last day of a series is behind us. */
export function hasEnded(series: Pick<Series, 'end_date'>, today: string): boolean {
	return series.end_date !== undefined && series.end_date < today;
}

export const WEEKS_AHEAD = 8;

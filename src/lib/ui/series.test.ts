import { describe, expect, it } from 'vitest';
import { firstDay, hasEnded, weekdayLabel, weekdaysLine } from './series';

describe('weekdaysLine', () => {
	it('names the days in the order of the week', () => {
		expect(weekdaysLine(['wednesday', 'monday'], 'en-GB')).toBe('Monday and Wednesday');
		expect(weekdaysLine(['friday'], 'en-GB')).toBe('Friday');
	});
	it('shortens a run of days, and all of them', () => {
		expect(weekdaysLine(['monday', 'tuesday', 'wednesday', 'thursday', 'friday'], 'en-GB')).toBe('Monday to Friday');
		expect(weekdaysLine(['monday', 'tuesday', 'thursday'], 'en-GB')).toBe('Monday, Tuesday and Thursday');
		expect(weekdaysLine(['monday', 'tuesday', 'wednesday', 'thursday', 'friday', 'saturday', 'sunday'], 'en-GB')).toBe('Every day');
	});
	it('has a short label for each', () => {
		expect(weekdayLabel('sunday', 'en-GB')).toBe('Sun');
	});
});

describe('firstDay', () => {
	it('is the day itself, or the next that is one of the weekdays', () => {
		expect(firstDay('2026-12-23', ['wednesday'])).toBe('2026-12-23');
		expect(firstDay('2026-12-23', ['monday', 'tuesday'])).toBe('2026-12-28');
	});
});

describe('hasEnded', () => {
	it('is after the last day, not on it', () => {
		expect(hasEnded({ end_date: '2026-12-23' }, '2026-12-23')).toBe(false);
		expect(hasEnded({ end_date: '2026-12-22' }, '2026-12-23')).toBe(true);
		expect(hasEnded({}, '2026-12-23')).toBe(false);
	});
});

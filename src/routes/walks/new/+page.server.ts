import { fail, redirect } from '@sveltejs/kit';
import { actionFail, api, loadError, str } from '$lib/server/api';
import { overlapWarning } from '$lib/server/overlap';
import { loadRoster } from '$lib/server/roster';
import { parseDayKey, readTimeZone, WEEKDAYS, zonedLocalToIso } from '$lib/api';
import { chosenDuration, defaultStart, fieldOf, sameTimeNextWeek } from '$lib/ui/schedule';
import { firstDay, weekdayOf } from '$lib/ui/series';
import { isProblem } from '$lib/api';
import type { Actions, PageServerLoad } from './$types';

export const load: PageServerLoad = async (event) => {
	const { clients, walks } = await api(event);
	const tz = readTimeZone(event.cookies);
	const day = parseDayKey(event.url.searchParams.get('day'));
	const fromId = event.url.searchParams.get('from');

	const [roster, source] = await Promise.all([
		loadRoster(clients),
		fromId ? walks.GET('/walks/{walk_id}', { params: { path: { walk_id: fromId } } }) : Promise.resolve(null)
	]);
	if (source && (source.error || !source.data)) loadError(source.response.status, source.error);
	const again = source?.data;

	const bookable = new Set(roster.dogs.filter((d) => !d.archived_at).map((d) => d.dog_id));

	// "Book again" copies dogs, length and notes to the same time next week.
	return {
		...roster,
		bookingAgain: Boolean(again),
		initial: {
			repeat: event.url.searchParams.has('repeat'),
			scheduled_at: again ? sameTimeNextWeek(again.scheduled_at, tz) : defaultStart(Date.now(), tz, day),
			duration_minutes: String(again?.duration_minutes ?? 45),
			dog_ids: (again?.dog_ids ?? event.url.searchParams.getAll('dog_id')).filter((id) => bookable.has(id)),
			notes: again?.notes ?? ''
		}
	};
};

export const actions: Actions = {
	default: async (event) => {
		const data = await event.request.formData();
		const scheduledLocal = str(data, 'scheduled_at') ?? '';
		const durationChoice = str(data, 'duration_choice');
		const duration = chosenDuration(durationChoice, str(data, 'duration_minutes'));
		const dog_ids = data.getAll('dog_ids').map(String).filter(Boolean);
		const notes = str(data, 'notes');
		const values = {
			scheduled_at: scheduledLocal,
			duration_minutes: Number.isNaN(duration) ? (str(data, 'duration_minutes') ?? '') : String(duration),
			dog_ids,
			notes,
			repeat: data.has('repeat'),
			weekdays: data.getAll('weekdays').map(String),
			end_date: str(data, 'end_date')
		};
		const invalid = (field: string, message: string) =>
			actionFail(400, { error_code: 'invalid_walk', message }, { ...values, field });

		const tz = readTimeZone(event.cookies);
		let scheduled_at = zonedLocalToIso(scheduledLocal, tz);
		if (!scheduled_at) return invalid('scheduled_at', 'Pick a date and time.');
		if (!Number.isInteger(duration) || duration < 1) return invalid('duration_minutes', 'Enter the walk length in whole minutes.');
		if (dog_ids.length === 0) return invalid('dog_ids', 'Pick at least one dog.');

		const start_date = scheduledLocal.slice(0, 10);
		const start_time = scheduledLocal.slice(11, 16);
		const picked = WEEKDAYS.filter((day) => values.weekdays.includes(day));
		const weekdays = picked.length > 0 ? picked : [weekdayOf(start_date)];
		if (values.repeat) {
			const first = firstDay(start_date, weekdays);
			if (values.end_date && values.end_date < first) return invalid('end_date', 'There is no walk before that date. Pick a later one.');
			// The warning below is about the first walk of the series.
			scheduled_at = zonedLocalToIso(`${first}T${start_time}`, tz) ?? scheduled_at;
		}

		const apis = await api(event);
		const { walks } = apis;
		const overlap = await overlapWarning(event, apis, { scheduled_at, duration_minutes: duration, dog_ids }, str(data, 'accept_overlap'));
		if (overlap) return fail(409, { overlap, values });
		if (values.repeat) {
			const res = await walks.POST('/series', {
				body: { weekdays, start_time, time_zone: tz, duration_minutes: duration, dog_ids, notes, start_date, end_date: values.end_date }
			});
			if (res.error || !res.data) return actionFail(res.response.status, res.error, values);
			redirect(303, `/series/${res.data.series_id}`);
		}
		const res = await walks.POST('/walks', { body: { scheduled_at, duration_minutes: duration, dog_ids, notes } });
		if (res.error || !res.data) {
			const field = isProblem(res.error) ? fieldOf(res.error.message) : undefined;
			return actionFail(res.response.status, res.error, { ...values, field: field ?? (res.response.status === 400 ? 'dog_ids' : undefined) });
		}
		redirect(303, `/walks/${res.data.walk_id}`);
	}
};


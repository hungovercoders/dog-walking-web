import { CANCELLATION_REASONS, parseDayKey, readTimeZone, todayKey, WEEKDAYS, type CancellationReason } from '$lib/api';
import { actionFail, api, loadError, patchField, str } from '$lib/server/api';
import { loadRoster } from '$lib/server/roster';
import type { Actions, PageServerLoad } from './$types';

/** How many of the walks to come are listed. */
const SHOWN = 5;

export const load: PageServerLoad = async (event) => {
	const { walks, clients } = await api(event);
	const [seriesRes, walksRes, roster] = await Promise.all([
		walks.GET('/series/{series_id}', { params: { path: { series_id: event.params.series_id } } }),
		walks.GET('/walks', { params: { query: { scheduled_from: new Date().toISOString(), status: 'scheduled' } } }),
		loadRoster(clients)
	]);
	if (seriesRes.error || !seriesRes.data) loadError(seriesRes.response.status, seriesRes.error);
	if (walksRes.error || !walksRes.data) loadError(walksRes.response.status, walksRes.error);
	const today = todayKey(readTimeZone(event.cookies));
	const asked = parseDayKey(event.url.searchParams.get('from'));
	const start = seriesRes.data.start_date;
	const earliest = start > today ? start : today;
	return {
		series: seriesRes.data,
		upcoming: walksRes.data.walks.filter((w) => w.series_id === event.params.series_id).slice(0, SHOWN),
		/** The day the forms start at: the walk that led here, else the first there can be. */
		from: asked && asked > earliest ? asked : earliest,
		...roster
	};
};

const invalid = (form: string, message: string, values: Record<string, unknown> = {}) =>
	actionFail(400, { error_code: 'invalid_series', message }, { ...values, form });

function reasonIn(data: FormData): CancellationReason | undefined {
	return CANCELLATION_REASONS.find((r) => r.value === data.get('reason'))?.value;
}

export const actions: Actions = {
	update: async (event) => {
		const data = await event.request.formData();
		const values = {
			from: str(data, 'from'),
			weekdays: data.getAll('weekdays').map(String),
			start_time: str(data, 'start_time'),
			duration_minutes: str(data, 'duration_minutes'),
			dog_ids: data.getAll('dog_ids').map(String),
			notes: patchField(data, 'notes'),
			end_date: patchField(data, 'end_date')
		};
		const { from, start_time, dog_ids } = values;
		const weekdays = WEEKDAYS.filter((day) => values.weekdays.includes(day));
		const duration = Number(values.duration_minutes);
		if (!from) return invalid('update', 'Pick the first day to change.', values);
		if (weekdays.length === 0) return invalid('update', 'Pick at least one day of the week.', values);
		if (!start_time) return invalid('update', 'Pick a time.', values);
		if (!Number.isInteger(duration) || duration < 1) return invalid('update', 'Enter the walk length in whole minutes.', values);
		if (dog_ids.length === 0) return invalid('update', 'Pick at least one dog.', values);

		const { walks } = await api(event);
		const path = { series_id: event.params.series_id };
		const current = await walks.GET('/series/{series_id}', { params: { path } });
		if (current.error || !current.data) return actionFail(current.response.status, current.error, { ...values, form: 'update' });
		const was = current.data;
		// Only what was changed here, so that a walk between two earlier changes
		// is not given values it never had.
		const same = (a: readonly string[], b: readonly string[]) => a.length === b.length && a.every((x) => b.includes(x));
		const res = await walks.PATCH('/series/{series_id}', {
			params: { path },
			body: {
				from,
				weekdays: same(weekdays, was.weekdays) ? undefined : weekdays,
				start_time: start_time.slice(0, 5) === was.start_time ? undefined : start_time.slice(0, 5),
				duration_minutes: duration === was.duration_minutes ? undefined : duration,
				dog_ids: same(dog_ids, was.dog_ids) ? undefined : dog_ids,
				notes: values.notes === (was.notes ?? '') ? undefined : values.notes,
				end_date: values.end_date === (was.end_date ?? '') ? undefined : values.end_date,
				reason: 'client_request'
			}
		});
		if (res.error || !res.data) return actionFail(res.response.status, res.error, { ...values, form: 'update' });
		return { updated: true };
	},
	pause: async (event) => {
		const data = await event.request.formData();
		const values = { from: str(data, 'from'), to: str(data, 'to') };
		const reason = reasonIn(data);
		if (!values.from || !values.to) return invalid('pause', 'Pick the first and the last day without walks.', values);
		if (values.to < values.from) return invalid('pause', 'The last day must not be before the first.', values);
		if (!reason) return invalid('pause', 'Pick a reason.', values);
		const { walks } = await api(event);
		const res = await walks.POST('/series/{series_id}/pause', {
			params: { path: { series_id: event.params.series_id } },
			body: { from: values.from, to: values.to, reason }
		});
		if (res.error || !res.data) return actionFail(res.response.status, res.error, { ...values, form: 'pause' });
		return { paused: true };
	},
	resume: async (event) => {
		const from = str(await event.request.formData(), 'from');
		if (!from) return invalid('resume', 'Pick a day.');
		const { walks } = await api(event);
		const res = await walks.POST('/series/{series_id}/resume', { params: { path: { series_id: event.params.series_id } }, body: { from } });
		if (res.error || !res.data) return actionFail(res.response.status, res.error, { form: 'resume' });
		return { resumed: true };
	},
	end: async (event) => {
		const data = await event.request.formData();
		const values = { from: str(data, 'from') };
		const reason = reasonIn(data);
		if (!values.from) return invalid('end', 'Pick the first day to cancel.', values);
		if (!reason) return invalid('end', 'Pick a reason.', values);
		const { walks } = await api(event);
		const res = await walks.POST('/series/{series_id}/end', {
			params: { path: { series_id: event.params.series_id } },
			body: { from: values.from, reason }
		});
		if (res.error || !res.data) return actionFail(res.response.status, res.error, { ...values, form: 'end' });
		return { ended: true };
	}
};

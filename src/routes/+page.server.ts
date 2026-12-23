import { api, loadError } from '$lib/server/api';
import { loadRoster } from '$lib/server/roster';
import { dayWindow, readTimeZone, todayKey } from '$lib/api';
import type { PageServerLoad } from './$types';

export const load: PageServerLoad = async (event) => {
	const { walks, clients } = await api(event);
	const tz = readTimeZone(event.cookies);
	const today = todayKey(tz);
	// Today and the six days after it, in every status: today needs its
	// completed and cancelled walks for the summary, the rest are filtered.
	const { from, to } = dayWindow(today, 7, tz);
	// Walks from any earlier day that were never completed or cancelled. The API
	// filters on one status at a time, so each open status is its own call.
	const openBeforeToday = (status: 'scheduled' | 'in_progress') =>
		walks.GET('/walks', { params: { query: { scheduled_to: from, status } } });
	const [walksRes, scheduledRes, inProgressRes, roster] = await Promise.all([
		walks.GET('/walks', { params: { query: { scheduled_from: from, scheduled_to: to } } }),
		openBeforeToday('scheduled'),
		openBeforeToday('in_progress'),
		loadRoster(clients)
	]);
	if (walksRes.error || !walksRes.data) loadError(walksRes.response.status, walksRes.error);
	if (scheduledRes.error || !scheduledRes.data) loadError(scheduledRes.response.status, scheduledRes.error);
	if (inProgressRes.error || !inProgressRes.data) loadError(inProgressRes.response.status, inProgressRes.error);
	return {
		/** When this was read, for the notice shown on a copy opened offline. */
		serverNow: Date.now(),
		walks: walksRes.data.walks,
		overdue: [...scheduledRes.data.walks, ...inProgressRes.data.walks],
		...roster
	};
};

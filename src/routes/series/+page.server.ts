import { api, loadError } from '$lib/server/api';
import { loadRoster } from '$lib/server/roster';
import type { PageServerLoad } from './$types';

export const load: PageServerLoad = async (event) => {
	const { walks, clients } = await api(event);
	const [seriesRes, roster] = await Promise.all([walks.GET('/series'), loadRoster(clients)]);
	if (seriesRes.error || !seriesRes.data) loadError(seriesRes.response.status, seriesRes.error);
	return { series: seriesRes.data.series, ...roster };
};

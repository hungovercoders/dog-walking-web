import type { ClientsApi, WalksApi } from '$lib/api';
import { loadError } from './api';
import { loadRoster } from './roster';

const PAGE = 100;

/** Everything held for the walker, as the APIs return it. */
export async function everything(clients: ClientsApi, walks: WalksApi) {
	const roster = await loadRoster(clients);
	const all = [];
	let cursor: string | undefined;
	do {
		const res = await walks.GET('/walks', { params: { query: { limit: PAGE, cursor } } });
		if (res.error || !res.data) loadError(res.response.status, res.error);
		all.push(...res.data.walks);
		cursor = res.data.next_cursor;
	} while (cursor);
	const series = await walks.GET('/series', { params: { query: { include_ended: true } } });
	if (series.error || !series.data) loadError(series.response.status, series.error);
	return { exported_at: new Date().toISOString(), clients: roster.clients, dogs: roster.dogs, series: series.data.series, walks: all };
}

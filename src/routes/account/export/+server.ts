import { readTimeZone, todayKey } from '$lib/api';
import { api } from '$lib/server/api';
import { everything } from '$lib/server/export';
import type { RequestHandler } from './$types';

/** A copy of everything, as a file to keep. */
export const GET: RequestHandler = async (event) => {
	const { clients, walks } = await api(event);
	const copy = await everything(clients, walks);
	return new Response(JSON.stringify(copy, null, 2), {
		headers: {
			'content-type': 'application/json; charset=utf-8',
			'content-disposition': `attachment; filename="dog-walking-${todayKey(readTimeZone(event.cookies))}.json"`,
			'cache-control': 'no-store'
		}
	});
};

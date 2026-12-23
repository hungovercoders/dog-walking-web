import type { RequestEvent } from '@sveltejs/kit';
import { readTimeZone, resolveLocale, type ClientsApi, type WalksApi } from '$lib/api';
import { clashMessage, clashWindow, findClashes, type Booking } from '$lib/ui/overlap';
import { buildRoster } from '$lib/ui/roster';
import { loadRoster } from './roster';

export interface OverlapWarning {
	message: string;
	/** The clashing walks, sent back by "Schedule anyway". */
	walkIds: string;
}

/**
 * The warning to show before booking over other open walks, or null to go
 * ahead. "Schedule anyway" sends back the walks the walker was warned about,
 * so changing the time to hit a different walk warns again. This is advice, so
 * a failed lookup does not stop the booking.
 */
export async function overlapWarning(
	event: RequestEvent,
	{ clients, walks }: { clients: ClientsApi; walks: WalksApi },
	booking: Booking,
	accepted: string | undefined
): Promise<OverlapWarning | null> {
	const { from, to } = clashWindow(booking);
	const res = await walks.GET('/walks', { params: { query: { scheduled_from: from, scheduled_to: to } } });
	if (!res.data) return null;
	const clashes = findClashes(booking, res.data.walks);
	const known = new Set((accepted ?? '').split(','));
	if (clashes.every((c) => known.has(c.walk.walk_id))) return null;
	const roster = await loadRoster(clients);
	return {
		message: clashMessage(
			clashes,
			booking,
			buildRoster(roster.dogs, roster.clients),
			resolveLocale(event.request.headers.get('accept-language')),
			readTimeZone(event.cookies)
		),
		walkIds: clashes.map((c) => c.walk.walk_id).join(',')
	};
}

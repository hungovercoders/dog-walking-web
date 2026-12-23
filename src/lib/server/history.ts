import type { Walk, WalksApi } from '$lib/api';
import { loadError } from './api';

const FIRST = 5;
const STEP = 10;
/** The most the API returns at once. */
const MOST = 100;

export interface History {
	/** The walk going on now, else the next one booked. */
	next: Walk | null;
	/** Walks whose time has come, latest first. */
	recent: Walk[];
	/** How many to ask for to see more, or null when there are no more to show. */
	showMore: number | null;
}

/** The walks of one client or one dog. `?walks=15` shows more of them, so
 * that "Show more" is an ordinary link. */
export async function loadHistory(walks: WalksApi, who: { client_id: string } | { dog_id: string }, url: URL): Promise<History> {
	const asked = Number(url.searchParams.get('walks'));
	const limit = Number.isInteger(asked) && asked > 0 ? Math.min(asked, MOST) : FIRST;
	const now = new Date().toISOString();
	const [current, upcoming, past] = await Promise.all([
		walks.GET('/walks', { params: { query: { ...who, status: 'in_progress', order: 'latest_first', limit: 1 } } }),
		walks.GET('/walks', { params: { query: { ...who, status: 'scheduled', scheduled_from: now, limit: 1 } } }),
		walks.GET('/walks', { params: { query: { ...who, scheduled_to: now, order: 'latest_first', limit } } })
	]);
	for (const res of [current, upcoming, past]) if (res.error || !res.data) loadError(res.response.status, res.error);
	const next = current.data!.walks[0] ?? upcoming.data!.walks[0] ?? null;
	return {
		next,
		recent: past.data!.walks.filter((w) => w.walk_id !== next?.walk_id),
		showMore: past.data!.next_cursor && limit < MOST ? Math.min(limit + STEP, MOST) : null
	};
}

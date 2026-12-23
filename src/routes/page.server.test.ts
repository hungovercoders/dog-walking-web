import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { Walk } from '$lib/api';

interface Query {
	scheduled_from?: string;
	scheduled_to?: string;
	status?: Walk['status'];
}

const stored = vi.hoisted(() => ({ walks: [] as Walk[] }));

// The API's documented filters: from is inclusive, to is exclusive.
vi.mock('$lib/server/api', () => ({
	api: async () => ({
		clients: {},
		walks: {
			GET: async (_path: string, { params }: { params: { query: Query } }) => {
				const { scheduled_from, scheduled_to, status } = params.query;
				const walks = stored.walks.filter(
					(w) =>
						(!scheduled_from || Date.parse(w.scheduled_at) >= Date.parse(scheduled_from)) &&
						(!scheduled_to || Date.parse(w.scheduled_at) < Date.parse(scheduled_to)) &&
						(!status || w.status === status)
				);
				return { data: { walks }, response: { status: 200 } };
			}
		}
	}),
	loadError: (status: number) => {
		throw new Error(`load failed: ${status}`);
	}
}));
vi.mock('$lib/server/roster', () => ({ loadRoster: async () => ({ dogs: [], clients: [] }) }));

const { load } = await import('./+page.server');

const walk = (walk_id: string, scheduled_at: string, status: Walk['status']): Walk => ({
	walk_id,
	scheduled_at,
	duration_minutes: 60,
	dog_ids: ['d-rex'],
	status,
	created_at: '2026-07-01T09:00:00Z'
});

async function loadAt(now: string) {
	vi.setSystemTime(new Date(now));
	const event = { cookies: { get: () => 'Europe/London' } } as unknown as Parameters<typeof load>[0];
	const data = (await load(event)) as { walks: Walk[]; overdue: Walk[] };
	return { today: data.walks.map((w) => w.walk_id), overdue: data.overdue.map((w) => w.walk_id) };
}

describe('Today load, in Europe/London', () => {
	beforeEach(() => vi.useFakeTimers());
	afterEach(() => vi.useRealTimers());

	it('keeps a walk that crosses local midnight, moving it from today to overdue', async () => {
		// 23:30 BST on 6 July is 22:30 UTC; London's midnight is 23:00 UTC.
		stored.walks = [walk('late', '2026-07-06T22:30:00Z', 'in_progress')];
		expect(await loadAt('2026-07-06T22:59:00Z')).toEqual({ today: ['late'], overdue: [] });
		expect(await loadAt('2026-07-06T23:01:00Z')).toEqual({ today: [], overdue: ['late'] });
	});

	it('finds open walks from any earlier day, and leaves finished ones out', async () => {
		stored.walks = [
			walk('old', '2026-06-01T08:00:00Z', 'scheduled'),
			walk('done', '2026-07-05T08:00:00Z', 'completed'),
			walk('off', '2026-07-05T09:00:00Z', 'cancelled'),
			// 00:00 BST on 6 July exactly: today, not overdue.
			walk('midnight', '2026-07-05T23:00:00Z', 'scheduled')
		];
		expect(await loadAt('2026-07-06T09:00:00Z')).toEqual({ today: ['midnight'], overdue: ['old'] });
	});
});

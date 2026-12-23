import { describe, expect, it, vi } from 'vitest';
import type { ClientsApi, WalksApi } from '$lib/api';
import { everything } from './export';

const response = { status: 200 } as Response;

describe('everything', () => {
	it('takes archived records and every page of walks', async () => {
		const get = vi.fn(async (path: string) => ({ response, data: path === '/dogs' ? { dogs: ['dog'] } : { clients: ['client'] } }));
		const pages = [{ walks: [1, 2], next_cursor: 'more' }, { walks: [3] }];
		const getWalks = vi.fn(async (path: string, _options: unknown) => ({ response, data: path === '/series' ? { series: ['weekly'] } : pages.shift() }));
		const copy = await everything({ GET: get } as unknown as ClientsApi, { GET: getWalks } as unknown as WalksApi);
		expect(copy).toMatchObject({ clients: ['client'], dogs: ['dog'], series: ['weekly'], walks: [1, 2, 3] });
		expect(get).toHaveBeenCalledWith('/clients', { params: { query: { include_archived: true } } });
		expect(getWalks.mock.calls[1]![1]).toEqual({ params: { query: { limit: 100, cursor: 'more' } } });
	});

	it('fails rather than leave some out', async () => {
		const down = { GET: async () => ({ response: { status: 503 }, error: {} }) };
		await expect(everything(down as unknown as ClientsApi, down as unknown as WalksApi)).rejects.toMatchObject({ status: 503 });
	});
});

import { beforeEach, describe, expect, it, vi } from 'vitest';
import type { KeepToday } from './messages';
import { SAVED, SavedToday, dataPath, localDay } from './saved';

/** Enough of CacheStorage for one cache of responses by path. */
function fakeCaches() {
	const all = new Map<string, Map<string, Response>>();
	const storage = {
		has: async (name: string) => all.has(name),
		delete: async (name: string) => all.delete(name),
		open: async (name: string) => {
			const cache = all.get(name) ?? all.set(name, new Map()).get(name)!;
			return {
				match: async (path: string) => cache.get(path)?.clone(),
				put: async (path: string, response: Response) => void cache.set(path, response)
			};
		}
	};
	return { storage: storage as unknown as CacheStorage, paths: () => [...(all.get(SAVED)?.keys() ?? [])] };
}

const today = (over: Partial<KeepToday> = {}): KeepToday => ({
	type: 'keep-today',
	walker: 'anna',
	day: '2026-12-23',
	paths: ['/', '/walks/w1'],
	content: 'v1',
	...over
});

describe('SavedToday', () => {
	let caches: ReturnType<typeof fakeCaches>;
	let day: string;
	const fetched = vi.fn(async (path: string) => new Response(`page ${path}`));
	let saved: SavedToday;
	const text = async (path: string) => (await saved.read(path))?.text();

	beforeEach(() => {
		caches = fakeCaches();
		day = '2026-12-23';
		fetched.mockClear();
		saved = new SavedToday(caches.storage, fetched, () => day);
	});

	it('keeps each page and the data behind it', async () => {
		await saved.keep(today());
		expect(await text('/')).toBe('page /');
		expect(await text(dataPath('/'))).toBe('page /__data.json');
		expect(await text('/walks/w1/__data.json')).toBe('page /walks/w1/__data.json');
		expect(await text('/clients')).toBeUndefined();
	});

	it('fetches again only when something changed, and drops walks no longer shown', async () => {
		await saved.keep(today());
		await saved.keep(today());
		expect(fetched).toHaveBeenCalledTimes(4);
		await saved.keep(today({ paths: ['/'], content: 'v2' }));
		expect(await text('/walks/w1')).toBeUndefined();
	});

	it('deletes the copy once the day is over', async () => {
		await saved.keep(today());
		day = '2026-12-24';
		expect(await text('/')).toBeUndefined();
		expect(caches.paths()).toEqual([]);
	});

	it('deletes another walker’s copy even if theirs cannot be fetched', async () => {
		await saved.keep(today());
		fetched.mockRejectedValueOnce(new TypeError('offline'));
		await expect(saved.keep(today({ walker: 'ben' }))).rejects.toThrow();
		expect(caches.paths()).toEqual([]);
	});

	it('keeps nothing when a page is refused, and nothing after forgetting', async () => {
		fetched.mockResolvedValueOnce(new Response('', { status: 401 }));
		await saved.keep(today());
		expect(caches.paths()).toEqual([]);
		await saved.keep(today());
		await saved.forget();
		expect(caches.paths()).toEqual([]);
	});

	it('reads the day from the phone’s own clock', () => {
		expect(localDay(new Date(2026, 0, 5, 23, 59))).toBe('2026-01-05');
	});
});

import type { KeepToday } from './messages';

/** The copy of today that can be read offline, in one cache of its own. It
 * holds clients' addresses and access notes, so it never outlives the day or
 * the walker's session. Apart from the service worker so that it can be tested. */
export const SAVED = 'today';
const META = '/__saved';

interface Meta {
	walker: string;
	day: string;
	content: string;
}

/** The local calendar day, YYYY-MM-DD. */
export function localDay(now = new Date()): string {
	const pad = (n: number) => String(n).padStart(2, '0');
	return `${now.getFullYear()}-${pad(now.getMonth() + 1)}-${pad(now.getDate())}`;
}

/** The address SvelteKit fetches a page's data from. */
export function dataPath(path: string): string {
	return `${path === '/' ? '' : path}/__data.json`;
}

async function digest(text: string): Promise<string> {
	const bytes = new Uint8Array(await crypto.subtle.digest('SHA-256', new TextEncoder().encode(text)));
	return [...bytes].map((b) => b.toString(16).padStart(2, '0')).join('');
}

export class SavedToday {
	constructor(
		private caches: CacheStorage,
		private fetch: (path: string) => Promise<Response>,
		private today: () => string = localDay
	) {}

	async forget(): Promise<void> {
		await this.caches.delete(SAVED);
	}

	private async meta(): Promise<Meta | null> {
		if (!(await this.caches.has(SAVED))) return null;
		const found = await (await this.caches.open(SAVED)).match(META);
		return found ? ((await found.json()) as Meta) : null;
	}

	/** Replace the copy with these pages. If one cannot be fetched there is no
	 * copy: half a day would look like a whole one. */
	async keep({ walker, day, paths, content }: KeepToday): Promise<void> {
		if (day !== this.today()) return this.forget();
		const wanted: Meta = { walker, day, content: await digest(content) };
		const kept = await this.meta();
		if (kept && kept.walker === walker && kept.day === day && kept.content === wanted.content) return;
		// Another walker's copy, or another day's, goes before anything is fetched.
		if (kept && (kept.walker !== walker || kept.day !== day)) await this.forget();

		const addresses = paths.flatMap((path) => [path, dataPath(path)]);
		const responses = await Promise.all(addresses.map((address) => this.fetch(address)));
		if (responses.some((r) => !r.ok || r.redirected)) return this.forget();
		await this.forget();
		const cache = await this.caches.open(SAVED);
		await Promise.all(addresses.map((address, i) => cache.put(address, responses[i])));
		await cache.put(META, new Response(JSON.stringify(wanted)));
	}

	/** The saved response for an address, if there is a copy and it is today's. */
	async read(path: string): Promise<Response | undefined> {
		const kept = await this.meta();
		if (!kept) return undefined;
		if (kept.day !== this.today()) {
			await this.forget();
			return undefined;
		}
		return (await this.caches.open(SAVED)).match(path, { ignoreVary: true });
	}
}

import { readFileSync } from 'node:fs';
import type { BrowserContext, Page } from '@playwright/test';

/** What scripts/seed-demo.mjs wrote: the seeded day and the ids to visit. */
export interface Seed {
	today: string;
	tz: string;
	seededAt: string;
	clients: Record<'alice' | 'ben' | 'chloe', string>;
	dogs: Record<'biscuit' | 'rex' | 'mango' | 'pepper', string>;
	series: Record<'weekly', string>;
	walks: Record<'completed' | 'inProgress' | 'scheduled' | 'cancelled', string>;
}

export const seed: Seed = JSON.parse(readFileSync(process.env.SEED_FILE ?? 'e2e/.seed.json', 'utf-8'));

/** The main pages, by a short name used in screenshot file names. */
export const pages: { name: string; path: string }[] = [
	{ name: 'today', path: '/' },
	{ name: 'walks-week', path: '/walks' },
	{ name: 'walk-in-progress', path: `/walks/${seed.walks.inProgress}` },
	{ name: 'walk-completed', path: `/walks/${seed.walks.completed}` },
	{ name: 'walk-new', path: '/walks/new' },
	{ name: 'series', path: '/series' },
	{ name: 'series-detail', path: `/series/${seed.series.weekly}` },
	{ name: 'clients', path: '/clients' },
	{ name: 'client-detail', path: `/clients/${seed.clients.alice}` },
	{ name: 'dog-detail', path: `/dogs/${seed.dogs.pepper}` },
	{ name: 'account', path: '/account' },
	{ name: 'privacy', path: '/privacy' }
];

export const viewports = {
	phone: { width: 390, height: 844 },
	desktop: { width: 1280, height: 800 }
} as const;

/**
 * Put the browser in the walker's world before the first navigation: the
 * zone cookie the layout would otherwise set (so the first render is not
 * UTC), and a clock fixed shortly after the seed ran, so relative times
 * such as an in-progress walk's elapsed minutes are the same every run.
 */
export async function prepare(context: BrowserContext, page: Page, baseURL: string) {
	await context.addCookies([{ name: 'tz', value: seed.tz, url: baseURL }]);
	await page.clock.setFixedTime(new Date(Date.parse(seed.seededAt) + 15 * 60_000));
}

/** What the browser refuses to load because of the page's content security
 * policy, collected from now on. Call before the first navigation. */
export function refusedByPolicy(page: Page): string[] {
	const refused: string[] = [];
	page.on('console', (message) => {
		if (/content security policy/i.test(message.text())) refused.push(message.text());
	});
	return refused;
}

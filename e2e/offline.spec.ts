import { createServer, connect, type AddressInfo, type Server, type Socket } from 'node:net';
import { expect, test, type Page } from '@playwright/test';
import { seed, viewports } from './pages';

/**
 * Today without a connection, on the built app (`vite dev` has no service
 * worker), as a walker of its own. One test after the other: they share the
 * walker's Today.
 */
const api = process.env.BASE_URL ?? 'http://localhost:8787';
const headers = { authorization: 'Bearer test:walker-offline', 'content-type': 'application/json' };
test.describe.configure({ mode: 'serial' });

/** The connection to the app: a plain relay the test can cut. Playwright's own
 * offline switch does not reach the requests a service worker makes. */
class Connection {
	#app = Number(new URL(process.env.OFFLINE_URL ?? 'http://localhost:5201').port);
	#sockets = new Set<Socket>();
	#cut = false;
	#server!: Server;
	url = '';

	async open() {
		this.#server = createServer((phone) => {
			if (this.#cut) return void phone.destroy();
			const app = connect(this.#app, 'localhost');
			for (const socket of [phone, app]) {
				this.#sockets.add(socket);
				socket.on('error', () => {}).on('close', () => {
					this.#sockets.delete(socket);
					phone.destroy();
					app.destroy();
				});
			}
			phone.pipe(app).pipe(phone);
		});
		await new Promise<void>((listening) => this.#server.listen(0, 'localhost', listening));
		this.url = `http://localhost:${(this.#server.address() as AddressInfo).port}`;
	}
	cut() {
		this.#cut = true;
		for (const socket of this.#sockets) socket.destroy();
	}
	restore() {
		this.#cut = false;
	}
	close() {
		this.cut();
		this.#server.close();
	}
}

const connection = new Connection();
test.use({ viewport: viewports.phone, baseURL: async ({}, use) => use(connection.url) });

let walkId: string;

async function create(path: string, data: Record<string, unknown>) {
	const res = await fetch(api + path, { method: 'POST', headers, body: JSON.stringify(data) });
	if (!res.ok) throw new Error(`POST ${path} -> ${res.status} ${await res.text()}`);
	return res.json();
}

test.beforeAll(async () => {
	await connection.open();
	const client = await create('/clients', { name: 'Olwen Offline', address: '9 No Signal Lane', notes: 'Key safe 1234' });
	const dog = await create('/dogs', { client_id: client.client_id, name: 'Patch', cautions: ['escape_risk'] });
	const walk = await create('/walks', { scheduled_at: `${seed.today}T12:00:00Z`, duration_minutes: 45, dog_ids: [dog.dog_id] });
	walkId = walk.walk_id;
});

test.afterAll(() => connection.close());

test.beforeEach(async ({ context, baseURL }) => {
	await context.addCookies([{ name: 'tz', value: seed.tz, url: baseURL! }]);
});

/** The addresses in the saved copy, as anyone with the phone could list them. */
const savedPaths = (page: Page) =>
	page.evaluate(async () => {
		const found: string[] = [];
		for (const name of await caches.keys()) {
			if (name.startsWith('app-')) continue;
			for (const request of await (await caches.open(name)).keys()) found.push(new URL(request.url).pathname);
		}
		return found;
	});

async function openToday(page: Page) {
	await page.goto('/');
	await expect.poll(() => savedPaths(page)).toContain(`/walks/${walkId}`);
}

test('the app can be installed', async ({ page, request }) => {
	await page.goto('/');
	const href = await page.locator('link[rel="manifest"]').getAttribute('href');
	const manifest = await (await request.get(href!)).json();
	expect(manifest).toMatchObject({ display: 'standalone', start_url: '/' });
	for (const icon of [...manifest.icons, { src: '/apple-touch-icon.png' }]) expect((await request.get(icon.src)).status()).toBe(200);
});

test('today’s walks, addresses and notes can be read offline, and nothing pretends to be saved', async ({ page }) => {
	await openToday(page);
	connection.cut();
	await page.reload();
	await expect(page.getByText(/^Offline, last updated \d\d:\d\d$/)).toBeVisible();
	await expect(page.locator('main')).toContainText('Escape risk');

	// Followed inside the app, then opened afresh.
	await page.getByRole('link', { name: /Patch/ }).first().click();
	for (const open of [async () => {}, () => page.reload()]) {
		await open();
		await expect(page.locator('main')).toContainText('9 No Signal Lane');
		await expect(page.locator('main')).toContainText('Key safe 1234');
		await expect(page.getByText(/^Offline, last updated/)).toBeVisible();
	}

	await page.getByRole('button', { name: 'Start walk' }).click();
	await expect(page.getByText('Nothing was changed')).toBeVisible();
	await expect(page.locator('.page-head')).toContainText('Scheduled');

	await page.goto('/clients');
	await expect(page.getByRole('heading', { name: 'You’re offline' })).toBeVisible();

	connection.restore();
	await page.goto('/');
	await expect(page.getByText(/^Offline/)).toHaveCount(0);
});

test('signing out leaves no client data on the phone', async ({ page, context }) => {
	await openToday(page);
	// Signing out ends at the sign-in page. There is no Clerk here, so that page is
	// a stand-in: what is tested is that arriving at it clears the copy.
	await context.route('**/sign-in', (route) => route.fulfill({ contentType: 'text/html', body: '<h1>Sign in</h1>' }));
	await page.goto('/sign-in');
	await expect(page.getByRole('heading', { name: 'Sign in' })).toBeVisible();
	await expect.poll(() => savedPaths(page)).toEqual([]);
	const everything = await page.evaluate(async () => {
		let text = '';
		for (const name of await caches.keys()) {
			const cache = await caches.open(name);
			for (const request of await cache.keys()) text += await (await cache.match(request))!.text();
		}
		return text;
	});
	expect(everything).toContain('You’re offline');
	expect(everything).not.toContain('Olwen');
	expect(everything).not.toContain('No Signal Lane');
});

// Here because this walker is used by no other test, and it is the last of them.
test('closing the account deletes everything, on the phone too', async ({ page }) => {
	await openToday(page);
	await page.goto('/account');
	await page.waitForLoadState('networkidle');
	const confirm = page.getByLabel(/to confirm/);
	await confirm.fill('close it');
	await page.getByRole('button', { name: 'Delete everything' }).click();
	await expect(page.getByRole('alert')).toContainText('Nothing was deleted');
	expect((await (await fetch(`${api}/clients`, { headers })).json()).clients).toHaveLength(1);

	await confirm.fill('Close my account');
	await page.getByRole('button', { name: 'Delete everything' }).click();
	await expect(page.getByRole('heading', { name: 'Your account is closed' })).toBeVisible();
	await expect.poll(() => savedPaths(page)).toEqual([]);
	for (const list of ['clients', 'dogs', 'walks']) {
		expect(await (await fetch(`${api}/${list}`, { headers })).json()).toEqual({ [list]: [] });
	}
});

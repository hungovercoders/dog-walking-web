import { readFileSync } from 'node:fs';
import { expect, test, type Locator, type Page } from '@playwright/test';
import { seed, viewports } from './pages';

/**
 * The things a walker does every day, done through the real forms against the
 * pinned API, at phone width. They act as their own walker (`task screens`
 * serves a second copy of the app for them), so they never disturb the data
 * the screenshots show. Each test makes its own client and dog, with names no
 * other test uses, so they can run side by side.
 */
const api = process.env.BASE_URL ?? 'http://localhost:8787';
const headers = { authorization: 'Bearer test:walker-journeys' };

test.use({ viewport: viewports.phone, baseURL: process.env.JOURNEYS_URL ?? 'http://localhost:5200' });

test.beforeEach(async ({ context, baseURL }) => {
	await context.addCookies([{ name: 'tz', value: seed.tz, url: baseURL! }]);
});

async function create(path: string, data: Record<string, unknown>) {
	const res = await fetch(api + path, {
		method: 'POST',
		headers: { ...headers, 'content-type': 'application/json' },
		body: JSON.stringify(data)
	});
	if (!res.ok) throw new Error(`POST ${path} -> ${res.status} ${await res.text()}`);
	return res.json();
}

/** A client with one dog, made through the API: the setup, not the journey. */
async function clientWithDog(dogName: string) {
	const client = await create('/clients', { name: `${dogName}’s owner`, address: '1 Park Lane, Cardiff' });
	const dog = await create('/dogs', { client_id: client.client_id, name: dogName });
	return { client, dog };
}

/** A walk at midday on the seeded day, so it is on Today whenever this runs. */
async function walkToday(dogId: string, notes?: string) {
	return create('/walks', { scheduled_at: `${seed.today}T12:00:00Z`, duration_minutes: 45, dog_ids: [dogId], notes });
}

function shiftDay(day: string, days: number): string {
	return new Date(Date.parse(`${day}T00:00:00Z`) + days * 86_400_000).toISOString().slice(0, 10);
}
/** The first Monday from `day` on. */
function nextMonday(day: string): string {
	return shiftDay(day, (8 - new Date(`${day}T00:00:00Z`).getUTCDay()) % 7);
}

const card = (page: Page, dog: string): Locator => page.locator('article.card').filter({ hasText: dog });
/** Tick a dog from the keyboard: a tap can land on the tab bar that is fixed
 * over the bottom of the page, depending on how many dogs come first. */
async function tick(page: Page, dog: string) {
	const box = page.getByRole('checkbox', { name: dog });
	await box.press('Space');
	await expect(box).toBeChecked();
}
/** The page answers taps only once SvelteKit has hydrated it. */
const ready = (page: Page) => page.waitForLoadState('networkidle');

test('add a client, add a dog and schedule a walk', async ({ page }) => {
	await page.goto('/clients');
	await ready(page);
	await page.getByRole('button', { name: /Add (a|your first) client/ }).click();
	await page.getByLabel('Name').fill('Journey Client');
	await page.getByLabel('Address').fill('2 Cathedral Road, Cardiff');
	await page.getByRole('button', { name: 'Add client' }).click();
	await expect(page.getByRole('heading', { level: 1, name: 'Journey Client' })).toBeVisible();

	await page.locator('details.add-dog > summary').click();
	const dogForm = page.locator('details.add-dog form');
	await dogForm.getByLabel('Name').fill('Juniper');
	await dogForm.getByRole('button', { name: 'Add dog' }).click();
	await expect(page.getByRole('link', { name: 'Juniper' })).toBeVisible();

	await page.goto('/walks/new');
	await ready(page);
	await page.getByLabel('When').fill(`${seed.today}T15:00`);
	await page.getByRole('radio', { name: '60 min' }).check();
	await tick(page, 'Juniper');
	await page.getByLabel('Notes').fill('Key safe 1234');
	await page.getByRole('button', { name: 'Schedule walk' }).click();
	await expect(page).toHaveURL(/\/walks\/[0-9a-f-]{36}$/);
	await expect(page.getByRole('heading', { level: 1 })).toContainText('15:00');
	await expect(page.getByText('Key safe 1234')).toBeVisible();
	await expect(page.locator('main')).toContainText('1h with Juniper');
});

test('start a walk from Today and complete it with a report', async ({ page }) => {
	const { dog } = await clientWithDog('Starter');
	const walk = await walkToday(dog.dog_id, 'Key safe 1234');
	await page.goto('/');
	await ready(page);
	await card(page, 'Starter').getByRole('button', { name: 'Start' }).click();
	await expect(card(page, 'Starter').getByText('In progress')).toBeVisible();

	await page.goto(`/walks/${walk.walk_id}`);
	await ready(page);
	await page.locator('summary', { hasText: 'Complete walk' }).click();
	await page.getByLabel('How did it go?').fill('Found a stick');
	await page.getByRole('button', { name: 'Save' }).click();
	await expect(page.locator('.page-head')).toContainText('Completed');
	// The report sits beside the booking notes, and does not replace them.
	await expect(page.locator('p', { hasText: 'Found a stick' })).toBeVisible();
	await expect(page.locator('p', { hasText: 'Key safe 1234' })).toBeVisible();

	// Booking again copies the instructions, not last time's report.
	await page.getByRole('link', { name: 'Book again' }).click();
	await expect(page.getByLabel('Notes')).toHaveValue('Key safe 1234');
});

test('add a report after completing from the card', async ({ page }) => {
	const { dog } = await clientWithDog('Latecomer');
	const walk = await walkToday(dog.dog_id);
	await create(`/walks/${walk.walk_id}/complete`, {});
	await page.goto(`/walks/${walk.walk_id}`);
	await ready(page);
	await page.locator('summary', { hasText: 'Add a report' }).click();
	await page.getByLabel('How did it go?').fill('Very muddy');
	await page.getByRole('button', { name: 'Save report' }).click();
	await expect(page.locator('p', { hasText: 'Very muddy' })).toBeVisible();
	await expect(page.locator('summary', { hasText: 'Edit the report' })).toBeVisible();
});

test('cancel a walk with a reason', async ({ page }) => {
	const { dog } = await clientWithDog('Rainy');
	await walkToday(dog.dog_id);
	await page.goto('/');
	await ready(page);
	await card(page, 'Rainy').locator('details.menu > summary').click();
	await card(page, 'Rainy').getByRole('link', { name: 'Cancel walk…' }).click();
	const sheet = page.getByRole('dialog');
	await expect(sheet.getByRole('button', { name: /^Cancel .*Rainy/ })).toBeDisabled();
	await sheet.getByRole('radio', { name: 'Bad weather' }).check();
	await sheet.getByRole('button', { name: /^Cancel .*Rainy/ }).click();
	await expect(sheet).toBeHidden();
	await expect(card(page, 'Rainy')).toContainText('Bad weather');
});

test('reschedule a walk', async ({ page }) => {
	const { dog } = await clientWithDog('Mover');
	const walk = await walkToday(dog.dog_id);
	await page.goto(`/walks/${walk.walk_id}`);
	await ready(page);
	await page.locator('#reschedule > summary').click();
	await page.getByLabel('When').fill(`${seed.today}T17:30`);
	await page.getByLabel('Duration (minutes)').fill('90');
	await page.getByRole('button', { name: 'Save changes' }).click();
	await expect(page.getByRole('heading', { level: 1 })).toContainText('17:30');
	await expect(page.locator('main')).toContainText('1h 30m with Mover');
});

test('warns about an overlapping walk, and books it anyway if asked', async ({ page }) => {
	const { dog } = await clientWithDog('Early');
	await clientWithDog('Other');
	await create('/walks', { scheduled_at: `${seed.today}T06:00:00Z`, duration_minutes: 60, dog_ids: [dog.dog_id] });
	await page.goto('/walks/new');
	await ready(page);
	await page.getByLabel('When').fill(`${seed.today}T06:30`);
	await tick(page, 'Other');
	await page.getByRole('button', { name: 'Schedule walk' }).click();
	await expect(page.getByRole('alert')).toContainText(/Overlaps your .*06:00 walk with Early/);
	await page.getByRole('button', { name: 'Schedule anyway' }).click();
	await expect(page.getByRole('heading', { level: 1 })).toContainText('06:30');

	// Moving it to start as the other ends is not a clash.
	await page.locator('#reschedule > summary').click();
	await page.getByLabel('When').fill(`${seed.today}T07:00`);
	await page.getByRole('button', { name: 'Save changes' }).click();
	await expect(page.getByRole('heading', { level: 1 })).toContainText('07:00');
	// Moving it back is, and what was typed stays in the form.
	await page.locator('#reschedule > summary').click();
	await page.getByLabel('When').fill(`${seed.today}T06:45`);
	await page.getByRole('button', { name: 'Save changes' }).click();
	await expect(page.getByRole('alert')).toContainText('Early');
	await expect(page.getByLabel('When')).toHaveValue(`${seed.today}T06:45`);
	await page.getByRole('button', { name: 'Save anyway' }).click();
	await expect(page.getByRole('heading', { level: 1 })).toContainText('06:45');
});

test('a completed walk offers an update for its client', async ({ page }) => {
	const { client, dog } = await clientWithDog('Newsy');
	await fetch(`${api}/clients/${client.client_id}`, {
		method: 'PATCH',
		headers: { ...headers, 'content-type': 'application/json' },
		body: JSON.stringify({ phone: '029 2000 0000' })
	});
	const walk = await walkToday(dog.dog_id, 'Key safe 1234');
	await create(`/walks/${walk.walk_id}/complete`, { completion_notes: 'Found a stick.' });
	await page.goto(`/walks/${walk.walk_id}`);
	await ready(page);
	await page.locator('summary', { hasText: 'Send update to' }).click();
	const message = page.getByLabel('Message');
	await expect(message).toHaveValue('Newsy had a 45 min walk today. Found a stick.');
	await message.fill('All good & happy');
	const panel = page.locator('details', { hasText: 'Send update to' });
	await expect(panel.getByRole('link', { name: 'Text' })).toHaveAttribute('href', 'sms:02920000000?&body=All%20good%20%26%20happy');
});

test('a client whose dog has an open walk is not removed, and the page says why', async ({ page }) => {
	const { client, dog } = await clientWithDog('Booked');
	await walkToday(dog.dog_id);
	await page.goto(`/clients/${client.client_id}`);
	await ready(page);
	page.on('dialog', (dialog) => dialog.accept());
	await page.getByRole('button', { name: 'Delete permanently' }).click();
	await expect(page.getByRole('alert')).toContainText('open walk');
	await page.reload();
	await expect(page.getByRole('heading', { level: 1 })).toContainText('Booked');
});

test('archive a client, find their walk under their name, and restore them', async ({ page }) => {
	const { client, dog } = await clientWithDog('Paused');
	const walk = await walkToday(dog.dog_id);
	await create(`/walks/${walk.walk_id}/complete`, {});
	await page.goto(`/clients/${client.client_id}`);
	await ready(page);
	await page.getByRole('button', { name: 'Archive client' }).click();
	await expect(page.getByText('Archived. They are not offered')).toBeVisible();

	await page.goto('/walks/new');
	await expect(page.getByRole('checkbox', { name: 'Paused' })).toHaveCount(0);
	await page.goto(`/walks/${walk.walk_id}`);
	await expect(page.locator('main')).toContainText('45 min with Paused');

	await page.goto('/clients');
	await ready(page);
	await page.locator('summary', { hasText: 'Archived' }).click();
	await page.getByRole('link', { name: 'Paused’s owner' }).click();
	await page.getByRole('button', { name: 'Restore' }).click();
	await expect(page.getByRole('button', { name: 'Archive client' })).toBeVisible();
});

test('record a caution and a vet, and see them on a walk', async ({ page }) => {
	const { client, dog } = await clientWithDog('Snappy');
	const { dog: other } = await clientWithDog('Growler');
	for (const id of [dog.dog_id, other.dog_id]) {
		await page.goto(`/dogs/${id}`);
		await ready(page);
		await page.getByRole('checkbox', { name: 'Reactive to dogs' }).press('Space');
		await page.getByRole('button', { name: 'Save' }).click();
		await expect(page.locator('.callout', { hasText: 'Reactive to dogs' })).toBeVisible();
	}
	await page.goto(`/clients/${client.client_id}`);
	await ready(page);
	await page.getByRole('button', { name: 'Edit' }).click();
	await page.locator('summary', { hasText: 'Vet and emergency contact' }).click();
	await page.getByLabel('Vet', { exact: true }).fill('Canton Vets');
	await page.getByLabel('Vet’s phone').fill('029 2000 0001');
	await page.getByRole('button', { name: 'Save' }).click();
	await expect(page.getByRole('link', { name: 'Call vet' })).toBeVisible();

	// Schedule from the dog's page: it is already ticked.
	await page.goto(`/dogs/${dog.dog_id}`);
	await page.getByRole('link', { name: 'Schedule' }).click();
	await expect(page.getByRole('checkbox', { name: 'Snappy' })).toBeChecked();
	await ready(page);
	await tick(page, 'Growler');
	const warning = page.getByText(/Growler.* are both reactive to dogs|Snappy.* are both reactive to dogs/);
	await expect(warning).toBeVisible();
	await page.getByLabel('When').fill(`${seed.today}T22:00`);
	await page.getByRole('button', { name: 'Schedule walk' }).click();
	await expect(page.getByRole('heading', { level: 1 })).toContainText('22:00');
	await expect(warning).toBeVisible();
	await page.getByRole('button', { name: 'Start walk' }).click();
	await expect(page.getByRole('link', { name: 'Call vet' })).toHaveAttribute('href', 'tel:02920000001');
});

test('a dog’s page shows its walks, more of them on request', async ({ page }) => {
	const { dog } = await clientWithDog('Regular');
	for (let day = 10; day < 17; day++) {
		const walk = await create('/walks', { scheduled_at: `2026-01-${day}T09:00:00Z`, duration_minutes: 30, dog_ids: [dog.dog_id] });
		await create(`/walks/${walk.walk_id}/complete`, { completion_notes: `Day ${day}` });
	}
	await page.goto(`/dogs/${dog.dog_id}`);
	await ready(page);
	const reports = page.getByText(/How it went: Day/);
	await expect(reports).toHaveCount(5);
	await expect(reports.first()).toHaveText('How it went: Day 16');
	await page.getByRole('link', { name: 'Show more' }).click();
	await expect(reports).toHaveCount(7);
	await expect(page.getByRole('link', { name: 'Show more' })).toHaveCount(0);
});

test.describe('without JavaScript', () => {
	test.use({ javaScriptEnabled: false });

	test('schedule a walk and complete it', async ({ page }) => {
		await clientWithDog('Plain');
		const { dog } = await clientWithDog('Blocker');
		await create('/walks', { scheduled_at: `${seed.today}T19:00:00Z`, duration_minutes: 30, dog_ids: [dog.dog_id] });
		await page.goto('/walks/new');
		await page.getByLabel('When').fill(`${seed.today}T19:15`);
		await tick(page, 'Plain');
		await page.getByRole('button', { name: 'Schedule walk' }).click();
		// The warning keeps what was entered, and has its own button.
		await expect(page.getByRole('alert')).toContainText('Blocker');
		await page.getByLabel('When').fill(`${seed.today}T20:00`);
		await page.getByRole('button', { name: 'Schedule walk' }).click();
		await expect(page.getByRole('heading', { level: 1 })).toContainText('20:00');
		await page.getByRole('button', { name: 'Start walk' }).click();
		await page.locator('summary', { hasText: 'Complete walk' }).click();
		await page.getByLabel('How did it go?').fill('All fine');
		await page.getByRole('button', { name: 'Save' }).click();
		await expect(page.locator('.page-head')).toContainText('Completed');
		await expect(page.locator('p', { hasText: 'All fine' })).toBeVisible();
	});
});

test('undo a mistaken start from the message, and a completion from the walk', async ({ page }) => {
	const { dog } = await clientWithDog('Oops');
	const walk = await walkToday(dog.dog_id);
	await page.goto('/');
	await ready(page);
	await card(page, 'Oops').getByRole('button', { name: 'Start' }).click();
	await expect(card(page, 'Oops')).toContainText('In progress');
	await page.getByRole('status').getByRole('button', { name: 'Undo' }).click();
	await expect(page.getByText('Undone')).toBeVisible();
	await expect(card(page, 'Oops')).toContainText('Scheduled');

	await card(page, 'Oops').getByLabel(/More actions/).click();
	await page.getByRole('button', { name: 'Mark completed without starting' }).click();
	await expect(card(page, 'Oops')).toContainText('Completed');
	await page.goto(`/walks/${walk.walk_id}`);
	await ready(page);
	await page.getByRole('button', { name: 'Undo completion' }).click();
	await expect(page.locator('.page-head')).toContainText('Scheduled');
	await expect(page.getByRole('button', { name: 'Undo completion' })).toHaveCount(0);
});

test('download a copy of everything', async ({ page }) => {
	const { client, dog } = await clientWithDog('Copycat');
	const walk = await walkToday(dog.dog_id, 'For the copy');
	await page.goto('/account');
	await ready(page);
	const [download] = await Promise.all([page.waitForEvent('download'), page.getByRole('link', { name: 'Download a copy' }).click()]);
	expect(download.suggestedFilename()).toMatch(/^dog-walking-\d{4}-\d\d-\d\d\.json$/);
	const copy = JSON.parse(readFileSync((await download.path())!, 'utf-8'));
	expect(copy.clients).toContainEqual(expect.objectContaining({ client_id: client.client_id }));
	expect(copy.dogs).toContainEqual(expect.objectContaining({ dog_id: dog.dog_id }));
	expect(copy.walks).toContainEqual(expect.objectContaining({ walk_id: walk.walk_id, notes: 'For the copy' }));
});

test('book a walk every week, move the later ones, pause it and end it', async ({ page }) => {
	const { dog } = await clientWithDog('Weekly');
	await page.goto(`/walks/new?dog_id=${dog.dog_id}`);
	await ready(page);
	// A Monday a few weeks ahead, so the walks do not depend on the day this runs.
	const start = nextMonday(shiftDay(seed.today, 14));
	const day = (n: number) => shiftDay(start, n);
	const local = (n: number, time: string) => `${day(n)}T${time}`;
	await page.getByLabel('When').fill(local(0, '09:00'));
	await page.getByRole('checkbox', { name: 'Repeat every week' }).check();
	await page.getByRole('checkbox', { name: 'Mon' }).check();
	await page.getByRole('checkbox', { name: 'Thu' }).check();
	await page.getByRole('button', { name: 'Schedule walk' }).click();
	await expect(page.getByRole('heading', { level: 1, name: 'Monday and Thursday at 09:00' })).toBeVisible();
	await expect(page.locator('.upcoming li')).toHaveCount(5);

	/** The scheduled walks of the series as "day time", on the seeded zone's clock. */
	const scheduled = async () => {
		const res = await fetch(`${api}/walks?dog_id=${dog.dog_id}&status=scheduled`, { headers });
		const { walks } = (await res.json()) as { walks: { scheduled_at: string }[] };
		return walks.map((w) => new Date(w.scheduled_at).toLocaleString('sv-SE', { timeZone: seed.tz }).slice(0, 16).replace(' ', 'T'));
	};
	expect(await scheduled()).toHaveLength(16);

	// From the second Monday's walk: this and all later ones.
	await page.locator('.upcoming a').nth(2).click();
	await page.getByRole('link', { name: 'Repeats every week' }).click();
	await ready(page);
	await page.locator('summary', { hasText: 'Change this and later walks' }).click();
	const change = page.locator('form[action="?/update"]');
	await expect(change.getByLabel('From')).toHaveValue(day(7));
	await change.getByLabel('Time').fill('10:30');
	await change.getByRole('button', { name: 'Save changes' }).click();
	await expect(page.getByRole('heading', { level: 1 })).toContainText('10:30');
	expect((await scheduled()).slice(0, 4)).toEqual([local(0, '09:00'), local(3, '09:00'), local(7, '10:30'), local(10, '10:30')]);

	await page.locator('summary', { hasText: 'Pause for a holiday' }).click();
	const pause = page.locator('form[action="?/pause"]');
	await pause.getByLabel('First day').fill(day(7));
	await pause.getByLabel('Last day').fill(day(13));
	await pause.getByRole('button', { name: 'Pause' }).click();
	await expect(page.getByText('No walks from')).toBeVisible();
	expect((await scheduled()).slice(0, 3)).toEqual([local(0, '09:00'), local(3, '09:00'), local(14, '10:30')]);
	await page.getByRole('button', { name: 'Remove' }).click();
	await expect(page.getByText('No walks from')).toHaveCount(0);
	expect(await scheduled()).toHaveLength(16);

	await page.locator('summary', { hasText: 'Cancel this and later walks' }).click();
	const end = page.locator('form[action="?/end"]');
	await end.getByLabel('From').fill(day(7));
	await end.getByRole('button', { name: 'Cancel walks' }).click();
	await expect(page.locator('main')).toContainText('Until');
	expect(await scheduled()).toEqual([local(0, '09:00'), local(3, '09:00')]);

	await page.goto('/series');
	await expect(page.locator('article.card').filter({ hasText: 'Weekly' })).toContainText('Monday and Thursday at 10:30');
});

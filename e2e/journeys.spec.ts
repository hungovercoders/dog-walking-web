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

test('a client whose dog has an open walk is not removed, and the page says why', async ({ page }) => {
	const { client, dog } = await clientWithDog('Booked');
	await walkToday(dog.dog_id);
	await page.goto(`/clients/${client.client_id}`);
	await ready(page);
	page.on('dialog', (dialog) => dialog.accept());
	await page.getByRole('button', { name: 'Remove client' }).click();
	await expect(page.getByRole('alert')).toContainText('open walk');
	await page.reload();
	await expect(page.getByRole('heading', { level: 1 })).toContainText('Booked');
});

test.describe('without JavaScript', () => {
	test.use({ javaScriptEnabled: false });

	test('schedule a walk and complete it', async ({ page }) => {
		await clientWithDog('Plain');
		await page.goto('/walks/new');
		await page.getByLabel('When').fill(`${seed.today}T16:00`);
		await tick(page, 'Plain');
		await page.getByRole('button', { name: 'Schedule walk' }).click();
		await expect(page.getByRole('heading', { level: 1 })).toContainText('16:00');
		await page.getByRole('button', { name: 'Start walk' }).click();
		await page.locator('summary', { hasText: 'Complete walk' }).click();
		await page.getByLabel('How did it go?').fill('All fine');
		await page.getByRole('button', { name: 'Save' }).click();
		await expect(page.locator('.page-head')).toContainText('Completed');
		await expect(page.locator('p', { hasText: 'All fine' })).toBeVisible();
	});
});

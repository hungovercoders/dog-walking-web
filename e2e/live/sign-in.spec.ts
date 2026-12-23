import { expect, test } from '@playwright/test';

for (const { path, form } of [
	{ path: '/sign-in', form: '.cl-signIn-root' },
	{ path: '/sign-up', form: '.cl-signUp-root' }
]) {
	test(`${path} loads Clerk with the security headers in force`, async ({ page }) => {
		const refused: string[] = [];
		page.on('console', (message) => {
			if (/content security policy/i.test(message.text())) refused.push(message.text());
		});
		const response = await page.goto(path);
		const headers = response!.headers();
		expect(headers['content-security-policy']).toContain("frame-ancestors 'none'");
		expect(headers['content-security-policy']).toMatch(/script-src [^;]*clerk/);
		expect(headers['x-content-type-options']).toBe('nosniff');
		expect(headers['referrer-policy']).toBe('strict-origin-when-cross-origin');
		expect(headers['permissions-policy']).toContain('camera=()');
		await expect(page.locator(form)).toBeVisible({ timeout: 20_000 });
		expect(refused).toEqual([]);
	});
}

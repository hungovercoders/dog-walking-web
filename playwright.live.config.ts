import { defineConfig, devices } from '@playwright/test';

/** Checks that need a deployed app with Clerk (WEB_URL). They run signed out
 * and change nothing. See .github/workflows/preview.yml. */
export default defineConfig({
	testDir: 'e2e/live',
	outputDir: 'e2e/test-results',
	reporter: process.env.CI ? [['list'], ['github']] : 'list',
	// A new Preview can take a moment to answer everywhere.
	retries: 2,
	use: { baseURL: process.env.WEB_URL },
	projects: [{ name: 'chromium', use: { ...devices['Desktop Chrome'] } }]
});

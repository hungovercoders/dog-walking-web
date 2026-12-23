import { describe, expect, it } from 'vitest';
import config from '../../../svelte.config.js';
import { clerkHost, secure } from './headers';

const key = `pk_test_${btoa('fun-asp-1.clerk.accounts.dev$')}`;
// The policy as svelte.config.js has it, in the form SvelteKit sends it.
const policy = Object.entries(config.kit!.csp!.directives!)
	.map(([name, values]) => `${name} ${(values as string[]).join(' ')}`)
	.join('; ');
const page = () => new Response('', { headers: { 'content-security-policy': policy } });

describe('clerkHost', () => {
	it('reads the host from a publishable key', () => {
		expect(clerkHost(key)).toBe('https://fun-asp-1.clerk.accounts.dev');
	});
	it('gives nothing for a missing or malformed key, or one that would add to the policy', () => {
		for (const bad of [undefined, '', 'sk_test_abc', 'pk_test_%%%', `pk_test_${btoa("x.dev 'unsafe-eval'$")}`]) {
			expect(clerkHost(bad)).toBeNull();
		}
	});
});

describe('secure', () => {
	it('protects a page and lets only this app’s Clerk host in', () => {
		const { headers } = secure(page(), { signedIn: false, publishableKey: key });
		const csp = headers.get('content-security-policy')!;
		expect(csp).toMatch(/script-src [^;]*https:\/\/fun-asp-1\.clerk\.accounts\.dev/);
		expect(csp).toMatch(/connect-src [^;]*https:\/\/fun-asp-1\.clerk\.accounts\.dev/);
		expect(csp).toContain('frame-ancestors none');
		expect(csp).not.toContain('placeholder');
		expect(csp).not.toMatch(/script-src [^;]*unsafe/);
		expect(headers.get('x-content-type-options')).toBe('nosniff');
		expect(headers.get('referrer-policy')).toBe('strict-origin-when-cross-origin');
		expect(headers.get('permissions-policy')).toContain('geolocation=()');
		expect(headers.get('cache-control')).toBeNull();
	});
	it('keeps signed-in pages out of every cache', () => {
		expect(secure(page(), { signedIn: true, publishableKey: undefined }).headers.get('cache-control')).toBe('private, no-store');
	});
});

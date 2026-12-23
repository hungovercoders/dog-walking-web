/** Stands for Clerk's own host in the policy in svelte.config.js. That file is
 * read at build time, and the host depends on the publishable key in use. */
const CLERK_HOST_PLACEHOLDER = 'https://clerk.placeholder.invalid';

/** The Clerk host a publishable key belongs to: the key is `pk_test_` or
 * `pk_live_` and then the host, with a trailing `$`, in base64. */
export function clerkHost(publishableKey: string | undefined): string | null {
	const encoded = /^pk_(?:test|live)_(.+)$/.exec(publishableKey ?? '')?.[1];
	if (!encoded) return null;
	try {
		const host = atob(encoded).replace(/\$$/, '');
		return /^[a-z0-9.-]+$/i.test(host) ? `https://${host}` : null;
	} catch {
		return null;
	}
}

/** Adds the headers every page of the app is sent with. SvelteKit has already
 * set the content security policy; this fills in Clerk's host. */
export function secure(response: Response, options: { signedIn: boolean; publishableKey: string | undefined }): Response {
	const { headers } = response;
	const policy = headers.get('content-security-policy');
	if (policy) {
		headers.set('content-security-policy', policy.replaceAll(CLERK_HOST_PLACEHOLDER, clerkHost(options.publishableKey) ?? ''));
	}
	headers.set('x-content-type-options', 'nosniff');
	headers.set('referrer-policy', 'strict-origin-when-cross-origin');
	headers.set('permissions-policy', 'camera=(), microphone=(), geolocation=(), payment=(), usb=()');
	// For browsers that do not read the policy's frame-ancestors.
	headers.set('x-frame-options', 'DENY');
	// Signed-in pages hold addresses and access notes: no cache may keep them.
	if (options.signedIn) headers.set('cache-control', 'private, no-store');
	return response;
}

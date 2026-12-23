import adapter from '@sveltejs/adapter-cloudflare';
import { vitePreprocess } from '@sveltejs/vite-plugin-svelte';

const clerk = 'https://clerk.placeholder.invalid';

/** @type {import('@sveltejs/kit').Config} */
const config = {
	preprocess: vitePreprocess(),
	kit: {
		// Registered by src/routes/+layout.svelte, and not by `vite dev`, where there
		// are no built files for it to keep.
		serviceWorker: { register: false },
		// What a page may load. SvelteKit adds a nonce for its own inline scripts.
		// The Clerk sources are the ones its documentation lists:
		// https://clerk.com/docs/guides/secure/best-practices/csp-headers
		// src/lib/server/headers.ts replaces the placeholder with this app's Clerk host.
		csp: {
			mode: 'nonce',
			directives: {
				'default-src': ['self'],
				'script-src': ['self', clerk, 'https://challenges.cloudflare.com', 'https://*.protect.clerk.com'],
				'connect-src': ['self', clerk, 'https://*.protect.clerk.com:*'],
				'img-src': ['self', 'data:', 'https://img.clerk.com'],
				'style-src': ['self', 'unsafe-inline'],
				'worker-src': ['self', 'blob:'],
				'frame-src': ['https://challenges.cloudflare.com', 'https://*.protect.clerk.com'],
				'form-action': ['self'],
				'frame-ancestors': ['none'],
				'base-uri': ['self'],
				'object-src': ['none']
			}
		},
		adapter: adapter({
			config: 'wrangler.jsonc',
			platformProxy: { configPath: 'wrangler.jsonc' }
		})
	}
};

export default config;

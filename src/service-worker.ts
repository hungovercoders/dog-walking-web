/// <reference no-default-lib="true"/>
/// <reference lib="esnext" />
/// <reference lib="webworker" />
/// <reference types="@sveltejs/kit" />
import { build, files, version } from '$service-worker';
import type { Source, ToWorker } from './lib/offline/messages';
import { SavedToday } from './lib/offline/saved';

/**
 * Makes today readable without a connection. The app itself (scripts, styles,
 * icons) is kept per version. Of the walker's data only today is kept, and only
 * until the day ends or they sign out: see lib/offline/saved.ts. Every page is
 * still asked for from the server first, and nothing that changes a walk goes
 * through here.
 */
const worker = globalThis.self as unknown as ServiceWorkerGlobalScope;
const APP = `app-${version}`;
const OFFLINE = '/offline.html';
const app = new Set([...build, ...files]);
/** How long to wait for a page on a poor connection before opening the copy. */
const PATIENCE_MS = 8_000;

const saved = new SavedToday(caches, (path) => fetch(path, { credentials: 'same-origin' }));
/** Which open pages came from the copy, for those that ask once they are running. */
const fromCopy = new Set<string>();

worker.addEventListener('install', (event) => {
	const keepApp = async () => {
		const cache = await caches.open(APP);
		await cache.addAll([...app].filter((path) => path !== OFFLINE));
		// Cloudflare redirects /offline.html to /offline, and a browser refuses to
		// open a page with a response that was redirected: keep a plain one.
		const page = await fetch(OFFLINE);
		if (!page.ok) throw new Error(`${OFFLINE} answered ${page.status}`);
		await cache.put(OFFLINE, new Response(await page.blob(), { headers: { 'content-type': 'text/html; charset=utf-8' } }));
		await worker.skipWaiting();
	};
	event.waitUntil(keepApp());
});

worker.addEventListener('activate', (event) => {
	// The copy goes too: its pages ask for the scripts of the version before.
	// The open page saves today again when it sees the new worker.
	event.waitUntil(
		caches
			.keys()
			.then((names) => Promise.all(names.filter((name) => name !== APP).map((name) => caches.delete(name))))
			.then(() => worker.clients.claim())
	);
});

worker.addEventListener('message', (event) => {
	const message = event.data as ToWorker;
	if (message.type === 'keep-today') event.waitUntil(saved.keep(message).catch(() => saved.forget()));
	if (message.type === 'forget') event.waitUntil(saved.forget());
	if (message.type === 'ask-source') {
		const source = event.source as WindowClient | null;
		if (source) tell(source, fromCopy.has(source.id));
	}
});

function tell(client: WindowClient | Client, isSaved: boolean) {
	client.postMessage({ type: 'source', saved: isSaved } satisfies Source);
}

worker.addEventListener('fetch', (event) => {
	const { request } = event;
	const url = new URL(request.url);
	if (request.method !== 'GET' || url.origin !== worker.location.origin) return;
	if (app.has(url.pathname)) {
		event.respondWith(caches.match(request.url, { cacheName: APP }).then((hit) => hit ?? fetch(request)));
		return;
	}
	if (request.mode === 'navigate') {
		// Reaching sign-in means nobody is signed in any more.
		if (/^\/sign-(in|up)(\/|$)/.test(url.pathname)) {
			event.waitUntil(saved.forget());
			return;
		}
		event.respondWith(openPage(event, url.pathname));
	} else if (url.pathname.endsWith('/__data.json')) {
		event.respondWith(readData(event, url.pathname));
	}
});

/** The page from the server, else the copy, else a page that says why not. */
async function openPage(event: FetchEvent, path: string): Promise<Response> {
	const network = fetch(event.request);
	const copy = () => saved.read(path);
	const answer = async (response: Response | undefined) => {
		if (response) fromCopy.add(event.resultingClientId);
		return response;
	};
	const slow = new Promise<void>((resolve) => setTimeout(resolve, PATIENCE_MS));
	try {
		const first = await Promise.race([network, slow]);
		return first ?? (await answer(await copy())) ?? (await network);
	} catch {
		return (await answer(await copy())) ?? (await caches.match(OFFLINE)) ?? Response.error();
	}
}

/** The same for the data behind a link followed inside the app. Slow is better
 * than out of date here: it is also how a page shows what was just changed. */
async function readData(event: FetchEvent, path: string): Promise<Response> {
	const client = await worker.clients.get(event.clientId);
	try {
		const response = await fetch(event.request);
		if (client) tell(client, false);
		return response;
	} catch {
		const response = await saved.read(path);
		if (client) tell(client, true);
		return response ?? Response.error();
	}
}

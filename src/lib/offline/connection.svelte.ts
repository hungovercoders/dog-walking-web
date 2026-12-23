import { invalidateAll } from '$app/navigation';
import type { KeepToday, Source, ToWorker } from './messages';

async function send(message: ToWorker) {
	const registration = await navigator.serviceWorker?.ready;
	registration?.active?.postMessage(message);
}

/** Whether what is on screen is the saved copy, or the phone says it has no
 * connection. Browser only. */
class Connection {
	offline = $state(false);
	/** Said again to a new version of the worker, which starts with no copy. */
	#keep: KeepToday | null = null;

	/** Start listening; returns how to stop. */
	watch(): () => void {
		const controller = new AbortController();
		const { signal } = controller;
		this.offline = !navigator.onLine;
		window.addEventListener('offline', () => (this.offline = true), { signal });
		window.addEventListener('online', () => void invalidateAll().then(() => (this.offline = !navigator.onLine)), { signal });
		if ('serviceWorker' in navigator) {
			const worker = navigator.serviceWorker;
			worker.addEventListener(
				'message',
				(event) => {
					const message = event.data as Source;
					if (message?.type === 'source') this.offline = message.saved || !navigator.onLine;
				},
				{ signal }
			);
			worker.addEventListener('controllerchange', () => this.#keep && void send(this.#keep), { signal });
			worker.controller?.postMessage({ type: 'ask-source' } satisfies ToWorker);
		}
		return () => controller.abort();
	}

	keepToday(today: Omit<KeepToday, 'type'>) {
		if (this.offline) return;
		this.#keep = { type: 'keep-today', ...today };
		void send(this.#keep);
	}

	forget() {
		this.#keep = null;
		void send({ type: 'forget' });
	}
}

export const connection = new Connection();

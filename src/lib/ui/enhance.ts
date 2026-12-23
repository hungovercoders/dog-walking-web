import type { ActionResult, SubmitFunction } from '@sveltejs/kit';
import { toasts } from './toasts.svelte';
import { toastFor, type ResultLike } from './feedback';

const OFFLINE = { kind: 'error', text: 'You’re offline. Nothing was changed: this needs a connection.' } as const;

export interface FeedbackOptions {
	/** Toast shown when the action succeeds or redirects. */
	success?: string;
	/** The action that takes it back, offered in the toast. */
	undo?: string;
	/** Ask first; a "no" cancels the submission. */
	confirm?: string;
	/** Toast the action's failure message (for forms posting to another page). */
	toastErrors?: boolean;
	/** Reset the form after success (SvelteKit's default). */
	reset?: boolean;
	/** Called after the page has been updated with the result. */
	after?: (result: ActionResult) => void;
}

/**
 * `use:enhance={feedback({...})}`: marks the form busy and its button
 * disabled while the request is in flight (a spinner appears after 300ms so
 * fast responses don't flash), then toasts the outcome. Disabling the button
 * is what stops a double tap from sending a second Start or Complete.
 */
export function feedback(opts: FeedbackOptions = {}): SubmitFunction {
	return ({ formElement, submitter, cancel }) => {
		if (!navigator.onLine) {
			cancel();
			toasts.push(OFFLINE);
			return;
		}
		if (opts.confirm && !confirm(opts.confirm)) {
			cancel();
			return;
		}
		const button =
			submitter instanceof HTMLButtonElement
				? submitter
				: formElement.querySelector<HTMLButtonElement>('button:not([type="button"])');
		formElement.setAttribute('aria-busy', 'true');
		if (button) button.disabled = true;
		const spinner = setTimeout(() => button?.classList.add('pending'), 300);

		const settle = () => {
			formElement.removeAttribute('aria-busy');
			if (button) {
				button.disabled = false;
				button.classList.remove('pending');
			}
		};

		return async ({ result, update }) => {
			clearTimeout(spinner);
			// The request never got there. Stay on the page, which may be all there is to read.
			if (result.type === 'error' && result.error instanceof TypeError) {
				toasts.push(OFFLINE);
				settle();
				return;
			}
			const toast = toastFor(result as ResultLike, opts.success, opts.toastErrors, opts.undo);
			if (toast) toasts.push(toast);
			await update({ reset: opts.reset ?? true });
			settle();
			opts.after?.(result);
		};
	};
}

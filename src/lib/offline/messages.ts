/** What the pages and the service worker say to each other. */

/** Today has loaded: keep it, and the pages of its walks, to read offline. */
export interface KeepToday {
	type: 'keep-today';
	/** Whose data it is. Another walker's copy is deleted first. */
	walker: string;
	/** The walker's local day, YYYY-MM-DD. Yesterday's copy is deleted first. */
	day: string;
	/** The pages to keep: Today and its walks. */
	paths: string[];
	/** Changes when anything the pages show does; the same again fetches nothing. */
	content: string;
}
/** Nobody is signed in here: delete the copy. */
export interface Forget {
	type: 'forget';
}
/** Did the page I am on come from the copy? */
export interface AskSource {
	type: 'ask-source';
}
export type ToWorker = KeepToday | Forget | AskSource;

/** Where the page, or the data it just asked for, came from. */
export interface Source {
	type: 'source';
	saved: boolean;
}

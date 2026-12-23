import { CANCELLATION_REASONS, type CancellationReason, type Walk, type WalkStatus } from '$lib/api';
import type { IconName } from './Icon.svelte';

export const STATUS_META: Record<WalkStatus, { label: string; icon: IconName }> = {
	scheduled: { label: 'Scheduled', icon: 'clock' },
	in_progress: { label: 'In progress', icon: 'play' },
	completed: { label: 'Completed', icon: 'check' },
	cancelled: { label: 'Cancelled', icon: 'x' }
};

export function reasonLabel(reason: CancellationReason | undefined): string | undefined {
	return CANCELLATION_REASONS.find((r) => r.value === reason)?.label;
}

/** How long the API lets a start, completion or cancellation be undone. */
const UNDO_MS = 10 * 60_000;

/** The form action that undoes the walk's last change. */
export function undoAction(walkId: string): string {
	return `/walks/${walkId}?/reopen`;
}

/** What undoing the walk's last change is called, or null when it is too late. */
export function undoLabel(walk: Pick<Walk, 'status' | 'started_at' | 'completed_at' | 'cancelled_at'>, now: number): string | null {
	const [at, label] = {
		scheduled: [undefined, ''],
		in_progress: [walk.started_at, 'Undo start'],
		completed: [walk.completed_at, 'Undo completion'],
		cancelled: [walk.cancelled_at, 'Undo cancellation']
	}[walk.status] as [string | undefined, string];
	return at && now - Date.parse(at) < UNDO_MS ? label : null;
}

export function isOpen(status: WalkStatus): boolean {
	return status === 'scheduled' || status === 'in_progress';
}

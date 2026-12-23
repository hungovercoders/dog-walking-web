import { fail, redirect } from '@sveltejs/kit';
import { actionFail, api, loadError, patchField, str } from '$lib/server/api';
import { overlapWarning } from '$lib/server/overlap';
import { loadRoster } from '$lib/server/roster';
import { safeRedirectPath } from '$lib/server/redirect';
import { CANCELLATION_REASONS, isoToZonedLocal, readTimeZone, zonedLocalToIso, type CancellationReason, type WalksApi } from '$lib/api';
import { alreadyDone } from '$lib/ui/feedback';
import type { Actions, PageServerLoad, RequestEvent } from './$types';

export const load: PageServerLoad = async (event) => {
	const { walks, clients } = await api(event);
	const [walkRes, roster] = await Promise.all([
		walks.GET('/walks/{walk_id}', { params: { path: { walk_id: event.params.walk_id } } }),
		loadRoster(clients)
	]);
	if (walkRes.error || !walkRes.data) loadError(walkRes.response.status, walkRes.error);
	return {
		walk: walkRes.data,
		...roster,
		// The timer's first render uses this clock, so server and browser agree.
		serverNow: Date.now(),
		// Links from walk cards land here with these when JavaScript is off.
		editRequested: event.url.searchParams.has('edit'),
		cancelRequested: event.url.searchParams.has('cancel')
	};
};

/** Where to land after a lifecycle action: the caller's page, or this walk. */
function afterAction(event: RequestEvent): never {
	const back = safeRedirectPath(event.url.searchParams.get('redirect_to'), event.url);
	redirect(303, back ?? `/walks/${event.params.walk_id}`);
}

/** A 409 from a lifecycle action may only mean an earlier tap already did it. */
async function raceNotice(walks: WalksApi, walkId: string, action: 'start' | 'complete' | 'cancel') {
	const now = await walks.GET('/walks/{walk_id}', { params: { path: { walk_id: walkId } } });
	return alreadyDone(action, now.data?.status);
}

export const actions: Actions = {
	update: async (event) => {
		const data = await event.request.formData();
		const scheduledLocal = str(data, 'scheduled_at');
		const durationRaw = str(data, 'duration_minutes');
		const dog_ids = data.getAll('dog_ids').map(String).filter(Boolean);
		const tz = readTimeZone(event.cookies);
		const scheduled_at = scheduledLocal ? zonedLocalToIso(scheduledLocal, tz) : undefined;
		// What was typed, so the form keeps it when there is something to put right.
		const values = { form: 'update', scheduled_at: scheduledLocal, duration_minutes: durationRaw, dog_ids, notes: patchField(data, 'notes') };
		if (scheduled_at === null) {
			return actionFail(400, { error_code: 'invalid_walk', message: 'Pick a date and time.' }, { ...values, field: 'scheduled_at' });
		}
		if (dog_ids.length === 0) {
			return actionFail(400, { error_code: 'invalid_walk', message: 'Pick at least one dog.' }, { ...values, field: 'dog_ids' });
		}
		const body = {
			scheduled_at,
			duration_minutes: durationRaw ? Number(durationRaw) : undefined,
			dog_ids,
			// Emptied notes are sent as "" so the API clears them.
			notes: values.notes
		};
		const apis = await api(event);
		const { walks } = apis;
		const path = { walk_id: event.params.walk_id };

		// Only a change of time, length or dogs can cause a clash: editing the
		// notes of a walk that already overlaps one should not warn again.
		const current = (await walks.GET('/walks/{walk_id}', { params: { path } })).data;
		if (current) {
			const booking = {
				walk_id: current.walk_id,
				scheduled_at: scheduled_at ?? current.scheduled_at,
				duration_minutes: body.duration_minutes ?? current.duration_minutes,
				dog_ids
			};
			const moved =
				(scheduledLocal !== undefined && scheduledLocal !== isoToZonedLocal(current.scheduled_at, tz)) ||
				booking.duration_minutes !== current.duration_minutes ||
				dog_ids.some((id) => !current.dog_ids.includes(id));
			const overlap = moved ? await overlapWarning(event, apis, booking, str(data, 'accept_overlap')) : null;
			if (overlap) return fail(409, { message: undefined, overlap, values });
		}
		const res = await walks.PATCH('/walks/{walk_id}', { params: { path }, body });
		if (res.error || !res.data) return actionFail(res.response.status, res.error, values);
		return { updated: true };
	},
	start: async (event) => {
		const { walks } = await api(event);
		const res = await walks.POST('/walks/{walk_id}/start', { params: { path: { walk_id: event.params.walk_id } } });
		if (res.response.status === 409) {
			const notice = await raceNotice(walks, event.params.walk_id, 'start');
			if (notice) return { notice };
		}
		if (res.error || !res.data) return actionFail(res.response.status, res.error, { form: 'start' });
		afterAction(event);
	},
	complete: async (event) => {
		const data = await event.request.formData();
		// "Skip" completes without a report even if the field has text.
		const completion_notes = data.has('skip') ? undefined : str(data, 'completion_notes');
		const { walks } = await api(event);
		const res = await walks.POST('/walks/{walk_id}/complete', {
			params: { path: { walk_id: event.params.walk_id } },
			body: completion_notes ? { completion_notes } : {}
		});
		if (res.response.status === 409) {
			const notice = await raceNotice(walks, event.params.walk_id, 'complete');
			if (notice) return { notice };
		}
		if (res.error || !res.data) return actionFail(res.response.status, res.error, { form: 'complete' });
		afterAction(event);
	},
	reopen: async (event) => {
		const { walks } = await api(event);
		const res = await walks.POST('/walks/{walk_id}/reopen', { params: { path: { walk_id: event.params.walk_id } } });
		if (res.error || !res.data) return actionFail(res.response.status, res.error, { form: 'reopen' });
		afterAction(event);
	},
	report: async (event) => {
		const data = await event.request.formData();
		// Emptied text is sent as "" so the API clears the report.
		const completion_notes = patchField(data, 'completion_notes') ?? '';
		const { walks } = await api(event);
		const res = await walks.PATCH('/walks/{walk_id}', {
			params: { path: { walk_id: event.params.walk_id } },
			body: { completion_notes }
		});
		if (res.error || !res.data) return actionFail(res.response.status, res.error, { form: 'report', completion_notes });
		return { reported: true };
	},
	cancel: async (event) => {
		const data = await event.request.formData();
		const reason = str(data, 'reason') as CancellationReason | undefined;
		if (!reason || !CANCELLATION_REASONS.some((r) => r.value === reason)) {
			return actionFail(400, { error_code: 'invalid_reason', message: 'Pick a reason.' }, { form: 'cancel', field: 'reason' });
		}
		const { walks } = await api(event);
		const res = await walks.POST('/walks/{walk_id}/cancel', {
			params: { path: { walk_id: event.params.walk_id } },
			body: { reason }
		});
		if (res.response.status === 409) {
			const notice = await raceNotice(walks, event.params.walk_id, 'cancel');
			if (notice) return { notice };
		}
		if (res.error || !res.data) return actionFail(res.response.status, res.error, { form: 'cancel' });
		afterAction(event);
	}
};

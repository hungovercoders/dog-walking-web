import { redirect } from '@sveltejs/kit';
import { clerkClient } from 'svelte-clerk/server';
import { env } from '$env/dynamic/private';
import { CLOSE_WORDS } from '$lib/ui/account';
import { actionFail, api, str } from '$lib/server/api';
import type { Actions } from './$types';

export const actions: Actions = {
	close: async (event) => {
		const data = await event.request.formData();
		if (str(data, 'confirm')?.toLowerCase() !== CLOSE_WORDS) {
			return actionFail(400, { error_code: 'not_confirmed', message: `Type “${CLOSE_WORDS}” to confirm. Nothing was deleted.` });
		}
		const { userId } = event.locals.auth();
		const { clients } = await api(event);
		const res = await clients.DELETE('/account', { params: { query: { confirm: 'delete_everything' } } });
		if (res.error) return actionFail(res.response.status, res.error);

		// The records are gone: from here on nothing may look like a failure to
		// delete them. A sign-in left behind holds no client's details, and the
		// page says how to remove it.
		let signInLeft = false;
		if (!env.API_DEV_BEARER && userId) {
			try {
				await clerkClient.users.deleteUser(userId);
			} catch (err) {
				console.error('account closed, but its sign-in was not deleted:', err instanceof Error ? err.message : err);
				signInLeft = true;
			}
		}
		redirect(303, signInLeft ? '/account/closed?sign-in=left' : '/account/closed');
	}
};

import type { ClientsApi } from '$lib/api';
import { loadError } from './api';

/** Every dog and client of the walker, for joining walks to who and where.
 * Archived ones are included, so past walks keep their names; anything that
 * offers a choice leaves them out (`dogsByClient`). */
export async function loadRoster(clients: ClientsApi) {
	const [dogsRes, clientsRes] = await Promise.all([
		clients.GET('/dogs', { params: { query: { include_archived: true } } }),
		clients.GET('/clients', { params: { query: { include_archived: true } } })
	]);
	if (dogsRes.error || !dogsRes.data) loadError(dogsRes.response.status, dogsRes.error);
	if (clientsRes.error || !clientsRes.data) loadError(clientsRes.response.status, clientsRes.error);
	return { dogs: dogsRes.data.dogs, clients: clientsRes.data.clients };
}

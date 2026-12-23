import createClient from 'openapi-fetch';
import type { paths as ClientsPaths, components as ClientsComponents } from './generated/clients';

export type Client = ClientsComponents['schemas']['Client'];
export type Dog = ClientsComponents['schemas']['Dog'];
export type CreateClientRequest = ClientsComponents['schemas']['CreateClientRequest'];
export type UpdateClientRequest = ClientsComponents['schemas']['UpdateClientRequest'];
export type CreateDogRequest = ClientsComponents['schemas']['CreateDogRequest'];
export type UpdateDogRequest = ClientsComponents['schemas']['UpdateDogRequest'];

export type Caution = NonNullable<Dog['cautions']>[number];

/** The closed list the contract declares, with the walker-facing label. */
export const CAUTIONS: readonly { value: Caution; label: string }[] = [
	{ value: 'reactive_to_dogs', label: 'Reactive to dogs' },
	{ value: 'reactive_to_people', label: 'Reactive to people' },
	{ value: 'escape_risk', label: 'Escape risk' },
	{ value: 'pulls_on_lead', label: 'Pulls on lead' },
	{ value: 'senior', label: 'Senior' },
	{ value: 'medical', label: 'Medical' }
];

export type ClientsApi = ReturnType<typeof createClientsApi>;

/**
 * A typed client for the Clients API (clients/v2.0.0). Every call carries the
 * walker's bearer token; the API scopes every record to that walker.
 */
export function createClientsApi(baseUrl: string, token: string, fetchImpl: typeof fetch = fetch) {
	return createClient<ClientsPaths>({
		baseUrl,
		fetch: fetchImpl,
		headers: { Authorization: `Bearer ${token}` }
	});
}

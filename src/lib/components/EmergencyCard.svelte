<script lang="ts">
	import type { Client } from '$lib/api';
	import Icon from '$lib/ui/Icon.svelte';
	import { dialable } from '$lib/ui/clients';

	/** Who to ring when something goes wrong. Renders nothing when neither is known. */
	let { client, showName = false }: { client: Client; showName?: boolean } = $props();
	const known = $derived(client.vet_name || client.vet_phone || client.emergency_contact_name || client.emergency_contact_phone);
</script>

{#if known}
	<section class="card" aria-label="In an emergency{showName ? `, ${client.name}` : ''}">
		<h3>In an emergency{#if showName}<span class="meta"> · {client.name}</span>{/if}</h3>
		{#if client.vet_name || client.vet_phone}<div><span class="meta">Vet</span> {[client.vet_name, client.vet_phone].filter(Boolean).join(', ')}</div>{/if}
		{#if client.emergency_contact_name || client.emergency_contact_phone}
			<div><span class="meta">Contact</span> {[client.emergency_contact_name, client.emergency_contact_phone].filter(Boolean).join(', ')}</div>
		{/if}
		<div class="actions">
			{#if client.vet_phone}<a class="button secondary" href="tel:{dialable(client.vet_phone)}"><Icon name="phone" />Call vet</a>{/if}
			{#if client.emergency_contact_phone}
				<a class="button secondary" href="tel:{dialable(client.emergency_contact_phone)}"><Icon name="phone" />Call {client.emergency_contact_name || 'emergency contact'}</a>
			{/if}
		</div>
	</section>
{/if}

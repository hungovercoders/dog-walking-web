<script lang="ts">
	import Icon from './Icon.svelte';
	import { LIMITS } from './limits';

	/** The optional details of a client, shared by the add and edit forms. */
	type Field = 'email' | 'phone' | 'address' | 'notes' | 'vet_name' | 'vet_phone' | 'emergency_contact_name' | 'emergency_contact_phone';
	let { values }: { values: Partial<Record<Field, string>> } = $props();
	const hasMore = $derived(
		Boolean(values.vet_name || values.vet_phone || values.emergency_contact_name || values.emergency_contact_phone)
	);
</script>

<label>Email <input name="email" type="email" maxlength={LIMITS.email} autocomplete="off" value={values.email ?? ''} /></label>
<label>Phone <input name="phone" type="tel" maxlength={LIMITS.phone} autocomplete="off" value={values.phone ?? ''} /></label>
<label>Address <input name="address" maxlength={LIMITS.address} autocomplete="off" value={values.address ?? ''} /></label>
<label>Notes <textarea name="notes" maxlength={LIMITS.notes} placeholder="Access, keys, preferences">{values.notes ?? ''}</textarea></label>
<details class="collapse" open={hasMore}>
	<summary><span>Vet and emergency contact</span><span class="chev"><Icon name="right" /></span></summary>
	<div class="collapse-body more">
		<label>Vet <input name="vet_name" maxlength={LIMITS.name} autocomplete="off" placeholder="The practice’s name" value={values.vet_name ?? ''} /></label>
		<label>Vet’s phone <input name="vet_phone" type="tel" maxlength={LIMITS.phone} autocomplete="off" value={values.vet_phone ?? ''} /></label>
		<label>Emergency contact <input name="emergency_contact_name" maxlength={LIMITS.name} autocomplete="off" value={values.emergency_contact_name ?? ''} /></label>
		<label>Emergency contact’s phone <input name="emergency_contact_phone" type="tel" maxlength={LIMITS.phone} autocomplete="off" value={values.emergency_contact_phone ?? ''} /></label>
	</div>
</details>

<style>
	.more { display: grid; gap: var(--space-3); padding-top: var(--space-3); }
</style>

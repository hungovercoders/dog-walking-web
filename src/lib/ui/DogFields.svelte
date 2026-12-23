<script lang="ts">
	import { CAUTIONS } from '$lib/api';
	import { LIMITS } from './limits';

	/** The optional details of a dog, shared by the add and edit forms. */
	interface Values {
		breed?: string;
		date_of_birth?: string;
		cautions?: readonly string[];
		notes?: string;
	}
	let { values, today }: { values: Values; today: string } = $props();
</script>

<label>Breed <input name="breed" maxlength={LIMITS.name} value={values.breed ?? ''} /></label>
<label>Date of birth <input name="date_of_birth" type="date" max={today} value={values.date_of_birth ?? ''} /></label>
<fieldset>
	<legend>Watch out for</legend>
	<div class="chips">
		{#each CAUTIONS as c (c.value)}
			<label><input type="checkbox" name="cautions" value={c.value} checked={values.cautions?.includes(c.value)} />{c.label}</label>
		{/each}
	</div>
</fieldset>
<label>Notes <textarea name="notes" maxlength={LIMITS.notes} placeholder="Temperament, health, anything else to know">{values.notes ?? ''}</textarea></label>

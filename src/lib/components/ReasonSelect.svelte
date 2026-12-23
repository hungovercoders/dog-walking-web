<script lang="ts">
	import { CANCELLATION_REASONS } from '$lib/api';
</script>

<label>Reason
	<select name="reason" required>
		{#each CANCELLATION_REASONS as r (r.value)}<option value={r.value}>{r.label}</option>{/each}
	</select>
</label>

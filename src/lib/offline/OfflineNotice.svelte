<script lang="ts">
	import { page } from '$app/state';
	import { formatTime } from '$lib/api';
	import Icon from '$lib/ui/Icon.svelte';
	import { connection } from './connection.svelte';

	// Pages that can be read offline say when they were loaded.
	const loaded = $derived(page.data.serverNow as number | undefined);
</script>

<div aria-live="polite">
	{#if connection.offline}
		<div class="callout warn offline">
			<Icon name="alert" />
			<div>
				<strong>Offline{#if loaded}, last updated {formatTime(new Date(loaded).toISOString(), page.data.locale, page.data.tz)}{/if}</strong>
				<div>Starting, completing, cancelling or changing anything needs a connection.</div>
			</div>
		</div>
	{/if}
</div>

<style>
	.offline { margin-bottom: var(--space-3); }
</style>

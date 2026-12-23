<script lang="ts">
	import Icon from './Icon.svelte';

	/** Goes after the form's own button, so that pressing Enter checks again
	 * instead of booking over the clash. */
	let { message, walkIds, action }: { message: string; walkIds: string; action: string } = $props();
</script>

<div class="callout warn" role="alert">
	<Icon name="alert" />
	<div>
		<p>{message}</p>
		<button class="secondary" name="accept_overlap" value={walkIds}>{action}</button>
	</div>
</div>

<style>
	p { margin: 0 0 var(--space-2); }
</style>

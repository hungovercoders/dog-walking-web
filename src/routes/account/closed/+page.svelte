<script lang="ts">
	import type { PageData } from './$types';

	let { data }: { data: PageData } = $props();
</script>

<svelte:head><title>Account closed · Dog Walking</title></svelte:head>

<h1>Your account is closed</h1>
<p>Your clients, dogs, walks and walk history have been deleted.</p>
{#if data.signInLeft}
	<p>
		Your sign-in could not be removed. It holds only your own name and email address. To remove it, open the menu under
		your picture at the top of the page, choose Manage account, then Security, then Delete account.
	</p>
{:else}
	<p>Your sign-in has been removed too.</p>
{/if}

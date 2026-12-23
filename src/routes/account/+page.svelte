<script lang="ts">
	import { enhance } from '$app/forms';
	import Icon from '$lib/ui/Icon.svelte';
	import { CLOSE_WORDS } from '$lib/ui/account';
	import { feedback } from '$lib/ui/enhance';
	import type { ActionData } from './$types';

	let { form }: { form: ActionData } = $props();
</script>

<svelte:head><title>Your account · Dog Walking</title></svelte:head>

<h1>Your account</h1>

<h2 class="section-label">Your records</h2>
<section class="card stack-sm">
	<p>Download every client, dog and walk you have here, archived ones included, as one file. It holds addresses and access notes, so keep it somewhere safe.</p>
	<div class="actions"><a class="button secondary" href="/account/export" download data-sveltekit-reload><Icon name="download" />Download a copy</a></div>
</section>

<h2 class="section-label">Close your account</h2>
<section class="card stack-sm">
	<p>
		This deletes your clients, dogs, walks and walk history, and your sign-in. It happens straight away and cannot be
		undone, so download a copy first if you may need one. Backups can hold deleted details for up to 30 days more.
	</p>
	{#if form?.message}<p class="problem" id="close-error" role="alert">{form.message}</p>{/if}
	<form class="stack" method="POST" action="?/close" use:enhance={feedback()}>
		<label>Type “{CLOSE_WORDS}” to confirm
			<input name="confirm" autocomplete="off" autocapitalize="none" required aria-invalid={form?.message ? 'true' : undefined} aria-describedby={form?.message ? 'close-error' : undefined} />
		</label>
		<div class="actions"><button class="danger solid"><Icon name="alert" />Delete everything</button></div>
	</form>
</section>

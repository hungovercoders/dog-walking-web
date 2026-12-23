<script lang="ts">
	import Icon from '$lib/ui/Icon.svelte';
	import { mailtoLink, smsLink, type WalkUpdate } from '$lib/ui/summary';
	import { toasts } from '$lib/ui/toasts.svelte';

	/** The walker's own messaging app does the sending; this only fills it in. */
	let { update }: { update: WalkUpdate } = $props();

	// Starts from the built text, follows it if the report changes, and holds the walker's edits.
	let text = $derived(update.text);
	// Known only in the browser. Without JavaScript the links below still work.
	let canShare = $state(false);
	let canCopy = $state(false);
	$effect(() => {
		canShare = typeof navigator.share === 'function';
		canCopy = !canShare && Boolean(navigator.clipboard);
	});

	async function share() {
		try {
			await navigator.share({ text });
		} catch (e) {
			// Closing the share sheet is not a failure.
			if ((e as Error).name !== 'AbortError') toasts.push({ kind: 'error', text: 'Couldn’t open sharing. Try Text or Email.' });
		}
	}
	async function copy() {
		try {
			await navigator.clipboard.writeText(text);
			toasts.push({ kind: 'ok', text: 'Copied' });
		} catch {
			toasts.push({ kind: 'error', text: 'Couldn’t copy. Select the text and copy it.' });
		}
	}
</script>

<details class="collapse section">
	<summary><span><Icon name="message" /> Send update to {update.client.name}</span><span class="chev"><Icon name="right" /></span></summary>
	<div class="collapse-body stack-sm">
		{#if update.reportLeftOut}
			<div class="callout"><Icon name="info" /><span>Your report mentions someone else on this walk, so it isn’t included.</span></div>
		{/if}
		<label>Message <textarea rows="3" bind:value={text}></textarea></label>
		<div class="actions">
			{#if canShare}<button type="button" onclick={share}><Icon name="message" />Share</button>{/if}
			{#if update.client.phone}<a class="button secondary" href={smsLink(update.client.phone, text)}><Icon name="message" />Text</a>{/if}
			{#if update.client.email}<a class="button secondary" href={mailtoLink(update.client.email, 'Your dog’s walk', text)}><Icon name="mail" />Email</a>{/if}
			{#if canCopy}<button type="button" class="secondary" onclick={copy}>Copy</button>{/if}
		</div>
	</div>
</details>

<style>
	.section { margin: var(--space-3) 0; }
</style>

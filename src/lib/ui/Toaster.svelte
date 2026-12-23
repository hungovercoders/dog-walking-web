<script lang="ts">
	import { enhance } from '$app/forms';
	import { page } from '$app/state';
	import { feedback } from './enhance';
	import Icon from './Icon.svelte';
	import { toasts } from './toasts.svelte';
</script>

<!-- Always in the DOM, so screen readers are listening before the first toast. -->
<div class="toaster" role="status" aria-live="polite">
	{#each toasts.items as toast (toast.id)}
		<div class="toast {toast.kind}">
			<Icon name={toast.kind === 'ok' ? 'check' : 'alert'} />
			<span>{toast.text}</span>
			{#if toast.undo}
				<!-- Dismissed first, so that "Undone" replaces it. -->
				<form method="POST" action="{toast.undo}&redirect_to={encodeURIComponent(page.url.pathname + page.url.search)}" use:enhance={feedback({ success: 'Undone', toastErrors: true, after: () => toasts.dismiss(toast.id) })}>
					<button class="toast-action">Undo</button>
				</form>
			{/if}
		</div>
	{/each}
</div>

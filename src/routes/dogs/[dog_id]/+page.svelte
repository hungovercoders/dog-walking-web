<script lang="ts">
	import { enhance } from '$app/forms';
	import { formatAge, formatBirthDate } from '$lib/api';
	import { LIMITS } from '$lib/ui/limits';
	import Icon from '$lib/ui/Icon.svelte';
	import WalkHistory from '$lib/components/WalkHistory.svelte';
	import DogFields from '$lib/ui/DogFields.svelte';
	import DogAvatar from '$lib/ui/DogAvatar.svelte';
	import { cautionLabels } from '$lib/ui/cautions';
	import { feedback } from '$lib/ui/enhance';
	import { joinMeta } from '$lib/ui/format';
	import type { ActionData, PageData } from './$types';

	let { data, form }: { data: PageData; form: ActionData } = $props();
	const v = $derived((form?.values ?? {}) as Record<string, string | undefined> & { cautions?: string[] });
	const failedForm = $derived(v.form);
	const nameInvalid = $derived(failedForm === 'update' && v.field === 'name');
	const dog = $derived(data.dog);
	const cautions = $derived(cautionLabels(dog));
	const meta = $derived(
		joinMeta(
			dog.breed,
			dog.date_of_birth && formatBirthDate(dog.date_of_birth, data.locale),
			dog.date_of_birth && formatAge(dog.date_of_birth, data.today)
		)
	);
</script>

<svelte:head><title>{dog.name} · Dog Walking</title></svelte:head>

{#if data.owner}
	<a class="back" href="/clients/{data.owner.client_id}"><Icon name="left" />{data.owner.name}</a>
{:else}
	<a class="back" href="/clients"><Icon name="left" />Clients</a>
{/if}
<div class="dog-head">
	<DogAvatar name={dog.name} id={dog.dog_id} />
	<div>
		<h1>{dog.name}</h1>
		{#if meta}<div class="meta">{meta}</div>{/if}
	</div>
</div>

{#if dog.archived_at}
	<div class="callout">
		<Icon name="info" />
		<div>
			<p class="archived">Archived. {data.owner?.archived_at ? `Restore ${data.owner.name} to bring ${dog.name} back.` : 'Not offered when you schedule a walk.'}</p>
			{#if !data.owner?.archived_at}
				<form method="POST" action="?/restore" use:enhance={feedback({ success: 'Dog restored' })}><button class="secondary">Restore</button></form>
			{/if}
		</div>
	</div>
{/if}

{#if dog.notes || cautions.length}
	<div class="callout warn">
		<Icon name="alert" />
		<div>
			<strong>{cautions.length ? cautions.join(', ') : 'Notes'}</strong>
			{#if dog.notes}<p class="notes">{dog.notes}</p>{/if}
		</div>
	</div>
{/if}

{#if form?.message && failedForm !== 'delete' && failedForm !== 'archive' && !nameInvalid}<p class="problem" role="alert">{form.message}</p>{/if}

<section class="card">
	<h2 class="form-title">Details</h2>
	<form class="stack" method="POST" action="?/update" use:enhance={feedback({ success: 'Saved', reset: false })}>
		<label>
			Name
			<input
				name="name" maxlength={LIMITS.name}
				required
				value={v.name ?? dog.name}
				aria-invalid={nameInvalid ? 'true' : undefined}
				aria-describedby={nameInvalid ? 'dog-name-error' : undefined}
			/>
			{#if nameInvalid}<span class="field-error" id="dog-name-error"><Icon name="alert" />{form?.message}</span>{/if}
		</label>
		<DogFields today={data.today} values={failedForm === 'update' ? v : dog} />
		<div class="actions"><button>Save</button></div>
	</form>
</section>

<WalkHistory {...data.history} scheduleHref={dog.archived_at ? undefined : `/walks/new?dog_id=${dog.dog_id}`} />

{#if !dog.archived_at}
	<section class="archive" aria-labelledby="archive">
		<h2 id="archive">Not walking {dog.name} any more?</h2>
		<p class="meta">Archiving takes {dog.name} off your lists and keeps their record. You can restore them at any time.</p>
		{#if form?.message && failedForm === 'archive'}<p class="problem" role="alert">{form.message}</p>{/if}
		<form method="POST" action="?/archive" use:enhance={feedback({ success: 'Dog archived' })}><button class="secondary">Archive dog</button></form>
	</section>
{/if}

<section class="danger-zone" aria-labelledby="danger-zone">
	<h2 id="danger-zone">Danger zone</h2>
	{#if form?.message && failedForm === 'delete'}<p class="problem" role="alert">{form.message}</p>{/if}
	<form method="POST" action="?/delete" use:enhance={feedback({ confirm: `Delete ${dog.name} permanently? This cannot be undone.`, success: 'Dog deleted' })}>
		<button class="danger"><Icon name="trash" />Delete permanently</button>
	</form>
	<p class="meta">Past walks will show “Unknown dog”. A dog booked on an open walk can’t be deleted until that walk is completed or cancelled.</p>
</section>

<style>
	.dog-head {
		display: flex;
		align-items: center;
		gap: var(--space-3);
		margin-bottom: var(--space-3);
	}
	.dog-head h1 {
		margin: 0;
	}
	.notes {
		margin: var(--space-1) 0 0;
		white-space: pre-line;
	}
	.archived { margin: 0 0 var(--space-2); }
	.archive { margin-top: var(--space-5); }
	.form-title {
		margin: 0 0 var(--space-3);
	}
	.danger-zone {
		margin-top: var(--space-6);
		padding-top: var(--space-2);
		border-top: 1px solid var(--line);
	}
</style>

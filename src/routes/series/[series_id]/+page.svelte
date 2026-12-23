<script lang="ts">
	import { enhance } from '$app/forms';
	import { formatDateTime, formatDuration, formatShortDay, WEEKDAYS } from '$lib/api';
	import ReasonSelect from '$lib/components/ReasonSelect.svelte';
	import Icon from '$lib/ui/Icon.svelte';
	import { feedback } from '$lib/ui/enhance';
	import { LIMITS } from '$lib/ui/limits';
	import { buildRoster, dogsByClient, walkParty } from '$lib/ui/roster';
	import { hasEnded, weekdayLabel, weekdaysLine } from '$lib/ui/series';
	import type { ActionData, PageData } from './$types';

	let { data, form }: { data: PageData; form: ActionData } = $props();

	type Values = {
		form?: string;
		from?: string;
		to?: string;
		weekdays?: string[];
		start_time?: string;
		duration_minutes?: string;
		dog_ids?: string[];
		notes?: string;
		end_date?: string;
	};
	const series = $derived(data.series);
	const roster = $derived(buildRoster(data.dogs, data.clients));
	const names = $derived(walkParty(series, roster).dogs.map((d) => d.name).join(', '));
	const groups = $derived(dogsByClient(roster));
	const ended = $derived(hasEnded(series, data.today));
	const day = (key: string) => formatShortDay(key, data.locale);

	/** What a form held when it was sent back. */
	const failed = $derived((form && 'values' in form ? form.values : {}) as Values);
	const held = (name: string): Values => (failed.form === name ? failed : {});
	const edit = $derived({
		weekdays: series.weekdays as string[],
		start_time: series.start_time,
		duration_minutes: String(series.duration_minutes),
		dog_ids: series.dog_ids,
		notes: series.notes ?? '',
		end_date: series.end_date ?? '',
		from: data.from,
		...held('update')
	});

	let changing = $state(false);
	let pausing = $state(false);
	let ending = $state(false);
	$effect(() => {
		if (failed.form === 'update') changing = true;
		if (failed.form === 'pause') pausing = true;
		if (failed.form === 'end') ending = true;
	});
</script>

{#snippet problem(name: string)}
	{#if form && 'message' in form && form.message && failed.form === name}<p class="problem" role="alert">{form.message}</p>{/if}
{/snippet}

<svelte:head><title>{names}, every week · Dog Walking</title></svelte:head>

<a class="back" href="/series"><Icon name="left" />Repeating walks</a>
<h1>{weekdaysLine(series.weekdays, data.locale)} at {series.start_time}</h1>

<section class="card stack-sm">
	<div><strong>{formatDuration(series.duration_minutes)}</strong> with {names}</div>
	{#if series.notes}<p class="notes">{series.notes}</p>{/if}
	<div class="meta">
		{#if ended}Ended {day(series.end_date!)}{:else if series.end_date}Until {day(series.end_date)}{:else}Until you end it{/if}
	</div>
	{#each series.pauses as pause (pause.from)}
		<div class="row between pause">
			<span><Icon name="calendar" /> No walks {pause.from === pause.to ? `on ${day(pause.from)}` : `from ${day(pause.from)} to ${day(pause.to)}`}</span>
			<form method="POST" action="?/resume" use:enhance={feedback({ success: 'Walks booked again', toastErrors: true })}>
				<input type="hidden" name="from" value={pause.from} />
				<button class="secondary">Remove{series.pauses.at(-1) === pause ? '' : ' this and later pauses'}</button>
			</form>
		</div>
	{/each}
	{@render problem('resume')}
</section>

<h2 class="section-label">Next walks</h2>
{#if data.upcoming.length}
	<ul class="card upcoming">
		{#each data.upcoming as walk (walk.walk_id)}
			<li><a href="/walks/{walk.walk_id}">{formatDateTime(walk.scheduled_at, data.locale, data.tz)}</a></li>
		{/each}
	</ul>
{:else}
	<p class="meta">None booked.</p>
{/if}

{#if !ended}
	<details class="collapse section" bind:open={changing}>
		<summary><span><Icon name="edit" /> Change this and later walks</span><span class="chev"><Icon name="right" /></span></summary>
		<div class="collapse-body">
			{@render problem('update')}
			<form class="stack" method="POST" action="?/update" use:enhance={feedback({ success: 'Walks updated', reset: false, after: (r) => { if (r.type === 'success') changing = false; } })}>
				<label>From <input type="date" name="from" required value={edit.from} /></label>
				<fieldset>
					<legend>On</legend>
					<div class="chips">
						{#each WEEKDAYS as weekday (weekday)}
							<label><input type="checkbox" name="weekdays" value={weekday} checked={edit.weekdays.includes(weekday)} />{weekdayLabel(weekday, data.locale)}</label>
						{/each}
					</div>
				</fieldset>
				<label>Time <input type="time" name="start_time" required value={edit.start_time} /></label>
				<label>Duration (minutes) <input type="number" name="duration_minutes" min="1" max={LIMITS.duration} required value={edit.duration_minutes} /></label>
				<fieldset>
					<legend>Dogs</legend>
					{#each groups as group (group.client?.client_id ?? 'none')}
						<div class="meta">{group.client?.name ?? 'Other'}</div>
						{#each group.dogs as dog (dog.dog_id)}
							<label class="check"><input type="checkbox" name="dog_ids" value={dog.dog_id} checked={edit.dog_ids.includes(dog.dog_id)} />{dog.name}</label>
						{/each}
					{/each}
				</fieldset>
				<label>Notes <textarea name="notes" maxlength={LIMITS.notes}>{edit.notes}</textarea></label>
				<label>Until <input type="date" name="end_date" value={edit.end_date} /></label>
				<p class="meta">Walks already started or done stay as they are, and so does any walk you changed on its own.</p>
				<div class="actions"><button>Save changes</button></div>
			</form>
		</div>
	</details>

	<details class="collapse section" bind:open={pausing}>
		<summary><span><Icon name="calendar" /> Pause for a holiday</span><span class="chev"><Icon name="right" /></span></summary>
		<div class="collapse-body">
			{@render problem('pause')}
			<form class="stack" method="POST" action="?/pause" use:enhance={feedback({ success: 'Paused', after: (r) => { if (r.type === 'success') pausing = false; } })}>
				<label>First day without walks <input type="date" name="from" required value={held('pause').from ?? data.from} /></label>
				<label>Last day without walks <input type="date" name="to" required value={held('pause').to ?? ''} /></label>
				<ReasonSelect />
				<p class="meta">The walks in between are cancelled. Removing the pause books them again.</p>
				<div class="actions"><button>Pause</button></div>
			</form>
		</div>
	</details>

	<details class="collapse section" bind:open={ending}>
		<summary><span><Icon name="x" /> Cancel this and later walks</span><span class="chev"><Icon name="right" /></span></summary>
		<div class="collapse-body">
			{@render problem('end')}
			<form class="stack" method="POST" action="?/end" use:enhance={feedback({ success: 'Later walks cancelled', after: (r) => { if (r.type === 'success') ending = false; } })}>
				<label>From <input type="date" name="from" required value={held('end').from ?? data.from} /></label>
				<ReasonSelect />
				<p class="meta">Every walk from that day on is cancelled, and no more are booked. This cannot be undone.</p>
				<div class="actions"><button class="danger solid"><Icon name="x" />Cancel walks</button></div>
			</form>
		</div>
	</details>
{/if}

<style>
	.section { margin: var(--space-3) 0; }
	.notes { white-space: pre-line; }
	.upcoming { list-style: none; display: grid; }
	.upcoming a { display: flex; align-items: center; min-height: var(--target); }
	.pause { align-items: center; }
</style>

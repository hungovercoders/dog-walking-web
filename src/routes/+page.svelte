<script lang="ts">
	import WalkCard from '$lib/components/WalkCard.svelte';
	import EmptyState from '$lib/ui/EmptyState.svelte';
	import Icon from '$lib/ui/Icon.svelte';
	import { formatDay, formatShortDay, groupByDay, localDayKey } from '$lib/api';
	import { buildRoster } from '$lib/ui/roster';
	import { dayLine, daySummary, needsFinishing, nowOrNext, restOfDay, summaryText } from '$lib/ui/today';
	import { connection } from '$lib/offline/connection.svelte';
	import { isOpen } from '$lib/ui/walk';
	import type { PageData } from './$types';

	let { data }: { data: PageData } = $props();

	const roster = $derived(buildRoster(data.dogs, data.clients));
	const todays = $derived(data.walks.filter((w) => localDayKey(w.scheduled_at, data.tz) === data.today));
	const summary = $derived(daySummary(todays));
	const focus = $derived(nowOrNext(todays, data.overdue));
	const inProgress = $derived(focus?.status === 'in_progress');
	const unfinished = $derived(needsFinishing(data.overdue, focus));
	const focusIsToday = $derived(todays.some((w) => w.walk_id === focus?.walk_id));
	const rest = $derived(restOfDay(todays, focus));
	const comingUp = $derived(
		groupByDay(
			data.walks.filter((w) => localDayKey(w.scheduled_at, data.tz) !== data.today && isOpen(w.status)),
			data.tz
		)
	);

	// Keep today, and every walk shown for it, to read without a connection.
	$effect(() => {
		if (!data.walker) return;
		const shown = [...todays, ...data.overdue];
		connection.keepToday({
			walker: data.walker,
			day: data.today,
			paths: ['/', ...new Set(shown.map((w) => `/walks/${w.walk_id}`))],
			// The time, to ten minutes, so that "last updated" keeps up on a quiet day.
			content: JSON.stringify([Math.floor(data.serverNow / 600_000), data.walks, data.overdue, data.dogs, data.clients])
		});
	});
</script>

<svelte:head><title>Today · Dog Walking</title></svelte:head>

<div class="page-head">
	<h1>{formatDay(data.today, data.locale)}</h1>
	<a class="button" href="/walks/new?day={data.today}"><Icon name="plus" />Schedule</a>
</div>

{#if todays.length}
	<p class="summary"><strong>{summaryText(summary)}</strong></p>
{/if}

{#if focus && inProgress}
	<h2 class="section-label">Now</h2>
	<WalkCard walk={focus} {roster} hero overdue={!focusIsToday} />
{/if}

{#if unfinished.length}
	<h2 class="section-label">Needs finishing</h2>
	{#each unfinished as walk (walk.walk_id)}
		<WalkCard {walk} {roster} overdue />
	{/each}
{/if}

{#if !data.dogs.some((d) => !d.archived_at)}
	<EmptyState message="No dogs yet. Add a client and their dogs to start booking walks." href="/clients" action="Add a client" />
{:else if todays.length === 0}
	<EmptyState message="No walks today.">
		<div class="actions" style="justify-content: center">
			{#if comingUp.length}
				<a class="button secondary" href="/walks?week={comingUp[0].day}">Next walks: {formatShortDay(comingUp[0].day, data.locale)}</a>
			{/if}
			<a class="button" href="/walks/new?day={data.today}">Schedule a walk</a>
		</div>
	</EmptyState>
{:else}
	{#if focus && !inProgress}
		<h2 class="section-label">Next</h2>
		<WalkCard walk={focus} {roster} hero />
	{/if}

	{#if rest.length}
		<h2 class="section-label">{focusIsToday ? 'Rest of today' : 'Today'}</h2>
		{#each rest as walk (walk.walk_id)}
			<WalkCard {walk} {roster} />
		{/each}
	{/if}
{/if}

{#if comingUp.length}
	<h2 class="section-label">Coming up</h2>
	{#each comingUp as group (group.day)}
		<details class="collapse coming-up">
			<summary>
				<span><strong>{formatShortDay(group.day, data.locale)}</strong> <span class="meta">· {dayLine(group.items)}</span></span>
				<span class="chev"><Icon name="right" /></span>
			</summary>
			<div class="collapse-body">
				{#each group.items as walk (walk.walk_id)}
					<WalkCard {walk} {roster} />
				{/each}
			</div>
		</details>
	{/each}
{/if}

<style>
	.coming-up { margin: var(--space-2) 0; }
</style>

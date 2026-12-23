<script lang="ts">
	import EmptyState from '$lib/ui/EmptyState.svelte';
	import Icon from '$lib/ui/Icon.svelte';
	import { formatDuration, formatShortDay } from '$lib/api';
	import { joinMeta } from '$lib/ui/format';
	import { buildRoster, walkParty } from '$lib/ui/roster';
	import { weekdaysLine } from '$lib/ui/series';
	import type { PageData } from './$types';

	let { data }: { data: PageData } = $props();

	const roster = $derived(buildRoster(data.dogs, data.clients));
	const names = (dog_ids: string[]) => walkParty({ dog_ids }, roster).dogs.map((d) => d.name).join(', ');
</script>

<svelte:head><title>Repeating walks · Dog Walking</title></svelte:head>

<a class="back" href="/walks"><Icon name="left" />Walks</a>
<div class="page-head">
	<h1>Repeating walks</h1>
	<a class="button" href="/walks/new?repeat=1"><Icon name="plus" />Add</a>
</div>

{#each data.series as s (s.series_id)}
	<article class="card">
		<h2 class="name"><a class="stretched" href="/series/{s.series_id}">{names(s.dog_ids)}</a></h2>
		<div>{weekdaysLine(s.weekdays, data.locale)} at {s.start_time}</div>
		<div class="meta">
			{joinMeta(
				formatDuration(s.duration_minutes),
				s.start_date > data.today && `From ${formatShortDay(s.start_date, data.locale)}`,
				s.end_date && `Until ${formatShortDay(s.end_date, data.locale)}`,
				s.pauses.length > 0 && 'Has a pause'
			)}
		</div>
	</article>
{:else}
	<EmptyState message="No repeating walks. Book one to stop booking the same walk every week." href="/walks/new?repeat=1" action="Add a repeating walk" />
{/each}

<style>
	.name { font-size: var(--text-base); margin: 0; }
</style>

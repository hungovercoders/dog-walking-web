<script lang="ts">
	import { page } from '$app/state';
	import { formatDateTime, formatDuration, type Walk } from '$lib/api';
	import Icon from '$lib/ui/Icon.svelte';
	import Status from '$lib/ui/Status.svelte';
	import { joinMeta } from '$lib/ui/format';

	interface Props {
		next: Walk | null;
		recent: Walk[];
		showMore: number | null;
		/** Dog names by id, to say who was on each walk; leave out when it is always the same dog. */
		names?: Record<string, string>;
		/** Where Schedule goes, or undefined when nothing can be booked. */
		scheduleHref?: string;
	}
	let { next, recent, showMore, names = {}, scheduleHref }: Props = $props();
	const who = (walk: Walk) => walk.dog_ids.map((id) => names[id]).filter(Boolean).join(', ');
</script>

{#snippet row(walk: Walk)}
	<article class="card" class:quiet={walk.status === 'completed' || walk.status === 'cancelled'}>
		<div class="row between">
			<h3><a class="stretched" href="/walks/{walk.walk_id}">{formatDateTime(walk.scheduled_at, page.data.locale, page.data.tz)}</a></h3>
			<Status status={walk.status} />
		</div>
		<div class="meta">{joinMeta(formatDuration(walk.duration_minutes), who(walk))}</div>
		{#if walk.completion_notes}<div class="meta">How it went: {walk.completion_notes}</div>{/if}
	</article>
{/snippet}

<div class="row between head">
	<h2>Walks</h2>
	{#if scheduleHref}<a class="button secondary" href={scheduleHref}><Icon name="plus" />Schedule</a>{/if}
</div>
{#if next}
	<h3 class="section-label">{next.status === 'in_progress' ? 'Now' : 'Next walk'}</h3>
	{@render row(next)}
{/if}
{#if recent.length}
	<h3 class="section-label">Recent walks</h3>
	{#each recent as walk (walk.walk_id)}{@render row(walk)}{/each}
	{#if showMore}<p><a href="?walks={showMore}" data-sveltekit-noscroll>Show more</a></p>{/if}
{:else if !next}
	<p class="empty">No walks yet.</p>
{/if}

<style>
	.head { margin-top: var(--space-4); }
	.head h2 { margin: 0; }
	p a { display: inline-flex; align-items: center; min-height: var(--target); }
</style>

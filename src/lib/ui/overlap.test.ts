import { describe, expect, it } from 'vitest';
import type { Client, Dog, Walk } from '$lib/api';
import { clashMessage, clashWindow, findClashes } from './overlap';
import { buildRoster } from './roster';

const walk = (walk_id: string, scheduled_at: string, duration_minutes = 45, over: Partial<Walk> = {}): Walk => ({
	walk_id,
	scheduled_at,
	duration_minutes,
	dog_ids: ['biscuit'],
	status: 'scheduled',
	created_at: '2026-10-01T09:00:00Z',
	...over
});
const booking = (scheduled_at: string, duration_minutes = 45, dog_ids = ['rex']) => ({ scheduled_at, duration_minutes, dog_ids });
const ids = (clashes: ReturnType<typeof findClashes>) => clashes.map((c) => c.walk.walk_id);

const nine = walk('nine', '2026-10-22T09:00:00Z');

describe('findClashes', () => {
	it('finds walks that start before the other ends, on either side', () => {
		expect(ids(findClashes(booking('2026-10-22T09:30:00Z'), [nine]))).toEqual(['nine']);
		expect(ids(findClashes(booking('2026-10-22T08:30:00Z'), [nine]))).toEqual(['nine']);
		expect(ids(findClashes(booking('2026-10-22T08:00:00Z', 180), [nine]))).toEqual(['nine']);
		expect(ids(findClashes(booking('2026-10-22T09:10:00Z', 5), [nine]))).toEqual(['nine']);
	});

	it('allows back-to-back walks', () => {
		expect(findClashes(booking('2026-10-22T09:45:00Z'), [nine])).toEqual([]);
		expect(findClashes(booking('2026-10-22T08:15:00Z'), [nine])).toEqual([]);
	});

	it('ignores closed walks and the walk being moved, but not one in progress', () => {
		const at = '2026-10-22T09:00:00Z';
		const others = [walk('done', at, 45, { status: 'completed' }), walk('off', at, 45, { status: 'cancelled' }), walk('on', at, 45, { status: 'in_progress' })];
		expect(ids(findClashes({ ...booking(at), walk_id: 'nine' }, [nine, ...others]))).toEqual(['on']);
	});

	it('says which dogs would be on both, earliest walk first', () => {
		const later = walk('later', '2026-10-22T09:50:00Z', 30, { dog_ids: ['rex', 'mango'] });
		const clashes = findClashes(booking('2026-10-22T09:00:00Z', 60, ['mango']), [later, nine]);
		expect(clashes.map((c) => [c.walk.walk_id, c.sharedDogIds])).toEqual([['nine', []], ['later', ['mango']]]);
	});

	it('looks far enough back for a long walk under way', () => {
		const long = walk('long', '2026-10-21T10:00:00Z', 24 * 60);
		const wanted = booking('2026-10-22T09:30:00Z');
		const { from, to } = clashWindow(wanted);
		expect(ids(findClashes(wanted, [long]))).toEqual(['long']);
		expect(from <= new Date(long.scheduled_at).toISOString()).toBe(true);
		expect(to).toBe('2026-10-22T10:15:00.000Z');
	});
});

describe('clashMessage', () => {
	const alice: Client = { client_id: 'a', name: 'Alice', created_at: '2026-10-01T09:00:00Z' };
	const dog = (dog_id: string, name: string): Dog => ({ dog_id, client_id: 'a', name, created_at: '2026-10-01T09:00:00Z' });
	const roster = buildRoster([dog('biscuit', 'Biscuit'), dog('rex', 'Rex')], [alice]);
	const say = (b: ReturnType<typeof booking>, walks: Walk[]) => clashMessage(findClashes(b, walks), b, roster, 'en-GB', 'Europe/London');

	it('names the walk in the walker’s own time', () => {
		expect(say(booking('2026-10-22T09:30:00Z'), [nine])).toBe('Overlaps your 10:00 walk with Biscuit.');
	});
	it('is firmer when the same dog is on both', () => {
		expect(say(booking('2026-10-22T09:30:00Z', 45, ['biscuit']), [nine])).toBe(
			'Biscuit is already booked at that time: this overlaps your 10:00 walk with Biscuit.'
		);
	});
	it('names the day of a walk that began the day before', () => {
		const late = walk('late', '2026-10-21T22:30:00Z', 60, { dog_ids: ['rex', 'gone'] });
		expect(say(booking('2026-10-21T23:10:00Z', 30, ['biscuit']), [late])).toMatch(/Wed.* 21 Oct.*23:30 walk with Rex and a removed dog\.$/);
	});
});

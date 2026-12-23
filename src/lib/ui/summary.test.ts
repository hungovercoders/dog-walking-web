import { describe, expect, it } from 'vitest';
import type { Client, Dog, Walk } from '$lib/api';
import { buildRoster, walkParty } from './roster';
import { mailtoLink, smsLink, walkUpdates } from './summary';

const created_at = '2026-10-01T09:00:00Z';
const clients: Client[] = [
	{ client_id: 'alice', name: 'Alice Ahmed', created_at },
	{ client_id: 'ben', name: 'Ben Brooks', created_at }
];
const dogs: Dog[] = [
	{ dog_id: 'rex', client_id: 'alice', name: 'Rex', created_at },
	{ dog_id: 'biscuit', client_id: 'alice', name: 'Biscuit', created_at },
	{ dog_id: 'mango', client_id: 'ben', name: 'Mango', created_at }
];
const done: Walk = {
	walk_id: 'w',
	scheduled_at: '2026-10-22T08:00:00Z',
	duration_minutes: 60,
	dog_ids: ['biscuit'],
	status: 'completed',
	notes: 'Key safe 1234',
	completion_notes: 'Found a stick.',
	started_at: '2026-10-22T08:02:00Z',
	completed_at: '2026-10-22T08:47:00Z',
	created_at
};
const updates = (over: Partial<Walk> = {}, today = '2026-10-22') => {
	const walk = { ...done, ...over };
	return walkUpdates(walk, walkParty(walk, buildRoster(dogs, clients)), { locale: 'en-GB', tz: 'Europe/London', today });
};

describe('walkUpdates', () => {
	it('says how long the walk really took, when, and how it went', () => {
		expect(updates()[0].text).toBe('Biscuit had a 45 min walk today, 09:02 to 09:47. Found a stick.');
	});

	it('gives the booked length and no times when the walk was completed without being started', () => {
		expect(updates({ started_at: undefined, completion_notes: undefined })[0].text).toBe('Biscuit had a 1h walk today.');
	});

	it('names another day', () => {
		expect(updates({ completion_notes: undefined }, '2026-10-23')[0].text).toContain('walk yesterday, 09:02');
		expect(updates({ completion_notes: undefined }, '2026-10-30')[0].text).toMatch(/walk on Thursday,? 22 October, 09:02/);
	});

	it('writes one message per client, each naming only their own dogs', () => {
		const [alice, ben] = updates({ dog_ids: ['rex', 'mango', 'biscuit'] });
		expect(alice.text).toContain('Rex and Biscuit had');
		expect(alice.text).not.toMatch(/Mango|Ben/);
		expect(ben.text).toContain('Mango had');
		expect(ben.text).not.toMatch(/Rex|Biscuit|Alice/);
	});

	it('leaves out a report that names someone else on the walk', () => {
		const [alice, ben] = updates({ dog_ids: ['rex', 'mango'], completion_notes: 'mango rolled in mud.' });
		expect(alice).toMatchObject({ reportLeftOut: true });
		expect(alice.text).not.toMatch(/mango/i);
		expect(ben).toMatchObject({ reportLeftOut: false });
		expect(ben.text).toContain('mango rolled in mud.');
		// "Bench" is not Ben, but "Ben" alone is Ben Brooks.
		expect(updates({ dog_ids: ['rex', 'mango'], completion_notes: 'Slept by the bench.' })[0].reportLeftOut).toBe(false);
		expect(updates({ dog_ids: ['rex', 'mango'], completion_notes: 'Ben was in.' })[0].reportLeftOut).toBe(true);
	});

	it('never uses the booking notes', () => {
		expect(JSON.stringify(updates({ completion_notes: undefined }))).not.toContain('Key safe');
	});
});

describe('links', () => {
	it('escapes the text and the address', () => {
		expect(smsLink('+44 29 2000 0000', 'Rex & co')).toBe('sms:+442920000000?&body=Rex%20%26%20co');
		expect(mailtoLink('a&b@example.com', 'Walk', 'Hi?')).toBe('mailto:a%26b@example.com?subject=Walk&body=Hi%3F');
	});
});

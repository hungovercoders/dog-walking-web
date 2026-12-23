import { describe, expect, it } from 'vitest';
import type { Dog } from '$lib/api';
import { cautionLine, reactiveWarning, readCautions } from './cautions';

const dog = (name: string, over: Partial<Dog> = {}): Dog => ({ dog_id: name, client_id: 'c', name, created_at: '2026-10-01T09:00:00Z', ...over });
const party = (...dogs: Dog[]) => ({ dogs: dogs.map((d) => ({ id: d.dog_id, name: d.name, dog: d })) });

describe('cautions', () => {
	it('puts the listed cautions before the notes, in the list’s order', () => {
		expect(cautionLine(dog('Rex', { cautions: ['senior', 'reactive_to_dogs'], notes: 'Fine with Biscuit' }))).toBe('Reactive to dogs, Senior · Fine with Biscuit');
		expect(cautionLine(dog('Rex'))).toBe('');
	});

	it('warns only when two or more dogs on a walk are reactive to dogs', () => {
		const pepper = dog('Pepper', { cautions: ['reactive_to_dogs'] });
		const biscuit = dog('Biscuit', { cautions: ['reactive_to_dogs', 'medical'] });
		const rex = dog('Rex', { cautions: ['reactive_to_people'] });
		expect(reactiveWarning(party(pepper, rex), 'en-GB')).toBeNull();
		expect(reactiveWarning(party(pepper, rex, biscuit), 'en-GB')).toBe('Pepper and Biscuit are both reactive to dogs.');
	});

	it('reads only cautions that are on the list from a form', () => {
		const data = new FormData();
		for (const value of ['medical', 'made_up', 'escape_risk']) data.append('cautions', value);
		expect(readCautions(data)).toEqual(['escape_risk', 'medical']);
	});
});

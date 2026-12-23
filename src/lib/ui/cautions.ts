import type { Caution, Dog } from '$lib/api';
import { CAUTIONS } from '$lib/api';
import { joinMeta } from './format';
import type { WalkParty } from './roster';

export function cautionLabels(dog: Pick<Dog, 'cautions'>): string[] {
	return CAUTIONS.filter((c) => dog.cautions?.includes(c.value)).map((c) => c.label);
}

/** Everything to watch for with a dog on one line, or "" when there is
 * nothing: "Reactive to dogs, Escape risk · Fine with Rex". */
export function cautionLine(dog: Pick<Dog, 'cautions' | 'notes'>): string {
	return joinMeta(cautionLabels(dog).join(', '), dog.notes);
}

/** The dogs to keep apart: every dog marked reactive to dogs, when a walk has
 * more than one of them. */
export function reactiveTogether<T extends Pick<Dog, 'cautions'>>(dogs: readonly T[]): T[] {
	const reactive = dogs.filter((d) => d.cautions?.includes('reactive_to_dogs'));
	return reactive.length > 1 ? reactive : [];
}

/** "Biscuit and Pepper are both reactive to dogs.", or null when there is no such pair. */
export function reactiveWarning(party: Pick<WalkParty, 'dogs'>, locale: string): string | null {
	const names = reactiveTogether(party.dogs.flatMap((d) => (d.dog ? [d.dog] : []))).map((d) => d.name);
	if (!names.length) return null;
	return `${new Intl.ListFormat(locale).format(names)} are ${names.length === 2 ? 'both' : 'all'} reactive to dogs.`;
}

/** The cautions ticked in a form, ignoring anything not on the list. */
export function readCautions(data: FormData): Caution[] {
	const ticked = data.getAll('cautions');
	return CAUTIONS.map((c) => c.value).filter((value) => ticked.includes(value));
}

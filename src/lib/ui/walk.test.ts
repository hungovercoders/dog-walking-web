import { describe, expect, it } from 'vitest';
import { undoLabel } from './walk';

const NOW = Date.parse('2026-12-23T12:00:00Z');
const minutesAgo = (n: number) => new Date(NOW - n * 60_000).toISOString();

describe('undoLabel', () => {
	it('names what would be undone, for ten minutes', () => {
		expect(undoLabel({ status: 'in_progress', started_at: minutesAgo(9) }, NOW)).toBe('Undo start');
		expect(undoLabel({ status: 'completed', started_at: minutesAgo(50), completed_at: minutesAgo(1) }, NOW)).toBe('Undo completion');
		expect(undoLabel({ status: 'cancelled', cancelled_at: minutesAgo(1) }, NOW)).toBe('Undo cancellation');
		expect(undoLabel({ status: 'cancelled', cancelled_at: minutesAgo(10) }, NOW)).toBeNull();
	});
	it('offers nothing for a scheduled walk', () => {
		expect(undoLabel({ status: 'scheduled' }, NOW)).toBeNull();
	});
});

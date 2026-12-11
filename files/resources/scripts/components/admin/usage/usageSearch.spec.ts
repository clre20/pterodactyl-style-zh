import { describe, expect, it } from 'vitest';
import {
    hasRejectedSubject,
    parseUsageId,
    parseUsageSearch,
    toUsageSearch,
    usageFilterOf,
    usageRangeOf,
} from './usageSearch';

describe('parseUsageSearch', () => {
    it('keeps a preset range and one subject', () => {
        expect(parseUsageSearch({ range: 'month', node: 3 })).toEqual({ range: 'month', node: 3 });
        expect(parseUsageSearch({ range: 'year', server: '12' })).toEqual({ range: 'year', server: 12 });
        expect(parseUsageSearch({})).toEqual({});
    });

    it('leaves today out and drops unknown ranges', () => {
        expect(parseUsageSearch({ range: 'today' })).toEqual({});
        expect(parseUsageSearch({ range: 'week' })).toEqual({});
    });

    it('needs valid, ordered dates for a custom range', () => {
        expect(parseUsageSearch({ range: 'custom', from: '2026-12-01', to: '2026-12-10' })).toEqual({
            range: 'custom',
            from: '2026-12-01',
            to: '2026-12-10',
        });
        expect(parseUsageSearch({ range: 'custom', from: '2026-12-10', to: '2026-12-01' })).toEqual({});
        expect(parseUsageSearch({ range: 'custom', from: '2026-02-30', to: '2026-03-01' })).toEqual({});
        expect(parseUsageSearch({ range: 'custom', from: '2026-12-01' })).toEqual({});
    });

    it('rejects invalid ids and never keeps both a node and a server', () => {
        for (const id of [0, -1, 1.5, 'abc', '1e3', '', null, true, 99_999_999_999]) {
            expect(parseUsageId(id)).toBeUndefined();
        }

        expect(parseUsageSearch({ node: 3, server: 4 })).toEqual({ node: 3 });
        expect(parseUsageSearch({ node: 'x', server: 4 })).toEqual({ server: 4 });
    });

    it('notices a subject the URL asked for but the parse dropped', () => {
        const raw = { node: 'abc' };

        expect(hasRejectedSubject(raw, parseUsageSearch(raw))).toBe(true);
        expect(hasRejectedSubject({ node: '3' }, parseUsageSearch({ node: '3' }))).toBe(false);
        expect(hasRejectedSubject({ node: '3', server: '4' }, parseUsageSearch({ node: '3', server: '4' }))).toBe(true);
    });
});

describe('usage search round trip', () => {
    it('turns a search into query input and back', () => {
        const search = parseUsageSearch({ range: 'custom', from: '2026-12-01', to: '2026-12-02', server: 7 });

        expect(usageRangeOf(search)).toEqual({ range: 'custom', from: '2026-12-01', to: '2026-12-02' });
        expect(usageFilterOf(search)).toEqual({ server: 7 });
        expect(toUsageSearch(usageRangeOf(search), usageFilterOf(search))).toEqual(search);
        expect(toUsageSearch({ range: 'today' }, {})).toEqual({});
        expect(usageRangeOf({})).toEqual({ range: 'today' });
    });
});

import { describe, expect, it } from 'vitest';
import { parseDays, purgeBreakdown, purgeInput, retentionLabel, retentionOptions, type PurgeForm } from './usageData';

const form = (patch: Partial<PurgeForm> = {}): PurgeForm => ({
    mode: 'all',
    includeServers: false,
    period: 'all',
    before: '2026-01-01',
    from: '2026-06-01',
    to: '2026-06-30',
    granularity: 'both',
    ...patch,
});

describe('purgeInput', () => {
    it('builds everything, a node with its servers, or a server', () => {
        expect(purgeInput(form())).toEqual({ scope: 'all', period: 'all', granularity: 'both' });
        expect(purgeInput(form({ mode: 'node', node: 3, includeServers: true, granularity: 'daily' }))).toEqual({
            scope: 'node',
            id: 3,
            include_servers: true,
            period: 'all',
            granularity: 'daily',
        });
        expect(purgeInput(form({ mode: 'server', server: 12, includeServers: true }))).toEqual({
            scope: 'server',
            id: 12,
            period: 'all',
            granularity: 'both',
        });
    });

    it('never turns a node or server mode without its subject into everything', () => {
        expect(purgeInput(form({ mode: 'node' }))).toBeNull();
        expect(purgeInput(form({ mode: 'server', node: 3 }))).toBeNull();
    });

    it('sends only the dates of the chosen time span', () => {
        expect(purgeInput(form({ period: 'before' }))).toEqual({
            scope: 'all',
            period: 'before',
            before: '2026-01-01',
            granularity: 'both',
        });
        expect(purgeInput(form({ period: 'range' }))).toEqual({
            scope: 'all',
            period: 'range',
            from: '2026-06-01',
            to: '2026-06-30',
            granularity: 'both',
        });
    });

    it('refuses missing, malformed and backwards dates', () => {
        expect(purgeInput(form({ period: 'before', before: '' }))).toBeNull();
        expect(purgeInput(form({ period: 'before', before: '2026-13-01' }))).toBeNull();
        expect(purgeInput(form({ period: 'range', from: '2026-07-01' }))).toBeNull();
        expect(purgeInput(form({ period: 'range', from: '2026-06-30' }))).not.toBeNull();
    });
});

describe('retention', () => {
    it('names periods as people say them', () => {
        expect(retentionLabel(30)).toBe('30 days');
        expect(retentionLabel(90)).toBe('90 days');
        expect(retentionLabel(180)).toBe('6 months');
        expect(retentionLabel(365)).toBe('1 year');
        expect(retentionLabel(1)).toBe('1 day');
        expect(retentionLabel(730)).toBe('2 years');
        expect(retentionLabel(400)).toBe('400 days');
    });

    it('keeps a stored period that is not a preset', () => {
        expect(retentionOptions([30, 365], 365)).toEqual([30, 365]);
        expect(retentionOptions([30, 365], 100)).toEqual([30, 100, 365]);
    });

    it('accepts whole days within the limits only', () => {
        expect(parseDays('90', 1, 365)).toBe(90);
        expect(parseDays(' 7 ', 1, 365)).toBe(7);
        expect(parseDays('0', 1, 365)).toBeNull();
        expect(parseDays('366', 1, 365)).toBeNull();
        expect(parseDays('1.5', 1, 365)).toBeNull();
        expect(parseDays('', 1, 365)).toBeNull();
    });
});

describe('purgeBreakdown', () => {
    it('adds server and node rows per granularity', () => {
        expect(
            purgeBreakdown({
                dry_run: true,
                total: 10,
                rows: { server_hourly: 4, node_hourly: 2, server_daily: 3, node_daily: 1 },
            })
        ).toEqual({ hourly: 6, daily: 4 });
    });
});

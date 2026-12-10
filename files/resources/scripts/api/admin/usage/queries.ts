/* oxlint-disable no-restricted-properties -- the OpenAPI client has not been regenerated for this pterodactyl-style-zh route yet (npm run api:refresh needs the Scribe docs build). */
import { keepPreviousData, useQuery } from '@tanstack/react-query';
import http from '@/api/http';

export type UsagePreset = 'today' | 'month' | 'year' | 'custom';

/** A reporting period; `from` and `to` (Y-m-d, inclusive) are only sent for a custom range. */
export interface UsageRangeInput {
    range: UsagePreset;
    from?: string;
    to?: string;
}

export interface UsageRangeInfo {
    preset: UsagePreset;
    from: string;
    to: string;
    granularity: 'hour' | 'day';
    timezone: string;
}

/** One bucket (an hour or a day); every value is null when nothing was recorded in it. */
export interface UsagePoint {
    /** ISO 8601 start of the bucket, in the panel timezone. */
    period: string;
    samples: number | null;
    /** Percent of one core. */
    cpu_avg: number | null;
    cpu_max: number | null;
    /** Bytes. */
    memory_avg: number | null;
    memory_max: number | null;
    disk: number | null;
    disk_max: number | null;
    network_rx: number | null;
    network_tx: number | null;
}

export interface UsageTotals {
    online_hours: number;
    cpu_avg: number;
    cpu_max: number;
    memory_avg: number;
    memory_max: number;
    disk: number;
    disk_max: number;
    network_rx: number;
    network_tx: number;
}

export interface UsageOverview {
    range: UsageRangeInfo;
    counts: { servers: number; nodes: number; server_hours: number };
    totals: UsageTotals;
    series: UsagePoint[];
}

export interface UsageSubject {
    id: number;
    name: string;
    uuid?: string;
    deleted: boolean;
}

export interface UsageSubjectReport {
    range: UsageRangeInfo;
    node?: UsageSubject;
    server?: UsageSubject;
    totals: UsageTotals;
    series: UsagePoint[];
}

export type UsageRankingType = 'servers' | 'nodes';

export type UsageSortKey =
    | 'name'
    | 'online_hours'
    | 'cpu_avg'
    | 'cpu_max'
    | 'memory_avg'
    | 'memory_max'
    | 'disk_max'
    | 'network_rx'
    | 'network_tx'
    | 'network_total';

export interface UsageRankingRow {
    id: number;
    name: string;
    deleted: boolean;
    uuid?: string;
    node_id?: number;
    node_name?: string | null;
    owner_id?: number | null;
    owner?: string | null;
    online_hours: number;
    cpu_avg: number;
    cpu_max: number;
    memory_avg: number;
    memory_max: number;
    disk_max: number;
    network_rx: number;
    network_tx: number;
}

export interface UsageRanking {
    range: UsageRangeInfo;
    type: UsageRankingType;
    data: UsageRankingRow[];
}

export interface UsageRankingInput extends UsageRangeInput {
    type: UsageRankingType;
    sort: UsageSortKey;
    desc: boolean;
    limit?: number;
}

/** The query string the usage endpoints read; a custom range carries its dates. */
type UsageRangeParams = Pick<UsageRangeInput, 'range' | 'from' | 'to'>;

interface UsageRankingParams extends UsageRangeParams {
    type: UsageRankingType;
    /** The sort key, prefixed with `-` for descending. */
    sort: string;
    limit?: string;
}

const rangeParams = ({ range, from, to }: UsageRangeInput): UsageRangeParams =>
    range === 'custom' && from && to ? { range, from, to } : { range };

const rankingParams = ({ type, sort, desc, limit, ...range }: UsageRankingInput): UsageRankingParams => {
    const params: UsageRankingParams = { ...rangeParams(range), type, sort: desc ? `-${sort}` : sort };

    if (limit) {
        params.limit = String(limit);
    }

    return params;
};

const usageKey = ['admin', 'usage'] as const;

/** Collected once a minute and written every five, so a minute between refreshes is plenty. */
const REFETCH_MS = 60_000;

export const useAdminUsageOverview = (input: UsageRangeInput) =>
    useQuery({
        queryKey: [...usageKey, 'overview', rangeParams(input)] as const,
        queryFn: async ({ signal }) =>
            (await http.get<UsageOverview>('/api/admin/usage', { params: rangeParams(input), signal })).data,
        placeholderData: keepPreviousData,
        refetchInterval: REFETCH_MS,
    });

export const useAdminUsageRanking = (input: UsageRankingInput) =>
    useQuery({
        queryKey: [...usageKey, 'ranking', rankingParams(input)] as const,
        queryFn: async ({ signal }) =>
            (await http.get<UsageRanking>('/api/admin/usage/ranking', { params: rankingParams(input), signal })).data,
        placeholderData: keepPreviousData,
        refetchInterval: REFETCH_MS,
    });

export const useAdminSubjectUsage = (subject: 'nodes' | 'servers', id: number, input: UsageRangeInput) =>
    useQuery({
        queryKey: [...usageKey, subject, id, rangeParams(input)] as const,
        queryFn: async ({ signal }) =>
            (
                await http.get<UsageSubjectReport>(`/api/admin/usage/${subject}/${id}`, {
                    params: rangeParams(input),
                    signal,
                })
            ).data,
        placeholderData: keepPreviousData,
        refetchInterval: REFETCH_MS,
    });

/** Downloads the ranking as CSV; the response is streamed by the panel and saved through a blob link. */
export async function downloadUsageCsv(input: UsageRankingInput): Promise<void> {
    const response = await http.get<Blob>('/api/admin/usage/export', {
        params: rankingParams({ ...input, limit: undefined }),
        responseType: 'blob',
        timeout: 120_000,
    });
    const disposition = String(response.headers['content-disposition'] ?? '');
    const filename = /filename="?([^";]+)"?/.exec(disposition)?.[1] ?? `usage-${input.type}.csv`;
    const url = window.URL.createObjectURL(response.data);
    const link = document.createElement('a');

    link.href = url;
    link.download = filename;
    document.body.appendChild(link);
    link.click();
    link.remove();
    window.URL.revokeObjectURL(url);
}

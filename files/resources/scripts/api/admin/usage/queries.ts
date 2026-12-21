/* oxlint-disable no-restricted-properties, rules/generated-api-mutations -- the OpenAPI client has not been regenerated for this pterodactyl-style-zh route yet (npm run api:refresh needs the Scribe docs build). */
import { keepPreviousData, useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { isAxiosError } from 'axios';
import http from '@/api/http';

export type UsagePreset = 'today' | 'month' | 'year' | 'custom';

/** A reporting period; `from` and `to` (Y-m-d, inclusive) are only sent for a custom range. */
export interface UsageRangeInput {
    range: UsagePreset;
    from?: string;
    to?: string;
}

/** What a report covers: everything (neither), one node, or one server. Never both. */
export interface UsageSubjectFilter {
    node?: number;
    server?: number;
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
    /** °C of the node's CPU; only for a node or everything, and null when no sensor reported. */
    temperature_avg?: number | null;
    temperature_max?: number | null;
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
    /** °C; absent or null for a server, or when no node reported a temperature. */
    temperature_avg?: number | null;
    temperature_max?: number | null;
}

export interface UsageSubject {
    id: number;
    name: string;
    uuid?: string;
    deleted: boolean;
}

export interface UsageOverview {
    range: UsageRangeInfo;
    /** The node or server a filtered overview is of. */
    node?: UsageSubject;
    server?: UsageSubject;
    counts: { servers: number; nodes: number; server_hours: number };
    totals: UsageTotals;
    series: UsagePoint[];
}

/** A live or deleted server or node, as the subject pickers list it. */
export interface UsageSubjectOption extends UsageSubject {
    node_id?: number | null;
    node_name?: string | null;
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
    | 'network_total'
    /** Node rankings only. */
    | 'temperature_avg'
    | 'temperature_max';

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
    /** °C; node rows only, null when the node reported no temperature. */
    temperature_avg?: number | null;
    temperature_max?: number | null;
}

export interface UsageRanking {
    range: UsageRangeInfo;
    type: UsageRankingType;
    data: UsageRankingRow[];
}

export interface UsageRankingInput extends UsageRangeInput, UsageSubjectFilter {
    type: UsageRankingType;
    sort: UsageSortKey;
    desc: boolean;
    limit?: number;
}

/** The query string the usage endpoints read; a custom range carries its dates. */
type UsageRangeParams = Pick<UsageRangeInput, 'range' | 'from' | 'to'>;

interface UsageFilterParams {
    node?: string;
    server?: string;
}

interface UsageRankingParams extends UsageRangeParams, UsageFilterParams {
    type: UsageRankingType;
    /** The sort key, prefixed with `-` for descending. */
    sort: string;
    limit?: string;
}

const rangeParams = ({ range, from, to }: UsageRangeInput): UsageRangeParams =>
    range === 'custom' && from && to ? { range, from, to } : { range };

/** One of node or server; the panel refuses both. */
const filterParams = ({ node, server }: UsageSubjectFilter): UsageFilterParams => {
    if (node) {
        return { node: String(node) };
    }

    return server ? { server: String(server) } : {};
};

const rankingParams = ({ type, sort, desc, limit, node, server, ...range }: UsageRankingInput): UsageRankingParams => {
    const params: UsageRankingParams = {
        ...rangeParams(range),
        ...filterParams({ node, server }),
        type,
        sort: desc ? `-${sort}` : sort,
    };

    if (limit) {
        params.limit = String(limit);
    }

    return params;
};

const usageKey = ['admin', 'usage'] as const;

/** Collected once a minute and written every five, so a minute between refreshes is plenty. */
const REFETCH_MS = 60_000;

/** The HTTP status of a failed request, if it got an answer. */
export const httpStatus = (cause: unknown): number | undefined =>
    isAxiosError(cause) ? cause.response?.status : undefined;

/** Panel-wide usage, or one node's or server's when the input names it. */
export const useAdminUsageOverview = (input: UsageRangeInput & UsageSubjectFilter) => {
    const params = { ...rangeParams(input), ...filterParams(input) };

    return useQuery({
        queryKey: [...usageKey, 'overview', params] as const,
        queryFn: async ({ signal }) => (await http.get<UsageOverview>('/api/admin/usage', { params, signal })).data,
        placeholderData: keepPreviousData,
        refetchInterval: REFETCH_MS,
        // A missing subject is answered by falling back to every server; asking again will not change it.
        retry: (count, error) => count < 2 && httpStatus(error) !== 404,
    });
};

/** Live and deleted servers or nodes matching a search (at most 20), for the subject pickers. */
export const useAdminUsageSubjects = (type: UsageRankingType, search: string, enabled = true) =>
    useQuery({
        queryKey: [...usageKey, 'subjects', type, search] as const,
        queryFn: async ({ signal }) =>
            (
                await http.get<{ type: UsageRankingType; data: UsageSubjectOption[] }>('/api/admin/usage/subjects', {
                    params: search ? { type, search } : { type },
                    signal,
                })
            ).data.data,
        placeholderData: keepPreviousData,
        staleTime: 30_000,
        enabled,
    });

export const useAdminUsageRanking = (input: UsageRankingInput, enabled = true) =>
    useQuery({
        enabled,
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

/**
 * Downloads the ranking as CSV (a node filter keeps its servers; a server filter exports that
 * server's usage per hour or day); the response is streamed by the panel and saved through a blob link.
 */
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

/** How long usage is kept; `daily_days` only applies while `daily_auto_delete` is on. */
export interface UsageRetentionSettings {
    hourly_days: number;
    daily_auto_delete: boolean;
    daily_days: number;
}

export interface UsageRetention {
    settings: UsageRetentionSettings;
    defaults: UsageRetentionSettings;
    limits: {
        hourly_days: { min: number; max: number };
        daily_days: { min: number; max: number };
        daily_presets: number[];
    };
    /** The last scheduled prune (ISO 8601), if one has run since the setting existed. */
    last_prune: { at: string; deleted: number } | null;
    timezone: string;
}

export type UsagePurgeScope = 'all' | 'node' | 'server';
export type UsagePurgePeriod = 'all' | 'before' | 'range';
export type UsagePurgeGranularity = 'hourly' | 'daily' | 'both';

/** What to delete, as the panel reads it; days are Y-m-d in the panel timezone, `to` inclusive. */
export interface UsagePurgeInput {
    scope: UsagePurgeScope;
    id?: number;
    include_servers?: boolean;
    period: UsagePurgePeriod;
    before?: string;
    from?: string;
    to?: string;
    granularity: UsagePurgeGranularity;
}

export interface UsagePurgeResult {
    dry_run: boolean;
    rows: { server_hourly: number; server_daily: number; node_hourly: number; node_daily: number };
    total: number;
}

const RETENTION_ENDPOINT = '/api/admin/usage/retention';

const PURGE_ENDPOINT = '/api/admin/usage/purge';

export const useAdminUsageRetention = (enabled = true) =>
    useQuery({
        queryKey: [...usageKey, 'retention'] as const,
        queryFn: async ({ signal }) => (await http.get<UsageRetention>(RETENTION_ENDPOINT, { signal })).data,
        enabled,
    });

export const useUpdateAdminUsageRetention = () => {
    const queryClient = useQueryClient();

    return useMutation({
        mutationFn: async (values: UsageRetentionSettings) =>
            (await http.put<UsageRetention>(RETENTION_ENDPOINT, values)).data,
        onSuccess: (data) => queryClient.setQueryData([...usageKey, 'retention'], data),
    });
};

/** How many rows a deletion would remove (a dry run: nothing is deleted). */
export const useAdminUsagePurgePreview = (input: UsagePurgeInput | null) =>
    useQuery({
        queryKey: [...usageKey, 'purge-preview', input] as const,
        queryFn: async ({ signal }) =>
            (await http.post<UsagePurgeResult>(PURGE_ENDPOINT, { ...input, dry_run: true }, { signal })).data,
        enabled: input !== null,
        placeholderData: keepPreviousData,
        staleTime: 0,
    });

/** Deletes recorded usage, then refreshes every usage view (and the next preview). */
export const useAdminUsagePurge = () => {
    const queryClient = useQueryClient();

    return useMutation({
        mutationFn: async (input: UsagePurgeInput) =>
            (await http.post<UsagePurgeResult>(PURGE_ENDPOINT, { ...input, confirm: true }, { timeout: 300_000 })).data,
        onSettled: () => queryClient.invalidateQueries({ queryKey: usageKey }),
    });
};

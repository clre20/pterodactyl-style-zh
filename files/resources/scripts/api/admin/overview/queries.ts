/* oxlint-disable no-restricted-properties -- not in the generated client yet; switch to the generated options after `npm run api:refresh`. */
import { useQuery } from '@tanstack/react-query';
import http from '@/api/http';

/**
 * A node's physical host, as pushed every 10 seconds by the host stats agent that runs beside Wings.
 * Percentages are 0-100; `cores` lists cpu0..cpuN.
 */
export interface AdminHostStats {
    cpu: {
        /** The processor's model name, such as "AMD Ryzen 9 7950X 16-Core Processor"; null or absent when unknown or from an older agent. */
        model?: string | null;
        average: number;
        cores: number[];
    };
    memory: { used_bytes: number; total_bytes: number };
    disk: { used_bytes: number; total_bytes: number };
    /** CPU temperature in °C; null without a sensor. */
    temperature: number | null;
    /** The 1, 5 and 15 minute load averages. */
    load: number[];
    /** Seconds. */
    uptime: number;
    /** ISO 8601 time the panel received the reading. */
    received_at: string;
}

export interface AdminOverviewNode {
    id: number;
    name: string;
    maintenance: boolean;
    /** Whether Wings answered the last snapshot. */
    online: boolean;
    /** The node's Wings version from GET /api/system (cached for ten minutes); null when it did not answer. */
    daemon_version?: string | null;
    servers: number;
    running: number | null;
    /** MiB, with overallocation percentages. */
    limits: {
        memory: number;
        memory_overallocate: number;
        disk: number;
        disk_overallocate: number;
    };
    /** Sum of the limits of the node's servers: MiB, and percent of a core for CPU. */
    allocated: {
        memory: number;
        disk: number;
        cpu: number;
        unlimited_cpu: number;
    };
    /** Live sum of the servers' stats reported by Wings; null when the node did not answer. */
    usage: { cpu: number; memory_bytes: number; disk_bytes: number } | null;
    /** The physical host's live reading; null (or absent on an older panel) without a fresh one. */
    host?: AdminHostStats | null;
}

export interface AdminOverview {
    counts: {
        servers: number;
        suspended_servers: number;
        nodes: number;
        locations: number;
        users: number;
        admins: number;
        eggs: number;
    };
    nodes: AdminOverviewNode[];
    generated_at: string;
}

/** Counts and a live per-node snapshot; the server caches it for 30 seconds. */
export const useAdminOverview = (options?: { enabled?: boolean }) =>
    useQuery({
        queryKey: ['admin', 'overview'] as const,
        queryFn: async ({ signal }) => (await http.get<AdminOverview>('/api/admin/overview', { signal })).data,
        refetchInterval: 30_000,
        retry: false,
        ...options,
    });

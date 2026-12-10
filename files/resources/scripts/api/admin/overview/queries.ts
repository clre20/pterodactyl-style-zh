/* oxlint-disable no-restricted-properties -- not in the generated client yet; switch to the generated options after `npm run api:refresh`. */
import { useQuery } from '@tanstack/react-query';
import http from '@/api/http';

export interface AdminOverviewNode {
    id: number;
    name: string;
    maintenance: boolean;
    /** Whether Wings answered the last snapshot. */
    online: boolean;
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

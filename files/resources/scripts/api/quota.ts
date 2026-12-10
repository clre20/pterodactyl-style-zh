/* oxlint-disable no-restricted-properties, rules/generated-api-mutations -- the OpenAPI client has not been regenerated for this pterodactyl-style-zh route yet (npm run api:refresh needs the Scribe docs build). */
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import http from '@/api/http';
import { invalidateGeneratedOperations } from '@/api/mutationUtils';
import { serverQueryFilters } from '@/api/server/queries';

// Self-service servers within a quota (pterodactyl-style-zh).

/** The resources of one server. CPU is in % of one core, memory and disk in MiB. */
export interface QuotaResources {
    cpu: number;
    memory: number;
    disk: number;
    databases: number;
    backups: number;
    allocations: number;
}

/** Totals across all of a user's servers. */
export interface QuotaTotals extends QuotaResources {
    servers: number;
}

export type QuotaMinimum = Pick<QuotaResources, 'cpu' | 'memory' | 'disk'>;

/** Free MiB on a node; null when the node does not limit it. */
export interface QuotaNodeFree {
    memory: number | null;
    disk: number | null;
}

export interface QuotaNode {
    id: number;
    name: string;
    location: string;
    maintenance: boolean;
    free: QuotaNodeFree;
    /** The allowed eggs this node can run. */
    eggs: number[];
}

export interface QuotaEgg {
    id: number;
    name: string;
    description: string;
    tags: string[];
}

export type Quota =
    | { enabled: false }
    | {
          enabled: true;
          limits: QuotaTotals;
          usage: QuotaTotals;
          minimum: QuotaMinimum;
          nodes: QuotaNode[];
          eggs: QuotaEgg[];
      };

export type ServerQuota =
    | { enabled: boolean; owner: false }
    | { enabled: false; owner: true }
    | {
          enabled: true;
          owner: true;
          name: string;
          status: string | null;
          current: QuotaResources;
          /** The lowest feature limits the server's contents allow. */
          floor: Pick<QuotaResources, 'databases' | 'backups' | 'allocations'>;
          minimum: QuotaMinimum;
          limits: QuotaTotals;
          usage: QuotaTotals;
          free: QuotaNodeFree;
      };

export const RESOURCE_KEYS: (keyof QuotaResources)[] = ['cpu', 'memory', 'disk', 'databases', 'backups', 'allocations'];
export const TOTAL_KEYS: (keyof QuotaTotals)[] = ['servers', ...RESOURCE_KEYS];

const quotaKey = ['glass-quota'] as const;
const serverQuotaKey = (uuid: string) => ['glass-quota', 'server', uuid] as const;

export const useQuota = () =>
    useQuery({
        queryKey: quotaKey,
        queryFn: () => http.get<Quota>('/api/client/quota').then(({ data }) => data),
        staleTime: 15_000,
    });

export const useServerQuota = (uuid: string) =>
    useQuery({
        queryKey: serverQuotaKey(uuid),
        queryFn: () => http.get<ServerQuota>(`/api/client/servers/${uuid}/quota`).then(({ data }) => data),
        enabled: uuid.length > 0,
        staleTime: 15_000,
    });

export const useCreateQuotaServer = () => {
    const queryClient = useQueryClient();

    return useMutation({
        mutationFn: (
            values: QuotaResources & {
                name: string;
                egg: number;
                node: number;
            }
        ) =>
            http
                .post<{ uuid: string; identifier: string }>('/api/client/quota/servers', values)
                .then(({ data }) => data),
        onSuccess: async () => {
            await Promise.all([
                queryClient.invalidateQueries({ queryKey: quotaKey }),
                invalidateGeneratedOperations(queryClient, ['clientListClientServers']),
            ]);
        },
    });
};

export const useUpdateServerQuota = (uuid: string) => {
    const queryClient = useQueryClient();

    return useMutation({
        mutationFn: (values: QuotaResources) =>
            http
                .put<{ current: QuotaResources }>(`/api/client/servers/${uuid}/quota`, values)
                .then(({ data }) => data.current),
        onSuccess: async () => {
            await Promise.all([
                queryClient.invalidateQueries({ queryKey: quotaKey }),
                queryClient.invalidateQueries(serverQueryFilters(uuid)),
                invalidateGeneratedOperations(queryClient, ['clientListClientServers']),
            ]);
        },
    });
};

export const useDeleteOwnServer = (uuid: string) => {
    const queryClient = useQueryClient();

    return useMutation({
        mutationFn: (name: string) =>
            http.delete(`/api/client/servers/${uuid}/quota`, { data: { name } }).then(() => {}),
        onSuccess: async () => {
            queryClient.removeQueries({ queryKey: serverQuotaKey(uuid) });
            await Promise.all([
                queryClient.invalidateQueries({ queryKey: quotaKey }),
                invalidateGeneratedOperations(queryClient, ['clientListClientServers']),
            ]);
        },
    });
};

/** What is left of each total, never below zero. */
export const remaining = (limits: QuotaTotals, usage: QuotaTotals): QuotaTotals => {
    const left = { ...limits };

    for (const key of TOTAL_KEYS) {
        left[key] = Math.max(0, limits[key] - usage[key]);
    }

    return left;
};

/** "1536 MiB" → "1.5 GiB" for display; quotas are entered in MiB. */
export const formatMiB = (mib: number): string =>
    mib >= 1024 ? `${Number((mib / 1024).toFixed(mib % 1024 === 0 ? 0 : 1))} GiB` : `${mib} MiB`;

export const formatResource = (key: keyof QuotaTotals, value: number): string => {
    if (key === 'memory' || key === 'disk') {
        return formatMiB(value);
    }

    return key === 'cpu' ? `${value}%` : String(value);
};

// Administration.

export interface QuotaNodeOption {
    id: number;
    name: string;
    location: string;
}

export interface QuotaEggOption {
    id: number;
    name: string;
    tags: string[];
}

export type QuotaDefaults = QuotaTotals & { nodes: number[]; eggs: number[] };

export interface AdminQuotaSettings {
    enabled: boolean;
    defaults: QuotaDefaults;
    minimum: QuotaMinimum;
    nodes: QuotaNodeOption[];
    eggs: QuotaEggOption[];
}

export type QuotaOverrides = { [K in keyof QuotaTotals]: number | null } & {
    nodes: number[] | null;
    eggs: number[] | null;
};

export interface AdminUserQuota {
    enabled: boolean;
    overrides: QuotaOverrides;
    defaults: QuotaDefaults;
    limits: QuotaDefaults;
    usage: QuotaTotals;
    nodes: QuotaNodeOption[];
    eggs: QuotaEggOption[];
}

const adminQuotaKey = ['glass-quota', 'admin'] as const;
const adminUserQuotaKey = (id: number) => ['glass-quota', 'admin', 'user', id] as const;

export const useAdminQuotaSettings = () =>
    useQuery({
        queryKey: adminQuotaKey,
        queryFn: () => http.get<AdminQuotaSettings>('/api/admin/settings/quotas').then(({ data }) => data),
    });

export const useUpdateAdminQuotaSettings = () => {
    const queryClient = useQueryClient();

    return useMutation({
        mutationFn: (values: QuotaDefaults & { enabled: boolean }) =>
            http.put('/api/admin/settings/quotas', values).then(() => {}),
        onSuccess: () => queryClient.invalidateQueries({ queryKey: adminQuotaKey }),
    });
};

export const useAdminUserQuota = (id: number) =>
    useQuery({
        queryKey: adminUserQuotaKey(id),
        queryFn: () => http.get<AdminUserQuota>(`/api/admin/users/${id}/quota`).then(({ data }) => data),
    });

export const useUpdateAdminUserQuota = (id: number) => {
    const queryClient = useQueryClient();

    return useMutation({
        mutationFn: (values: QuotaOverrides) => http.put(`/api/admin/users/${id}/quota`, values).then(() => {}),
        onSuccess: () => queryClient.invalidateQueries({ queryKey: adminUserQuotaKey(id) }),
    });
};

/** Group eggs under their first tag, for pickers. */
export const eggGroups = <T extends { tags: string[]; name: string }>(eggs: T[], untagged: string) => {
    const groups = new Map<string, T[]>();

    for (const egg of eggs) {
        const tag = egg.tags[0] ?? untagged;
        const group = groups.get(tag);

        if (group) {
            group.push(egg);
        } else {
            groups.set(tag, [egg]);
        }
    }

    // Untagged eggs go last, the rest by tag name.
    const rank = (tag: string) => (tag === untagged ? 1 : 0);

    return [...groups].sort(([a], [b]) => rank(a) - rank(b) || a.localeCompare(b));
};

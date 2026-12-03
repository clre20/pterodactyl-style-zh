import http from '@/api/http';

/** Totals across all of a user's servers. CPU is in % of one core, memory and disk in MiB. */
export interface QuotaResources {
    cpu: number;
    memory: number;
    disk: number;
    databases: number;
    backups: number;
    allocations: number;
}

export interface QuotaTotals extends QuotaResources {
    servers: number;
}

export interface QuotaNode {
    id: number;
    name: string;
    location: string;
    maintenance: boolean;
    /** Free MiB on the node; null when the node does not limit it. */
    free: { memory: number | null; disk: number | null };
}

export interface QuotaEgg {
    id: number;
    name: string;
    nest: string;
    description: string;
}

export type Quota =
    | { enabled: false }
    | {
          enabled: true;
          limits: QuotaTotals;
          usage: QuotaTotals;
          minimum: { cpu: number; memory: number; disk: number };
          nodes: QuotaNode[];
          eggs: QuotaEgg[];
      };

export const RESOURCE_KEYS: (keyof QuotaResources)[] = ['cpu', 'memory', 'disk', 'databases', 'backups', 'allocations'];

export const getQuota = (): Promise<Quota> => http.get('/api/client/quota').then(({ data }) => data);

export const createQuotaServer = (
    values: QuotaResources & { name: string; egg: number; node: number }
): Promise<{ uuid: string; identifier: string }> =>
    http.post('/api/client/quota/servers', values).then(({ data }) => data);

export const updateServerResources = (uuid: string, values: QuotaResources): Promise<QuotaResources> =>
    http.put(`/api/client/servers/${uuid}/quota`, values).then(({ data }) => data.limits);

export const deleteOwnServer = (uuid: string, name: string): Promise<void> =>
    http.delete(`/api/client/servers/${uuid}/quota`, { data: { name } }).then(() => undefined);

/** What is left of each resource, never below zero. */
export const remaining = (limits: QuotaTotals, usage: QuotaTotals): QuotaTotals =>
    (Object.keys(limits) as (keyof QuotaTotals)[]).reduce(
        (left, key) => ({ ...left, [key]: Math.max(0, limits[key] - usage[key]) }),
        {} as QuotaTotals
    );

/** "1536 MiB" → "1.5 GiB" for display; quotas are entered in MiB. */
export const formatMiB = (mib: number): string =>
    mib >= 1024 ? `${Number((mib / 1024).toFixed(mib % 1024 === 0 ? 0 : 1))} GiB` : `${mib} MiB`;

/* oxlint-disable no-restricted-properties -- the OpenAPI client has not been regenerated for this pterodactyl-style-zh route yet (npm run api:refresh needs the Scribe docs build). */
import { queryOptions, useQuery, type UseQueryResult } from '@tanstack/react-query';
import http from '@/api/http';

export type MinecraftListName = 'whitelist' | 'ops' | 'banned';
/** How a change applies: a console command while the server runs, a file edit while it is stopped. */
export type MinecraftChangeMode = 'console' | 'files';

export interface MinecraftStatusData {
    readonly reachable: boolean;
    readonly players: { readonly online: number; readonly max: number; readonly sample: readonly string[] };
    readonly version: string;
    readonly motd: string;
}

export interface MinecraftListEntry {
    readonly name: string;
    readonly uuid: string | null;
    /** Operators' permission level. */
    readonly level?: number | null;
    /** Banned players' reason and expiry, as the server wrote them. */
    readonly reason?: string | null;
    readonly expires?: string | null;
}

export type MinecraftLists = Readonly<Record<MinecraftListName, readonly MinecraftListEntry[]>>;

export interface MinecraftPropertiesData {
    readonly exists: boolean;
    readonly content: string;
}

const base = (uuid: string) => `/api/client/servers/${uuid}/minecraft`;

// Keys carry the server's uuid as a path param, so the server's resource filters match them.
const key = (uuid: string, id: string) => [{ _id: id, path: { server_uuid: uuid } }] as const;

export const minecraftStatusQueryKey = (uuid: string) => key(uuid, 'minecraftStatus');
export const minecraftListsQueryKey = (uuid: string) => key(uuid, 'minecraftLists');
export const minecraftPropertiesQueryKey = (uuid: string) => key(uuid, 'minecraftProperties');

const emptyStatus: MinecraftStatusData = {
    reachable: false,
    players: { online: 0, max: 0, sample: [] },
    version: '',
    motd: '',
};

const minecraftStatusQueryOptions = (uuid: string) =>
    queryOptions({
        queryKey: minecraftStatusQueryKey(uuid),
        queryFn: async ({ signal }): Promise<MinecraftStatusData> => {
            const { data } = await http.get<{ attributes: Partial<MinecraftStatusData> }>(`${base(uuid)}/status`, {
                signal,
            });

            return { ...emptyStatus, ...data.attributes };
        },
        // The panel caches pings for 15 seconds; asking more often only returns the same answer.
        staleTime: 15_000,
        refetchInterval: 20_000,
    });

const minecraftListsQueryOptions = (uuid: string) =>
    queryOptions({
        queryKey: minecraftListsQueryKey(uuid),
        queryFn: async ({ signal }): Promise<MinecraftLists> => {
            const { data } = await http.get<{ attributes: MinecraftLists }>(`${base(uuid)}/lists`, { signal });

            return data.attributes;
        },
        staleTime: 0,
    });

const minecraftPropertiesQueryOptions = (uuid: string) =>
    queryOptions({
        queryKey: minecraftPropertiesQueryKey(uuid),
        queryFn: async ({ signal }): Promise<MinecraftPropertiesData> => {
            const { data } = await http.get<{ attributes: MinecraftPropertiesData }>(`${base(uuid)}/properties`, {
                signal,
            });

            return data.attributes;
        },
        staleTime: 0,
    });

export const useMinecraftStatus = (uuid: string, enabled: boolean): UseQueryResult<MinecraftStatusData> =>
    useQuery({ ...minecraftStatusQueryOptions(uuid), enabled: enabled && uuid.length > 0 });

export const useMinecraftLists = (uuid: string, enabled: boolean): UseQueryResult<MinecraftLists> =>
    useQuery({ ...minecraftListsQueryOptions(uuid), enabled: enabled && uuid.length > 0 });

export const useMinecraftProperties = (uuid: string, enabled: boolean): UseQueryResult<MinecraftPropertiesData> =>
    useQuery({ ...minecraftPropertiesQueryOptions(uuid), enabled: enabled && uuid.length > 0 });

export const updateMinecraftList = (
    uuid: string,
    list: MinecraftListName,
    action: 'add' | 'remove',
    name: string,
    mode: MinecraftChangeMode
) => http.post(`${base(uuid)}/lists/${list}`, { action, name, mode });

export const kickMinecraftPlayer = (uuid: string, name: string) => http.post(`${base(uuid)}/kick`, { name });

export const setMinecraftWhitelist = (uuid: string, enabled: boolean, mode: MinecraftChangeMode) =>
    http.post(`${base(uuid)}/whitelist`, { enabled, mode });

export const saveMinecraftProperties = (uuid: string, content: string) =>
    http.put(`${base(uuid)}/properties`, { content });

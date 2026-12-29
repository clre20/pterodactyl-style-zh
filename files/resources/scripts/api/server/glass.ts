/* oxlint-disable no-restricted-properties -- the OpenAPI client has not been regenerated for these pterodactyl-style-zh routes yet (npm run api:refresh needs the Scribe docs build). */
import { queryOptions, useQuery, type UseQueryResult } from '@tanstack/react-query';
import http from '@/api/http';
import type { EggIcon } from '@/lib/serverIcon';

// Keys carry the server's uuid as a path param, so the server's resource filters match them.
const key = (uuid: string, id: string, ...rest: unknown[]) =>
    [{ _id: id, path: { server_uuid: uuid } }, ...rest] as const;
const base = (uuid: string) => `/api/client/servers/${uuid}`;
const enabledFor = (uuid: string, enabled = true) => enabled && uuid.length > 0;

/* -------------------------------------------------------------------------------------------------
 * Quick commands
 * -----------------------------------------------------------------------------------------------*/

export interface QuickCommand {
    readonly label: string;
    /** One or more console commands, one per line. */
    readonly command: string;
    /** Ask before sending it. */
    readonly confirm: boolean;
}

export const quickCommandsQueryKey = (uuid: string) => key(uuid, 'quickCommands');

export const useQuickCommands = (uuid: string, enabled: boolean): UseQueryResult<QuickCommand[]> =>
    useQuery({
        queryKey: quickCommandsQueryKey(uuid),
        queryFn: async ({ signal }) => {
            const { data } = await http.get<{ attributes: { commands: QuickCommand[] } }>(
                `${base(uuid)}/quick-commands`,
                { signal }
            );

            return data.attributes.commands;
        },
        enabled: enabledFor(uuid, enabled),
        staleTime: 30_000,
    });

export const saveQuickCommands = async (uuid: string, commands: readonly QuickCommand[]) => {
    const { data } = await http.put<{ attributes: { commands: QuickCommand[] } }>(`${base(uuid)}/quick-commands`, {
        commands,
    });

    return data.attributes.commands;
};

/* -------------------------------------------------------------------------------------------------
 * Custom startup command
 * -----------------------------------------------------------------------------------------------*/

export interface CustomStartupInfo {
    readonly allowed: boolean;
    /** The egg's own command, to go back to. */
    readonly default: string;
    readonly is_default: boolean;
    /** The variables the panel fills in itself, with this server's values. */
    readonly builtins: readonly { readonly name: string; readonly value: string }[];
}

export const saveStartupCommand = async (uuid: string, startup: string | null) => {
    const { data } = await http.put<{
        attributes: { startup_command: string; raw_startup_command: string; custom_startup: CustomStartupInfo };
    }>(`${base(uuid)}/startup/command`, { startup });

    return data.attributes;
};

/* -------------------------------------------------------------------------------------------------
 * Switching the egg ("core")
 * -----------------------------------------------------------------------------------------------*/

export interface SwitchableEgg {
    readonly id: number;
    readonly name: string;
    readonly description: string | null;
    readonly icon: EggIcon | null;
    readonly tags: readonly { readonly name: string; readonly color: string | null }[];
}

export interface SwitchableEggs {
    readonly current: SwitchableEgg | null;
    readonly eggs: readonly SwitchableEgg[];
}

export const switchableEggsQueryKey = (uuid: string) => key(uuid, 'switchableEggs');

export const useSwitchableEggs = (uuid: string, enabled = true): UseQueryResult<SwitchableEggs> =>
    useQuery({
        queryKey: switchableEggsQueryKey(uuid),
        queryFn: async ({ signal }) => {
            const { data } = await http.get<{ attributes: SwitchableEggs }>(`${base(uuid)}/settings/eggs`, { signal });

            return data.attributes;
        },
        enabled: enabledFor(uuid, enabled),
        staleTime: 60_000,
    });

export const switchEgg = (uuid: string, eggId: number, options: { keepVariables: boolean; reinstall: boolean }) =>
    http.put(`${base(uuid)}/settings/egg`, {
        egg_id: eggId,
        keep_variables: options.keepVariables,
        reinstall: options.reinstall,
    });

/* -------------------------------------------------------------------------------------------------
 * Database contents
 * -----------------------------------------------------------------------------------------------*/

/** A cell as the panel sends it: its text, and whether it is binary data or was cut off. */
export interface DatabaseCell {
    readonly v: string | null;
    readonly t?: 'binary' | 'truncated';
}

export interface DatabaseTableSummary {
    readonly name: string;
    readonly type: 'table' | 'view';
    readonly engine: string | null;
    /** An estimate for InnoDB tables. */
    readonly rows: number;
    readonly size: number;
    readonly collation: string | null;
}

export interface DatabaseColumn {
    readonly name: string;
    readonly type: string;
    readonly nullable: boolean;
    readonly key: string;
    readonly default: string | null;
    readonly extra: string;
}

export interface DatabaseTablePage {
    readonly name: string;
    readonly type: 'table' | 'view';
    readonly columns: readonly DatabaseColumn[];
    readonly page: number;
    readonly per_page: number;
    readonly total: number;
    /** The total is the database's estimate, the table being too large to count. */
    readonly estimated: boolean;
    readonly rows: readonly (readonly DatabaseCell[])[];
    readonly create: string;
}

export interface DatabaseQueryResult {
    readonly columns?: readonly string[];
    readonly rows?: readonly (readonly DatabaseCell[])[];
    /** Rows changed, for a statement that returns none. */
    readonly affected?: number | null;
    readonly truncated?: boolean;
    /** Milliseconds. */
    readonly duration?: number;
    readonly error?: string;
}

export interface DatabaseImportResult {
    readonly executed: number;
    readonly error: { readonly statement: number; readonly message: string; readonly sql: string } | null;
}

export interface TableSort {
    readonly column: string;
    readonly direction: 'asc' | 'desc';
}

const explorer = (uuid: string, database: string) => `${base(uuid)}/databases/${encodeURIComponent(database)}/explorer`;

export const databaseTablesQueryKey = (uuid: string, database: string) => key(uuid, 'databaseTables', database);

export const useDatabaseTables = (uuid: string, database: string): UseQueryResult<DatabaseTableSummary[]> =>
    useQuery({
        queryKey: databaseTablesQueryKey(uuid, database),
        queryFn: async ({ signal }) => {
            const { data } = await http.get<{ attributes: { tables: DatabaseTableSummary[] } }>(
                `${explorer(uuid, database)}/tables`,
                { signal }
            );

            return data.attributes.tables;
        },
        enabled: enabledFor(uuid) && database.length > 0,
        retry: false,
    });

export const databaseTableQueryKey = (uuid: string, database: string) => key(uuid, 'databaseTable', database);

export const useDatabaseTable = (
    uuid: string,
    database: string,
    table: string | null,
    page: number,
    perPage: number,
    sort: TableSort | null
): UseQueryResult<DatabaseTablePage> =>
    useQuery({
        queryKey: [...databaseTableQueryKey(uuid, database), table, page, perPage, sort],
        queryFn: async ({ signal }) => {
            const { data } = await http.get<{ attributes: DatabaseTablePage }>(
                `${explorer(uuid, database)}/tables/${encodeURIComponent(table ?? '')}`,
                {
                    signal,
                    params: {
                        page,
                        per_page: perPage,
                        sort: sort?.column,
                        direction: sort?.direction,
                    },
                }
            );

            return data.attributes;
        },
        enabled: enabledFor(uuid) && database.length > 0 && !!table,
        placeholderData: (previous) => (previous?.name === table ? previous : undefined),
        retry: false,
    });

export const runDatabaseQuery = async (uuid: string, database: string, sql: string) => {
    const { data } = await http.post<{ attributes: DatabaseQueryResult }>(
        `${explorer(uuid, database)}/query`,
        { sql },
        { timeout: 60_000 }
    );

    return data.attributes;
};

export const databaseExportUrl = (uuid: string, database: string) => `${explorer(uuid, database)}/export`;

export const importDatabase = async (
    uuid: string,
    database: string,
    file: File,
    wipe: boolean,
    onProgress?: (fraction: number) => void
) => {
    const form = new FormData();

    form.append('file', file);
    form.append('wipe', wipe ? '1' : '0');

    const { data } = await http.post<{ attributes: DatabaseImportResult }>(`${explorer(uuid, database)}/import`, form, {
        timeout: 0,
        onUploadProgress: (event) => event.total && onProgress?.(event.loaded / event.total),
    });

    return data.attributes;
};

/* -------------------------------------------------------------------------------------------------
 * Minecraft: mods, plugins, versions, logs
 * -----------------------------------------------------------------------------------------------*/

export type AddonKind = 'mods' | 'plugins';

export interface AddonFile {
    readonly name: string;
    readonly enabled: boolean;
    readonly size: number;
    readonly modified: string | null;
}

export interface AddonListing {
    /** The folder exists; servers create it the first time they start with a loader that uses it. */
    readonly exists: boolean;
    readonly files: readonly AddonFile[];
    /** Folders beside the files: plugins keep their settings in one named after them. */
    readonly folders?: readonly string[];
}

export interface ModrinthHit {
    readonly id: string;
    readonly slug: string;
    readonly title: string;
    readonly description: string;
    readonly author: string;
    readonly downloads: number;
    readonly icon: string | null;
    readonly categories: readonly string[];
    readonly versions: readonly string[];
}

export interface ModrinthVersion {
    readonly id: string;
    readonly name: string;
    readonly number: string;
    readonly type: string;
    readonly published: string | null;
    readonly loaders: readonly string[];
    readonly game_versions: readonly string[];
    readonly file: { readonly url: string; readonly name: string; readonly size: number };
}

export interface MinecraftVersionList {
    readonly latest: string | null;
    readonly versions: readonly { readonly id: string; readonly type: string; readonly released: string | null }[];
}

export interface MinecraftLogFile {
    readonly path: string;
    readonly folder: 'crash-reports' | 'logs';
    readonly name: string;
    readonly size: number;
    readonly modified: string | null;
}

const minecraft = (uuid: string) => `${base(uuid)}/minecraft`;

export const addonsQueryKey = (uuid: string, kind: AddonKind) => key(uuid, 'minecraftAddons', kind);

export const useAddons = (uuid: string, kind: AddonKind, enabled: boolean): UseQueryResult<AddonListing> =>
    useQuery({
        queryKey: addonsQueryKey(uuid, kind),
        queryFn: async ({ signal }) => {
            const { data } = await http.get<{ attributes: AddonListing }>(`${minecraft(uuid)}/addons`, {
                signal,
                params: { kind },
            });

            return data.attributes;
        },
        enabled: enabledFor(uuid, enabled),
        staleTime: 0,
    });

export const toggleAddon = (uuid: string, kind: AddonKind, name: string, enabled: boolean) =>
    http.post(`${minecraft(uuid)}/addons/toggle`, { kind, name, enabled });

export const deleteAddons = (uuid: string, kind: AddonKind, names: readonly string[]) =>
    http.post(`${minecraft(uuid)}/addons/delete`, { kind, names });

export const installAddon = (uuid: string, kind: AddonKind, url: string, filename: string) =>
    http.post(`${minecraft(uuid)}/addons/install`, { kind, url, filename }, { timeout: 120_000 });

export const useModrinthSearch = (
    uuid: string,
    params: { kind: AddonKind; query: string; loader: string; version: string; offset: number },
    enabled: boolean
): UseQueryResult<{ total: number; hits: ModrinthHit[] }> =>
    useQuery({
        queryKey: [...key(uuid, 'modrinthSearch'), params],
        queryFn: async ({ signal }) => {
            const { data } = await http.get<{ attributes: { total: number; hits: ModrinthHit[] } }>(
                `${minecraft(uuid)}/modrinth/search`,
                { signal, params }
            );

            return data.attributes;
        },
        enabled: enabledFor(uuid, enabled),
        staleTime: 60_000,
        placeholderData: (previous) => previous,
    });

export const useModrinthVersions = (
    uuid: string,
    project: string | null,
    params: { loader: string; version: string }
): UseQueryResult<ModrinthVersion[]> =>
    useQuery({
        queryKey: [...key(uuid, 'modrinthVersions'), project, params],
        queryFn: async ({ signal }) => {
            const { data } = await http.get<{ attributes: { versions: ModrinthVersion[] } }>(
                `${minecraft(uuid)}/modrinth/projects/${encodeURIComponent(project ?? '')}/versions`,
                { signal, params }
            );

            return data.attributes.versions;
        },
        enabled: enabledFor(uuid) && !!project,
        staleTime: 60_000,
    });

const minecraftVersionsQueryOptions = (uuid: string, snapshots: boolean) =>
    queryOptions({
        queryKey: [...key(uuid, 'minecraftVersions'), snapshots],
        queryFn: async ({ signal }) => {
            const { data } = await http.get<{ attributes: MinecraftVersionList }>(`${minecraft(uuid)}/versions`, {
                signal,
                params: { snapshots: snapshots ? 1 : 0 },
            });

            return data.attributes;
        },
        staleTime: 3_600_000,
    });

export const useMinecraftVersions = (uuid: string, snapshots: boolean, enabled = true) =>
    useQuery({ ...minecraftVersionsQueryOptions(uuid, snapshots), enabled: enabledFor(uuid, enabled) });

export const minecraftLogsQueryKey = (uuid: string) => key(uuid, 'minecraftLogs');

export const useMinecraftLogs = (uuid: string, enabled: boolean): UseQueryResult<MinecraftLogFile[]> =>
    useQuery({
        queryKey: minecraftLogsQueryKey(uuid),
        queryFn: async ({ signal }) => {
            const { data } = await http.get<{ attributes: { files: MinecraftLogFile[] } }>(`${minecraft(uuid)}/logs`, {
                signal,
            });

            return data.attributes.files;
        },
        enabled: enabledFor(uuid, enabled),
        staleTime: 0,
    });

export const useMinecraftLog = (uuid: string, path: string | null): UseQueryResult<string> =>
    useQuery({
        queryKey: [...key(uuid, 'minecraftLog'), path],
        queryFn: async ({ signal }) => {
            const { data } = await http.get<{ attributes: { content: string } }>(`${minecraft(uuid)}/logs/read`, {
                signal,
                params: { path },
                timeout: 60_000,
            });

            return data.attributes.content;
        },
        enabled: enabledFor(uuid) && !!path,
        staleTime: 0,
        retry: false,
    });

export const sendServerCommand = (uuid: string, command: string) => http.post(`${base(uuid)}/command`, { command });

/* -------------------------------------------------------------------------------------------------
 * Sources of mods and plugins, and CurseForge
 * -----------------------------------------------------------------------------------------------*/

export type AddonSource = 'modrinth' | 'curseforge';

export interface SourceHit extends ModrinthHit {
    /** CurseForge's page for the project; Modrinth's is built from the slug. */
    readonly url?: string | null;
}

export const useAddonSources = (uuid: string, enabled: boolean): UseQueryResult<AddonSource[]> =>
    useQuery({
        queryKey: key(uuid, 'addonSources'),
        queryFn: async ({ signal }) => {
            const { data } = await http.get<{ attributes: { sources: AddonSource[] } }>(`${minecraft(uuid)}/sources`, {
                signal,
            });

            return data.attributes.sources;
        },
        enabled: enabledFor(uuid, enabled),
        staleTime: 300_000,
    });

export const useAddonSearch = (
    uuid: string,
    source: AddonSource,
    params: { kind: AddonKind; query: string; loader: string; version: string; offset: number },
    enabled: boolean
): UseQueryResult<{ total: number; hits: SourceHit[] }> =>
    useQuery({
        queryKey: [...key(uuid, 'addonSearch'), source, params],
        queryFn: async ({ signal }) => {
            const path = source === 'curseforge' ? 'curseforge/search' : 'modrinth/search';
            const { data } = await http.get<{ attributes: { total: number; hits: SourceHit[] } }>(
                `${minecraft(uuid)}/${path}`,
                { signal, params }
            );

            return data.attributes;
        },
        enabled: enabledFor(uuid, enabled),
        staleTime: 60_000,
        placeholderData: (previous) => previous,
    });

/** Every file of a project, whatever game version or loader; the dialog filters them. */
export const useAddonFiles = (
    uuid: string,
    source: AddonSource,
    project: string | null
): UseQueryResult<ModrinthVersion[]> =>
    useQuery({
        queryKey: [...key(uuid, 'addonFiles'), source, project],
        queryFn: async ({ signal }) => {
            const path =
                source === 'curseforge'
                    ? `curseforge/projects/${encodeURIComponent(project ?? '')}/files`
                    : `modrinth/projects/${encodeURIComponent(project ?? '')}/versions`;
            const { data } = await http.get<{ attributes: { versions: ModrinthVersion[] } }>(
                `${minecraft(uuid)}/${path}`,
                {
                    signal,
                }
            );

            return data.attributes.versions;
        },
        enabled: enabledFor(uuid) && !!project,
        staleTime: 60_000,
    });

/* -------------------------------------------------------------------------------------------------
 * Server cores (MCJars)
 * -----------------------------------------------------------------------------------------------*/

export interface CoreType {
    readonly key: string;
    readonly name: string;
    readonly icon: string | null;
    readonly color: string | null;
    readonly description: string;
    readonly homepage: string | null;
    readonly categories: readonly string[];
    readonly experimental: boolean;
    readonly deprecated: boolean;
    readonly versions: number;
    readonly builds: number;
}

export interface CoreGroup {
    readonly key: string;
    readonly types: readonly CoreType[];
}

/** The core the panel last installed into the server. */
export interface InstalledCore {
    readonly type: string;
    readonly version: string;
    readonly build: string;
    readonly installed: string;
}

export interface CoreCatalog {
    readonly groups: readonly CoreGroup[];
    readonly installed: InstalledCore | null;
}

export interface CoreVersion {
    readonly id: string;
    /** release, snapshot, pre-release, ... as MCJars names them, lower case. */
    readonly type: string;
    readonly supported: boolean;
    readonly java: number | null;
    readonly builds: number;
    readonly created: string | null;
    readonly latest: string | null;
}

export interface CoreBuild {
    readonly id: number;
    readonly name: string;
    readonly experimental: boolean;
    readonly created: string | null;
    readonly changes: readonly string[];
    readonly size: number;
}

export interface CoreInstallProgress {
    readonly status: 'idle' | 'running' | 'done' | 'failed';
    readonly type?: string;
    readonly version?: string;
    readonly build?: string;
    readonly step?: number;
    readonly steps?: number;
    readonly downloads?: readonly { readonly file: string; readonly size: number; readonly done: number }[];
    readonly message?: string | null;
    readonly java?: { readonly needed: number | null; readonly image: string | null; readonly changed: boolean };
}

export const coreTypesQueryKey = (uuid: string) => key(uuid, 'coreTypes');

export const useCoreTypes = (uuid: string, enabled: boolean): UseQueryResult<CoreCatalog> =>
    useQuery({
        queryKey: coreTypesQueryKey(uuid),
        queryFn: async ({ signal }) => {
            const { data } = await http.get<{ attributes: CoreCatalog }>(`${minecraft(uuid)}/cores`, { signal });

            return data.attributes;
        },
        enabled: enabledFor(uuid, enabled),
        staleTime: 3_600_000,
    });

export const useCoreVersions = (uuid: string, type: string | null): UseQueryResult<CoreVersion[]> =>
    useQuery({
        queryKey: [...key(uuid, 'coreVersions'), type],
        queryFn: async ({ signal }) => {
            const { data } = await http.get<{ attributes: { versions: CoreVersion[] } }>(
                `${minecraft(uuid)}/cores/${encodeURIComponent(type ?? '')}`,
                { signal }
            );

            return data.attributes.versions;
        },
        enabled: enabledFor(uuid) && !!type,
        staleTime: 900_000,
    });

export const useCoreBuilds = (uuid: string, type: string | null, version: string | null): UseQueryResult<CoreBuild[]> =>
    useQuery({
        queryKey: [...key(uuid, 'coreBuilds'), type, version],
        queryFn: async ({ signal }) => {
            const { data } = await http.get<{ attributes: { builds: CoreBuild[] } }>(
                `${minecraft(uuid)}/cores/${encodeURIComponent(type ?? '')}/${encodeURIComponent(version ?? '')}`,
                { signal }
            );

            return data.attributes.builds;
        },
        enabled: enabledFor(uuid) && !!type && !!version,
        staleTime: 600_000,
    });

export const coreInstallQueryKey = (uuid: string) => key(uuid, 'coreInstall');

export const useCoreInstall = (uuid: string, enabled: boolean): UseQueryResult<CoreInstallProgress> =>
    useQuery({
        queryKey: coreInstallQueryKey(uuid),
        queryFn: async ({ signal }) => {
            const { data } = await http.get<{ attributes: CoreInstallProgress }>(`${minecraft(uuid)}/cores/install`, {
                signal,
            });

            return data.attributes;
        },
        enabled: enabledFor(uuid, enabled),
        refetchInterval: (query) => (query.state.data?.status === 'running' ? 2000 : false),
    });

export const installCore = async (uuid: string, type: string, version: string, build: number) => {
    const { data } = await http.post<{ attributes: CoreInstallProgress }>(
        `${minecraft(uuid)}/cores/install`,
        { type, version, build },
        { timeout: 60_000 }
    );

    return data.attributes;
};

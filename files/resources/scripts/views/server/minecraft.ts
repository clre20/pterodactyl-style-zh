import { useMemo } from 'react';
import { useQueryClient } from '@tanstack/react-query';
import {
    kickMinecraftPlayer,
    minecraftListsQueryKey,
    minecraftPropertiesQueryKey,
    minecraftStatusQueryKey,
    saveMinecraftProperties,
    setMinecraftWhitelist,
    updateMinecraftList,
    useMinecraftLists,
    useMinecraftProperties,
    useMinecraftStatus,
    type MinecraftChangeMode,
    type MinecraftListEntry,
    type MinecraftListName,
    type MinecraftLists,
    type MinecraftStatusData,
} from '@/api/server/minecraft/queries';
import { sendPowerActionInput, useSendPowerAction } from '@/api/server/power/queries';
import { httpErrorToHuman } from '@/api/http';
import { __ } from '@/i18n';
import { isMinecraftServer, isJavaPlayerName, isValidPlayerName } from '@/lib/minecraft';
import { notifyHttpError, notifyServerError } from '@/plugins/notifications';
import { usePermissions } from '@/plugins/usePermissions';
import { useServerStatus } from '@/state/server';
import { implementViews } from '../registry';
import { useLoadedServer } from './loadedServer';
import type { ServerRunState } from './state';

export type { MinecraftChangeMode, MinecraftListEntry, MinecraftListName, MinecraftLists, MinecraftStatusData };

export interface MinecraftPageModel {
    /** The server's egg looks like Minecraft; the page has nothing to show otherwise. */
    readonly isMinecraft: boolean;
    readonly state: ServerRunState | null;
    /**
     * How a change to the lists applies right now: a console command while the server runs, an edit of
     * its files while it is stopped. Null while it starts or stops, or without the permissions.
     */
    readonly mode: MinecraftChangeMode | null;
    readonly permissions: {
        /** Send console commands (`control.console`). */
        readonly console: boolean;
        /** Read the lists and server.properties (`file.read-content`). */
        readonly read: boolean;
        /** Change files (`file.update`). */
        readonly write: boolean;
        readonly restart: boolean;
    };
    /** The status the server gives the multiplayer screen; null until it answers, and while it is not running. */
    readonly status: MinecraftStatusData | null;
    readonly lists: {
        readonly loading: boolean;
        readonly error: string | null;
        readonly data: MinecraftLists | null;
    };
    readonly properties: {
        readonly loading: boolean;
        readonly error: string | null;
        /** server.properties exists; it is created the first time the server starts. */
        readonly exists: boolean;
        /** The file as saved, or null until it has loaded. */
        readonly content: string | null;
    };
    /** Core has already shown a toast for a rejection. */
    readonly actions: {
        readonly addPlayer: (list: MinecraftListName, name: string) => Promise<void>;
        readonly removePlayer: (list: MinecraftListName, name: string) => Promise<void>;
        readonly kick: (name: string) => Promise<void>;
        readonly setWhitelist: (enabled: boolean) => Promise<void>;
        readonly saveProperties: (content: string) => Promise<void>;
        readonly restart: () => Promise<void>;
    };
}

declare module '../registry' {
    interface ViewModels {
        'page.server.minecraft': MinecraftPageModel;
    }
}

/** How long the server takes to rewrite its files after a console command. */
const COMMAND_SETTLE_MS = 1500;

const wait = (ms: number) => new Promise<void>((resolve) => setTimeout(resolve, ms));

/** Loading until the query answers; its error only while there is nothing to show. */
const queryProgress = <T>(data: T | undefined, error: Error | null, enabled: boolean) => ({
    loading: data === undefined && !error && enabled,
    error: error && data === undefined ? httpErrorToHuman(error) : null,
});

function useMinecraftPageModel(): MinecraftPageModel {
    const server = useLoadedServer();
    const uuid = server.attributes.uuid;
    const state = useServerStatus();
    const queryClient = useQueryClient();
    const { mutateAsync: sendPower } = useSendPowerAction();
    const [canConsole, canRead, canWrite, canRestart, canWatch] = usePermissions([
        'control.console',
        'file.read-content',
        'file.update',
        'control.restart',
        'websocket.connect',
    ]);
    const isMinecraft = isMinecraftServer(server.attributes);
    const running = state === 'running';

    const status = useMinecraftStatus(uuid, isMinecraft && running && canWatch);
    const lists = useMinecraftLists(uuid, isMinecraft && canRead);
    const properties = useMinecraftProperties(uuid, isMinecraft && canRead);

    let mode: MinecraftChangeMode | null = null;

    if (running && canConsole) {
        mode = 'console';
    } else if (state === 'offline' && canRead && canWrite) {
        mode = 'files';
    }

    const actions = useMemo<MinecraftPageModel['actions']>(() => {
        const refresh = async (keys: readonly (readonly unknown[])[], settle: boolean) => {
            if (settle) {
                await wait(COMMAND_SETTLE_MS);
            }

            await Promise.all(keys.map((queryKey) => queryClient.invalidateQueries({ queryKey })));
        };

        const report = (cause: unknown): never => {
            notifyHttpError(cause, __('Unable to update the server'));
            throw cause;
        };

        const requireMode = (): MinecraftChangeMode => {
            if (!mode) {
                const message = __('The lists cannot be changed right now.');

                notifyServerError(message);
                throw new Error(message);
            }

            return mode;
        };

        return {
            addPlayer: async (list, name) => {
                const current = requireMode();
                const valid = current === 'files' ? isJavaPlayerName(name) : isValidPlayerName(name);

                if (!valid) {
                    const message =
                        current === 'files' && isValidPlayerName(name)
                            ? __('Bedrock players can only be added while the server is running.')
                            : __('Enter a valid player name: 2 to 16 letters, numbers or underscores.');

                    notifyServerError(message);
                    throw new Error(message);
                }

                await updateMinecraftList(uuid, list, 'add', name, current).catch(report);
                await refresh([minecraftListsQueryKey(uuid)], current === 'console');
            },
            removePlayer: async (list, name) => {
                const current = requireMode();

                await updateMinecraftList(uuid, list, 'remove', name, current).catch(report);
                await refresh([minecraftListsQueryKey(uuid)], current === 'console');
            },
            kick: async (name) => {
                await kickMinecraftPlayer(uuid, name).catch(report);
                await refresh([minecraftStatusQueryKey(uuid)], true);
            },
            setWhitelist: async (enabled) => {
                const current = requireMode();

                await setMinecraftWhitelist(uuid, enabled, current).catch(report);
                await refresh([minecraftPropertiesQueryKey(uuid)], current === 'console');
            },
            saveProperties: async (content) => {
                await saveMinecraftProperties(uuid, content).catch((cause: unknown) => {
                    notifyHttpError(cause, __('Unable to save server.properties'));
                    throw cause;
                });
                await refresh([minecraftPropertiesQueryKey(uuid)], false);
            },
            restart: async () => {
                await sendPower(sendPowerActionInput(uuid, 'restart'));
            },
        };
    }, [uuid, mode, queryClient, sendPower]);

    return useMemo(
        () => ({
            isMinecraft,
            state,
            mode,
            permissions: { console: canConsole, read: canRead, write: canWrite, restart: canRestart },
            status: running ? (status.data ?? null) : null,
            lists: {
                ...queryProgress(lists.data, lists.error, canRead),
                data: lists.data ?? null,
            },
            properties: {
                ...queryProgress(properties.data, properties.error, canRead),
                exists: properties.data?.exists ?? false,
                content: properties.data?.exists ? properties.data.content : null,
            },
            actions,
        }),
        [
            isMinecraft,
            state,
            mode,
            canConsole,
            canRead,
            canWrite,
            canRestart,
            running,
            status.data,
            lists.data,
            lists.error,
            properties.data,
            properties.error,
            actions,
        ]
    );
}

const resolved = async () => {};

const PROPERTIES = [
    '#Minecraft server properties',
    'allow-flight=false',
    'difficulty=easy',
    'enforce-whitelist=false',
    'gamemode=survival',
    'hardcore=false',
    'max-players=20',
    'motd=A Minecraft Server',
    'online-mode=true',
    'pvp=true',
    'simulation-distance=10',
    'spawn-protection=16',
    'view-distance=10',
    'white-list=true',
    '',
].join('\n');

const fixture = (options: Partial<MinecraftPageModel> = {}): MinecraftPageModel => ({
    isMinecraft: true,
    state: 'running',
    mode: 'console',
    permissions: { console: true, read: true, write: true, restart: true },
    status: {
        reachable: true,
        players: { online: 2, max: 20, sample: ['Steve', 'Alex'] },
        version: 'Paper 1.21.4',
        motd: 'A Minecraft Server',
    },
    lists: {
        loading: false,
        error: null,
        data: {
            whitelist: [
                { name: 'Steve', uuid: null },
                { name: 'Alex', uuid: null },
            ],
            ops: [{ name: 'Steve', uuid: null, level: 4 }],
            banned: [{ name: 'Griefer', uuid: null, reason: 'Banned by an operator.', expires: 'forever' }],
        },
    },
    properties: { loading: false, error: null, exists: true, content: PROPERTIES },
    actions: {
        addPlayer: resolved,
        removePlayer: resolved,
        kick: resolved,
        setWhitelist: resolved,
        saveProperties: resolved,
        restart: resolved,
    },
    ...options,
});

implementViews({
    'page.server.minecraft': {
        use: useMinecraftPageModel,
        fixtures: {
            running: () => fixture(),
            stopped: () => fixture({ state: 'offline', mode: 'files', status: null }),
            unreachable: () =>
                fixture({
                    status: { reachable: false, players: { online: 0, max: 0, sample: [] }, version: '', motd: '' },
                }),
            readOnly: () =>
                fixture({ mode: null, permissions: { console: false, read: true, write: false, restart: false } }),
            noProperties: () => fixture({ properties: { loading: false, error: null, exists: false, content: null } }),
            loading: () =>
                fixture({
                    status: null,
                    lists: { loading: true, error: null, data: null },
                    properties: { loading: true, error: null, exists: false, content: null },
                }),
            notMinecraft: () => fixture({ isMinecraft: false }),
        },
    },
});

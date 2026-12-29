import { useMemo, useSyncExternalStore } from 'react';
import { useCoreTypes, useSwitchableEggs } from '@/api/server/glass';
import { consoleLog } from '@/components/client-tools/console/consoleLog';
import { useMinecraftStatus } from '@/api/server/minecraft/queries';
import { useCurrentServer } from '@/api/server/queries';
import { useServerStartup } from '@/api/server/startup/queries';
import {
    BUILD_VARIABLES,
    detectLoader,
    extractGameVersion,
    loaderKind,
    VERSION_VARIABLES,
    type MinecraftLoader,
} from '@/lib/minecraftTools';
import { eggText } from '@/lib/eggText';
import { usePermissions } from '@/plugins/usePermissions';
import { useServerStatus } from '@/state/server';

export interface MinecraftStartupVariable {
    readonly key: string;
    readonly name: string;
    readonly description: string;
    readonly value: string;
    readonly editable: boolean;
    readonly rules: string;
}

export interface MinecraftServerInfo {
    readonly uuid: string;
    readonly loader: MinecraftLoader | null;
    /** Whether the server takes mods or plugins; null for vanilla or when it cannot be told. */
    readonly kind: 'mods' | 'plugins' | null;
    /** The game version the server reports, or its version variable when that names one. */
    readonly gameVersion: string | null;
    readonly eggName: string | null;
    readonly versionVariable: MinecraftStartupVariable | null;
    readonly buildVariable: MinecraftStartupVariable | null;
}

/** MCJars' core names as loaders: forks of Paper load plugins, hybrids such as Mohist load Forge mods. */
const CORE_LOADERS = new Map([
    ['LEGACY_FABRIC', 'fabric'],
    ['VELOCITY_CTD', 'velocity'],
    ['ARCLIGHT', 'forge'],
    ['MOHIST', 'forge'],
    ['YOUER', 'neoforge'],
    ['MAGMA', 'forge'],
    ['PUFFERFISH', 'paper'],
    ['CANVAS', 'paper'],
    ['DIVINEMC', 'paper'],
    ['LEAF', 'paper'],
    ['LEAVES', 'paper'],
    ['ASPAPER', 'paper'],
    ['PLUTO', 'paper'],
    ['SPONGE', 'vanilla'],
]);

const coreLoader = (type: string): string => CORE_LOADERS.get(type) ?? type.toLowerCase();

const CONSOLE_VERSION = [
    /\(MC: ([\d.]+)\)/,
    /Starting minecraft server version ([\w.-]+)/,
    /--fml\.mcVersion, ([\d.]+)/,
];
const CONSOLE_BRAND = [/This server is running (\w+)/, /(fabric|forge|neoforge|quilt)/i];

/** The first capture of the first pattern that matches the line. */
const captured = (patterns: readonly RegExp[], line: string) =>
    patterns.map((pattern) => pattern.exec(line)?.[1]).find((value) => value !== undefined) ?? null;

/** What the server printed about itself when it started, from the console the panel keeps. */
function versionFromConsole(lines: readonly string[]) {
    let version: string | null = null;
    let brand: string | null = null;

    for (const line of lines.slice(0, 600)) {
        version ??= captured(CONSOLE_VERSION, line);
        brand ??= captured(CONSOLE_BRAND, line);

        if (version && brand) {
            break;
        }
    }

    return { version, brand };
}

type StartupData = ReturnType<typeof useServerStartup>['data'];

const startupVariables = (data: StartupData): MinecraftStartupVariable[] =>
    (data?.data ?? []).map(({ attributes }) => ({
        key: attributes.env_variable,
        name: eggText(attributes.name),
        description: eggText(attributes.description),
        value: attributes.server_value ?? attributes.default_value ?? '',
        editable: attributes.is_editable,
        rules: attributes.rules,
    }));

const findVariable = (variables: readonly MinecraftStartupVariable[], names: readonly string[]) =>
    names.map((name) => variables.find((variable) => variable.key === name)).find(Boolean) ?? null;

/** What the Minecraft tools know about the server: its loader, version and the variables that set them. */
export function useMinecraftServer(): MinecraftServerInfo {
    const server = useCurrentServer();
    const uuid = server?.attributes.uuid ?? '';
    const state = useServerStatus();
    const [canStartup, canWatch, canVersion] = usePermissions([
        'startup.read',
        'websocket.connect',
        'minecraft.version',
    ]);
    const installed = useCoreTypes(uuid, canVersion).data?.installed ?? null;
    const startup = useServerStartup(uuid, { enabled: canStartup });
    const eggs = useSwitchableEggs(uuid, canStartup);
    const status = useMinecraftStatus(uuid, state === 'running' && canWatch);
    // The console keeps the start-up lines even after they scroll by; `logVersion` changes as output arrives.
    const logVersion = useSyncExternalStore(consoleLog.subscribe, consoleLog.version);
    // eslint-disable-next-line react-hooks/exhaustive-deps
    const fromConsole = useMemo(() => versionFromConsole(consoleLog.lines()), [logVersion]);
    const reported = status.data?.reachable ? status.data.version : null;

    return useMemo(() => {
        const variables = startupVariables(startup.data);
        const versionVariable = findVariable(variables, VERSION_VARIABLES);
        const eggName = eggs.data?.current?.name ?? null;
        const loader = detectLoader(
            installed ? coreLoader(installed.type) : null,
            fromConsole.brand,
            eggName,
            reported,
            server?.attributes.invocation,
            variables.map((variable) => variable.key).join(' ')
        );

        return {
            uuid,
            loader,
            kind: loaderKind(loader),
            // What the server says it runs, then what the panel installed, then the egg's setting.
            gameVersion:
                fromConsole.version ??
                extractGameVersion(reported) ??
                installed?.version ??
                extractGameVersion(versionVariable?.value),
            eggName,
            versionVariable,
            buildVariable: findVariable(variables, BUILD_VARIABLES),
        };
    }, [uuid, startup.data, eggs.data, reported, server?.attributes.invocation, fromConsole, installed]);
}

/**
 * Helpers for the Minecraft page: recognising a Minecraft server, checking player names, and reading
 * and changing server.properties without disturbing the lines the form does not manage.
 */
import { __ } from '@/i18n';

/** What the client API tells about a server's egg. */
export interface MinecraftServerSource {
    readonly egg_features?: readonly string[] | null;
    readonly invocation?: string;
    readonly docker_image?: string;
}

/** The egg's features, start command and image: the same signals the server icon uses. */
export function isMinecraftServer(server: MinecraftServerSource): boolean {
    const features = server.egg_features ?? [];
    const text = `${server.invocation ?? ''} ${server.docker_image ?? ''}`.toLowerCase();

    return (
        features.includes('eula') ||
        features.includes('java_version') ||
        /minecraft|paper|purpur|spigot|bukkit|forge|fabric|server\.jar/.test(text)
    );
}

/** Java Edition names. */
export const isJavaPlayerName = (name: string): boolean => /^[A-Za-z0-9_]{2,16}$/.test(name);

/** Java names, plus the "." or "*" prefix Floodgate gives Bedrock players. */
export const isValidPlayerName = (name: string): boolean => /^[.*]?[A-Za-z0-9_]{2,16}$/.test(name);

export type MinecraftProperties = Record<string, string>;

const isComment = (line: string) => /^\s*[#!]/.test(line);

export function parseProperties(text: string): MinecraftProperties {
    const out: MinecraftProperties = {};

    for (const line of text.split(/\r?\n/)) {
        const at = line.indexOf('=');

        if (!isComment(line) && at > 0) {
            out[line.slice(0, at).trim()] = line.slice(at + 1);
        }
    }

    return out;
}

/** The file with the given keys changed. Comments, ordering, line endings and every other key stay as they were. */
export function applyProperties(text: string, changes: MinecraftProperties): string {
    const pending = new Set(Object.keys(changes));
    const newline = text.includes('\r\n') ? '\r\n' : '\n';
    const lines = text.split(/\r?\n/).map((line) => {
        const at = line.indexOf('=');

        if (isComment(line) || at <= 0) {
            return line;
        }

        const key = line.slice(0, at).trim();

        if (!pending.has(key)) {
            return line;
        }

        pending.delete(key);

        return `${key}=${changes[key]}`;
    });

    return lines.join(newline);
}

export type MinecraftPropertyField =
    | { key: string; type: 'text'; label: string; help?: string; maxLength?: number }
    | { key: string; type: 'number'; label: string; help?: string; min: number; max: number }
    | { key: string; type: 'toggle'; label: string; help?: string }
    | { key: string; type: 'select'; label: string; help?: string; options: [string, string][] };

export interface MinecraftPropertyGroup {
    id: string;
    title: string;
    fields: MinecraftPropertyField[];
}

/**
 * The settings offered as a form. A field only shows when its key is in the server's file, since
 * the keys differ between Minecraft versions.
 */
export const minecraftPropertyGroups = (): MinecraftPropertyGroup[] => [
    {
        id: 'general',
        title: __('General'),
        fields: [
            {
                key: 'motd',
                type: 'text',
                label: __('Server description (MOTD)'),
                help: __('The line shown under the server name in the multiplayer list.'),
                maxLength: 120,
            },
            { key: 'max-players', type: 'number', label: __('Maximum players'), min: 1, max: 1000 },
            {
                key: 'gamemode',
                type: 'select',
                label: __('Default game mode'),
                options: [
                    ['survival', __('Survival')],
                    ['creative', __('Creative')],
                    ['adventure', __('Adventure')],
                    ['spectator', __('Spectator')],
                ],
            },
            {
                key: 'difficulty',
                type: 'select',
                label: __('Difficulty'),
                options: [
                    ['peaceful', __('Peaceful')],
                    ['easy', __('Easy')],
                    ['normal', __('Normal')],
                    ['hard', __('Hard')],
                ],
            },
            {
                key: 'hardcore',
                type: 'toggle',
                label: __('Hardcore'),
                help: __('Players become spectators when they die.'),
            },
            { key: 'pvp', type: 'toggle', label: __('Player versus player (PvP)') },
        ],
    },
    {
        id: 'access',
        title: __('Access', { context: 'minecraft' }),
        fields: [
            {
                key: 'online-mode',
                type: 'toggle',
                label: __('Verify accounts with Mojang'),
                help: __('Turn off only for offline-mode servers or behind a proxy such as Velocity or BungeeCord.'),
            },
            {
                key: 'white-list',
                type: 'toggle',
                label: __('Whitelist'),
                help: __('Only players on the whitelist can join.'),
            },
            {
                key: 'enforce-whitelist',
                type: 'toggle',
                label: __('Enforce whitelist'),
                help: __('Kick players who are online but not on the whitelist when it is reloaded.'),
            },
            {
                key: 'spawn-protection',
                type: 'number',
                label: __('Spawn protection radius'),
                help: __('Blocks around the spawn point that only operators can change. 0 turns it off.'),
                min: 0,
                max: 512,
            },
        ],
    },
    {
        id: 'world',
        title: __('World'),
        fields: [
            {
                key: 'view-distance',
                type: 'number',
                label: __('View distance'),
                help: __('In chunks. Lower values use less memory and CPU.'),
                min: 2,
                max: 32,
            },
            {
                key: 'simulation-distance',
                type: 'number',
                label: __('Simulation distance'),
                help: __('How far from players mobs and crops stay active, in chunks.'),
                min: 2,
                max: 32,
            },
            {
                key: 'allow-flight',
                type: 'toggle',
                label: __('Allow flight'),
                help: __('Stops the server kicking players that mods let fly.'),
            },
            { key: 'allow-nether', type: 'toggle', label: __('Allow the Nether') },
            { key: 'enable-command-block', type: 'toggle', label: __('Command blocks') },
            {
                key: 'level-seed',
                type: 'text',
                label: __('World seed'),
                help: __('Only used when a new world is generated.'),
                maxLength: 64,
            },
        ],
    },
];

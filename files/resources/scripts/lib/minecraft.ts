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
    | { key: string; type: 'text'; label: string; help?: string; maxLength?: number; secret?: boolean }
    | { key: string; type: 'number'; label: string; help?: string; min?: number; max?: number }
    | { key: string; type: 'toggle'; label: string; help?: string }
    | { key: string; type: 'select'; label: string; help?: string; options: [string, string][] };

export interface MinecraftPropertyGroup {
    id: string;
    title: string;
    fields: MinecraftPropertyField[];
}

const permissionLevels = (): [string, string][] => [
    ['1', __('1 · Bypass spawn protection')],
    ['2', __('2 · Cheat commands and command blocks')],
    ['3', __('3 · Multiplayer management commands')],
    ['4', __('4 · All commands, including /stop')],
];

/**
 * The settings Minecraft documents, grouped, with labels and fitting controls. A field only shows
 * when its key is in the server's file, since the keys differ between Minecraft versions.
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
                key: 'force-gamemode',
                type: 'toggle',
                label: __('Force the default game mode'),
                help: __('Players are put in the default game mode every time they join.'),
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
            {
                key: 'hide-online-players',
                type: 'toggle',
                label: __('Hide the online player list'),
                help: __('The multiplayer list shows the player count but not the names.'),
            },
            {
                key: 'player-idle-timeout',
                type: 'number',
                label: __('Idle kick'),
                help: __('Minutes a player may stay idle before being kicked. 0 turns it off.'),
                min: 0,
            },
            {
                key: 'pause-when-empty-seconds',
                type: 'number',
                label: __('Pause when empty'),
                help: __('Seconds without players before the server pauses. 0 or less turns it off.'),
            },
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
                key: 'enforce-secure-profile',
                type: 'toggle',
                label: __('Require signed chat'),
                help: __('Only players with a Mojang-signed profile key can join.'),
            },
            {
                key: 'prevent-proxy-connections',
                type: 'toggle',
                label: __('Block proxy connections'),
                help: __('Kick players whose ISP differs from the one Mojang saw them log in from.'),
            },
            {
                key: 'accepts-transfers',
                type: 'toggle',
                label: __('Accept transfers'),
                help: __('Let other servers send players here with the transfer packet.'),
            },
            {
                key: 'spawn-protection',
                type: 'number',
                label: __('Spawn protection radius'),
                help: __('Blocks around the spawn point that only operators can change. 0 turns it off.'),
                min: 0,
                max: 512,
            },
            {
                key: 'op-permission-level',
                type: 'select',
                label: __('Operator permission level'),
                help: __('What /op gives a player.'),
                options: permissionLevels(),
            },
            {
                key: 'function-permission-level',
                type: 'select',
                label: __('Function permission level'),
                help: __('The permission level data pack functions run with.'),
                options: permissionLevels(),
            },
            {
                key: 'rate-limit',
                type: 'number',
                label: __('Packet rate limit'),
                help: __('Packets per second a player may send before being kicked. 0 turns it off.'),
                min: 0,
            },
            {
                key: 'log-ips',
                type: 'toggle',
                label: __('Log player IPs'),
                help: __('Write player IP addresses to the server log.'),
            },
        ],
    },
    {
        id: 'world',
        title: __('World'),
        fields: [
            {
                key: 'level-name',
                type: 'text',
                label: __('World folder'),
                help: __('The folder the world is loaded from. A new name generates a new world.'),
            },
            {
                key: 'level-seed',
                type: 'text',
                label: __('World seed'),
                help: __('Only used when a new world is generated.'),
                maxLength: 64,
            },
            {
                key: 'level-type',
                type: 'select',
                label: __('World type'),
                help: __('Only used when a new world is generated.'),
                options: [
                    ['minecraft:normal', __('Normal', { context: 'world' })],
                    ['minecraft:flat', __('Superflat')],
                    ['minecraft:large_biomes', __('Large biomes')],
                    ['minecraft:amplified', __('Amplified')],
                    ['minecraft:single_biome_surface', __('Single biome')],
                ],
            },
            {
                key: 'generator-settings',
                type: 'text',
                label: __('Generator settings'),
                help: __('JSON for superflat and other custom world types.'),
            },
            { key: 'generate-structures', type: 'toggle', label: __('Generate structures') },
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
                key: 'max-world-size',
                type: 'number',
                label: __('World border radius'),
                help: __('In blocks.'),
                min: 1,
                max: 29999984,
            },
            {
                key: 'allow-flight',
                type: 'toggle',
                label: __('Allow flight'),
                help: __('Stops the server kicking players that mods let fly.'),
            },
            { key: 'allow-nether', type: 'toggle', label: __('Allow the Nether') },
            { key: 'enable-command-block', type: 'toggle', label: __('Command blocks') },
            { key: 'spawn-monsters', type: 'toggle', label: __('Spawn monsters') },
            { key: 'spawn-animals', type: 'toggle', label: __('Spawn animals') },
            { key: 'spawn-npcs', type: 'toggle', label: __('Spawn villagers') },
        ],
    },
    {
        id: 'resource-packs',
        title: __('Resource and data packs'),
        fields: [
            {
                key: 'resource-pack',
                type: 'text',
                label: __('Resource pack URL'),
                help: __('A direct download link to a .zip file.'),
            },
            {
                key: 'resource-pack-sha1',
                type: 'text',
                label: __('Resource pack SHA-1'),
                help: __('Lets players skip downloading a pack they already have.'),
                maxLength: 40,
            },
            { key: 'resource-pack-id', type: 'text', label: __('Resource pack ID') },
            {
                key: 'resource-pack-prompt',
                type: 'text',
                label: __('Resource pack prompt'),
                help: __('The message shown when players are asked to use the pack.'),
            },
            {
                key: 'require-resource-pack',
                type: 'toggle',
                label: __('Require the resource pack'),
                help: __('Players who decline it are disconnected.'),
            },
            {
                key: 'initial-enabled-packs',
                type: 'text',
                label: __('Enabled data packs'),
                help: __('Comma separated. Only used when a new world is generated.'),
            },
            {
                key: 'initial-disabled-packs',
                type: 'text',
                label: __('Disabled data packs'),
                help: __('Comma separated. Only used when a new world is generated.'),
            },
        ],
    },
    {
        id: 'network',
        title: __('Network and performance'),
        fields: [
            {
                key: 'server-port',
                type: 'number',
                label: __('Server port'),
                help: __('Set from the server allocation on each start, so changes here are replaced.'),
                min: 1,
                max: 65535,
            },
            {
                key: 'server-ip',
                type: 'text',
                label: __('Bind address'),
                help: __('Leave empty to listen on every address.'),
            },
            {
                key: 'network-compression-threshold',
                type: 'number',
                label: __('Compression threshold'),
                help: __('Packets larger than this many bytes are compressed. -1 turns compression off.'),
                min: -1,
            },
            {
                key: 'max-tick-time',
                type: 'number',
                label: __('Watchdog timeout'),
                help: __('Milliseconds one tick may take before the server stops itself. -1 turns it off.'),
                min: -1,
            },
            {
                key: 'max-chained-neighbor-updates',
                type: 'number',
                label: __('Chained neighbour updates'),
                help: __('Block updates in a row before the rest are skipped. Negative values remove the limit.'),
            },
            {
                key: 'entity-broadcast-range-percentage',
                type: 'number',
                label: __('Entity broadcast range'),
                help: __('Percentage of the normal distance entities are sent to players from.'),
                min: 10,
                max: 1000,
            },
            {
                key: 'sync-chunk-writes',
                type: 'toggle',
                label: __('Synchronous chunk writes'),
                help: __('Safer world saves at some cost to performance.'),
            },
            {
                key: 'region-file-compression',
                type: 'select',
                label: __('Region file compression'),
                options: [
                    ['deflate', 'deflate'],
                    ['lz4', 'lz4'],
                    ['none', __('None', { context: 'compression' })],
                ],
            },
            {
                key: 'use-native-transport',
                type: 'toggle',
                label: __('Native network transport'),
                help: __('Faster networking on Linux.'),
            },
            {
                key: 'enable-status',
                type: 'toggle',
                label: __('Answer status requests'),
                help: __('Off makes the server look offline in the multiplayer list, though players can still join.'),
            },
            { key: 'enable-jmx-monitoring', type: 'toggle', label: __('JMX monitoring') },
        ],
    },
    {
        id: 'remote',
        title: __('Remote access'),
        fields: [
            {
                key: 'enable-rcon',
                type: 'toggle',
                label: __('RCON'),
                help: __('Remote console access over the network.'),
            },
            { key: 'rcon.port', type: 'number', label: __('RCON port'), min: 1, max: 65535 },
            { key: 'rcon.password', type: 'text', label: __('RCON password'), secret: true },
            { key: 'broadcast-rcon-to-ops', type: 'toggle', label: __('Show RCON commands to operators') },
            { key: 'broadcast-console-to-ops', type: 'toggle', label: __('Show console commands to operators') },
            {
                key: 'enable-query',
                type: 'toggle',
                label: __('Query'),
                help: __('Lets server lists read details such as the player list over GameSpy4.'),
            },
            { key: 'query.port', type: 'number', label: __('Query port'), min: 1, max: 65535 },
        ],
    },
];

/** A control for a key the form does not know, guessed from its current value. */
function guessedField(key: string, value: string): MinecraftPropertyField {
    if (value === 'true' || value === 'false') {
        return { key, type: 'toggle', label: key };
    }

    if (/^-?\d+$/.test(value.trim())) {
        return { key, type: 'number', label: key };
    }

    return { key, type: 'text', label: key };
}

/**
 * Every setting in the file as a form: the documented ones in their groups, then any other key
 * (from newer versions, mods or plugins) under "Other settings", in file order.
 */
export function propertyFormGroups(original: MinecraftProperties): MinecraftPropertyGroup[] {
    const groups = minecraftPropertyGroups();
    const known = new Set(groups.flatMap((group) => group.fields.map((field) => field.key)));
    const others = Object.keys(original)
        .filter((key) => !known.has(key))
        .map((key) => guessedField(key, original[key] ?? ''));

    for (const group of groups) {
        group.fields = group.fields.filter((field) => field.key in original);
    }

    groups.push({ id: 'other', title: __('Other settings'), fields: others });

    return groups.filter((group) => group.fields.length > 0);
}

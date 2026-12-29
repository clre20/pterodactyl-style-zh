/* oxlint-disable rules/design-tokens -- the MOTD colours are the game's own sixteen, which the preview has to
   draw exactly as Minecraft does whatever the panel's theme. */
import { __ } from '@/i18n';

/* -------------------------------------------------------------------------------------------------
 * The server's loader and game version
 * -----------------------------------------------------------------------------------------------*/

/** What the server runs, as Modrinth names loaders; `vanilla` takes neither mods nor plugins. */
export type MinecraftLoader =
    | 'paper'
    | 'purpur'
    | 'folia'
    | 'spigot'
    | 'bukkit'
    | 'velocity'
    | 'bungeecord'
    | 'waterfall'
    | 'fabric'
    | 'quilt'
    | 'forge'
    | 'neoforge'
    | 'vanilla';

export const MOD_LOADERS: readonly MinecraftLoader[] = ['fabric', 'quilt', 'forge', 'neoforge'];
export const PLUGIN_LOADERS: readonly MinecraftLoader[] = [
    'paper',
    'purpur',
    'folia',
    'spigot',
    'bukkit',
    'velocity',
    'bungeecord',
    'waterfall',
];

const LOADER_PATTERNS: readonly [RegExp, MinecraftLoader][] = [
    [/neo\s*forge/i, 'neoforge'],
    [/forge/i, 'forge'],
    [/quilt/i, 'quilt'],
    [/fabric/i, 'fabric'],
    [/folia/i, 'folia'],
    [/purpur/i, 'purpur'],
    [/paper|pufferfish/i, 'paper'],
    [/spigot/i, 'spigot'],
    [/bukkit/i, 'bukkit'],
    [/velocity/i, 'velocity'],
    [/waterfall/i, 'waterfall'],
    [/bungee/i, 'bungeecord'],
    [/vanilla|mojang/i, 'vanilla'],
];

/** Reads the loader from what the panel knows: the egg's name, the version the server reports, its start command. */
export function detectLoader(...hints: readonly (string | null | undefined)[]): MinecraftLoader | null {
    for (const hint of hints) {
        for (const [pattern, loader] of LOADER_PATTERNS) {
            if (hint && pattern.test(hint)) {
                return loader;
            }
        }
    }

    return null;
}

export const loaderKind = (loader: MinecraftLoader | null): 'mods' | 'plugins' | null => {
    if (loader === null || loader === 'vanilla') {
        return null;
    }

    return MOD_LOADERS.includes(loader) ? 'mods' : 'plugins';
};

export const loaderLabel = (loader: MinecraftLoader): string =>
    ({
        paper: 'Paper',
        purpur: 'Purpur',
        folia: 'Folia',
        spigot: 'Spigot',
        bukkit: 'Bukkit',
        velocity: 'Velocity',
        bungeecord: 'BungeeCord',
        waterfall: 'Waterfall',
        fabric: 'Fabric',
        quilt: 'Quilt',
        forge: 'Forge',
        neoforge: 'NeoForge',
        vanilla: __('Vanilla'),
    })[loader];

/** A game version such as 1.21.4 in a longer text, like "Paper 1.21.4" or "git-Paper-232 (MC: 1.21.4)". */
export function extractGameVersion(...texts: readonly (string | null | undefined)[]): string | null {
    for (const text of texts) {
        const mc = text ? /MC:\s*(\d+\.\d+(?:\.\d+)?)/.exec(text) : null;
        // 1.x releases, and the year-numbered ones (26.1, 26.4.1, ...) Mojang names releases with since 2026.
        const plain = text ? /\b((?:1|2[5-9])\.\d{1,2}(?:\.\d{1,2})?)\b/.exec(text) : null;
        const found = mc?.[1] ?? plain?.[1];

        if (found) {
            return found;
        }
    }

    return null;
}

/** The egg variable that holds the game version, by the names the common eggs use. */
export const VERSION_VARIABLES = [
    'MINECRAFT_VERSION',
    'MC_VERSION',
    'VANILLA_VERSION',
    'SERVER_VERSION',
    'GAME_VERSION',
    'VERSION',
] as const;

export const BUILD_VARIABLES = [
    'BUILD_NUMBER',
    'BUILD',
    'FORGE_VERSION',
    'NEOFORGE_VERSION',
    'FABRIC_VERSION',
    'LOADER_VERSION',
] as const;

/* -------------------------------------------------------------------------------------------------
 * MOTD: § formatting codes and the escaping server.properties uses
 * -----------------------------------------------------------------------------------------------*/

export const MOTD_COLORS = [
    { code: '0', name: 'black', hex: '#000000' },
    { code: '1', name: 'dark_blue', hex: '#0000AA' },
    { code: '2', name: 'dark_green', hex: '#00AA00' },
    { code: '3', name: 'dark_aqua', hex: '#00AAAA' },
    { code: '4', name: 'dark_red', hex: '#AA0000' },
    { code: '5', name: 'dark_purple', hex: '#AA00AA' },
    { code: '6', name: 'gold', hex: '#FFAA00' },
    { code: '7', name: 'gray', hex: '#AAAAAA' },
    { code: '8', name: 'dark_gray', hex: '#555555' },
    { code: '9', name: 'blue', hex: '#5555FF' },
    { code: 'a', name: 'green', hex: '#55FF55' },
    { code: 'b', name: 'aqua', hex: '#55FFFF' },
    { code: 'c', name: 'red', hex: '#FF5555' },
    { code: 'd', name: 'light_purple', hex: '#FF55FF' },
    { code: 'e', name: 'yellow', hex: '#FFFF55' },
    { code: 'f', name: 'white', hex: '#FFFFFF' },
] as const;

export const MOTD_FORMATS = [
    { code: 'l', name: 'bold' },
    { code: 'o', name: 'italic' },
    { code: 'n', name: 'underline' },
    { code: 'm', name: 'strikethrough' },
    { code: 'k', name: 'obfuscated' },
    { code: 'r', name: 'reset' },
] as const;

export interface MotdSegment {
    readonly text: string;
    readonly color: string;
    readonly bold: boolean;
    readonly italic: boolean;
    readonly underline: boolean;
    readonly strikethrough: boolean;
    readonly obfuscated: boolean;
}

const DEFAULT_MOTD_COLOR = '#AAAAAA';

/** Splits MOTD text into runs of one style; a colour code resets the formats, as the game does. */
export function parseMotd(text: string): MotdSegment[][] {
    return text.split('\n').map((line) => {
        const segments: MotdSegment[] = [];
        let style: Omit<MotdSegment, 'text'> = {
            color: DEFAULT_MOTD_COLOR,
            bold: false,
            italic: false,
            underline: false,
            strikethrough: false,
            obfuscated: false,
        };
        let buffer = '';
        const flush = () => {
            if (buffer) {
                segments.push({ ...style, text: buffer });
                buffer = '';
            }
        };

        for (let index = 0; index < line.length; index++) {
            const char = line[index]!;
            const code = line[index + 1]?.toLowerCase();

            if (char === '§' && code) {
                const color = MOTD_COLORS.find((entry) => entry.code === code);

                flush();
                if (color) {
                    style = {
                        color: color.hex,
                        bold: false,
                        italic: false,
                        underline: false,
                        strikethrough: false,
                        obfuscated: false,
                    };
                } else if (code === 'r') {
                    style = {
                        color: DEFAULT_MOTD_COLOR,
                        bold: false,
                        italic: false,
                        underline: false,
                        strikethrough: false,
                        obfuscated: false,
                    };
                } else if (code === 'l') {
                    style = { ...style, bold: true };
                } else if (code === 'o') {
                    style = { ...style, italic: true };
                } else if (code === 'n') {
                    style = { ...style, underline: true };
                } else if (code === 'm') {
                    style = { ...style, strikethrough: true };
                } else if (code === 'k') {
                    style = { ...style, obfuscated: true };
                }

                index++;
                continue;
            }

            buffer += char;
        }

        flush();

        return segments;
    });
}

/** The visible text of a MOTD, without its codes. */
export const stripMotd = (text: string): string => text.replaceAll(/§[0-9a-fk-or]/gi, '');

const CONTROL_ESCAPES = new Map([
    ['n', '\n'],
    ['t', '\t'],
    ['r', '\r'],
    ['f', '\f'],
]);

/** A server.properties value as text: \uXXXX, \n and the other backslash escapes undone. */
export function decodePropertyValue(value: string): string {
    return value.replaceAll(/\\(u[0-9a-fA-F]{4}|.)/g, (_, escape: string) => {
        if (escape.length === 5) {
            return String.fromCharCode(Number.parseInt(escape.slice(1), 16));
        }

        return CONTROL_ESCAPES.get(escape) ?? escape;
    });
}

/**
 * Text as a server.properties value. Anything outside ASCII is written as \uXXXX, which every
 * server version reads correctly whatever encoding it expects the file in.
 */
export function encodePropertyValue(text: string): string {
    let out = '';

    for (const char of text) {
        const code = char.charCodeAt(0);

        if (char === '\\') {
            out += '\\\\';
        } else if (char === '\n') {
            out += '\\n';
        } else if (char === '\r') {
            continue;
        } else if (code < 0x20 || code > 0x7e) {
            // Each UTF-16 unit on its own, so characters beyond the BMP become a surrogate pair.
            for (let unit = 0; unit < char.length; unit++) {
                out += `\\u${char.charCodeAt(unit).toString(16).padStart(4, '0').toUpperCase()}`;
            }
        } else {
            out += char;
        }
    }

    return out;
}

/* -------------------------------------------------------------------------------------------------
 * Crash and log analysis
 * -----------------------------------------------------------------------------------------------*/

export type FindingSeverity = 'critical' | 'warning' | 'info';

export interface CrashFinding {
    readonly id: string;
    readonly severity: FindingSeverity;
    readonly title: string;
    readonly explanation: string;
    readonly fixes: readonly string[];
    /** The lines that matched, with their line numbers. */
    readonly evidence: readonly { readonly line: number; readonly text: string }[];
    /** Mods or plugins the log names as involved. */
    readonly suspects: readonly string[];
}

export interface CrashAnalysis {
    readonly findings: readonly CrashFinding[];
    /** What the log says about the server. */
    readonly facts: {
        readonly gameVersion: string | null;
        readonly loader: MinecraftLoader | null;
        readonly java: string | null;
        readonly description: string | null;
        readonly lines: number;
    };
}

interface Rule {
    readonly id: string;
    readonly severity: FindingSeverity;
    readonly patterns: readonly RegExp[];
    readonly title: () => string;
    readonly explanation: (match: RegExpExecArray, text: string) => string;
    readonly fixes: (match: RegExpExecArray, text: string) => string[];
    /** Names of the mods or plugins involved, read from the whole text. */
    readonly suspects?: (text: string, match: RegExpExecArray) => string[];
}

/** Class file versions to the Java release that reads them. */
const CLASS_VERSION_TABLE = {
    '52': '8',
    '55': '11',
    '60': '16',
    '61': '17',
    '62': '18',
    '63': '19',
    '64': '20',
    '65': '21',
    '66': '22',
    '67': '23',
    '68': '24',
    '69': '25',
} as const satisfies Record<string, string>;

const CLASS_VERSIONS = new Map<string, string>(Object.entries(CLASS_VERSION_TABLE));

/** The Java release for a class file version, or the version itself when it is not known. */
const javaFor = (classVersion: string | undefined) => CLASS_VERSIONS.get(classVersion ?? '') ?? classVersion;

const unique = (items: readonly string[]) => [...new Set(items.map((item) => item.trim()).filter(Boolean))];

const allMatches = (text: string, pattern: RegExp, group = 1) =>
    unique(
        [
            ...text.matchAll(
                new RegExp(pattern.source, pattern.flags.includes('g') ? pattern.flags : `${pattern.flags}g`)
            ),
        ].map((m) => m[group] ?? '')
    );

const RULES: readonly Rule[] = [
    {
        id: 'java-version',
        severity: 'critical',
        patterns: [
            /UnsupportedClassVersionError:.*class file version (\d+)\.\d+.*?up to (\d+)\.\d+/,
            /has been compiled by a more recent version of the Java Runtime \(class file version (\d+)\.\d+\), this version of the Java Runtime only recognizes class file versions up to (\d+)\.\d+/,
        ],
        title: () => __('The server needs a newer Java'),
        explanation: (match) =>
            __('Something was built for Java {{needed}}, but the server runs Java {{running}}.', {
                needed: javaFor(match[1]),
                running: javaFor(match[2]),
            }),
        fixes: (match) => [
            __('On the Startup page, pick a Docker image with Java {{needed}} or newer, then start the server again.', {
                needed: javaFor(match[1]),
            }),
            __('Minecraft 1.20.5 and newer need Java 21; 1.18 to 1.20.4 need Java 17.'),
        ],
    },
    {
        id: 'java-too-new',
        severity: 'critical',
        patterns: [
            /Unsupported Java detected \(([\d.]+)\)|requires a Java version (?:between|of at most) ([\d.]+)/i,
            /java\.lang\.NoSuchFieldException: ofDays|sun\.misc\.Unsafe.*not found/,
        ],
        title: () => __('The Java version does not fit this server'),
        explanation: () => __('The server or one of its mods does not support the Java it was started with.'),
        fixes: () => [
            __('Pick the Docker image the loader asks for on the Startup page. Old versions such as 1.12 need Java 8.'),
        ],
    },
    {
        id: 'out-of-memory',
        severity: 'critical',
        patterns: [
            /java\.lang\.OutOfMemoryError: ?(Java heap space|GC overhead limit exceeded|Metaspace)?/,
            /There is insufficient memory for the Java Runtime/,
        ],
        title: () => __('The server ran out of memory'),
        explanation: (match) =>
            match[1]
                ? __('Java reported "{{kind}}": the memory it was given filled up.', { kind: match[1] })
                : __('Java could not get the memory it needs.'),
        fixes: () => [
            __('Give the server more memory, or lower view-distance and simulation-distance in the settings.'),
            __("Keep -Xmx below the server's memory limit; Java also needs some memory outside the heap."),
            __('Large modpacks, many loaded chunks and some mods use a lot of memory; look for one that leaks.'),
        ],
    },
    {
        id: 'container-killed',
        severity: 'critical',
        patterns: [/Out of memory: Killed process|OOM ?killer|exit code:? 137|signal: killed/i],
        title: () => __('The server was stopped for using too much memory'),
        explanation: () =>
            __('The container went over its memory limit and was stopped by the system, not by Minecraft.'),
        fixes: () => [__("Set -Xmx about 10–15% lower than the server's memory limit, or raise the limit.")],
    },
    {
        id: 'port-in-use',
        severity: 'critical',
        patterns: [/FAILED TO BIND TO PORT|Address already in use|BindException/i],
        title: () => __('The server port is already in use'),
        explanation: () => __('Another program, or an earlier copy of this server that did not stop, holds the port.'),
        fixes: () => [
            __('Leave server-port in server.properties at the port shown on the Network page, and server-ip empty.'),
            __('Stop the server, wait a moment and start it again; kill it if an old copy is still running.'),
        ],
    },
    {
        id: 'eula',
        severity: 'critical',
        patterns: [/You need to agree to the EULA in order to run the server/i],
        title: () => __('The Minecraft EULA has not been accepted'),
        explanation: () => __('The server does not start until eula.txt says eula=true.'),
        fixes: () => [__('Accept the EULA when the console asks, or set eula=true in eula.txt.')],
    },
    {
        id: 'jar-missing',
        severity: 'critical',
        patterns: [/Unable to access jarfile (\S+)|Error: Invalid or corrupt jarfile (\S+)/],
        title: () => __('The server jar is missing or damaged'),
        explanation: (match) => __('Java could not open {{file}}.', { file: match[1] ?? match[2] ?? 'server.jar' }),
        fixes: () => [
            __('Check the jar name on the Startup page matches the file in the server folder.'),
            __('Reinstall the server to download the jar again.'),
        ],
    },
    {
        id: 'missing-dependency',
        severity: 'critical',
        patterns: [
            /Mod ['"]?([^'"\s]+)['"]? \(([^)]+)\) [\d.\w+-]* requires (?:any version of |version [^ ]+ of )?(?:mod )?['"]?([^'",\s]+)['"]?/,
            /Missing or unsupported mandatory dependencies/,
            // Forge: "Mod create requires flywheel 0.6.10 or above" and "Mod ID: 'x', Requested by: 'y'".
            /Mod (\S+) requires (\S+) [\d.]+ or above/,
            /Mod ID: '([^']+)', Requested by: '([^']+)'/,
            /Unknown\/missing dependency plugins: \[([^\]]+)\]/,
            /requires (?:any version of )?['"]?([\w-]+)['"]?, which is missing/,
            /Unknown dependency: (\S+)|depend:? \[([^\]]+)\]/,
        ],
        title: () => __('A mod or plugin is missing something it needs'),
        explanation: () => __('One of them needs another mod, plugin or library that is not installed.'),
        fixes: () => [
            __('Install the dependency the lines below name, in a version that fits this game version.'),
            __(
                'Fabric mods often need Fabric API; many Forge mods need a library mod such as Architectury or Cloth Config.'
            ),
        ],
        suspects: (text) => [
            ...allMatches(text, /Mod ['"]?([^'"\s]+)['"]? \([^)]+\) [\d.\w+-]* requires/),
            ...allMatches(text, /requires (?:any version of )?['"]?([\w-]+)['"]?, which is missing/),
            ...allMatches(text, /Unknown dependency: (\S+)/),
            ...allMatches(text, /Mod \S+ requires (\S+) [\d.]+ or above/),
            ...allMatches(text, /Mod ID: '([^']+)', Requested by:/),
            ...allMatches(text, /Unknown\/missing dependency plugins: \[([^\]]+)\]/),
        ],
    },
    {
        id: 'incompatible-mod',
        severity: 'critical',
        patterns: [
            /Mod (\S+) requires minecraft ([^,\n]+)/i,
            /Incompatible mods? found!?/i,
            /which is incompatible with|is not compatible with Minecraft/i,
        ],
        title: () => __('A mod is made for another Minecraft version'),
        explanation: () => __('At least one mod does not support this game or loader version.'),
        fixes: () => [__('Download the mod again for this exact Minecraft version from the Mods tab, or remove it.')],
        suspects: (text) => allMatches(text, /Mod (\S+) requires minecraft/i),
    },
    {
        id: 'mixin',
        severity: 'critical',
        patterns: [
            /Mixin apply (?:for mod (\S+) )?failed|MixinApplyError|InvalidMixinException|Mixin transformation of .* failed/,
        ],
        title: () => __('Two mods conflict (mixin failure)'),
        explanation: () =>
            __(
                'A mod could not change the game the way it expected. It is usually out of date, or clashes with another mod.'
            ),
        fixes: () => [
            __('Update the mod named below, or turn it off and start again to confirm it is the cause.'),
            __('Performance mods that change the same code, such as two rendering or lighting mods, often clash.'),
        ],
        suspects: (text) => [
            ...allMatches(text, /Mixin apply for mod (\S+) failed/),
            ...allMatches(text, /from mod (\S+)\]/),
        ],
    },
    {
        id: 'duplicate-mod',
        severity: 'critical',
        patterns: [
            /Found duplicate mods?|DuplicateModsFoundException|Duplicate mods? found|Ambiguous plugin name `([^`]+)'/i,
        ],
        title: () => __('The same mod or plugin is installed twice'),
        explanation: () => __('Two files contain the same mod or plugin, often an old version left next to a new one.'),
        fixes: () => [__('Keep one file of each and delete the other from the mods or plugins folder.')],
        suspects: (text) => allMatches(text, /Ambiguous plugin name `([^`]+)'/),
    },
    {
        id: 'forge-mod-error',
        severity: 'critical',
        patterns: [/Suspected Mods?: ([^\n]+)/, /Mod File: (\S+)/, /Failure message: ([^\n]+)/],
        title: () => __('Forge named the mod that failed'),
        explanation: (match) => __('The crash report points at: {{what}}', { what: match[1] ?? '' }),
        fixes: () => [__('Update or remove the mods listed, then start the server again.')],
        suspects: (text) => [
            ...allMatches(text, /Suspected Mods?: ([^\n]+)/).flatMap((line) =>
                line.split(',').map((name) => name.replace(/\(.*$/, ''))
            ),
            ...allMatches(text, /Mod File: (?:.*\/)?([^/\s]+\.jar)/),
        ],
    },
    {
        id: 'plugin-load',
        severity: 'warning',
        patterns: [
            /Could not load '?plugins\/([^'\s]+)'?/,
            /Error occurred while enabling (\S+)/,
            /Cannot load plugin ([^:\n]+)/,
        ],
        title: () => __('A plugin failed to load'),
        explanation: () => __('The server keeps running without it, but its features are missing.'),
        fixes: () => [
            __('Make sure the plugin supports this server version and that its dependencies are installed.'),
            __('Look at the lines just after the error for the real cause.'),
        ],
        suspects: (text) => [
            ...allMatches(text, /Could not load '?plugins\/([^'\s]+)'?/),
            ...allMatches(text, /Error occurred while enabling (\S+)/),
        ],
    },
    {
        id: 'plugin-api',
        severity: 'warning',
        patterns: [/(NoSuchMethodError|NoClassDefFoundError|ClassNotFoundException): ([\w.$/]+)/],
        title: () => __('Something was built for another version'),
        explanation: (match) =>
            __('{{error}} for {{name}}: a mod or plugin calls code this server version does not have.', {
                error: match[1],
                name: match[2],
            }),
        fixes: () => [__('Update the mod or plugin in the stack trace, or remove it.')],
        suspects: (text) => [...allMatches(text, /at (?:[a-z]+\.){1,3}([a-z][\w]+)\.[\w.$]+\(/)].slice(0, 4),
    },
    {
        id: 'watchdog',
        severity: 'critical',
        patterns: [
            /The server has stopped responding!|A single server tick took [\d.]+ seconds|Watchdog Thread|ServerHangWatchdog/,
        ],
        title: () => __('The server froze'),
        explanation: () =>
            __(
                'One game tick took so long that the watchdog stopped the server. A heavy mod, plugin or a busy area of the world is usually behind it.'
            ),
        fixes: () => [
            __('Read the thread dump below the message: the first lines of the main thread show what it was doing.'),
            __(
                'Raise max-tick-time in the settings only to keep it running while you look; -1 turns the watchdog off.'
            ),
        ],
    },
    {
        id: 'world-corrupt',
        severity: 'warning',
        patterns: [
            /Failed to (?:load|read) (?:chunk|level|region)|Couldn't load chunk|Chunk file at .* is in the wrong location|corrupted|EOFException|ZipException|NbtException/i,
        ],
        title: () => __('Part of the world may be damaged'),
        explanation: () =>
            __('The server could not read some world data. A crash while saving or a full disk can cause it.'),
        fixes: () => [
            __('Restore the world from a backup on the Backups page.'),
            __('If only a few chunks are affected, deleting their region files makes the game generate them again.'),
        ],
    },
    {
        id: 'disk-full',
        severity: 'critical',
        patterns: [/No space left on device|Disk quota exceeded/i],
        title: () => __('The disk is full'),
        explanation: () => __('The server could not write files; saving the world can fail and damage it.'),
        fixes: () => [__('Delete old backups, logs or unused worlds, or ask for more disk space.')],
    },
    {
        id: 'lag',
        severity: 'info',
        patterns: [/Can't keep up! Is the server overloaded\? Running (\d+)ms or (\d+) ticks behind/],
        title: () => __('The server is lagging'),
        explanation: (match, text) =>
            __('It fell {{ms}} ms behind, and said so {{count}} times in this log.', {
                ms: match[1],
                count: (text.match(/Can't keep up!/g) ?? []).length,
            }),
        fixes: () => [
            __('Lower view-distance and simulation-distance, or pre-generate the world.'),
            __('Large farms and many entities slow ticks down; a profiler such as spark shows what takes the time.'),
        ],
    },
    {
        id: 'auth',
        severity: 'info',
        patterns: [
            /Failed to verify username|Authentication servers are down|You are not white-listed on this server|disconnected: .*?(Outdated client|Outdated server)/i,
        ],
        title: () => __('Players could not join'),
        explanation: () => __('The log shows players refused because of sign-in, the whitelist or their game version.'),
        fixes: () => [
            __('Players need the same game version as the server, unless a plugin such as ViaVersion is installed.'),
            __('Check the whitelist on the Players tab.'),
        ],
    },
    {
        id: 'exception',
        severity: 'warning',
        patterns: [/^(?:Caused by: )?((?:[a-z]+\.)+[A-Z]\w*(?:Exception|Error))(?::\s*([^\n]{0,200}))?/m],
        title: () => __('An error was thrown'),
        explanation: (match) => (match[2] ? `${match[1]}: ${match[2]}` : (match[1] ?? __('See the lines below.'))),
        fixes: () => [
            __(
                'The first "at" lines under the error name the code that failed; the package name usually tells which mod or plugin.'
            ),
        ],
        suspects: (text) => {
            const ignored =
                /^(java|javax|jdk|sun|net\.minecraft|com\.mojang|org\.bukkit|io\.papermc|org\.spigotmc|net\.minecraftforge|net\.fabricmc|cpw|org\.spongepowered|io\.netty|com\.google|org\.apache|it\.unimi|joptsimple|net\.neoforged|org\.objectweb)\./;
            const frames = [...text.matchAll(/^\s+at ((?:[\w$]+\.)+)[\w$<>]+\(/gm)].map((m) =>
                m[1]!.replace(/\.$/, '')
            );

            return unique(
                frames.filter((frame) => !ignored.test(frame)).map((frame) => frame.split('.').slice(0, 3).join('.'))
            ).slice(0, 4);
        },
    },
];

type Evidence = { line: number; text: string };

const firstMatch = (rule: Rule, text: string): RegExpExecArray | null => {
    for (const pattern of rule.patterns) {
        const match = pattern.exec(text);

        if (match) {
            return match;
        }
    }

    return null;
};

/** The lines that show what a rule found: the first few that match it, or the line of its first match. */
function evidenceFor(rule: Rule, lines: readonly string[], text: string, match: RegExpExecArray): Evidence[] {
    const cut = (line: string) => line.slice(0, 400);

    if (rule.id === 'exception') {
        // The error with the first frames under it.
        const start = text.slice(0, match.index).split('\n').length - 1;

        return lines.slice(start, start + 6).map((line, offset) => ({ line: start + offset + 1, text: cut(line) }));
    }

    const patterns = rule.patterns.map((pattern) => new RegExp(pattern.source, pattern.flags.replace('g', '')));
    const found: Evidence[] = [];

    for (const [index, line] of lines.entries()) {
        if (found.length >= 6) {
            break;
        }

        if (patterns.some((pattern) => pattern.test(line))) {
            found.push({ line: index + 1, text: cut(line) });
        }
    }

    if (found.length > 0) {
        return found;
    }

    const at = text.slice(0, match.index).split('\n').length;

    return [{ line: at, text: cut(lines[at - 1] ?? match[0]) }];
}

const SEVERITY_ORDER = { critical: 0, warning: 1, info: 2 } satisfies Record<FindingSeverity, number>;

/** What a crash report or log says about the server: its version, loader and Java. */
function crashFacts(text: string, lines: number): CrashAnalysis['facts'] {
    return {
        gameVersion: extractGameVersion(
            /Minecraft Version: ([^\n]+)/.exec(text)?.[1],
            /Starting minecraft server version ([^\n]+)/.exec(text)?.[1],
            /MC: ([\d.]+)/.exec(text)?.[0]
        ),
        loader: detectLoader(
            /Is Modded: ([^\n]+)/.exec(text)?.[1],
            /This server is running ([^\n]+)/.exec(text)?.[1],
            /(Fabric Loader|Forge|NeoForge|Quilt Loader)\b/.exec(text)?.[1]
        ),
        java: /Java Version: ([^\n]+)/.exec(text)?.[1]?.trim() ?? /java version "?([\d._]+)/i.exec(text)?.[1] ?? null,
        description: /Description: ([^\n]+)/.exec(text)?.[1]?.trim() ?? null,
        lines,
    };
}

/** Reads a crash report or log and explains what went wrong, most serious first. */
export function analyzeCrash(text: string): CrashAnalysis {
    const lines = text.split(/\r?\n/);
    const findings: CrashFinding[] = [];
    let explained = false;

    for (const rule of RULES) {
        const match = firstMatch(rule, text);

        // A plain exception only matters when nothing more specific explained the failure.
        if (!match || (rule.id === 'exception' && explained)) {
            continue;
        }

        explained ||= rule.severity === 'critical';
        findings.push({
            id: rule.id,
            severity: rule.severity,
            title: rule.title(),
            explanation: rule.explanation(match, text),
            fixes: rule.fixes(match, text),
            evidence: evidenceFor(rule, lines, text, match),
            suspects: unique(rule.suspects?.(text, match) ?? []).slice(0, 8),
        });
    }

    findings.sort((a, b) => SEVERITY_ORDER[a.severity] - SEVERITY_ORDER[b.severity]);

    return { findings, facts: crashFacts(text, lines.length) };
}

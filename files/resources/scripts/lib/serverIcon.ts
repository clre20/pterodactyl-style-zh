import type { LucideIcon } from 'lucide-react';
import { Box, Code2, Cpu, Database, Gamepad2, Globe, Server } from 'lucide-react';

/** A Font Awesome Free icon chosen for an egg in the admin area (Admin → Eggs → egg). */
export interface EggIcon {
    name: string;
    /** Font Awesome style: solid, regular or brands. */
    style: 's' | 'r' | 'b';
    /** The icon's character in the Font Awesome webfont. */
    glyph: string;
    /** A `#rrggbb` colour, validated by the panel. */
    color: string | null;
}

/** The kind of server an egg runs; its colours live in overview-icons.css under `data-kind`. */
export type ServerKind = 'minecraft' | 'gpu' | 'game' | 'database' | 'web' | 'code' | 'generic';

export interface ServerIconChoice {
    kind: ServerKind;
    /** The automatic icon, used when the egg has no icon of its own. */
    icon: LucideIcon;
    /** Set when an admin chose an icon for the egg; drawn instead of "icon". */
    glyph: { char: string; style: EggIcon['style'] } | null;
    /** An admin-chosen colour that replaces the kind's colour. */
    color: string | null;
}

/** What the client API exposes about a server's egg (`egg_icon` comes from the client server resource). */
export interface ServerIconSource {
    egg_features?: string[] | null;
    invocation?: string;
    docker_image?: string;
    egg_icon?: EggIcon | null;
}

export const HEX_COLOR = /^#[0-9a-f]{6}$/i;

const icons = {
    minecraft: Box,
    gpu: Cpu,
    game: Gamepad2,
    database: Database,
    web: Globe,
    code: Code2,
    generic: Server,
} satisfies Record<ServerKind, LucideIcon>;

/** Picks the kind of server from the egg's features, the startup command and the Docker image. */
export function detectKind(server: ServerIconSource): ServerKind {
    const features = server.egg_features ?? [];
    const text = `${server.invocation ?? ''} ${server.docker_image ?? ''}`.toLowerCase();

    if (
        features.includes('eula') ||
        features.includes('java_version') ||
        /minecraft|paper|spigot|bungee|velocity|forge|fabric|\.jar/.test(text)
    ) {
        return 'minecraft';
    }

    if (/ollama|llama|vulkan|rocm|cuda|\bgpu\b|stable-diffusion|comfy/.test(text)) {
        return 'gpu';
    }

    if (
        features.includes('steam_disk_space') ||
        features.includes('gsl_token') ||
        /steamcmd|srcds|rust|valheim|terraria|\bark\b|palworld|hytale/.test(text)
    ) {
        return 'game';
    }

    if (/mysql|mariadb|postgres|redis|mongo/.test(text)) {
        return 'database';
    }

    if (/nginx|apache|caddy|php|wordpress/.test(text)) {
        return 'web';
    }

    if (/python|node|bun|deno|golang|\bgo\b|java|dotnet|discord|bot/.test(text)) {
        return 'code';
    }

    return 'generic';
}

/**
 * Picks an icon for a server. An icon an admin set on the egg wins; otherwise one is chosen
 * from the kind of server. Without a colour of its own a custom icon keeps the kind's colour.
 */
export default function serverIcon(server: ServerIconSource): ServerIconChoice {
    const kind = detectKind(server);
    const custom = server.egg_icon ?? null;

    return {
        kind,
        icon: icons[kind],
        glyph: custom ? { char: custom.glyph, style: custom.style } : null,
        color: custom?.color && HEX_COLOR.test(custom.color) ? custom.color : null,
    };
}

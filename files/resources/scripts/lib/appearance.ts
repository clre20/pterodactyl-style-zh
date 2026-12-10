import { useSyncExternalStore } from 'react';
import { applySpring, clampBounce, DEFAULT_BOUNCE } from '@/lib/spring';

/**
 * Admin → Settings → Appearance, as the server renders it into `window.SiteConfiguration.appearance`
 * (AppearanceSettings::forClient). The announcement and page backgrounds are only sent to signed-in users.
 */
export interface AppearanceBootstrap {
    /** Null keeps the active theme's own colours. */
    colors: { primary: string; secondary: string } | null;
    loginSubtitle: string | null;
    footerText: string | null;
    announcement: { id: string; level: AnnouncementLevel; text: string } | null;
    backgrounds: {
        page: string[];
        login: string[];
        mode: BackgroundMode;
        /** Seconds between slideshow images. */
        interval: number;
    };
    /** How springy every animation is, 0 (no overshoot) to 100 (wildly bouncy); see lib/spring.ts. */
    bounce: number;
}

export type AnnouncementLevel = 'info' | 'success' | 'warning' | 'danger';
export type BackgroundMode = 'random' | 'slideshow';

const empty: AppearanceBootstrap = {
    colors: null,
    loginSubtitle: null,
    footerText: null,
    announcement: null,
    backgrounds: { page: [], login: [], mode: 'random', interval: 30 },
    bounce: DEFAULT_BOUNCE,
};

const fromWindow = (): AppearanceBootstrap => {
    const value = (window as { SiteConfiguration?: { appearance?: Partial<AppearanceBootstrap> | null } })
        .SiteConfiguration?.appearance;

    return value
        ? {
              ...empty,
              ...value,
              backgrounds: { ...empty.backgrounds, ...value.backgrounds },
              bounce: clampBounce(value.bounce),
          }
        : empty;
};

let current: AppearanceBootstrap = 'window' in globalThis ? fromWindow() : empty;
const listeners = new Set<() => void>();

export const getAppearance = (): AppearanceBootstrap => current;

const subscribe = (listener: () => void) => {
    listeners.add(listener);

    return () => listeners.delete(listener);
};

export const useAppearance = (): AppearanceBootstrap => useSyncExternalStore(subscribe, getAppearance, getAppearance);

const HEX = /^#[0-9a-f]{6}$/i;

const channel = (value: number): number => {
    const c = value / 255;

    return c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4;
};

const luminance = (hex: string): number => {
    const n = Number.parseInt(hex.slice(1), 16);

    return 0.2126 * channel((n >> 16) & 255) + 0.7152 * channel((n >> 8) & 255) + 0.0722 * channel(n & 255);
};

/** White or near-black text, whichever reads better on the colour. */
export const readableOn = (hex: string): string => {
    const l = luminance(hex);
    const dark = 0.0056; // luminance of the near-black text

    return 1.05 / (l + 0.05) >= (l + 0.05) / (dark + 0.05) ? 'var(--color-white)' : 'var(--color-black)';
};

/** The official role tokens (packages/sdk/THEMES.md) the appearance colours set. */
const TOKENS = [
    '--primary',
    '--primary-foreground',
    '--ring',
    '--accent',
    '--accent-foreground',
    '--sidebar-primary',
    '--sidebar-primary-foreground',
    '--sidebar-ring',
] as const;

/**
 * Sets the accent role tokens on <html> as inline custom properties, which outrank the theme's
 * stylesheet values on the same element: `--primary` (buttons, links, selected items) from the primary
 * colour, `--accent` (highlights, the active navigation underline, the progress bar) from the secondary
 * one. Styles that derive glows or tints from these tokens follow automatically. Null removes them so
 * the active theme's own colours apply again.
 */
export function applyAppearanceColors(colors: AppearanceBootstrap['colors']): void {
    if (!('document' in globalThis)) {
        return;
    }

    const style = document.documentElement.style;

    if (!colors || !HEX.test(colors.primary) || !HEX.test(colors.secondary)) {
        for (const token of TOKENS) {
            style.removeProperty(token);
        }

        return;
    }

    const ring = `color-mix(in oklab, ${colors.primary} 60%, transparent)`;
    const values = {
        '--primary': colors.primary,
        '--primary-foreground': readableOn(colors.primary),
        '--ring': ring,
        '--accent': colors.secondary,
        '--accent-foreground': readableOn(colors.secondary),
        '--sidebar-primary': colors.primary,
        '--sidebar-primary-foreground': readableOn(colors.primary),
        '--sidebar-ring': ring,
    } satisfies Record<(typeof TOKENS)[number], string>;

    for (const token of TOKENS) {
        style.setProperty(token, values[token]);
    }
}

/** Replaces the values in use, such as after the admin saves the appearance settings, and re-applies the colours and spring. */
export function setAppearance(next: AppearanceBootstrap): void {
    current = next;
    applyAppearanceColors(next.colors);
    applySpring(next.bounce);
    for (const listener of listeners) {
        listener();
    }
}

/** Called once from the entry point, before the first render, so the page never flashes the default colours. */
export const bootAppearance = (): void => {
    applyAppearanceColors(current.colors);
    applySpring(current.bounce);
};

/* oxlint-disable rules/design-tokens -- an exported image cannot read the page's CSS variables: every look
   needs concrete colours (the glass look takes the theme's own, read at export time, as `ThemeColors`). */
/**
 * The five looks a usage chart can be downloaded in. Series colours were checked with the dataviz
 * palette validator (adjacent CVD ΔE ≥ 8, normal-vision ΔE ≥ 15, ≥ 3:1 against the plot surface); the
 * two looks without a hue difference (print, gradient) tell the series apart by dash pattern instead.
 */

export type ChartPresetId = 'glass' | 'slide' | 'print' | 'neon' | 'gradient';

export interface PresetSeriesStyle {
    color: string;
    /** Line width at 1200 × 675. */
    width: number;
    /** Dash pattern at 1200 × 675, the second channel where hue alone would not separate the lines. */
    dash?: number[];
    /** Opacity at the top of the area wash under the line; none when absent. */
    area?: number;
    opacity?: number;
}

export interface ChartPreset {
    id: ChartPresetId;
    dark: boolean;
    background:
        | { type: 'solid'; color: string; glows?: Glow[] }
        | { type: 'linear'; angle: number; stops: { offset: number; color: string }[]; glows?: Glow[] };
    /** A card drawn over the background (the glass look); content sits inside its padding. */
    panel?: { fill: string; stroke: string; sheen: string; radius: number; inset: number; padding: number };
    /** Content padding when there is no panel. */
    padding: number;
    accentRule?: string;
    border?: string;
    texture?: 'grid';
    ink: { primary: string; secondary: string; muted: string };
    grid: string;
    axis: string;
    series: PresetSeriesStyle[];
    /** The ring around the highlighted dot: the plot surface colour. */
    ring: string;
    callout: { fill: string; ink: string; stroke?: string };
    tile?: { fill: string; radius: number; stroke?: string };
    watermark: { color: string; opacity: number };
    glow?: boolean;
    layout: 'standard' | 'hero';
}

interface Glow {
    /** Centre as a fraction of the width and height. */
    x: number;
    y: number;
    /** Radius as a fraction of the longer side. */
    r: number;
    color: string;
    opacity: number;
}

/** The theme colours the glass look follows; read from the page's CSS variables when it can be. */
export interface ThemeColors {
    primary: string;
    accent: string;
    chart1: string;
    chart2: string;
}

/** The dark theme's defaults (packages/sdk/panel.css `.dark`), as sRGB hex. */
export const DEFAULT_THEME_COLORS: ThemeColors = {
    primary: '#615fff',
    accent: '#45baef',
    chart1: '#21d3ee',
    chart2: '#fdc700',
};

export const CHART_PRESET_IDS: readonly ChartPresetId[] = ['glass', 'slide', 'print', 'neon', 'gradient'];

/** Every look, with the glass look in the page's own colours. */
export function chartPresets(theme: ThemeColors = DEFAULT_THEME_COLORS) {
    return {
        // 1. The panel itself: deep navy, the primary/accent glows behind a frosted card, and the
        //    page's own chart colours, so the image matches what the admin sees.
        glass: {
            id: 'glass',
            dark: true,
            background: {
                type: 'solid',
                color: '#090d18',
                glows: [
                    { x: 0.04, y: -0.08, r: 0.62, color: theme.primary, opacity: 0.55 },
                    { x: 1.02, y: 0.36, r: 0.5, color: theme.accent, opacity: 0.3 },
                    { x: 0.46, y: 1.14, r: 0.55, color: theme.primary, opacity: 0.26 },
                ],
            },
            panel: { fill: '#ffffff0e', stroke: '#ffffff1f', sheen: '#ffffff', radius: 28, inset: 28, padding: 40 },
            padding: 0,
            ink: { primary: '#eef0f8', secondary: '#b7bdd3', muted: '#8c93ad' },
            grid: '#ffffff17',
            axis: '#ffffff33',
            series: [
                { color: theme.chart1, width: 2.5, area: 0.28 },
                { color: theme.chart2, width: 2 },
            ],
            ring: '#141a2c',
            callout: { fill: '#0d1222e6', ink: '#eef0f8', stroke: '#ffffff2e' },
            tile: { fill: '#ffffff0b', radius: 14, stroke: '#ffffff14' },
            watermark: { color: '#ffffff', opacity: 0.05 },
            layout: 'standard',
        },
        // 2. For slides and reports: white, generous margins, a thin accent rule, the validated
        //    blue/orange pair.
        slide: {
            id: 'slide',
            dark: false,
            background: { type: 'solid', color: '#ffffff' },
            padding: 64,
            accentRule: '#2a78d6',
            ink: { primary: '#111827', secondary: '#4b5563', muted: '#6b7280' },
            grid: '#e7e9ee',
            axis: '#c4c8d0',
            series: [
                { color: '#2a78d6', width: 2.5, area: 0.14 },
                { color: '#eb6834', width: 2 },
            ],
            ring: '#ffffff',
            callout: { fill: '#111827', ink: '#ffffff' },
            tile: { fill: '#f5f7fa', radius: 10 },
            watermark: { color: '#111827', opacity: 0.045 },
            layout: 'standard',
        },
        // 3. Print: black ink on white, hairlines, no fills; the second series is dashed.
        print: {
            id: 'print',
            dark: false,
            background: { type: 'solid', color: '#ffffff' },
            padding: 60,
            border: '#1a1a1a',
            ink: { primary: '#111111', secondary: '#3d3d3d', muted: '#5c5c5c' },
            grid: '#e3e3e3',
            axis: '#1a1a1a',
            series: [
                { color: '#111111', width: 1.75 },
                { color: '#111111', width: 1.25, dash: [6, 4] },
            ],
            ring: '#ffffff',
            callout: { fill: '#ffffff', ink: '#111111', stroke: '#111111' },
            watermark: { color: '#111111', opacity: 0.05 },
            layout: 'standard',
        },
        // 4. Neon: near-black graph paper, glowing cyan and pink lines.
        neon: {
            id: 'neon',
            dark: true,
            background: {
                type: 'solid',
                color: '#07060f',
                glows: [
                    { x: 0.1, y: 0.0, r: 0.45, color: '#2de2e6', opacity: 0.12 },
                    { x: 0.95, y: 1.0, r: 0.5, color: '#ff5fa2', opacity: 0.12 },
                ],
            },
            padding: 60,
            texture: 'grid',
            ink: { primary: '#f4f1ff', secondary: '#bdb6dc', muted: '#8f88b0' },
            grid: '#ffffff1a',
            axis: '#ffffff40',
            series: [
                { color: '#2de2e6', width: 2.5, area: 0.16 },
                { color: '#ff5fa2', width: 2 },
            ],
            ring: '#07060f',
            callout: { fill: '#120f24', ink: '#f4f1ff', stroke: '#2de2e680' },
            watermark: { color: '#2de2e6', opacity: 0.06 },
            glow: true,
            layout: 'standard',
        },
        // 5. A bold gradient card that leads with one big number; white lines, the second dashed.
        gradient: {
            id: 'gradient',
            dark: true,
            background: {
                type: 'linear',
                angle: 135,
                stops: [
                    { offset: 0, color: '#312e81' },
                    { offset: 0.55, color: '#6d28d9' },
                    { offset: 1, color: '#be185d' },
                ],
                glows: [{ x: 0.9, y: 0.05, r: 0.45, color: '#ffffff', opacity: 0.12 }],
            },
            padding: 64,
            ink: { primary: '#ffffff', secondary: '#e4dcff', muted: '#d0c6f5' },
            grid: '#ffffff26',
            axis: '#ffffff59',
            series: [
                { color: '#ffffff', width: 3, area: 0.24 },
                { color: '#ffd166', width: 2, dash: [7, 5] },
            ],
            ring: '#5b21b6',
            callout: { fill: '#ffffff', ink: '#3b0764' },
            watermark: { color: '#ffffff', opacity: 0.08 },
            layout: 'hero',
        },
    } satisfies Record<ChartPresetId, ChartPreset>;
}

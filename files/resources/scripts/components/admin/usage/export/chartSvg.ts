/**
 * Builds a usage chart as a self-contained SVG card: header, legend, the line chart with its own scales
 * and axes, a summary row and a footer. Pure string building with no DOM, so the same code renders the
 * dialog preview, the SVG download, the PNG (rasterised from this SVG) and the tests.
 *
 * Landscape sizes are designed at 1200 × 675 and scaled by `u`; square and portrait sizes get their own
 * top-down layout (see "Tall cards"), designed 900 wide.
 */
import type { ChartPreset, PresetSeriesStyle } from './chartPresets';
import {
    argMax,
    isReading,
    monotonePath,
    niceScale,
    round,
    segments,
    timeTicks,
    valueExtent,
    type ChartAxisKind,
    type LinearScale,
    type Point,
    type Reading,
} from './chartScales';
import { escapeXml, fitText, textWidth } from './chartText';

export { chartFilename, escapeXml, fitText, slug, textWidth } from './chartText';
export { monotonePath, niceScale, niceStep, periodParts, segments, timeTicks, valueExtent } from './chartScales';
export type { ChartAxisKind } from './chartScales';

export interface ChartExportSeries {
    label: string;
    /** One value per period; null or undefined is a gap. */
    values: readonly Reading[];
}

export interface ChartExportStat {
    label: string;
    value: string;
}

export interface ChartExportSpec {
    title: string;
    /** Whose usage: everything, a node or a server. */
    subject: string;
    /** The period, e.g. "This month · 2026-12-01 – 2026-12-21". */
    rangeText: string;
    /** ISO 8601 bucket starts in the panel timezone, e.g. "2026-12-01T00:00:00+08:00". */
    periods: readonly string[];
    granularity: 'hour' | 'day';
    /** BCP 47 locale for month names on long ranges. */
    locale: string;
    series: readonly ChartExportSeries[];
    /** Formats a value for labels; `tickFormat` (default `format`) for the y-axis. */
    format: (value: number) => string;
    tickFormat?: (value: number) => string;
    axis?: ChartAxisKind;
    /** Whether the y-axis starts at zero (false lets a temperature axis start near its lowest reading). */
    zero?: boolean;
    /** Marks the largest value of one series (`auto`: of whichever is highest) with a dot and a label. */
    highlight?: { series: number | 'auto'; label: string };
    summary: readonly ChartExportStat[];
    /** The large figure of a `hero` layout; falls back to the first summary item. */
    hero?: ChartExportStat;
    footerLeft: string;
    footerRight: string;
    watermark: string;
    /** Shown in the plot when no series has a value. */
    emptyText: string;
}

export interface ChartExportShow {
    title: boolean;
    legend: boolean;
    summary: boolean;
    watermark: boolean;
}

export interface ChartExportOptions {
    width: number;
    height: number;
    preset: ChartPreset;
    show: ChartExportShow;
    fontFamily?: string;
    /** Prefixes gradient and filter ids, so several SVGs can share one document. */
    idPrefix?: string;
}

/** Local fonts only: an SVG drawn as an image never loads the page's web fonts. */
export const DEFAULT_FONT_STACK =
    'Inter, "Segoe UI", -apple-system, BlinkMacSystemFont, Roboto, "Helvetica Neue", "Noto Sans TC", "PingFang TC", "Microsoft JhengHei", "Noto Sans CJK TC", "Hiragino Sans", sans-serif';

/* Markup -------------------------------------------------------------------------------------------- */

type AttrValue = string | number | undefined | null | false;

const OPACITY_OF: ReadonlyMap<string, string> = new Map([
    ['fill', 'fill-opacity'],
    ['stroke', 'stroke-opacity'],
    ['stop-color', 'stop-opacity'],
]);

/**
 * A colour attribute. `#rrggbbaa` is split into the colour and its `*-opacity`, which every SVG viewer
 * and editor understands (eight-digit hex is not universal outside browsers).
 */
export const paint = (key: string, color: string): string => {
    const match = /^#([0-9a-f]{6})([0-9a-f]{2})$/i.exec(color);
    const opacity = OPACITY_OF.get(key);

    if (match && opacity) {
        return `${key}="#${match[1]}" ${opacity}="${Math.round((parseInt(match[2]!, 16) / 255) * 1000) / 1000}"`;
    }

    return `${key}="${escapeXml(color)}"`;
};

const present = (entry: [string, AttrValue]): entry is [string, string | number] =>
    entry[1] !== undefined && entry[1] !== null && entry[1] !== false;

const attrs = (values: Record<string, AttrValue>): string =>
    Object.entries(values)
        .filter(present)
        .map(([key, value]) =>
            OPACITY_OF.has(key) ? paint(key, String(value)) : `${key}="${escapeXml(String(value))}"`
        )
        .join(' ');

const el = (name: string, values: Record<string, AttrValue>): string => `<${name} ${attrs(values)}/>`;

const text = (content: string, values: Record<string, AttrValue>): string =>
    `<text ${attrs(values)}>${escapeXml(content)}</text>`;

const stops = (color: string, from: number, to: number, end = 1): string =>
    el('stop', { offset: 0, 'stop-color': color, 'stop-opacity': from }) +
    el('stop', { offset: end, 'stop-color': color, 'stop-opacity': to });

/* Card context ----------------------------------------------------------------------------------- */

interface Box {
    x: number;
    y: number;
    w: number;
    h: number;
}

interface Card {
    spec: ChartExportSpec;
    preset: ChartPreset;
    show: ChartExportShow;
    width: number;
    height: number;
    /** Scale from the 1200 × 675 design (from the 900-wide tall design on a square or portrait card). */
    u: number;
    /** The tall sizes' text and spacing; null on a landscape card. */
    tall: TallSizes | null;
    /** A hairline: at least one pixel. */
    hair: string;
    id: (name: string) => string;
    defs: string[];
    body: string[];
    series: readonly ChartExportSeries[];
    style: (index: number) => PresetSeriesStyle;
}

const px = (card: Card, value: number): string => round(value * card.u);

/* Frame ---------------------------------------------------------------------------------------------- */

const drawGlows = (card: Card): void => {
    const { width, height, id } = card;

    for (const [index, glow] of (card.preset.background.glows ?? []).entries()) {
        const r = round(glow.r * Math.max(width, height));

        card.defs.push(
            `<radialGradient id="${id(`glow${index}`)}" cx="0.5" cy="0.5" r="0.5">${stops(glow.color, glow.opacity, 0)}</radialGradient>`
        );
        card.body.push(
            el('ellipse', {
                cx: round(glow.x * width),
                cy: round(glow.y * height),
                rx: r,
                ry: r,
                fill: `url(#${id(`glow${index}`)})`,
            })
        );
    }
};

const drawBackground = (card: Card): void => {
    const { preset, width, height, id } = card;
    const bg = preset.background;

    if (bg.type === 'linear') {
        const radians = ((bg.angle - 90) * Math.PI) / 180;
        const dx = Math.cos(radians) / 2;
        const dy = Math.sin(radians) / 2;
        const colorStops = bg.stops
            .map((stop) => el('stop', { offset: stop.offset, 'stop-color': stop.color }))
            .join('');

        card.defs.push(
            `<linearGradient id="${id('bg')}" x1="${round(0.5 - dx)}" y1="${round(0.5 - dy)}" x2="${round(0.5 + dx)}" y2="${round(0.5 + dy)}">${colorStops}</linearGradient>`
        );
        card.body.push(el('rect', { width, height, fill: `url(#${id('bg')})` }));
    } else {
        card.body.push(el('rect', { width, height, fill: bg.color }));
    }

    drawGlows(card);

    if (preset.texture === 'grid') {
        // A faint graph-paper texture behind everything (the neon look).
        const size = Math.round(32 * card.u);
        const line = el('path', {
            d: `M${size},0H0V${size}`,
            fill: 'none',
            stroke: preset.grid,
            'stroke-width': 1,
            opacity: 0.45,
        });

        card.defs.push(
            `<pattern id="${id('paper')}" width="${size}" height="${size}" patternUnits="userSpaceOnUse">${line}</pattern>`
        );
        card.body.push(el('rect', { width, height, fill: `url(#${id('paper')})` }));
    }
};

/** The background, and for a framed preset its card; returns the box the content is laid out in. */
const drawFrame = (card: Card): Box => {
    const { preset, width, height, id, u } = card;

    drawBackground(card);

    if (preset.panel) {
        const inset = preset.panel.inset * u;
        const padding = preset.panel.padding * u;
        const frame = {
            x: round(inset),
            y: round(inset),
            width: round(width - inset * 2),
            height: round(height - inset * 2),
            rx: round(preset.panel.radius * u),
        };

        card.defs.push(
            `<linearGradient id="${id('sheen')}" x1="0" y1="0" x2="0" y2="1">${stops(preset.panel.sheen, 0.07, 0, 0.4)}</linearGradient>`
        );
        card.body.push(
            el('rect', { ...frame, fill: preset.panel.fill, stroke: preset.panel.stroke, 'stroke-width': card.hair }),
            el('rect', { ...frame, fill: `url(#${id('sheen')})` })
        );

        const edge = inset + padding;

        return { x: edge, y: edge, w: width - edge * 2, h: height - edge * 2 };
    }

    if (preset.accentRule) {
        card.body.push(el('rect', { width, height: px(card, 6), fill: preset.accentRule }));
    }

    if (preset.border) {
        const inset = 20 * u;

        card.body.push(
            el('rect', {
                x: round(inset),
                y: round(inset),
                width: round(width - inset * 2),
                height: round(height - inset * 2),
                fill: 'none',
                stroke: preset.border,
                'stroke-width': card.hair,
            })
        );
    }

    const padding = preset.padding * u;

    return { x: padding, y: padding, w: width - padding * 2, h: height - padding * 2 };
};

/* Header ------------------------------------------------------------------------------------------- */

const legendWidth = (card: Card): number =>
    card.series.reduce(
        (sum, item, index) => sum + (index > 0 ? 52 : 30) * card.u + textWidth(item.label, 14 * card.u),
        0
    );

const drawLegend = (card: Card, startX: number, centerY: number): void => {
    const { u } = card;
    let x = startX;

    for (const [index, item] of card.series.entries()) {
        const style = card.style(index);

        card.body.push(
            el('line', {
                x1: round(x),
                y1: round(centerY),
                x2: round(x + 22 * u),
                y2: round(centerY),
                stroke: style.color,
                'stroke-width': round(Math.max(style.width, 2.5) * u),
                'stroke-linecap': style.dash ? 'butt' : 'round',
                'stroke-dasharray': style.dash?.map((part) => round(part * u)).join(' '),
            }),
            text(item.label, {
                x: round(x + 30 * u),
                y: round(centerY + 5 * u),
                'font-size': px(card, 14),
                'font-weight': 500,
                fill: card.preset.ink.secondary,
            })
        );
        x += 52 * u + textWidth(item.label, 14 * u);
    }
};

/** The eyebrow (subject · range), the title, and the legend on the title's line; returns the next y. */
const drawHeader = (card: Card, box: Box, top: number): number => {
    const { u, show, spec, preset } = card;
    const showLegend = show.legend && card.series.length > 0;

    if (!show.title) {
        if (showLegend) {
            drawLegend(card, box.x, top + 10 * u);

            return top + 32 * u;
        }

        return top;
    }

    const eyebrowSize = 15 * u;
    const titleSize = (preset.layout === 'hero' ? 30 : 34) * u;
    const eyebrow = [spec.subject, spec.rangeText].filter(Boolean).join('  ·  ');
    const legendW = showLegend ? legendWidth(card) : 0;
    const titleTop = top + eyebrowSize + 14 * u;

    card.body.push(
        text(fitText(eyebrow, eyebrowSize, box.w), {
            x: round(box.x),
            y: round(top + eyebrowSize),
            'font-size': round(eyebrowSize),
            'font-weight': 500,
            fill: preset.ink.secondary,
            'letter-spacing': round(0.2 * u),
        }),
        text(fitText(spec.title, titleSize, Math.max(box.w - legendW - 32 * u, box.w * 0.4), 700), {
            x: round(box.x),
            y: round(titleTop + titleSize * 0.86),
            'font-size': round(titleSize),
            'font-weight': 700,
            fill: preset.ink.primary,
            'letter-spacing': round(-0.2 * u),
        })
    );

    if (showLegend) {
        drawLegend(card, box.x + box.w - legendW, titleTop + titleSize * 0.5);
    }

    return titleTop + titleSize + 22 * u;
};

/* Hero figure, summary row and footer ------------------------------------------------------------ */

/** The smaller stats in a row beside the hero figure, each behind a thin rule. */
const drawHeroStats = (card: Card, stats: readonly ChartExportStat[], area: Box): void => {
    const { u, preset } = card;
    const colW = area.w / Math.max(1, stats.length);

    for (const [index, stat] of stats.entries()) {
        const x = area.x + index * colW;

        card.body.push(
            el('rect', {
                x: round(x),
                y: round(area.y + area.h * 0.18),
                width: card.hair,
                height: round(area.h * 0.64),
                fill: preset.ink.muted,
                opacity: 0.5,
            }),
            text(fitText(stat.label, 13 * u, colW - 28 * u), {
                x: round(x + 18 * u),
                y: round(area.y + area.h * 0.42),
                'font-size': px(card, 13),
                fill: preset.ink.secondary,
            }),
            text(fitText(stat.value, 24 * u, colW - 28 * u, 700), {
                x: round(x + 18 * u),
                y: round(area.y + area.h * 0.78),
                'font-size': px(card, 24),
                'font-weight': 700,
                fill: preset.ink.primary,
            })
        );
    }
};

/** The hero layout's big number, with the other stats in a row beside it; returns the next y. */
const drawHero = (card: Card, box: Box, top: number): number => {
    const { u, spec, preset } = card;
    const heroStat = spec.hero ?? spec.summary[0];

    if (!heroStat) {
        return top;
    }

    const valueSize = Math.min(88 * u, box.h * 0.17);
    const labelSize = 16 * u;
    const y = top + labelSize + 8 * u;
    const heroText = fitText(heroStat.value, valueSize, box.w * 0.55, 800);

    card.body.push(
        text(heroStat.label, {
            x: round(box.x),
            y: round(top + labelSize),
            'font-size': round(labelSize),
            'font-weight': 600,
            fill: preset.ink.secondary,
            'letter-spacing': round(0.6 * u),
        }),
        text(heroText, {
            x: round(box.x),
            y: round(y + valueSize * 0.82),
            'font-size': round(valueSize),
            'font-weight': 800,
            fill: preset.ink.primary,
            'letter-spacing': round(-1.5 * u),
        })
    );

    const startX = box.x + textWidth(heroText, valueSize, 800) + 48 * u;
    const room = box.x + box.w - startX;
    const rest = spec.hero ? spec.summary : spec.summary.slice(1);

    drawHeroStats(card, rest.slice(0, Math.max(0, Math.floor(room / (150 * u)))), {
        x: startX,
        y,
        w: room,
        h: valueSize,
    });

    return y + valueSize + 20 * u;
};

/** The footer rule, the panel name and when the image was made; returns the y above it. */
const drawFooter = (card: Card, box: Box): number => {
    const { u, spec, preset } = card;
    const size = 13 * u;
    const bottom = box.y + box.h;
    const right = fitText(spec.footerRight, size, box.w * 0.48);

    card.body.push(
        el('rect', {
            x: round(box.x),
            y: round(bottom - size - 14 * u),
            width: round(box.w),
            height: card.hair,
            fill: preset.grid,
        }),
        el('circle', {
            cx: round(box.x + 4 * u),
            cy: round(bottom - size * 0.36),
            r: px(card, 4),
            fill: card.style(0).color,
        }),
        text(fitText(spec.footerLeft, size, box.w - textWidth(right, size) - 40 * u, 600), {
            x: round(box.x + 16 * u),
            y: round(bottom),
            'font-size': round(size),
            'font-weight': 600,
            fill: preset.ink.secondary,
        }),
        text(right, {
            x: round(box.x + box.w),
            y: round(bottom),
            'font-size': round(size),
            fill: preset.ink.muted,
            'text-anchor': 'end',
        })
    );

    return bottom - size - 36 * u;
};

/** A summary tile's backing: a soft card, or a thin rule (the first in the series colour). */
const tileBacking = (card: Card, index: number, tile: Box): string => {
    const { u, preset } = card;

    if (preset.tile) {
        return el('rect', {
            x: round(tile.x),
            y: round(tile.y - 14 * u),
            width: round(tile.w),
            height: round(tile.h + 26 * u),
            rx: px(card, preset.tile.radius),
            fill: preset.tile.fill,
            stroke: preset.tile.stroke,
            'stroke-width': preset.tile.stroke ? card.hair : undefined,
        });
    }

    return el('rect', {
        x: round(tile.x),
        y: round(tile.y - 2 * u),
        width: px(card, 2),
        height: round(tile.h),
        fill: index === 0 ? card.style(0).color : preset.grid,
    });
};

/** Up to four stat tiles above the footer; returns the y above them. */
const drawSummary = (card: Card, box: Box, bottom: number): number => {
    const { u, spec, preset } = card;
    const stats = spec.summary.slice(0, 4);

    if (stats.length === 0) {
        return bottom;
    }

    const labelSize = 13 * u;
    const valueSize = 26 * u;
    const tileH = labelSize + valueSize + 12 * u;
    const gap = 16 * u;
    const tileW = (box.w - gap * (stats.length - 1)) / stats.length;
    const top = bottom - tileH;
    const inset = (preset.tile ? 16 : 14) * u;

    for (const [index, stat] of stats.entries()) {
        const x = box.x + index * (tileW + gap);

        card.body.push(
            tileBacking(card, index, { x, y: top, w: tileW, h: tileH }),
            text(fitText(stat.label, labelSize, tileW - inset * 2), {
                x: round(x + inset),
                y: round(top + labelSize * 0.9),
                'font-size': round(labelSize),
                fill: preset.ink.secondary,
            }),
            text(fitText(stat.value, valueSize, tileW - inset * 2, 700), {
                x: round(x + inset),
                y: round(top + labelSize + 10 * u + valueSize * 0.82),
                'font-size': round(valueSize),
                'font-weight': 700,
                fill: preset.ink.primary,
            })
        );
    }

    return top - (preset.tile ? 14 * u : 0) - 28 * u;
};

/* Plot --------------------------------------------------------------------------------------------- */

interface Plot extends Box {
    right: number;
    scale: LinearScale | null;
    xAt: (index: number) => number;
    yAt: (value: number) => number;
    baseY: number;
}

const plotScale = (card: Card): LinearScale | null => {
    const extent = valueExtent(card.series);

    return extent
        ? niceScale(extent, {
              count: card.height / card.width > 0.75 ? 5 : 4,
              zero: card.spec.zero ?? true,
              axis: card.spec.axis,
          })
        : null;
};

/** How far the plot starts right of the box: the widest y label and its gap. */
const axisOffset = (card: Card, scale: LinearScale | null): number => {
    const format = card.spec.tickFormat ?? card.spec.format;
    const axisW = Math.max(0, ...(scale?.ticks ?? []).map((tick) => textWidth(format(tick), 13 * card.u)));

    return axisW > 0 ? axisW + 14 * card.u : 0;
};

const layoutPlot = (card: Card, box: Box, top: number, bottom: number): Plot => {
    const { u, spec } = card;
    const scale = plotScale(card);
    const x = box.x + axisOffset(card, scale);
    const right = box.x + box.w;
    const w = right - x - 6 * u;
    const y = Math.max(top + 8 * u, box.y);
    const h = Math.max(40 * u, bottom - 27 * u - y);
    const count = spec.periods.length;
    const min = scale?.min ?? 0;
    const span = (scale?.max ?? 1) - min || 1;
    const xAt = (index: number) => (count <= 1 ? x + w / 2 : x + 6 * u + (index / (count - 1)) * (w - 12 * u));
    const yAt = (value: number) => y + h - ((value - min) / span) * h;

    return { x, y, w, h, right, scale, xAt, yAt, baseY: yAt(Math.max(min, 0)) };
};

const gridLine = (card: Card, plot: Plot, y: number, stroke: string): string =>
    el('line', {
        x1: round(plot.x),
        y1: round(y),
        x2: round(plot.right),
        y2: round(y),
        stroke,
        'stroke-width': card.hair,
    });

const drawYAxis = (card: Card, plot: Plot): void => {
    const { u, spec, preset } = card;
    const format = spec.tickFormat ?? spec.format;
    const ticks = plot.scale?.ticks ?? [];

    if (ticks.length === 0) {
        card.body.push(gridLine(card, plot, plot.y + plot.h, preset.axis));

        return;
    }

    for (const [index, tick] of ticks.entries()) {
        const y = plot.yAt(tick);

        card.body.push(
            gridLine(card, plot, y, index === 0 ? preset.axis : preset.grid),
            text(format(tick), {
                x: round(plot.x - 14 * u),
                y: round(y + 4.7 * u),
                'font-size': px(card, 13),
                fill: preset.ink.muted,
                'text-anchor': 'end',
                'font-variant-numeric': 'tabular-nums',
            })
        );
    }
};

/** Where an x label goes: centred on its tick, or anchored inside the plot at either end. */
interface LabelPlace {
    anchor: 'start' | 'middle' | 'end';
    start: number;
}

const placeLabel = (x: number, w: number, plot: Plot): LabelPlace => {
    if (x - w / 2 < plot.x) {
        return { anchor: 'start', start: x };
    }

    if (x + w / 2 > plot.right) {
        return { anchor: 'end', start: x - w };
    }

    return { anchor: 'middle', start: x - w / 2 };
};

/** Time labels; labels that would touch the previous one are dropped. */
const drawXAxis = (card: Card, plot: Plot): void => {
    const { u, spec, preset } = card;
    const size = 13 * u;
    const ticks = timeTicks(spec.periods, spec.granularity, spec.locale, Math.max(3, Math.floor(plot.w / (110 * u))));
    const baseline = plot.y + plot.h;
    let lastEnd = -Infinity;

    for (const tick of ticks) {
        const x = plot.xAt(tick.index);
        const w = textWidth(tick.label, size);
        const { anchor, start } = placeLabel(x, w, plot);

        if (start < lastEnd + 12 * u) {
            continue;
        }

        lastEnd = start + w;
        card.body.push(
            el('line', {
                x1: round(x),
                y1: round(baseline),
                x2: round(x),
                y2: round(baseline + 5 * u),
                stroke: preset.axis,
                'stroke-width': card.hair,
            }),
            text(tick.label, {
                x: round(x),
                y: round(baseline + 10 * u + size),
                'font-size': round(size),
                fill: preset.ink.muted,
                'text-anchor': anchor,
            })
        );
    }
};

const drawWatermark = (card: Card, plot: Plot): void => {
    const { u, spec, preset } = card;
    const size = Math.min(56 * u, plot.h * 0.22);

    card.body.push(
        text(fitText(spec.watermark, size, plot.w * 0.7, 800), {
            x: round(plot.right - 12 * u),
            y: round(plot.y + plot.h - 14 * u),
            'font-size': round(size),
            'font-weight': 800,
            fill: preset.watermark.color,
            opacity: preset.watermark.opacity,
            'text-anchor': 'end',
            'letter-spacing': round(-0.5 * u),
        })
    );
};

const areaPath = (run: readonly Point[], baseY: number): string => {
    const first = run[0]!;
    const last = run.at(-1)!;

    return `${monotonePath(run)}L${round(last[0])},${round(baseY)}L${round(first[0])},${round(baseY)}Z`;
};

/** The area wash under a series that has one. */
const areaMarks = (card: Card, index: number, runs: readonly Point[][], plot: Plot): string[] => {
    const style = card.style(index);

    if (!style.area) {
        return [];
    }

    const gradient = card.id(`area${index}`);

    card.defs.push(
        `<linearGradient id="${gradient}" x1="0" y1="0" x2="0" y2="1">${stops(style.color, style.area, 0)}</linearGradient>`
    );

    return runs
        .filter((run) => run.length > 1)
        .map((run) => el('path', { d: areaPath(run, plot.baseY), fill: `url(#${gradient})` }));
};

/** A series' line, and a dot for every reading between two gaps (it has no line to sit on). */
const lineMarks = (card: Card, index: number, runs: readonly Point[][]): string[] => {
    const { u, preset } = card;
    const style = card.style(index);
    const d = runs
        .filter((run) => run.length > 1)
        .map(monotonePath)
        .join('');
    const dots = runs
        .filter((run) => run.length === 1)
        .map((run) =>
            el('circle', { cx: round(run[0]![0]), cy: round(run[0]![1]), r: px(card, 3.5), fill: style.color })
        );
    const line = el('path', {
        d,
        fill: 'none',
        stroke: style.color,
        'stroke-width': round(style.width * u),
        'stroke-linejoin': 'round',
        'stroke-linecap': style.dash ? 'butt' : 'round',
        'stroke-dasharray': style.dash?.map((part) => round(part * u)).join(' '),
        opacity: style.opacity,
        filter: preset.glow ? `url(#${card.id('glow')})` : undefined,
    });

    return d ? [line, ...dots] : dots;
};

/** Area washes, then the lines from the last series to the first, so the first is drawn on top. */
const drawSeries = (card: Card, plot: Plot): void => {
    const { u, id } = card;
    const runs = card.series.map((item) => segments(item.values, plot.xAt, plot.yAt));
    const clip = el('rect', {
        x: round(plot.x),
        y: round(plot.y - 6 * u),
        width: round(plot.w),
        height: round(plot.h + 6 * u),
    });

    card.defs.push(`<clipPath id="${id('plot')}">${clip}</clipPath>`);

    if (card.preset.glow) {
        card.defs.push(
            `<filter id="${id('glow')}" x="-10%" y="-30%" width="120%" height="160%"><feGaussianBlur stdDeviation="${px(card, 5)}" result="blur"/><feMerge><feMergeNode in="blur"/><feMergeNode in="blur"/><feMergeNode in="SourceGraphic"/></feMerge></filter>`
        );
    }

    const areas = runs.flatMap((seriesRuns, index) => areaMarks(card, index, seriesRuns, plot));
    const lines = [...runs.entries()].reverse().flatMap(([index, seriesRuns]) => lineMarks(card, index, seriesRuns));

    card.body.push(`<g clip-path="url(#${id('plot')})">${[...areas, ...lines].join('')}</g>`);
};

/** The series a highlight marks: the one asked for, or with `auto` the one holding the highest value. */
const highlightSeries = (card: Card, wanted: number | 'auto'): number => {
    if (wanted !== 'auto') {
        return wanted;
    }

    let best = 0;
    let bestValue = -Infinity;

    for (const [index, item] of card.series.entries()) {
        const value = item.values[argMax(item.values)];

        if (isReading(value) && value > bestValue) {
            best = index;
            bestValue = value;
        }
    }

    return best;
};

/** The highlighted extreme: a ringed dot and a label pill above it (below it when near the top). */
const drawHighlight = (card: Card, plot: Plot, highlight: { series: number | 'auto'; label: string }): void => {
    const { u, spec, preset } = card;
    const seriesIndex = highlightSeries(card, highlight.series);
    const values = card.series[seriesIndex]?.values ?? [];
    const at = argMax(values);
    const value = values[at];

    if (!isReading(value)) {
        return;
    }

    const cx = plot.xAt(at);
    const cy = plot.yAt(value);
    const label = `${highlight.label} ${spec.format(value)}`;
    const size = 13 * u;
    const w = textWidth(label, size, 600) + 20 * u;
    const h = size + 12 * u;
    const x = Math.min(Math.max(cx - w / 2, plot.x), plot.right - w);
    const above = cy - h - 12 * u;
    const y = above > plot.y - 4 * u ? above : cy + 12 * u;

    card.body.push(
        el('rect', {
            x: round(x),
            y: round(y),
            width: round(w),
            height: round(h),
            rx: round(h / 2),
            fill: preset.callout.fill,
            stroke: preset.callout.stroke,
            'stroke-width': preset.callout.stroke ? card.hair : undefined,
        }),
        text(label, {
            x: round(x + w / 2),
            y: round(y + h / 2 + size * 0.35),
            'font-size': round(size),
            'font-weight': 600,
            fill: preset.callout.ink,
            'text-anchor': 'middle',
        }),
        el('circle', {
            cx: round(cx),
            cy: round(cy),
            r: px(card, 5),
            fill: card.style(seriesIndex).color,
            stroke: preset.ring,
            'stroke-width': px(card, 2.5),
        })
    );
};

const drawEmpty = (card: Card, plot: Plot): void => {
    card.body.push(
        text(card.spec.emptyText, {
            x: round(plot.x + plot.w / 2),
            y: round(plot.y + plot.h / 2),
            'font-size': px(card, 16),
            fill: card.preset.ink.muted,
            'text-anchor': 'middle',
        })
    );
};

/** The axes, watermark, lines and highlight, or the empty message. */
const drawPlotArea = (card: Card, plot: Plot): void => {
    const { show, spec } = card;

    drawYAxis(card, plot);
    drawXAxis(card, plot);

    if (show.watermark && spec.watermark) {
        drawWatermark(card, plot);
    }

    if (!plot.scale) {
        drawEmpty(card, plot);

        return;
    }

    drawSeries(card, plot);

    if (spec.highlight) {
        drawHighlight(card, plot, spec.highlight);
    }
};

/* Tall cards ---------------------------------------------------------------------------------------- */

/**
 * A square or portrait card (for social media) is laid out top-down instead: a larger header, the key
 * numbers large (a hero figure over a row of stats, or a two-by-two grid of tiles), the legend on its
 * own row, a chart no taller than three quarters of its width, and the footer. Sizes are designed on a
 * 900-wide card and scaled by `u`.
 */
interface TallSizes {
    subject: number;
    range: number;
    title: number;
    heroLabel: number;
    heroValue: number;
    statLabel: number;
    statValue: number;
    tileLabel: number;
    tileValue: number;
    tilePad: number;
    tileGap: number;
    /** The space between sections before any spare height is shared out. */
    gap: number;
}

const PORTRAIT: TallSizes = {
    subject: 17,
    range: 15,
    title: 50,
    heroLabel: 17,
    heroValue: 124,
    statLabel: 15,
    statValue: 32,
    tileLabel: 15,
    tileValue: 46,
    tilePad: 22,
    tileGap: 16,
    gap: 34,
};

const SQUARE: TallSizes = {
    subject: 15,
    range: 14,
    title: 42,
    heroLabel: 15,
    heroValue: 92,
    statLabel: 14,
    statValue: 28,
    tileLabel: 14,
    tileValue: 34,
    tilePad: 16,
    tileGap: 12,
    gap: 24,
};

/** The plot's height at most this share of its width. */
export const TALL_PLOT_RATIO = 0.72;

const tallSizes = (width: number, height: number): TallSizes | null => {
    const ratio = height / width;

    if (ratio < 0.9) {
        return null;
    }

    return ratio >= 1.15 ? PORTRAIT : SQUARE;
};

const sizes = (card: Card): TallSizes => card.tall ?? SQUARE;

const tallHeaderHeight = (card: Card): number => {
    const t = sizes(card);

    return card.show.title ? (t.subject + 8 + t.range + 20 + t.title) * card.u : 0;
};

/** The subject, the range below it, and the title. */
const drawTallHeader = (card: Card, box: Box, top: number): void => {
    const { u, spec, preset } = card;
    const t = sizes(card);
    const subject = t.subject * u;
    const range = t.range * u;
    const title = t.title * u;
    const rangeTop = top + subject + 8 * u;
    const titleTop = rangeTop + range + 20 * u;

    card.body.push(
        text(fitText(spec.subject, subject, box.w, 600), {
            x: round(box.x),
            y: round(top + subject * 0.86),
            'font-size': round(subject),
            'font-weight': 600,
            fill: preset.ink.secondary,
            'letter-spacing': round(0.2 * u),
        }),
        text(fitText(spec.rangeText, range, box.w), {
            x: round(box.x),
            y: round(rangeTop + range * 0.86),
            'font-size': round(range),
            fill: preset.ink.muted,
        }),
        text(fitText(spec.title, title, box.w, 700), {
            x: round(box.x),
            y: round(titleTop + title * 0.86),
            'font-size': round(title),
            'font-weight': 700,
            fill: preset.ink.primary,
            'letter-spacing': round(-0.4 * u),
        })
    );
};

interface TallNumbers {
    hero: ChartExportStat | null;
    stats: readonly ChartExportStat[];
}

/** The hero figure and the stats beside it (hero layout), or up to four tiles. */
const tallNumbers = (card: Card): TallNumbers => {
    const { spec, show, preset } = card;

    if (!show.summary) {
        return { hero: null, stats: [] };
    }

    if (preset.layout === 'hero') {
        const hero = spec.hero ?? spec.summary[0] ?? null;

        return { hero, stats: (spec.hero ? spec.summary : spec.summary.slice(1)).slice(0, 3) };
    }

    return { hero: null, stats: spec.summary.slice(0, 4) };
};

const tileHeight = (card: Card): number => {
    const t = sizes(card);

    return (t.tilePad * 2 + t.tileLabel + 12 + t.tileValue * 0.8) * card.u;
};

const statRowHeight = (card: Card): number => (sizes(card).statLabel + 10 + sizes(card).statValue * 0.8) * card.u;

const tallNumbersHeight = (card: Card): number => {
    const { u } = card;
    const t = sizes(card);
    const { hero, stats } = tallNumbers(card);

    if (hero) {
        return (t.heroLabel + 10 + t.heroValue * 0.8) * u + (stats.length > 0 ? 30 * u + statRowHeight(card) : 0);
    }

    const rows = Math.ceil(stats.length / 2);

    return rows > 0 ? rows * tileHeight(card) + (rows - 1) * t.tileGap * u : 0;
};

/** The hero figure, and below it a row of stats, each behind a thin rule. */
const drawTallHero = (card: Card, box: Box, top: number, numbers: TallNumbers): void => {
    const { u, preset } = card;
    const t = sizes(card);
    const hero = numbers.hero!;
    const label = t.heroLabel * u;
    const value = t.heroValue * u;
    const valueTop = top + label + 10 * u;

    card.body.push(
        text(fitText(hero.label, label, box.w, 600), {
            x: round(box.x),
            y: round(top + label * 0.86),
            'font-size': round(label),
            'font-weight': 600,
            fill: preset.ink.secondary,
            'letter-spacing': round(0.6 * u),
        }),
        text(fitText(hero.value, value, box.w, 800), {
            x: round(box.x),
            y: round(valueTop + value * 0.78),
            'font-size': round(value),
            'font-weight': 800,
            fill: preset.ink.primary,
            'letter-spacing': round(-2 * u),
        })
    );

    const rowTop = valueTop + value * 0.8 + 30 * u;
    const colW = box.w / Math.max(1, numbers.stats.length);
    const statLabel = t.statLabel * u;
    const statValue = t.statValue * u;

    for (const [index, stat] of numbers.stats.entries()) {
        const x = box.x + index * colW;
        const room = colW - 36 * u;

        card.body.push(
            el('rect', {
                x: round(x),
                y: round(rowTop),
                width: px(card, 2),
                height: round(statRowHeight(card)),
                fill: preset.ink.muted,
                opacity: 0.55,
            }),
            text(fitText(stat.label, statLabel, room), {
                x: round(x + 18 * u),
                y: round(rowTop + statLabel * 0.86),
                'font-size': round(statLabel),
                fill: preset.ink.secondary,
            }),
            text(fitText(stat.value, statValue, room, 700), {
                x: round(x + 18 * u),
                y: round(rowTop + statLabel + 10 * u + statValue * 0.78),
                'font-size': round(statValue),
                'font-weight': 700,
                fill: preset.ink.primary,
            })
        );
    }
};

/** A tall tile's backing: the preset's soft card, or a rule down its left edge. */
const tallTileBacking = (card: Card, index: number, tile: Box): string => {
    const { preset } = card;

    if (preset.tile) {
        return el('rect', {
            x: round(tile.x),
            y: round(tile.y),
            width: round(tile.w),
            height: round(tile.h),
            rx: px(card, preset.tile.radius),
            fill: preset.tile.fill,
            stroke: preset.tile.stroke,
            'stroke-width': preset.tile.stroke ? card.hair : undefined,
        });
    }

    return el('rect', {
        x: round(tile.x),
        y: round(tile.y),
        width: px(card, 3),
        height: round(tile.h),
        fill: index === 0 ? card.style(0).color : preset.grid,
    });
};

/** Up to four stats in a two-column grid; the first value in the first series' colour. */
const drawTallTiles = (card: Card, box: Box, top: number, stats: readonly ChartExportStat[]): void => {
    const { u, preset } = card;
    const t = sizes(card);
    const gap = t.tileGap * u;
    const tileW = (box.w - gap) / 2;
    const tileH = tileHeight(card);
    const label = t.tileLabel * u;
    const value = t.tileValue * u;
    const inset = preset.tile ? t.tilePad * u : 20 * u;
    const pad = t.tilePad * u;

    for (const [index, stat] of stats.entries()) {
        const x = box.x + (index % 2) * (tileW + gap);
        const y = top + Math.floor(index / 2) * (tileH + gap);
        const room = tileW - inset - pad;

        card.body.push(
            tallTileBacking(card, index, { x, y, w: tileW, h: tileH }),
            text(fitText(stat.label, label, room), {
                x: round(x + inset),
                y: round(y + pad + label * 0.86),
                'font-size': round(label),
                fill: preset.ink.secondary,
            }),
            text(fitText(stat.value, value, room, 700), {
                x: round(x + inset),
                y: round(y + pad + label + 12 * u + value * 0.78),
                'font-size': round(value),
                'font-weight': 700,
                fill: index === 0 ? card.style(0).color : preset.ink.primary,
                'letter-spacing': round(-0.5 * u),
            })
        );
    }
};

const drawTallNumbers = (card: Card, box: Box, top: number): void => {
    const numbers = tallNumbers(card);

    if (numbers.hero) {
        drawTallHero(card, box, top, numbers);
    } else {
        drawTallTiles(card, box, top, numbers.stats);
    }
};

interface TallPlan {
    header: number;
    numbers: number;
    legend: number;
    top: number;
    gap: number;
    plotH: number;
}

/**
 * Sizes the sections and gives the plot what is left, up to `TALL_PLOT_RATIO` of its width; spare
 * height first widens the gaps (to half again), then centres the content above the footer.
 */
const planTall = (card: Card, box: Box): TallPlan => {
    const { u } = card;
    const header = tallHeaderHeight(card);
    const numbers = tallNumbersHeight(card);
    const legend = card.show.legend && card.series.length > 0 ? 36 * u : 0;
    const gaps = (header > 0 ? 1 : 0) + (numbers > 0 ? 1 : 0);
    const gap = sizes(card).gap * u;
    const footer = 49 * u;
    const plotW = box.w - axisOffset(card, plotScale(card)) - 6 * u;
    const free = box.h - footer - header - numbers - legend - gaps * gap - 35 * u;
    const plotH = Math.max(40 * u, Math.min(free, plotW * TALL_PLOT_RATIO));
    const spare = Math.max(0, free - plotH);
    const grow = gaps > 0 ? Math.min(spare / (gaps + 1), gap * 0.5) : 0;
    const rest = spare - grow * gaps;

    return { header, numbers, legend, top: box.y + rest / 2, gap: gap + grow, plotH };
};

const drawTallCard = (card: Card): void => {
    const { u } = card;
    const box = drawFrame(card);
    const plan = planTall(card, box);
    let y = plan.top;

    drawFooter(card, box);

    if (plan.header > 0) {
        drawTallHeader(card, box, y);
        y += plan.header + plan.gap;
    }

    if (plan.numbers > 0) {
        drawTallNumbers(card, box, y);
        y += plan.numbers + plan.gap;
    }

    if (plan.legend > 0) {
        drawLegend(card, box.x, y + 10 * u);
        y += plan.legend;
    }

    drawPlotArea(card, layoutPlot(card, box, y, y + 8 * u + plan.plotH + 27 * u));
};

/* The card ---------------------------------------------------------------------------------------- */

const createCard = (spec: ChartExportSpec, options: ChartExportOptions): Card => {
    const { width, height, preset, show } = options;
    const prefix = (options.idPrefix ?? 'ux').replaceAll(/[^A-Za-z0-9_-]/g, '');
    const tall = tallSizes(width, height);
    const u = tall ? Math.min(width, height) / 900 : Math.min(width / 1200, height / 675);

    return {
        spec,
        preset,
        show,
        width,
        height,
        u,
        tall,
        hair: round(Math.max(1, u)),
        id: (name) => `${prefix}-${name}`,
        defs: [],
        body: [],
        series: spec.series.slice(0, preset.series.length),
        style: (index) => preset.series[index] ?? preset.series[0]!,
    };
};

/** Lays the card out top-down (header, hero) and bottom-up (footer, summary); the plot takes the rest. */
const drawCard = (card: Card): void => {
    const { preset, show } = card;
    const hero = preset.layout === 'hero';
    const box = drawFrame(card);
    let top = drawHeader(card, box, box.y);

    if (hero && show.summary) {
        top = drawHero(card, box, top);
    }

    let bottom = drawFooter(card, box);

    if (!hero && show.summary) {
        bottom = drawSummary(card, box, bottom);
    }

    drawPlotArea(card, layoutPlot(card, box, top, bottom));
};

/** Builds the card as an SVG document. */
export function buildChartSvg(spec: ChartExportSpec, options: ChartExportOptions): string {
    const card = createCard(spec, options);
    const { width, height } = options;

    if (card.tall) {
        drawTallCard(card);
    } else {
        drawCard(card);
    }

    const label = [spec.title, spec.subject, spec.rangeText].filter(Boolean).join(' · ');
    const font = options.fontFamily ?? DEFAULT_FONT_STACK;

    return [
        `<svg xmlns="http://www.w3.org/2000/svg" width="${width}" height="${height}" viewBox="0 0 ${width} ${height}" role="img" aria-label="${escapeXml(label)}" font-family="${escapeXml(font)}" text-rendering="geometricPrecision">`,
        `<title>${escapeXml(label)}</title>`,
        `<defs>${card.defs.join('')}</defs>`,
        ...card.body,
        '</svg>',
    ].join('');
}

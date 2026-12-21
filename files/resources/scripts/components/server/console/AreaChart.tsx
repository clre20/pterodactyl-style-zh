import { lazy, Suspense, useId, useLayoutEffect, useMemo, useRef, useState } from 'react';
import { type ChartPoint, chartMax, seriesMax, useElementWidth } from '@/components/server/console/chart';
import type { ChartSeries } from '@/components/server/console/types';
import { motionAllowed } from '@/lib/motion';
import { getSpring, springCssEasing } from '@/lib/spring';

const Y_AXIS_WIDTH = 64;
// The space left of a tick label's right edge, where the plot starts.
const TICK_GAP = 8;
const AXIS_CLIP = 'inset(-8px 0 0 -32px)';
// The bottom margin keeps a line at 0 whole: half of its 2px stroke and some glow sit below the baseline.
const MARGIN = { top: 8, right: 8, bottom: 4, left: 0 };

// How far the visible right edge trails real time; just over the ~1s stats cadence.
const RIGHT_LAG_MS = 1100;

// Time drawn past the visible right edge, so the plot can keep sliding while the next sample is late.
const SLIDE_MS = 4000;

// A scale change never animates from further than this factor away, so a jump from an idle axis
// (say 2 B to 400 KiB) moves the way a doubling does instead of starting from a sliver.
const MAX_RESCALE = 6;
// Long, wobbly springs (a high bounce setting) are sped up to stay within about one sample.
const MAX_RESCALE_MS = 1000;
const FADE_EASING = 'cubic-bezier(0.16, 1, 0.3, 1)';

/**
 * How far the visible right edge trails the newest sample. Where samples come further apart than the
 * usual second, the edge trails by just over that spacing, so the line always reaches it before the
 * next sample arrives. Rounded to a step so that jitter between samples never shifts the plot.
 */
function rightLag(data: readonly ChartPoint[]): number {
    let spacing = 0;

    for (let index = Math.max(1, data.length - 6); index < data.length; index++) {
        const delta = data[index]!.t - data[index - 1]!.t;

        // A longer pause is a gap in the stream, not its cadence.
        if (delta < SLIDE_MS) {
            spacing = Math.max(spacing, delta);
        }
    }

    if (spacing + 100 <= RIGHT_LAG_MS) {
        return RIGHT_LAG_MS;
    }

    return Math.min(SLIDE_MS - 500, Math.ceil((spacing + 100) / 250) * 250);
}

const ticksFor = (max: number): number[] => [0, max / 2, max];

const clamp = (value: number, min: number, max: number) => Math.min(max, Math.max(min, value));

export interface AreaChartProps {
    /** Samples by `t`, a performance.now() timestamp; a series value is null until its first sample. */
    data: readonly ChartPoint[];
    series: readonly ChartSeries[];
    /** Keeps the plot sliding between samples. */
    live: boolean;
    /** The time the plot shows, in milliseconds. */
    windowMs: number;
    /** A y-axis maximum that grows when the data exceeds it; omit to auto-scale. */
    suggestedMax?: number;
    tickFormatter?: (value: number) => string;
    height?: number;
    /** Names the chart for assistive technology, which then reads it as one image. */
    label?: string;
}

interface RechartsAreaChartContentProps {
    data: readonly ChartPoint[];
    series: readonly ChartSeries[];
    live: boolean;
    uid: string;
    width: number;
    height: number;
    windowMs: number;
    max: number;
}

/*
 * The chart is drawn in two layers. The grid and Y axis are plain elements that stay put; the series
 * are drawn once per sample, a little wider than the plot, and slid left by a transform animation
 * until the next sample replaces them. Moving the plot never re-renders or repaints the SVG, so its
 * cost does not depend on the frame rate or on how expensive the active theme makes painting.
 */
const LazyRechartsAreaChart = lazy(async () => {
    const { Area, AreaChart: RechartsAreaChart, XAxis, YAxis } = await import('recharts');

    return {
        default: function RechartsAreaChartContent({
            data,
            series,
            live,
            uid,
            width,
            height,
            windowMs,
            max,
        }: RechartsAreaChartContentProps) {
            const slider = useRef<HTMLDivElement>(null);
            const points = useMemo(() => [...data], [data]);
            const yDomain = useMemo<[number, number]>(() => [0, max], [max]);
            const plotWidth = Math.max(0, width - Y_AXIS_WIDTH - MARGIN.right);
            const slideDistance = (plotWidth * SLIDE_MS) / windowMs;

            // The newest sample's arrival time is the moment the visible window ends at `anchor - rightLag(data)`.
            const anchor = data.at(-1)?.t;
            const right = (anchor ?? 0) - rightLag(data);
            const xDomain = useMemo<[number, number]>(() => [right - windowMs, right + SLIDE_MS], [right, windowMs]);

            useLayoutEffect(() => {
                if (!slider.current || anchor === undefined) {
                    return;
                }

                // Reduced motion: no slide; each sample jumps the plot so its right edge is the newest sample.
                if (window.matchMedia?.('(prefers-reduced-motion: reduce)')?.matches) {
                    const lag = Math.min(SLIDE_MS, anchor - right);

                    slider.current.style.transform = `translateX(${(-slideDistance * lag) / SLIDE_MS}px)`;

                    return;
                }

                slider.current.style.transform = '';

                const animation = slider.current.animate(
                    [{ transform: 'translateX(0)' }, { transform: `translateX(${-slideDistance}px)` }],
                    { duration: SLIDE_MS, easing: 'linear', fill: 'forwards' }
                );

                animation.currentTime = Math.min(SLIDE_MS, Math.max(0, performance.now() - anchor));

                if (!live) {
                    animation.pause();
                }

                return () => animation.cancel();
            }, [anchor, right, live, slideDistance]);

            return (
                <div
                    className='absolute top-0 bottom-0 overflow-hidden'
                    style={{ left: Y_AXIS_WIDTH, right: MARGIN.right }}
                >
                    <div ref={slider} className='will-change-transform'>
                        <RechartsAreaChart
                            width={plotWidth + slideDistance}
                            height={height}
                            data={points}
                            margin={{ ...MARGIN, right: 0 }}
                            accessibilityLayer={false}
                        >
                            <defs>
                                {series.map(({ dataKey, color }) => (
                                    <linearGradient
                                        key={dataKey}
                                        id={`${uid}-fill-${dataKey}`}
                                        x1='0'
                                        y1='0'
                                        x2='0'
                                        y2='1'
                                    >
                                        <stop offset='0%' stopColor={color} stopOpacity={0.45} />
                                        <stop offset='100%' stopColor={color} stopOpacity={0} />
                                    </linearGradient>
                                ))}
                                {/* The glow's region is fixed in user space: sized to the line's bounding
                                    box, it would be empty for a flat line (all values 0) and hide the line. */}
                                {series.map(({ dataKey, color }) => (
                                    <filter
                                        key={dataKey}
                                        id={`${uid}-glow-${dataKey}`}
                                        filterUnits='userSpaceOnUse'
                                        x={0}
                                        y={-height}
                                        width={plotWidth + slideDistance}
                                        height={height * 3}
                                    >
                                        <feDropShadow
                                            dx='0'
                                            dy='0'
                                            stdDeviation='2.5'
                                            floodColor={color}
                                            floodOpacity={0.7}
                                        />
                                    </filter>
                                ))}
                            </defs>
                            <XAxis dataKey='t' type='number' domain={xDomain} allowDataOverflow hide />
                            <YAxis hide domain={yDomain} ticks={ticksFor(max)} />
                            {series.map(({ dataKey, color }) => (
                                <Area
                                    key={dataKey}
                                    type='monotone'
                                    dataKey={dataKey}
                                    stroke={color}
                                    strokeWidth={2}
                                    // The line keeps its width while a scale change stretches the plot.
                                    vectorEffect='non-scaling-stroke'
                                    fill={`url(#${uid}-fill-${dataKey})`}
                                    filter={`url(#${uid}-glow-${dataKey})`}
                                    isAnimationActive={false}
                                    dot={false}
                                    activeDot={false}
                                    connectNulls={false}
                                />
                            ))}
                        </RechartsAreaChart>
                    </div>
                </div>
            );
        },
    };
});

interface Rescale {
    from: number;
    to: number;
    start: number;
    duration: number;
    easing: (progress: number) => number;
}

/** The maximum the axis shows at `now`, part way through a rescale. */
function shownMax(rescale: Rescale | null, fallback: number, now: number): number {
    if (!rescale) {
        return fallback;
    }

    const progress = (now - rescale.start) / rescale.duration;

    if (progress >= 1) {
        return rescale.to;
    }

    // The plot is drawn at `to` and scaled by `to / from` at the start, easing to 1.
    const start = rescale.to / rescale.from;
    const scale = start + (1 - start) * rescale.easing(Math.max(0, progress));

    return scale > 0 ? rescale.to / scale : rescale.to;
}

/** A live time series chart drawn with the `--chart-*`, `--border` and `--muted-foreground` tokens. */
export default function AreaChart({
    data,
    series,
    live,
    windowMs,
    suggestedMax,
    tickFormatter = String,
    height = 180,
    label,
}: AreaChartProps) {
    const uid = useId().replaceAll(':', '');
    const container = useRef<HTMLDivElement>(null);
    const width = useElementWidth(container);

    const keys = useMemo(() => series.map(({ dataKey }) => dataKey), [series]);
    const max = chartMax(seriesMax(data, keys), suggestedMax);

    // The ticks of the previous maximum stay while they slide out.
    const [axis, setAxis] = useState<{ max: number; previous: number | null }>({ max, previous: null });

    if (axis.max !== max) {
        setAxis({ max, previous: motionAllowed() ? axis.max : null });
    }

    const plotTop = MARGIN.top;
    const plotHeight = height - MARGIN.top - MARGIN.bottom;
    const tickY = (value: number, top: number) => plotTop + plotHeight * (1 - value / top);
    // Whole pixels keep the grid lines crisp; ticks far off a new scale wait just outside the chart.
    const rowTop = (value: number) => Math.round(clamp(tickY(value, max), -height, height * 2));

    const ticks = ticksFor(max);
    const leaving = axis.previous === null ? [] : ticksFor(axis.previous).filter((tick) => !ticks.includes(tick));

    const rescale = useRef<Rescale | null>(null);
    const running = useRef<Animation[]>([]);

    /*
     * A new maximum redraws the plot and moves the ticks at once; this plays the change instead. Every
     * tick and the plotted series start where the previous scale had them and spring to the new one:
     * ticks by a transform, the series by scaling the SVG layer that holds them about the baseline.
     */
    useLayoutEffect(() => {
        const previous = axis.previous;
        const root = container.current;

        if (previous === null || previous === max || !root || !motionAllowed()) {
            return;
        }

        for (const animation of running.current) {
            animation.cancel();
        }

        running.current = [];

        const now = performance.now();
        const scale = clamp(max / shownMax(rescale.current, previous, now), 1 / MAX_RESCALE, MAX_RESCALE);
        const from = max / scale;
        const spring = getSpring();
        const duration = Math.min(MAX_RESCALE_MS, spring.duration);
        const easing = springCssEasing(spring);

        rescale.current = { from, to: max, start: now, duration, easing: spring.easing };

        const animate = (element: Element, keyframes: Keyframe[], options: KeyframeAnimationOptions) => {
            const animation = element.animate(keyframes, { duration, ...options });

            running.current.push(animation);

            return animation;
        };

        const baseline = plotTop + plotHeight;

        for (const layer of root.querySelectorAll<SVGGElement>('.recharts-area')) {
            layer.style.transformBox = 'view-box';
            layer.style.transformOrigin = `0 ${baseline}px`;
            animate(layer, [{ transform: `scaleY(${scale})` }, { transform: 'none' }], { easing });
        }

        const before = ticksFor(previous);

        for (const row of root.querySelectorAll<HTMLElement>('[data-tick]')) {
            const value = Number(row.dataset.tick);
            const offset = clamp(tickY(value, from), -height, height * 2) - rowTop(value);

            animate(row, [{ transform: `translateY(${offset}px)` }, { transform: 'none' }], { easing });

            if (row.dataset.leaving !== undefined) {
                const fade = animate(row, [{ opacity: 1 }, { opacity: 0 }], {
                    duration: duration / 2,
                    easing: FADE_EASING,
                    fill: 'forwards',
                });

                fade.onfinish = () => setAxis((current) => (current.max === max ? { max, previous: null } : current));
            } else if (!before.includes(value)) {
                animate(row, [{ opacity: 0 }, { opacity: 1 }], { easing: FADE_EASING });
            }
        }
        // Only a change of scale plays; the tick positions are derived from it.
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [max, axis.previous]);

    const rows = [
        ...ticks.map((value) => ({ value, leaving: false })),
        ...leaving.map((value) => ({ value, leaving: true })),
    ];

    return (
        <div
            ref={container}
            className='relative'
            style={{ height }}
            role={label ? 'img' : undefined}
            aria-label={label}
        >
            {/* Clipped above and below, where ticks slide in and out; a long label may reach left into the card's
                padding, and an overshooting top label a little above the chart. */}
            <div className='absolute inset-0 pointer-events-none' style={{ clipPath: AXIS_CLIP }} aria-hidden>
                {rows.map(({ value, leaving }) => (
                    <div
                        key={value}
                        data-tick={value}
                        data-leaving={leaving ? '' : undefined}
                        className='absolute inset-x-0 h-0'
                        style={{ top: rowTop(value) }}
                    >
                        <div className='absolute h-px bg-border' style={{ left: Y_AXIS_WIDTH, right: MARGIN.right }} />
                        {/* The baseline needs no label, and half of one would hang below the chart. */}
                        {value !== 0 && (
                            <span
                                className='absolute -translate-y-1/2 whitespace-nowrap font-sans text-xs leading-none font-normal text-muted-foreground'
                                style={{ right: `calc(100% - ${Y_AXIS_WIDTH - TICK_GAP}px)` }}
                            >
                                {tickFormatter(value)}
                            </span>
                        )}
                    </div>
                ))}
            </div>
            {width > 0 && (
                <Suspense>
                    <LazyRechartsAreaChart
                        data={data}
                        series={series}
                        live={live}
                        uid={uid}
                        width={width}
                        height={height}
                        windowMs={windowMs}
                        max={max}
                    />
                </Suspense>
            )}
        </div>
    );
}

import { lazy, Suspense, useEffect, useMemo, useRef, useState } from 'react';
import { useElementWidth } from '@/components/server/console/chart';
import type { UsagePoint } from '@/api/admin/usage/queries';
import { isFiniteNumber } from '@/lib/objects';
import { COUNT_UP_MS, motionAllowed } from '@/lib/motion';

const GRID_COLOR = 'var(--border)';
const TICK_COLOR = 'var(--muted-foreground)';
const SANS_FONT = 'var(--font-sans)';
const Y_AXIS_WIDTH = 64;
// Room above the top tick's label, and right of the last x tick, whose label is centred on the plot's edge.
const MARGIN = { top: 8, right: 24, bottom: 0, left: 0 };
// Keeps dots on the first and last bucket inside the plot.
const X_PADDING = { left: 8, right: 8 };

export interface UsageLineSeries {
    dataKey: keyof Omit<UsagePoint, 'period'>;
    /** Any CSS colour, typically a `--chart-*` token. */
    color: string;
    label: string;
}

export interface UsageLineChartProps {
    points: readonly UsagePoint[];
    series: readonly UsageLineSeries[];
    granularity: 'hour' | 'day';
    /** The panel timezone the buckets are labelled in. */
    timezone: string;
    format: (value: number) => string;
    /** A shorter format for the y-axis ticks, which must fit on one line; defaults to `format`. */
    tickFormat?: (value: number) => string;
    height?: number;
    /** Names the chart for assistive technology, which then reads it as one image. */
    label?: string;
}

type Row = { label: string; title: string } & Partial<Record<UsageLineSeries['dataKey'], number | null>>;

/**
 * A line needs two neighbouring values to show, so a series with only a few readings, or a reading
 * between gaps, is drawn with dots as well.
 */
const needsDots = (rows: readonly Row[], key: UsageLineSeries['dataKey']): boolean => {
    const has = (index: number) => isFiniteNumber(rows[index]?.[key]);
    const filled = rows.filter((_row, index) => has(index)).length;

    return filled < 3 || rows.some((_row, index) => has(index) && !has(index - 1) && !has(index + 1));
};

interface ContentProps {
    rows: Row[];
    series: readonly UsageLineSeries[];
    width: number;
    height: number;
    format: (value: number) => string;
    tickFormat: (value: number) => string;
}

const LazyLineChart = lazy(async () => {
    const { CartesianGrid, Line, LineChart, Tooltip, XAxis, YAxis } = await import('recharts');
    const tick = {
        fill: TICK_COLOR,
        fontFamily: SANS_FONT,
        fontSize: 'var(--text-xs)',
        fontWeight: 'var(--font-weight-normal)',
    };

    return {
        default: function UsageLineChartContent({ rows, series, width, height, format, tickFormat }: ContentProps) {
            // The lines draw in from the left when the chart first shows; a new range then just redraws.
            const [drawIn, setDrawIn] = useState(motionAllowed);

            useEffect(() => {
                if (!drawIn) {
                    return;
                }

                const done = setTimeout(() => setDrawIn(false), COUNT_UP_MS + 100);

                return () => clearTimeout(done);
                // Only the first show draws in.
                // eslint-disable-next-line react-hooks/exhaustive-deps
            }, []);

            return (
                <LineChart width={width} height={height} data={rows} margin={MARGIN} accessibilityLayer={false}>
                    <CartesianGrid stroke={GRID_COLOR} strokeDasharray='0' vertical={false} />
                    <XAxis
                        dataKey='label'
                        tick={tick}
                        tickLine={false}
                        axisLine={{ stroke: GRID_COLOR }}
                        padding={X_PADDING}
                        minTickGap={16}
                        interval='preserveStartEnd'
                    />
                    <YAxis
                        width={Y_AXIS_WIDTH}
                        tickCount={4}
                        domain={[0, 'auto']}
                        tickFormatter={tickFormat}
                        axisLine={false}
                        tickLine={false}
                        tick={tick}
                    />
                    <Tooltip
                        cursor={{ stroke: GRID_COLOR }}
                        labelFormatter={(_label, payload) =>
                            (payload?.[0]?.payload as Row | undefined)?.title ?? String(_label)
                        }
                        formatter={(value, name) => [isFiniteNumber(value) ? format(value) : '-', name]}
                        contentStyle={{
                            background: 'var(--popover)',
                            border: '1px solid var(--border)',
                            borderRadius: 'var(--radius-sm, 4px)',
                            color: 'var(--foreground)',
                            fontSize: 'var(--text-xs)',
                        }}
                        labelStyle={{ color: 'var(--muted-foreground)' }}
                    />
                    {series.map(({ dataKey, color, label }) => (
                        <Line
                            key={dataKey}
                            type='monotone'
                            dataKey={dataKey}
                            name={label}
                            stroke={color}
                            strokeWidth={2}
                            dot={needsDots(rows, dataKey) ? { r: 3, fill: color, strokeWidth: 0 } : false}
                            activeDot={{ r: 3 }}
                            connectNulls={false}
                            isAnimationActive={drawIn}
                            animationBegin={0}
                            animationDuration={COUNT_UP_MS}
                            animationEasing='ease-out'
                        />
                    ))}
                </LineChart>
            );
        },
    };
});

/** Whether the browser knows the panel's timezone; buckets fall back to local time when it does not. */
const supportedTimeZone = (timezone: string): boolean => {
    try {
        new Intl.DateTimeFormat(undefined, { timeZone: timezone });

        return true;
    } catch {
        return false;
    }
};

/** A line chart of hourly or daily usage buckets, drawn with the theme's chart tokens. */
export default function UsageLineChart({
    points,
    series,
    granularity,
    timezone,
    format,
    tickFormat = format,
    height = 220,
    label,
}: UsageLineChartProps) {
    const container = useRef<HTMLDivElement>(null);
    const width = useElementWidth(container);

    const rows = useMemo<Row[]>(() => {
        const zone = supportedTimeZone(timezone) ? { timeZone: timezone } : {};
        const tickFormat = new Intl.DateTimeFormat(undefined, {
            ...zone,
            ...(granularity === 'hour'
                ? { hour: '2-digit', minute: '2-digit', hour12: false }
                : { month: '2-digit', day: '2-digit' }),
        });
        const titleOptions: Intl.DateTimeFormatOptions = { ...zone, year: 'numeric', month: '2-digit', day: '2-digit' };

        if (granularity === 'hour') {
            Object.assign(titleOptions, { hour: '2-digit', minute: '2-digit', hour12: false });
        }

        const titleFormat = new Intl.DateTimeFormat(undefined, titleOptions);

        return points.map((point) => {
            const at = new Date(point.period);
            const row: Row = { label: tickFormat.format(at), title: titleFormat.format(at) };

            for (const { dataKey } of series) {
                row[dataKey] = point[dataKey];
            }

            return row;
        });
    }, [points, series, granularity, timezone]);

    return (
        <div
            ref={container}
            className='relative'
            style={{ height }}
            role={label ? 'img' : undefined}
            aria-label={label}
        >
            {width > 0 && (
                <Suspense>
                    <LazyLineChart
                        rows={rows}
                        series={series}
                        width={width}
                        height={height}
                        format={format}
                        tickFormat={tickFormat}
                    />
                </Suspense>
            )}
        </div>
    );
}

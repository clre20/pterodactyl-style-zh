/** Turns a usage report into what the chart image shows: title, series, summary and footer text. */
import type { UsagePoint, UsageRangeInfo, UsageTotals } from '@/api/admin/usage/queries';
import { formatBytes, formatBytesAxis, formatPercent, formatTemperature } from '@/components/admin/usage/usageFormat';
import { argMax, isReading, pad2, periodParts, type Reading } from './chartScales';
import type { ChartExportSpec, ChartExportStat } from './chartSvg';
import { currentLanguage, __ } from '@/i18n';

export type UsageChartMetric = 'cpu' | 'memory' | 'disk' | 'network' | 'temperature';

export const USAGE_CHART_METRICS: readonly UsageChartMetric[] = ['cpu', 'memory', 'disk', 'network', 'temperature'];

export type UsageChartSubject =
    | { kind: 'all' }
    | { kind: 'node' | 'server'; id: number; name: string; deleted?: boolean };

export interface UsageChartSource {
    series: readonly UsagePoint[];
    totals: UsageTotals;
    range: UsageRangeInfo;
    subject: UsageChartSubject;
}

type ValueKey = keyof Omit<UsagePoint, 'period' | 'samples'>;

export const metricTitle = (metric: UsageChartMetric): string => {
    switch (metric) {
        case 'cpu':
            return __('CPU usage');
        case 'memory':
            return __('Memory usage');
        case 'disk':
            return __('Disk usage');
        case 'network':
            return __('Network traffic');
        case 'temperature':
            return __('CPU temperature');
    }
};

const lines = (metric: UsageChartMetric): { key: ValueKey; label: string }[] => {
    switch (metric) {
        case 'cpu':
            return [
                { key: 'cpu_avg', label: __('Average') },
                { key: 'cpu_max', label: __('Peak') },
            ];
        case 'memory':
            return [
                { key: 'memory_avg', label: __('Average') },
                { key: 'memory_max', label: __('Peak') },
            ];
        case 'disk':
            return [
                { key: 'disk', label: __('Used') },
                { key: 'disk_max', label: __('Peak') },
            ];
        case 'network':
            return [
                { key: 'network_rx', label: __('Inbound') },
                { key: 'network_tx', label: __('Outbound') },
            ];
        case 'temperature':
            return [
                { key: 'temperature_avg', label: __('Average') },
                { key: 'temperature_max', label: __('Peak') },
            ];
    }
};

const dash = '—';

const orDash = (value: Reading, format: (value: number) => string): string => (isReading(value) ? format(value) : dash);

/** A bucket's start as the panel wrote it: "12/14 21:00" by the hour, "2026-12-14" by the day. */
export const periodLabel = (period: string | undefined, granularity: 'hour' | 'day'): string => {
    const parts = period ? periodParts(period) : null;

    if (!parts) {
        return dash;
    }

    return granularity === 'hour'
        ? `${pad2(parts.month)}/${pad2(parts.day)} ${pad2(parts.hour)}:00`
        : `${parts.year}-${pad2(parts.month)}-${pad2(parts.day)}`;
};

const lastValue = (values: readonly Reading[]): number | null => {
    for (let index = values.length - 1; index >= 0; index--) {
        const value = values[index];

        if (isReading(value)) {
            return value;
        }
    }

    return null;
};

const firstValue = (values: readonly Reading[]): number | null => values.find(isReading) ?? null;

export const subjectText = (subject: UsageChartSubject): string => {
    if (subject.kind === 'all') {
        return __('All nodes and servers');
    }

    const name = subject.deleted ? __('{{name}} (Deleted)', { name: subject.name }) : subject.name;

    return subject.kind === 'node' ? __('Node: {{name}}', { name }) : __('Server: {{name}}', { name });
};

export const rangeText = (range: UsageRangeInfo): string => {
    const days = range.from === range.to ? range.from : `${range.from} – ${range.to}`;
    const preset = {
        today: __('Today'),
        month: __('This month'),
        year: __('This year'),
        custom: '',
    }[range.preset];
    const bucket = range.granularity === 'hour' ? __('Hourly') : __('Daily');

    return [preset, days, bucket].filter(Boolean).join(' · ');
};

/** The locale month names on a long range are written in. */
export const chartLocale = (): string => (currentLanguage === 'zh' ? 'zh-TW' : 'en');

/** Now in the panel timezone, as "2026-12-21 14:05". */
export const generatedAt = (now: Date, timezone: string): string => {
    const options: Intl.DateTimeFormatOptions = {
        year: 'numeric',
        month: '2-digit',
        day: '2-digit',
        hour: '2-digit',
        minute: '2-digit',
        hourCycle: 'h23',
    };
    const format = (zone?: string) =>
        new Intl.DateTimeFormat('en-CA', { ...options, timeZone: zone }).format(now).replace(',', '');

    try {
        return format(timezone);
    } catch {
        return format();
    }
};

interface MetricData {
    points: readonly UsagePoint[];
    totals: UsageTotals;
    granularity: 'hour' | 'day';
    values: readonly (readonly Reading[])[];
    format: (value: number) => string;
}

/** When a series peaked, as a bucket label. */
const peakAt = (data: MetricData, index: number): string =>
    periodLabel(data.points[argMax(data.values[index] ?? [])]?.period, data.granularity);

const latest = (data: MetricData, index: number): string => orDash(lastValue(data.values[index] ?? []), data.format);

/** Average, peak, latest average and when it peaked: CPU, memory and temperature. */
const averageSummary = (data: MetricData, average: Reading, peak: Reading): ChartExportStat[] => [
    { label: __('Average'), value: orDash(average, data.format) },
    { label: __('Peak'), value: orDash(peak, data.format) },
    { label: __('Latest average'), value: latest(data, 0) },
    { label: __('Peak at'), value: peakAt(data, 1) },
];

const diskSummary = (data: MetricData): ChartExportStat[] => {
    const first = firstValue(data.values[0] ?? []);
    const last = lastValue(data.values[0] ?? []);
    let change = dash;

    if (first !== null && last !== null) {
        change = `${last >= first ? '+' : '−'}${formatBytes(Math.abs(last - first))}`;
    }

    return [
        { label: __('Latest'), value: formatBytes(data.totals.disk) },
        { label: __('Peak'), value: formatBytes(data.totals.disk_max) },
        { label: __('Change in range'), value: change },
        { label: __('Peak at'), value: peakAt(data, 1) },
    ];
};

const networkSummary = (data: MetricData): ChartExportStat[] => {
    const { totals, points, granularity } = data;
    const busiest = argMax(points.map((point) => (point.network_rx ?? 0) + (point.network_tx ?? 0) || null));

    return [
        { label: __('Inbound total'), value: formatBytes(totals.network_rx) },
        { label: __('Outbound total'), value: formatBytes(totals.network_tx) },
        { label: __('Combined'), value: formatBytes(totals.network_rx + totals.network_tx) },
        {
            label: granularity === 'hour' ? __('Busiest hour') : __('Busiest day'),
            value: periodLabel(points[busiest]?.period, granularity),
        },
    ];
};

const summaryOf = (metric: UsageChartMetric, data: MetricData): ChartExportStat[] => {
    const { totals } = data;

    switch (metric) {
        case 'cpu':
            return averageSummary(data, totals.cpu_avg, totals.cpu_max);
        case 'memory':
            return averageSummary(data, totals.memory_avg, totals.memory_max);
        case 'disk':
            return diskSummary(data);
        case 'network':
            return networkSummary(data);
        case 'temperature':
            return averageSummary(data, totals.temperature_avg, totals.temperature_max);
    }
};

const valueFormat = (metric: UsageChartMetric): ((value: number) => string) => {
    if (metric === 'temperature') {
        return formatTemperature;
    }

    return metric === 'cpu' ? formatPercent : formatBytes;
};

const tickFormatOf = (metric: UsageChartMetric): ((value: number) => string) => {
    if (metric === 'temperature') {
        return (value) => `${value}°`;
    }

    return metric === 'cpu' ? (value) => `${value}%` : formatBytesAxis;
};

/** Everything the image of one metric shows. */
export function buildUsageChartSpec(
    metric: UsageChartMetric,
    source: UsageChartSource,
    { panelName, now = new Date(), locale = chartLocale() }: { panelName: string; now?: Date; locale?: string }
): ChartExportSpec {
    const { series: points, totals, range } = source;
    const granularity = range.granularity;
    const defs = lines(metric);
    const values = defs.map(({ key }) => points.map((point) => point[key] ?? null));
    const format = valueFormat(metric);
    const bytes = metric !== 'cpu' && metric !== 'temperature';

    return {
        title: metricTitle(metric),
        subject: subjectText(source.subject),
        rangeText: rangeText(range),
        periods: points.map((point) => point.period),
        granularity,
        locale,
        series: defs.map(({ label }, index) => ({ label, values: values[index] ?? [] })),
        format,
        tickFormat: tickFormatOf(metric),
        axis: bytes ? 'bytes' : 'number',
        zero: metric !== 'temperature',
        // Network marks whichever direction peaked highest, so its label sits clear above every line.
        highlight: metric === 'network' ? { series: 'auto', label: __('Highest') } : { series: 1, label: __('Peak') },
        summary: summaryOf(metric, { points, totals, granularity, values, format }),
        footerLeft: `${panelName} · ${__('Usage Statistics')}`,
        footerRight: __('Generated {{time}} ({{timezone}})', {
            time: generatedAt(now, range.timezone),
            timezone: range.timezone,
        }),
        watermark: panelName,
        emptyText: __('No usage was recorded in this range.'),
    };
}

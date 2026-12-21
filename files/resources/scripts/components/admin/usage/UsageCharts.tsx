import { useMemo, useState } from 'react';
import { Clock, Cpu, HardDrive, ImageDown, MemoryStick, Network, Thermometer } from 'lucide-react';
import Button from '@/components/elements/Button';
import ChartExportDialog from '@/components/admin/usage/export/ChartExportDialog';
import type { UsageChartMetric, UsageChartSubject } from '@/components/admin/usage/export/usageChartSpec';
import ChartCard from '@/components/elements/ChartCard';
import Stat from '@/components/elements/Stat';
import UsageLineChart, { type UsageLineSeries } from '@/components/admin/usage/UsageLineChart';
import type { UsagePoint, UsageRangeInfo, UsageTotals } from '@/api/admin/usage/queries';
import {
    formatBytes,
    formatBytesAxis,
    formatHours,
    formatPercent,
    formatTemperature,
} from '@/components/admin/usage/usageFormat';
import { isFiniteNumber } from '@/lib/objects';
import { __ } from '@/i18n';

export { formatBytes, formatBytesAxis, formatHours, formatPercent, formatTemperature };

/** The range has a temperature reading: only nodes report one, and only with a sensor. */
export const hasTemperature = (totals: UsageTotals, series: readonly UsagePoint[]): boolean =>
    isFiniteNumber(totals.temperature_avg) ||
    isFiniteNumber(totals.temperature_max) ||
    series.some((point) => isFiniteNumber(point.temperature_avg) || isFiniteNumber(point.temperature_max));

/** A temperature, or a dash when nothing was recorded. */
const temperatureOrDash = (value: number | null | undefined): string =>
    isFiniteNumber(value) ? formatTemperature(value) : '—';

/** The grid of summary tiles, shared by the usage page's counts and every range summary. */
export const USAGE_TILE_GRID = 'mb-4 grid grid-cols-[repeat(auto-fill,minmax(min(100%,15rem),1fr))] gap-2 sm:gap-4';

const CPU_SERIES: UsageLineSeries[] = [
    { dataKey: 'cpu_avg', color: 'var(--chart-1)', label: __('Average') },
    { dataKey: 'cpu_max', color: 'var(--chart-2)', label: __('Peak') },
];
const MEMORY_SERIES: UsageLineSeries[] = [
    { dataKey: 'memory_avg', color: 'var(--chart-1)', label: __('Average') },
    { dataKey: 'memory_max', color: 'var(--chart-2)', label: __('Peak') },
];
const DISK_SERIES: UsageLineSeries[] = [
    { dataKey: 'disk', color: 'var(--chart-1)', label: __('Used') },
    { dataKey: 'disk_max', color: 'var(--chart-2)', label: __('Peak') },
];
const TEMPERATURE_SERIES: UsageLineSeries[] = [
    { dataKey: 'temperature_avg', color: 'var(--chart-1)', label: __('Average') },
    { dataKey: 'temperature_max', color: 'var(--chart-2)', label: __('Peak') },
];
const NETWORK_SERIES: UsageLineSeries[] = [
    { dataKey: 'network_rx', color: 'var(--chart-1)', label: __('Inbound') },
    { dataKey: 'network_tx', color: 'var(--chart-2)', label: __('Outbound') },
];

const Legend = ({ series }: { series: UsageLineSeries[] }) => (
    <span className='flex items-center gap-3 text-xs text-muted-foreground'>
        {series.map(({ dataKey, color, label }) => (
            <span key={dataKey} className='inline-flex items-center gap-1'>
                <span aria-hidden className='inline-block h-2 w-2 rounded-full' style={{ background: color }} />
                {label}
            </span>
        ))}
    </span>
);

/** Summary tiles for a range's totals. */
export function UsageSummary({
    totals,
    onlineLabel,
    temperature = false,
}: {
    totals: UsageTotals;
    onlineLabel: string;
    /** Adds the CPU temperature tile; only for everything or a node, with a reading. */
    temperature?: boolean;
}) {
    return (
        <div data-motion='stagger' className={USAGE_TILE_GRID}>
            <Stat
                icon={Cpu}
                label={__('CPU average / peak')}
                value={formatPercent(totals.cpu_avg)}
                limit={`/ ${formatPercent(totals.cpu_max)}`}
            />
            <Stat
                icon={MemoryStick}
                label={__('Memory average / peak')}
                value={formatBytes(totals.memory_avg)}
                limit={`/ ${formatBytes(totals.memory_max)}`}
            />
            <Stat
                icon={HardDrive}
                label={__('Disk latest / peak')}
                value={formatBytes(totals.disk)}
                limit={`/ ${formatBytes(totals.disk_max)}`}
            />
            <Stat
                icon={Network}
                label={__('Inbound / outbound')}
                value={formatBytes(totals.network_rx)}
                limit={`/ ${formatBytes(totals.network_tx)}`}
            />
            {temperature && (
                <Stat
                    icon={Thermometer}
                    label={__('Temperature average / peak')}
                    value={temperatureOrDash(totals.temperature_avg)}
                    limit={`/ ${temperatureOrDash(totals.temperature_max)}`}
                />
            )}
            <Stat icon={Clock} label={onlineLabel} value={formatHours(totals.online_hours)} />
        </div>
    );
}

/** CPU, memory, disk and network over the range, and the CPU temperature when asked. */
export function UsageChartGrid({
    series,
    range,
    temperature = false,
    totals,
    subject,
}: {
    series: UsagePoint[];
    range: UsageRangeInfo;
    temperature?: boolean;
    /** With the totals and whose usage this is, every chart gets a "Download chart" button. */
    totals?: UsageTotals;
    subject?: UsageChartSubject;
}) {
    const [exporting, setExporting] = useState<UsageChartMetric | null>(null);
    const [lastExport, setLastExport] = useState<UsageChartMetric>('cpu');
    const exportable = useMemo(
        () => (totals && subject ? { series, totals, range, subject } : null),
        [series, totals, range, subject]
    );
    const metrics: UsageChartMetric[] = temperature
        ? ['cpu', 'memory', 'disk', 'network', 'temperature']
        : ['cpu', 'memory', 'disk', 'network'];

    const chart = (
        label: string,
        lines: UsageLineSeries[],
        format: (value: number) => string,
        tickFormat?: (value: number) => string
    ) => (
        <UsageLineChart
            label={label}
            points={series}
            series={lines}
            granularity={range.granularity}
            timezone={range.timezone}
            format={format}
            tickFormat={tickFormat}
        />
    );

    const legend = (lines: UsageLineSeries[], metric: UsageChartMetric, title: string) => (
        <span className='flex items-center gap-2'>
            <Legend series={lines} />
            {exportable && (
                <Button.Text
                    type='button'
                    size='xsmall'
                    className='-my-1 h-7 w-7 p-0'
                    aria-label={__('Download the {{chart}} chart', { chart: title })}
                    title={__('Download chart')}
                    onClick={() => {
                        setLastExport(metric);
                        setExporting(metric);
                    }}
                >
                    <ImageDown aria-hidden className='mx-auto h-4 w-4' />
                </Button.Text>
            )}
        </span>
    );

    const network = __('Network traffic');

    return (
        <>
            <div data-motion='stagger' className='grid grid-cols-1 gap-2 sm:gap-4 lg:grid-cols-2'>
                <ChartCard title={__('CPU (%)')} legend={legend(CPU_SERIES, 'cpu', __('CPU (%)'))}>
                    {chart(__('CPU (%)'), CPU_SERIES, formatPercent)}
                </ChartCard>
                <ChartCard title={__('Memory')} legend={legend(MEMORY_SERIES, 'memory', __('Memory'))}>
                    {chart(__('Memory'), MEMORY_SERIES, formatBytes, formatBytesAxis)}
                </ChartCard>
                <ChartCard title={__('Disk')} legend={legend(DISK_SERIES, 'disk', __('Disk'))}>
                    {chart(__('Disk'), DISK_SERIES, formatBytes, formatBytesAxis)}
                </ChartCard>
                <ChartCard title={network} legend={legend(NETWORK_SERIES, 'network', network)}>
                    {chart(network, NETWORK_SERIES, formatBytes, formatBytesAxis)}
                </ChartCard>
                {temperature && (
                    <ChartCard
                        title={__('Temperature (°C)')}
                        legend={legend(TEMPERATURE_SERIES, 'temperature', __('Temperature (°C)'))}
                    >
                        {chart(__('Temperature (°C)'), TEMPERATURE_SERIES, formatTemperature)}
                    </ChartCard>
                )}
            </div>
            {exportable && (
                <ChartExportDialog
                    open={exporting !== null}
                    onClose={() => setExporting(null)}
                    metric={exporting ?? lastExport}
                    metrics={metrics}
                    source={exportable}
                />
            )}
        </>
    );
}

/** A note on how the range is bucketed, e.g. "Hourly, Asia/Taipei". */
export function UsageRangeNote({ range }: { range: UsageRangeInfo }) {
    return (
        <p className='mt-3 text-xs text-muted-foreground'>
            {range.granularity === 'hour'
                ? __('Hourly buckets, {{from}} to {{to}} ({{timezone}}). Data is written every five minutes.', {
                      from: range.from,
                      to: range.to,
                      timezone: range.timezone,
                  })
                : __('Daily buckets, {{from}} to {{to}} ({{timezone}}). Today is updated every hour.', {
                      from: range.from,
                      to: range.to,
                      timezone: range.timezone,
                  })}
        </p>
    );
}

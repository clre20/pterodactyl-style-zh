import { Clock, Cpu, HardDrive, MemoryStick, Network } from 'lucide-react';
import ChartCard from '@/components/elements/ChartCard';
import Stat from '@/components/elements/Stat';
import UsageLineChart, { type UsageLineSeries } from '@/components/admin/usage/UsageLineChart';
import type { UsagePoint, UsageRangeInfo, UsageTotals } from '@/api/admin/usage/queries';
import { bytesToString } from '@/lib/formatters';
import { __ } from '@/i18n';

export const formatPercent = (value: number): string => `${Number(value.toFixed(1))}%`;

export const formatBytes = (value: number): string => bytesToString(value, 1);

const AXIS_BYTE_UNITS = ['B', 'KiB', 'MiB', 'GiB', 'TiB', 'PiB'];

/** A short byte size for an axis tick, such as "1.0 GiB" or "334 MiB": at most three digits and one decimal. */
export const formatBytesAxis = (value: number): string => {
    if (!(value >= 1)) {
        return '0 B';
    }

    let unit = 0;
    let scaled = value;

    // Moving up at 1000 keeps "1001.4 MiB" from turning into a four-digit label.
    while (scaled >= 1000 && unit < AXIS_BYTE_UNITS.length - 1) {
        scaled /= 1024;
        unit++;
    }

    // A no-break space: the chart wraps tick labels at spaces.
    return `${scaled < 10 && unit > 0 ? scaled.toFixed(1) : Math.round(scaled)} ${AXIS_BYTE_UNITS[unit]}`;
};

/** The grid of summary tiles, shared by the usage page's counts and every range summary. */
export const USAGE_TILE_GRID = 'mb-4 grid grid-cols-[repeat(auto-fill,minmax(min(100%,15rem),1fr))] gap-2 sm:gap-4';

export const formatHours = (value: number): string => __('{{hours}} h', { hours: value.toLocaleString() });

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
export function UsageSummary({ totals, onlineLabel }: { totals: UsageTotals; onlineLabel: string }) {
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
            <Stat icon={Clock} label={onlineLabel} value={formatHours(totals.online_hours)} />
        </div>
    );
}

/** CPU, memory, disk and network over the range. */
export function UsageChartGrid({ series, range }: { series: UsagePoint[]; range: UsageRangeInfo }) {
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

    const network = range.granularity === 'hour' ? __('Network per hour') : __('Network per day');

    return (
        <div data-motion='stagger' className='grid grid-cols-1 gap-2 sm:gap-4 lg:grid-cols-2'>
            <ChartCard title={__('CPU (%)')} legend={<Legend series={CPU_SERIES} />}>
                {chart(__('CPU (%)'), CPU_SERIES, formatPercent)}
            </ChartCard>
            <ChartCard title={__('Memory')} legend={<Legend series={MEMORY_SERIES} />}>
                {chart(__('Memory'), MEMORY_SERIES, formatBytes, formatBytesAxis)}
            </ChartCard>
            <ChartCard title={__('Disk')} legend={<Legend series={DISK_SERIES} />}>
                {chart(__('Disk'), DISK_SERIES, formatBytes, formatBytesAxis)}
            </ChartCard>
            <ChartCard title={network} legend={<Legend series={NETWORK_SERIES} />}>
                {chart(network, NETWORK_SERIES, formatBytes, formatBytesAxis)}
            </ChartCard>
        </div>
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

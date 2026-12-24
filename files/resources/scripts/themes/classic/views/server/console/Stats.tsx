import type React from 'react';
import { Cpu, HardDrive, MemoryStick, Wifi, type LucideIcon } from 'lucide-react';
import {
    __,
    AreaChart,
    bytesToString,
    cn,
    RollingNumber,
    Watermark,
    type ChartSeries,
    type WatermarkTone,
} from '@/sdk';
import type { ServerNetworkPoint, ServerRunState, ServerStatMetric, ViewProps } from '@/sdk/theme';

type StatsModel = ViewProps<'server.stats'>['model'];

const KiB = 1024;
const MiB = 1024 ** 2;
const GiB = 1024 ** 3;

const card = 'relative overflow-hidden rounded-xl border border-border bg-card p-3 shadow-lg sm:p-4';

// The theme's series colours: CPU primary, memory accent, network out chart-1 and in chart-2.
const CPU_SERIES: ChartSeries[] = [{ dataKey: 'value', color: 'var(--primary)' }];
const MEMORY_SERIES: ChartSeries[] = [{ dataKey: 'value', color: 'var(--accent)' }];
const NETWORK_SERIES: ChartSeries[] = [
    { dataKey: 'tx', color: 'var(--chart-1)' },
    { dataKey: 'rx', color: 'var(--chart-2)' },
];
const CHART_HEIGHT = 72;

const isOffline = (state: ServerRunState | null) => state === 'offline' || state === null;

/** "1d 2h 3m", or "2h 3m 4s" under a day. */
function UptimeDuration({ seconds }: { seconds: number }) {
    const days = Math.floor(seconds / (24 * 60 * 60));
    const hours = Math.floor((Math.floor(seconds) / 60 / 60) % 24);
    const remainder = Math.floor(seconds - hours * 60 * 60);
    const minutes = Math.floor((remainder / 60) % 60);

    if (days > 0) {
        return <>{__('{{days}}d {{hours}}h {{minutes}}m', { days, hours, minutes })}</>;
    }

    return <>{__('{{hours}}h {{minutes}}m {{seconds}}s', { hours, minutes, seconds: remainder % 60 })}</>;
}

const runStateLabels = {
    running: () => __('Running'),
    starting: () => __('Starting'),
    stopping: () => __('Stopping'),
    offline: () => __('Offline'),
} satisfies Record<ServerRunState, () => string>;

function Uptime({ state, uptime }: { state: ServerRunState | null; uptime: number }) {
    if (state === null) {
        return __('Offline');
    }

    if (uptime > 0) {
        return <UptimeDuration seconds={uptime / 1000} />;
    }

    return runStateLabels[state]();
}

interface SizeFormat {
    readonly format: (value: number) => string;
    readonly unit: string;
}

/** A size in one unit for the whole count, picked by the reading, so the digits roll in place. */
function sizeFormat(bytes: number): SizeFormat {
    if (bytes >= GiB) {
        return { format: (value) => (value / GiB).toFixed(2), unit: 'GiB' };
    }

    if (bytes >= MiB) {
        return { format: (value) => String(Math.round(value / MiB)), unit: 'MiB' };
    }

    return { format: (value) => String(Math.round(value / KiB)), unit: 'KiB' };
}

/** A transfer rate: two decimals once it reaches MiB/s, so small changes still show. */
function rateFormat(bytes: number): SizeFormat {
    if (bytes >= MiB) {
        return { format: (value) => (value / MiB).toFixed(2), unit: 'MiB' };
    }

    if (bytes >= KiB) {
        return { format: (value) => String(Math.round(value / KiB)), unit: 'KiB' };
    }

    return { format: (value) => String(Math.round(value)), unit: 'B' };
}

/** Bytes per second between the last two samples. */
function rate(points: readonly ServerNetworkPoint[], key: 'rx' | 'tx'): number {
    const last = points.at(-1);
    const previous = points.at(-2);
    const bytes = last?.[key];

    if (!last || !previous || bytes === null || bytes === undefined || last.t <= previous.t) {
        return 0;
    }

    return bytes / ((last.t - previous.t) / 1000);
}

function toneText(alarm: ServerStatMetric['alarm']): string {
    if (alarm === 'danger') {
        return 'text-destructive';
    }

    return alarm === 'warning' ? 'text-warning' : 'text-foreground';
}

/** Used against the limit: a line that glides to each reading, and the percent beside it. */
function Ratio({ percent, alarm, color }: { percent: number; alarm: ServerStatMetric['alarm']; color: string }) {
    const width = Math.max(0, Math.min(100, percent));
    let fill = color;

    if (alarm === 'danger') {
        fill = 'bg-destructive';
    } else if (alarm === 'warning') {
        fill = 'bg-warning';
    }

    return (
        <div className='mt-2 flex items-center gap-2 text-xs text-muted-foreground'>
            <div data-ui='usage-ratio' className='relative h-1.5 flex-1 rounded-full bg-muted'>
                <i className={cn('absolute inset-y-0 left-0 rounded-full', fill)} style={{ width: `${width}%` }} />
            </div>
            <RollingNumber
                value={width}
                format={(value) => String(Math.round(value))}
                unit='%'
                className='min-w-11 justify-end'
            />
        </div>
    );
}

interface MetricCardProps {
    title: string;
    icon: LucideIcon;
    tone: WatermarkTone;
    /** Beside the title: the limit, or a legend. */
    aside: React.ReactNode;
    children: React.ReactNode;
}

function MetricCard({ title, icon, tone, aside, children }: MetricCardProps) {
    return (
        <div className={card}>
            <Watermark icon={icon} tone={tone} faint />
            <div className='relative flex items-baseline justify-between gap-2 text-xs text-muted-foreground'>
                <span>{title}</span>
                <span className='truncate'>{aside}</span>
            </div>
            <div className='relative'>{children}</div>
        </div>
    );
}

const bigNumber = 'mt-0.5 text-xl font-bold leading-tight sm:text-2xl';

function CpuCard({ model }: { model: StatsModel }) {
    const { cpu, graphs } = model;
    const offline = isOffline(model.state);

    return (
        <MetricCard
            title={__('CPU Load')}
            icon={Cpu}
            tone='primary'
            aside={cpu.limit ? __('Limit {{value}}', { value: `${cpu.limit}%` }) : __('Unlimited')}
        >
            <div className={cn(bigNumber, toneText(offline ? null : cpu.alarm))}>
                {offline ? (
                    __('Offline')
                ) : (
                    <RollingNumber value={cpu.value} format={(value) => value.toFixed(1)} unit='%' />
                )}
            </div>
            {cpu.limit > 0 && (
                <Ratio
                    percent={offline ? 0 : (cpu.value / cpu.limit) * 100}
                    alarm={offline ? null : cpu.alarm}
                    color='bg-primary'
                />
            )}
            <div className='mt-2'>
                <AreaChart
                    data={graphs.cpu.points}
                    series={CPU_SERIES}
                    label={__('CPU Load')}
                    live={graphs.live}
                    windowMs={graphs.windowMs}
                    suggestedMax={graphs.cpu.limit || undefined}
                    tickFormatter={(value) => `${Math.round(value)}%`}
                    height={CHART_HEIGHT}
                />
            </div>
        </MetricCard>
    );
}

function MemoryCard({ model }: { model: StatsModel }) {
    const { memory, graphs } = model;
    const offline = isOffline(model.state);
    const size = sizeFormat(memory.value);

    return (
        <MetricCard
            title={__('Memory')}
            icon={MemoryStick}
            tone='accent'
            aside={memory.limit ? __('Total {{value}}', { value: bytesToString(memory.limit) }) : __('Unlimited')}
        >
            <div className={cn(bigNumber, toneText(offline ? null : memory.alarm))}>
                {offline ? __('Offline') : <RollingNumber value={memory.value} format={size.format} unit={size.unit} />}
            </div>
            {memory.limit > 0 && (
                <Ratio
                    percent={offline ? 0 : (memory.value / memory.limit) * 100}
                    alarm={offline ? null : memory.alarm}
                    color='bg-accent'
                />
            )}
            <div className='mt-2'>
                <AreaChart
                    data={graphs.memory.points}
                    series={MEMORY_SERIES}
                    label={__('Memory')}
                    live={graphs.live}
                    windowMs={graphs.windowMs}
                    suggestedMax={graphs.memory.limit || undefined}
                    tickFormatter={(value) =>
                        value >= 1024 ? `${Number((value / 1024).toFixed(1))}G` : `${Math.round(value)}M`
                    }
                    height={CHART_HEIGHT}
                />
            </div>
        </MetricCard>
    );
}

function NetworkCard({ model }: { model: StatsModel }) {
    const { graphs } = model;
    const offline = isOffline(model.state);
    const inbound = rate(graphs.network.points, 'rx');
    const outbound = rate(graphs.network.points, 'tx');
    const inSize = rateFormat(inbound);
    const outSize = rateFormat(outbound);

    return (
        <MetricCard
            title={__('Network')}
            icon={Wifi}
            tone='warning'
            aside={
                <span className='inline-flex gap-3'>
                    <span className='inline-flex items-center gap-1'>
                        <i className='size-2 rounded-xs bg-chart-2' />
                        {__('Inbound')}
                    </span>
                    <span className='inline-flex items-center gap-1'>
                        <i className='size-2 rounded-xs bg-chart-1' />
                        {__('Outbound')}
                    </span>
                </span>
            }
        >
            {offline ? (
                <div className={cn(bigNumber, 'text-foreground')}>{__('Offline')}</div>
            ) : (
                // Inbound and outbound side by side at the same size; they wrap only when the card is narrow.
                <div className='mt-0.5 flex flex-wrap gap-x-4 text-lg leading-tight font-bold text-foreground sm:text-xl'>
                    <span className='inline-flex items-baseline gap-1'>
                        <span className='text-chart-2' aria-hidden>
                            ↓
                        </span>
                        <span className='sr-only'>{__('Inbound')}</span>
                        <RollingNumber value={inbound} format={inSize.format} unit={`${inSize.unit}/s`} />
                    </span>
                    <span className='inline-flex items-baseline gap-1'>
                        <span className='text-chart-1' aria-hidden>
                            ↑
                        </span>
                        <span className='sr-only'>{__('Outbound')}</span>
                        <RollingNumber value={outbound} format={outSize.format} unit={`${outSize.unit}/s`} />
                    </span>
                </div>
            )}
            <div className='mt-2'>
                {/* No fixed maximum: the scale follows the traffic and the lines glide as it changes. */}
                <AreaChart
                    data={graphs.network.points}
                    series={NETWORK_SERIES}
                    label={__('Network')}
                    live={graphs.live}
                    windowMs={graphs.windowMs}
                    tickFormatter={(value) => `${bytesToString(value)}/s`}
                    height={CHART_HEIGHT}
                />
            </div>
        </MetricCard>
    );
}

function Detail({ label, children }: { label: string; children: React.ReactNode }) {
    return (
        <>
            <dt className='text-muted-foreground'>{label}</dt>
            <dd className='min-w-0 truncate text-right text-foreground'>{children}</dd>
        </>
    );
}

function DiskCard({ model }: { model: StatsModel }) {
    const { disk, detail } = model;
    const size = sizeFormat(disk.value);

    return (
        <MetricCard
            title={__('Disk')}
            icon={HardDrive}
            tone='cyan'
            aside={disk.limit ? __('Total {{value}}', { value: bytesToString(disk.limit) }) : __('Unlimited')}
        >
            <div className={cn(bigNumber, toneText(disk.alarm))}>
                <RollingNumber value={disk.value} format={size.format} unit={size.unit} />
            </div>
            {disk.limit > 0 && (
                <Ratio percent={(disk.value / disk.limit) * 100} alarm={disk.alarm} color='bg-chart-1' />
            )}
            <dl className='mt-3 grid grid-cols-[auto_minmax(0,1fr)] gap-x-3 gap-y-1 text-xs'>
                <Detail label={__('Uptime')}>
                    <span
                        className={cn(
                            model.state === 'offline' || model.state === null ? 'text-destructive' : undefined,
                            (model.state === 'starting' || model.state === 'stopping') && 'text-warning'
                        )}
                    >
                        <Uptime state={model.state} uptime={model.uptime} />
                    </span>
                </Detail>
                {detail.kind === 'players' ? (
                    <Detail label={__('Players online')}>
                        {detail.online} / {detail.max}
                    </Detail>
                ) : (
                    detail.image && (
                        <Detail label={__('Image')}>
                            <span className='font-mono'>{detail.image}</span>
                        </Detail>
                    )
                )}
            </dl>
        </MetricCard>
    );
}

/**
 * The console's side column: CPU, memory, network and disk, each with its reading counting to the
 * newest value, its share of the limit and its recent chart. Two columns on narrow screens.
 */
export default function Stats({ model, className }: ViewProps<'server.stats'>) {
    return (
        <div data-motion='stagger' className={cn('grid grid-cols-2 gap-2 sm:gap-3 lg:grid-cols-1', className)}>
            <CpuCard model={model} />
            <MemoryCard model={model} />
            <NetworkCard model={model} />
            <DiskCard model={model} />
        </div>
    );
}

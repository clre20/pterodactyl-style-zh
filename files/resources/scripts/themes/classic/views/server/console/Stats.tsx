import type React from 'react';
import { Clock, CloudDownload, CloudUpload, Cpu, HardDrive, MemoryStick, Wifi, type LucideIcon } from 'lucide-react';
import { __, bytesToString, cn, CopyOnClick, CountUp, RingGauge, Watermark, type RingGaugeColor } from '@/sdk';
import type { ServerRunState, ViewProps } from '@/sdk/theme';

const card = 'relative overflow-hidden rounded-xl border border-border bg-card shadow-lg';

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

/** A short size for the centre of a ring: one decimal below 10 of a unit, none above. */
function compactBytes(bytes: number): string {
    const short = bytesToString(bytes, 1);

    return Number.parseFloat(short) >= 10 ? bytesToString(bytes, 0) : short;
}

const percentOf = (value: number, limit: number) => (value / limit) * 100;

interface GaugeCardProps {
    title: string;
    icon: LucideIcon;
    color: RingGaugeColor;
    caption: string;
    /** `null` draws the empty track. */
    percent: number | null;
    /** The text in the ring; defaults to the rounded percent. */
    value?: string;
    children: React.ReactNode;
}

function GaugeCard({ title, icon, color, caption, percent, value, children }: GaugeCardProps) {
    return (
        <div
            className={cn(
                card,
                'flex flex-col items-center gap-2 p-3 text-center sm:flex-row sm:gap-4 sm:p-5 sm:text-left'
            )}
        >
            <Watermark icon={icon} tone={color} />
            <RingGauge
                percent={percent}
                value={value}
                caption={caption}
                color={color}
                className='relative size-[4.75rem] sm:size-24'
            />
            <div className='relative min-w-0'>
                <p className='text-sm font-bold text-foreground sm:text-base'>{title}</p>
                <div className='mt-1 space-y-0.5 text-xs text-muted-foreground'>{children}</div>
            </div>
        </div>
    );
}

function Figure({ label, icon: Icon, children }: { label: string; icon?: LucideIcon; children: React.ReactNode }) {
    return (
        <div className='relative min-w-0'>
            <p className='flex items-center gap-1 text-xs text-muted-foreground'>
                {Icon && <Icon aria-hidden className='size-3.5 shrink-0' />}
                {label}
            </p>
            <div className='truncate text-sm font-semibold text-foreground'>{children}</div>
        </div>
    );
}

type StatsModel = ViewProps<'server.stats'>['model'];

const isOffline = (state: ServerRunState | null) => state === 'offline' || state === null;

function CpuCard({ model }: { model: StatsModel }) {
    const { cpu } = model;
    const offline = isOffline(model.state);
    let detail = __('Unlimited');

    if (offline) {
        detail = __('Offline');
    } else if (cpu.limit) {
        detail = __('Limit {{value}}', { value: `${cpu.limit}%` });
    }

    return (
        <GaugeCard
            title={__('CPU Load')}
            icon={Cpu}
            color='primary'
            caption='CPU'
            percent={offline ? null : percentOf(cpu.value, cpu.limit || 100)}
            value={offline ? undefined : `${cpu.value.toFixed(cpu.value >= 100 ? 0 : 1)}%`}
        >
            <p>{detail}</p>
        </GaugeCard>
    );
}

/** Unlimited memory or disk leaves the ring empty and puts the amount in its centre instead. */
function ringReading(value: number, limit: number): { percent: number; value?: string } {
    return limit ? { percent: percentOf(value, limit) } : { percent: 0, value: compactBytes(value) };
}

function MemoryCard({ model }: { model: StatsModel }) {
    const { memory } = model;
    const offline = isOffline(model.state);
    const reading = offline ? { percent: null } : ringReading(memory.value, memory.limit);

    return (
        <GaugeCard title={__('Memory')} icon={MemoryStick} color='accent' caption='RAM' {...reading}>
            <p>{__('Used {{value}}', { value: offline ? '—' : bytesToString(memory.value) })}</p>
            <p>{__('Total {{value}}', { value: memory.limit ? bytesToString(memory.limit) : __('Unlimited') })}</p>
        </GaugeCard>
    );
}

function DiskCard({ model }: { model: StatsModel }) {
    const { disk } = model;

    return (
        <GaugeCard
            title={__('Disk')}
            icon={HardDrive}
            color='cyan'
            caption='DISK'
            {...ringReading(disk.value, disk.limit)}
        >
            <p>{__('Used {{value}}', { value: bytesToString(disk.value) })}</p>
            <p>{__('Total {{value}}', { value: disk.limit ? bytesToString(disk.limit) : __('Unlimited') })}</p>
        </GaugeCard>
    );
}

function InfoCard({ model }: { model: StatsModel }) {
    const offline = isOffline(model.state);
    const address = model.address ?? __('n/a');

    return (
        <div className={cn(card, 'flex flex-col justify-center gap-2 p-3 sm:p-5')}>
            <Watermark icon={Wifi} tone='warning' faint />
            <CopyOnClick text={address}>
                <div className='relative min-w-0 cursor-pointer'>
                    <p className='text-xs text-muted-foreground'>{__('Address')}</p>
                    <p className='truncate font-mono text-sm text-foreground'>{address}</p>
                </div>
            </CopyOnClick>
            <Figure label={__('Uptime')} icon={Clock}>
                <span className={cn(model.state !== 'running' && 'text-muted-foreground')}>
                    <Uptime state={model.state} uptime={model.uptime} />
                </span>
            </Figure>
            <div className='relative grid grid-cols-2 gap-2'>
                <Figure label={__('Inbound')} icon={CloudDownload}>
                    <CountUp value={offline ? '—' : bytesToString(model.network.rx)} />
                </Figure>
                <Figure label={__('Outbound')} icon={CloudUpload}>
                    <CountUp value={offline ? '—' : bytesToString(model.network.tx)} />
                </Figure>
            </div>
        </div>
    );
}

export default function Stats({ model, className }: ViewProps<'server.stats'>) {
    return (
        <div data-motion='stagger' className={cn('grid grid-cols-2 gap-2 sm:gap-4 lg:grid-cols-4', className)}>
            <CpuCard model={model} />
            <MemoryCard model={model} />
            <DiskCard model={model} />
            <InfoCard model={model} />
        </div>
    );
}

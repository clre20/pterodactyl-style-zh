import { useState, type ReactNode } from 'react';
import { Activity } from 'lucide-react';
import { useAdminNodeHostStats, useAdminNodeSystemInformation, type AdminHostStats } from '@/api/admin/nodes/queries';
import { useAdminVersion } from '@/api/admin/version/queries';
import {
    CoreStrip,
    MeterBar,
    TemperatureChip,
    formatHostPercent,
    formatUptime,
    isOutdatedVersion,
    isHostStale,
    percentOfBytes,
} from '@/components/admin/nodes/hostStats';
import { CountUp, StatusPill, WatermarkCard } from '@/sdk';
import Code from '@/components/elements/Code';
import Spinner from '@/components/elements/Spinner';
import { bytesToString } from '@/lib/formatters';
import { __ } from '@/i18n';

/** Cores shown before "show all"; a big host keeps the card short until asked. */
const CORES_COLLAPSED = 16;

const INSTALL_COMMAND = 'sudo bash pterodactyl-style-zh/node/install.sh';

function CoreGrid({ cores }: { cores: readonly number[] }) {
    const [expanded, setExpanded] = useState(false);
    const collapsible = cores.length > CORES_COLLAPSED;
    const shown = collapsible && !expanded ? cores.slice(0, CORES_COLLAPSED) : cores;

    return (
        <div data-part='cores' className='@container'>
            <p aria-hidden className='mb-2 text-xs text-muted-foreground'>
                {__('Per-core usage')}
            </p>
            <ul
                aria-label={__('Per-core usage')}
                className='grid grid-cols-2 gap-x-3 gap-y-2 @[17rem]:grid-cols-3 @sm:grid-cols-4'
            >
                {shown.map((value, index) => (
                    <li
                        key={index}
                        className='min-w-0'
                        title={`${__('Core {{index}}', { index })} ${formatHostPercent(value)}`}
                    >
                        <span className='flex items-baseline justify-between gap-1 text-xs leading-4'>
                            <span className='truncate text-muted-foreground'>{__('Core {{index}}', { index })}</span>
                            <span className='text-foreground tabular-nums'>{Math.round(value)}%</span>
                        </span>
                        <MeterBar percent={value} className='mt-0.5' />
                    </li>
                ))}
            </ul>
            {collapsible && (
                <button
                    type='button'
                    aria-expanded={expanded}
                    onClick={() => setExpanded((value) => !value)}
                    className='mt-2 text-xs text-primary hover:text-accent focus-visible:outline-2 focus-visible:outline-ring'
                >
                    {expanded ? __('Show fewer cores') : __('Show all {{count}} cores', { count: cores.length })}
                </button>
            )}
        </div>
    );
}

function Row({ label, hint, children }: { label: string; hint?: string; children: ReactNode }) {
    return (
        <div className='flex min-w-0 items-center justify-between gap-3 text-sm' title={hint}>
            <dt className='shrink-0 text-muted-foreground'>
                {label}
                {hint && <span className='sr-only'> ({hint})</span>}
            </dt>
            <dd className='min-w-0 truncate text-right text-foreground tabular-nums'>{children}</dd>
        </div>
    );
}

function BytesMeter({ label, used, total }: { label: string; used: number; total: number }) {
    const percent = percentOfBytes(used, total);

    return (
        <div>
            <Row label={label}>
                <CountUp value={`${bytesToString(used, 1)} / ${bytesToString(total, 1)}`} />
                {percent !== null && (
                    <span className='ml-1.5 text-xs text-muted-foreground'>({formatHostPercent(percent)})</span>
                )}
            </Row>
            <MeterBar percent={percent} className='mt-1.5' />
        </div>
    );
}

/**
 * The reading in two panes once the card is wide enough (the main column of the About tab): the
 * summary, memory and disk on one side and every core on the other. A narrow card stacks them.
 */
function DaemonVersion({ nodeId }: { nodeId: number }) {
    // Shares the About tab's system information query (and its polling) instead of a request of its own.
    const { data: info } = useAdminNodeSystemInformation(nodeId);
    const { data: latest } = useAdminVersion();
    const version = info?.version ?? null;

    if (!version) {
        return null;
    }

    const outdated = isOutdatedVersion(version, latest?.daemon);

    return (
        <p data-part='daemon-version' className='mt-0.5 truncate text-xs text-muted-foreground'>
            {__('Daemon Version')}{' '}
            <span
                data-outdated={outdated || undefined}
                title={outdated && latest ? __('Update available: {{version}}', { version: latest.daemon }) : undefined}
                className={`tabular-nums ${outdated ? 'text-warning' : 'text-foreground'}`}
            >
                {__('Wings {{version}}', { version })}
            </span>
        </p>
    );
}

function HostReading({ host, nodeId }: { host: AdminHostStats; nodeId: number }) {
    return (
        <div className='@container'>
            <div className='grid grid-cols-1 divide-y divide-border @2xl:grid-cols-[minmax(0,5fr)_minmax(0,7fr)] @2xl:divide-x @2xl:divide-y-0'>
                <div className='min-w-0 divide-y divide-border'>
                    <div className='px-4 py-4 sm:px-5'>
                        <div className='flex items-start justify-between gap-3'>
                            <div className='min-w-0'>
                                <p className='text-xs text-muted-foreground'>{__('Average CPU')}</p>
                                <p className='mt-0.5 text-3xl font-semibold text-foreground tabular-nums'>
                                    <CountUp value={formatHostPercent(host.cpu.average)} />
                                </p>
                                <p className='text-xs text-muted-foreground'>
                                    {__('{{count}} cores', { count: host.cpu.cores.length })}
                                </p>
                                {host.cpu.model && (
                                    <p
                                        data-part='cpu-model'
                                        title={host.cpu.model}
                                        className='mt-0.5 truncate text-xs text-muted-foreground'
                                    >
                                        {host.cpu.model}
                                    </p>
                                )}
                                <p data-part='host-uptime' className='mt-0.5 truncate text-xs text-muted-foreground'>
                                    {__('Host uptime')}{' '}
                                    <span className='text-foreground tabular-nums'>{formatUptime(host.uptime)}</span>
                                </p>
                                <DaemonVersion nodeId={nodeId} />
                            </div>
                            <TemperatureChip celsius={host.temperature} className='mt-1' />
                        </div>
                        <CoreStrip cores={host.cpu.cores} className='mt-3' />
                    </div>
                    <dl className='space-y-3 px-4 py-4 sm:px-5'>
                        <BytesMeter
                            label={__('Memory')}
                            used={host.memory.used_bytes}
                            total={host.memory.total_bytes}
                        />
                        <BytesMeter label={__('Disk')} used={host.disk.used_bytes} total={host.disk.total_bytes} />
                        <Row label={__('Load')} hint={__('Load average over 1, 5 and 15 minutes')}>
                            {host.load.map((value) => value.toFixed(2)).join(' / ')}
                        </Row>
                    </dl>
                </div>
                <div className='min-w-0 px-4 py-4 sm:px-5'>
                    <CoreGrid cores={host.cpu.cores} />
                </div>
            </div>
        </div>
    );
}

function NotInstalled() {
    return (
        <div data-part='host-empty' className='space-y-2 px-4 py-4 text-sm text-muted-foreground sm:px-5'>
            <p>{__('No host readings have arrived. To install host monitoring, run this on the node:')}</p>
            <div className='overflow-x-auto'>
                <Code>{INSTALL_COMMAND}</Code>
            </div>
            <p className='text-xs'>
                {__(
                    'It runs beside Wings and starts and stops together with it. If it is already installed, check that Wings is running.'
                )}
            </p>
        </div>
    );
}

const receivedTime = (host: AdminHostStats): string => {
    const date = new Date(host.received_at);

    return Number.isNaN(date.getTime()) ? host.received_at : date.toLocaleTimeString();
};

/** The node's physical host, live from the host stats agent: CPU per core, memory, disk, temperature, load, uptime. */
export default function NodeHostCard({ nodeId }: { nodeId: number }) {
    const { data, error, isLoading } = useAdminNodeHostStats(nodeId);
    const host = data ?? null;
    const stale = host !== null && isHostStale(host);
    let state = 'missing';

    if (host) {
        state = stale ? 'stale' : 'live';
    }

    // Nothing in the header while readings arrive on time; only a stale or missing reading is flagged.
    let pill = null;

    if (stale) {
        pill = <StatusPill tone='warning' label={__('Stale')} />;
    } else if (!host && !isLoading) {
        pill = <StatusPill tone='neutral' label={__('Not reporting')} />;
    }

    const body = () => {
        if (isLoading) {
            return (
                <div className='flex justify-center px-4 py-6'>
                    <Spinner size='small' />
                </div>
            );
        }

        if (error && !host) {
            return <p className='px-4 py-4 text-sm text-destructive sm:px-5'>{__('Unable to load host readings.')}</p>;
        }

        return host ? <HostReading host={host} nodeId={nodeId} /> : <NotInstalled />;
    };

    return (
        <WatermarkCard
            title={__('Host Status')}
            actions={pill}
            watermark={Activity}
            watermarkTone='primary'
            faint
            bodyClassName='p-0 sm:p-0'
        >
            <div data-ui='admin-node-host' data-state={state}>
                {body()}
                {host && (
                    <p
                        className={`border-t border-border px-4 py-2 text-xs sm:px-5 ${stale ? 'text-warning' : 'text-muted-foreground'}`}
                    >
                        {stale
                            ? __('Last reading at {{time}}; the agent has not reported for over a minute.', {
                                  time: receivedTime(host),
                              })
                            : __('Updated at {{time}}, every 10 seconds.', { time: receivedTime(host) })}
                    </p>
                )}
            </div>
        </WatermarkCard>
    );
}

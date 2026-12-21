import { Fragment, type ReactNode } from 'react';
import { Server } from 'lucide-react';
import { Link } from '@tanstack/react-router';
import type { AdminHostStats, AdminOverview, AdminOverviewNode } from '@/api/admin/overview/queries';
import {
    CoreStrip,
    TemperatureChip,
    formatHostPercent,
    formatUptime,
    isOutdatedVersion,
    percentOfBytes,
} from '@/components/admin/nodes/hostStats';
import { RingGauge, StatusPill, Watermark, type RingGaugeColor, type StatusPillPreset } from '@/sdk';
import { useAdminVersion } from '@/api/admin/version/queries';
import { __ } from '@/i18n';
import { bytesRatioToString, bytesToString, mbToBytes } from '@/lib/formatters';

type NodeState = 'unreachable' | 'maintenance' | 'online';

const nodeState = (node: AdminOverviewNode): NodeState => {
    if (!node.online) {
        return 'unreachable';
    }

    return node.maintenance ? 'maintenance' : 'online';
};

const statePill = {
    unreachable: 'nodeOffline',
    maintenance: 'maintenance',
    online: 'nodeOnline',
} satisfies Record<NodeState, StatusPillPreset>;

const percentOf = (used: number, total: number): number | null => (total > 0 ? (used / total) * 100 : null);

/** The node's capacity in MiB, including overallocation. */
const capacity = (limit: number, overallocate: number): number =>
    overallocate > 0 ? limit * (1 + overallocate / 100) : limit;

interface GaugeProps {
    label: string;
    percent: number | null;
    value?: string;
    color: RingGaugeColor;
    /** The full reading for assistive technology, such as "1.2 GiB / 4 GiB". */
    detail: string;
    /** A line under the label, such as the total. */
    hint?: string;
}

function Gauge({ label, percent, value, color, detail, hint }: GaugeProps) {
    return (
        <div data-part='gauge' className='flex min-w-0 flex-col items-center gap-1.5' title={detail}>
            <RingGauge
                percent={percent}
                value={value}
                color={color}
                size={78}
                stroke={12}
                label={`${label} ${detail}`}
                className='size-16 sm:size-[78px]'
            />
            <span className='text-xs text-muted-foreground'>{label}</span>
            {hint && (
                <span className='-mt-1 max-w-full truncate text-xs text-muted-foreground/80 tabular-nums'>{hint}</span>
            )}
        </div>
    );
}

const serversSummary = (node: AdminOverviewNode): string =>
    node.running === null
        ? __('{{count}} servers', { count: node.servers })
        : __('{{running}} of {{total}} servers running', { running: node.running, total: node.servers });

/** What the node's servers were given, against its capacity including overallocation. */
function allocatedSummary({ limits, allocated }: AdminOverviewNode): string {
    const ratio = (used: number, limit: number, overallocate: number) =>
        `${bytesToString(mbToBytes(used))} / ${bytesToString(mbToBytes(capacity(limit, overallocate)))}`;

    return [
        `${__('Memory')} ${ratio(allocated.memory, limits.memory, limits.memory_overallocate)}`,
        `${__('Disk')} ${ratio(allocated.disk, limits.disk, limits.disk_overallocate)}`,
        allocated.unlimited_cpu > 0
            ? __('{{count}} servers without a CPU limit', { count: allocated.unlimited_cpu })
            : `${__('CPU')} ${allocated.cpu}%`,
    ].join(__(' · '));
}

/** The physical host's live reading: CPU with every core, memory and disk against the machine's totals. */
function HostGauges({ host }: { host: AdminHostStats }) {
    const memoryText = bytesRatioToString(host.memory.used_bytes, host.memory.total_bytes);
    const diskText = bytesRatioToString(host.disk.used_bytes, host.disk.total_bytes);

    return (
        <>
            <div className='relative grid grid-cols-3 gap-2'>
                <Gauge
                    label={__('CPU')}
                    color='primary'
                    percent={host.cpu.average}
                    detail={formatHostPercent(host.cpu.average)}
                    hint={__('{{count}} cores', { count: host.cpu.cores.length })}
                />
                <Gauge
                    label={__('Memory')}
                    color='accent'
                    percent={percentOfBytes(host.memory.used_bytes, host.memory.total_bytes)}
                    value={bytesToString(host.memory.used_bytes, 1)}
                    detail={memoryText}
                    hint={`/ ${bytesToString(host.memory.total_bytes, 1)}`}
                />
                <Gauge
                    label={__('Disk')}
                    color='cyan'
                    percent={percentOfBytes(host.disk.used_bytes, host.disk.total_bytes)}
                    value={bytesToString(host.disk.used_bytes, 1)}
                    detail={diskText}
                    hint={`/ ${bytesToString(host.disk.total_bytes, 1)}`}
                />
            </div>
            <div className='relative mt-3 flex items-center gap-3'>
                <CoreStrip cores={host.cpu.cores} className='flex-1' />
                <TemperatureChip celsius={host.temperature} />
            </div>
        </>
    );
}

/** The node's Wings version; amber with the newer release in its tooltip when behind. */
function DaemonVersionText({ version, latest }: { version: string; latest: string | null }) {
    const outdated = isOutdatedVersion(version, latest);

    return (
        <span
            data-part='daemon-version'
            data-outdated={outdated || undefined}
            title={outdated && latest ? __('Update available: {{version}}', { version: latest }) : undefined}
            className={`shrink-0 tabular-nums ${outdated ? 'text-warning' : ''}`}
        >
            {__('Wings {{version}}', { version })}
        </span>
    );
}

/**
 * One muted line under the node name: the host's CPU model (cut short when narrow), how long the host has
 * been up and the node's Wings version, in the warning colour when a newer release is out.
 */
function NodeIdentity({ node, latest }: { node: AdminOverviewNode; latest: string | null }) {
    const host = node.host ?? null;
    const model = host?.cpu.model ?? null;
    const version = node.daemon_version ?? null;
    const parts: { key: string; text: string; element: ReactNode }[] = [];

    if (model) {
        parts.push({
            key: 'model',
            text: model,
            element: (
                <span data-part='cpu-model' className='min-w-0 truncate'>
                    {model}
                </span>
            ),
        });
    }

    if (host) {
        const uptime = __('Up {{duration}}', { duration: formatUptime(host.uptime) });

        parts.push({ key: 'uptime', text: uptime, element: <span className='shrink-0 tabular-nums'>{uptime}</span> });
    }

    if (version) {
        parts.push({
            key: 'version',
            text: __('Wings {{version}}', { version }),
            element: <DaemonVersionText version={version} latest={latest} />,
        });
    }

    if (parts.length === 0) {
        return null;
    }

    return (
        <p
            data-part='node-identity'
            title={parts.map((part) => part.text).join(__(' · '))}
            className='relative -mt-3 mb-4 flex min-w-0 text-xs leading-5 text-muted-foreground'
        >
            {parts.map((part, index) => (
                <Fragment key={part.key}>
                    {index > 0 && (
                        <span aria-hidden className='shrink-0 whitespace-pre'>
                            {__(' · ')}
                        </span>
                    )}
                    {part.element}
                </Fragment>
            ))}
        </p>
    );
}

/** The node's servers: their live sum against the node's limits, and the CPU they were given. */
function ServerGauges({ node }: { node: AdminOverviewNode }) {
    const { usage, limits, allocated } = node;
    const memoryTotal = mbToBytes(limits.memory);
    const diskTotal = mbToBytes(limits.disk);
    // CPU has no node limit, so live use is measured against what the servers were given.
    const cpuCapacity = allocated.unlimited_cpu === 0 ? allocated.cpu : 0;
    const cpuPercent = usage && cpuCapacity > 0 ? percentOf(usage.cpu, cpuCapacity) : null;

    return (
        <div className='relative grid grid-cols-3 gap-2'>
            <Gauge
                label={__('CPU')}
                color='primary'
                // Without a CPU allowance to measure against, show the raw reading on an empty ring.
                percent={usage ? (cpuPercent ?? 0) : null}
                value={usage && cpuPercent === null ? `${Math.round(usage.cpu)}%` : undefined}
                detail={usage ? `${usage.cpu.toFixed(1)}%` : '—'}
            />
            <Gauge
                label={__('Memory')}
                color='accent'
                percent={usage ? percentOf(usage.memory_bytes, memoryTotal) : null}
                detail={usage ? bytesRatioToString(usage.memory_bytes, memoryTotal) : '—'}
            />
            <Gauge
                label={__('Disk')}
                color='cyan'
                percent={usage ? percentOf(usage.disk_bytes, diskTotal) : null}
                detail={usage ? bytesRatioToString(usage.disk_bytes, diskTotal) : '—'}
            />
        </div>
    );
}

/** The servers' count and live sum; with the host on the rings, their CPU use moves to this line too. */
function serversUsageSummary(node: AdminOverviewNode, withCpu: boolean): string {
    const { usage, limits } = node;
    const servers = serversSummary(node);

    if (!usage) {
        return servers;
    }

    return [
        servers,
        ...(withCpu ? [`${__('CPU')} ${formatHostPercent(usage.cpu)}`] : []),
        `${__('Memory')} ${bytesRatioToString(usage.memory_bytes, mbToBytes(limits.memory))}`,
        `${__('Disk')} ${bytesRatioToString(usage.disk_bytes, mbToBytes(limits.disk))}`,
    ].join(__(' · '));
}

function NodeCard({ node, latest }: { node: AdminOverviewNode; latest: string | null }) {
    const host = node.host ?? null;
    const summary = serversUsageSummary(node, host !== null);
    const state = nodeState(node);

    return (
        <div
            data-part='node'
            data-state={state}
            data-host={host ? 'live' : 'missing'}
            className='relative overflow-hidden rounded-xl border border-border bg-card p-4 shadow-lg sm:p-5'
        >
            <Watermark icon={Server} tone='primary' faint />
            <div className='relative mb-4 flex items-center justify-between gap-2'>
                <Link
                    to='/panel/nodes/$id'
                    params={{ id: node.id }}
                    className='truncate font-header text-base font-semibold text-primary no-underline hover:text-accent'
                >
                    {node.name}
                </Link>
                <StatusPill
                    status={statePill[state]}
                    label={state === 'maintenance' ? __('Under Maintenance') : undefined}
                />
            </div>
            <NodeIdentity node={node} latest={latest} />
            {host ? <HostGauges host={host} /> : <ServerGauges node={node} />}
            <p className='relative mt-4 text-xs leading-5 text-muted-foreground'>
                {host ? __('Servers total: {{summary}}', { summary }) : summary}
            </p>
            <p className='relative mt-1 text-xs leading-5 text-muted-foreground/80'>
                {__('Allocated: {{summary}}', { summary: allocatedSummary(node) })}
            </p>
            {!host && (
                <p data-part='host-missing' className='relative mt-1 text-xs leading-5 text-muted-foreground/70 italic'>
                    {__('Host monitoring is not installed or is offline.')}
                </p>
            )}
        </div>
    );
}

/** A live snapshot of every node: what its servers use now and what they were allocated. */
export default function OverviewNodeUsage({ overview }: { overview: AdminOverview }) {
    const { data: version } = useAdminVersion();
    const latest = version?.daemon ?? null;

    if (overview.nodes.length === 0) {
        return null;
    }

    return (
        <section data-ui='admin-overview-nodes' className='mb-6'>
            <h2 className='text-lg font-medium text-foreground'>{__('Node Usage')}</h2>
            <p className='mb-3 text-sm text-muted-foreground'>
                {__(
                    "Each node's physical host where host monitoring is installed, otherwise the combined usage of its servers; refreshed every 30 seconds."
                )}
            </p>
            <div data-motion='stagger' className='grid grid-cols-1 gap-4 md:grid-cols-2 lg:grid-cols-3'>
                {overview.nodes.map((node) => (
                    <NodeCard key={node.id} node={node} latest={latest} />
                ))}
            </div>
        </section>
    );
}

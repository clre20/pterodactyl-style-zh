import { Server } from 'lucide-react';
import { Link } from '@tanstack/react-router';
import type { AdminOverview, AdminOverviewNode } from '@/api/admin/overview/queries';
import { RingGauge, StatusPill, Watermark, type RingGaugeColor, type StatusPillPreset } from '@/sdk';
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
}

function Gauge({ label, percent, value, color, detail }: GaugeProps) {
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

function NodeCard({ node }: { node: AdminOverviewNode }) {
    const { usage, limits, allocated } = node;
    const memoryTotal = mbToBytes(limits.memory);
    const diskTotal = mbToBytes(limits.disk);
    // CPU has no node limit, so live use is measured against what the servers were given.
    const cpuCapacity = allocated.unlimited_cpu === 0 ? allocated.cpu : 0;
    const cpuPercent = usage && cpuCapacity > 0 ? percentOf(usage.cpu, cpuCapacity) : null;

    const memoryText = usage ? bytesRatioToString(usage.memory_bytes, memoryTotal) : '—';
    const diskText = usage ? bytesRatioToString(usage.disk_bytes, diskTotal) : '—';

    const servers = serversSummary(node);
    const summary = usage
        ? [servers, `${__('Memory')} ${memoryText}`, `${__('Disk')} ${diskText}`].join(__(' · '))
        : servers;
    const state = nodeState(node);

    return (
        <div
            data-part='node'
            data-state={state}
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
                    detail={memoryText}
                />
                <Gauge
                    label={__('Disk')}
                    color='cyan'
                    percent={usage ? percentOf(usage.disk_bytes, diskTotal) : null}
                    detail={diskText}
                />
            </div>
            <p className='relative mt-4 text-xs leading-5 text-muted-foreground'>{summary}</p>
            <p className='relative mt-1 text-xs leading-5 text-muted-foreground/80'>
                {__('Allocated: {{summary}}', { summary: allocatedSummary(node) })}
            </p>
        </div>
    );
}

/** A live snapshot of every node: what its servers use now and what they were allocated. */
export default function OverviewNodeUsage({ overview }: { overview: AdminOverview }) {
    if (overview.nodes.length === 0) {
        return null;
    }

    return (
        <section data-ui='admin-overview-nodes' className='mb-6'>
            <h2 className='text-lg font-medium text-foreground'>{__('Node Usage')}</h2>
            <p className='mb-3 text-sm text-muted-foreground'>
                {__('Combined live usage of all servers on each node, refreshed every 30 seconds.')}
            </p>
            <div data-motion='stagger' className='grid grid-cols-1 gap-4 md:grid-cols-2 lg:grid-cols-3'>
                {overview.nodes.map((node) => (
                    <NodeCard key={node.id} node={node} />
                ))}
            </div>
        </section>
    );
}

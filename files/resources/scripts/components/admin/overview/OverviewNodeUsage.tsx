import { Link } from '@tanstack/react-router';
import type { AdminOverview, AdminOverviewNode } from '@/api/admin/overview/queries';
import Badge from '@/components/elements/Badge';
import ProgressBar from '@/components/elements/ProgressBar';
import { __ } from '@/i18n';
import { bytesRatioToString, bytesToString, mbToBytes } from '@/lib/formatters';
import type { UiTone } from '@/themes/primitives';

function tone(percent: number | null): UiTone {
    if (percent === null) {
        return 'neutral';
    }

    if (percent >= 90) {
        return 'danger';
    }

    return percent >= 80 ? 'warning' : 'success';
}

type NodeState = 'unreachable' | 'maintenance' | 'online';

const nodeState = (node: AdminOverviewNode): NodeState => {
    if (!node.online) {
        return 'unreachable';
    }

    return node.maintenance ? 'maintenance' : 'online';
};

const stateTone = { unreachable: 'danger', maintenance: 'warning', online: 'success' } satisfies Record<
    NodeState,
    UiTone
>;

const stateLabel = {
    unreachable: __('Unreachable'),
    maintenance: __('Under Maintenance'),
    online: __('Online'),
} satisfies Record<NodeState, string>;

const percentOf = (used: number, total: number): number | null => (total > 0 ? (used / total) * 100 : null);

/** The node's capacity in MiB, including overallocation. */
const capacity = (limit: number, overallocate: number): number =>
    overallocate > 0 ? limit * (1 + overallocate / 100) : limit;

function Meter({ label, value, text, detail }: { label: string; value: number | null; text: string; detail: string }) {
    return (
        <div data-part='meter'>
            <div className='mb-1 flex items-baseline justify-between gap-2 text-sm'>
                <span className='text-foreground'>{label}</span>
                <span className='font-mono text-xs text-muted-foreground'>{text}</span>
            </div>
            <ProgressBar
                value={value === null ? null : Math.min(100, Math.max(0, value))}
                tone={tone(value)}
                label={label}
            />
            <p className='mt-1 text-xs text-muted-foreground'>{detail}</p>
        </div>
    );
}

function NodeCard({ node }: { node: AdminOverviewNode }) {
    const { usage, limits, allocated } = node;
    const memoryTotal = mbToBytes(limits.memory);
    const diskTotal = mbToBytes(limits.disk);
    // CPU has no node limit, so live use is measured against what the servers were given.
    const cpuCapacity = allocated.unlimited_cpu === 0 ? allocated.cpu : 0;

    const memoryAllocated = __('Allocated {{used}} of {{total}}', {
        used: bytesToString(mbToBytes(allocated.memory)),
        total: bytesToString(mbToBytes(capacity(limits.memory, limits.memory_overallocate))),
    });
    const diskAllocated = __('Allocated {{used}} of {{total}}', {
        used: bytesToString(mbToBytes(allocated.disk)),
        total: bytesToString(mbToBytes(capacity(limits.disk, limits.disk_overallocate))),
    });
    const cpuAllocated =
        allocated.unlimited_cpu > 0
            ? __('{{count}} servers without a CPU limit', {
                  count: allocated.unlimited_cpu,
              })
            : __('Allocated {{percent}}%', { percent: allocated.cpu });

    const state = nodeState(node);

    return (
        <div data-part='node' className='rounded-sm border border-border bg-card p-4'>
            <div className='mb-4 flex items-center justify-between gap-2'>
                <Link
                    to='/panel/nodes/$id'
                    params={{ id: node.id }}
                    className='truncate font-medium text-foreground no-underline hover:text-accent'
                >
                    {node.name}
                </Link>
                <Badge tone={stateTone[state]} variant='soft' size='sm'>
                    {stateLabel[state]}
                </Badge>
            </div>
            <div className='space-y-3'>
                <Meter
                    label={__('CPU')}
                    value={usage && cpuCapacity > 0 ? percentOf(usage.cpu, cpuCapacity) : null}
                    text={usage ? `${usage.cpu.toFixed(1)}%` : '—'}
                    detail={cpuAllocated}
                />
                <Meter
                    label={__('Memory')}
                    value={usage ? percentOf(usage.memory_bytes, memoryTotal) : null}
                    text={usage ? bytesRatioToString(usage.memory_bytes, memoryTotal) : '—'}
                    detail={memoryAllocated}
                />
                <Meter
                    label={__('Disk')}
                    value={usage ? percentOf(usage.disk_bytes, diskTotal) : null}
                    text={usage ? bytesRatioToString(usage.disk_bytes, diskTotal) : '—'}
                    detail={diskAllocated}
                />
            </div>
            <p className='mt-3 text-xs text-muted-foreground'>
                {node.running === null
                    ? __('{{count}} servers', { count: node.servers })
                    : __('{{running}} of {{total}} servers running', {
                          running: node.running,
                          total: node.servers,
                      })}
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
            <div className='grid grid-cols-1 gap-4 md:grid-cols-2 xl:grid-cols-3'>
                {overview.nodes.map((node) => (
                    <NodeCard key={node.id} node={node} />
                ))}
            </div>
        </section>
    );
}

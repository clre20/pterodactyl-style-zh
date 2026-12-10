import type { ReactNode } from 'react';
import { HardDrive, MemoryStick, Server, type LucideIcon } from 'lucide-react';
import { useNavigate } from '@tanstack/react-router';
import { deleteAdminNodeInput, type NodeUtilization } from '@/api/admin/nodes/queries';
import { useAdminVersion } from '@/api/admin/version/queries';
import { useAdminNodeSystemInformation, useAdminNodeUtilization, useDeleteAdminNode } from '@/api/admin/nodes/queries';
import { useNodeDetail } from '@/components/admin/nodes/useNodeDetail';
import TitledGreyBox from '@/components/elements/TitledGreyBox';
import Code from '@/components/elements/Code';
import { CountUp, RingGauge, Watermark, WatermarkCard, type RingGaugeColor } from '@/sdk';
import Spinner from '@/components/elements/Spinner';
import Button from '@/components/elements/Button';
import { Dialog } from '@/components/elements/dialog';
import { __ } from '@/i18n';

type SystemInformation = NonNullable<ReturnType<typeof useAdminNodeSystemInformation>['data']>;

interface SystemInformationValueProps {
    info: SystemInformation | undefined;
    error: unknown;
    children: (info: SystemInformation) => ReactNode;
}

const SystemInformationValue = ({ info, error, children }: SystemInformationValueProps) => {
    if (error) {
        return <span className='text-destructive'>{__('Unavailable')}</span>;
    }

    if (!info) {
        return <Spinner size='small' />;
    }

    return children(info);
};

interface AllocationGaugeProps {
    title: string;
    metric: NodeUtilization['memory'] | undefined;
    color: RingGaugeColor;
    icon: LucideIcon;
}

/** What the node's servers were given against its capacity; past 100% means overallocated. */
const AllocationGauge = ({ title, metric, color, icon }: AllocationGaugeProps) => (
    <div data-part='allocation' className='relative flex items-center gap-4 overflow-hidden px-4 py-4 sm:px-5'>
        <Watermark icon={icon} tone={color} faint />
        <RingGauge
            percent={metric ? metric.percent : null}
            color={color}
            size={92}
            stroke={11}
            label={metric ? `${title} ${Math.round(metric.percent)}%` : title}
            className='relative'
        />
        <div className='relative min-w-0'>
            <p className='text-xs text-muted-foreground'>{title}</p>
            {metric ? (
                <>
                    <p className='mt-0.5 text-xl font-semibold text-foreground tabular-nums'>
                        <CountUp value={`${metric.value} MiB`} />
                    </p>
                    <p className='text-xs text-muted-foreground tabular-nums'>
                        {__('of {{total}}', { total: `${metric.max} MiB` })}
                    </p>
                </>
            ) : (
                <Spinner size='small' />
            )}
        </div>
    </div>
);

export default function NodeAboutTab() {
    const { node } = useNodeDetail();
    const { attributes } = node;
    const navigate = useNavigate();
    const { data: version } = useAdminVersion();
    const deleteNode = useDeleteAdminNode();

    const { data: utilization } = useAdminNodeUtilization(attributes.id);

    const { data: info, error: infoError } = useAdminNodeSystemInformation(attributes.id, {
        refetchInterval: 10000,
    });

    const canDelete = attributes.servers_count === 0;
    const onDelete = (close: () => void) => {
        deleteNode
            .mutateAsync(deleteAdminNodeInput(attributes.id, attributes.name))
            .then(() => navigate({ to: '/panel/nodes' }))
            .catch(close);
    };

    return (
        <div className='grid grid-cols-1 lg:grid-cols-3 gap-6'>
            <div className='lg:col-span-2 space-y-6'>
                <TitledGreyBox title={__('Information')}>
                    <div className='text-sm text-foreground space-y-3'>
                        <div className='flex justify-between items-center'>
                            <span className='text-muted-foreground'>{__('Daemon Version')}</span>
                            <span>
                                <SystemInformationValue info={info} error={infoError}>
                                    {(value) => <Code>{value.version}</Code>}
                                </SystemInformationValue>
                                {version && (
                                    <span className='text-xs text-muted-foreground ml-2'>
                                        {__('Latest: {{version}}', { version: version.daemon })}
                                    </span>
                                )}
                            </span>
                        </div>
                        <div className='flex justify-between items-center'>
                            <span className='text-muted-foreground'>{__('System Information')}</span>
                            <span className='text-right'>
                                <SystemInformationValue info={info} error={infoError}>
                                    {(value) => `${value.os} (${value.architecture}) ${value.kernel_version}`}
                                </SystemInformationValue>
                            </span>
                        </div>
                        <div className='flex justify-between items-center'>
                            <span className='text-muted-foreground'>{__('Total CPU Threads')}</span>
                            <span>
                                <SystemInformationValue info={info} error={infoError}>
                                    {(value) => value.cpu_count}
                                </SystemInformationValue>
                            </span>
                        </div>
                    </div>
                </TitledGreyBox>
                {attributes.description && (
                    <TitledGreyBox title={__('Description')}>
                        <pre className='text-sm text-foreground whitespace-pre-wrap wrap-break-word'>
                            {attributes.description}
                        </pre>
                    </TitledGreyBox>
                )}
                <TitledGreyBox title={__('Delete Node')}>
                    <p className='text-sm text-muted-foreground'>
                        {__(
                            'Deleting a node is irreversible and immediately removes it from the Panel. There must be no servers associated with this node to continue.'
                        )}
                    </p>
                    {!canDelete && (
                        <p className='mt-3 text-sm text-warning'>
                            {__('Move or delete all servers on this node before deleting it.')}
                        </p>
                    )}
                    <div className='mt-4 text-right'>
                        <Dialog.ConfirmTrigger
                            title={__('Delete node')}
                            confirm={__('Delete Node')}
                            pending={deleteNode.isPending}
                            onConfirmed={(_event, close) => onDelete(close)}
                            trigger={({ onClick }) => (
                                <Button
                                    type='button'
                                    color='red'
                                    disabled={!canDelete || deleteNode.isPending}
                                    onClick={onClick}
                                >
                                    {__('Delete Node')}
                                </Button>
                            )}
                        >
                            {__('Deleting')} <strong>{attributes.name}</strong>{' '}
                            {__('is permanent and cannot be undone.')}
                        </Dialog.ConfirmTrigger>
                    </div>
                </TitledGreyBox>
            </div>
            <div className='space-y-6'>
                {attributes.maintenance_mode && (
                    <TitledGreyBox title={__('Maintenance')}>
                        <p className='text-sm text-warning'>{__('This node is currently under maintenance.')}</p>
                    </TitledGreyBox>
                )}
                <WatermarkCard title={__('At a Glance')} bodyClassName='p-0 sm:p-0'>
                    <div data-ui='admin-node-glance' className='divide-y divide-border'>
                        <AllocationGauge
                            title={__('Disk Space Allocated')}
                            metric={utilization?.disk}
                            color='cyan'
                            icon={HardDrive}
                        />
                        <AllocationGauge
                            title={__('Memory Allocated')}
                            metric={utilization?.memory}
                            color='accent'
                            icon={MemoryStick}
                        />
                        <div data-part='servers' className='relative overflow-hidden px-4 py-4 sm:px-5'>
                            <Watermark icon={Server} tone='primary' faint />
                            <p className='relative text-sm text-muted-foreground'>{__('Total Servers')}</p>
                            <p className='relative mt-1 text-3xl font-semibold text-foreground tabular-nums'>
                                <CountUp value={attributes.servers_count} />
                            </p>
                            <p className='relative mt-1 text-xs text-muted-foreground'>
                                {__('See the Servers tab for the full server list.')}
                            </p>
                        </div>
                    </div>
                </WatermarkCard>
            </div>
        </div>
    );
}

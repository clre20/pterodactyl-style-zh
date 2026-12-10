import { useMemo, useState } from 'react';
import { Plus } from 'lucide-react';
import { __ } from '@/i18n';
import Button from '@/components/elements/Button';
import Card from '@/components/elements/Card';
import Label from '@/components/elements/Label';
import { Dialog } from '@/components/elements/dialog';
import { TextInput } from '@/components/form/controls';
import Select from '@/components/ui/Select';
import {
    eggGroups,
    formatMiB,
    formatResource,
    remaining,
    TOTAL_KEYS,
    type Quota,
    type QuotaNode,
    type QuotaResources,
} from '@/api/quota';
import type { DashboardQuotaModel } from '@/views/dashboard';
import QuotaResourceFields, { QuotaMeter, quotaLabels, resourceErrors } from './QuotaResourceFields';

type EnabledQuota = Extract<Quota, { enabled: true }>;

const nodeFits = (node: QuotaNode, memory: number, disk: number) =>
    (node.free.memory === null || node.free.memory >= memory) && (node.free.disk === null || node.free.disk >= disk);

const nodeOption = (item: QuotaNode, egg: number | null) => {
    const runsEgg = egg === null || item.eggs.includes(egg);
    let note = __('Free: {{memory}} memory · {{disk}} disk', {
        memory: item.free.memory === null ? __('unlimited') : formatMiB(item.free.memory),
        disk: item.free.disk === null ? __('unlimited') : formatMiB(item.free.disk),
    });

    if (item.maintenance) {
        note = __('Under maintenance');
    } else if (!runsEgg) {
        note = __('Cannot run this server type');
    }

    return {
        value: item.id,
        label: `${item.name} · ${item.location} — ${note}`,
        disabled: item.maintenance || !runsEgg,
    };
};

/** What is left of the quota; the node can lower the memory and disk ceiling further. */
const resourceCeiling = (left: QuotaResources, node: QuotaNode | null): QuotaResources => ({
    cpu: left.cpu,
    memory: Math.min(left.memory, node?.free.memory ?? Infinity),
    disk: Math.min(left.disk, node?.free.disk ?? Infinity),
    databases: left.databases,
    backups: left.backups,
    allocations: left.allocations,
});

/** The node is up, runs the chosen egg and has room for the server. */
const nodeAccepts = (node: QuotaNode | null, egg: number | null, values: QuotaResources): node is QuotaNode =>
    node !== null &&
    egg !== null &&
    node.eggs.includes(egg) &&
    !node.maintenance &&
    nodeFits(node, values.memory, values.disk);

interface CreateServerDialogProps {
    quota: EnabledQuota;
    model: DashboardQuotaModel;
    open: boolean;
    onClose: () => void;
}

function CreateServerDialog({ quota, model, open, onClose }: CreateServerDialogProps) {
    const pending = model.creating;
    const left = remaining(quota.limits, quota.usage);
    const usableNodes = quota.nodes.filter((node) => !node.maintenance);
    const [name, setName] = useState('');
    const [egg, setEgg] = useState<number | null>(quota.eggs.length === 1 ? quota.eggs[0]!.id : null);
    const [node, setNode] = useState<number | null>(usableNodes.length === 1 ? usableNodes[0]!.id : null);
    const [error, setError] = useState('');
    // Start from a modest server that fits in what is left.
    const [values, setValues] = useState<QuotaResources>(() => ({
        cpu: Math.min(100, left.cpu),
        memory: Math.min(1024, left.memory),
        disk: Math.min(5120, left.disk),
        databases: Math.min(1, left.databases),
        backups: Math.min(1, left.backups),
        allocations: 0,
    }));

    const eggOptions = useMemo(
        () =>
            eggGroups(quota.eggs, __('Other')).map(([tag, eggs]) => ({
                label: tag,
                options: eggs.map((item) => ({
                    value: item.id,
                    label: item.name,
                })),
            })),
        [quota.eggs]
    );

    const nodeOptions = quota.nodes.map((item) => nodeOption(item, egg));
    const selectedNode = quota.nodes.find((item) => item.id === node) ?? null;
    const min: QuotaResources = {
        ...quota.minimum,
        databases: 0,
        backups: 0,
        allocations: 0,
    };
    const max = resourceCeiling(left, selectedNode);
    const errors = resourceErrors(values, min, max);
    const ready =
        left.servers > 0 &&
        name.trim().length > 0 &&
        nodeAccepts(selectedNode, egg, values) &&
        Object.keys(errors).length === 0;

    const submit = () => {
        if (!ready || egg === null || node === null || pending) {
            return;
        }

        setError('');
        void model.createServer({ name: name.trim(), egg, node, ...values }).then((failure) => {
            if (failure === null) {
                onClose();
            } else {
                setError(failure);
            }
        });
    };

    return (
        <Dialog
            open={open}
            onClose={onClose}
            preventExternalClose={pending}
            title={__('Create a server')}
            description={__('The server uses part of your quota. You can change its resources or delete it later.')}
        >
            <div className='flex flex-col gap-5'>
                {left.servers < 1 && (
                    <p className='text-sm text-destructive'>
                        {__('You have reached your server limit. Delete a server or ask an administrator for more.')}
                    </p>
                )}
                <div>
                    <Label htmlFor='quota-server-name'>{__('Server Name')}</Label>
                    <TextInput
                        id='quota-server-name'
                        type='text'
                        className='mt-1'
                        value={name}
                        maxLength={191}
                        placeholder={__('My server')}
                        disabled={pending}
                        onChange={(event) => setName(event.currentTarget.value)}
                    />
                </div>
                <div>
                    <Label htmlFor='quota-server-egg'>{__('Server type')}</Label>
                    <Select
                        id='quota-server-egg'
                        value={egg}
                        groups={eggOptions}
                        placeholder={__('Pick a server type')}
                        emptyMessage={__('No server types are available to you yet.')}
                        disabled={pending}
                        onChange={(value) => setEgg(Number(value))}
                    />
                </div>
                <div>
                    <Label htmlFor='quota-server-node'>{__('Node')}</Label>
                    <Select
                        id='quota-server-node'
                        value={node}
                        options={nodeOptions}
                        placeholder={__('Pick a node')}
                        emptyMessage={__('No nodes are available to you yet.')}
                        disabled={pending}
                        onChange={(value) => setNode(Number(value))}
                    />
                    {selectedNode && egg !== null && !selectedNode.eggs.includes(egg) && (
                        <p className='mt-1 text-xs text-destructive'>
                            {__('This node cannot run this server type. Pick another node.')}
                        </p>
                    )}
                </div>
                <QuotaResourceFields values={values} onChange={setValues} min={min} max={max} disabled={pending} />
                <p className='text-xs text-muted-foreground'>
                    {__(
                        "A port is assigned automatically and the server type's default settings are used. You can change them later on the server's Startup and Settings pages."
                    )}
                </p>
                {error && <p className='text-sm text-destructive'>{error}</p>}
            </div>
            <Dialog.Footer>
                <Button.Text type='button' disabled={pending} onClick={onClose}>
                    {__('Cancel')}
                </Button.Text>
                <Button type='button' isLoading={pending} disabled={!ready} onClick={submit}>
                    {__('Create server')}
                </Button>
            </Dialog.Footer>
        </Dialog>
    );
}

/**
 * The signed in user's quota for self-service servers on the server list, with the button to
 * create one, drawn from the dashboard page's `quota` model. Hidden while the quota loads, when
 * the feature is off or the user has no quota.
 */
export default function QuotaPanel({ model, className }: { model: DashboardQuotaModel; className?: string }) {
    const data = model.quota;
    const [open, setOpen] = useState(false);

    if (!data || !data.enabled || (data.limits.servers < 1 && data.usage.servers < 1)) {
        return null;
    }

    const { limits, usage } = data;
    const labels = quotaLabels();
    const canCreate =
        usage.servers < limits.servers &&
        data.nodes.some((node) => !node.maintenance && node.eggs.length > 0) &&
        data.eggs.length > 0 &&
        (['cpu', 'memory', 'disk'] as const).every((key) => limits[key] - usage[key] >= data.minimum[key]);

    return (
        <Card
            title={__('Your quota')}
            className={className}
            actions={
                canCreate ? (
                    <Button type='button' size='small' onClick={() => setOpen(true)}>
                        <Plus size={16} className='mr-1 inline' aria-hidden />
                        {__('Create a server')}
                    </Button>
                ) : (
                    <span className='text-xs text-muted-foreground'>
                        {usage.servers >= limits.servers
                            ? __('You have reached your server limit.')
                            : __('Not enough quota left to create another server.')}
                    </span>
                )
            }
        >
            <div className='grid grid-cols-2 gap-x-6 gap-y-3 sm:grid-cols-3 lg:grid-cols-4'>
                {TOTAL_KEYS.map((key) => (
                    <QuotaMeter
                        key={key}
                        label={labels[key]}
                        used={usage[key]}
                        limit={limits[key]}
                        format={(value) => formatResource(key, value)}
                    />
                ))}
            </div>
            {open && <CreateServerDialog quota={data} model={model} open={open} onClose={() => setOpen(false)} />}
        </Card>
    );
}

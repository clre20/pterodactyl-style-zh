import { useState } from 'react';
import { __ } from '@/i18n';
import { cn } from '@/lib/cn';
import Button from '@/components/elements/Button';
import Card from '@/components/elements/Card';
import Label from '@/components/elements/Label';
import SpinnerOverlay from '@/components/elements/SpinnerOverlay';
import { Dialog } from '@/components/elements/dialog';
import { TextInput } from '@/components/form/controls';
import { RESOURCE_KEYS, type QuotaResources } from '@/api/quota';
import type { ManagedServerQuota, ServerQuotaModel } from '@/views/server/quota';
import QuotaResourceFields, { resourceErrors } from './QuotaResourceFields';

interface QuotaCardProps {
    model: ServerQuotaModel;
    quota: ManagedServerQuota;
    className?: string;
}

/**
 * Change this server's resources within the owner's quota. Raising anything needs room in
 * the quota (and on the node); lowering is always possible.
 */
function ResourcesCard({ model, quota, className }: QuotaCardProps) {
    const pending = model.updating;
    const { current } = quota;
    const [values, setValues] = useState<QuotaResources>(current);

    // What the other servers leave free, plus what this one holds now. Someone over their
    // quota can keep the current amount but not go higher.
    const max = RESOURCE_KEYS.reduce((acc, key) => {
        let top = Math.max(current[key], quota.limits[key] - (quota.usage[key] - current[key]));

        if (key === 'memory' || key === 'disk') {
            const free = quota.free[key];

            if (free !== null) {
                top = Math.min(top, current[key] + free);
            }

            top = Math.max(top, current[key]);
        }

        acc[key] = top;

        return acc;
    }, {} as QuotaResources);
    const min: QuotaResources = {
        ...quota.minimum,
        databases: quota.floor.databases,
        backups: quota.floor.backups,
        allocations: quota.floor.allocations,
    };
    const errors = resourceErrors(values, min, max);
    const changed = RESOURCE_KEYS.some((key) => values[key] !== current[key]);

    const submit = () => {
        if (!changed || Object.keys(errors).length > 0 || pending) {
            return;
        }

        void model.update(values).then((saved) => saved && setValues(saved));
    };

    return (
        <Card title={__('Resources')} className={cn('relative', className)}>
            <SpinnerOverlay visible={pending} />
            <p className='mb-4 text-sm text-muted-foreground'>
                {__('Change how much of your quota this server uses. Lowering frees it up for your other servers.')}
            </p>
            <QuotaResourceFields values={values} onChange={setValues} min={min} max={max} disabled={pending} />
            <div className='mt-4 flex flex-wrap items-center justify-end gap-3'>
                {changed && (
                    <Button.Text type='button' disabled={pending} onClick={() => setValues(current)}>
                        {__('Reset')}
                    </Button.Text>
                )}
                <Button type='button' disabled={!changed || pending || Object.keys(errors).length > 0} onClick={submit}>
                    {__('Save')}
                </Button>
            </div>
        </Card>
    );
}

/**
 * Delete this server for good and give its resources back to the quota. The owner has to
 * type the server's name first.
 */
function DeleteOwnServerCard({ model, quota, className }: QuotaCardProps) {
    const { name } = quota;
    const pending = model.removing;
    const [open, setOpen] = useState(false);
    const [typed, setTyped] = useState('');
    const [error, setError] = useState('');

    const close = () => {
        if (pending) {
            return;
        }

        setOpen(false);
        setTyped('');
        setError('');
    };

    const confirm = () => {
        if (typed.trim() !== name.trim()) {
            setError(__('Type the server name exactly as shown.'));

            return;
        }

        setError('');
        void model.remove(typed).then((failure) => failure !== null && setError(failure));
    };

    return (
        <Card title={__('Delete Server')} className={className}>
            <Dialog.Confirm
                open={open}
                title={__('Delete this server?')}
                confirm={__('Delete server')}
                pending={pending}
                onClose={close}
                onConfirmed={confirm}
            >
                <p className='text-sm text-muted-foreground'>
                    {__(
                        'All files, databases and backups of this server will be removed permanently. This cannot be undone.'
                    )}
                </p>
                <Label htmlFor='quota-delete-server-name' className='mt-4 block'>
                    {__('Type {{name}} to confirm.', { name })}
                </Label>
                <TextInput
                    id='quota-delete-server-name'
                    type='text'
                    className='mt-2'
                    value={typed}
                    autoComplete='off'
                    disabled={pending}
                    onChange={(event) => setTyped(event.currentTarget.value)}
                />
                {error && <p className='mt-2 text-xs text-destructive'>{error}</p>}
            </Dialog.Confirm>
            <p className='text-sm'>{__('Permanently delete this server and give its resources back to your quota.')}</p>
            <div className='mt-6 text-right'>
                <Button.Danger type='button' onClick={() => setOpen(true)}>
                    {__('Delete Server')}
                </Button.Danger>
            </div>
        </Card>
    );
}

/**
 * The Settings page blocks for a server its owner manages within a quota, drawn from the settings
 * page's `quota` model; nothing for other servers.
 */
export default function ServerQuotaCards({ model, className }: { model: ServerQuotaModel; className?: string }) {
    const quota = model.managed;

    if (!quota) {
        return null;
    }

    const key = RESOURCE_KEYS.map((resource) => quota.current[resource]).join(':');

    return (
        <div className={className}>
            <ResourcesCard key={key} model={model} quota={quota} className='mb-6 md:mb-10' />
            <DeleteOwnServerCard model={model} quota={quota} />
        </div>
    );
}

/**
 * Deleting a server whose installation failed, shown in place of its pages so a broken
 * server never holds on to quota; drawn from the conflict's `quota` model.
 */
export function FailedInstallDelete({ model, className }: { model: ServerQuotaModel; className?: string }) {
    if (!model.managed) {
        return null;
    }

    return (
        <DeleteOwnServerCard model={model} quota={model.managed} className={cn('mx-auto mt-6 max-w-xl', className)} />
    );
}

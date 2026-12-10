import { useId, useState, type FormEvent } from 'react';
import { toast } from 'sonner';
import { __ } from '@/i18n';
import { cn } from '@/lib/cn';
import Button from '@/components/elements/Button';
import Label from '@/components/elements/Label';
import SpinnerOverlay from '@/components/elements/SpinnerOverlay';
import TitledGreyBox from '@/components/elements/TitledGreyBox';
import { TextInput } from '@/components/form/controls';
import Switch from '@/components/ui/Switch';
import {
    formatResource,
    TOTAL_KEYS,
    useAdminUserQuota,
    useUpdateAdminUserQuota,
    type AdminUserQuota,
    type QuotaOverrides,
    type QuotaTotals,
} from '@/api/quota';
import { notifyHttpError } from '@/plugins/notifications';
import { quotaLabels, quotaUnit } from '@/components/quota/QuotaResourceFields';
import { EggPicker, NodePicker } from '@/components/quota/QuotaPickers';

type TotalsInput = Record<keyof QuotaTotals, string>;

const MAXIMUM = 10000000;

const invalid = (value: string): boolean => value !== '' && (!/^\d+$/.test(value) || Number(value) > MAXIMUM);

function UserQuotaBody({ userId, quota }: { userId: number; quota: AdminUserQuota }) {
    const id = useId();
    const update = useUpdateAdminUserQuota(userId);
    const labels = quotaLabels();
    const { overrides, defaults, limits, usage } = quota;
    const [totals, setTotals] = useState<TotalsInput>(() =>
        TOTAL_KEYS.reduce((acc, key) => {
            acc[key] = overrides[key] === null ? '' : String(overrides[key]);

            return acc;
        }, {} as TotalsInput)
    );
    const [customNodes, setCustomNodes] = useState(overrides.nodes !== null);
    const [customEggs, setCustomEggs] = useState(overrides.eggs !== null);
    const [nodes, setNodes] = useState<number[]>(overrides.nodes ?? defaults.nodes);
    const [eggs, setEggs] = useState<number[]>(overrides.eggs ?? defaults.eggs);
    const hasErrors = TOTAL_KEYS.some((key) => invalid(totals[key]));

    const submit = (event: FormEvent) => {
        event.preventDefault();
        if (hasErrors || update.isPending) {
            return;
        }

        const values = TOTAL_KEYS.reduce(
            (acc, key) => {
                acc[key] = totals[key] === '' ? null : Number(totals[key]);

                return acc;
            },
            {} as Record<keyof QuotaTotals, number | null>
        );

        const payload: QuotaOverrides = {
            ...values,
            nodes: customNodes ? nodes : null,
            eggs: customEggs ? eggs : null,
        };

        update.mutate(payload, {
            onSuccess: () => toast.success(__('The quota for this user has been updated.')),
            onError: (cause) => notifyHttpError(cause, __('Unable to update the quota')),
        });
    };

    return (
        <TitledGreyBox title={__('Quota')} className='mt-4 relative'>
            <SpinnerOverlay visible={update.isPending} />
            <form onSubmit={submit}>
                {!quota.enabled && (
                    <p className='mb-4 text-sm text-warning'>
                        {__('Self-service servers are turned off in Settings → Quotas.')}
                    </p>
                )}
                <p className='mb-4 text-sm text-muted-foreground'>
                    {__('In use / allowed. Leave a field blank to use the default quota.')}
                </p>
                <div className='grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4'>
                    {TOTAL_KEYS.map((key) => {
                        const unit = quotaUnit(key);
                        const over = usage[key] > limits[key];

                        return (
                            <div key={key}>
                                <Label htmlFor={`${id}-${key}`}>
                                    {unit ? `${labels[key]} (${unit})` : labels[key]}
                                </Label>
                                <TextInput
                                    id={`${id}-${key}`}
                                    type='number'
                                    inputMode='numeric'
                                    min={0}
                                    max={MAXIMUM}
                                    className='mt-1'
                                    value={totals[key]}
                                    placeholder={__('Default: {{value}}', {
                                        value: String(defaults[key]),
                                    })}
                                    $hasError={invalid(totals[key])}
                                    onChange={(event) =>
                                        setTotals({
                                            ...totals,
                                            [key]: event.currentTarget.value,
                                        })
                                    }
                                />
                                <p
                                    className={cn(
                                        'mt-1 text-xs tabular-nums',
                                        over ? 'text-destructive' : 'text-muted-foreground'
                                    )}
                                >
                                    {formatResource(key, usage[key])} / {formatResource(key, limits[key])}
                                </p>
                            </div>
                        );
                    })}
                </div>
                <div className='mt-6 grid grid-cols-1 gap-6 lg:grid-cols-2'>
                    <div>
                        <Switch
                            checked={customNodes}
                            onChange={setCustomNodes}
                            label={__('Choose nodes for this user')}
                            description={__('Off: use the nodes of the default quota.')}
                        />
                        <div className='mt-3'>
                            <NodePicker
                                options={quota.nodes}
                                value={customNodes ? nodes : defaults.nodes}
                                onChange={setNodes}
                                disabled={!customNodes}
                            />
                        </div>
                    </div>
                    <div>
                        <Switch
                            checked={customEggs}
                            onChange={setCustomEggs}
                            label={__('Choose eggs for this user')}
                            description={__('Off: use the eggs of the default quota.')}
                        />
                        <div className='mt-3'>
                            <EggPicker
                                options={quota.eggs}
                                value={customEggs ? eggs : defaults.eggs}
                                onChange={setEggs}
                                disabled={!customEggs}
                            />
                        </div>
                    </div>
                </div>
                <div className='mt-6 flex justify-end'>
                    <Button type='submit' disabled={hasErrors || update.isPending}>
                        {__('Save Quota')}
                    </Button>
                </div>
            </form>
        </TitledGreyBox>
    );
}

/** One user's own quota and what they use now, on the admin user page (pterodactyl-style-zh). */
export default function UserQuotaCard({ userId }: { userId: number }) {
    const { data } = useAdminUserQuota(userId);

    if (!data) {
        return null;
    }

    const key = JSON.stringify(data.overrides);

    return <UserQuotaBody key={key} userId={userId} quota={data} />;
}

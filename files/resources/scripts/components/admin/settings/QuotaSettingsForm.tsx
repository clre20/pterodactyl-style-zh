import { useId, useState, type FormEvent } from 'react';
import { toast } from 'sonner';
import { __ } from '@/i18n';
import Button from '@/components/elements/Button';
import Label from '@/components/elements/Label';
import Spinner from '@/components/elements/Spinner';
import SpinnerOverlay from '@/components/elements/SpinnerOverlay';
import TitledGreyBox from '@/components/elements/TitledGreyBox';
import { ServerError } from '@/components/elements/ScreenBlock';
import { TextInput } from '@/components/form/controls';
import Switch from '@/components/ui/Switch';
import { httpErrorToHuman } from '@/api/http';
import {
    TOTAL_KEYS,
    useAdminQuotaSettings,
    useUpdateAdminQuotaSettings,
    type AdminQuotaSettings,
    type QuotaTotals,
} from '@/api/quota';
import { notifyHttpError } from '@/plugins/notifications';
import { quotaLabels, quotaUnit } from '@/components/quota/QuotaResourceFields';
import { EggPicker, NodePicker } from '@/components/quota/QuotaPickers';

type TotalsInput = Record<keyof QuotaTotals, string>;

const MAXIMUM = 10000000;

const toInput = (values: QuotaTotals): TotalsInput =>
    TOTAL_KEYS.reduce((acc, key) => {
        acc[key] = String(values[key]);

        return acc;
    }, {} as TotalsInput);

const invalid = (value: string): boolean => !/^\d+$/.test(value) || Number(value) > MAXIMUM;

function QuotaSettingsBody({ settings }: { settings: AdminQuotaSettings }) {
    const id = useId();
    const update = useUpdateAdminQuotaSettings();
    const labels = quotaLabels();
    const [enabled, setEnabled] = useState(settings.enabled);
    const [totals, setTotals] = useState<TotalsInput>(() => toInput(settings.defaults));
    const [nodes, setNodes] = useState<number[]>(settings.defaults.nodes);
    const [eggs, setEggs] = useState<number[]>(settings.defaults.eggs);
    const hasErrors = TOTAL_KEYS.some((key) => invalid(totals[key]));

    const submit = (event: FormEvent) => {
        event.preventDefault();
        if (hasErrors || update.isPending) {
            return;
        }

        update.mutate(
            {
                enabled,
                ...TOTAL_KEYS.reduce((acc, key) => {
                    acc[key] = Number(totals[key]);

                    return acc;
                }, {} as QuotaTotals),
                nodes,
                eggs,
            },
            {
                onSuccess: () => toast.success(__('Quota settings have been updated.')),
                onError: (cause) => notifyHttpError(cause, __('Unable to update quota settings')),
            }
        );
    };

    return (
        <form onSubmit={submit} className='relative'>
            <SpinnerOverlay visible={update.isPending} />
            <TitledGreyBox title={__('Self-service servers')}>
                <Switch
                    checked={enabled}
                    onChange={setEnabled}
                    label={__('Allow self-service servers')}
                    description={__(
                        'When enabled, users see their quota on the server list and can create servers, change their resources and delete them, within their quota. Every server a user owns counts towards it, including servers created here in the admin area.'
                    )}
                />
            </TitledGreyBox>
            <TitledGreyBox title={__('Default quota')} className='mt-6'>
                <p className='mb-4 text-sm text-muted-foreground'>
                    {__(
                        "Applies to every user without their own quota. Leave it at 0 to only let users you choose create servers; set a user's own quota on their page under Users."
                    )}
                </p>
                <div className='grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4'>
                    {TOTAL_KEYS.map((key) => {
                        const unit = quotaUnit(key);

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
                                    $hasError={invalid(totals[key])}
                                    onChange={(event) =>
                                        setTotals({
                                            ...totals,
                                            [key]: event.currentTarget.value,
                                        })
                                    }
                                />
                            </div>
                        );
                    })}
                </div>
                <p className='mt-4 text-xs text-muted-foreground'>
                    {__(
                        "Totals across all of a user's servers. CPU is in % of one core (100 = one core); memory and disk are in MiB. Each server needs at least {{cpu}}% CPU, {{memory}} MiB memory and {{disk}} MiB disk.",
                        settings.minimum
                    )}
                </p>
                <div className='mt-6 grid grid-cols-1 gap-6 lg:grid-cols-2'>
                    <NodePicker
                        options={settings.nodes}
                        value={nodes}
                        onChange={setNodes}
                        description={__('Users can create servers on these nodes.')}
                    />
                    <EggPicker
                        options={settings.eggs}
                        value={eggs}
                        onChange={setEggs}
                        description={__(
                            'Users can create servers from these eggs. A node only runs the eggs its egg tags allow.'
                        )}
                    />
                </div>
            </TitledGreyBox>
            <div className='mt-6 flex justify-end'>
                <Button type='submit' disabled={hasErrors || update.isPending}>
                    {__('Save')}
                </Button>
            </div>
        </form>
    );
}

/** Admin → Settings → Quotas (pterodactyl-style-zh). */
export default function QuotaSettingsForm() {
    const { data, error, refetch } = useAdminQuotaSettings();

    if (error && !data) {
        return <ServerError message={httpErrorToHuman(error)} onRetry={() => refetch()} />;
    }

    return data ? <QuotaSettingsBody settings={data} /> : <Spinner size='large' centered />;
}

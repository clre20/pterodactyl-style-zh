import { useEffect, useId, useState, type FormEvent, type ReactNode } from 'react';
import { CalendarClock, Database, Trash2 } from 'lucide-react';
import { toast } from 'sonner';
import { httpErrorToHuman } from '@/api/http';
import {
    useAdminUsagePurge,
    useAdminUsagePurgePreview,
    useAdminUsageRetention,
    useUpdateAdminUsageRetention,
    type UsagePurgeGranularity,
    type UsagePurgeInput,
    type UsagePurgePeriod,
    type UsageRetention,
    type UsageSubject,
    type UsageSubjectFilter,
} from '@/api/admin/usage/queries';
import UsageSubjectPicker from '@/components/admin/usage/UsageSubjectPicker';
import {
    filterOfForm,
    isDay,
    modeOfFilter,
    parseDays,
    purgeBreakdown,
    purgeInput,
    retentionLabel,
    retentionOptions,
    type PurgeForm,
} from '@/components/admin/usage/usageData';
import Button from '@/components/elements/Button';
import { Dialog } from '@/components/elements/dialog';
import Icon from '@/components/elements/Icon';
import Label from '@/components/elements/Label';
import { ServerError } from '@/components/elements/ScreenBlock';
import SlidingIndicator from '@/components/elements/SlidingIndicator';
import Spinner from '@/components/elements/Spinner';
import { TextInput } from '@/components/form/controls';
import Checkbox from '@/components/ui/Checkbox';
import Select from '@/components/ui/Select';
import Switch from '@/components/ui/Switch';
import { cn } from '@/lib/cn';
import { notifyHttpError } from '@/plugins/notifications';
import { __ } from '@/i18n';

type Section = 'retention' | 'delete';

const legendClass = 'mb-2 block text-sm font-medium text-foreground/80';

const segmentButton = (active: boolean) =>
    cn(
        'inline-flex h-8 min-w-0 flex-1 items-center justify-center gap-1.5 rounded-sm px-2.5 text-sm whitespace-nowrap transition-colors sm:flex-none',
        active ? 'bg-primary/20 text-foreground' : 'text-muted-foreground hover:bg-secondary hover:text-foreground'
    );

/** A row of mutually exclusive buttons, like the usage page's subject switch. */
function Segmented<T extends string>({
    label,
    value,
    options,
    onChange,
}: {
    label: string;
    value: T;
    options: { value: T; label: string; icon?: typeof Database }[];
    onChange: (value: T) => void;
}) {
    return (
        <div
            role='group'
            aria-label={label}
            className='relative flex w-full items-center gap-0.5 rounded-md border border-border bg-card p-0.5 sm:w-fit'
        >
            <SlidingIndicator selector="[aria-pressed='true']" className='bg-primary/20' />
            {options.map((option) => (
                <button
                    key={option.value}
                    type='button'
                    aria-pressed={value === option.value}
                    onClick={() => onChange(option.value)}
                    className={segmentButton(value === option.value)}
                >
                    {option.icon && <option.icon aria-hidden className='size-4 shrink-0' />}
                    <span className='truncate'>{option.label}</span>
                </button>
            ))}
        </div>
    );
}

/** Today as Y-m-d in the browser's timezone. */
const today = (): string => {
    const now = new Date();
    const pad = (value: number) => String(value).padStart(2, '0');

    return `${now.getFullYear()}-${pad(now.getMonth() + 1)}-${pad(now.getDate())}`;
};

function RetentionForm({ data }: { data: UsageRetention }) {
    const id = useId();
    const update = useUpdateAdminUsageRetention();
    const { limits } = data;
    const [hourly, setHourly] = useState(String(data.settings.hourly_days));
    const [autoDelete, setAutoDelete] = useState(data.settings.daily_auto_delete);
    const [daily, setDaily] = useState(data.settings.daily_days);
    const hourlyDays = parseDays(hourly, limits.hourly_days.min, limits.hourly_days.max);
    const options = retentionOptions(limits.daily_presets, daily);

    const submit = (event: FormEvent) => {
        event.preventDefault();

        if (hourlyDays === null || update.isPending) {
            return;
        }

        update.mutate(
            { hourly_days: hourlyDays, daily_auto_delete: autoDelete, daily_days: daily },
            {
                onSuccess: () => toast.success(__('Usage retention has been updated.')),
                onError: (cause) => notifyHttpError(cause, __('Unable to update the usage retention')),
            }
        );
    };

    return (
        <form onSubmit={submit} className='space-y-5'>
            <div>
                <Label htmlFor={`${id}-hourly`}>{__('Keep hourly detail for (days)')}</Label>
                <TextInput
                    id={`${id}-hourly`}
                    type='number'
                    inputMode='numeric'
                    min={limits.hourly_days.min}
                    max={limits.hourly_days.max}
                    className='mt-1 w-full sm:w-40'
                    value={hourly}
                    $hasError={hourlyDays === null}
                    aria-invalid={hourlyDays === null}
                    aria-describedby={`${id}-hourly-hint`}
                    onChange={(event) => setHourly(event.currentTarget.value)}
                />
                <p id={`${id}-hourly-hint`} className='mt-1.5 text-xs text-muted-foreground'>
                    {__(
                        '{{min}}–{{max}} days. Hourly detail draws the charts of short ranges; older hours are deleted every night.',
                        { min: limits.hourly_days.min, max: limits.hourly_days.max }
                    )}
                </p>
            </div>

            <div className='space-y-3'>
                <Switch
                    checked={autoDelete}
                    onChange={setAutoDelete}
                    label={__('Delete expired data automatically')}
                    description={__(
                        'Daily summaries older than the period below are deleted every night. Off keeps them forever.'
                    )}
                />
                <div>
                    <Label htmlFor={`${id}-daily`}>{__('Keep daily summaries for')}</Label>
                    <div className='mt-1 w-full sm:w-56'>
                        <Select
                            id={`${id}-daily`}
                            value={autoDelete ? daily : 'forever'}
                            disabled={!autoDelete}
                            onChange={(value) => setDaily(Number(value))}
                            options={[
                                ...options.map((days) => ({ value: days, label: retentionLabel(days) })),
                                ...(autoDelete ? [] : [{ value: 'forever', label: __('Keep forever') }]),
                            ]}
                        />
                    </div>
                </div>
            </div>

            <p className='flex items-start gap-2 text-xs text-muted-foreground'>
                <CalendarClock aria-hidden className='mt-px size-4 shrink-0' />
                <span>
                    {data.last_prune
                        ? __('Runs every night at 00:37 ({{timezone}}). Last run {{time}}: {{count}} rows deleted.', {
                              timezone: data.timezone,
                              time: new Date(data.last_prune.at).toLocaleString(),
                              count: data.last_prune.deleted.toLocaleString(),
                          })
                        : __('Runs every night at 00:37 ({{timezone}}).', { timezone: data.timezone })}
                </span>
            </p>

            <div className='flex justify-end'>
                <Button type='submit' disabled={hourlyDays === null} isLoading={update.isPending}>
                    {__('Save')}
                </Button>
            </div>
        </form>
    );
}

function RetentionSection({ active }: { active: boolean }) {
    const retention = useAdminUsageRetention(active);

    if (retention.error && !retention.data) {
        return <ServerError message={httpErrorToHuman(retention.error)} onRetry={() => retention.refetch()} />;
    }

    if (!retention.data) {
        return <Spinner size='large' centered />;
    }

    return <RetentionForm data={retention.data} />;
}

const initialForm = (filter: UsageSubjectFilter): PurgeForm => ({
    mode: modeOfFilter(filter),
    node: filter.node,
    server: filter.server,
    includeServers: false,
    period: 'range',
    before: today(),
    from: today(),
    to: today(),
    granularity: 'both',
});

function Field({ legend, children }: { legend: string; children: ReactNode }) {
    return (
        <fieldset className='min-w-0'>
            <legend className={legendClass}>{legend}</legend>
            {children}
        </fieldset>
    );
}

interface FieldProps {
    form: PurgeForm;
    set: (patch: Partial<PurgeForm>) => void;
}

function SubjectField({ form, set, current }: FieldProps & { current?: UsageSubject }) {
    const id = useId();

    return (
        <Field legend={__('What to delete')}>
            <UsageSubjectPicker
                id={`${id}-subject`}
                label={__('Usage of')}
                value={filterOfForm(form)}
                current={current}
                onModeChange={(mode) => set({ mode, node: undefined, server: undefined })}
                onChange={(value) => set({ node: value.node, server: value.server })}
                className='sm:w-full'
            />
            {form.mode === 'node' && (
                <label className='mt-3 flex items-start gap-2 text-sm text-foreground'>
                    <Checkbox
                        checked={form.includeServers}
                        onChange={(includeServers) => set({ includeServers })}
                        className='mt-0.5 shrink-0'
                    />
                    <span>
                        {__('Also delete the usage of the servers recorded on this node')}
                        <span className='block text-xs text-muted-foreground'>
                            {__('Off deletes only the node totals and keeps each server’s own history.')}
                        </span>
                    </span>
                </label>
            )}
            {form.mode === 'server' && (
                <p className='mt-2 text-xs text-muted-foreground'>
                    {__('The node totals the server counted towards are kept.')}
                </p>
            )}
        </Field>
    );
}

function TimeField({ form, set }: FieldProps) {
    const id = useId();
    const periods: { value: UsagePurgePeriod; label: string }[] = [
        { value: 'range', label: __('Date range') },
        { value: 'before', label: __('Before a date') },
        { value: 'all', label: __('All time') },
    ];

    return (
        <Field legend={__('Time span')}>
            <Segmented
                label={__('Time span')}
                value={form.period}
                options={periods}
                onChange={(period) => set({ period })}
            />
            {form.period === 'before' && (
                <div data-motion='reveal' className='mt-3 flex flex-wrap items-center gap-2'>
                    <Label htmlFor={`${id}-before`} className='mb-0'>
                        {__('Delete everything before')}
                    </Label>
                    <TextInput
                        id={`${id}-before`}
                        type='date'
                        value={form.before}
                        $hasError={!isDay(form.before)}
                        onChange={(event) => set({ before: event.currentTarget.value })}
                        className='w-full sm:w-auto'
                    />
                </div>
            )}
            {form.period === 'range' && (
                <div data-motion='reveal' className='mt-3 grid grid-cols-1 gap-2 sm:flex sm:items-center'>
                    <TextInput
                        type='date'
                        aria-label={__('Start date')}
                        value={form.from}
                        max={form.to || undefined}
                        onChange={(event) => set({ from: event.currentTarget.value })}
                        className='w-full sm:w-auto'
                    />
                    <span className='hidden text-sm text-muted-foreground sm:inline'>{__('to')}</span>
                    <TextInput
                        type='date'
                        aria-label={__('End date')}
                        value={form.to}
                        min={form.from || undefined}
                        $hasError={Boolean(form.from && form.to && form.from > form.to)}
                        onChange={(event) => set({ to: event.currentTarget.value })}
                        className='w-full sm:w-auto'
                    />
                </div>
            )}
            <p className='mt-2 text-xs text-muted-foreground'>
                {form.period === 'all'
                    ? __('Every recorded hour and day.')
                    : __('Whole days in the panel timezone; the end date is included.')}
            </p>
        </Field>
    );
}

function GranularityField({ form, set }: FieldProps) {
    const granularities: { value: UsagePurgeGranularity; label: string }[] = [
        { value: 'both', label: __('Both') },
        { value: 'hourly', label: __('Hourly detail') },
        { value: 'daily', label: __('Daily summaries') },
    ];

    return (
        <Field legend={__('Data')}>
            <Segmented
                label={__('Data')}
                value={form.granularity}
                options={granularities}
                onChange={(granularity) => set({ granularity })}
            />
        </Field>
    );
}

type PreviewQuery = ReturnType<typeof useAdminUsagePurgePreview>;

/** What the preview line says: why there is no count yet, the count, or that nothing matches. */
function previewMessage(form: PurgeForm, input: UsagePurgeInput | null, preview: PreviewQuery, total: number | null) {
    if (!input) {
        return form.mode === 'all'
            ? __('Choose valid dates to see how many rows will be deleted.')
            : __('Choose a node or server to see how many rows will be deleted.');
    }

    if (preview.error && !preview.data) {
        return httpErrorToHuman(preview.error);
    }

    if (total === null || !preview.data) {
        return __('Counting rows…');
    }

    if (total === 0) {
        return __('Nothing matches: no rows will be deleted.');
    }

    const { hourly, daily } = purgeBreakdown(preview.data);

    return __('{{count}} rows will be deleted ({{hourly}} hourly, {{daily}} daily).', {
        count: total.toLocaleString(),
        hourly: hourly.toLocaleString(),
        daily: daily.toLocaleString(),
    });
}

function DeleteSection({ filter, current }: { filter: UsageSubjectFilter; current?: UsageSubject }) {
    const [form, setForm] = useState<PurgeForm>(() => initialForm(filter));
    const set = (patch: Partial<PurgeForm>) => setForm((value) => ({ ...value, ...patch }));
    const input = purgeInput(form);
    const preview = useAdminUsagePurgePreview(input);
    const purge = useAdminUsagePurge();
    const counting = input !== null && (preview.isPlaceholderData || (!preview.data && preview.isFetching));
    const total = input && preview.data && !counting ? preview.data.total : null;

    const confirm = async (close: () => void) => {
        if (!input) {
            return;
        }

        try {
            const result = await purge.mutateAsync(input);

            toast.success(__('{{count}} usage rows have been deleted.', { count: result.total.toLocaleString() }));
            close();
        } catch (error) {
            notifyHttpError(error, __('Unable to delete usage data'));
        }
    };

    return (
        <div className='space-y-5'>
            <SubjectField form={form} set={set} current={current} />
            <TimeField form={form} set={set} />
            <GranularityField form={form} set={set} />

            <div
                className={cn(
                    'rounded-lg border px-3 py-2.5 text-sm',
                    total
                        ? 'border-destructive/30 bg-destructive/10 text-foreground'
                        : 'border-border text-muted-foreground'
                )}
            >
                <p role='status' aria-live='polite' className='flex items-center gap-2 font-medium'>
                    {counting && <Spinner size='small' />}
                    {previewMessage(form, input, preview, total)}
                </p>
                <p className='mt-1 text-xs text-muted-foreground'>
                    {__(
                        'The hour being collected keeps receiving new samples after a deletion, and the daily summaries of today and yesterday are rebuilt from the remaining hourly detail every hour.'
                    )}
                </p>
            </div>

            <div className='flex justify-end'>
                <Dialog.ConfirmTrigger
                    title={__('Delete usage data?')}
                    confirm={__('Delete')}
                    onConfirmed={(_, close) => confirm(close)}
                    trigger={({ onClick }) => (
                        <Button.Danger type='button' disabled={!total || purge.isPending} onClick={onClick}>
                            <Icon icon={Trash2} className='mr-1 h-4 w-4' />
                            {__('Delete data')}
                        </Button.Danger>
                    )}
                >
                    <p className='text-sm text-muted-foreground'>
                        {__(
                            '{{count}} usage rows will be deleted permanently. Charts, rankings and exports will no longer include them. This cannot be undone.',
                            { count: (total ?? 0).toLocaleString() }
                        )}
                    </p>
                </Dialog.ConfirmTrigger>
            </div>
        </div>
    );
}

interface Props {
    /** The node or server the page shows; the delete form starts with it. */
    filter: UsageSubjectFilter;
    current?: UsageSubject;
}

/** 「資料管理」: how long usage is kept, and deleting recorded usage. */
export default function UsageDataDialog({ filter, current }: Props) {
    const [open, setOpen] = useState(false);
    const [section, setSection] = useState<Section>('retention');
    // A fresh delete form (starting at the page's subject) every time the dialog opens.
    const [session, setSession] = useState(0);

    useEffect(() => {
        if (open) {
            setSession((value) => value + 1);
        }
    }, [open]);

    return (
        <>
            <Button size='xsmall' isSecondary onClick={() => setOpen(true)}>
                <Icon icon={Database} className='mr-1 h-3.5 w-3.5' />
                {__('Data management')}
            </Button>
            <Dialog
                open={open}
                onClose={() => setOpen(false)}
                title={__('Usage data management')}
                description={__('Choose how long usage is kept, or delete recorded usage.')}
                className='max-w-2xl'
            >
                <div className='min-w-0 space-y-5'>
                    <Segmented
                        label={__('Data management')}
                        value={section}
                        onChange={setSection}
                        options={[
                            { value: 'retention', label: __('Retention'), icon: CalendarClock },
                            { value: 'delete', label: __('Delete data'), icon: Trash2 },
                        ]}
                    />
                    {section === 'retention' ? (
                        <RetentionSection active={open} />
                    ) : (
                        <DeleteSection key={session} filter={filter} current={current} />
                    )}
                </div>
            </Dialog>
        </>
    );
}

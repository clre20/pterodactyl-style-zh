import { useId } from 'react';
import { __ } from '@/i18n';
import { cn } from '@/lib/cn';
import Label from '@/components/elements/Label';
import { TextInput } from '@/components/form/controls';
import { formatResource, RESOURCE_KEYS, type QuotaResources, type QuotaTotals } from '@/api/quota';

export const quotaLabels = () =>
    ({
        servers: __('Servers'),
        cpu: __('CPU'),
        memory: __('Memory'),
        disk: __('Disk'),
        databases: __('Databases'),
        backups: __('Backups'),
        allocations: __('Extra ports'),
    }) satisfies Record<keyof QuotaTotals, string>;

export const quotaUnit = (key: keyof QuotaTotals): string => {
    if (key === 'memory' || key === 'disk') {
        return 'MiB';
    }

    return key === 'cpu' ? '%' : '';
};

/** Problems with the values, keyed by resource, for showing next to each field. */
export const resourceErrors = (values: QuotaResources, min: QuotaResources, max: QuotaResources) =>
    RESOURCE_KEYS.reduce<Partial<Record<keyof QuotaResources, string>>>((errors, key) => {
        if (!Number.isInteger(values[key])) {
            errors[key] = __('Enter a whole number.');
        } else if (values[key] < min[key]) {
            errors[key] = __('At least {{value}}.', {
                value: formatResource(key, min[key]),
            });
        } else if (values[key] > max[key]) {
            errors[key] = __('At most {{value}}.', {
                value: formatResource(key, max[key]),
            });
        }

        return errors;
    }, {});

interface Props {
    values: QuotaResources;
    onChange: (values: QuotaResources) => void;
    /** Highest value allowed for each resource. */
    max: QuotaResources;
    /** Lowest value allowed for each resource. */
    min: QuotaResources;
    disabled?: boolean;
}

/** One number box per server resource, limited to what the quota (and the node) allows. */
export default function QuotaResourceFields({ values, onChange, max, min, disabled }: Props) {
    const id = useId();
    const labels = quotaLabels();
    const errors = resourceErrors(values, min, max);

    return (
        <div className='grid grid-cols-1 gap-x-6 gap-y-5 sm:grid-cols-2'>
            {RESOURCE_KEYS.map((key) => {
                const unit = quotaUnit(key);

                return (
                    <div key={key}>
                        <div className='flex items-baseline justify-between gap-2'>
                            <Label htmlFor={`${id}-${key}`}>{unit ? `${labels[key]} (${unit})` : labels[key]}</Label>
                            <span className='text-xs tabular-nums text-muted-foreground'>
                                {__('Up to {{value}}', {
                                    value: formatResource(key, Math.max(0, max[key])),
                                })}
                            </span>
                        </div>
                        <TextInput
                            id={`${id}-${key}`}
                            type='number'
                            inputMode='numeric'
                            min={min[key]}
                            max={Math.max(min[key], max[key])}
                            step={1}
                            value={Number.isNaN(values[key]) ? '' : String(values[key])}
                            disabled={disabled}
                            $hasError={!!errors[key]}
                            className='mt-1'
                            onChange={(event) =>
                                onChange({
                                    ...values,
                                    [key]: event.currentTarget.value === '' ? NaN : Number(event.currentTarget.value),
                                })
                            }
                        />
                        <p className={cn('mt-1 text-xs', errors[key] ? 'text-destructive' : 'text-transparent')}>
                            {errors[key] ?? ' '}
                        </p>
                    </div>
                );
            })}
        </div>
    );
}

/** A usage bar: what is used against the limit. */
export function QuotaMeter({
    label,
    used,
    limit,
    format,
}: {
    label: string;
    used: number;
    limit: number;
    format: (value: number) => string;
}) {
    let ratio = used > 0 ? 1 : 0;

    if (limit > 0) {
        ratio = Math.min(1, used / limit);
    }

    const over = used > limit;

    return (
        <div className='min-w-0'>
            <div className='flex items-baseline justify-between gap-2 text-xs'>
                <span className='truncate text-muted-foreground'>{label}</span>
                <span className={cn('tabular-nums', over ? 'text-destructive' : 'text-foreground')}>
                    {format(used)} / {format(limit)}
                </span>
            </div>
            <div className='mt-1.5 h-1.5 overflow-hidden rounded-full bg-muted'>
                <div
                    className={cn(
                        'h-full rounded-full transition-all duration-500',
                        over ? 'bg-destructive' : 'bg-primary'
                    )}
                    style={{ width: `${ratio * 100}%` }}
                />
            </div>
        </div>
    );
}

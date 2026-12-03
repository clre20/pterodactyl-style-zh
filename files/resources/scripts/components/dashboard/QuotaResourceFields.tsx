import React from 'react';
import classNames from 'classnames';
import { QuotaResources, RESOURCE_KEYS } from '@/api/quota';
import { formatResource, quotaLabels } from '@/components/dashboard/QuotaPanel';
import { __ } from '@/i18n';

const STEP: Record<keyof QuotaResources, number> = {
    cpu: 10,
    memory: 128,
    disk: 256,
    databases: 1,
    backups: 1,
    allocations: 1,
};

interface Props {
    values: QuotaResources;
    onChange: (values: QuotaResources) => void;
    /** Highest value allowed for each resource. */
    max: QuotaResources;
    /** Lowest value allowed for each resource. */
    min: QuotaResources;
    disabled?: boolean;
}

/** Problems with the values, keyed by resource, for showing next to each field. */
export const resourceErrors = (values: QuotaResources, min: QuotaResources, max: QuotaResources) =>
    RESOURCE_KEYS.reduce((errors, key) => {
        if (!Number.isInteger(values[key])) {
            errors[key] = __('Enter a whole number.');
        } else if (values[key] < min[key]) {
            errors[key] = __('At least {{value}}.', { value: formatResource(key, min[key]) });
        } else if (values[key] > max[key]) {
            errors[key] = __('At most {{value}}.', { value: formatResource(key, max[key]) });
        }

        return errors;
    }, {} as Partial<Record<keyof QuotaResources, string>>);

/**
 * One number box and slider per resource, limited to what the quota (and the node) allows.
 */
export default ({ values, onChange, max, min, disabled }: Props) => {
    const labels = quotaLabels();
    const errors = resourceErrors(values, min, max);
    const set = (key: keyof QuotaResources, value: number) => onChange({ ...values, [key]: value });

    return (
        <div className={'grid grid-cols-1 gap-x-6 gap-y-5 sm:grid-cols-2'}>
            {RESOURCE_KEYS.map((key) => {
                const unit = key === 'memory' || key === 'disk' ? 'MiB' : key === 'cpu' ? '%' : '';
                const top = Math.max(max[key], min[key]);

                return (
                    <div key={key}>
                        <div className={'flex items-baseline justify-between gap-2'}>
                            <label htmlFor={`quota-${key}`} className={'text-sm font-medium text-neutral-200'}>
                                {labels[key]}
                            </label>
                            <span className={'text-xs tabular-nums text-neutral-400'}>
                                {__('Up to {{value}}', { value: formatResource(key, max[key]) })}
                            </span>
                        </div>
                        <div className={'mt-2 flex items-center gap-3'}>
                            <input
                                type={'range'}
                                aria-hidden
                                tabIndex={-1}
                                min={min[key]}
                                max={top}
                                step={STEP[key]}
                                value={Math.min(Math.max(values[key] || 0, min[key]), top)}
                                disabled={disabled || top <= min[key]}
                                onChange={(e) => set(key, Number(e.currentTarget.value))}
                                className={
                                    'h-1.5 flex-1 cursor-pointer disabled:cursor-not-allowed disabled:opacity-40'
                                }
                                style={{ accentColor: 'rgb(var(--ac-a-l))' } as React.CSSProperties}
                            />
                            <div
                                className={classNames(
                                    'flex h-10 w-32 items-center rounded-xl border bg-neutral-800 px-3 transition-colors',
                                    errors[key]
                                        ? 'border-red-400'
                                        : 'border-neutral-600 focus-within:border-neutral-400'
                                )}
                            >
                                <input
                                    id={`quota-${key}`}
                                    type={'number'}
                                    inputMode={'numeric'}
                                    min={min[key]}
                                    max={top}
                                    step={1}
                                    value={Number.isNaN(values[key]) ? '' : values[key]}
                                    disabled={disabled}
                                    onChange={(e) =>
                                        set(key, e.currentTarget.value === '' ? NaN : Number(e.currentTarget.value))
                                    }
                                    className={
                                        'w-full min-w-0 bg-transparent text-sm tabular-nums text-neutral-100 outline-none'
                                    }
                                    // The box around it already shows focus.
                                    style={{ boxShadow: 'none' }}
                                />
                                {unit && <span className={'ml-1 text-xs text-neutral-400'}>{unit}</span>}
                            </div>
                        </div>
                        {errors[key] && <p className={'mt-1 text-xs text-red-300'}>{errors[key]}</p>}
                    </div>
                );
            })}
        </div>
    );
};

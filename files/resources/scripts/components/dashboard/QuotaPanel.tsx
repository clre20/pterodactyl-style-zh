import React from 'react';
import useSWR from 'swr';
import classNames from 'classnames';
import { Link } from 'react-router-dom';
import { FontAwesomeIcon } from '@fortawesome/react-fontawesome';
import { faPlus } from '@fortawesome/free-solid-svg-icons';
import { formatMiB, getQuota, Quota, QuotaTotals } from '@/api/quota';
import { __ } from '@/i18n';

export const QUOTA_KEY = '/api/client/quota';

export const useQuota = () => useSWR<Quota>(QUOTA_KEY, getQuota, { revalidateOnFocus: false });

export const quotaLabels = (): Record<keyof QuotaTotals, string> => ({
    servers: __('Servers'),
    cpu: __('CPU'),
    memory: __('Memory'),
    disk: __('Disk'),
    databases: __('Databases'),
    backups: __('Backups'),
    allocations: __('Extra ports'),
});

export const formatResource = (key: keyof QuotaTotals, value: number): string =>
    key === 'memory' || key === 'disk' ? formatMiB(value) : key === 'cpu' ? `${value}%` : String(value);

const Meter = ({
    label,
    used,
    limit,
    format,
}: {
    label: string;
    used: number;
    limit: number;
    format: (v: number) => string;
}) => {
    const ratio = limit > 0 ? Math.min(1, used / limit) : used > 0 ? 1 : 0;
    const over = used > limit;

    return (
        <div className={'min-w-0'}>
            <div className={'flex items-baseline justify-between gap-2 text-xs'}>
                <span className={'truncate text-neutral-400'}>{label}</span>
                <span className={classNames('tabular-nums', over ? 'text-red-300' : 'text-neutral-200')}>
                    {format(used)} / {format(limit)}
                </span>
            </div>
            <div className={'mt-1.5 h-1.5 overflow-hidden rounded-full bg-white/10'}>
                <div
                    className={classNames(
                        'h-full rounded-full transition-all duration-500',
                        over ? 'bg-red-400' : 'accent-gradient'
                    )}
                    style={{ width: `${ratio * 100}%` }}
                />
            </div>
        </div>
    );
};

/**
 * The signed in user's quota for self-service servers on the server list, with the
 * button to create one. Hidden when the feature is off or the user has no quota.
 */
export default () => {
    const { data } = useQuota();
    if (!data || !data.enabled || (data.limits.servers < 1 && data.usage.servers < 1)) return null;

    const { limits, usage } = data;
    const labels = quotaLabels();
    const canCreate =
        usage.servers < limits.servers &&
        data.nodes.length > 0 &&
        data.eggs.length > 0 &&
        (['cpu', 'memory', 'disk'] as const).every((key) => limits[key] - usage[key] >= data.minimum[key]);

    return (
        <section className={'glass mb-6 rounded-2xl px-5 py-4'} aria-label={__('Your quota')}>
            <div className={'mb-3 flex flex-wrap items-center justify-between gap-3'}>
                <h2 className={'text-base font-semibold text-neutral-100'}>{__('Your quota')}</h2>
                {canCreate ? (
                    <Link
                        to={'/servers/new'}
                        className={
                            'accent-gradient inline-flex items-center gap-2 rounded-xl px-4 py-2 text-sm font-semibold text-white no-underline'
                        }
                    >
                        <FontAwesomeIcon icon={faPlus} />
                        {__('Create a server')}
                    </Link>
                ) : (
                    <span className={'text-xs text-neutral-400'}>
                        {usage.servers >= limits.servers
                            ? __('You have reached your server limit.')
                            : __('Not enough quota left to create another server.')}
                    </span>
                )}
            </div>
            <div className={'grid grid-cols-2 gap-x-6 gap-y-3 sm:grid-cols-3 lg:grid-cols-4'}>
                {(Object.keys(labels) as (keyof QuotaTotals)[]).map((key) => (
                    <Meter
                        key={key}
                        label={labels[key]}
                        used={usage[key]}
                        limit={limits[key]}
                        format={(v) => formatResource(key, v)}
                    />
                ))}
            </div>
        </section>
    );
};

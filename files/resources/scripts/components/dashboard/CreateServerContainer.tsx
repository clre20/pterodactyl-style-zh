import React, { useEffect, useMemo, useState } from 'react';
import classNames from 'classnames';
import { mutate } from 'swr';
import { Link, useHistory } from 'react-router-dom';
import { FontAwesomeIcon } from '@fortawesome/react-fontawesome';
import { faArrowLeft, faCube, faServer, faTools } from '@fortawesome/free-solid-svg-icons';
import PageContentBlock from '@/components/elements/PageContentBlock';
import EmptyState from '@/components/elements/EmptyState';
import { SkeletonList } from '@/components/elements/Skeleton';
import SpinnerOverlay from '@/components/elements/SpinnerOverlay';
import { Button } from '@/components/elements/button/index';
import useFlash from '@/plugins/useFlash';
import { createQuotaServer, formatMiB, QuotaEgg, QuotaNode, QuotaResources, remaining } from '@/api/quota';
import { QUOTA_KEY, useQuota } from '@/components/dashboard/QuotaPanel';
import QuotaResourceFields, { resourceErrors } from '@/components/dashboard/QuotaResourceFields';
import { __ } from '@/i18n';

const FLASH_KEY = 'quota:create';

const Section = ({ step, title, children }: { step: number; title: string; children: React.ReactNode }) => (
    <section className={'glass rounded-2xl px-5 py-5'}>
        <h2 className={'mb-4 flex items-center gap-3 text-base font-semibold text-neutral-100'}>
            <span
                className={
                    'accent-gradient flex h-6 w-6 shrink-0 items-center justify-center rounded-full text-xs font-bold text-white'
                }
            >
                {step}
            </span>
            {title}
        </h2>
        {children}
    </section>
);

const Choice = ({
    selected,
    disabled,
    onSelect,
    children,
}: {
    selected: boolean;
    disabled?: boolean;
    onSelect: () => void;
    children: React.ReactNode;
}) => (
    <button
        type={'button'}
        role={'radio'}
        aria-checked={selected}
        disabled={disabled}
        onClick={onSelect}
        className={classNames(
            'flex w-full min-w-0 items-start gap-3 rounded-xl border px-4 py-3 text-left transition-colors duration-150',
            selected ? 'border-transparent bg-white/15' : 'border-white/10 bg-white/5 hover:bg-white/10',
            disabled && 'cursor-not-allowed opacity-50 hover:bg-white/5'
        )}
        style={selected ? { boxShadow: '0 0 0 2px rgb(var(--ac-a-l))' } : undefined}
    >
        {children}
    </button>
);

const nodeFits = (node: QuotaNode, memory: number, disk: number) =>
    (node.free.memory === null || node.free.memory >= memory) && (node.free.disk === null || node.free.disk >= disk);

export default () => {
    const history = useHistory();
    const { data: quota, error } = useQuota();
    const { clearFlashes, clearAndAddHttpError } = useFlash();
    const [name, setName] = useState('');
    const [egg, setEgg] = useState<number | null>(null);
    const [node, setNode] = useState<number | null>(null);
    const [values, setValues] = useState<QuotaResources | null>(null);
    const [submitting, setSubmitting] = useState(false);

    const left = quota && quota.enabled ? remaining(quota.limits, quota.usage) : null;

    // Start from a modest server that fits in what is left.
    useEffect(() => {
        if (!quota || !quota.enabled || !left || values) return;
        setValues({
            cpu: Math.min(100, left.cpu),
            memory: Math.min(1024, left.memory),
            disk: Math.min(5120, left.disk),
            databases: Math.min(1, left.databases),
            backups: Math.min(1, left.backups),
            allocations: 0,
        });
        if (quota.eggs.length === 1) setEgg(quota.eggs[0].id);
        const usable = quota.nodes.filter((n) => !n.maintenance);
        if (usable.length === 1) setNode(usable[0].id);
    }, [quota]);

    useEffect(() => {
        if (error) clearAndAddHttpError({ key: FLASH_KEY, error });
    }, [error]);

    const eggsByNest = useMemo(() => {
        const groups = new Map<string, QuotaEgg[]>();
        if (quota && quota.enabled) {
            quota.eggs.forEach((e) => groups.set(e.nest, [...(groups.get(e.nest) || []), e]));
        }

        return Array.from(groups);
    }, [quota]);

    if (!quota) {
        return (
            <PageContentBlock title={__('Create a server')} showFlashKey={FLASH_KEY}>
                <SkeletonList rows={3} variant={'card'} />
            </PageContentBlock>
        );
    }

    if (!quota.enabled || !left || quota.limits.servers < 1) {
        return (
            <PageContentBlock title={__('Create a server')} showFlashKey={FLASH_KEY}>
                <EmptyState
                    icon={faServer}
                    title={__('Creating servers is not available')}
                    message={__(
                        'Your account has no quota for creating servers. Contact an administrator if you need one.'
                    )}
                >
                    <Link to={'/'} className={'text-sm text-neutral-300 underline'}>
                        {__('Back to servers')}
                    </Link>
                </EmptyState>
            </PageContentBlock>
        );
    }

    const min: QuotaResources = { ...quota.minimum, databases: 0, backups: 0, allocations: 0 };
    const selectedNode = quota.nodes.find((n) => n.id === node) || null;
    // The node can lower the memory and disk ceiling below what the quota leaves.
    const max: QuotaResources = {
        ...left,
        memory: Math.min(left.memory, selectedNode?.free.memory ?? Infinity),
        disk: Math.min(left.disk, selectedNode?.free.disk ?? Infinity),
    };
    const noServersLeft = left.servers < 1;
    const errors = values ? resourceErrors(values, min, max) : {};
    const ready =
        !noServersLeft &&
        name.trim().length > 0 &&
        egg !== null &&
        node !== null &&
        !!values &&
        Object.keys(errors).length === 0;

    const submit = (e: React.FormEvent) => {
        e.preventDefault();
        if (!ready || !values || submitting) return;

        clearFlashes(FLASH_KEY);
        setSubmitting(true);
        createQuotaServer({ name: name.trim(), egg: egg!, node: node!, ...values })
            .then(({ identifier }) => {
                mutate(QUOTA_KEY);
                history.push(`/server/${identifier}`);
            })
            .catch((error) => {
                setSubmitting(false);
                clearAndAddHttpError({ key: FLASH_KEY, error });
                window.scrollTo({ top: 0, behavior: 'smooth' });
            });
    };

    return (
        <PageContentBlock title={__('Create a server')} showFlashKey={FLASH_KEY}>
            <Link
                to={'/'}
                className={
                    'mb-4 inline-flex items-center gap-2 text-sm text-neutral-400 no-underline hover:text-neutral-100'
                }
            >
                <FontAwesomeIcon icon={faArrowLeft} />
                {__('Back to servers')}
            </Link>
            <h1 className={'mb-6 text-3xl font-bold text-neutral-50'}>{__('Create a server')}</h1>
            {noServersLeft && (
                <p className={'glass mb-4 rounded-xl px-4 py-3 text-sm text-amber-200'}>
                    {__('You have reached your server limit. Delete a server or ask an administrator for more.')}
                </p>
            )}
            <form onSubmit={submit} className={'relative flex flex-col gap-4'}>
                <SpinnerOverlay visible={submitting} />
                <Section step={1} title={__('Name')}>
                    <input
                        type={'text'}
                        value={name}
                        maxLength={191}
                        onChange={(e) => setName(e.currentTarget.value)}
                        placeholder={__('My server')}
                        aria-label={__('Server Name')}
                        className={
                            'h-11 w-full rounded-xl border border-neutral-600 bg-neutral-800 px-3 text-sm text-neutral-100 outline-none transition-colors focus:border-neutral-400'
                        }
                    />
                </Section>

                <Section step={2} title={__('Server type')}>
                    {quota.eggs.length === 0 ? (
                        <p className={'text-sm text-neutral-400'}>{__('No server types are available to you yet.')}</p>
                    ) : (
                        <div className={'flex flex-col gap-4'} role={'radiogroup'} aria-label={__('Server type')}>
                            {eggsByNest.map(([nest, eggs]) => (
                                <div key={nest}>
                                    <p
                                        className={
                                            'mb-2 text-xs font-semibold uppercase tracking-wide text-neutral-500'
                                        }
                                    >
                                        {nest}
                                    </p>
                                    <div className={'grid grid-cols-1 gap-2 sm:grid-cols-2 lg:grid-cols-3'}>
                                        {eggs.map((e) => (
                                            <Choice key={e.id} selected={egg === e.id} onSelect={() => setEgg(e.id)}>
                                                <FontAwesomeIcon
                                                    icon={faCube}
                                                    className={'mt-0.5 shrink-0 text-neutral-400'}
                                                />
                                                <span className={'min-w-0'}>
                                                    <span
                                                        className={
                                                            'block truncate text-sm font-medium text-neutral-100'
                                                        }
                                                    >
                                                        {e.name}
                                                    </span>
                                                    {e.description && (
                                                        <span
                                                            className={'mt-0.5 text-xs leading-snug text-neutral-400'}
                                                            style={{
                                                                display: '-webkit-box',
                                                                WebkitLineClamp: 2,
                                                                WebkitBoxOrient: 'vertical',
                                                                overflow: 'hidden',
                                                            }}
                                                        >
                                                            {e.description}
                                                        </span>
                                                    )}
                                                </span>
                                            </Choice>
                                        ))}
                                    </div>
                                </div>
                            ))}
                        </div>
                    )}
                </Section>

                <Section step={3} title={__('Node')}>
                    {quota.nodes.length === 0 ? (
                        <p className={'text-sm text-neutral-400'}>{__('No nodes are available to you yet.')}</p>
                    ) : (
                        <div
                            className={'grid grid-cols-1 gap-2 sm:grid-cols-2 lg:grid-cols-3'}
                            role={'radiogroup'}
                            aria-label={__('Node')}
                        >
                            {quota.nodes.map((n) => {
                                const fits =
                                    !values ||
                                    nodeFits(
                                        n,
                                        Math.min(values.memory || 0, left.memory),
                                        Math.min(values.disk || 0, left.disk)
                                    );

                                return (
                                    <Choice
                                        key={n.id}
                                        selected={node === n.id}
                                        disabled={n.maintenance}
                                        onSelect={() => setNode(n.id)}
                                    >
                                        <FontAwesomeIcon
                                            icon={n.maintenance ? faTools : faServer}
                                            className={'mt-0.5 shrink-0 text-neutral-400'}
                                        />
                                        <span className={'min-w-0'}>
                                            <span className={'block truncate text-sm font-medium text-neutral-100'}>
                                                {n.name}
                                            </span>
                                            <span className={'block truncate text-xs text-neutral-400'}>
                                                {n.location}
                                            </span>
                                            <span
                                                className={classNames(
                                                    'mt-1 block text-xs',
                                                    fits ? 'text-neutral-400' : 'text-amber-300'
                                                )}
                                            >
                                                {n.maintenance
                                                    ? __('Under maintenance')
                                                    : __('Free: {{memory}} memory · {{disk}} disk', {
                                                          memory:
                                                              n.free.memory === null
                                                                  ? __('unlimited')
                                                                  : formatMiB(n.free.memory),
                                                          disk:
                                                              n.free.disk === null
                                                                  ? __('unlimited')
                                                                  : formatMiB(n.free.disk),
                                                      })}
                                            </span>
                                        </span>
                                    </Choice>
                                );
                            })}
                        </div>
                    )}
                </Section>

                <Section step={4} title={__('Resources')}>
                    {values && (
                        <QuotaResourceFields
                            values={values}
                            onChange={setValues}
                            min={min}
                            max={max}
                            disabled={submitting}
                        />
                    )}
                    <p className={'mt-4 text-xs text-neutral-400'}>
                        {__(
                            "You can change these later on the server's Settings page. A port is assigned automatically; extra ports can be added on the Network page."
                        )}
                    </p>
                </Section>

                <div className={'flex flex-wrap items-center justify-end gap-3'}>
                    {!noServersLeft && (!name.trim() || egg === null || node === null) && (
                        <span className={'text-xs text-neutral-400'}>
                            {__('Fill in a name, pick a server type and a node to continue.')}
                        </span>
                    )}
                    <Button type={'submit'} disabled={!ready || submitting}>
                        {__('Create server')}
                    </Button>
                </div>
            </form>
        </PageContentBlock>
    );
};

import React, { useEffect, useState } from 'react';
import { mutate } from 'swr';
import tw from 'twin.macro';
import TitledGreyBox from '@/components/elements/TitledGreyBox';
import SpinnerOverlay from '@/components/elements/SpinnerOverlay';
import { Button } from '@/components/elements/button/index';
import { ServerContext } from '@/state/server';
import useFlash from '@/plugins/useFlash';
import { QuotaResources, RESOURCE_KEYS, updateServerResources } from '@/api/quota';
import { QUOTA_KEY, useQuota } from '@/components/dashboard/QuotaPanel';
import QuotaResourceFields, { resourceErrors } from '@/components/dashboard/QuotaResourceFields';
import { __ } from '@/i18n';

/**
 * Change this server's resources within the owner's quota. Raising anything needs room
 * in the quota; lowering is always possible. Takes effect after a restart.
 */
export default () => {
    const server = ServerContext.useStoreState((state) => state.server.data!);
    const setServer = ServerContext.useStoreActions((actions) => actions.server.setServer);
    const { data: quota } = useQuota();
    const { addFlash, clearFlashes, clearAndAddHttpError } = useFlash();
    const current: QuotaResources = {
        cpu: server.limits.cpu,
        memory: server.limits.memory,
        disk: server.limits.disk,
        databases: server.featureLimits.databases,
        backups: server.featureLimits.backups,
        allocations: server.featureLimits.allocations,
    };
    const [values, setValues] = useState<QuotaResources>(current);
    const [submitting, setSubmitting] = useState(false);

    useEffect(() => {
        setValues(current);
    }, [server.uuid]);

    if (!quota || !quota.enabled) return null;

    // What the other servers leave free, plus what this one holds now. Someone over their
    // quota can keep the current amount but not go higher.
    const max = RESOURCE_KEYS.reduce((acc, key) => {
        const freeForThis = quota.limits[key] - (quota.usage[key] - current[key]);
        return { ...acc, [key]: Math.max(current[key], freeForThis) };
    }, {} as QuotaResources);
    const min: QuotaResources = { ...quota.minimum, databases: 0, backups: 0, allocations: 0 };
    const errors = resourceErrors(values, min, max);
    const changed = RESOURCE_KEYS.some((key) => values[key] !== current[key]);

    const submit = () => {
        if (!changed || Object.keys(errors).length > 0) return;

        clearFlashes('settings');
        setSubmitting(true);
        updateServerResources(server.uuid, values)
            .then((limits) => {
                setServer({
                    ...server,
                    limits: { ...server.limits, cpu: limits.cpu, memory: limits.memory, disk: limits.disk },
                    featureLimits: {
                        databases: limits.databases,
                        backups: limits.backups,
                        allocations: limits.allocations,
                    },
                });
                mutate(QUOTA_KEY);
                addFlash({
                    key: 'settings',
                    type: 'success',
                    message: __(
                        'Resources updated. Restart the server for the new CPU and memory limits to take effect.'
                    ),
                });
            })
            .catch((error) => clearAndAddHttpError({ key: 'settings', error }))
            .then(() => {
                setSubmitting(false);
                window.scrollTo({ top: 0, behavior: 'smooth' });
            });
    };

    return (
        <TitledGreyBox title={__('Resources')} css={tw`relative mb-6 md:mb-10`}>
            <SpinnerOverlay visible={submitting} />
            <p css={tw`text-sm text-neutral-300 mb-4`}>
                {__('Change how much of your quota this server uses. Lowering frees it up for your other servers.')}
            </p>
            <QuotaResourceFields values={values} onChange={setValues} min={min} max={max} disabled={submitting} />
            <div css={tw`mt-6 flex flex-wrap items-center justify-end gap-3`}>
                {changed && (
                    <Button.Text type={'button'} onClick={() => setValues(current)} disabled={submitting}>
                        {__('Reset')}
                    </Button.Text>
                )}
                <Button
                    type={'button'}
                    onClick={submit}
                    disabled={!changed || submitting || Object.keys(errors).length > 0}
                >
                    {__('Save')}
                </Button>
            </div>
        </TitledGreyBox>
    );
};

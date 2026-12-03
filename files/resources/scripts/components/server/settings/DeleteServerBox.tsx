import React, { useState } from 'react';
import { mutate } from 'swr';
import tw from 'twin.macro';
import { useHistory } from 'react-router-dom';
import TitledGreyBox from '@/components/elements/TitledGreyBox';
import { Button } from '@/components/elements/button/index';
import { Dialog } from '@/components/elements/dialog';
import { ServerContext } from '@/state/server';
import { httpErrorToHuman } from '@/api/http';
import { deleteOwnServer } from '@/api/quota';
import { QUOTA_KEY, useQuota } from '@/components/dashboard/QuotaPanel';
import { __ } from '@/i18n';

/**
 * Delete this server for good and give its resources back to the quota. The owner has to
 * type the server's name first.
 */
export default () => {
    const history = useHistory();
    const uuid = ServerContext.useStoreState((state) => state.server.data!.uuid);
    const name = ServerContext.useStoreState((state) => state.server.data!.name);
    const { data: quota } = useQuota();
    const [open, setOpen] = useState(false);
    const [typed, setTyped] = useState('');
    const [error, setError] = useState('');
    const [deleting, setDeleting] = useState(false);

    if (!quota || !quota.enabled) return null;

    const close = () => {
        if (deleting) return;
        setOpen(false);
        setTyped('');
        setError('');
    };

    const confirm = () => {
        if (typed.trim() !== name.trim()) {
            setError(__('Type the server name exactly as shown.'));
            return;
        }

        setDeleting(true);
        setError('');
        deleteOwnServer(uuid, typed)
            .then(() => {
                mutate(QUOTA_KEY);
                history.push('/');
            })
            .catch((e) => {
                setDeleting(false);
                setError(httpErrorToHuman(e));
            });
    };

    return (
        <TitledGreyBox title={__('Delete Server')} css={tw`relative mt-6 md:mt-10`}>
            <Dialog.Confirm
                open={open}
                title={__('Delete this server?')}
                confirm={deleting ? __('Deleting…') : __('Delete server')}
                onClose={close}
                onConfirmed={confirm}
            >
                <p css={tw`text-sm text-neutral-300`}>
                    {__(
                        'All files, databases and backups of this server will be removed permanently. This cannot be undone.'
                    )}
                </p>
                <label css={tw`block mt-4 text-sm text-neutral-300`} htmlFor={'delete-server-name'}>
                    {__('Type {{name}} to confirm.', { name })}
                </label>
                <input
                    id={'delete-server-name'}
                    type={'text'}
                    value={typed}
                    autoComplete={'off'}
                    disabled={deleting}
                    onChange={(e) => setTyped(e.currentTarget.value)}
                    className={
                        'mt-2 h-10 w-full rounded-xl border border-neutral-600 bg-neutral-800 px-3 text-sm text-neutral-100 outline-none focus:border-neutral-400'
                    }
                />
                {error && <p css={tw`mt-2 text-xs text-red-300`}>{error}</p>}
            </Dialog.Confirm>
            <p css={tw`text-sm`}>{__('Permanently delete this server and give its resources back to your quota.')}</p>
            <div css={tw`mt-6 text-right`}>
                <Button.Danger type={'button'} onClick={() => setOpen(true)}>
                    {__('Delete Server')}
                </Button.Danger>
            </div>
        </TitledGreyBox>
    );
};

import { useMemo } from 'react';
import { KeySquare } from 'lucide-react';
import {
    Code,
    ContentBox,
    DeleteAction,
    Dialog,
    Empty,
    EmptyDescription,
    EmptyHeader,
    EmptyMedia,
    EmptyTitle,
    formatDate,
    RowActions,
    Spinner,
    Table,
    type SshKeyItem,
    type SshKeyListModel,
    type TableColumn,
} from '@/sdk';
import type { ViewProps } from '@/sdk/theme';
import { __ } from '@/sdk';
import { around, MARK } from '../shared/around';

function DeleteKeyButton({ item, remove }: { item: SshKeyItem; remove: SshKeyListModel['remove'] }) {
    const [beforeName, afterName] = around(
        __('Removing the {{name}} SSH key will invalidate its usage across the Panel.', { name: MARK })
    );

    return (
        <Dialog.ConfirmTrigger
            title={__('Delete SSH Key')}
            confirm={__('Delete Key')}
            onConfirmed={(_event, close) => remove(item.fingerprint).then(close)}
            trigger={({ onClick }) => (
                <DeleteAction aria-label={__('Delete {{name}}', { name: item.name })} onClick={onClick} />
            )}
        >
            {beforeName}
            <Code>{item.name}</Code>
            {afterName}
        </Dialog.ConfirmTrigger>
    );
}

const sshKeyColumns = (remove: SshKeyListModel['remove']): TableColumn<SshKeyItem>[] => [
    {
        id: 'name',
        label: __('Name'),
        sortValue: (key) => key.name,
        cell: (key) => (
            <div className='min-w-40'>
                <p className='truncate font-medium'>{key.name}</p>
                <p className='mt-0.5 truncate font-mono text-xs text-muted-foreground md:hidden'>
                    SHA256:{key.fingerprint}
                </p>
            </div>
        ),
    },
    {
        id: 'fingerprint',
        label: __('Fingerprint'),
        sortValue: (key) => key.fingerprint,
        cell: (key) => <code className='font-mono text-xs text-muted-foreground'>SHA256:{key.fingerprint}</code>,
        headerClassName: 'hidden md:table-cell',
        cellClassName: 'hidden md:table-cell',
    },
    {
        id: 'created_at',
        label: __('Added'),
        sortValue: (key) => key.createdAt,
        cell: (key) => (
            <time dateTime={key.createdAt} className='whitespace-nowrap text-xs text-muted-foreground'>
                {formatDate(key.createdAt, __('MMM D, YYYY HH:mm'))}
            </time>
        ),
        headerClassName: 'hidden lg:table-cell w-40',
        cellClassName: 'hidden lg:table-cell w-40',
    },
    {
        id: 'actions',
        label: <span className='sr-only'>{__('Actions')}</span>,
        cell: (key) => (
            <RowActions>
                <DeleteKeyButton item={key} remove={remove} />
            </RowActions>
        ),
        headerClassName: 'w-14 text-right',
        cellClassName: 'w-14 text-right',
    },
];

export default function SshKeyList({ model, className }: ViewProps<'account.sshKeys.list'>) {
    const { remove } = model;
    const columns = useMemo(() => sshKeyColumns(remove), [remove]);

    return (
        <ContentBox title={__('SSH Keys')} className={className}>
            {model.loading ? (
                <Spinner size='large' centered />
            ) : (
                <Table
                    rows={model.keys}
                    columns={columns}
                    keyOf={(key) => key.fingerprint}
                    emptyState={
                        <Empty size='compact'>
                            <EmptyHeader>
                                <EmptyMedia variant='icon'>
                                    <KeySquare />
                                </EmptyMedia>
                                <EmptyTitle>{__('No SSH keys')}</EmptyTitle>
                                <EmptyDescription>
                                    {__('Add a public key to sign in to SFTP without a password.')}
                                </EmptyDescription>
                            </EmptyHeader>
                        </Empty>
                    }
                />
            )}
        </ContentBox>
    );
}

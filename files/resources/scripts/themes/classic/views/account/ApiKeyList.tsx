import { useMemo, useState } from 'react';
import { KeyRound } from 'lucide-react';
import {
    ApiKeyScopeAction,
    ApiKeyScopeSummary,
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
    SpinnerOverlay,
    Table,
    type ApiKeyItem,
    type TableColumn,
} from '@/sdk';
import type { ViewProps } from '@/sdk/theme';
import { __ } from '@/sdk';
import { around, MARK } from '../shared/around';

const apiKeyColumns = (onDelete: (identifier: string) => void): TableColumn<ApiKeyItem>[] => [
    {
        id: 'description',
        label: __('Description'),
        sortValue: (key) => key.description,
        cell: (key) => (
            <div className='min-w-40'>
                <p className='truncate font-medium'>{key.description}</p>
                <p className='mt-0.5 truncate font-mono text-xs text-muted-foreground md:hidden'>{key.identifier}</p>
            </div>
        ),
    },
    {
        id: 'identifier',
        label: __('Identifier'),
        sortValue: (key) => key.identifier,
        cell: (key) => <code className='font-mono text-xs text-muted-foreground'>{key.identifier}</code>,
        headerClassName: 'hidden md:table-cell',
        cellClassName: 'hidden md:table-cell',
    },
    {
        id: 'scope',
        label: __('May do'),
        cell: (key) => <ApiKeyScopeSummary identifier={key.identifier} />,
        headerClassName: 'hidden sm:table-cell',
        cellClassName: 'hidden sm:table-cell',
    },
    {
        id: 'last_used_at',
        label: __('Last used'),
        sortValue: (key) => key.lastUsedAt,
        cell: (key) => (
            <span className='whitespace-nowrap text-xs text-muted-foreground'>
                {key.lastUsedAt ? formatDate(key.lastUsedAt, __('MMM D, YYYY HH:mm')) : __('Never')}
            </span>
        ),
        headerClassName: 'hidden lg:table-cell w-40',
        cellClassName: 'hidden lg:table-cell w-40',
    },
    {
        id: 'actions',
        label: <span className='sr-only'>{__('Actions')}</span>,
        cell: (key) => (
            <RowActions>
                <ApiKeyScopeAction identifier={key.identifier} name={key.description} />
                <DeleteAction
                    aria-label={__('Delete {{name}} API key', { name: key.description })}
                    onClick={() => onDelete(key.identifier)}
                />
            </RowActions>
        ),
        headerClassName: 'w-24 text-right',
        cellClassName: 'w-24 text-right',
    },
];

export default function ApiKeyList({ model, className }: ViewProps<'account.apiKeys.list'>) {
    const [deleteIdentifier, setDeleteIdentifier] = useState('');
    const columns = useMemo(() => apiKeyColumns(setDeleteIdentifier), []);
    const [beforeKey, afterKey] = around(__('All requests using the {{key}} key will be invalidated.', { key: MARK }));

    return (
        <ContentBox title={__('API Keys')} className={className}>
            <SpinnerOverlay visible={model.deleting} />
            <Dialog.Confirm
                title={__('Delete API Key')}
                confirm={__('Delete Key')}
                open={!!deleteIdentifier}
                pending={model.deleting}
                onClose={() => setDeleteIdentifier('')}
                onConfirmed={() => void model.remove(deleteIdentifier).then(() => setDeleteIdentifier(''))}
            >
                {beforeKey}
                <Code>{deleteIdentifier}</Code>
                {afterKey}
            </Dialog.Confirm>
            {model.loading ? (
                <Spinner size='large' centered />
            ) : (
                <Table
                    rows={model.keys}
                    columns={columns}
                    keyOf={(key) => key.identifier}
                    emptyState={
                        <Empty size='compact'>
                            <EmptyHeader>
                                <EmptyMedia variant='icon'>
                                    <KeyRound />
                                </EmptyMedia>
                                <EmptyTitle>{__('No API keys')}</EmptyTitle>
                                <EmptyDescription>
                                    {__('Create a key to use the client API from your own scripts and tools.')}
                                </EmptyDescription>
                            </EmptyHeader>
                        </Empty>
                    }
                />
            )}
        </ContentBox>
    );
}

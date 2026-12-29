import { ArrowLeft, Database } from 'lucide-react';
import {
    __,
    DatabaseExplorer,
    DatabasesBackLink,
    Empty,
    EmptyDescription,
    EmptyHeader,
    EmptyMedia,
    EmptyTitle,
    ServerContentBlock,
    Spinner,
} from '@/sdk';
import type { ViewProps } from '@/sdk/theme';

export default function DatabaseExplorerPage({ model, className }: ViewProps<'page.server.databases.explorer'>) {
    const { database } = model;

    return (
        <ServerContentBlock title={database ? database.name : __('Databases')} className={className}>
            <div className='mb-4 flex min-w-0 flex-wrap items-center gap-x-3 gap-y-1'>
                <DatabasesBackLink>
                    <ArrowLeft aria-hidden className='size-4' />
                    {__('Databases')}
                </DatabasesBackLink>
                {database && (
                    <h1 className='min-w-0 truncate font-mono text-lg font-semibold text-foreground sm:text-xl'>
                        {database.name}
                    </h1>
                )}
                {database && <span className='text-xs text-muted-foreground'>{database.endpoint}</span>}
            </div>
            {model.loading && <Spinner centered size='large' />}
            {!model.loading && !database && (
                <Empty>
                    <EmptyHeader>
                        <EmptyMedia variant='icon'>
                            <Database />
                        </EmptyMedia>
                        <EmptyTitle>{__('Database not found')}</EmptyTitle>
                        <EmptyDescription>
                            {__('It may have been deleted. Go back to the list and pick another one.')}
                        </EmptyDescription>
                    </EmptyHeader>
                </Empty>
            )}
            {database && <DatabaseExplorer key={database.id} databaseId={database.id} name={database.name} />}
        </ServerContentBlock>
    );
}

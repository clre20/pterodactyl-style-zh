import { cn, ListRow, ServerEggIcon } from '@/sdk';
import { Slot, type ViewProps } from '@/sdk/theme';

export default function ServerCardIdentity({ model, server, className }: ViewProps<'dashboard.serverCard.identity'>) {
    return (
        <div className={cn('flex items-center col-span-12 sm:col-span-5 lg:col-span-6', className)}>
            <ListRow.Icon className='mr-4'>
                <ServerEggIcon server={server.attributes} />
            </ListRow.Icon>
            <div>
                <ListRow.Title>{model.name}</ListRow.Title>
                {!!model.description && <ListRow.Description>{model.description}</ListRow.Description>}
            </div>
            <Slot name='dashboard.serverRow.name.after' data={server} />
        </div>
    );
}

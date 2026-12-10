import { cn, ListRow, ServerEggIcon, StatusPill, __, type StatusPillPreset, type StatusPillProps } from '@/sdk';
import { Slot, type ServerCardState, type ServerUnavailableReason, type ViewProps } from '@/sdk/theme';

/** Why the server shows no usage, as a pill: a preset where one fits, else a tone and label. */
const unavailablePills = {
    suspended: { status: 'suspended' },
    'connection-error': { tone: 'danger', label: __('Connection Error') },
    maintenance: { status: 'maintenance', label: __('Under Maintenance') },
    transferring: { status: 'transferring' },
    installing: { status: 'installing' },
    'restoring-backup': { tone: 'warning', label: __('Restoring Backup') },
    unavailable: { tone: 'neutral', label: __('Unavailable') },
} satisfies Record<ServerUnavailableReason, StatusPillProps & { status?: StatusPillPreset }>;

function StatePill({ state }: { state: ServerCardState }) {
    if (state.kind === 'loading') {
        return null;
    }

    const pill: StatusPillProps = state.kind === 'ready' ? { status: state.power } : unavailablePills[state.reason];

    return <StatusPill {...pill} className='shrink-0' />;
}

/** Stacked, the row's pin and trend buttons sit to the right of this line; `pr-16` keeps clear of them. */
export default function ServerCardIdentity({ model, server, className }: ViewProps<'dashboard.serverCard.identity'>) {
    return (
        <div className={cn('flex min-w-0 items-center gap-3 pr-16 @3xl:flex-1 @3xl:gap-4 @3xl:pr-0', className)}>
            <ServerEggIcon
                server={server.attributes}
                tile
                className='size-10 rounded-lg text-lg ring-1 ring-current/25 @3xl:size-12 @3xl:text-xl'
            />
            <div className='min-w-0'>
                <div className='flex min-w-0 flex-wrap items-center gap-x-2 gap-y-1'>
                    <ListRow.Title className='min-w-0 truncate text-base leading-6 font-semibold'>
                        {model.name}
                    </ListRow.Title>
                    <StatePill state={model.state} />
                </div>
                {!!model.description && (
                    <ListRow.Description className='line-clamp-1'>{model.description}</ListRow.Description>
                )}
            </div>
            <Slot name='dashboard.serverRow.name.after' data={server} />
        </div>
    );
}

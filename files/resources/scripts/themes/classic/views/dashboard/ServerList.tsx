import { CircleCheck, CircleStop, Server as ServerIcon } from 'lucide-react';
import {
    cn,
    Empty,
    EmptyContent,
    EmptyDescription,
    EmptyHeader,
    EmptyMedia,
    EmptyTitle,
    ListRow,
    NewLinkButton,
    PageHeading,
    Pagination,
    ServerListTools,
    SkeletonList,
    StatTile,
    Switch,
    type ServerRowTools,
    useChangeFlash,
} from '@/sdk';
import { Slot, View, type ServerListItem, type ServerListModel, type UiTone, type ViewProps } from '@/sdk/theme';
import { __ } from '@/sdk';

/** Running is good, starting and stopping are on their way, and anything else is down. */
function status({ state }: ServerListItem): UiTone {
    if (state.kind !== 'ready' || state.power === 'offline') {
        return 'danger';
    }

    return state.power === 'running' ? 'success' : 'warning';
}

/**
 * A server as one row card: the card lays itself out by the row's width, in one line on a wide
 * row and stacked in a grid cell or on a phone. The pin and trend buttons sit at the row's edge.
 */
function ServerRow({ item, tools }: { item: ServerListItem; tools: ServerRowTools }) {
    const { server } = item;
    const tone = status(item);
    // A row that just came up or went down flashes once (assets/motion-state.css).
    const flash = useChangeFlash(tone);

    return (
        <ListRow
            destination={{ to: '/server/$id', params: { id: item.identifier } }}
            aria-label={item.name}
            // The state as an attribute only (assets/glass.css sweeps a starting row's edge): the pill
            // beside the name already shows it, so the row draws no status dot of its own.
            data-status={tone}
            data-changed-from={flash.from}
            className={cn('flex-col items-stretch gap-3 px-4 py-3.5', tools.view === 'card' && 'h-full')}
        >
            <Slot name='dashboard.serverRow.before' data={server} />
            <div className='@container relative flex w-full min-w-0 items-center gap-2'>
                <div className='min-w-0 flex-1'>
                    <View name='dashboard.serverCard' server={server} />
                </div>
                {/* Beside the identity's top line when stacked, so the metrics keep the full width. */}
                <div className='absolute -top-1 -right-1.5 flex items-center gap-0.5 @3xl:static @3xl:-mr-1.5 @3xl:shrink-0'>
                    {tools.actions}
                </div>
            </div>
            {tools.trend}
            <Slot name='dashboard.serverRow.metrics.after' data={server} />
            <Slot name='dashboard.serverRow.after' data={server} />
        </ListRow>
    );
}

/** Running, stopped and all servers, above the list. */
function Totals({ totals }: { totals: ServerListModel['totals'] }) {
    return (
        <div data-motion='stagger' className='mb-6 grid grid-cols-3 gap-2 sm:gap-4'>
            <StatTile
                label={__('Running')}
                value={totals.runningOnPage}
                icon={CircleCheck}
                tone='success'
                className='max-sm:px-3 max-sm:py-3'
            />
            <StatTile
                label={__('Stopped')}
                value={totals.offlineOnPage}
                icon={CircleStop}
                tone='danger'
                className='max-sm:px-3 max-sm:py-3'
            />
            <StatTile
                label={__('Total')}
                value={totals.servers}
                icon={ServerIcon}
                tone='primary'
                className='max-sm:px-3 max-sm:py-3'
            />
        </div>
    );
}

function NoServers({ model }: { model: ServerListModel }) {
    const others = model.scope === 'others';

    return (
        <Empty className='border bg-card'>
            <EmptyHeader>
                <EmptyMedia variant='icon'>
                    <ServerIcon />
                </EmptyMedia>
                <EmptyTitle>{others ? __('No other servers') : __('No servers yet')}</EmptyTitle>
                <EmptyDescription>
                    {others
                        ? __('There are no servers owned by other users.')
                        : __('Servers you own or are invited to will appear here.')}
                </EmptyDescription>
            </EmptyHeader>
            {model.canCreateServers && (
                <EmptyContent>
                    <NewLinkButton to='/panel/servers/new'>{__('New server')}</NewLinkButton>
                </EmptyContent>
            )}
        </Empty>
    );
}

export default function ServerList({ model, className }: ViewProps<'dashboard.serverList'>) {
    const others = model.scope === 'others';
    const { pagination } = model;

    return (
        <div className={className}>
            <PageHeading
                title={__('Welcome back, {{name}}', { name: model.username })}
                className='mb-5'
                actions={
                    model.canViewOthers && (
                        <Switch
                            checked={others}
                            onChange={() => model.actions.setScope(others ? 'mine' : 'others')}
                            label={others ? __("Showing others' servers") : __('Showing your servers')}
                            controlPosition='end'
                            className='gap-2'
                        />
                    )
                }
            />
            <Slot name='dashboard.before' />
            {pagination && <Totals totals={model.totals} />}
            {pagination ? (
                <Pagination
                    data={{
                        data: [...model.servers],
                        meta: {
                            pagination: {
                                total: pagination.total,
                                count: pagination.count,
                                per_page: pagination.perPage,
                                current_page: pagination.currentPage,
                                total_pages: pagination.totalPages,
                            },
                        },
                    }}
                    onPageSelect={model.actions.setPage}
                >
                    {({ items }) =>
                        items.length > 0 ? (
                            <ServerListTools
                                items={items}
                                renderRow={(item, tools) => <ServerRow item={item} tools={tools} />}
                            />
                        ) : (
                            <NoServers model={model} />
                        )
                    }
                </Pagination>
            ) : (
                <SkeletonList rows={4} variant='card' />
            )}
            <Slot name='dashboard.after' />
        </div>
    );
}

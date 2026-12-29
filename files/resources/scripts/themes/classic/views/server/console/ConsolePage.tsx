import { Copy } from 'lucide-react';
import {
    __,
    Alert,
    ConsoleQuickCommandsCard,
    CopyOnClick,
    ServerContentBlock,
    ServerEggIcon,
    StatusPill,
    useChangeFlash,
    type StatusPillPreset,
} from '@/sdk';
import { Slot, View, type ServerConsoleModel, type ViewProps } from '@/sdk/theme';

const notices = {
    maintenance: __('The node of this server is currently under maintenance and all actions are unavailable.'),
    installing: __('This server is currently running its installation process and most actions are unavailable.'),
    transferring: __('This server is currently being transferred to another node and all actions are unavailable.'),
} satisfies Record<NonNullable<ServerConsoleModel['notice']>, string>;

/** A notice outranks the power state, which means little while the server cannot act. */
function pillStatus({ notice, state }: ServerConsoleModel): StatusPillPreset | null {
    return notice ?? state;
}

/** The address players or clients connect to, copied with a click. */
function AddressChip({ address }: { address: string }) {
    return (
        <CopyOnClick text={address}>
            <button
                type='button'
                title={__('Copy address')}
                className='group inline-flex max-w-full items-center gap-2 rounded-lg border border-border bg-card/70 py-1.5 pr-1.5 pl-3 font-mono text-sm text-foreground transition-colors hover:border-primary/50'
            >
                <span className='truncate'>{address}</span>
                <span className='inline-flex shrink-0 items-center gap-1 rounded-sm bg-muted px-1.5 py-0.5 font-sans text-xs text-muted-foreground transition-colors group-hover:bg-primary/20 group-hover:text-foreground'>
                    <Copy aria-hidden className='size-3.5' />
                    {__('Copy')}
                </span>
            </button>
        </CopyOnClick>
    );
}

/**
 * The terminal fills the left; the power buttons and the live usage sit in a column on its right,
 * with the quick commands in a card of their own below them. On narrow screens the power buttons
 * and usage come first, then the terminal, then the quick commands. On wide screens the terminal
 * stretches to the column's height.
 */
export default function ConsolePage({ model, active, className }: ViewProps<'page.server.console'>) {
    const status = pillStatus(model);
    // Coming up or going down flashes the header once (assets/motion-state.css).
    const flash = useChangeFlash(model.state);

    return (
        <ServerContentBlock title={active ? __('Console') : undefined} className={className}>
            {model.notice && (
                <Alert type='warning' className='mb-4'>
                    {notices[model.notice]}
                </Alert>
            )}
            <Slot name='server.console.before' data={model.server} />
            <div
                data-ui='console-header'
                data-state={model.state ?? undefined}
                data-changed-from={flash.from ?? undefined}
                className='relative isolate mb-4 flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between sm:gap-6'
            >
                <div className='min-w-0'>
                    <div className='flex min-w-0 flex-wrap items-center gap-x-3 gap-y-1'>
                        <ServerEggIcon server={model.server.attributes} tile className='h-9 w-9 shrink-0 text-lg' />
                        <h1 className='min-w-0 truncate font-header text-2xl font-semibold leading-relaxed text-foreground sm:text-3xl'>
                            {model.name}
                        </h1>
                        {status && <StatusPill status={status} />}
                    </div>
                    {model.description && (
                        <p className='mt-1 line-clamp-2 text-sm text-muted-foreground'>{model.description}</p>
                    )}
                </div>
                {model.address && <AddressChip address={model.address} />}
            </div>
            <div className='mb-4 grid grid-cols-1 gap-3 sm:gap-4 lg:grid-cols-[minmax(0,1fr)_20rem] lg:grid-rows-[auto_1fr]'>
                <div className='flex h-[min(30rem,70dvh)] min-w-0 sm:h-[36rem] lg:row-span-2 lg:h-auto lg:min-h-[44rem]'>
                    <View name='server.terminal' />
                </div>
                <aside className='order-first flex min-w-0 flex-col gap-3 lg:order-none'>
                    <View name='server.power' />
                    <View name='server.stats' />
                </aside>
                <ConsoleQuickCommandsCard className='min-w-0 self-start' />
            </div>
            <Slot name='server.console.after' data={model.server} />
            {model.features.map((name) => (
                <View key={name} name={name} />
            ))}
        </ServerContentBlock>
    );
}

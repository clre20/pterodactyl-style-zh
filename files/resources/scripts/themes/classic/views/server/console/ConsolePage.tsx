import { __, Alert, ServerContentBlock, ServerEggIcon, StatusPill, useChangeFlash, type StatusPillPreset } from '@/sdk';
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
                <View name='server.power' className='w-full shrink-0 sm:w-auto' />
            </div>
            <View name='server.stats' className='mb-4' />
            <div className='mb-4 flex h-[28rem] sm:h-[34rem]'>
                <View name='server.terminal' />
            </div>
            <View name='server.graphs' />
            <Slot name='server.console.after' data={model.server} />
            {model.features.map((name) => (
                <View key={name} name={name} />
            ))}
        </ServerContentBlock>
    );
}

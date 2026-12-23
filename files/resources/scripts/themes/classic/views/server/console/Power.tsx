import { __, Button, cn, Dialog } from '@/sdk';
import { Slot, type ViewProps } from '@/sdk/theme';

/** Start, restart and stop side by side in a card at the top of the console's side column. */
export default function Power({ model, className }: ViewProps<'server.power'>) {
    const { permissions, enabled, actions } = model;

    return (
        <div className={className} data-power-state={model.state ?? 'unknown'}>
            <Slot name='server.console.power.before' data={model.server} />
            {(permissions.start || permissions.stop || permissions.restart) && (
                <div
                    className={cn(
                        'grid auto-cols-fr grid-flow-col gap-2 rounded-xl border border-border bg-card p-2 shadow-lg'
                    )}
                >
                    {permissions.start && (
                        <Button className='whitespace-nowrap' disabled={!enabled.start} onClick={actions.start}>
                            {__('Start')}
                        </Button>
                    )}
                    {permissions.restart && (
                        <Button.Text
                            className='whitespace-nowrap'
                            disabled={!enabled.restart}
                            onClick={actions.restart}
                        >
                            {__('Restart')}
                        </Button.Text>
                    )}
                    {permissions.stop &&
                        (model.killable ? (
                            <Dialog.ConfirmTrigger
                                key='killable'
                                hideCloseIcon
                                title={__('Forcibly Stop Process')}
                                confirm={__('Continue')}
                                trigger={({ onClick }) => (
                                    <Button.Danger
                                        className='w-full whitespace-nowrap'
                                        disabled={!enabled.kill}
                                        onClick={onClick}
                                    >
                                        {__('Kill')}
                                    </Button.Danger>
                                )}
                                onConfirmed={(_event, close) => {
                                    close();
                                    actions.kill();
                                }}
                            >
                                {__('Forcibly stopping a server can lead to data corruption.')}
                            </Dialog.ConfirmTrigger>
                        ) : (
                            <Button.Danger
                                key='stoppable'
                                className='whitespace-nowrap'
                                disabled={!enabled.stop}
                                onClick={actions.stop}
                            >
                                {__('Stop')}
                            </Button.Danger>
                        ))}
                </div>
            )}
            <Slot name='server.console.power.after' data={model.server} />
        </div>
    );
}

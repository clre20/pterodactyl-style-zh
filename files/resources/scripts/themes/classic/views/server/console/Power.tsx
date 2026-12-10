import { __, Button, Dialog } from '@/sdk';
import { Slot, type ViewProps } from '@/sdk/theme';

export default function Power({ model, className }: ViewProps<'server.power'>) {
    const { permissions, enabled, actions } = model;

    return (
        <div className={className} data-power-state={model.state ?? 'unknown'}>
            <Slot name='server.console.power.before' data={model.server} />
            {(permissions.start || permissions.stop || permissions.restart) && (
                <div className='flex sm:justify-end space-x-2'>
                    {permissions.start && (
                        <Button className='flex-1 whitespace-nowrap' disabled={!enabled.start} onClick={actions.start}>
                            {__('Start')}
                        </Button>
                    )}
                    {permissions.restart && (
                        <Button.Text
                            className='flex-1 whitespace-nowrap'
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
                                        className='flex-1 whitespace-nowrap'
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
                                className='flex-1 whitespace-nowrap'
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

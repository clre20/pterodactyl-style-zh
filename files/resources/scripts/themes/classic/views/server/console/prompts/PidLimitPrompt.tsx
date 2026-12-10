import { __, Dialog } from '@/sdk';
import type { ViewProps } from '@/sdk/theme';
import { Close, LimitIcon } from './parts';

export default function PidLimitPrompt({ model }: ViewProps<'server.feature.pidLimit'>) {
    return (
        <Dialog
            open={model.open}
            title={model.admin ? __('Memory or process limit reached') : __('Possible resource limit reached')}
            onClose={model.close}
        >
            <LimitIcon />
            {model.admin ? (
                <>
                    <p className='mt-4'>{__('This server has reached the maximum process or memory limit.')}</p>
                    <p className='mt-4'>
                        {__('Increasing')} <code className='font-mono bg-muted'>container_pid_limit</code>{' '}
                        {__('in the wings configuration,')} <code className='font-mono bg-muted'>config.yml</code>
                        {__(', might help resolve this issue.')}
                    </p>
                    <p className='mt-4'>
                        <b>{__('Note: Wings must be restarted for the configuration file changes to take effect')}</b>
                    </p>
                </>
            ) : (
                <>
                    <p className='mt-4'>
                        {__(
                            'This server is attempting to use more resources than allocated. Please contact the administrator and give them the error below.'
                        )}
                    </p>
                    <p className='mt-4'>
                        <code className='font-mono bg-muted'>
                            pthread_create failed, Possibly out of memory or process/resource limits reached
                        </code>
                    </p>
                </>
            )}
            <Close onClick={model.close} />
        </Dialog>
    );
}

import { __, Button, Dialog, SpinnerOverlay } from '@/sdk';
import type { ViewProps } from '@/sdk/theme';
import { cancelClass } from './parts';

export default function EulaPrompt({ model }: ViewProps<'server.feature.eula'>) {
    return (
        <Dialog
            open={model.open}
            title={__('Accept Minecraft® EULA')}
            onClose={model.close}
            preventExternalClose={model.pending}
            hideCloseIcon={model.pending}
        >
            <SpinnerOverlay visible={model.pending} />
            <p className='text-foreground'>
                {__('By pressing "I Accept" below you are indicating your agreement to the')}&nbsp;
                <a
                    target='_blank'
                    className='text-accent underline transition-colors duration-150 hover:text-accent/80'
                    rel='noreferrer noopener'
                    href='https://www.minecraft.net/eula'
                >
                    {__('Minecraft® EULA')}
                </a>
                {__('.')}
            </p>
            <div className='mt-8 sm:flex items-center justify-end'>
                <Button isSecondary onClick={model.close} className={cancelClass}>
                    {__('Cancel')}
                </Button>
                <Button
                    onClick={() => void model.accept().catch(() => {})}
                    className='mt-4 sm:mt-0 sm:ml-4 w-full sm:w-auto'
                >
                    {__('I Accept')}
                </Button>
            </div>
        </Dialog>
    );
}

import { __, Button, Dialog, InputSpinner, Select, SpinnerOverlay } from '@/sdk';
import type { ViewProps } from '@/sdk/theme';

export default function JavaVersionPrompt({ model }: ViewProps<'server.feature.javaVersion'>) {
    return (
        <Dialog
            open={model.open}
            title={__('Unsupported Java version')}
            onClose={model.close}
            preventExternalClose={model.pending}
            hideCloseIcon={model.pending}
        >
            <SpinnerOverlay visible={model.pending} />
            <p className='mt-4'>
                {__('This server is currently running an unsupported version of Java and cannot be started.')}
                {model.canChangeImage && (
                    <>
                        &nbsp;
                        {__('Please select a supported version from the list below to continue starting the server.')}
                    </>
                )}
            </p>
            {model.canChangeImage && (
                <div className='mt-4'>
                    <InputSpinner visible={model.loading}>
                        <Select
                            disabled={!model.images}
                            value={model.selected}
                            onChange={(value) => model.select(String(value))}
                            options={(model.images ?? []).map(({ label, value }) => ({ value, label }))}
                        />
                    </InputSpinner>
                </div>
            )}
            <div className='mt-8 flex flex-col sm:flex-row justify-end sm:space-x-4 space-y-4 sm:space-y-0'>
                <Button isSecondary onClick={model.close} className='w-full sm:w-auto'>
                    {__('Cancel')}
                </Button>
                {model.canChangeImage && (
                    <Button onClick={() => void model.update().catch(() => {})} className='w-full sm:w-auto'>
                        {__('Update Docker Image')}
                    </Button>
                )}
            </div>
        </Dialog>
    );
}

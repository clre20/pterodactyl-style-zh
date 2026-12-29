import { Button, ContentBox, CopyOnClick, Dialog, Form, SpinnerOverlay, __ } from '@/sdk';
import type { ViewProps } from '@/sdk/theme';
import { TextAreaField, TextField } from '../shared/fields';

function CreatedKeyDialog({ apiKey, onClose }: { apiKey: string | null; onClose: () => void }) {
    return (
        <Dialog open={apiKey !== null} onClose={onClose} preventExternalClose title={__('Your API key')}>
            <p className='text-sm mb-6'>
                {__(
                    'The API key you have requested is shown below. Please store this in a safe location, it will not be shown again.'
                )}
            </p>
            <pre className='overflow-x-scroll text-sm bg-muted rounded-sm py-2 px-4 font-mono'>
                <CopyOnClick text={apiKey ?? ''}>
                    <code className='font-mono'>{apiKey}</code>
                </CopyOnClick>
            </pre>
            <div className='flex justify-end mt-6'>
                <Button type='button' onClick={onClose}>
                    {__('Close')}
                </Button>
            </div>
        </Dialog>
    );
}

export default function ApiKeyCreate({ model, className }: ViewProps<'account.apiKeys.create'>) {
    return (
        <ContentBox title={__('Create API Key')} className={className}>
            <CreatedKeyDialog apiKey={model.createdKey} onClose={model.dismissCreatedKey} />
            <Form form={{ handleSubmit: model.submit }}>
                <SpinnerOverlay visible={model.submitting} />
                <div className='mb-6'>
                    <TextField
                        field={model.fields.description}
                        label={__('Description')}
                        description={__('A description of this API key.')}
                    />
                </div>
                <TextAreaField
                    field={model.fields.allowedIps}
                    label={__('Allowed IPs')}
                    rows={6}
                    description={__(
                        'Leave blank to allow any IP address to use this API key, otherwise provide each IP address on a new line.'
                    )}
                />
                <p className='mt-4 text-xs leading-relaxed text-muted-foreground'>
                    {__(
                        'After creating it, use the limits button in the list to keep the key to some servers or permissions.'
                    )}
                </p>
                <div className='flex justify-end mt-6'>
                    <Button type='submit' disabled={!model.canSubmit} isLoading={model.submitting}>
                        {__('Create')}
                    </Button>
                </div>
            </Form>
        </ContentBox>
    );
}

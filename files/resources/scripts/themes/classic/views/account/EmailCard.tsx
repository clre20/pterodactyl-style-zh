import { Button, ContentBox, Form, SpinnerOverlay, __ } from '@/sdk';
import type { ViewProps } from '@/sdk/theme';
import { TextField } from '../shared/fields';

export default function EmailCard({ model, className }: ViewProps<'account.email'>) {
    return (
        <ContentBox className={className} title={__('Update Email Address')}>
            <SpinnerOverlay size='large' visible={model.submitting} />
            <Form form={{ handleSubmit: model.submit }} className='m-0'>
                <TextField field={model.fields.email} id='current_email' label={__('Email')} />
                <div className='mt-6'>
                    <TextField field={model.fields.password} id='confirm_password' label={__('Confirm Password')} />
                </div>
                <div className='mt-6'>
                    <Button type='submit' disabled={!model.canSubmit} isLoading={model.submitting}>
                        {__('Update Email')}
                    </Button>
                </div>
            </Form>
        </ContentBox>
    );
}

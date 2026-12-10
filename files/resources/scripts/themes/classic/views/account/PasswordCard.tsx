import { Button, ContentBox, Form, SpinnerOverlay, __ } from '@/sdk';
import type { ViewProps } from '@/sdk/theme';
import { PasswordField, TextField } from '../shared/fields';

export default function PasswordCard({ model, className }: ViewProps<'account.password'>) {
    const { fields } = model;

    return (
        <ContentBox className={className} title={__('Update Password')}>
            <SpinnerOverlay size='large' visible={model.submitting} />
            <Form form={{ handleSubmit: model.submit }} className='m-0'>
                <TextField field={fields.current} id='current_password' label={__('Current Password')} />
                <div className='mt-6'>
                    <PasswordField
                        field={fields.password}
                        id='new_password'
                        label={__('New Password')}
                        onGenerate={fields.confirmPassword.setValue}
                        description={__(
                            'Your new password should be at least 8 characters in length and unique to this website.'
                        )}
                    />
                </div>
                <div className='mt-6'>
                    <TextField
                        field={fields.confirmPassword}
                        id='confirm_new_password'
                        label={__('Confirm New Password')}
                    />
                </div>
                <div className='mt-6'>
                    <Button type='submit' disabled={!model.canSubmit} isLoading={model.submitting}>
                        {__('Update Password')}
                    </Button>
                </div>
            </Form>
        </ContentBox>
    );
}

import { Button, PanelLink, __ } from '@/sdk';
import type { ViewProps } from '@/sdk/theme';
import { TextField } from '../shared/fields';
import AuthCard, { authButtonClass, authLinkClass } from './AuthCard';

export default function ForgotPasswordPage({ model, className }: ViewProps<'page.auth.password'>) {
    const { Captcha } = model;

    return (
        <AuthCard title={__('Request Password Reset')} submit={model.submit} className={className}>
            <TextField
                field={model.fields.email}
                light
                label={__('Email')}
                description={__('Enter your account email address to receive instructions on resetting your password.')}
            />
            <div className='mt-6'>
                <Button
                    type='submit'
                    size='xlarge'
                    className={authButtonClass}
                    disabled={!model.canSubmit}
                    isLoading={model.submitting}
                >
                    {__('Send Email')}
                </Button>
            </div>
            {Captcha && <Captcha />}
            <div className='mt-6 text-center'>
                <PanelLink destination={model.login} className={authLinkClass}>
                    {__('Return to Login')}
                </PanelLink>
            </div>
        </AuthCard>
    );
}

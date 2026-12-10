import { Button, Input, PanelLink, __ } from '@/sdk';
import type { ViewProps } from '@/sdk/theme';
import { TextField } from '../shared/fields';
import AuthCard, { authLinkClass } from './AuthCard';

export default function ResetPasswordPage({ model, className }: ViewProps<'page.auth.passwordReset'>) {
    const { fields, Captcha } = model;

    return (
        <AuthCard title={__('Reset Password')} submit={model.submit} className={className}>
            <div>
                <label htmlFor='password-reset-email'>{__('Email')}</label>
                <Input id='password-reset-email' value={model.email} $isLight disabled />
            </div>
            <div className='mt-6'>
                <TextField
                    field={fields.password}
                    light
                    label={__('New Password')}
                    description={__('Passwords must be at least 8 characters in length.')}
                />
            </div>
            <div className='mt-6'>
                <TextField field={fields.passwordConfirmation} light label={__('Confirm New Password')} />
            </div>
            <div className='mt-6'>
                <Button type='submit' size='xlarge' disabled={!model.canSubmit} isLoading={model.submitting}>
                    {__('Reset Password')}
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

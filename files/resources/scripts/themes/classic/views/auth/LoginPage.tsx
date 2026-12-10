import { Button, PanelLink, __ } from '@/sdk';
import { Slot, type ViewProps } from '@/sdk/theme';
import { TextField } from '../shared/fields';
import AuthCard, { authButtonClass, authLinkClass } from './AuthCard';

export default function LoginPage({ model, className }: ViewProps<'page.auth.login'>) {
    const { fields, Captcha } = model;

    return (
        <AuthCard title={__('Login to Continue')} submit={model.submit} className={className}>
            <TextField field={fields.username} light label={__('Username or Email')} />
            <div className='mt-6'>
                <TextField field={fields.password} light label={__('Password')} />
            </div>
            <div className='mt-6'>
                <Button
                    type='submit'
                    size='xlarge'
                    className={authButtonClass}
                    disabled={!model.canSubmit}
                    isLoading={model.submitting}
                >
                    {__('Login')}
                </Button>
            </div>
            <Slot name='auth.login.form.after' data={model.route} />
            {Captcha && <Captcha />}
            <div className='mt-6 text-center'>
                <PanelLink destination={model.forgotPassword} className={authLinkClass}>
                    {__('Forgot password?')}
                </PanelLink>
            </div>
        </AuthCard>
    );
}

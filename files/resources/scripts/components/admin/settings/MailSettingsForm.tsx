import { useAppForm, Form } from '@/components/form';
import type { AdminSettings } from '@/api/admin/settings/queries';
import { type MailSettingsValues } from '@/api/admin/settings/queries';
import {
    testAdminMailInput,
    updateAdminMailSettingsInput,
    useSendTestAdminMail,
    useUpdateAdminMailSettings,
} from '@/api/admin/settings/queries';
import { type NumberInputValue, requiredNumber, submittedNumber } from '@/components/admin/numberInput';
import TitledGreyBox from '@/components/elements/TitledGreyBox';
import Button from '@/components/elements/Button';
import { __ } from '@/i18n';

type MailSubmitAction = 'save' | 'test';

interface MailSettingsFormValues extends Omit<MailSettingsValues, 'port'> {
    port: NumberInputValue;
}

const mailEncryptionValue = (
    encryption: AdminSettings['mail']['mail:mailers:smtp:encryption']
): MailSettingsValues['encryption'] => (encryption === 'tls' || encryption === 'ssl' ? encryption : '');

const mailSettingsFormValues = (settings: AdminSettings): MailSettingsFormValues => ({
    host: settings.mail['mail:mailers:smtp:host'],
    port: settings.mail['mail:mailers:smtp:port'],
    encryption: mailEncryptionValue(settings.mail['mail:mailers:smtp:encryption']),
    username: settings.mail['mail:mailers:smtp:username'] || '',
    password: '',
    fromAddress: settings.mail['mail:from:address'],
    fromName: settings.mail['mail:from:name'] || '',
});

export default function MailSettingsForm({ settings }: { settings: AdminSettings }) {
    const disabled = settings.mail['mail:default'] !== 'smtp';
    const readOnly = settings.meta.load_environment_only;
    const updateMailSettings = useUpdateAdminMailSettings();
    const updateMailSettingsForTest = useUpdateAdminMailSettings({ successNotification: false });
    const sendTestMail = useSendTestAdminMail();

    const form = useAppForm({
        onSubmitMeta: 'save' as MailSubmitAction,
        defaultValues: mailSettingsFormValues(settings),
        onSubmit: async ({ value, meta }) => {
            if (readOnly) {
                return;
            }

            const input = updateAdminMailSettingsInput({ ...value, port: submittedNumber(value.port) });

            try {
                if (meta === 'test') {
                    await updateMailSettingsForTest.mutateAsync(input);
                    form.reset({ ...value, password: '' });
                    await sendTestMail.mutateAsync(testAdminMailInput());

                    return;
                }

                await updateMailSettings.mutateAsync(input);
                form.reset({ ...value, password: '' });
            } catch {
                // Error toast is handled by the mutation.
            }
        },
    });

    const sendTestEmail = () => void form.handleSubmit('test');

    if (disabled) {
        return (
            <TitledGreyBox title={__('Mail Configuration')}>
                <div className='rounded-sm border border-border bg-popover px-4 py-3 text-sm text-foreground'>
                    {__('This interface is limited to instances using SMTP as the mail driver. Use')}{' '}
                    <code>php artisan p:environment:mail</code> {__('to update mail settings, or set')}{' '}
                    <code>MAIL_DRIVER=smtp</code> {__('in the environment file.')}
                </div>
            </TitledGreyBox>
        );
    }

    return (
        <Form form={form}>
            <TitledGreyBox title={__('Mail Configuration')}>
                <div className='grid grid-cols-2 gap-4'>
                    <form.AppField name='host'>
                        {(field) => (
                            <field.TextField type='text' id='mail_host' label={__('SMTP Host')} disabled={readOnly} />
                        )}
                    </form.AppField>
                    <form.AppField
                        name='port'
                        validators={{ onChange: requiredNumber(__('An SMTP port must be provided.')) }}
                    >
                        {(field) => <field.NumberField id='mail_port' label={__('SMTP Port')} disabled={readOnly} />}
                    </form.AppField>
                </div>
                <div className='mt-6'>
                    <form.AppField name='encryption'>
                        {(field) => (
                            <field.SelectField
                                id='mail_encryption'
                                label={__('Encryption')}
                                options={[
                                    { value: '', label: __('None') },
                                    { value: 'tls', label: __('Transport Layer Security (TLS)') },
                                    { value: 'ssl', label: __('Secure Sockets Layer (SSL)') },
                                ]}
                                disabled={readOnly}
                            />
                        )}
                    </form.AppField>
                </div>
                <div className='mt-6'>
                    <form.AppField name='username'>
                        {(field) => (
                            <field.TextField
                                type='text'
                                id='mail_username'
                                label={__('Username')}
                                disabled={readOnly}
                            />
                        )}
                    </form.AppField>
                </div>
                <div className='mt-6'>
                    <form.AppField name='password'>
                        {(field) => (
                            <field.TextField
                                type='password'
                                id='mail_password'
                                label={__('Password')}
                                description={__(
                                    'Leave blank to keep the existing password. Enter !e to clear the password.'
                                )}
                                disabled={readOnly}
                            />
                        )}
                    </form.AppField>
                </div>
                <div className='mt-6 grid grid-cols-2 gap-4'>
                    <form.AppField name='fromAddress'>
                        {(field) => (
                            <field.TextField
                                type='text'
                                id='mail_from_address'
                                label={__('From Address')}
                                disabled={readOnly}
                            />
                        )}
                    </form.AppField>
                    <form.AppField name='fromName'>
                        {(field) => (
                            <field.TextField
                                type='text'
                                id='mail_from_name'
                                label={__('From Name')}
                                disabled={readOnly}
                            />
                        )}
                    </form.AppField>
                </div>
                <div className='mt-6 flex flex-wrap justify-end'>
                    <form.Subscribe
                        selector={(state) => ({ canSubmit: state.canSubmit, isSubmitting: state.isSubmitting })}
                    >
                        {({ canSubmit, isSubmitting }) => (
                            <Button
                                type='button'
                                isSecondary
                                className='w-full sm:w-auto sm:mr-2'
                                disabled={readOnly || !canSubmit}
                                isLoading={isSubmitting}
                                onClick={sendTestEmail}
                            >
                                {__('Send Test Email')}
                            </Button>
                        )}
                    </form.Subscribe>
                    <form.AppForm>
                        <form.SubmitButton disabled={readOnly}>{__('Save Changes')}</form.SubmitButton>
                    </form.AppForm>
                </div>
            </TitledGreyBox>
        </Form>
    );
}

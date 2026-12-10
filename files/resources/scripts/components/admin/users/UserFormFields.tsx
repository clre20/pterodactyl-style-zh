import type { UserValues } from '@/api/admin/users/queries';
import type { AppForm } from '@/components/form';
import type { SelectOption } from '@/components/ui/Select';
import TitledGreyBox from '@/components/elements/TitledGreyBox';
import {
    validateFirstName,
    validateLastName,
    validateUserEmail,
    validateUsername,
    validateUserPassword,
} from '@/components/admin/users/userForm';
import { __ } from '@/i18n';

interface Props {
    form: AppForm<UserValues>;
    languageOptions: SelectOption[];
    languagesLoading: boolean;
}

const AccountFields = ({ form }: Pick<Props, 'form'>) => (
    <div className='space-y-6'>
        <form.AppField name='email' validators={{ onChange: validateUserEmail }}>
            {(field) => (
                <field.TextField
                    type='email'
                    id='email'
                    label={__('Email Address')}
                    description={__('The email address this user will sign in and receive notifications with.')}
                />
            )}
        </form.AppField>
        <form.AppField name='username' validators={{ onChange: validateUsername }}>
            {(field) => (
                <field.TextField
                    type='text'
                    id='username'
                    label={__('Username')}
                    description={__('A unique username used to identify this account.')}
                />
            )}
        </form.AppField>
        <div className='grid grid-cols-1 sm:grid-cols-2 gap-6'>
            <form.AppField name='nameFirst' validators={{ onChange: validateFirstName }}>
                {(field) => <field.TextField type='text' id='name_first' label={__('First Name')} />}
            </form.AppField>
            <form.AppField name='nameLast' validators={{ onChange: validateLastName }}>
                {(field) => <field.TextField type='text' id='name_last' label={__('Last Name')} />}
            </form.AppField>
        </div>
    </div>
);

const AuthenticationFields = ({ form, languageOptions, languagesLoading }: Props) => (
    <div className='space-y-6'>
        <form.AppField name='password' validators={{ onChange: validateUserPassword }}>
            {(field) => (
                <field.PasswordField
                    id='password'
                    label={__('Password')}
                    description={__('Leave blank to email this user a setup link to choose their own.')}
                    autoComplete='new-password'
                />
            )}
        </form.AppField>
        <form.AppField
            name='language'
            validators={{
                onChange: ({ value }) => (value.length >= 1 ? undefined : __('A language must be provided.')),
            }}
        >
            {(field) => (
                <field.SelectField
                    id='language'
                    label={__('Language')}
                    options={languageOptions}
                    disabled={languagesLoading}
                    placeholder={__('Select a language')}
                    description={__('The default language for this account.')}
                />
            )}
        </form.AppField>
    </div>
);

const AccessFields = ({ form }: Pick<Props, 'form'>) => (
    <form.AppField name='rootAdmin'>
        {(field) => (
            <field.SwitchField
                label={__('Administrator')}
                description={__('Grant this account full administrative access to the Panel.')}
            />
        )}
    </form.AppField>
);

export default function UserFormFields({ form, languageOptions, languagesLoading }: Props) {
    return (
        <div className='space-y-6'>
            <TitledGreyBox title={__('Account Details')}>
                <AccountFields form={form} />
            </TitledGreyBox>
            <TitledGreyBox title={__('Authentication')}>
                <AuthenticationFields
                    form={form}
                    languageOptions={languageOptions}
                    languagesLoading={languagesLoading}
                />
            </TitledGreyBox>
            <TitledGreyBox title={__('Access', { context: 'admin' })}>
                <AccessFields form={form} />
            </TitledGreyBox>
        </div>
    );
}

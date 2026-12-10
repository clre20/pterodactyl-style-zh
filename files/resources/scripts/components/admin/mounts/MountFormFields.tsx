import type { AppForm } from '@/components/form';
import type { MountValues } from '@/api/admin/mounts/queries';
import TitledGreyBox from '@/components/elements/TitledGreyBox';
import { validateMountName } from '@/components/admin/mounts/mountForm';
import { __ } from '@/i18n';

interface Props {
    form: AppForm<MountValues>;
}

const DetailsFields = ({ form }: Props) => (
    <div className='space-y-6'>
        <form.AppField
            name='name'
            validators={{
                onChange: ({ value }) => validateMountName(value),
            }}
        >
            {(field) => (
                <field.TextField
                    type='text'
                    id='name'
                    label={__('Name')}
                    description={__('A unique name used to identify this mount.')}
                />
            )}
        </form.AppField>
        <form.AppField
            name='description'
            validators={{
                onChange: ({ value }) =>
                    value.length <= 191
                        ? undefined
                        : __('A description must not exceed {{max}} characters.', { max: 191 }),
            }}
        >
            {(field) => (
                <field.TextField
                    type='text'
                    id='description'
                    label={__('Description')}
                    description={__('A longer description for this mount.')}
                />
            )}
        </form.AppField>
    </div>
);

const PathFields = ({ form }: Props) => (
    <div className='grid grid-cols-1 lg:grid-cols-2 gap-6'>
        <form.AppField
            name='source'
            validators={{
                onChange: ({ value }) => (value.length >= 1 ? undefined : __('A source path must be provided.')),
            }}
        >
            {(field) => (
                <field.TextField
                    type='text'
                    id='source'
                    label={__('Source')}
                    description={__('The path on the host system to mount into the container.')}
                />
            )}
        </form.AppField>
        <form.AppField
            name='target'
            validators={{
                onChange: ({ value }) => (value.length >= 1 ? undefined : __('A target path must be provided.')),
            }}
        >
            {(field) => (
                <field.TextField
                    type='text'
                    id='target'
                    label={__('Target')}
                    description={__('The path inside the container where the source will be mounted.')}
                />
            )}
        </form.AppField>
    </div>
);

const AccessFields = ({ form }: Props) => (
    <div className='space-y-6'>
        <form.AppField name='readOnly'>
            {(field) => (
                <field.SwitchField
                    label={__('Read Only')}
                    description={__('Mount this volume as read only inside the container.')}
                />
            )}
        </form.AppField>
        <form.AppField name='userMountable'>
            {(field) => (
                <field.SwitchField
                    label={__('User Mountable')}
                    description={__('Allow this mount to be added to servers by users.')}
                />
            )}
        </form.AppField>
    </div>
);

export default function MountFormFields({ form }: Props) {
    return (
        <div className='space-y-6'>
            <TitledGreyBox title={__('Mount Details')}>
                <DetailsFields form={form} />
            </TitledGreyBox>
            <TitledGreyBox title={__('Paths')}>
                <PathFields form={form} />
            </TitledGreyBox>
            <TitledGreyBox title={__('Access')}>
                <AccessFields form={form} />
            </TitledGreyBox>
        </div>
    );
}

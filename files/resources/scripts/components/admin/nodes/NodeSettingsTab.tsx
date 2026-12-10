import { useAppForm, Form } from '@/components/form';
import { type AdminNode, updateAdminNodeInput, useUpdateAdminNode } from '@/api/admin/nodes/queries';
import { useAllAdminLocations } from '@/api/admin/locations/queries';
import {
    type NodeFormValues,
    nodeFormValues,
    nodeNumberValidators,
    nodeValuesFromForm,
    validateNodeName,
} from '@/components/admin/nodes/nodeForm';
import { useNodeDetail } from '@/components/admin/nodes/useNodeDetail';
import ExtensionFormFields from '@/components/admin/extensions/ExtensionFormFields';
import { initialExtensionValues, useExtensionPayload } from '@/extensions/forms';
import TitledGreyBox from '@/components/elements/TitledGreyBox';
import { __ } from '@/i18n';

interface Values extends NodeFormValues {
    resetSecret: boolean;
}

const nodeToValues = (node: AdminNode): Values => ({ ...nodeFormValues(node), resetSecret: false });

const NodeSettingsForm = () => {
    const { node } = useNodeDetail();
    const updateNode = useUpdateAdminNode();

    const { data: locations = [] } = useAllAdminLocations();

    const { withExtensionPayload } = useExtensionPayload('admin.node');
    const form = useAppForm({
        defaultValues: nodeToValues(node),
        onSubmit: async ({ value }) => {
            const { resetSecret, ...values } = value;

            try {
                await updateNode.mutateAsync(
                    updateAdminNodeInput(
                        node.attributes.id,
                        nodeValuesFromForm(withExtensionPayload(values, node)),
                        resetSecret
                    )
                );
                form.setFieldValue('resetSecret', false);
                form.setFieldValue('extensions', initialExtensionValues());
            } catch {
                // Error toast is handled by the mutation.
            }
        },
    });

    return (
        <Form form={form}>
            <div className='grid grid-cols-1 lg:grid-cols-2 gap-6'>
                <TitledGreyBox title={__('Settings')}>
                    <form.AppField
                        name='name'
                        validators={{
                            onChange: ({ value }) => validateNodeName(value),
                        }}
                    >
                        {(field) => (
                            <field.TextField
                                type='text'
                                id='name'
                                label={__('Node Name')}
                                description={__('A short identifier used to distinguish this node from others.')}
                            />
                        )}
                    </form.AppField>
                    <div className='mt-6'>
                        <form.AppField name='description'>
                            {(field) => <field.TextField type='text' id='description' label={__('Description')} />}
                        </form.AppField>
                    </div>
                    <div className='mt-6'>
                        <form.AppField
                            name='locationId'
                            validators={{
                                onChange: ({ value }) => (value >= 1 ? undefined : __('A location must be selected.')),
                            }}
                        >
                            {(field) => (
                                <field.SelectField
                                    id='location_id'
                                    label={__('Location')}
                                    options={locations.map((location) => ({
                                        value: location.attributes.id,
                                        label: location.attributes.long
                                            ? `${location.attributes.long} (${location.attributes.short})`
                                            : location.attributes.short,
                                    }))}
                                />
                            )}
                        </form.AppField>
                    </div>
                    <div className='mt-6'>
                        <form.AppField
                            name='fqdn'
                            validators={{
                                onChange: ({ value }) =>
                                    value.length >= 1 ? undefined : __('An FQDN must be provided.'),
                            }}
                        >
                            {(field) => (
                                <field.TextField
                                    type='text'
                                    id='fqdn'
                                    label={__('FQDN')}
                                    description={__('The domain name or IP address that points to this node.')}
                                />
                            )}
                        </form.AppField>
                    </div>
                    <div className='mt-6'>
                        <form.AppField name='scheme'>
                            {(field) => (
                                <field.SelectField
                                    id='scheme'
                                    label={__('Communicate Over SSL')}
                                    options={[
                                        { value: 'https', label: __('Use SSL Connection (https)') },
                                        { value: 'http', label: __('Use HTTP Connection (http)') },
                                    ]}
                                />
                            )}
                        </form.AppField>
                    </div>
                    <div className='mt-6'>
                        <form.AppField name='public'>
                            {(field) => (
                                <field.SwitchField
                                    label={__('Allow Automatic Allocation')}
                                    description={__('Public nodes are available for automatic server deployment.')}
                                />
                            )}
                        </form.AppField>
                    </div>
                    <div className='mt-6'>
                        <form.AppField name='behindProxy'>
                            {(field) => (
                                <field.SwitchField
                                    label={__('Behind Proxy')}
                                    description={__('Enable if this node sits behind a proxy such as Cloudflare.')}
                                />
                            )}
                        </form.AppField>
                    </div>
                    <div className='mt-6'>
                        <form.AppField name='maintenanceMode'>
                            {(field) => (
                                <field.SwitchField
                                    label={__('Maintenance Mode')}
                                    description={__('Servers on a node in maintenance mode cannot be accessed.')}
                                />
                            )}
                        </form.AppField>
                    </div>
                </TitledGreyBox>
                <div className='space-y-6'>
                    <TitledGreyBox title={__('Allocation Limits')}>
                        <div className='grid grid-cols-2 gap-4'>
                            <form.AppField name='memory' validators={nodeNumberValidators.memory}>
                                {(field) => <field.NumberField id='memory' label={__('Total Memory (MiB)')} min={1} />}
                            </form.AppField>
                            <form.AppField
                                name='memoryOverallocate'
                                validators={nodeNumberValidators.memoryOverallocate}
                            >
                                {(field) => (
                                    <field.NumberField
                                        id='memory_overallocate'
                                        label={__('Overallocate (%)')}
                                        min={-1}
                                    />
                                )}
                            </form.AppField>
                            <form.AppField name='disk' validators={nodeNumberValidators.disk}>
                                {(field) => <field.NumberField id='disk' label={__('Disk Space (MiB)')} min={1} />}
                            </form.AppField>
                            <form.AppField name='diskOverallocate' validators={nodeNumberValidators.diskOverallocate}>
                                {(field) => (
                                    <field.NumberField id='disk_overallocate' label={__('Overallocate (%)')} min={-1} />
                                )}
                            </form.AppField>
                        </div>
                    </TitledGreyBox>
                    <TitledGreyBox title={__('General Configuration')}>
                        <form.AppField name='uploadSize' validators={nodeNumberValidators.uploadSize}>
                            {(field) => (
                                <field.NumberField
                                    id='upload_size'
                                    label={__('Maximum Web Upload Filesize (MiB)')}
                                    min={1}
                                />
                            )}
                        </form.AppField>
                        <div className='mt-6 grid grid-cols-2 gap-4'>
                            <form.AppField name='daemonListen' validators={nodeNumberValidators.daemonListen}>
                                {(field) => (
                                    <field.NumberField
                                        id='daemon_listen'
                                        label={__('Daemon Port')}
                                        min={1}
                                        max={65535}
                                    />
                                )}
                            </form.AppField>
                            <form.AppField name='daemonSftp' validators={nodeNumberValidators.daemonSftp}>
                                {(field) => (
                                    <field.NumberField
                                        id='daemon_sftp'
                                        label={__('Daemon SFTP Port')}
                                        min={1}
                                        max={65535}
                                    />
                                )}
                            </form.AppField>
                        </div>
                        <div className='mt-6'>
                            <form.AppField name='daemonBase'>
                                {(field) => (
                                    <field.TextField type='text' id='daemon_base' label={__('Daemon Base Path')} />
                                )}
                            </form.AppField>
                        </div>
                    </TitledGreyBox>
                </div>
            </div>
            <form.AppField name='extensions'>
                {() => (
                    <ExtensionFormFields
                        form='admin.node'
                        mode='edit'
                        resource={node}
                        error={updateNode.error}
                        boxed
                        className='mt-6'
                    />
                )}
            </form.AppField>
            <TitledGreyBox title={__('Save Settings')} className='mt-6'>
                <form.AppField name='resetSecret'>
                    {(field) => (
                        <field.SwitchField
                            label={__('Reset Daemon Master Key')}
                            description={__(
                                'Resetting the daemon master key voids any request using the old key. This key is used for all sensitive daemon operations including server creation and deletion.'
                            )}
                        />
                    )}
                </form.AppField>
                <div className='mt-6 text-right'>
                    <form.AppForm>
                        <form.SubmitButton>{__('Save Changes')}</form.SubmitButton>
                    </form.AppForm>
                </div>
            </TitledGreyBox>
        </Form>
    );
};

export default function NodeSettingsTab() {
    const { node } = useNodeDetail();

    return <NodeSettingsForm key={node.attributes.id} />;
}

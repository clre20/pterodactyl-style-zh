import { useStore } from '@tanstack/react-form';
import { useAppForm, Form } from '@/components/form';
import { createAdminEggVariableInput, useCreateAdminEggVariable } from '@/api/admin/eggs/queries';
import {
    eggVariableBodyFromFormValues,
    validateEnvVariable,
    validateVariableName,
} from '@/components/admin/eggs/helpers';
import { Dialog } from '@/components/elements/dialog';
import SpinnerOverlay from '@/components/elements/SpinnerOverlay';
import Button from '@/components/elements/Button';
import { NewButton } from '@/components/elements/NewButton';
import { __ } from '@/i18n';

interface Props {
    eggId: number;
}

type CreateEggVariableDialogProps = Props & {
    open: boolean;
    onClose: () => void;
};

const initialValues = {
    name: '',
    description: '',
    envVariable: '',
    defaultValue: '',
    userViewable: true,
    userEditable: true,
    rules: 'required|string|max:20',
};

function CreateEggVariableDialog({ eggId, open, onClose }: CreateEggVariableDialogProps) {
    const createEggVariable = useCreateAdminEggVariable();

    const form = useAppForm({
        defaultValues: initialValues,
        onSubmit: async ({ value }) => {
            try {
                await createEggVariable.mutateAsync(
                    createAdminEggVariableInput(eggId, eggVariableBodyFromFormValues(value))
                );
                onClose();
            } catch {
                // Error toast is handled by the mutation.
            }
        },
    });

    const isSubmitting = useStore(form.store, (state) => state.isSubmitting);

    return (
        <Dialog
            open={open}
            title={__('Create new egg variable')}
            preventExternalClose={isSubmitting}
            hideCloseIcon={isSubmitting}
            onClose={onClose}
        >
            <SpinnerOverlay visible={isSubmitting} />
            <Form form={form} className='m-0'>
                <form.AppField
                    name='name'
                    validators={{
                        onChange: ({ value }) => validateVariableName(value),
                    }}
                >
                    {(field) => <field.TextField type='text' id='create_name' label={__('Name')} />}
                </form.AppField>
                <div className='mt-6'>
                    <form.AppField name='description'>
                        {(field) => <field.TextAreaField id='create_description' label={__('Description')} rows={3} />}
                    </form.AppField>
                </div>
                <div className='grid grid-cols-1 md:grid-cols-2 gap-4 mt-6'>
                    <form.AppField
                        name='envVariable'
                        validators={{
                            onChange: ({ value }) => validateEnvVariable(value),
                        }}
                    >
                        {(field) => <field.TextField type='text' id='create_env' label={__('Environment Variable')} />}
                    </form.AppField>
                    <form.AppField name='defaultValue'>
                        {(field) => <field.TextField type='text' id='create_default' label={__('Default Value')} />}
                    </form.AppField>
                </div>
                <div className='grid grid-cols-1 md:grid-cols-2 gap-4 mt-6'>
                    <form.AppField name='userViewable'>
                        {(field) => <field.SwitchField label={__('Users Can View')} />}
                    </form.AppField>
                    <form.AppField name='userEditable'>
                        {(field) => <field.SwitchField label={__('Users Can Edit')} />}
                    </form.AppField>
                </div>
                <div className='mt-6'>
                    <form.AppField
                        name='rules'
                        validators={{
                            onChange: ({ value }) =>
                                value.length >= 1 ? undefined : __('Validation rules must be provided.'),
                        }}
                    >
                        {(field) => (
                            <field.TextField
                                type='text'
                                id='create_rules'
                                label={__('Input Rules')}
                                description={__('Standard Laravel validation rules used to validate this variable.')}
                            />
                        )}
                    </form.AppField>
                </div>
                <div className='flex flex-wrap justify-end mt-6'>
                    <Button type='button' isSecondary className='w-full sm:w-auto sm:mr-2' onClick={onClose}>
                        {__('Cancel')}
                    </Button>
                    <form.AppForm>
                        <form.SubmitButton className='w-full mt-4 sm:w-auto sm:mt-0'>
                            {__('Create Variable')}
                        </form.SubmitButton>
                    </form.AppForm>
                </div>
            </Form>
        </Dialog>
    );
}

export default function CreateEggVariableButton(props: Props) {
    return (
        <Dialog.Trigger trigger={({ onClick }) => <NewButton onClick={onClick}>{__('New variable')}</NewButton>}>
            {({ open, onClose }) => <CreateEggVariableDialog {...props} open={open} onClose={onClose} />}
        </Dialog.Trigger>
    );
}

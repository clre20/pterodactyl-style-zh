import { Dialog } from '@/components/elements/dialog';
import { NewButton } from '@/components/elements/NewButton';
import TagFormDialog from '@/components/admin/tags/TagFormDialog';
import { __ } from '@/i18n';

export default function CreateTagButton() {
    return (
        <Dialog.Trigger trigger={({ onClick }) => <NewButton onClick={onClick}>{__('New tag')}</NewButton>}>
            {({ open, onClose }) => <TagFormDialog open={open} onClose={onClose} />}
        </Dialog.Trigger>
    );
}

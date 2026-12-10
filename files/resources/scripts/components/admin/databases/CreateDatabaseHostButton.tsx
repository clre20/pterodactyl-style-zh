import { NewLinkButton } from '@/components/elements/NewButton';
import { __ } from '@/i18n';

export default function CreateDatabaseHostButton() {
    return <NewLinkButton to='/panel/databases/new'>{__('New database host')}</NewLinkButton>;
}

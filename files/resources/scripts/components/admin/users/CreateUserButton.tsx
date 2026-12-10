import { NewLinkButton } from '@/components/elements/NewButton';
import { __ } from '@/i18n';

export default function CreateUserButton() {
    return <NewLinkButton to='/panel/users/new'>{__('New user', { context: 'admin' })}</NewLinkButton>;
}

import { NewLinkButton } from '@/components/elements/NewButton';
import { __ } from '@/i18n';

export default function CreateMountButton() {
    return <NewLinkButton to='/panel/mounts/new'>{__('New mount')}</NewLinkButton>;
}

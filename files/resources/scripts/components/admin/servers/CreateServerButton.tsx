import { NewLinkButton } from '@/components/elements/NewButton';
import { __ } from '@/i18n';

export default function CreateServerButton() {
    return <NewLinkButton to='/panel/servers/new'>{__('New server')}</NewLinkButton>;
}

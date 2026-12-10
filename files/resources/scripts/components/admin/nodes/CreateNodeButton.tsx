import { NewLinkButton } from '@/components/elements/NewButton';
import { __ } from '@/i18n';

export default function CreateNodeButton() {
    return <NewLinkButton to='/panel/nodes/new'>{__('New node')}</NewLinkButton>;
}

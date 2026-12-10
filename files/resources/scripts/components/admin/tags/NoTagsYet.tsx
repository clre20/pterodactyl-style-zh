import { Link } from '@tanstack/react-router';
import { Tags } from 'lucide-react';
import { Empty, EmptyDescription, EmptyHeader, EmptyMedia, EmptyTitle } from '@/components/ui/empty';
import { __ } from '@/i18n';

export default function NoTagsYet() {
    return (
        <Empty size='compact'>
            <EmptyHeader>
                <EmptyMedia variant='icon'>
                    <Tags />
                </EmptyMedia>
                <EmptyTitle>{__('No tags yet')}</EmptyTitle>
                <EmptyDescription>
                    {__('Type a name below to create one, or manage tags on the')}{' '}
                    <Link to='/panel/tags'>{__('Tags page')}</Link>
                    {__('.')}
                </EmptyDescription>
            </EmptyHeader>
        </Empty>
    );
}

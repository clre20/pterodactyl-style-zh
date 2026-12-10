import type * as React from 'react';
import { X, type LucideIcon } from 'lucide-react';
import { NewButton } from '@/components/elements/NewButton';
import { __ } from '@/i18n';
import { Empty, EmptyContent, EmptyDescription, EmptyHeader, EmptyMedia, EmptyTitle } from '@/components/ui/empty';

interface Props {
    icon: LucideIcon;
    /** Plural, lower-case resource name, e.g. "servers". */
    noun: string;
    filter?: string;
    onClearFilter: () => void;
    description: React.ReactNode;
    action?: React.ReactNode;
}

/** Empty state for a searchable admin list: "No servers yet", or "No matching servers" with a way back. */
export default function AdminListEmpty({
    icon: ResourceIcon,
    noun,
    filter,
    onClearFilter,
    description,
    action,
}: Props) {
    const content = filter ? (
        <NewButton isSecondary icon={X} onClick={onClearFilter}>
            {__('Clear search')}
        </NewButton>
    ) : (
        action
    );

    return (
        <Empty size='compact'>
            <EmptyHeader>
                <EmptyMedia variant='icon'>
                    <ResourceIcon />
                </EmptyMedia>
                <EmptyTitle>
                    {filter ? __('No matching {{noun}}', { noun }) : __('No {{noun}} yet', { noun })}
                </EmptyTitle>
                <EmptyDescription>
                    {filter ? (
                        <>
                            {__('No {{noun}} match', { noun })}{' '}
                            <span className='font-medium text-foreground'>{filter}</span>
                            {__('.')}
                        </>
                    ) : (
                        description
                    )}
                </EmptyDescription>
            </EmptyHeader>
            {content && <EmptyContent>{content}</EmptyContent>}
        </Empty>
    );
}

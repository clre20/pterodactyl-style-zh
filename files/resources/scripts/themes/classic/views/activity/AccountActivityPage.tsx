import { PageContentBlock, __ } from '@/sdk';
import { View, type ViewProps } from '@/sdk/theme';

export default function AccountActivityPage({ className }: ViewProps<'page.account.activity'>) {
    return (
        <PageContentBlock title={__('Account Activity Log')} className={className}>
            <View name='activity.log' scope='account' />
        </PageContentBlock>
    );
}

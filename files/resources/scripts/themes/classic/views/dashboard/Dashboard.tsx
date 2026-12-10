import { PageContentBlock, QuotaPanel, __ } from '@/sdk';
import { View, type ViewProps } from '@/sdk/theme';
import PageStatus from '../shared/PageStatus';

export default function Dashboard({ model, className }: ViewProps<'page.dashboard'>) {
    return (
        <PageStatus model={model} className={className}>
            <PageContentBlock title={__('Dashboard')} className={className}>
                {/* The list opens with the greeting and totals; the quota for new servers follows it. */}
                <View name='dashboard.serverList' />
                <QuotaPanel model={model.quota} className='mt-6' />
            </PageContentBlock>
        </PageStatus>
    );
}

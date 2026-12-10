import { PageContentBlock, QuotaPanel, __ } from '@/sdk';
import { View, type ViewProps } from '@/sdk/theme';
import PageStatus from '../shared/PageStatus';

export default function Dashboard({ model, className }: ViewProps<'page.dashboard'>) {
    return (
        <PageStatus model={model} className={className}>
            <PageContentBlock title={__('Dashboard')} className={className}>
                <QuotaPanel model={model.quota} className='mb-6' />
                <View name='dashboard.serverList' />
            </PageContentBlock>
        </PageStatus>
    );
}

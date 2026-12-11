import { __, ServerContentBlock } from '@/sdk';
import { View, type ViewProps } from '@/sdk/theme';
import PageStatus from '../../shared/PageStatus';

export default function DatabasesPage({ model, className }: ViewProps<'page.server.databases'>) {
    return (
        <PageStatus model={model} className={className}>
            <ServerContentBlock title={__('Databases')} className={className}>
                <h1 className='sr-only'>{__('Databases')}</h1>
                <View name='server.databases' />
            </ServerContentBlock>
        </PageStatus>
    );
}

import { __, ServerContentBlock } from '@/sdk';
import { View, type ViewProps } from '@/sdk/theme';
import PageStatus from '../../shared/PageStatus';

export default function BackupsPage({ model, className }: ViewProps<'page.server.backups'>) {
    return (
        <PageStatus model={model} className={className}>
            <ServerContentBlock title={__('Backups')} className={className}>
                <h1 className='sr-only'>{__('Backups')}</h1>
                <View name='server.backups' />
            </ServerContentBlock>
        </PageStatus>
    );
}

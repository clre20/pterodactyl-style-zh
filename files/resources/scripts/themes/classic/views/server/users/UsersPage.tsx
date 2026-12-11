import { __, ServerContentBlock } from '@/sdk';
import { View, type ViewProps } from '@/sdk/theme';
import PageStatus from '../../shared/PageStatus';

export default function UsersPage({ model, className }: ViewProps<'page.server.users'>) {
    return (
        <PageStatus model={model} className={className}>
            <ServerContentBlock title={__('Users')} className={className}>
                <h1 className='sr-only'>{__('Users')}</h1>
                <View name='server.subusers' />
            </ServerContentBlock>
        </PageStatus>
    );
}

import { __, CustomStartupCard, ServerContentBlock } from '@/sdk';
import { Slot, View, type ViewProps } from '@/sdk/theme';
import PageStatus from '../../shared/PageStatus';

export default function StartupPage({ model, className }: ViewProps<'page.server.startup'>) {
    return (
        <PageStatus model={model} className={className}>
            <ServerContentBlock title={__('Startup Settings')} className={className}>
                <h1 className='sr-only'>{__('Startup Settings')}</h1>
                {model.slot && <Slot name='server.startup.form' data={model.slot} />}
                <div className='lg:flex lg:items-start'>
                    <View name='server.startup.command' className='min-w-0 lg:flex-1' />
                    <View name='server.startup.image' className='mt-8 lg:mt-0 lg:ml-10 lg:w-1/3 lg:flex-none' />
                </div>
                <CustomStartupCard />
                <View name='server.startup.variables' />
            </ServerContentBlock>
        </PageStatus>
    );
}

import { __, ServerContentBlock, ServerQuotaCards, SwitchEggCard } from '@/sdk';
import { View, type ViewProps } from '@/sdk/theme';

export default function SettingsPage({ model, className }: ViewProps<'page.server.settings'>) {
    return (
        <ServerContentBlock title={__('Settings')} className={className}>
            <h1 className='sr-only'>{__('Settings')}</h1>
            <div className='md:flex'>
                <div className='w-full md:flex-1 md:mr-10'>
                    <View name='server.sftp' className='mb-6 md:mb-10' />
                    <View name='server.debug' className='mb-6 md:mb-10' />
                    <ServerQuotaCards model={model.quota} className='mb-6 md:mb-10' />
                </div>
                <div className='w-full mt-6 md:flex-1 md:mt-0'>
                    <View name='server.rename' className='mb-6 md:mb-10' />
                    <View name='server.reinstall' />
                </div>
            </div>
            <SwitchEggCard className='mt-6 md:mt-10' />
        </ServerContentBlock>
    );
}

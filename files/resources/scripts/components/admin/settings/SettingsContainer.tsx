import { useLocation, useNavigate, useSearch } from '@tanstack/react-router';
import { useAdminSettings } from '@/api/admin/settings/queries';
import AdminContentBlock from '@/components/admin/AdminContentBlock';
import Spinner from '@/components/elements/Spinner';
import AdvancedSettingsForm from '@/components/admin/settings/AdvancedSettingsForm';
import AppearanceSettingsForm from '@/components/admin/settings/AppearanceSettingsForm';
import GeneralSettingsForm from '@/components/admin/settings/GeneralSettingsForm';
import LogoSettingsCard from '@/components/admin/settings/LogoSettingsCard';
import MailSettingsForm from '@/components/admin/settings/MailSettingsForm';
import QuotaSettingsForm from '@/components/admin/settings/QuotaSettingsForm';
import IntegrationsCard from '@/components/glass/admin/IntegrationsCard';
import SettingsTabButton from '@/components/admin/settings/SettingsTabButton';
import SlidingIndicator from '@/components/elements/SlidingIndicator';
import { httpErrorToHuman } from '@/api/http';
import { ServerError } from '@/components/elements/ScreenBlock';
import { Alert } from '@/components/elements/alert';
import { __ } from '@/i18n';

type Tab = 'general' | 'mail' | 'advanced' | 'appearance' | 'quotas';
type SettingsSearch = {
    tab?: string;
};

const tabs: { key: Tab; label: string }[] = [
    { key: 'general', label: __('General') },
    { key: 'mail', label: __('Mail') },
    { key: 'advanced', label: __('Advanced') },
    { key: 'appearance', label: __('Appearance') },
    { key: 'quotas', label: __('Quotas') },
];

const tabPaths = {
    general: '/panel/settings',
    mail: '/panel/settings/mail',
    advanced: '/panel/settings/advanced',
    appearance: '/panel/settings/appearance',
    quotas: '/panel/settings/quotas',
} as const satisfies Record<Tab, string>;

const tabFromPath = (pathname: string): Tab | undefined => {
    if (pathname.endsWith('/mail')) {
        return 'mail';
    }

    if (pathname.endsWith('/advanced')) {
        return 'advanced';
    }

    if (pathname.endsWith('/appearance')) {
        return 'appearance';
    }

    if (pathname.endsWith('/quotas')) {
        return 'quotas';
    }

    return undefined;
};

const parseTab = (tab: string | undefined): Tab =>
    tab === 'mail' || tab === 'advanced' || tab === 'appearance' || tab === 'quotas' || tab === 'general'
        ? tab
        : 'general';

export default function SettingsContainer() {
    const navigate = useNavigate();
    const location = useLocation();
    const search = useSearch({ strict: false }) as SettingsSearch;
    const tab = parseTab(tabFromPath(location.pathname) ?? search.tab);

    const { data: settings, error, isFetching, refetch } = useAdminSettings();

    if (error && !settings) {
        return <ServerError message={httpErrorToHuman(error)} onRetry={() => refetch()} />;
    }

    return (
        <AdminContentBlock
            title={__('Admin · Settings')}
            heading={__('Settings', { context: 'admin' })}
            description={__("Manage your panel's general, mail, advanced, appearance, and quota settings.")}
        >
            {settings?.meta.load_environment_only && (
                <Alert type='danger' className='mb-6 text-sm'>
                    <span>
                        {__('This Panel reads settings from the environment only. Set')}{' '}
                        <code>APP_ENVIRONMENT_ONLY=false</code>{' '}
                        {__('in your environment file to load settings dynamically.')}
                    </span>
                </Alert>
            )}
            <div className='mb-6 flex gap-1 overflow-x-auto rounded-2xl border border-border bg-card p-1.5 shadow-lg'>
                <SlidingIndicator
                    memoryKey='admin-settings-tabs'
                    className='bg-linear-135 from-primary/55 to-accent/35'
                />
                {tabs.map((item) => (
                    <SettingsTabButton
                        key={item.key}
                        active={tab === item.key}
                        onClick={() =>
                            navigate({
                                to: tabPaths[item.key],
                                replace: true,
                                viewTransition: false,
                            })
                        }
                    >
                        {item.label}
                    </SettingsTabButton>
                ))}
            </div>
            {settings ? (
                <div aria-busy={isFetching}>
                    {tab === 'general' && (
                        <>
                            <GeneralSettingsForm settings={settings} />
                            <LogoSettingsCard settings={settings} />
                        </>
                    )}
                    {tab === 'mail' && <MailSettingsForm settings={settings} />}
                    {tab === 'advanced' && (
                        <>
                            <AdvancedSettingsForm settings={settings} />
                            <IntegrationsCard className='mt-6' />
                        </>
                    )}
                    {tab === 'appearance' && <AppearanceSettingsForm />}
                    {tab === 'quotas' && <QuotaSettingsForm />}
                </div>
            ) : (
                <Spinner size='large' centered />
            )}
        </AdminContentBlock>
    );
}

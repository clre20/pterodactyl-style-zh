import { BookOpen, Code2, HeartHandshake, LifeBuoy } from 'lucide-react';
import { Link, type LinkProps } from '@tanstack/react-router';
import Icon from '@/components/elements/Icon';
import { useAdminVersion } from '@/api/admin/version/queries';
import type { AdminVersion } from '@/api/admin/version/queries';
import AdminContentBlock from '@/components/admin/AdminContentBlock';
import OverviewVersionCard from '@/components/admin/overview/OverviewVersionCard';
import OverviewStats from '@/components/admin/overview/OverviewStats';
import OverviewNodeUsage from '@/components/admin/overview/OverviewNodeUsage';
import { useAdminOverview } from '@/api/admin/overview/queries';
import Spinner from '@/components/elements/Spinner';
import { httpErrorToHuman } from '@/api/http';
import { ServerError } from '@/components/elements/ScreenBlock';
import Slot from '@/extensions/Slot';
import { interactiveSurfaceClass } from '@/components/ui/styles';
import { cn } from '@/lib/cn';
import { __ } from '@/i18n';

const sections: { to: LinkProps['to']; label: string; description: string }[] = [
    {
        to: '/panel/users',
        label: __('Users', { context: 'admin' }),
        description: __('Create, edit, and remove user accounts.'),
    },
    { to: '/panel/locations', label: __('Locations'), description: __('Group nodes into physical locations.') },
    { to: '/panel/nodes', label: __('Nodes'), description: __('Manage Wings daemons and allocations.') },
    { to: '/panel/servers', label: __('Servers'), description: __('Provision and manage game servers.') },
    {
        to: '/panel/databases',
        label: __('Database Hosts'),
        description: __('Configure MySQL hosts for server databases.'),
    },
    { to: '/panel/mounts', label: __('Mounts'), description: __('Define host → container mount points.') },
    { to: '/panel/eggs', label: __('Eggs'), description: __('Manage server templates and variables.') },
    {
        to: '/panel/settings',
        label: __('Settings', { context: 'admin' }),
        description: __('General, mail, and advanced configuration.'),
    },
    { to: '/panel/api', label: __('API Keys'), description: __('Issue application API credentials.') },
];

const externalLinks = (version: AdminVersion) => [
    { href: version.discord, label: __('Get Help'), icon: LifeBuoy },
    { href: 'https://pterodactyl.io', label: __('Documentation'), icon: BookOpen },
    { href: 'https://github.com/pterodactyl/panel', label: 'GitHub', icon: Code2 },
    { href: version.donations, label: __('Support Project'), icon: HeartHandshake },
];

export default function OverviewContainer() {
    const { data: version, error, refetch } = useAdminVersion();
    // Root administrators only; others simply do not see the counts and node usage.
    const { data: overview } = useAdminOverview();

    if (error && !version) {
        return <ServerError message={httpErrorToHuman(error)} onRetry={() => refetch()} />;
    }

    return (
        <AdminContentBlock
            title={__('Admin Overview')}
            heading={__('Administration')}
            description={__('Manage your users, infrastructure, servers, and panel settings.')}
        >
            <Slot name='panel.overview.before' />
            {version ? (
                <>
                    <OverviewVersionCard version={version} />
                    <div className='mb-6 grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-4'>
                        {externalLinks(version).map((link) => (
                            <a
                                key={link.href}
                                href={link.href}
                                target='_blank'
                                rel='noreferrer'
                                className={cn(
                                    'inline-flex items-center justify-center rounded-sm border border-border bg-card px-4 py-3 text-sm font-medium text-foreground no-underline hover:text-accent',
                                    interactiveSurfaceClass
                                )}
                            >
                                <Icon icon={link.icon} className='mr-2 h-4 w-4' />
                                {link.label}
                            </a>
                        ))}
                    </div>
                </>
            ) : (
                <Spinner size='large' centered />
            )}
            {overview && (
                <>
                    <OverviewStats overview={overview} />
                    <OverviewNodeUsage overview={overview} />
                </>
            )}
            <div className='grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4'>
                {sections.map((s) => (
                    <Link
                        key={s.to}
                        to={s.to}
                        className={cn(
                            'block rounded-sm border border-transparent bg-card p-5 no-underline',
                            interactiveSurfaceClass
                        )}
                    >
                        <p className='text-foreground font-medium'>{s.label}</p>
                        <p className='text-muted-foreground text-sm mt-1'>{s.description}</p>
                    </Link>
                ))}
            </div>
            <Slot name='panel.overview.after' />
        </AdminContentBlock>
    );
}

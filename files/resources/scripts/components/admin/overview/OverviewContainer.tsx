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

const linkStyle = {
    help: 'border-warning/45 bg-warning/10 text-warning hover:border-warning/70 hover:bg-warning/20',
    primary:
        'border-transparent bg-linear-to-r from-primary to-accent text-primary-foreground shadow-lg shadow-primary/30 hover:shadow-accent/40 hover:brightness-110',
    support: 'border-success/45 bg-success/10 text-success hover:border-success/70 hover:bg-success/20',
};

const externalLinks = (version: AdminVersion) => [
    {
        href: version.discord,
        label: __('Get Help'),
        hint: __('(via Discord)'),
        icon: LifeBuoy,
        style: linkStyle.help,
    },
    { href: 'https://pterodactyl.io', label: __('Documentation'), icon: BookOpen, style: linkStyle.primary },
    { href: 'https://github.com/pterodactyl/panel', label: 'GitHub', icon: Code2, style: linkStyle.primary },
    { href: version.donations, label: __('Support Project'), icon: HeartHandshake, style: linkStyle.support },
];

function ExternalLinks({ version }: { version: AdminVersion }) {
    return (
        <div
            data-ui='admin-overview-links'
            data-motion='stagger'
            className='mb-6 grid grid-cols-2 gap-3 lg:grid-cols-4'
        >
            {externalLinks(version).map((link) => (
                <a
                    key={link.href}
                    href={link.href}
                    target='_blank'
                    rel='noreferrer'
                    className={cn(
                        'inline-flex min-h-10 items-center justify-center gap-2 rounded-lg border px-3 py-2 text-center text-sm font-semibold no-underline transition-[background-color,border-color,box-shadow,filter] duration-150 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring',
                        link.style
                    )}
                >
                    <Icon icon={link.icon} className='h-4 w-4 shrink-0' />
                    <span>
                        {link.label}
                        {link.hint && (
                            <small className='ml-1 hidden text-xs font-normal opacity-80 sm:inline'>{link.hint}</small>
                        )}
                    </span>
                </a>
            ))}
        </div>
    );
}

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
            {version ? <OverviewVersionCard version={version} /> : <Spinner size='large' centered />}
            {overview && (
                <>
                    <OverviewStats overview={overview} />
                    <OverviewNodeUsage overview={overview} />
                </>
            )}
            {version && <ExternalLinks version={version} />}
            <div data-motion='stagger' className='grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4'>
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

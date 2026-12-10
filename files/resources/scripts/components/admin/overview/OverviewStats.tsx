import type { LucideIcon } from 'lucide-react';
import { Egg, MapPin, Network, Server, Users } from 'lucide-react';
import { Link, type LinkProps } from '@tanstack/react-router';
import type { AdminOverview } from '@/api/admin/overview/queries';
import Icon from '@/components/elements/Icon';
import { interactiveSurfaceClass } from '@/components/ui/styles';
import { __ } from '@/i18n';
import { cn } from '@/lib/cn';

interface Stat {
    to: LinkProps['to'];
    label: string;
    value: number;
    detail?: string;
    icon: LucideIcon;
    /** Picks the watermark colour in overview-icons.css. */
    id: string;
}

const stats = ({ counts }: AdminOverview): Stat[] => [
    {
        to: '/panel/servers',
        label: __('Servers'),
        value: counts.servers,
        detail:
            counts.suspended_servers > 0 ? __('{{count}} suspended', { count: counts.suspended_servers }) : undefined,
        icon: Server,
        id: 'servers',
    },
    {
        to: '/panel/nodes',
        label: __('Nodes'),
        value: counts.nodes,
        icon: Network,
        id: 'nodes',
    },
    {
        to: '/panel/users',
        label: __('User Accounts'),
        value: counts.users,
        detail: __('{{count}} administrators', { count: counts.admins }),
        icon: Users,
        id: 'users',
    },
    {
        to: '/panel/eggs',
        label: __('Eggs'),
        value: counts.eggs,
        icon: Egg,
        id: 'eggs',
    },
    {
        to: '/panel/locations',
        label: __('Locations'),
        value: counts.locations,
        icon: MapPin,
        id: 'locations',
    },
];

/** Counts of the panel's main resources, each linking to its list. */
export default function OverviewStats({ overview }: { overview: AdminOverview }) {
    return (
        <div data-ui='admin-overview-stats' className='mb-6 grid grid-cols-2 gap-3 md:grid-cols-3 xl:grid-cols-5'>
            {stats(overview).map((stat) => (
                <Link
                    key={stat.to}
                    to={stat.to}
                    data-part='stat'
                    data-stat={stat.id}
                    className={cn(
                        'relative block overflow-hidden rounded-sm border border-border bg-card p-4 no-underline',
                        interactiveSurfaceClass
                    )}
                >
                    <Icon
                        icon={stat.icon}
                        aria-hidden
                        data-part='watermark'
                        className='pointer-events-none absolute -right-2 -bottom-3 h-16 w-16 opacity-15'
                    />
                    <p className='text-sm text-muted-foreground'>{stat.label}</p>
                    <p className='mt-1 text-3xl font-semibold text-foreground tabular-nums'>
                        {stat.value.toLocaleString()}
                    </p>
                    {stat.detail && <p className='mt-1 text-xs text-muted-foreground'>{stat.detail}</p>}
                </Link>
            ))}
        </div>
    );
}

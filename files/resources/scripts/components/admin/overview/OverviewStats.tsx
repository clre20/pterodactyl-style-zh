import type { LucideIcon } from 'lucide-react';
import { Egg, MapPin, Network, Server, Users } from 'lucide-react';
import { Link, type LinkProps } from '@tanstack/react-router';
import type { AdminOverview } from '@/api/admin/overview/queries';
import { StatTile } from '@/sdk';
import { __ } from '@/i18n';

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
        <div
            data-ui='admin-overview-stats'
            data-motion='stagger'
            className='mb-6 grid grid-cols-2 gap-3 md:grid-cols-3 xl:grid-cols-5'
        >
            {stats(overview).map((stat) => (
                <Link
                    key={stat.to}
                    to={stat.to}
                    data-part='stat'
                    data-stat={stat.id}
                    className='group block rounded-xl no-underline transition-transform duration-150 hover:-translate-y-0.5 motion-reduce:transition-none motion-reduce:hover:translate-y-0'
                >
                    <StatTile
                        label={stat.label}
                        value={stat.value.toLocaleString()}
                        hint={stat.detail}
                        icon={stat.icon}
                        className='h-full transition-colors group-hover:border-primary/40'
                    />
                </Link>
            ))}
        </div>
    );
}

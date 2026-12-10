import { useMemo } from 'react';
import { useLocation } from '@tanstack/react-router';
import { __ } from '@/i18n';
import { resolvePanelDestination, type PanelDestination } from '@/sdk/navigation';
import { useNavigation, type NavItem } from './navigation';

/** One step of a breadcrumb trail; the page on show has no destination. */
export interface Breadcrumb {
    readonly label: string;
    readonly destination: PanelDestination | null;
}

const ADMIN_ROOT = '/panel';

/**
 * The admin trail for `pathname` (pterodactyl-style-zh): the admin area, the sidebar section the page
 * sits in, then `current` (the page heading, such as a node's name) on pages below that section.
 */
export function adminBreadcrumbs(items: readonly NavItem[], pathname: string, current?: string): Breadcrumb[] {
    const path = pathname.replace(/\/+$/, '') || '/';
    const root: Breadcrumb = { label: __('Admin'), destination: { to: ADMIN_ROOT } };

    if (path === ADMIN_ROOT) {
        return [root, { label: __('Home'), destination: null }];
    }

    const section = items
        .map((item) => ({ item, path: resolvePanelDestination(item.destination).pathname }))
        .filter((entry) => entry.path !== ADMIN_ROOT && (path === entry.path || path.startsWith(`${entry.path}/`)))
        .sort((a, b) => b.path.length - a.path.length)[0];

    if (!section) {
        return current ? [root, { label: current, destination: null }] : [root];
    }

    const { label, destination } = section.item;

    if (path === section.path || !current || current === label) {
        return [root, { label, destination: null }];
    }

    return [root, { label, destination }, { label: current, destination: null }];
}

/** The admin trail of the page on show; `current` is its heading. */
export function useAdminBreadcrumbs(current?: string): Breadcrumb[] {
    const { items } = useNavigation('admin');
    const pathname = useLocation({ select: (location) => location.pathname });

    return useMemo(() => adminBreadcrumbs(items, pathname, current), [items, pathname, current]);
}

import { useEffect, useMemo, useState, type ReactNode } from 'react';
import {
    Blocks,
    ChevronDown,
    Database,
    Egg,
    FolderTree,
    History,
    KeyRound,
    LayoutDashboard,
    MapPin,
    Menu,
    Network,
    Palette,
    Puzzle,
    Server,
    Settings,
    Tag,
    Users,
    type LucideIcon,
} from 'lucide-react';
import { cn, Icon, NavigationLabel, SlidingIndicator, usePanelLocation, __ } from '@/sdk';
import {
    Main,
    Navigation,
    NavigationLink,
    Slot,
    useActiveNavItem,
    type NavigationModel,
    type NavItem,
    type ViewProps,
} from '@/sdk/theme';

// The panel's own items render these directly, so they never wait for the icon catalog.
const icons = new Map<string, LucideIcon>([
    ['layout-dashboard', LayoutDashboard],
    ['history', History],
    ['settings', Settings],
    ['users', Users],
    ['map-pin', MapPin],
    ['network', Network],
    ['server', Server],
    ['database', Database],
    ['folder-tree', FolderTree],
    ['egg', Egg],
    ['tag', Tag],
    ['blocks', Blocks],
    ['palette', Palette],
    ['key-round', KeyRound],
]);

const itemClass = [
    'flex items-center gap-3 rounded-md px-3 py-2 text-sm no-underline',
    'text-muted-foreground transition-colors duration-150',
    'hover:bg-card hover:text-foreground active:bg-popover/80',
    'data-[status=active]:bg-popover data-[status=active]:text-foreground',
].join(' ');

const extensionItemsClass = [
    'contents',
    '[&_a]:flex [&_a]:items-center [&_a]:gap-3 [&_a]:rounded-md [&_a]:py-2 [&_a]:pr-3 [&_a]:pl-10 [&_a]:text-sm [&_a]:no-underline',
    '[&_a]:text-muted-foreground [&_a]:transition-colors [&_a]:duration-150',
    '[&_a:hover]:bg-card [&_a:hover]:text-foreground',
    '[&_a[data-status=active]]:bg-popover [&_a[data-status=active]]:text-foreground',
].join(' ');

function ItemLabel({ item, badge }: { item: NavItem; badge: ReactNode }) {
    const glyph = item.extensionId === undefined && item.icon ? icons.get(item.icon) : undefined;

    return (
        <>
            {(glyph !== undefined || !item.icon) && <Icon icon={glyph ?? Puzzle} className='w-4 h-4 shrink-0' />}
            {/* The section heading already names the group. */}
            <NavigationLabel label={item.label} icon={glyph ? null : item.icon} badge={badge} />
        </>
    );
}

// The panel's own items, in the order the sidebar lists them within their sections.
const coreOrder = [
    'index',
    'usage',
    'activity',
    'settings',
    'api',
    'databases',
    'locations',
    'nodes',
    'servers',
    'users',
    'mounts',
    'eggs',
    'tags',
    'themes',
    'extensions',
];

const rank = (item: NavItem): number => {
    const index = item.extensionId === undefined ? coreOrder.indexOf(item.id) : -1;

    return index === -1 ? coreOrder.length : index;
};

interface NavSection {
    readonly title: string | null;
    readonly items: readonly NavItem[];
}

/**
 * The items by their `group`, in the order the groups first appear (pterodactyl-style-zh). Extension
 * screens with a group of their own get a section of it; those without one share a last section.
 */
function navSections(items: readonly NavItem[]): NavSection[] {
    const sections = new Map<string | null, NavItem[]>();
    const other = __('Other');
    const title = (item: NavItem) => item.group ?? (item.extensionId === undefined ? null : other);

    for (const item of items) {
        const key = title(item);

        sections.set(key, [...(sections.get(key) ?? []), item]);
    }

    return [...sections]
        .sort(([a], [b]) => Number(a === other) - Number(b === other))
        .map(([key, members]) => ({
            title: key,
            items: [...members].sort((a, b) => rank(a) - rank(b) || a.order - b.order),
        }));
}

function AdminSidebar({ nav }: { nav: NavigationModel }) {
    const [open, setOpen] = useState(false);
    const { pathname } = usePanelLocation();
    const current = useActiveNavItem(nav.items);
    const sections = useMemo(() => navSections(nav.items), [nav.items]);

    useEffect(() => setOpen(false), [pathname]);

    return (
        <div className={cn('w-full shrink-0 px-4 pt-4', 'lg:w-sidebar lg:px-0 lg:pt-0')}>
            <button
                type='button'
                onClick={() => setOpen((value) => !value)}
                aria-expanded={open}
                aria-controls='admin-sidebar-nav'
                className={cn(
                    'flex w-full items-center gap-3 rounded-md bg-card px-3 py-2 text-sm text-foreground shadow-sm',
                    'transition-colors duration-150 hover:bg-popover lg:hidden'
                )}
            >
                <Icon icon={Menu} className='w-4 h-4 shrink-0' />
                <span className='flex-1 min-w-0 truncate text-left'>{current?.label ?? __('Administration')}</span>
                <Icon
                    icon={ChevronDown}
                    className={cn('w-4 h-4 shrink-0 transition-transform', open && 'rotate-180')}
                />
            </button>
            <nav
                id='admin-sidebar-nav'
                aria-label={__('Administration')}
                data-glass='sidebar'
                data-motion={open ? 'reveal' : undefined}
                className={cn(
                    'mt-2 flex-col gap-0.5 rounded-2xl border border-border bg-sidebar p-2',
                    'lg:sticky lg:top-4 lg:my-4 lg:flex lg:max-h-[calc(100dvh-2rem)] lg:overflow-y-auto lg:p-3',
                    open ? 'flex' : 'hidden'
                )}
            >
                <SlidingIndicator memoryKey='admin-sidebar' />
                <div className={extensionItemsClass}>
                    <Slot name='panel.navigation.before' />
                </div>
                {sections.map((section, index) => (
                    <div
                        key={section.title ?? ''}
                        role='group'
                        aria-label={section.title ?? undefined}
                        className='contents'
                    >
                        {section.title !== null && (
                            <p
                                aria-hidden
                                className={cn(
                                    'px-3 pb-1 text-xs font-medium tracking-wider text-muted-foreground/70',
                                    index === 0 ? 'pt-1' : 'pt-4'
                                )}
                            >
                                {section.title}
                            </p>
                        )}
                        <Navigation items={section.items}>
                            {(item, state) => (
                                <NavigationLink item={item} className={itemClass}>
                                    <ItemLabel item={item} badge={state.badge} />
                                </NavigationLink>
                            )}
                        </Navigation>
                    </div>
                ))}
                <div className={extensionItemsClass}>
                    <Slot name='panel.navigation.after' />
                </div>
            </nav>
        </div>
    );
}

export default function AdminLayout({ model, className, children }: ViewProps<'layout.admin'>) {
    return (
        <div className={cn('mx-auto flex w-full max-w-panel flex-col lg:flex-row', className)}>
            <AdminSidebar nav={model.nav} />
            <div className='min-w-0 flex-1 xl:pl-4'>
                <Main>{children}</Main>
            </div>
        </div>
    );
}

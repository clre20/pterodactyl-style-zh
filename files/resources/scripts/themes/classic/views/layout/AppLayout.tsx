import { CircleUserRound, Cog, Layers, LogOut, Moon, Sun, type LucideIcon } from 'lucide-react';
import { Avatar, DropdownMenu, Icon, PanelLink, SlidingIndicator, SpinnerOverlay, Tooltip, __ } from '@/sdk';
import { cn, Main, Slot, View, type AppLayoutLink, type AppLayoutModel, type ViewProps } from '@/sdk/theme';
import BrandTile from '../shared/BrandTile';
import { LanguageMenu } from '../shared/LanguageSwitcher';

// The 1.x top bar: pills with an icon, and a label from medium screens up.
const navItemClass = [
    'flex h-10 shrink-0 items-center gap-2 rounded-xl border border-transparent bg-transparent px-2.5 md:px-3',
    'text-sm whitespace-nowrap no-underline text-muted-foreground cursor-pointer',
    'transition-[background-color,border-color,color] duration-150',
    'hover:bg-foreground/6 hover:text-foreground active:text-foreground',
    'data-[status=active]:bg-(--nav-active) data-[status=active]:text-foreground',
    'aria-expanded:bg-foreground/6 aria-expanded:text-foreground',
].join(' ');

const languageItemClass = cn(navItemClass, 'ml-1 border-border bg-card/40');

// Servers, account, then admin, as the 1.x bar ordered them.
const linkOrder = { dashboard: 0, account: 1, admin: 2 } satisfies Record<AppLayoutLink['id'], number>;
const linkLabels = {
    dashboard: __('Servers'),
    account: __('Account Settings'),
    admin: __('Admin'),
} satisfies Record<AppLayoutLink['id'], string>;
const linkIcons = { dashboard: Layers, account: CircleUserRound, admin: Cog } satisfies Record<
    AppLayoutLink['id'],
    LucideIcon
>;

const schemeLabels = { dark: __('Dark'), light: __('Light') } as const;

function LinkIcon({ link, user }: { link: AppLayoutLink; user: AppLayoutModel['user'] }) {
    // An uploaded picture stands in for the account icon.
    if (link.id === 'account' && user.avatar) {
        return (
            <span className='flex size-5 items-center overflow-hidden rounded-full'>
                <Avatar name={user.uuid} image={user.avatar} />
            </span>
        );
    }

    return <Icon icon={linkIcons[link.id]} aria-hidden />;
}

/** Only rendered when the theme offers more than one scheme. */
function SchemeMenu({
    model,
    setScheme,
}: {
    model: AppLayoutModel;
    setScheme: NonNullable<AppLayoutModel['setScheme']>;
}) {
    return (
        <DropdownMenu
            triggerClassName={navItemClass}
            triggerContent={
                <>
                    <Icon icon={model.scheme === 'light' ? Sun : Moon} aria-hidden />
                    <span className='sr-only'>{__('Color scheme')}</span>
                </>
            }
        >
            {model.schemes.map((scheme) => (
                <DropdownMenu.Item key={scheme} checked={scheme === model.preference} onClick={() => setScheme(scheme)}>
                    {schemeLabels[scheme]}
                </DropdownMenu.Item>
            ))}
            <DropdownMenu.Item checked={model.preference === 'system'} onClick={() => setScheme('system')}>
                {__('System')}
            </DropdownMenu.Item>
        </DropdownMenu>
    );
}

function NavigationBar({ model }: { model: AppLayoutModel }) {
    const links = [...model.links].sort((a, b) => linkOrder[a.id] - linkOrder[b.id]);

    return (
        <header
            data-glass='nav'
            className='w-full bg-background shadow-md overflow-x-auto scrollbar-none [&::-webkit-scrollbar]:hidden'
        >
            <SpinnerOverlay visible={model.signingOut} />
            <div className='mx-auto flex min-h-14 w-full max-w-panel items-center gap-2 py-2 pl-3 pr-1.5 sm:pl-4'>
                <div id='logo' className='flex-1 min-w-0'>
                    <PanelLink
                        destination={{ to: '/' }}
                        aria-label={model.brand.name}
                        className='inline-flex max-w-full items-center gap-3 font-header text-lg font-semibold no-underline text-foreground hover:text-foreground'
                    >
                        <BrandTile logoUrl={model.brand.logoUrl} name={model.brand.name} className='size-[34px]' />
                        <span className='hidden truncate sm:inline'>{model.brand.name}</span>
                    </PanelLink>
                </div>
                <nav aria-label={__('Main')} className='flex shrink-0 items-center gap-0.5 sm:gap-1'>
                    <SlidingIndicator memoryKey='app-navigation' />
                    <Slot name='nav.items.before' />
                    <View name='app.search' className={navItemClass} />
                    {links.map((link) => (
                        <PanelLink
                            key={link.id}
                            destination={link.destination}
                            exact={link.exact}
                            className={navItemClass}
                            aria-label={linkLabels[link.id]}
                        >
                            <LinkIcon link={link} user={model.user} />
                            <span className='hidden md:inline' aria-hidden>
                                {linkLabels[link.id]}
                            </span>
                        </PanelLink>
                    ))}
                    <LanguageMenu model={model.language} triggerClassName={languageItemClass} />
                    {model.setScheme && <SchemeMenu model={model} setScheme={model.setScheme} />}
                    <Tooltip placement='bottom' content={__('Sign Out')}>
                        <button
                            type='button'
                            aria-label={__('Sign Out')}
                            onClick={model.signOut}
                            className={navItemClass}
                        >
                            <Icon icon={LogOut} />
                        </button>
                    </Tooltip>
                    <Slot name='nav.items.after' />
                </nav>
            </div>
        </header>
    );
}

export default function AppLayout({ model, className, children }: ViewProps<'layout.app'>) {
    return (
        <div className={className}>
            <NavigationBar model={model} />
            <Main>{children}</Main>
        </div>
    );
}

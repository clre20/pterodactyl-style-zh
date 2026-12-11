import { ExternalLink } from 'lucide-react';
import { Icon, SubNavigation, SubNavigationLayout, __ } from '@/sdk';
import { Main, Slot, type NavItem, type ViewProps } from '@/sdk/theme';
import { tabLabel } from './tabLabel';

/** An icon in the row, named for assistive technology. */
function AdminLinkLabel() {
    return (
        <span className='inline-flex items-center gap-2 align-middle' title={__('Open server administration')}>
            <Icon icon={ExternalLink} aria-hidden />
            <span className='sr-only'>{__('Open Admin Area')}</span>
        </span>
    );
}

export default function ServerLayout({ model, className, children }: ViewProps<'layout.server'>) {
    const { adminLink } = model;
    const items: readonly NavItem[] = adminLink ? [...model.nav.items, adminLink] : model.nav.items;

    return (
        <SubNavigationLayout
            className={className}
            navigation={
                <SubNavigation
                    className='glass-subnav'
                    items={items}
                    renderItem={(item, state) => (item === adminLink ? <AdminLinkLabel /> : tabLabel(item, state))}
                    before={<Slot name='server.navigation.before' data={model.server} />}
                    after={<Slot name='server.navigation.after' data={model.server} />}
                />
            }
        >
            <Main>{children}</Main>
        </SubNavigationLayout>
    );
}

import { Fragment } from 'react';
import { ChevronRight } from 'lucide-react';
import Icon from '@/components/elements/Icon';
import { __ } from '@/i18n';
import { PanelLink } from '@/sdk/navigation';
import { useAdminBreadcrumbs } from '@/views/breadcrumbs';

/** The admin trail, as a pill on the right of the page heading (pterodactyl-style-zh). */
export default function AdminBreadcrumbs({ current }: { current?: string }) {
    const crumbs = useAdminBreadcrumbs(current);

    return (
        <nav aria-label={__('Breadcrumb')} data-ui='admin-breadcrumbs' className='min-w-0'>
            <ol className='inline-flex max-w-full flex-wrap items-center gap-x-1.5 gap-y-0.5 rounded-full border border-border bg-card/60 px-3 py-1 text-xs text-muted-foreground shadow-sm backdrop-blur-sm'>
                {crumbs.map((crumb, index) => (
                    <Fragment key={crumb.label}>
                        {index > 0 && (
                            <li aria-hidden className='flex'>
                                <Icon icon={ChevronRight} className='h-3 w-3 shrink-0 opacity-60' />
                            </li>
                        )}
                        <li className='min-w-0'>
                            {crumb.destination ? (
                                <PanelLink
                                    destination={crumb.destination}
                                    exact
                                    className='text-muted-foreground no-underline transition-colors duration-150 hover:text-foreground'
                                >
                                    {crumb.label}
                                </PanelLink>
                            ) : (
                                <span
                                    aria-current='page'
                                    className='block max-w-64 truncate font-medium text-foreground'
                                >
                                    {crumb.label}
                                </span>
                            )}
                        </li>
                    </Fragment>
                ))}
            </ol>
        </nav>
    );
}

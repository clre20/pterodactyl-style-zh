import { getBootstrapSiteSettings } from '@/bootstrap';
import { __ } from '@/i18n';
import { replaceable, useSkin } from '@/themes/skins';

export interface PageFooterProps {
    className?: string;
}

/** The copyright line below each page's content. Replace it with a component that renders nothing to drop it. */
function CorePageFooter({ className }: PageFooterProps) {
    const ui = useSkin('PageFooter', {});
    // Read from window rather than the router: pages (and their tests) also render this outside a
    // router. Each page mounts its own footer, so the path is current for the page it sits on.
    const admin = 'window' in globalThis && window.location.pathname.startsWith('/panel');
    const themeVersion = getBootstrapSiteSettings()?.themeVersion;

    return (
        <div {...ui('root', className)}>
            <p {...ui('text')}>
                <a rel='noopener nofollow noreferrer' href='https://pterodactyl.io' target='_blank' {...ui('link')}>
                    Pterodactyl&reg;
                </a>
                &nbsp;&copy; 2015 - <span suppressHydrationWarning>{new Date().getFullYear()}</span>
                {admin && (
                    <>
                        {' · '}
                        {__('Theme by')}{' '}
                        <a
                            rel='noopener'
                            href='https://github.com/clre20/pterodactyl-style-zh'
                            target='_blank'
                            {...ui('link')}
                        >
                            clre20
                        </a>
                        {themeVersion ? ` v${themeVersion}` : null}
                    </>
                )}
            </p>
        </div>
    );
}

const PageFooter = replaceable('PageFooter', CorePageFooter);

export default PageFooter;

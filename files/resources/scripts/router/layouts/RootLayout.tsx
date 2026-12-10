import { Outlet } from '@tanstack/react-router';
import { HttpProgressBar } from '@/components/elements/ProgressBar';
import AppearanceBackground from '@/components/appearance/AppearanceBackground';
import AppearanceFooter from '@/components/appearance/AppearanceFooter';
import { RouteAnnouncer, SkipLink } from '@/views/a11y';

export default function RootLayout() {
    return (
        <>
            <SkipLink />
            <HttpProgressBar />
            <AppearanceBackground />
            <div className='mx-auto w-auto'>
                <Outlet />
            </div>
            <AppearanceFooter />
            <RouteAnnouncer />
        </>
    );
}

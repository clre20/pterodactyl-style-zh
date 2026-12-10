import { cn, Main, type ViewProps } from '@/sdk/theme';
import { AuthBrandContext } from '../auth/brand';
import { AuthLanguageLinks } from '../shared/LanguageSwitcher';

export default function AuthLayout({ model, className, children }: ViewProps<'layout.auth'>) {
    return (
        <AuthBrandContext value={model.brand}>
            <div
                className={cn(
                    'relative flex min-h-[85dvh] flex-col items-center justify-center px-4 pt-20 pb-10',
                    className
                )}
            >
                <div data-motion='auth-language' className='absolute top-4 right-4 sm:top-6 sm:right-6'>
                    <AuthLanguageLinks />
                </div>
                <Main className='w-full'>{children}</Main>
            </div>
        </AuthBrandContext>
    );
}

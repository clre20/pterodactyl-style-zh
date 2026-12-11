import { use, type ReactNode } from 'react';
import { cn, Form, useAppearance, __ } from '@/sdk';
import { AuthBrandContext } from './brand';
import BrandTile from '../shared/BrandTile';

interface Props {
    title: string;
    submit: () => void;
    className?: string;
    children: ReactNode;
}

// The form side keeps labels in normal case, as the 1.x sign-in card did.
const formClass =
    'w-full [&_label]:mb-2 [&_label]:normal-case [&_label]:font-normal [&_label]:tracking-normal [&_label]:text-muted-foreground';

/**
 * The 1.x sign-in card: a brand panel (logo tile, panel name, subtitle) beside the form on wide
 * screens, a compact header above it on phones; the copyright below.
 */
export default function AuthCard({ title, submit, className, children }: Props) {
    const brand = use(AuthBrandContext);
    const name = brand?.name || 'Pterodactyl';
    // Admin → Settings → Appearance → Login page subtitle.
    const subtitle = useAppearance().loginSubtitle || __('Server control panel');

    return (
        <div className={cn('mx-auto w-full max-w-[880px]', className)}>
            <div
                data-glass='auth'
                className='grid w-full overflow-hidden rounded-3xl border border-border bg-card text-card-foreground shadow-lg md:grid-cols-2'
            >
                <div
                    data-motion='auth-brand'
                    className='relative flex items-center gap-4 px-7 pt-7 text-left md:flex-col md:justify-center md:gap-5 md:border-r md:border-border md:p-10 md:text-center'
                >
                    <div
                        aria-hidden
                        className='pointer-events-none absolute inset-0 hidden md:block bg-[radial-gradient(420px_circle_at_30%_20%,color-mix(in_oklab,var(--primary)_28%,transparent),transparent_70%),radial-gradient(360px_circle_at_80%_90%,color-mix(in_oklab,var(--accent)_18%,transparent),transparent_70%)]'
                    />
                    <BrandTile
                        logoUrl={brand?.logoUrl ?? null}
                        name={name}
                        className='relative size-12 rounded-2xl md:size-28 md:rounded-4xl'
                    />
                    <div className='relative min-w-0'>
                        <p className='truncate text-xl font-bold leading-tight text-foreground md:text-3xl'>{name}</p>
                        <p data-part='subtitle' className='mt-1 text-sm text-muted-foreground md:mt-2'>
                            {subtitle}
                        </p>
                    </div>
                </div>
                <div data-motion='auth-form' className='p-7 sm:p-10'>
                    <h2 className='mb-6 text-2xl font-bold text-foreground'>{title}</h2>
                    <Form form={{ handleSubmit: submit }} className={formClass}>
                        {children}
                    </Form>
                </div>
            </div>
            <p className='mt-6 text-center text-xs text-muted-foreground'>
                &copy; <span suppressHydrationWarning>{new Date().getFullYear()}</span> {name} &middot;{' '}
                {__('Powered by')}{' '}
                <a
                    rel='noopener nofollow noreferrer'
                    href='https://pterodactyl.io'
                    target='_blank'
                    className='no-underline text-muted-foreground hover:text-foreground'
                >
                    Pterodactyl
                </a>
            </p>
        </div>
    );
}

/** Foreground ink keeps the link's contrast on the card; the primary underline marks hover and focus. */
export const authLinkClass =
    'text-sm text-foreground no-underline decoration-primary decoration-2 underline-offset-4 hover:underline focus-visible:underline transition-colors duration-150';

/** The 1.x gradient submit button. */
export const authButtonClass =
    'normal-case tracking-normal font-semibold border-0 bg-linear-to-r from-primary to-accent hover:not-disabled:brightness-110 shadow-glow shadow-primary/30';

import { cn } from '@/sdk/theme';

interface Props {
    /** The uploaded panel logo; null draws the gradient tile. */
    logoUrl: string | null;
    /** The panel's name, for the logo's alt text. */
    name: string;
    className?: string;
}

/**
 * The panel's mark in the top bar and on the sign-in card: the uploaded logo, else a rounded tile in
 * the primary-to-accent gradient with a simple "A" glyph (as in the 1.x theme). Size and round it
 * with `className`.
 */
export default function BrandTile({ logoUrl, name, className }: Props) {
    if (logoUrl) {
        return <img src={logoUrl} alt={name} className={cn('block shrink-0 rounded-lg object-contain', className)} />;
    }

    return (
        <span
            aria-hidden
            className={cn(
                'inline-flex shrink-0 items-center justify-center rounded-xl bg-linear-135 from-primary to-accent text-background shadow-glow-sm shadow-primary/40',
                className
            )}
        >
            <svg
                viewBox='0 0 24 24'
                fill='none'
                stroke='currentColor'
                strokeWidth={2.3}
                strokeLinecap='round'
                strokeLinejoin='round'
                className='size-[52%]'
            >
                <path d='M4 18 12 5l8 13' />
                <path d='M8 13h8' />
            </svg>
        </span>
    );
}

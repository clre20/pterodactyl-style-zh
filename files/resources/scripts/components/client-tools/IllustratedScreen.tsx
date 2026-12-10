import type { ReactNode } from 'react';
import { ArrowLeft, Home, RefreshCw } from 'lucide-react';
import { PanelLink } from '@/sdk/navigation';
import { __ } from '@/i18n';
import { cn } from '@/lib/cn';
import ErrorArt, { type ErrorArtName } from './ErrorArt';

export type { ErrorArtName };

export interface IllustratedScreenProps {
    readonly title: string;
    readonly message: ReactNode;
    readonly art: ErrorArtName;
    /** Draws the title as a large code, such as 404, with `subtitle` under it. */
    readonly code?: boolean;
    readonly subtitle?: string;
    readonly onRetry?: () => void;
    readonly onBack?: () => void;
    /** Offers a link to the dashboard when there is no other way on. */
    readonly home?: boolean;
    readonly className?: string;
}

const actionClass =
    'inline-flex items-center gap-2 rounded-lg px-4 py-2 text-sm font-medium transition-transform duration-150 hover:-translate-y-0.5';
const primaryAction = cn(actionClass, 'bg-primary text-primary-foreground shadow-lg shadow-primary/25');

/** A full-page message with an animated drawing: errors, missing pages, and servers that cannot be used yet. */
export default function IllustratedScreen({
    title,
    message,
    art,
    code,
    subtitle,
    onRetry,
    onBack,
    home,
    className,
}: IllustratedScreenProps) {
    return (
        <div className={cn('flex justify-center px-4 py-8', className)}>
            <div className='flex w-full max-w-3xl flex-col items-center gap-6 rounded-3xl border border-border bg-card/80 p-8 shadow-xl backdrop-blur-md sm:flex-row sm:gap-10 sm:p-12'>
                <ErrorArt name={art} className='w-44 flex-none sm:w-56' />
                <div className='min-w-0 text-center sm:text-left'>
                    <h2
                        className={cn(
                            'font-header font-extrabold text-foreground',
                            code
                                ? 'bg-linear-to-br from-foreground to-primary bg-clip-text text-7xl leading-none tracking-tight text-transparent'
                                : 'text-3xl leading-tight'
                        )}
                    >
                        {title}
                    </h2>
                    {subtitle && <p className='mt-3 text-xl font-semibold text-foreground'>{subtitle}</p>}
                    <p className='mt-2 text-sm leading-relaxed text-muted-foreground'>{message}</p>
                    {(onRetry !== undefined || onBack !== undefined || home === true) && (
                        <div className='mt-6 flex flex-wrap justify-center gap-3 sm:justify-start'>
                            {onRetry && (
                                <button type='button' onClick={onRetry} className={primaryAction}>
                                    <RefreshCw className='size-4' />
                                    {__('Retry')}
                                </button>
                            )}
                            {onBack && (
                                <button type='button' onClick={onBack} className={primaryAction}>
                                    <ArrowLeft className='size-4' />
                                    {__('Go back')}
                                </button>
                            )}
                            {home && !onBack && (
                                <PanelLink destination={{ to: '/' }} className={primaryAction}>
                                    <Home className='size-4' />
                                    {__('Back to home')}
                                </PanelLink>
                            )}
                        </div>
                    )}
                </div>
            </div>
        </div>
    );
}

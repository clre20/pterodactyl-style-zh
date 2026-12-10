import { __ } from '@/i18n';
import { cn } from '@/lib/cn';

export type SkeletonVariant = 'card' | 'row' | 'file';

const heights = { card: 'h-[5.5rem]', row: 'h-16', file: 'h-11' } satisfies Record<SkeletonVariant, string>;

export const SkeletonLine = ({ className }: { className?: string }) => (
    <span data-skeleton className={cn('block animate-pulse rounded-sm bg-muted-foreground/15', className)} />
);

export interface SkeletonListProps {
    /** How many placeholder rows to draw. */
    readonly rows?: number;
    /** `card` matches a server row, `row` a list entry, `file` a file manager line. */
    readonly variant?: SkeletonVariant;
    readonly className?: string;
}

/**
 * Placeholder shown while a list loads. It has the shape of the rows that are about to appear,
 * so the page does not jump when the data arrives.
 */
export default function SkeletonList({ rows = 4, variant = 'row', className }: SkeletonListProps) {
    return (
        <div
            role='status'
            aria-busy
            aria-live='polite'
            className={cn(variant === 'file' ? 'space-y-1' : 'space-y-2', className)}
        >
            <span className='sr-only'>{__('Loading...')}</span>
            {Array.from({ length: rows }, (_, index) => (
                <div
                    key={index}
                    aria-hidden
                    className={cn(
                        'flex items-center gap-4 rounded-lg border border-border bg-card px-4',
                        heights[variant]
                    )}
                    style={{ opacity: 1 - index * (0.6 / rows) }}
                >
                    <SkeletonLine
                        className={variant === 'card' ? 'size-11 flex-none rounded-lg' : 'size-6 flex-none'}
                    />
                    <div className='min-w-0 flex-1 space-y-2'>
                        <SkeletonLine className='h-3 w-1/3' />
                        {variant !== 'file' && <SkeletonLine className='h-2.5 w-1/5' />}
                    </div>
                    <SkeletonLine className='hidden h-3 w-24 sm:block' />
                    {variant === 'card' && <SkeletonLine className='hidden h-3 w-24 md:block' />}
                </div>
            ))}
        </div>
    );
}

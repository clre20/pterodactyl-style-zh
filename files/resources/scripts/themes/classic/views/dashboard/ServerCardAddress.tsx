import { cn } from '@/sdk';
import type { ViewProps } from '@/sdk/theme';

export default function ServerCardAddress({ model, className }: ViewProps<'dashboard.serverCard.address'>) {
    return (
        <p
            className={cn(
                'truncate font-mono text-xs text-muted-foreground @3xl:w-44 @3xl:shrink-0 @3xl:text-sm @3xl:text-foreground/80',
                !model.address && 'hidden @3xl:block',
                className
            )}
        >
            {model.address}
        </p>
    );
}

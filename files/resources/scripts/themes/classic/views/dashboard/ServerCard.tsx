import { cn } from '@/sdk';
import { View, type ViewProps } from '@/sdk/theme';

/**
 * The card's pieces are views of their own, so a theme replaces one and keeps the others. Inside a
 * `@container` they sit in one line when it is wide enough and stack when it is not.
 */
export default function ServerCard({ model, server, className }: ViewProps<'dashboard.serverCard'>) {
    return (
        <div className={cn('flex flex-col gap-2.5 @3xl:flex-row @3xl:items-center @3xl:gap-6', className)}>
            <View name='dashboard.serverCard.identity' model={model} server={server} />
            <View name='dashboard.serverCard.address' model={model} server={server} />
            <View name='dashboard.serverCard.metrics' model={model} server={server} />
        </div>
    );
}

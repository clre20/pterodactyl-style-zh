import { useState } from 'react';
import { useQueryClient } from '@tanstack/react-query';
import { toast } from 'sonner';
import { ArrowRight, Check, Layers } from 'lucide-react';
import { useCurrentServer } from '@/api/server/queries';
import { switchEgg, useSwitchableEggs, type SwitchableEgg } from '@/api/server/glass';
import TitledGreyBox from '@/components/elements/TitledGreyBox';
import ServerEggIcon from '@/components/elements/ServerEggIcon';
import { Alert } from '@/components/elements/alert';
import { Dialog } from '@/components/elements/dialog';
import Switch from '@/components/ui/Switch';
import { __ } from '@/i18n';
import { cn } from '@/lib/cn';
import { eggText } from '@/lib/eggText';
import { notifyHttpError } from '@/plugins/notifications';
import { usePermissions } from '@/plugins/usePermissions';

function EggTags({ egg }: { egg: SwitchableEgg }) {
    if (egg.tags.length === 0) {
        return null;
    }

    return (
        <span className='mt-1.5 flex flex-wrap gap-1'>
            {egg.tags.map((tag) => (
                <span
                    key={tag.name}
                    className='rounded-sm border border-border px-1.5 py-0.5 text-xs leading-none text-muted-foreground'
                    style={tag.color ? { borderColor: tag.color, color: tag.color } : undefined}
                >
                    {tag.name}
                </span>
            ))}
        </span>
    );
}

function EggRow({ egg, current = false, onPick }: { egg: SwitchableEgg; current?: boolean; onPick?: () => void }) {
    const body = (
        <>
            <ServerEggIcon server={{ egg_icon: egg.icon, invocation: egg.name }} tile className='size-10 text-lg' />
            <span className='min-w-0 flex-1'>
                <span className='block truncate text-sm font-semibold text-foreground'>{egg.name}</span>
                {egg.description && (
                    <span className='mt-0.5 line-clamp-2 text-xs leading-relaxed text-muted-foreground'>
                        {eggText(egg.description)}
                    </span>
                )}
                <EggTags egg={egg} />
            </span>
            {current ? (
                <span className='inline-flex shrink-0 items-center gap-1 rounded-full bg-success/15 px-2 py-1 text-xs text-success'>
                    <Check className='size-3.5' />
                    {__('In use')}
                </span>
            ) : (
                <ArrowRight aria-hidden className='size-4 shrink-0 text-muted-foreground' />
            )}
        </>
    );

    const classes = cn(
        'flex w-full min-w-0 items-center gap-3 rounded-lg border px-3 py-3 text-left transition-colors',
        current
            ? 'border-success/40 bg-success/5'
            : 'border-border bg-background/40 hover:border-primary/60 hover:bg-primary/10'
    );

    return current ? (
        <div className={classes}>{body}</div>
    ) : (
        <button type='button' onClick={onPick} className={classes}>
            {body}
        </button>
    );
}

/**
 * Switching the server's core (pterodactyl-style-zh): the eggs an administrator tagged the same
 * as this one, such as Paper, Purpur and Fabric under one "Minecraft" tag.
 */
export default function SwitchEggCard({ className }: { className?: string }) {
    const server = useCurrentServer();
    const uuid = server?.attributes.uuid ?? '';
    const [canReinstall, canRead, canSwitchTool] = usePermissions([
        'settings.reinstall',
        'startup.read',
        'tools.switch-core',
    ]);
    const canSwitch = canReinstall && canSwitchTool;
    const { data } = useSwitchableEggs(uuid, canSwitch && canRead);
    const queryClient = useQueryClient();
    const [picked, setPicked] = useState<SwitchableEgg | null>(null);
    const [keepVariables, setKeepVariables] = useState(true);
    const [reinstall, setReinstall] = useState(true);
    const [pending, setPending] = useState(false);

    if (!canSwitch || !canRead || !data || data.eggs.length === 0) {
        return null;
    }

    const confirm = async () => {
        if (!picked) {
            return;
        }

        setPending(true);

        try {
            await switchEgg(uuid, picked.id, { keepVariables, reinstall });
            toast.success(__('Switched to {{name}}', { name: picked.name }), {
                description: reinstall
                    ? __('The server is being reinstalled with its new core.')
                    : __('The new core is used the next time the server starts.'),
            });
            setPicked(null);
            await queryClient.invalidateQueries({
                predicate: (query) => JSON.stringify(query.queryKey).includes(uuid),
            });
        } catch (error) {
            notifyHttpError(error, __('Unable to switch the core'));
        } finally {
            setPending(false);
        }
    };

    return (
        <TitledGreyBox title={__('Switch Core')} icon={Layers} className={cn('glass-panel', className)}>
            <p className='mb-4 text-sm leading-relaxed text-muted-foreground'>
                {__('Move this server to another core an administrator grouped with it, such as from Paper to Fabric.')}
            </p>
            {data.current && (
                <div className='mb-3'>
                    <EggRow egg={data.current} current />
                </div>
            )}
            <ul data-motion='stagger' className='grid grid-cols-1 gap-2 md:grid-cols-2'>
                {data.eggs.map((egg) => (
                    <li key={egg.id} className='min-w-0'>
                        <EggRow egg={egg} onPick={() => setPicked(egg)} />
                    </li>
                ))}
            </ul>

            <Dialog.Confirm
                open={picked !== null}
                onClose={() => setPicked(null)}
                title={__('Switch to {{name}}?', { name: picked?.name ?? '' })}
                confirm={__('Switch core')}
                pending={pending}
                onConfirmed={() => void confirm()}
            >
                <Alert type='warning' className='mb-4'>
                    {__(
                        "Back up the server first. The startup command and Docker image change to the new core's, and its install script may replace files."
                    )}
                </Alert>
                <div className='space-y-4'>
                    <Switch
                        controlPosition='end'
                        label={__('Keep matching variables')}
                        description={__(
                            'Values such as the version carry over where the new core has a variable of the same name.'
                        )}
                        checked={keepVariables}
                        onChange={setKeepVariables}
                    />
                    <Switch
                        controlPosition='end'
                        label={__('Reinstall now')}
                        description={__(
                            "Runs the new core's install script, which downloads its server files. The server stops while it runs."
                        )}
                        checked={reinstall}
                        onChange={setReinstall}
                    />
                </div>
            </Dialog.Confirm>
        </TitledGreyBox>
    );
}

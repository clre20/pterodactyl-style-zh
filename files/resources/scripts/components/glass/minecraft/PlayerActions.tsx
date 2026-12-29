import { useState } from 'react';
import { toast } from 'sonner';
import { Ban, Crown, Gamepad2, LogOut, MessageSquare, MoreHorizontal, ShieldOff, Sparkles, Swords } from 'lucide-react';
import { useCurrentServer } from '@/api/server/queries';
import { sendServerCommand } from '@/api/server/glass';
import Button from '@/components/elements/Button';
import { Dialog } from '@/components/elements/dialog';
import { TextInput } from '@/components/form/controls';
import { __ } from '@/i18n';
import { cn } from '@/lib/cn';
import { notifyHttpError } from '@/plugins/notifications';

/** A player's face, drawn from their skin; a plain tile when the image cannot load. */
export function PlayerHead({ name, className }: { name: string; className?: string }) {
    const [failed, setFailed] = useState(false);

    if (failed || !/^[A-Za-z0-9_]{2,16}$/.test(name)) {
        return (
            <span
                aria-hidden
                className={cn(
                    'grid size-8 shrink-0 place-items-center rounded-sm bg-muted text-xs font-bold uppercase',
                    className
                )}
            >
                {name.replace(/^[.*]/, '').slice(0, 1)}
            </span>
        );
    }

    return (
        <img
            src={`https://mc-heads.net/avatar/${encodeURIComponent(name)}/32`}
            alt=''
            width={32}
            height={32}
            loading='lazy'
            decoding='async'
            onError={() => setFailed(true)}
            className={cn('size-8 shrink-0 rounded-sm [image-rendering:pixelated]', className)}
        />
    );
}

const GAME_MODES = [
    ['survival', () => __('Survival'), Swords],
    ['creative', () => __('Creative'), Sparkles],
    ['adventure', () => __('Adventure'), Gamepad2],
    ['spectator', () => __('Spectator'), LogOut],
] as const;

/**
 * Actions on a player who is online (pterodactyl-style-zh): game mode, operator, kicking and
 * banning with a reason, and a private message, sent as console commands. They use the game's
 * minecraft: namespace, so a plugin's command of the same name cannot answer instead.
 */
export default function PlayerActions({ name, onDone }: { name: string; onDone?: () => void }) {
    const server = useCurrentServer();
    const uuid = server?.attributes.uuid ?? '';
    const [open, setOpen] = useState(false);
    const [reason, setReason] = useState('');
    const [message, setMessage] = useState('');
    const [busy, setBusy] = useState(false);

    const send = async (command: string, done: string) => {
        setBusy(true);

        try {
            await sendServerCommand(uuid, command);
            toast.success(done);
            onDone?.();
        } catch (error) {
            notifyHttpError(error, __('Unable to send the command'));
        } finally {
            setBusy(false);
        }
    };

    const action =
        'flex min-h-11 w-full items-center gap-2 rounded-lg border border-border bg-background/40 px-3 text-left text-sm transition-colors hover:border-primary/60 disabled:opacity-50';

    return (
        <>
            <button
                type='button'
                onClick={() => setOpen(true)}
                aria-label={__('Actions for {{name}}', { name })}
                className='inline-flex size-10 shrink-0 items-center justify-center rounded-md text-muted-foreground transition-colors hover:bg-muted hover:text-foreground sm:size-8'
            >
                <MoreHorizontal className='size-4' />
            </button>
            <Dialog open={open} onClose={() => setOpen(false)} title={name}>
                <div className='mb-4 flex items-center gap-3'>
                    <PlayerHead name={name} className='size-12' />
                    <p className='text-sm text-muted-foreground'>{__('Commands are sent to the server console.')}</p>
                </div>

                <p className='mb-1.5 text-xs font-semibold text-muted-foreground'>{__('Game mode')}</p>
                <div className='mb-4 grid grid-cols-2 gap-2'>
                    {GAME_MODES.map(([mode, label, Icon]) => (
                        <button
                            key={mode}
                            type='button'
                            disabled={busy}
                            className={action}
                            onClick={() =>
                                void send(
                                    `minecraft:gamemode ${mode} ${name}`,
                                    __('{{name}} is now in {{mode}} mode', { name, mode: label() })
                                )
                            }
                        >
                            <Icon aria-hidden className='size-4 text-accent' />
                            {label()}
                        </button>
                    ))}
                </div>

                <p className='mb-1.5 text-xs font-semibold text-muted-foreground'>{__('Operator')}</p>
                <div className='mb-4 grid grid-cols-2 gap-2'>
                    <button
                        type='button'
                        disabled={busy}
                        className={action}
                        onClick={() => void send(`minecraft:op ${name}`, __('{{name}} is now an operator', { name }))}
                    >
                        <Crown aria-hidden className='size-4 text-warning' />
                        {__('Make operator')}
                    </button>
                    <button
                        type='button'
                        disabled={busy}
                        className={action}
                        onClick={() =>
                            void send(`minecraft:deop ${name}`, __('{{name}} is no longer an operator', { name }))
                        }
                    >
                        <ShieldOff aria-hidden className='size-4' />
                        {__('Remove operator')}
                    </button>
                </div>

                <p className='mb-1.5 text-xs font-semibold text-muted-foreground'>{__('Message')}</p>
                <div className='mb-4 flex gap-2'>
                    <TextInput
                        value={message}
                        onChange={(event) => setMessage(event.currentTarget.value)}
                        placeholder={__('A private message')}
                        aria-label={__('A private message')}
                        maxLength={200}
                    />
                    <Button
                        disabled={busy || !message.trim()}
                        onClick={() =>
                            void send(`minecraft:tell ${name} ${message.trim()}`, __('Message sent')).then(() =>
                                setMessage('')
                            )
                        }
                        className='shrink-0'
                    >
                        <MessageSquare className='size-4' />
                    </Button>
                </div>

                <p className='mb-1.5 text-xs font-semibold text-muted-foreground'>{__('Remove from the server')}</p>
                <TextInput
                    value={reason}
                    onChange={(event) => setReason(event.currentTarget.value)}
                    placeholder={__('Reason (optional)')}
                    aria-label={__('Reason (optional)')}
                    maxLength={200}
                    className='mb-2'
                />
                <div className='grid grid-cols-2 gap-2'>
                    <Button.Text
                        disabled={busy}
                        onClick={() =>
                            void send(
                                `minecraft:kick ${name}${reason.trim() ? ` ${reason.trim()}` : ''}`,
                                __('{{name}} was kicked', { name })
                            )
                        }
                        className='h-11'
                    >
                        <LogOut className='mr-1.5 inline size-4' />
                        {__('Kick')}
                    </Button.Text>
                    <Button.Danger
                        disabled={busy}
                        onClick={() =>
                            void send(
                                `minecraft:ban ${name}${reason.trim() ? ` ${reason.trim()}` : ''}`,
                                __('{{name}} was banned', { name })
                            ).then(() => setOpen(false))
                        }
                        className='h-11'
                    >
                        <Ban className='mr-1.5 inline size-4' />
                        {__('Ban')}
                    </Button.Danger>
                </div>
            </Dialog>
        </>
    );
}

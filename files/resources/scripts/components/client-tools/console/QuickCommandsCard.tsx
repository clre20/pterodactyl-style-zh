import { Component, useEffect, useRef, useState, type FormEvent, type ReactNode } from 'react';
import { useQueryClient } from '@tanstack/react-query';
import { toast } from 'sonner';
import { ArrowDown, ArrowUp, Check, MessageSquareWarning, Pencil, Plus, Trash2, Zap } from 'lucide-react';
import { useCurrentServer } from '@/api/server/queries';
import { quickCommandsQueryKey, saveQuickCommands, useQuickCommands, type QuickCommand } from '@/api/server/glass';
import Button from '@/components/elements/Button';
import { Dialog } from '@/components/elements/dialog';
import { TextArea, TextInput } from '@/components/form/controls';
import Switch from '@/components/ui/Switch';
import { SocketRequest } from '@/components/server/events';
import { __ } from '@/i18n';
import { cn } from '@/lib/cn';
import { isObject, isString } from '@/lib/objects';
import { stableKeys } from '@/lib/stableKeys';
import { notifyHttpError } from '@/plugins/notifications';
import { usePermissions } from '@/plugins/usePermissions';
import { useSocketConnected, useSocketInstance } from '@/state/server';

const MAX_QUICK_COMMANDS = 24;
/** Between the commands of one button, so the server takes them in order. */
const LINE_GAP_MS = 250;

/** Quick commands used to be kept in this browser only; they move to the server the first time it is opened. */
const legacyKey = (identifier: string) => `panel:quick-commands:${identifier}`;

function readLegacy(identifier: string): QuickCommand[] {
    try {
        const parsed: unknown = JSON.parse(localStorage.getItem(legacyKey(identifier)) ?? '[]');

        if (!Array.isArray(parsed)) {
            return [];
        }

        return parsed
            .filter((entry) => isObject(entry) && 'command' in entry && isString(entry.command))
            .map((entry: { label?: unknown; command: string }) => ({
                label: isString(entry.label) ? entry.label : entry.command,
                command: entry.command,
                confirm: false,
            }));
    } catch {
        return [];
    }
}

const commandLines = (command: string) =>
    command
        .split('\n')
        .map((line) => line.trim())
        .filter(Boolean);

interface EditorState {
    /** Null adds a new command. */
    readonly index: number | null;
    readonly label: string;
    readonly command: string;
    readonly confirm: boolean;
}

function CommandEditor({
    state,
    onClose,
    onSave,
}: {
    state: EditorState | null;
    onClose: () => void;
    onSave: (entry: QuickCommand) => void;
}) {
    const [label, setLabel] = useState('');
    const [command, setCommand] = useState('');
    const [confirm, setConfirm] = useState(false);

    useEffect(() => {
        if (state) {
            setLabel(state.label);
            setCommand(state.command);
            setConfirm(state.confirm);
        }
    }, [state]);

    const submit = (event: FormEvent) => {
        event.preventDefault();

        if (command.trim()) {
            onSave({
                label: label.trim() || commandLines(command)[0] || command.trim(),
                command: command.trim(),
                confirm,
            });
        }
    };

    return (
        <Dialog
            open={state !== null}
            onClose={onClose}
            title={state?.index === null ? __('Add a quick command') : __('Edit quick command')}
        >
            <form id='quick-command-form' onSubmit={submit} className='space-y-4'>
                <label className='block'>
                    <span className='mb-1.5 block text-sm font-medium'>{__('Button label')}</span>
                    <TextInput
                        value={label}
                        maxLength={32}
                        onChange={(event) => setLabel(event.currentTarget.value)}
                        placeholder={__('Shown on the button, e.g. Save the world')}
                    />
                </label>
                <label className='block'>
                    <span className='mb-1.5 block text-sm font-medium'>{__('Command')}</span>
                    <TextArea
                        value={command}
                        rows={4}
                        maxLength={2000}
                        spellCheck={false}
                        autoCapitalize='none'
                        autoCorrect='off'
                        onChange={(event) => setCommand(event.currentTarget.value)}
                        placeholder={'minecraft:save-all\nminecraft:say 伺服器已存檔'}
                        className='font-mono text-sm'
                    />
                    <span className='mt-1 block text-xs text-muted-foreground'>
                        {__('One command per line; several lines are sent one after another.')}
                    </span>
                </label>
                <Switch
                    controlPosition='end'
                    label={__('Ask before running')}
                    description={__(
                        'Shows the commands and asks for confirmation first. Use it for stop, restart or anything risky.'
                    )}
                    checked={confirm}
                    onChange={setConfirm}
                />
            </form>
            <Dialog.Footer>
                <Button.Text type='button' onClick={onClose}>
                    {__('Cancel')}
                </Button.Text>
                <Button type='submit' form='quick-command-form' disabled={!command.trim()}>
                    {__('Save')}
                </Button>
            </Dialog.Footer>
        </Dialog>
    );
}

/** The card needs the server's store; where a preview draws the console without one, it is left out. */
class Silent extends Component<{ children: ReactNode }, { failed: boolean }> {
    state = { failed: false };

    static getDerivedStateFromError() {
        return { failed: true };
    }

    render() {
        return this.state.failed ? null : this.props.children;
    }
}

/** The server's quick commands, saved at once and put back when the server refuses them. */
function useQuickCommandStore(uuid: string, enabled: boolean) {
    const queryClient = useQueryClient();
    const { data, isLoading } = useQuickCommands(uuid, enabled);

    const persist = async (next: QuickCommand[]) => {
        const previous = queryClient.getQueryData<QuickCommand[]>(quickCommandsQueryKey(uuid));

        queryClient.setQueryData(quickCommandsQueryKey(uuid), next);

        try {
            queryClient.setQueryData(quickCommandsQueryKey(uuid), await saveQuickCommands(uuid, next));
        } catch (error) {
            queryClient.setQueryData(quickCommandsQueryKey(uuid), previous);
            notifyHttpError(error, __('Unable to save the quick commands'));
        }
    };

    return { data, isLoading, persist: (next: QuickCommand[]) => void persist(next) };
}

/** Moves the commands an older version kept in this browser onto the server, once. */
function useLegacyMigration(
    identifier: string,
    data: readonly QuickCommand[] | undefined,
    canManage: boolean,
    persist: (next: QuickCommand[]) => void
) {
    const migrated = useRef(false);

    useEffect(() => {
        if (migrated.current || !data || !identifier || !canManage) {
            return;
        }

        migrated.current = true;

        const legacy = readLegacy(identifier);

        if (legacy.length === 0) {
            return;
        }

        if (data.length === 0) {
            persist(legacy.slice(0, MAX_QUICK_COMMANDS));
        }

        try {
            localStorage.removeItem(legacyKey(identifier));
        } catch {
            // Nothing else to do.
        }
        // `persist` only changes with the data this runs for once.
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [data, identifier]);
}

const iconButton =
    'inline-flex size-9 items-center justify-center rounded-md border border-border text-muted-foreground hover:text-foreground disabled:opacity-40 sm:size-7';

function TileControls({
    label,
    first,
    last,
    onMove,
    onRemove,
}: {
    label: string;
    first: boolean;
    last: boolean;
    onMove: (by: -1 | 1) => void;
    onRemove: () => void;
}) {
    return (
        <div className='mt-1 flex justify-end gap-1'>
            <button
                type='button'
                onClick={() => onMove(-1)}
                disabled={first}
                aria-label={__('Move {{name}} up', { name: label })}
                className={iconButton}
            >
                <ArrowUp className='size-3.5' />
            </button>
            <button
                type='button'
                onClick={() => onMove(1)}
                disabled={last}
                aria-label={__('Move {{name}} down', { name: label })}
                className={iconButton}
            >
                <ArrowDown className='size-3.5' />
            </button>
            <button
                type='button'
                onClick={onRemove}
                aria-label={__('Remove {{name}}', { name: label })}
                className={cn(iconButton, 'hover:border-destructive/60 hover:text-destructive')}
            >
                <Trash2 className='size-3.5' />
            </button>
        </div>
    );
}

function CommandTile({
    entry,
    editing,
    disabled,
    sent,
    onPress,
}: {
    entry: QuickCommand;
    editing: boolean;
    disabled: boolean;
    sent: boolean;
    onPress: () => void;
}) {
    return (
        <button
            type='button'
            disabled={disabled}
            onClick={onPress}
            title={entry.command}
            data-sent={sent ? '' : undefined}
            className={cn(
                'flex min-h-14 w-full min-w-0 flex-col items-start justify-center gap-0.5 rounded-lg border bg-background/40 px-3 py-2 text-left transition-colors',
                'hover:border-primary/60 hover:bg-primary/10 active:scale-[0.98] disabled:cursor-not-allowed disabled:opacity-50',
                editing ? 'border-dashed border-primary/50' : 'border-border',
                sent && 'border-success/70 bg-success/10'
            )}
        >
            <span className='flex w-full min-w-0 items-center gap-1.5'>
                <span className='min-w-0 flex-1 truncate text-sm font-medium text-foreground'>{entry.label}</span>
                {entry.confirm && (
                    <MessageSquareWarning
                        className='size-3.5 shrink-0 text-warning'
                        aria-label={__('Asks before running')}
                    />
                )}
            </span>
            <span className='w-full truncate font-mono text-xs text-muted-foreground'>
                {commandLines(entry.command).join(' ⏎ ')}
            </span>
        </button>
    );
}

function CardHeader({
    canManage,
    count,
    editing,
    onToggleEditing,
    onAdd,
}: {
    canManage: boolean;
    count: number;
    editing: boolean;
    onToggleEditing: () => void;
    onAdd: () => void;
}) {
    const full = count >= MAX_QUICK_COMMANDS;

    return (
        <header className='mb-3 flex items-center gap-2'>
            <Zap aria-hidden className='size-4 text-accent' />
            <h2 className='min-w-0 flex-1 truncate text-sm font-semibold text-foreground'>{__('Quick commands')}</h2>
            {canManage && count > 0 && (
                <Button.Text
                    size='xsmall'
                    aria-pressed={editing}
                    isSecondary={!editing}
                    onClick={onToggleEditing}
                    className='h-9 sm:h-8'
                >
                    {editing ? <Check className='mr-1 inline size-3.5' /> : <Pencil className='mr-1 inline size-3.5' />}
                    {editing ? __('Done') : __('Edit')}
                </Button.Text>
            )}
            {canManage && (
                <Button.Text
                    size='xsmall'
                    disabled={full}
                    title={full ? __('Up to {{count}} quick commands.', { count: MAX_QUICK_COMMANDS }) : undefined}
                    onClick={onAdd}
                    className='h-9 sm:h-8'
                >
                    <Plus className='mr-1 inline size-3.5' />
                    {__('Add')}
                </Button.Text>
            )}
        </header>
    );
}

function ConfirmRun({
    asking,
    onClose,
    onRun,
}: {
    asking: QuickCommand | null;
    onClose: () => void;
    onRun: (entry: QuickCommand) => void;
}) {
    return (
        <Dialog.Confirm
            open={asking !== null}
            onClose={onClose}
            title={__('Run {{name}}?', { name: asking?.label ?? '' })}
            confirm={__('Run')}
            onConfirmed={() => {
                if (asking) {
                    onRun(asking);
                }

                onClose();
            }}
        >
            <p className='mb-2 text-sm text-muted-foreground'>{__('These commands will be sent to the server:')}</p>
            <pre className='max-h-60 overflow-auto rounded-md bg-terminal p-3 font-mono text-xs whitespace-pre-wrap break-all text-terminal-foreground'>
                {asking ? commandLines(asking.command).join('\n') : ''}
            </pre>
        </Dialog.Confirm>
    );
}

const moved = (commands: readonly QuickCommand[], index: number, by: -1 | 1) => {
    const target = index + by;
    const next = [...commands];

    [next[index], next[target]] = [next[target]!, next[index]!];

    return next;
};

/** Sends a quick command's lines to the console one after another, and marks the button that sent them. */
function useCommandSender(allowed: boolean) {
    const connected = useSocketConnected();
    const socket = useSocketInstance();
    const [sent, setSent] = useState<number | null>(null);
    const canSend = allowed && connected && !!socket;

    const run = (entry: QuickCommand, index: number) => {
        const lines = commandLines(entry.command);

        if (!socket || !canSend || lines.length === 0) {
            return;
        }

        for (const [at, line] of lines.entries()) {
            setTimeout(() => socket.send(SocketRequest.SEND_COMMAND, line), at * LINE_GAP_MS);
        }

        setSent(index);
        setTimeout(() => setSent((current) => (current === index ? null : current)), 1200);
        toast.success(__('Sent {{label}}', { label: entry.label }));
    };

    return { canSend, sent, run };
}

function QuickCommands({ className }: { className?: string }) {
    const server = useCurrentServer();
    const uuid = server?.attributes.uuid ?? '';
    const [allowed, canManage] = usePermissions(['control.console', 'tools.quick-commands']);
    const { data, isLoading, persist } = useQuickCommandStore(uuid, allowed);
    const [editing, setEditing] = useState(false);
    const [editor, setEditor] = useState<EditorState | null>(null);
    const [asking, setAsking] = useState<QuickCommand | null>(null);
    const commands = data ?? [];
    const keys = stableKeys(commands, (entry) => `${entry.label}\n${entry.command}`);
    const { canSend, sent, run } = useCommandSender(allowed);

    useLegacyMigration(server?.attributes.identifier ?? '', data, canManage, persist);

    if (!allowed) {
        return null;
    }

    const press = (entry: QuickCommand, index: number) => {
        if (editing) {
            setEditor({ index, label: entry.label, command: entry.command, confirm: entry.confirm });
        } else if (entry.confirm) {
            setAsking(entry);
        } else {
            run(entry, index);
        }
    };

    const save = (entry: QuickCommand) => {
        const index = editor?.index ?? null;

        persist(
            index === null
                ? [...commands, entry].slice(0, MAX_QUICK_COMMANDS)
                : commands.map((current, at) => (at === index ? entry : current))
        );
        setEditor(null);
    };

    return (
        <section
            data-ui='quick-commands-card'
            aria-label={__('Quick commands')}
            className={cn('glass-panel rounded-xl border border-border bg-card/70 p-3 shadow-sm', className)}
        >
            <CardHeader
                canManage={canManage}
                count={commands.length}
                editing={editing}
                onToggleEditing={() => setEditing(!editing)}
                onAdd={() => setEditor({ index: null, label: '', command: '', confirm: false })}
            />

            {isLoading && <p className='py-4 text-center text-xs text-muted-foreground'>{__('Loading...')}</p>}

            {!isLoading && commands.length === 0 && (
                <p className='rounded-lg border border-dashed border-border px-3 py-5 text-center text-sm leading-relaxed text-muted-foreground'>
                    {__('Save the commands you use often as buttons, such as save-all or a broadcast message.')}
                </p>
            )}

            {commands.length > 0 && (
                <ul data-motion='stagger' className='grid grid-cols-2 gap-2 sm:grid-cols-3 lg:grid-cols-2'>
                    {commands.map((entry, index) => (
                        <li key={keys[index]} className='relative min-w-0'>
                            <CommandTile
                                entry={entry}
                                editing={editing}
                                disabled={!editing && !canSend}
                                sent={sent === index}
                                onPress={() => press(entry, index)}
                            />
                            {editing && (
                                <TileControls
                                    label={entry.label}
                                    first={index === 0}
                                    last={index === commands.length - 1}
                                    onMove={(by) => persist(moved(commands, index, by))}
                                    onRemove={() => persist(commands.filter((_, at) => at !== index))}
                                />
                            )}
                        </li>
                    ))}
                </ul>
            )}

            {!canSend && commands.length > 0 && !editing && (
                <p className='mt-2 text-xs text-muted-foreground'>
                    {__('Commands can be sent once the console is connected.')}
                </p>
            )}

            <CommandEditor state={editor} onClose={() => setEditor(null)} onSave={save} />
            <ConfirmRun
                asking={asking}
                onClose={() => setAsking(null)}
                onRun={(entry) => run(entry, commands.indexOf(entry))}
            />
        </section>
    );
}

/**
 * The server's quick commands, in a card of their own beside the console. They are stored with the
 * server, so they are the same on every device and for everyone who may use the console.
 */
export default function QuickCommandsCard(props: { className?: string }) {
    return (
        <Silent>
            <QuickCommands {...props} />
        </Silent>
    );
}

import {
    Component,
    useEffect,
    useMemo,
    useRef,
    useState,
    useSyncExternalStore,
    type FormEvent,
    type ReactNode,
} from 'react';
import { Download, Eraser, History, Palette, Plus, Search, Settings2, X, Zap } from 'lucide-react';
import { useCurrentServerIdentifier } from '@/api/server/queries';
import { __ } from '@/i18n';
import { cn } from '@/lib/cn';
import { isObject, isString } from '@/lib/objects';
import type { ServerConsoleCommand } from '@/views/server/console';
import { readStored, writeStored } from '../storage';
import { consoleLog, highlightEnabled, setHighlightEnabled } from './consoleLog';

interface QuickCommand {
    readonly label: string;
    readonly command: string;
}

const MAX_QUICK_COMMANDS = 12;
const MAX_MATCHES = 200;

function isQuickCommand<V>(entry: V): entry is V & QuickCommand {
    return (
        isObject(entry) && 'label' in entry && isString(entry.label) && 'command' in entry && isString(entry.command)
    );
}

function isQuickCommands<V>(value: V): value is V & QuickCommand[] {
    return Array.isArray(value) && value.every((entry) => isQuickCommand(entry));
}

const quickKey = (server: string) => `panel:quick-commands:${server}`;

const toolClass = (active = false) =>
    cn(
        'inline-flex h-7 items-center gap-1.5 rounded-sm px-2 text-xs transition-colors disabled:cursor-not-allowed disabled:opacity-50',
        active ? 'bg-primary/20 text-foreground' : 'text-muted-foreground hover:bg-muted hover:text-foreground'
    );

/** The panel's trigger, the first button in the wrapper, takes focus back when the panel goes away. */
const focusTrigger = (wrapper: HTMLDivElement | null) => wrapper?.querySelector<HTMLElement>('button')?.focus();

/** Closes a panel on a press outside it or on Escape. */
function useDismiss(open: boolean, close: () => void) {
    const ref = useRef<HTMLDivElement>(null);

    useEffect(() => {
        if (!open) {
            return;
        }

        const wrapper = ref.current;
        let focusedInside = wrapper?.contains(document.activeElement) ?? false;
        const onFocus = (event: FocusEvent) => {
            focusedInside = wrapper?.contains(event.target as Node) ?? false;
        };

        const onPointer = (event: PointerEvent) => {
            if (ref.current && !ref.current.contains(event.target as Node)) {
                close();
            }
        };

        const onKey = (event: KeyboardEvent) => {
            if (event.key !== 'Escape') {
                return;
            }

            if (wrapper?.contains(document.activeElement)) {
                focusTrigger(wrapper);
            }

            close();
        };

        document.addEventListener('pointerdown', onPointer);
        document.addEventListener('keydown', onKey);
        document.addEventListener('focusin', onFocus);

        return () => {
            document.removeEventListener('pointerdown', onPointer);
            document.removeEventListener('keydown', onKey);
            document.removeEventListener('focusin', onFocus);

            // Focus inside the panel is lost when it unmounts; hand it back to the trigger.
            queueMicrotask(() => {
                if (focusedInside && (!document.activeElement || document.activeElement === document.body)) {
                    focusTrigger(wrapper);
                }
            });
        };
    }, [open, close]);

    return ref;
}

function Popover({
    open,
    onClose,
    trigger,
    children,
    className,
}: {
    open: boolean;
    onClose: () => void;
    trigger: ReactNode;
    children: ReactNode;
    className?: string;
}) {
    const ref = useDismiss(open, onClose);

    return (
        <div ref={ref} className='relative'>
            {trigger}
            {open && (
                <div
                    data-ui='console-popover'
                    className={cn(
                        'absolute right-0 z-50 mt-1 rounded-md border border-border bg-popover p-2 text-popover-foreground shadow-xl backdrop-blur-xl',
                        className
                    )}
                >
                    {children}
                </div>
            )}
        </div>
    );
}

function Highlighted({ text, needle }: { text: string; needle: string }) {
    const index = text.toLowerCase().indexOf(needle);

    if (index < 0) {
        return text;
    }

    return (
        <>
            {text.slice(0, index)}
            <mark className='rounded-xs bg-warning/40 text-foreground'>{text.slice(index, index + needle.length)}</mark>
            {text.slice(index + needle.length)}
        </>
    );
}

function SearchPanel() {
    const [query, setQuery] = useState('');
    const version = useSyncExternalStore(consoleLog.subscribe, consoleLog.version);
    const needle = query.trim().toLowerCase();

    const matches = useMemo(() => {
        if (!needle) {
            return [];
        }

        const found: string[] = [];
        const lines = consoleLog.lines();

        for (let index = lines.length - 1; index >= 0 && found.length < MAX_MATCHES; index--) {
            if (lines[index]!.toLowerCase().includes(needle)) {
                found.push(lines[index]!);
            }
        }

        return found.reverse();
        // `version` changes whenever new output arrives.
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [needle, version]);

    return (
        <div className='w-[min(36rem,calc(100vw-2rem))]'>
            <input
                autoFocus
                type='search'
                value={query}
                onChange={(event) => setQuery(event.currentTarget.value)}
                placeholder={__('Search the console output...')}
                aria-label={__('Search the console output')}
                className='h-8 w-full rounded-sm border border-input-border bg-input px-2 text-sm text-foreground outline-hidden focus:border-ring'
            />
            {needle && (
                <>
                    <p className='mt-2 text-xs text-muted-foreground'>
                        {matches.length >= MAX_MATCHES
                            ? __('Showing the latest {{count}} matching lines.', { count: MAX_MATCHES })
                            : __('{{count}} matching lines', { count: matches.length })}
                    </p>
                    <ol className='mt-1 max-h-72 overflow-auto rounded-sm bg-terminal p-2 font-mono text-xs text-terminal-foreground'>
                        {matches.map((line, index) => (
                            <li key={index} className='break-all whitespace-pre-wrap'>
                                <Highlighted text={line} needle={needle} />
                            </li>
                        ))}
                    </ol>
                </>
            )}
        </div>
    );
}

function download(server: string) {
    const stamp = new Date().toISOString().replaceAll(/[:T]/g, '-').slice(0, 19);
    const blob = new Blob([`${consoleLog.lines().join('\n')}\n`], { type: 'text/plain;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');

    link.href = url;
    link.download = `${server || 'server'}-console-${stamp}.log`;
    document.body.appendChild(link);
    link.click();
    link.remove();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
}

/** The toolbar needs the server's store; where a preview draws the console without one, it is left out. */
class Silent extends Component<{ children: ReactNode }, { failed: boolean }> {
    state = { failed: false };

    static getDerivedStateFromError() {
        return { failed: true };
    }

    render() {
        return this.state.failed ? null : this.props.children;
    }
}

export default function ConsoleToolbar(props: { command: ServerConsoleCommand }) {
    return (
        <Silent>
            <Toolbar {...props} />
        </Silent>
    );
}

/**
 * Tools above the console: quick command buttons, the command history, searching the output,
 * colouring errors and warnings, downloading the output and clearing the screen.
 */
function Toolbar({ command }: { command: ServerConsoleCommand }) {
    const server = useCurrentServerIdentifier() ?? '';
    const [quick, setQuick] = useState<QuickCommand[]>(() =>
        readStored<QuickCommand[]>(quickKey(server), [], isQuickCommands)
    );
    const [editing, setEditing] = useState(false);
    const [panel, setPanel] = useState<'history' | 'search' | null>(null);
    const [label, setLabel] = useState('');
    const [text, setText] = useState('');
    const highlight = useSyncExternalStore(consoleLog.subscribe, highlightEnabled);
    const close = useMemo(() => () => setPanel(null), []);
    const canSend = command.allowed && !command.disabled;

    useEffect(() => setQuick(readStored<QuickCommand[]>(quickKey(server), [], isQuickCommands)), [server]);

    const saveQuick = (next: QuickCommand[]) => {
        setQuick(next);
        writeStored(quickKey(server), next);
    };

    const addQuick = (event: FormEvent) => {
        event.preventDefault();
        const value = text.trim();

        if (!value || quick.length >= MAX_QUICK_COMMANDS) {
            return;
        }

        saveQuick([...quick, { label: label.trim() || value, command: value }]);
        setLabel('');
        setText('');
    };

    const send = (value: string) => {
        if (canSend) {
            command.send(value);
        }
    };

    return (
        <div className='mb-1 flex flex-col gap-1 rounded-t-sm bg-terminal/70 px-2 py-1'>
            <div className='flex flex-wrap items-center gap-1'>
                {command.allowed && (
                    <>
                        <Zap className='size-3.5 text-muted-foreground' aria-hidden />
                        {quick.length === 0 && !editing && (
                            <span className='text-xs text-muted-foreground'>{__('No quick commands yet.')}</span>
                        )}
                        {quick.map((entry, index) => (
                            <span key={`${entry.command}-${index}`} className='inline-flex items-center'>
                                <button
                                    type='button'
                                    disabled={!canSend}
                                    title={entry.command}
                                    onClick={() => send(entry.command)}
                                    className='h-7 max-w-40 truncate rounded-sm border border-border bg-card px-2 text-xs text-foreground transition-colors hover:border-primary/60 disabled:opacity-50'
                                >
                                    {entry.label}
                                </button>
                                {editing && (
                                    <button
                                        type='button'
                                        aria-label={__('Remove {{name}}', { name: entry.label })}
                                        onClick={() => saveQuick(quick.filter((_, at) => at !== index))}
                                        className='ml-0.5 text-muted-foreground hover:text-destructive'
                                    >
                                        <X className='size-3.5' />
                                    </button>
                                )}
                            </span>
                        ))}
                        <button
                            type='button'
                            aria-pressed={editing}
                            onClick={() => setEditing(!editing)}
                            className={toolClass(editing)}
                            title={__('Edit quick commands')}
                        >
                            {editing ? <Settings2 className='size-3.5' /> : <Plus className='size-3.5' />}
                            <span className='hidden sm:inline'>{editing ? __('Done') : __('Quick command')}</span>
                        </button>
                    </>
                )}
                <div className='ml-auto flex items-center gap-0.5'>
                    {command.allowed && (
                        <Popover
                            open={panel === 'history'}
                            onClose={close}
                            className='w-72'
                            trigger={
                                <button
                                    type='button'
                                    aria-expanded={panel === 'history'}
                                    onClick={() => setPanel(panel === 'history' ? null : 'history')}
                                    className={toolClass(panel === 'history')}
                                    title={__('Command history')}
                                >
                                    <History className='size-3.5' />
                                    <span className='hidden md:inline'>{__('History')}</span>
                                </button>
                            }
                        >
                            {command.history.length === 0 ? (
                                <p className='p-2 text-xs text-muted-foreground'>{__('No commands sent yet.')}</p>
                            ) : (
                                <ul className='max-h-64 overflow-auto'>
                                    {command.history.map((entry, index) => (
                                        <li key={`${entry}-${index}`}>
                                            <button
                                                type='button'
                                                onClick={() => {
                                                    command.setValue(entry);
                                                    close();
                                                }}
                                                className='w-full truncate rounded-sm px-2 py-1 text-left font-mono text-xs hover:bg-muted'
                                            >
                                                {entry}
                                            </button>
                                        </li>
                                    ))}
                                </ul>
                            )}
                        </Popover>
                    )}
                    <Popover
                        open={panel === 'search'}
                        onClose={close}
                        trigger={
                            <button
                                type='button'
                                aria-expanded={panel === 'search'}
                                onClick={() => setPanel(panel === 'search' ? null : 'search')}
                                className={toolClass(panel === 'search')}
                                title={__('Search output')}
                            >
                                <Search className='size-3.5' />
                                <span className='hidden md:inline'>{__('Search')}</span>
                            </button>
                        }
                    >
                        <SearchPanel />
                    </Popover>
                    <button
                        type='button'
                        aria-pressed={highlight}
                        onClick={() => setHighlightEnabled(!highlight)}
                        className={toolClass(highlight)}
                        title={__('Colour error and warning lines')}
                    >
                        <Palette className='size-3.5' />
                        <span className='hidden md:inline'>{__('Highlight')}</span>
                    </button>
                    <button
                        type='button'
                        onClick={() => download(server)}
                        className={toolClass()}
                        title={__('Download log')}
                    >
                        <Download className='size-3.5' />
                        <span className='hidden md:inline'>{__('Download')}</span>
                    </button>
                    <button
                        type='button'
                        onClick={() => consoleLog.clear()}
                        className={toolClass()}
                        title={__('Clear screen')}
                    >
                        <Eraser className='size-3.5' />
                        <span className='hidden md:inline'>{__('Clear')}</span>
                    </button>
                </div>
            </div>
            {editing && command.allowed && (
                <form onSubmit={addQuick} className='flex flex-wrap items-center gap-1 pb-1'>
                    <input
                        value={label}
                        onChange={(event) => setLabel(event.currentTarget.value)}
                        maxLength={24}
                        placeholder={__('Label (optional)')}
                        aria-label={__('Label (optional)')}
                        className='h-7 w-32 rounded-sm border border-input-border bg-input px-2 text-xs text-foreground outline-hidden focus:border-ring'
                    />
                    <input
                        value={text}
                        onChange={(event) => setText(event.currentTarget.value)}
                        maxLength={255}
                        placeholder={__('Command, e.g. say Hello')}
                        aria-label={__('Command')}
                        className='h-7 min-w-40 flex-1 rounded-sm border border-input-border bg-input px-2 font-mono text-xs text-foreground outline-hidden focus:border-ring'
                    />
                    <button
                        type='submit'
                        disabled={!text.trim() || quick.length >= MAX_QUICK_COMMANDS}
                        className={toolClass(true)}
                    >
                        <Plus className='size-3.5' />
                        {__('Add')}
                    </button>
                    {quick.length >= MAX_QUICK_COMMANDS && (
                        <span className='text-xs text-muted-foreground'>
                            {__('Up to {{count}} quick commands.', { count: MAX_QUICK_COMMANDS })}
                        </span>
                    )}
                </form>
            )}
        </div>
    );
}

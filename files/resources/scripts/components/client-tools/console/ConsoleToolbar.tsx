import {
    Component,
    useEffect,
    useLayoutEffect,
    useMemo,
    useRef,
    useState,
    useSyncExternalStore,
    type FormEvent,
    type ReactNode,
} from 'react';
import { Download, Eraser, History, Palette, Plus, Search, X } from 'lucide-react';
import { useCurrentServerIdentifier } from '@/api/server/queries';
import { __ } from '@/i18n';
import { cn } from '@/lib/cn';
import { motionAllowed } from '@/lib/motion';
import { isMinecraftServer } from '@/lib/minecraft';
import { isObject, isString } from '@/lib/objects';
import type { ServerConsoleCommand } from '@/views/server/console';
import { useLoadedServer } from '@/views/server/loadedServer';
import { readStored, writeStored } from '../storage';
import {
    classifyLines,
    consoleFilter,
    consoleLog,
    highlightEnabled,
    setHighlightEnabled,
    type ConsoleFilter,
    type ConsoleLineKind,
} from './consoleLog';

interface QuickCommand {
    readonly label: string;
    readonly command: string;
}

const MAX_QUICK_COMMANDS = 12;
const MAX_MATCHES = 200;
/** The filtered view shows the newest lines of its kind, up to this many. */
const MAX_FILTERED = 1_000;

function isQuickCommand<V>(entry: V): entry is V & QuickCommand {
    return (
        isObject(entry) && 'label' in entry && isString(entry.label) && 'command' in entry && isString(entry.command)
    );
}

function isQuickCommands<V>(value: V): value is V & QuickCommand[] {
    return Array.isArray(value) && value.every((entry) => isQuickCommand(entry));
}

const quickKey = (server: string) => `panel:quick-commands:${server}`;

const iconClass = (active = false) =>
    cn(
        'inline-flex size-8 items-center justify-center rounded-md border transition-colors disabled:cursor-not-allowed disabled:opacity-50',
        active
            ? 'border-primary/50 bg-primary/20 text-foreground'
            : 'border-border bg-card/60 text-muted-foreground hover:border-primary/50 hover:text-foreground'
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
                const active = document.activeElement;
                // The panel stays on screen while it animates closed, so focus may still sit in it.
                const stranded = !active || active === document.body || active.closest('[data-ui="console-popover"]');

                if (focusedInside && stranded) {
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
    above = false,
}: {
    open: boolean;
    onClose: () => void;
    trigger: ReactNode;
    children: ReactNode;
    className?: string;
    /** Opens upwards, for triggers at the bottom of the console. */
    above?: boolean;
}) {
    const ref = useDismiss(open, onClose);
    // Kept on screen after closing until its closing animation ends.
    const [present, setPresent] = useState(open);

    if (open && !present) {
        setPresent(true);
    } else if (!open && present && !motionAllowed()) {
        setPresent(false);
    }

    return (
        <div ref={ref} className='relative'>
            {trigger}
            {present && (
                <div
                    data-ui='console-popover'
                    data-state={open ? 'open' : 'closed'}
                    data-side={above ? 'top' : 'bottom'}
                    inert={!open}
                    onAnimationEnd={(event) => {
                        if (!open && event.target === event.currentTarget) {
                            setPresent(false);
                        }
                    }}
                    className={cn(
                        'absolute z-50 rounded-md border border-border bg-popover p-2 text-popover-foreground shadow-xl backdrop-blur-xl',
                        above ? 'bottom-full left-0 mb-1' : 'right-0 mt-1',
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

/** The console tools need the server's store; where a preview draws the console without one, they are left out. */
class Silent extends Component<{ children: ReactNode }, { failed: boolean }> {
    state = { failed: false };

    static getDerivedStateFromError() {
        return { failed: true };
    }

    render() {
        return this.state.failed ? null : this.props.children;
    }
}

/** Chat lines are only told apart on Minecraft servers. */
const useChatAvailable = () => isMinecraftServer(useLoadedServer().attributes);

/** The kinds of the lines in the console, recounted as output arrives. */
function useLineKinds(chat: boolean): readonly ConsoleLineKind[] {
    const version = useSyncExternalStore(consoleLog.subscribe, consoleLog.version);

    // `version` changes whenever new output arrives.
    // eslint-disable-next-line react-hooks/exhaustive-deps
    return useMemo(() => classifyLines(consoleLog.lines(), chat), [version, chat]);
}

export default function ConsoleToolbar(props: { command: ServerConsoleCommand }) {
    return (
        <Silent>
            <Toolbar {...props} />
        </Silent>
    );
}

const countClass = {
    all: 'bg-muted text-muted-foreground',
    warning: 'bg-warning/15 text-warning',
    error: 'bg-destructive/15 text-destructive',
    chat: 'bg-accent/15 text-accent',
} satisfies Record<ConsoleFilter, string>;

/**
 * Above the console: tabs that show all the output or only its warnings, errors or (on Minecraft)
 * chat, each with a count; then the command history, searching the output, colouring errors and
 * warnings, downloading the output and clearing the screen.
 */
function Toolbar({ command }: { command: ServerConsoleCommand }) {
    const server = useCurrentServerIdentifier() ?? '';
    const chat = useChatAvailable();
    const kinds = useLineKinds(chat);
    const active = useSyncExternalStore(consoleLog.subscribe, consoleFilter.get);
    const highlight = useSyncExternalStore(consoleLog.subscribe, highlightEnabled);
    const [panel, setPanel] = useState<'history' | 'search' | null>(null);
    const close = useMemo(() => () => setPanel(null), []);

    // Back to everything when chat is not available here, and when the console goes away.
    useEffect(() => {
        if (!chat && consoleFilter.get() === 'chat') {
            consoleFilter.set('all');
        }
    }, [chat]);
    useEffect(() => () => consoleFilter.set('all'), []);

    const counts = useMemo(() => {
        const found = { all: kinds.length, warning: 0, error: 0, chat: 0 };

        for (const kind of kinds) {
            if (kind === 'warning' || kind === 'error' || kind === 'chat') {
                found[kind] += 1;
            }
        }

        return found;
    }, [kinds]);

    const tabs: { key: ConsoleFilter; label: string }[] = [
        { key: 'all', label: __('All') },
        { key: 'warning', label: __('Warnings') },
        { key: 'error', label: __('Errors') },
        ...(chat ? [{ key: 'chat' as const, label: __('Chat') }] : []),
    ];

    return (
        <div
            data-ui='console-toolbar'
            className='flex flex-wrap items-center justify-between gap-2 border-b border-border bg-terminal/70 px-2 py-1.5'
        >
            <div role='tablist' aria-label={__('Console output')} className='flex min-w-0 gap-1 overflow-x-auto'>
                {tabs.map(({ key, label }) => (
                    <button
                        key={key}
                        type='button'
                        role='tab'
                        aria-selected={active === key}
                        onClick={() => consoleFilter.set(key)}
                        className={cn(
                            'inline-flex h-8 shrink-0 items-center gap-1.5 rounded-md px-2.5 text-xs transition-colors',
                            active === key
                                ? 'bg-muted text-foreground'
                                : 'text-muted-foreground hover:bg-muted/60 hover:text-foreground'
                        )}
                    >
                        {label}
                        <span className={cn('rounded-sm px-1.5 font-mono text-xs tabular-nums', countClass[key])}>
                            {counts[key]}
                        </span>
                    </button>
                ))}
            </div>
            <div className='ml-auto flex items-center gap-1'>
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
                                className={iconClass(panel === 'history')}
                                title={__('Command history')}
                                aria-label={__('Command history')}
                            >
                                <History className='size-4' />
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
                            className={iconClass(panel === 'search')}
                            title={__('Search output')}
                            aria-label={__('Search output')}
                        >
                            <Search className='size-4' />
                        </button>
                    }
                >
                    <SearchPanel />
                </Popover>
                <button
                    type='button'
                    aria-pressed={highlight}
                    onClick={() => setHighlightEnabled(!highlight)}
                    className={iconClass(highlight)}
                    title={__('Colour error and warning lines')}
                    aria-label={__('Colour error and warning lines')}
                >
                    <Palette className='size-4' />
                </button>
                <button
                    type='button'
                    onClick={() => download(server)}
                    className={iconClass()}
                    title={__('Download log')}
                    aria-label={__('Download log')}
                >
                    <Download className='size-4' />
                </button>
                <button
                    type='button'
                    onClick={() => consoleLog.clear()}
                    className={iconClass()}
                    title={__('Clear screen')}
                    aria-label={__('Clear screen')}
                >
                    <Eraser className='size-4' />
                </button>
            </div>
        </div>
    );
}

/** The quick command buttons beside the command line, and the panel to add and remove them. */
export function ConsoleQuickCommands(props: { command: ServerConsoleCommand }) {
    return (
        <Silent>
            <QuickCommands {...props} />
        </Silent>
    );
}

function QuickCommands({ command }: { command: ServerConsoleCommand }) {
    const server = useCurrentServerIdentifier() ?? '';
    const [quick, setQuick] = useState<QuickCommand[]>(() =>
        readStored<QuickCommand[]>(quickKey(server), [], isQuickCommands)
    );
    const [editing, setEditing] = useState(false);
    const [label, setLabel] = useState('');
    const [text, setText] = useState('');
    const close = useMemo(() => () => setEditing(false), []);
    const canSend = command.allowed && !command.disabled;

    useEffect(() => setQuick(readStored<QuickCommand[]>(quickKey(server), [], isQuickCommands)), [server]);

    if (!command.allowed) {
        return null;
    }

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

    return (
        <div data-ui='console-quick-commands' className='flex min-w-0 flex-wrap items-center gap-1'>
            {quick.length === 0 && (
                <span className='px-1 text-xs text-muted-foreground'>{__('No quick commands yet.')}</span>
            )}
            {quick.map((entry, index) => (
                <button
                    key={`${entry.command}-${index}`}
                    type='button'
                    disabled={!canSend}
                    title={entry.command}
                    onClick={() => command.send(entry.command)}
                    className='h-8 max-w-40 truncate rounded-md border border-border bg-card px-2.5 font-mono text-xs text-foreground transition-colors hover:border-primary/60 disabled:opacity-50'
                >
                    {entry.label}
                </button>
            ))}
            <Popover
                open={editing}
                onClose={close}
                above
                className='w-[min(24rem,calc(100vw-2rem))]'
                trigger={
                    <button
                        type='button'
                        aria-expanded={editing}
                        onClick={() => setEditing(!editing)}
                        className={cn(iconClass(editing), 'border-dashed')}
                        title={__('Edit quick commands')}
                        aria-label={__('Edit quick commands')}
                    >
                        <Plus className='size-4' />
                    </button>
                }
            >
                {quick.length > 0 && (
                    <ul className='mb-2 max-h-48 overflow-auto'>
                        {quick.map((entry, index) => (
                            <li key={`${entry.command}-${index}`} className='flex items-center gap-2 px-1 py-0.5'>
                                <span className='min-w-0 flex-1 truncate text-xs'>
                                    {entry.label}
                                    {entry.label !== entry.command && (
                                        <span className='ml-2 font-mono text-muted-foreground'>{entry.command}</span>
                                    )}
                                </span>
                                <button
                                    type='button'
                                    aria-label={__('Remove {{name}}', { name: entry.label })}
                                    onClick={() => saveQuick(quick.filter((_, at) => at !== index))}
                                    className='text-muted-foreground hover:text-destructive'
                                >
                                    <X className='size-3.5' />
                                </button>
                            </li>
                        ))}
                    </ul>
                )}
                <form onSubmit={addQuick} className='flex flex-wrap items-center gap-1'>
                    <input
                        value={label}
                        onChange={(event) => setLabel(event.currentTarget.value)}
                        maxLength={24}
                        placeholder={__('Label (optional)')}
                        aria-label={__('Label (optional)')}
                        className='h-8 w-28 rounded-sm border border-input-border bg-input px-2 text-xs text-foreground outline-hidden focus:border-ring'
                    />
                    <input
                        autoFocus
                        value={text}
                        onChange={(event) => setText(event.currentTarget.value)}
                        maxLength={255}
                        placeholder={__('Command, e.g. say Hello')}
                        aria-label={__('Command')}
                        className='h-8 min-w-32 flex-1 rounded-sm border border-input-border bg-input px-2 font-mono text-xs text-foreground outline-hidden focus:border-ring'
                    />
                    <button
                        type='submit'
                        disabled={!text.trim() || quick.length >= MAX_QUICK_COMMANDS}
                        className={cn(iconClass(true), 'w-auto gap-1 px-2 text-xs')}
                    >
                        <Plus className='size-3.5' />
                        {__('Add')}
                    </button>
                </form>
                {quick.length >= MAX_QUICK_COMMANDS && (
                    <p className='mt-1 text-xs text-muted-foreground'>
                        {__('Up to {{count}} quick commands.', { count: MAX_QUICK_COMMANDS })}
                    </p>
                )}
            </Popover>
        </div>
    );
}

/** Over the terminal while a tab other than "All" is picked: only the lines of that kind, live. */
export function ConsoleFilteredOutput() {
    return (
        <Silent>
            <FilteredOutput />
        </Silent>
    );
}

// Warnings and errors keep the stripe and tint the terminal colouring uses; a stack trace is indented
// under its error.
const kindClass = {
    info: 'border-transparent',
    warning: 'border-warning/70 bg-warning/5 text-warning',
    error: 'border-destructive/80 bg-destructive/10 text-destructive',
    trace: 'border-destructive/35 pl-8 text-destructive/80',
    chat: 'border-transparent text-accent',
} satisfies Record<ConsoleLineKind, string>;

function FilteredOutput() {
    const chat = useChatAvailable();
    const kinds = useLineKinds(chat);
    const active = useSyncExternalStore(consoleLog.subscribe, consoleFilter.get);
    const listRef = useRef<HTMLDivElement>(null);
    const pinned = useRef(true);

    const shown = useMemo(() => {
        if (active === 'all') {
            return [];
        }

        const lines = consoleLog.lines();
        const found: { line: string; kind: ConsoleLineKind }[] = [];

        for (const [index, kind] of kinds.entries()) {
            // A stack trace stays with its error.
            if (kind === active || (active === 'error' && kind === 'trace')) {
                found.push({ line: lines[index]!, kind });
            }
        }

        return found.slice(-MAX_FILTERED);
    }, [kinds, active]);

    // Follow new lines while the reader is at the bottom, as the terminal does.
    useLayoutEffect(() => {
        const list = listRef.current;

        if (list && pinned.current) {
            list.scrollTop = list.scrollHeight;
        }
    }, [shown]);

    if (active === 'all') {
        return null;
    }

    return (
        <div
            ref={listRef}
            data-ui='console-filtered'
            onScroll={(event) => {
                const list = event.currentTarget;

                pinned.current = list.scrollHeight - list.scrollTop - list.clientHeight < 32;
            }}
            className='absolute inset-0 z-[5] overflow-auto bg-terminal py-2 font-mono text-sm text-terminal-foreground'
        >
            {shown.length === 0 ? (
                <p className='p-6 text-center font-sans text-sm text-muted-foreground'>
                    {__('No lines of this kind yet.')}
                </p>
            ) : (
                <ol>
                    {shown.map(({ line, kind }, index) => (
                        <li
                            key={index}
                            data-kind={kind}
                            className={cn('border-l-2 px-3 whitespace-pre-wrap break-all', kindClass[kind])}
                        >
                            {line}
                        </li>
                    ))}
                </ol>
            )}
        </div>
    );
}

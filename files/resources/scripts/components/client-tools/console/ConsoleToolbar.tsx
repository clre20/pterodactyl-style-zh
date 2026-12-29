import { Component, useEffect, useMemo, useRef, useState, useSyncExternalStore, type ReactNode } from 'react';
import { toast } from 'sonner';
import { Copy, Download, Eraser, History, Maximize2, Minimize2, Search, ZoomIn, ZoomOut } from 'lucide-react';
import { useCurrentServerIdentifier } from '@/api/server/queries';
import { __ } from '@/i18n';
import { cn } from '@/lib/cn';
import { stableKeys } from '@/lib/stableKeys';
import { motionAllowed } from '@/lib/motion';
import type { ServerConsoleCommand } from '@/views/server/console';
import { consoleLog } from './consoleLog';
import { consoleView, FONT_SCALES } from './consoleView';

const MAX_MATCHES = 200;

const iconClass = (active = false) =>
    cn(
        // 40px on touch screens, the smallest comfortable target; 32px with a mouse.
        'inline-flex size-10 shrink-0 items-center justify-center rounded-md border transition-colors disabled:cursor-not-allowed disabled:opacity-50 sm:size-8',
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
    const matchKeys = stableKeys(matches, (line) => line);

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
                            <li key={matchKeys[index]} className='break-all whitespace-pre-wrap'>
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

/** Copies the selected text, or else every line of the output. */
async function copyOutput() {
    const selection = consoleLog.selection();
    const lines = consoleLog.lines();
    const text = selection || lines.join('\n');
    const count = selection ? selection.split('\n').length : lines.length;

    if (!text) {
        toast.info(__('There is nothing to copy yet.'));

        return;
    }

    try {
        await navigator.clipboard.writeText(text);
        toast.success(selection ? __('Copied the selected text.') : __('Copied {{count}} lines.', { count }));
    } catch {
        toast.error(__('The browser did not allow copying. Select the text and press Ctrl+C instead.'));
    }
}

/** While the console fills the window: Escape closes it, and the page behind it stays still. */
function useExpandedFrame(expanded: boolean) {
    useEffect(() => {
        if (!expanded) {
            return;
        }

        const onKey = (event: KeyboardEvent) => {
            // An open panel of the toolbar closes first.
            if (event.key === 'Escape' && !document.querySelector('[data-ui="console-popover"][data-state="open"]')) {
                consoleView.setExpanded(false);
            }
        };

        const root = document.documentElement;

        // console.css lifts the frame out of the page's animated, blurred containers while this is set.
        root.dataset.consoleExpanded = '';
        document.addEventListener('keydown', onKey);

        return () => {
            delete root.dataset.consoleExpanded;
            document.removeEventListener('keydown', onKey);
        };
    }, [expanded]);

    // Leaving the page leaves the window as it was.
    useEffect(() => () => consoleView.setExpanded(false), []);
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

/**
 * Above the console: the text size, the command history, searching, copying and downloading the
 * output, clearing the screen and filling the window.
 */
function Toolbar({ command }: { command: ServerConsoleCommand }) {
    const server = useCurrentServerIdentifier() ?? '';
    const scaleIndex = useSyncExternalStore(consoleView.subscribe, consoleView.scaleIndex);
    const expanded = useSyncExternalStore(consoleView.subscribe, consoleView.expanded);
    const percent = Math.round((FONT_SCALES[scaleIndex] ?? 1) * 100);
    const [panel, setPanel] = useState<'history' | 'search' | null>(null);
    const close = useMemo(() => () => setPanel(null), []);
    const historyKeys = stableKeys(command.history, (entry) => entry);

    useExpandedFrame(expanded);

    return (
        <div
            data-ui='console-toolbar'
            className='flex flex-wrap items-center justify-between gap-2 border-b border-border bg-terminal/70 px-2 py-1.5'
        >
            <div className='flex w-full flex-wrap items-center justify-between gap-1 sm:ml-auto sm:w-auto sm:justify-end'>
                <div
                    role='group'
                    aria-label={__('Text size')}
                    className='flex items-center rounded-md border border-border bg-card/60'
                >
                    <button
                        type='button'
                        onClick={() => consoleView.zoom(-1)}
                        disabled={scaleIndex === 0}
                        className={cn(iconClass(), 'border-0 bg-transparent')}
                        title={__('Smaller text')}
                        aria-label={__('Smaller text')}
                    >
                        <ZoomOut className='size-4' />
                    </button>
                    <button
                        type='button'
                        onClick={() => consoleView.zoom(0)}
                        className='h-10 min-w-11 px-1 font-mono text-xs tabular-nums text-muted-foreground hover:text-foreground sm:h-8'
                        title={__('Reset the text size')}
                        aria-label={__('Text size {{percent}}%. Reset the text size', { percent })}
                    >
                        {percent}%
                    </button>
                    <button
                        type='button'
                        onClick={() => consoleView.zoom(1)}
                        disabled={scaleIndex === FONT_SCALES.length - 1}
                        className={cn(iconClass(), 'border-0 bg-transparent')}
                        title={__('Larger text')}
                        aria-label={__('Larger text')}
                    >
                        <ZoomIn className='size-4' />
                    </button>
                </div>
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
                                    <li key={historyKeys[index]}>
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
                    onClick={() => void copyOutput()}
                    className={iconClass()}
                    title={__('Copy the output')}
                    aria-label={__('Copy the output')}
                >
                    <Copy className='size-4' />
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
                <button
                    type='button'
                    aria-pressed={expanded}
                    onClick={() => consoleView.setExpanded(!expanded)}
                    className={iconClass(expanded)}
                    title={expanded ? __('Exit full window') : __('Fill the window')}
                    aria-label={expanded ? __('Exit full window') : __('Fill the window')}
                >
                    {expanded ? <Minimize2 className='size-4' /> : <Maximize2 className='size-4' />}
                </button>
            </div>
        </div>
    );
}

export default function ConsoleToolbar(props: { command: ServerConsoleCommand }) {
    return (
        <Silent>
            <Toolbar {...props} />
        </Silent>
    );
}

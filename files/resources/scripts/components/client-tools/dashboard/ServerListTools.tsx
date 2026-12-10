import { Fragment, useMemo, useState, type ReactNode } from 'react';
import { ChartLine, ChevronDown, HardDrive, LayoutGrid, LayoutList, Pin, Search, X } from 'lucide-react';
import { __ } from '@/i18n';
import { cn } from '@/lib/cn';
import { mbToBytes } from '@/lib/formatters';
import Collapse from '@/components/elements/Collapse';
import SlidingIndicator from '@/components/elements/SlidingIndicator';
import type { ServerListItem } from '@/views/dashboard';
import { isBoolean, isStringArray, oneOf, readStored, writeStored, type StoredGuard } from '../storage';
import ServerTrend, { stopRowNavigation } from './ServerTrend';

/** Rows of a list, or cards of a grid. */
export type ServerListViewMode = 'list' | 'card';

const PINNED_KEY = 'panel:dashboard:pinned';
const VIEW_KEY = 'panel:dashboard:view';
const GROUP_KEY = 'panel:dashboard:group-by-node';

/** A preference kept in this browser. */
function useStoredState<T>(key: string, fallback: T, valid: StoredGuard<T>) {
    const [value, setValue] = useState<T>(() => readStored(key, fallback, valid));

    const update = (next: T) => {
        setValue(next);
        writeStored(key, next);
    };

    return [value, update] as const;
}

const matches = (item: ServerListItem, needle: string): boolean =>
    [item.name, item.description, item.address, item.identifier, item.server.attributes.node]
        .filter((field): field is string => !!field)
        .some((field) => field.toLowerCase().includes(needle));

const rowButton =
    'inline-flex size-7 shrink-0 items-center justify-center rounded-md transition-[color,background-color,opacity] hover:bg-muted focus-visible:outline-2 focus-visible:outline-ring';

/** Hidden until the row is hovered or focused where a pointer can hover; touch screens always show it. */
const revealOnHover =
    '[@media(hover:hover)]:opacity-0 [@media(hover:hover)]:group-hover:opacity-100 [@media(hover:hover)]:group-focus-visible:opacity-100 [@media(hover:hover)]:focus-visible:opacity-100';

function PinButton({ pinned, onToggle }: { pinned: boolean; onToggle: () => void }) {
    const label = pinned ? __('Unpin server') : __('Pin server');

    return (
        <button
            type='button'
            aria-pressed={pinned}
            aria-label={label}
            title={label}
            onClick={(event) => {
                stopRowNavigation(event);
                onToggle();
            }}
            className={cn(
                rowButton,
                pinned
                    ? 'text-warning hover:text-warning/80'
                    : cn('text-muted-foreground hover:text-foreground', revealOnHover)
            )}
        >
            <Pin className={cn('size-4', pinned && 'fill-current')} />
        </button>
    );
}

function TrendButton({ open, onToggle }: { open: boolean; onToggle: () => void }) {
    const label = open ? __('Hide trend') : __('Show trend');

    return (
        <button
            type='button'
            aria-expanded={open}
            aria-label={label}
            title={label}
            onClick={(event) => {
                stopRowNavigation(event);
                onToggle();
            }}
            className={cn(
                rowButton,
                'w-auto gap-0.5 px-1.5',
                open ? 'bg-muted text-foreground' : 'text-muted-foreground hover:text-foreground'
            )}
        >
            <ChartLine className='size-4' />
            <ChevronDown className={cn('size-3 transition-transform', open && 'rotate-180')} />
        </button>
    );
}

/** The trend line a row opens on demand, with the server's node. */
function TrendPanel({ item }: { item: ServerListItem }) {
    return (
        <div className='mt-3 flex w-full flex-col gap-2 border-t border-border/60 pt-3 sm:flex-row sm:items-center sm:gap-4'>
            <span className='min-w-0 truncate text-xs text-muted-foreground'>
                <HardDrive className='mr-1 inline size-3.5 align-[-2px]' />
                {item.server.attributes.node}
            </span>
            <ServerTrend
                uuid={item.uuid}
                live={item.live}
                cpuLimit={item.server.attributes.limits.cpu}
                memoryLimit={mbToBytes(item.server.attributes.limits.memory)}
                className='w-full sm:ml-auto sm:max-w-md'
            />
        </div>
    );
}

/** What the list hands a row to place: its buttons and, while open, its trend line. */
export interface ServerRowTools {
    /** The pin and trend buttons, for the row's edge. */
    readonly actions: ReactNode;
    /** The trend panel, for under the row; it expands while the user has it open. */
    readonly trend: ReactNode;
    /** Rows of the list, or cards of the grid. */
    readonly view: ServerListViewMode;
}

export interface ServerListToolsProps {
    readonly items: readonly ServerListItem[];
    /** Draws a server as a row of the list or a card of the grid, with the tools given to place inside it. */
    readonly renderRow: (item: ServerListItem, tools: ServerRowTools) => ReactNode;
}

interface Group {
    readonly key: string;
    readonly title: string | null;
    readonly items: readonly ServerListItem[];
}

const toolButton = (active: boolean) =>
    cn(
        'inline-flex h-7 items-center gap-1.5 rounded-sm px-2 text-sm transition-colors',
        active ? 'bg-primary/20 text-foreground' : 'text-muted-foreground hover:bg-secondary hover:text-foreground'
    );

/**
 * The dashboard's server list tools: pin favourites, group by node, list or card view and a live
 * filter, with a trend line each row opens on demand. The choices are kept in this browser.
 */
export default function ServerListTools({ items, renderRow }: ServerListToolsProps) {
    const [pinned, setPinned] = useStoredState<string[]>(PINNED_KEY, [], isStringArray);
    const [view, setView] = useStoredState<ServerListViewMode>(VIEW_KEY, 'list', oneOf(['list', 'card'] as const));
    const [grouped, setGrouped] = useStoredState<boolean>(GROUP_KEY, false, isBoolean);
    const [filter, setFilter] = useState('');
    // Trend lines open per row for this visit only.
    const [open, setOpen] = useState<ReadonlySet<string>>(() => new Set());
    const toggleTrend = (uuid: string) =>
        setOpen((current) => {
            const next = new Set(current);

            if (!next.delete(uuid)) {
                next.add(uuid);
            }

            return next;
        });

    const pinnedSet = useMemo(() => new Set(pinned), [pinned]);
    const togglePin = (uuid: string) =>
        setPinned(pinnedSet.has(uuid) ? pinned.filter((entry) => entry !== uuid) : [...pinned, uuid]);

    const groups = useMemo<Group[]>(() => {
        const needle = filter.trim().toLowerCase();
        const visible = (needle ? items.filter((item) => matches(item, needle)) : [...items]).sort(
            (a, b) => Number(pinnedSet.has(b.uuid)) - Number(pinnedSet.has(a.uuid))
        );

        if (!grouped) {
            return [{ key: 'all', title: null, items: visible }];
        }

        const byNode = new Map<string, ServerListItem[]>();

        for (const item of visible) {
            const node = item.server.attributes.node;

            byNode.set(node, [...(byNode.get(node) ?? []), item]);
        }

        return [...byNode.entries()]
            .sort(([a], [b]) => a.localeCompare(b))
            .map(([node, list]) => ({ key: node, title: node, items: list }));
    }, [items, filter, grouped, pinnedSet]);

    const shown = groups.reduce((total, group) => total + group.items.length, 0);

    const tools = (item: ServerListItem): ServerRowTools => ({
        actions: (
            <>
                <PinButton pinned={pinnedSet.has(item.uuid)} onToggle={() => togglePin(item.uuid)} />
                <TrendButton open={open.has(item.uuid)} onToggle={() => toggleTrend(item.uuid)} />
            </>
        ),
        // The negative margin cancels the row's gap while closed; the panel brings its own when open.
        trend: (
            <Collapse open={open.has(item.uuid)} className='-mt-3'>
                <TrendPanel item={item} />
            </Collapse>
        ),
        view,
    });

    return (
        <div>
            <div className='mb-3 flex items-center gap-2'>
                <label className='relative min-w-0 flex-1'>
                    <span className='sr-only'>{__('Filter servers')}</span>
                    <Search className='pointer-events-none absolute top-1/2 left-2.5 size-4 -translate-y-1/2 text-muted-foreground' />
                    <input
                        type='search'
                        value={filter}
                        onChange={(event) => setFilter(event.currentTarget.value)}
                        placeholder={__('Filter by name, address or node...')}
                        className='h-9 w-full rounded-md border border-input-border bg-input pr-8 pl-8 text-sm text-foreground outline-hidden placeholder:text-muted-foreground focus:border-ring'
                    />
                    {filter && (
                        <button
                            type='button'
                            aria-label={__('Clear filter')}
                            onClick={() => setFilter('')}
                            className='absolute top-1/2 right-2 -translate-y-1/2 text-muted-foreground hover:text-foreground'
                        >
                            <X className='size-4' />
                        </button>
                    )}
                </label>
                <div className='flex h-9 shrink-0 items-center gap-0.5 rounded-md border border-border bg-card p-0.5'>
                    <button
                        type='button'
                        aria-pressed={grouped}
                        aria-label={__('Group by node')}
                        title={__('Group by node')}
                        onClick={() => setGrouped(!grouped)}
                        className={toolButton(grouped)}
                    >
                        <HardDrive className='size-4' />
                        <span className='hidden sm:inline'>{__('Group by node')}</span>
                    </button>
                    <span aria-hidden className='mx-0.5 h-4 w-px bg-border' />
                    <div role='group' aria-label={__('View')} className='flex gap-0.5'>
                        <SlidingIndicator selector="[aria-pressed='true']" className='bg-primary/20' />
                        <button
                            type='button'
                            aria-pressed={view === 'list'}
                            aria-label={__('List view')}
                            title={__('List view')}
                            onClick={() => setView('list')}
                            className={toolButton(view === 'list')}
                        >
                            <LayoutList className='size-4' />
                        </button>
                        <button
                            type='button'
                            aria-pressed={view === 'card'}
                            aria-label={__('Card view')}
                            title={__('Card view')}
                            onClick={() => setView('card')}
                            className={toolButton(view === 'card')}
                        >
                            <LayoutGrid className='size-4' />
                        </button>
                    </div>
                </div>
            </div>
            {shown === 0 && (
                <p className='rounded-md border border-dashed border-border p-6 text-center text-sm text-muted-foreground'>
                    {__('No servers on this page match "{{filter}}".', { filter: filter.trim() })}
                </p>
            )}
            {groups.map((group) =>
                group.items.length === 0 ? null : (
                    <section key={group.key} className='mb-4 last:mb-0'>
                        {group.title !== null && (
                            <h3 className='mb-2 flex items-center gap-2 text-xs font-medium text-muted-foreground'>
                                <HardDrive className='size-3.5' />
                                {group.title}
                                <span className='rounded-full bg-muted px-1.5 tabular-nums'>{group.items.length}</span>
                            </h3>
                        )}
                        <div
                            data-motion='stagger'
                            className={cn('grid gap-3', view === 'card' && 'items-start sm:grid-cols-2 xl:grid-cols-3')}
                        >
                            {group.items.map((item) => (
                                <Fragment key={item.uuid}>{renderRow(item, tools(item))}</Fragment>
                            ))}
                        </div>
                    </section>
                )
            )}
        </div>
    );
}

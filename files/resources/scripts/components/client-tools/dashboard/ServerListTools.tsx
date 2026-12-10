import { Fragment, useMemo, useState, type ReactNode } from 'react';
import { HardDrive, LayoutGrid, LayoutList, Pin, PinOff, Search, X } from 'lucide-react';
import ListRow from '@/components/elements/ListRow';
import { __ } from '@/i18n';
import { cn } from '@/lib/cn';
import { bytesToString, mbToBytes } from '@/lib/formatters';
import type { ServerListItem } from '@/views/dashboard';
import { isBoolean, isStringArray, oneOf, readStored, writeStored, type StoredGuard } from '../storage';
import ServerTrend, { stopRowNavigation } from './ServerTrend';

type ViewMode = 'list' | 'card';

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

type Tone = 'success' | 'warning' | 'danger';

function toneOf({ state }: ServerListItem): Tone {
    if (state.kind !== 'ready' || state.power === 'offline') {
        return 'danger';
    }

    return state.power === 'running' ? 'success' : 'warning';
}

const dotClass = {
    success: 'bg-success shadow-glow-sm shadow-success animate-pulse',
    warning: 'bg-warning',
    danger: 'bg-destructive',
} satisfies Record<Tone, string>;

function PinButton({ pinned, onToggle, className }: { pinned: boolean; onToggle: () => void; className?: string }) {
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
                'inline-flex size-7 shrink-0 items-center justify-center rounded-sm transition-colors',
                pinned ? 'text-warning hover:text-warning/80' : 'text-muted-foreground hover:text-foreground',
                className
            )}
        >
            {pinned ? <Pin className='size-4 fill-current' /> : <PinOff className='size-4' />}
        </button>
    );
}

interface TrendProps {
    readonly item: ServerListItem;
    readonly className?: string;
}

const Trend = ({ item, className }: TrendProps) => (
    <ServerTrend
        uuid={item.uuid}
        live={item.live}
        cpuLimit={item.server.attributes.limits.cpu}
        memoryLimit={mbToBytes(item.server.attributes.limits.memory)}
        className={className}
    />
);

/** The strip under a list row: the pin and the trend line. */
function RowTools({ item, pinned, onTogglePin }: { item: ServerListItem; pinned: boolean; onTogglePin: () => void }) {
    return (
        <div className='flex items-center gap-3 border-t border-border/60 pt-2'>
            <PinButton pinned={pinned} onToggle={onTogglePin} />
            <span className='hidden min-w-0 truncate text-xs text-muted-foreground sm:block'>
                <HardDrive className='mr-1 inline size-3.5 align-[-2px]' />
                {item.server.attributes.node}
            </span>
            <Trend item={item} className='ml-auto w-full max-w-xs' />
        </div>
    );
}

/** A server as a card of the grid view. */
function ServerTile({ item, pinned, onTogglePin }: { item: ServerListItem; pinned: boolean; onTogglePin: () => void }) {
    const tone = toneOf(item);
    const { state } = item;

    return (
        <ListRow
            destination={{ to: '/server/$id', params: { id: item.identifier } }}
            aria-label={item.name}
            status={tone}
            className='flex h-full flex-col gap-3'
        >
            <div className='flex items-start gap-2'>
                <span className={cn('mt-2 size-2 shrink-0 rounded-full', dotClass[tone])} aria-hidden />
                <div className='min-w-0 flex-1'>
                    <ListRow.Title className='truncate'>{item.name}</ListRow.Title>
                    <p className='truncate text-xs text-muted-foreground'>
                        {[item.address, item.server.attributes.node].filter(Boolean).join(' · ')}
                    </p>
                </div>
                <PinButton pinned={pinned} onToggle={onTogglePin} />
            </div>
            {state.kind === 'ready' ? (
                <div className='grid grid-cols-3 gap-2 text-xs'>
                    <div>
                        <p className='text-muted-foreground'>{__('CPU')}</p>
                        <p className='font-mono tabular-nums'>{state.cpu.value.toFixed(1)} %</p>
                    </div>
                    <div>
                        <p className='text-muted-foreground'>{__('Memory')}</p>
                        <p className='truncate font-mono tabular-nums'>{bytesToString(state.memory.value)}</p>
                    </div>
                    <div>
                        <p className='text-muted-foreground'>{__('Disk')}</p>
                        <p className='truncate font-mono tabular-nums'>{bytesToString(state.disk.value)}</p>
                    </div>
                </div>
            ) : (
                <div className='h-8' />
            )}
            <Trend item={item} className='mt-auto' />
        </ListRow>
    );
}

export interface ServerListToolsProps {
    readonly items: readonly ServerListItem[];
    /** Draws a server as a row of the list view, with the tools strip given to place inside it. */
    readonly renderRow: (item: ServerListItem, tools: ReactNode, className?: string) => ReactNode;
}

interface Group {
    readonly key: string;
    readonly title: string | null;
    readonly items: readonly ServerListItem[];
}

const toolButton = (active: boolean) =>
    cn(
        'inline-flex h-9 items-center gap-1.5 rounded-sm border px-2.5 text-sm transition-colors',
        active
            ? 'border-primary/50 bg-primary/15 text-foreground'
            : 'border-border bg-card text-muted-foreground hover:text-foreground'
    );

/**
 * The dashboard's server list tools: pin favourites, group by node, list or card view and a live
 * filter, with a trend line for every server. The choices are kept in this browser.
 */
export default function ServerListTools({ items, renderRow }: ServerListToolsProps) {
    const [pinned, setPinned] = useStoredState<string[]>(PINNED_KEY, [], isStringArray);
    const [view, setView] = useStoredState<ViewMode>(VIEW_KEY, 'list', oneOf(['list', 'card'] as const));
    const [grouped, setGrouped] = useStoredState<boolean>(GROUP_KEY, false, isBoolean);
    const [filter, setFilter] = useState('');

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

    return (
        <div>
            <div className='mb-3 flex flex-wrap items-center gap-2'>
                <label className='relative min-w-48 flex-1'>
                    <span className='sr-only'>{__('Filter servers')}</span>
                    <Search className='pointer-events-none absolute top-1/2 left-2.5 size-4 -translate-y-1/2 text-muted-foreground' />
                    <input
                        type='search'
                        value={filter}
                        onChange={(event) => setFilter(event.currentTarget.value)}
                        placeholder={__('Filter by name, address or node...')}
                        className='h-9 w-full rounded-sm border border-input-border bg-input pr-8 pl-8 text-sm text-foreground outline-hidden placeholder:text-muted-foreground focus:border-ring'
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
                <button
                    type='button'
                    aria-pressed={grouped}
                    onClick={() => setGrouped(!grouped)}
                    className={toolButton(grouped)}
                >
                    <HardDrive className='size-4' />
                    {__('Group by node')}
                </button>
                <div role='group' aria-label={__('View')} className='flex gap-1'>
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
            {shown === 0 && (
                <p className='rounded-sm border border-dashed border-border p-6 text-center text-sm text-muted-foreground'>
                    {__('No servers on this page match "{{filter}}".', { filter: filter.trim() })}
                </p>
            )}
            {groups.map((group) =>
                group.items.length === 0 ? null : (
                    <section key={group.key} className='mb-4 last:mb-0'>
                        {group.title !== null && (
                            <h3 className='mb-2 flex items-center gap-2 text-xs font-medium tracking-wide text-muted-foreground uppercase'>
                                <HardDrive className='size-3.5' />
                                {group.title}
                                <span className='rounded-full bg-muted px-1.5 tabular-nums'>{group.items.length}</span>
                            </h3>
                        )}
                        {view === 'card' ? (
                            <div className='grid gap-3 sm:grid-cols-2 xl:grid-cols-3'>
                                {group.items.map((item) => (
                                    <ServerTile
                                        key={item.uuid}
                                        item={item}
                                        pinned={pinnedSet.has(item.uuid)}
                                        onTogglePin={() => togglePin(item.uuid)}
                                    />
                                ))}
                            </div>
                        ) : (
                            group.items.map((item, index) => (
                                <Fragment key={item.uuid}>
                                    {renderRow(
                                        item,
                                        <RowTools
                                            item={item}
                                            pinned={pinnedSet.has(item.uuid)}
                                            onTogglePin={() => togglePin(item.uuid)}
                                        />,
                                        index > 0 ? 'mt-2' : undefined
                                    )}
                                </Fragment>
                            ))
                        )}
                    </section>
                )
            )}
        </div>
    );
}

import { useState } from 'react';
import { Globe, Network as NodeIcon, Server } from 'lucide-react';
import {
    useAdminUsageSubjects,
    type UsageSubject,
    type UsageSubjectFilter,
    type UsageSubjectOption,
} from '@/api/admin/usage/queries';
import SlidingIndicator from '@/components/elements/SlidingIndicator';
import Select, { type SelectOption } from '@/components/ui/Select';
import { useDebouncedValue } from '@/plugins/useDebouncedValue';
import { cn } from '@/lib/cn';
import { __ } from '@/i18n';

export type SubjectMode = 'all' | 'node' | 'server';

const MODES: { value: SubjectMode; label: string; icon: typeof Globe }[] = [
    { value: 'all', label: __('All'), icon: Globe },
    { value: 'node', label: __('Node'), icon: NodeIcon },
    { value: 'server', label: __('Server'), icon: Server },
];

/** Keystrokes wait this long before the panel is searched. */
const SEARCH_DEBOUNCE_MS = 300;

const optionLabel = ({ name, deleted }: UsageSubject): string => (deleted ? __('{{name}} (Deleted)', { name }) : name);

const toOption = (subject: UsageSubjectOption): SelectOption => {
    const label = optionLabel(subject);

    return {
        value: subject.id,
        textLabel: label,
        label: (
            <span className='flex min-w-0 items-center gap-2'>
                <span className={cn('truncate', subject.deleted && 'text-muted-foreground')}>{label}</span>
                {subject.node_name && (
                    <span className='ml-auto shrink-0 text-xs text-muted-foreground'>{subject.node_name}</span>
                )}
            </span>
        ),
    };
};

const modeButton = (active: boolean) =>
    cn(
        'inline-flex h-8 items-center gap-1.5 rounded-sm px-2.5 text-sm transition-colors',
        active ? 'bg-primary/20 text-foreground' : 'text-muted-foreground hover:bg-secondary hover:text-foreground'
    );

interface Props {
    value: UsageSubjectFilter;
    /** The node or server reported now, so a subject from the URL shows its name before any search. */
    current?: UsageSubject;
    onChange: (value: UsageSubjectFilter) => void;
    /** Told when All, Node or Server is picked, also before a node or server is chosen. */
    onModeChange?: (mode: SubjectMode) => void;
    /** The text before the buttons; 「統計對象」 by default. */
    label?: string;
    /** The search box's id, for a second picker on the page (such as in a dialog). */
    id?: string;
    className?: string;
}

interface SubjectSearchProps {
    id: string;
    kind: 'node' | 'server';
    selected: number | undefined;
    current?: UsageSubject;
    onPick: (id: number) => void;
}

/** A combobox over live and deleted nodes or servers, searched on the panel as the admin types. */
function SubjectSearch({ id, kind, selected, current, onPick }: SubjectSearchProps) {
    const [search, setSearch] = useState('');
    const debounced = useDebouncedValue(search.trim(), SEARCH_DEBOUNCE_MS);
    const subjects = useAdminUsageSubjects(kind === 'node' ? 'nodes' : 'servers', debounced);
    const searching = subjects.isFetching || search.trim() !== debounced;
    const options = (subjects.data ?? []).map(toOption);

    if (selected && current?.id === selected && !options.some((option) => option.value === selected)) {
        options.unshift(toOption(current));
    }

    let emptyMessage = kind === 'node' ? __('No matching nodes found.') : __('No matching servers found.');

    if (searching) {
        emptyMessage = __('Searching…');
    }

    return (
        <Select
            id={id}
            placeholder={kind === 'node' ? __('Choose a node…') : __('Search servers by name, UUID or ID…')}
            emptyMessage={emptyMessage}
            options={options}
            value={selected ?? null}
            onSearchChange={setSearch}
            onChange={(id) => onPick(Number(id))}
        />
    );
}

const modeOf = ({ node, server }: UsageSubjectFilter, pending: SubjectMode | null): SubjectMode => {
    if (node) {
        return 'node';
    }

    return server ? 'server' : (pending ?? 'all');
};

/** 「統計對象」: every server, one node, or one server (deleted ones included, found by name, UUID or id). */
export default function UsageSubjectPicker({
    value,
    current,
    onChange,
    onModeChange,
    label = __('Statistics for'),
    id = 'usage-subject',
    className,
}: Props) {
    // A mode picked before its node or server is chosen; the filter decides once there is one.
    const [pending, setPending] = useState<SubjectMode | null>(null);
    const mode = modeOf(value, pending);

    const pick = (next: SubjectMode) => {
        onModeChange?.(next);

        if (next === 'all') {
            setPending(null);
            onChange({});

            return;
        }

        if (next !== mode) {
            setPending(next);

            if (value.node || value.server) {
                onChange({});
            }
        }
    };

    return (
        <div className={cn('flex w-full flex-wrap items-center gap-2 sm:w-auto', className)}>
            <span className='text-sm text-muted-foreground'>{label}</span>
            <div
                role='group'
                aria-label={label}
                className='flex shrink-0 items-center gap-0.5 rounded-md border border-border bg-card p-0.5'
            >
                <SlidingIndicator selector="[aria-pressed='true']" className='bg-primary/20' />
                {MODES.map(({ value: option, label, icon: Icon }) => (
                    <button
                        key={option}
                        type='button'
                        aria-pressed={mode === option}
                        onClick={() => pick(option)}
                        className={modeButton(mode === option)}
                    >
                        <Icon aria-hidden className='size-4' />
                        {label}
                    </button>
                ))}
            </div>
            {mode !== 'all' && (
                <div data-motion='reveal' className='w-full min-w-0 sm:w-72'>
                    <SubjectSearch
                        key={mode}
                        id={id}
                        kind={mode}
                        selected={mode === 'node' ? value.node : value.server}
                        current={current}
                        onPick={(id) => {
                            setPending(null);
                            onChange(mode === 'node' ? { node: id } : { server: id });
                        }}
                    />
                </div>
            )}
        </div>
    );
}

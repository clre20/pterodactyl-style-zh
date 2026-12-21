import { useMemo } from 'react';
import { Link } from '@tanstack/react-router';
import { ExternalLink } from 'lucide-react';
import {
    getCoreRowModel,
    useReactTable,
    type ColumnDef,
    type OnChangeFn,
    type SortingState,
} from '@tanstack/react-table';
import type { UsageRankingRow, UsageRankingType, UsageSortKey } from '@/api/admin/usage/queries';
import { formatBytes, formatHours, formatPercent, formatTemperature } from '@/components/admin/usage/UsageCharts';
import Badge from '@/components/elements/Badge';
import { isFiniteNumber } from '@/lib/objects';
import DataTable from '@/components/elements/table/DataTable';
import DataTableColumnHeader from '@/components/elements/table/DataTableColumnHeader';
import { __ } from '@/i18n';

const numeric = { headerClassName: 'text-right', cellClassName: 'text-right tabular-nums whitespace-nowrap' };

const measure = (
    id: UsageSortKey,
    title: string,
    value: (row: UsageRankingRow) => number | null | undefined,
    format: (value: number) => string,
    hiddenBelow = ''
): ColumnDef<UsageRankingRow> => ({
    id,
    header: ({ column }) => <DataTableColumnHeader column={column} title={title} />,
    cell: ({ row }) => {
        const reading = value(row.original);

        return isFiniteNumber(reading) ? format(reading) : '—';
    },
    enableSorting: true,
    meta: {
        headerClassName: `${numeric.headerClassName} ${hiddenBelow}`.trim(),
        cellClassName: `${numeric.cellClassName} ${hiddenBelow}`.trim(),
    },
});

/** Switches the usage page to a node or server. */
export type UsageSubjectSelect = (subject: { node: number } | { server: number }) => void;

const subjectButton = 'min-w-0 truncate text-left text-sm hover:text-accent focus-visible:text-accent';

const nameColumn = (type: UsageRankingType, onSelect?: UsageSubjectSelect): ColumnDef<UsageRankingRow> => ({
    id: 'name',
    header: ({ column }) => (
        <DataTableColumnHeader column={column} title={type === 'servers' ? __('Server') : __('Node')} />
    ),
    cell: ({ row }) => {
        const { id, name, deleted } = row.original;
        const nameClass = deleted ? 'text-muted-foreground' : 'font-medium text-foreground';

        return (
            <div className='flex w-0 min-w-full items-center gap-2'>
                {onSelect ? (
                    <button
                        type='button'
                        title={__('Show the usage of {{name}}', { name })}
                        onClick={() => onSelect(type === 'servers' ? { server: id } : { node: id })}
                        className={`${subjectButton} ${nameClass}`}
                    >
                        {name}
                    </button>
                ) : (
                    <span className={`truncate text-sm ${nameClass}`} title={name}>
                        {name}
                    </span>
                )}
                {deleted ? (
                    <Badge size='sm' variant='soft'>
                        {__('Deleted')}
                    </Badge>
                ) : (
                    <Link
                        to={type === 'servers' ? '/panel/servers/$id/usage' : '/panel/nodes/$id/usage'}
                        params={{ id }}
                        title={type === 'servers' ? __('Open the server') : __('Open the node')}
                        aria-label={type === 'servers' ? __('Open the server') : __('Open the node')}
                        className='shrink-0 text-muted-foreground hover:text-accent'
                    >
                        <ExternalLink aria-hidden className='size-3.5' />
                    </Link>
                )}
            </div>
        );
    },
    enableSorting: true,
    meta: { headerClassName: 'min-w-40', cellClassName: 'min-w-40' },
});

const serverColumns = (onSelect?: UsageSubjectSelect): ColumnDef<UsageRankingRow>[] => [
    {
        id: 'node',
        header: __('Node'),
        cell: ({ row }) => {
            const { node_id: nodeId, node_name: nodeName } = row.original;
            const label = nodeName ?? `#${nodeId ?? '-'}`;

            return onSelect && nodeId ? (
                <button
                    type='button'
                    title={__('Show the usage of {{name}}', { name: label })}
                    onClick={() => onSelect({ node: nodeId })}
                    className={`block max-w-40 ${subjectButton}`}
                >
                    {label}
                </button>
            ) : (
                <span className='block max-w-40 truncate text-sm' title={nodeName ?? undefined}>
                    {label}
                </span>
            );
        },
        enableSorting: false,
        meta: { headerClassName: 'hidden @2xl:table-cell', cellClassName: 'hidden @2xl:table-cell' },
    },
    {
        id: 'owner',
        header: __('Owner'),
        cell: ({ row }) => (
            <span className='block max-w-40 truncate text-sm' title={row.original.owner ?? undefined}>
                {row.original.owner ?? (row.original.owner_id ? `#${row.original.owner_id}` : '-')}
            </span>
        ),
        enableSorting: false,
        meta: { headerClassName: 'hidden @4xl:table-cell', cellClassName: 'hidden @4xl:table-cell' },
    },
];

// The server ranking has two more columns, so its peaks wait for a wider card to keep every column in view.
const peakColumn = (type: UsageRankingType): string =>
    type === 'servers' ? 'hidden @6xl:table-cell' : 'hidden @lg:table-cell';

const measureColumns = (type: UsageRankingType): ColumnDef<UsageRankingRow>[] => [
    measure(
        'online_hours',
        type === 'servers' ? __('Running time') : __('Reachable time'),
        (row) => row.online_hours,
        formatHours,
        'hidden @xl:table-cell'
    ),
    measure('cpu_avg', __('CPU avg'), (row) => row.cpu_avg, formatPercent),
    measure('cpu_max', __('CPU peak'), (row) => row.cpu_max, formatPercent, peakColumn(type)),
    measure('memory_avg', __('Memory avg'), (row) => row.memory_avg, formatBytes),
    measure('memory_max', __('Memory peak'), (row) => row.memory_max, formatBytes, peakColumn(type)),
    measure('disk_max', __('Disk peak'), (row) => row.disk_max, formatBytes, 'hidden @md:table-cell'),
    measure('network_rx', __('Inbound'), (row) => row.network_rx, formatBytes, 'hidden @md:table-cell'),
    measure('network_tx', __('Outbound'), (row) => row.network_tx, formatBytes, 'hidden @md:table-cell'),
];

/** Node rows with a host agent carry the CPU temperature. */
const temperatureColumns = (): ColumnDef<UsageRankingRow>[] => [
    measure(
        'temperature_avg',
        __('Temperature avg'),
        (row) => row.temperature_avg,
        formatTemperature,
        'hidden @lg:table-cell'
    ),
    measure(
        'temperature_max',
        __('Temperature peak'),
        (row) => row.temperature_max,
        formatTemperature,
        'hidden @lg:table-cell'
    ),
];

const hasTemperatureRows = (rows: readonly UsageRankingRow[]): boolean =>
    rows.some((row) => isFiniteNumber(row.temperature_avg) || isFiniteNumber(row.temperature_max));

interface Props {
    type: UsageRankingType;
    rows: UsageRankingRow[];
    sort: UsageSortKey;
    desc: boolean;
    onSortChange: (sort: UsageSortKey, desc: boolean) => void;
    /** Makes the names switch the page to that node or server. */
    onSelect?: UsageSubjectSelect;
    isFetching?: boolean;
}

/** Servers or nodes ranked over the range; sorting is done by the panel. */
export default function UsageRankingTable({ type, rows, sort, desc, onSortChange, onSelect, isFetching }: Props) {
    const temperature = type === 'nodes' && hasTemperatureRows(rows);
    const columns = useMemo(
        () => [
            nameColumn(type, onSelect),
            ...(type === 'servers' ? serverColumns(onSelect) : []),
            ...measureColumns(type),
            ...(temperature ? temperatureColumns() : []),
        ],
        [type, onSelect, temperature]
    );
    const sorting = useMemo<SortingState>(() => [{ id: sort, desc }], [sort, desc]);

    const onSortingChange: OnChangeFn<SortingState> = (updater) => {
        const next = updater instanceof Function ? updater(sorting) : updater;
        const first = next[0];

        // A third click clears sorting in the table; the ranking always has an order, so flip instead.
        if (!first) {
            onSortChange(sort, !desc);

            return;
        }

        onSortChange(first.id as UsageSortKey, first.desc);
    };

    const table = useReactTable({
        data: rows,
        columns,
        getCoreRowModel: getCoreRowModel(),
        getRowId: (row) => String(row.id),
        manualSorting: true,
        enableMultiSort: false,
        sortDescFirst: true,
        state: { sorting },
        onSortingChange,
    });

    return (
        <DataTable
            table={table}
            isFetching={isFetching}
            // Columns keep their content width; a narrow card scrolls the table sideways instead of clipping it.
            tableClassName='w-max min-w-full'
            emptyState={__('No usage has been recorded in this range yet.')}
        />
    );
}

import { useMemo } from 'react';
import { Link } from '@tanstack/react-router';
import {
    getCoreRowModel,
    useReactTable,
    type ColumnDef,
    type OnChangeFn,
    type SortingState,
} from '@tanstack/react-table';
import type { UsageRankingRow, UsageRankingType, UsageSortKey } from '@/api/admin/usage/queries';
import { formatBytes, formatHours, formatPercent } from '@/components/admin/usage/UsageCharts';
import Badge from '@/components/elements/Badge';
import DataTable from '@/components/elements/table/DataTable';
import DataTableColumnHeader from '@/components/elements/table/DataTableColumnHeader';
import { __ } from '@/i18n';

const numeric = { headerClassName: 'text-right', cellClassName: 'text-right tabular-nums whitespace-nowrap' };

const measure = (
    id: UsageSortKey,
    title: string,
    value: (row: UsageRankingRow) => number,
    format: (value: number) => string,
    hiddenBelow = ''
): ColumnDef<UsageRankingRow> => ({
    id,
    header: ({ column }) => <DataTableColumnHeader column={column} title={title} />,
    cell: ({ row }) => format(value(row.original)),
    enableSorting: true,
    meta: {
        headerClassName: `${numeric.headerClassName} ${hiddenBelow}`.trim(),
        cellClassName: `${numeric.cellClassName} ${hiddenBelow}`.trim(),
    },
});

const nameColumn = (type: UsageRankingType): ColumnDef<UsageRankingRow> => ({
    id: 'name',
    header: ({ column }) => (
        <DataTableColumnHeader column={column} title={type === 'servers' ? __('Server') : __('Node')} />
    ),
    cell: ({ row }) => {
        const { id, name, deleted } = row.original;

        return (
            <div className='flex w-0 min-w-full items-center gap-2'>
                {deleted ? (
                    <span className='truncate text-sm text-muted-foreground' title={name}>
                        {name}
                    </span>
                ) : (
                    <Link
                        to={type === 'servers' ? '/panel/servers/$id/usage' : '/panel/nodes/$id/usage'}
                        params={{ id }}
                        title={name}
                        className='truncate text-sm font-medium text-foreground hover:text-accent'
                    >
                        {name}
                    </Link>
                )}
                {deleted && (
                    <Badge size='sm' variant='soft'>
                        {__('Deleted')}
                    </Badge>
                )}
            </div>
        );
    },
    enableSorting: true,
    meta: { headerClassName: 'min-w-40', cellClassName: 'min-w-40' },
});

const serverColumns: ColumnDef<UsageRankingRow>[] = [
    {
        id: 'node',
        header: __('Node'),
        cell: ({ row }) => (
            <span className='block max-w-40 truncate text-sm' title={row.original.node_name ?? undefined}>
                {row.original.node_name ?? `#${row.original.node_id ?? '-'}`}
            </span>
        ),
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

interface Props {
    type: UsageRankingType;
    rows: UsageRankingRow[];
    sort: UsageSortKey;
    desc: boolean;
    onSortChange: (sort: UsageSortKey, desc: boolean) => void;
    isFetching?: boolean;
}

/** Servers or nodes ranked over the range; sorting is done by the panel. */
export default function UsageRankingTable({ type, rows, sort, desc, onSortChange, isFetching }: Props) {
    const columns = useMemo(
        () => [nameColumn(type), ...(type === 'servers' ? serverColumns : []), ...measureColumns(type)],
        [type]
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

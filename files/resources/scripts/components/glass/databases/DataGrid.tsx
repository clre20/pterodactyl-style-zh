import { useState } from 'react';
import { ArrowDown, ArrowUp, ArrowUpDown, Copy } from 'lucide-react';
import { toast } from 'sonner';
import type { DatabaseCell, TableSort } from '@/api/server/glass';
import Button from '@/components/elements/Button';
import { Dialog } from '@/components/elements/dialog';
import { __ } from '@/i18n';
import { cn } from '@/lib/cn';
import { stableKeys } from '@/lib/stableKeys';

interface Props {
    columns: readonly { readonly name: string; readonly hint?: string }[];
    rows: readonly (readonly DatabaseCell[])[];
    sort?: TableSort | null;
    onSort?: (column: string) => void;
    /** The number shown beside the first row; rows are numbered from it. */
    firstRow?: number;
    className?: string;
}

function CellText({ cell }: { cell: DatabaseCell | undefined }) {
    if (!cell || cell.v === null) {
        return <span className='font-sans text-xs tracking-wide text-muted-foreground/70 uppercase'>null</span>;
    }

    if (cell.t === 'binary') {
        return <span className='text-accent/80'>{cell.v}</span>;
    }

    return cell.v === '' ? <span className='text-muted-foreground/60'>''</span> : cell.v;
}

const sortIcon = (active: boolean, direction: TableSort['direction'] | undefined) => {
    if (!active) {
        return ArrowUpDown;
    }

    return direction === 'asc' ? ArrowUp : ArrowDown;
};

const ariaSort = (
    active: boolean,
    direction: TableSort['direction'] | undefined
): 'ascending' | 'descending' | undefined => {
    if (!active) {
        return;
    }

    return direction === 'asc' ? 'ascending' : 'descending';
};

/**
 * Rows of a table or a query result: a header that stays in view, columns sorted by a tap on their
 * name, and a tap on a cell to read and copy all of it.
 */
export default function DataGrid({ columns, rows, sort, onSort, firstRow = 1, className }: Props) {
    const [open, setOpen] = useState<{ column: string; cell: DatabaseCell } | null>(null);
    const rowKeys = stableKeys(rows, (row) => JSON.stringify(row.map((cell) => cell.v)));

    return (
        <>
            <div className={cn('relative overflow-auto rounded-lg border border-border bg-background/30', className)}>
                <table className='w-max min-w-full border-separate border-spacing-0 font-mono text-xs'>
                    <thead>
                        <tr>
                            <th className='sticky top-0 left-0 z-20 border-b border-border bg-card px-2 py-2 text-right font-sans font-normal text-muted-foreground'>
                                #
                            </th>
                            {columns.map((column) => {
                                const active = sort?.column === column.name;
                                const SortIcon = sortIcon(active, sort?.direction);

                                return (
                                    <th
                                        key={column.name}
                                        scope='col'
                                        className='sticky top-0 z-10 border-b border-border bg-card px-0 py-0 text-left font-sans font-medium whitespace-nowrap text-foreground'
                                        aria-sort={ariaSort(active, sort?.direction)}
                                    >
                                        {onSort ? (
                                            <button
                                                type='button'
                                                onClick={() => onSort(column.name)}
                                                className='flex w-full items-center gap-1.5 px-3 py-2 text-left hover:bg-muted/60'
                                                title={column.hint}
                                            >
                                                <span>{column.name}</span>
                                                <SortIcon
                                                    aria-hidden
                                                    className={cn(
                                                        'size-3',
                                                        active ? 'text-accent' : 'text-muted-foreground/50'
                                                    )}
                                                />
                                            </button>
                                        ) : (
                                            <span className='block px-3 py-2' title={column.hint}>
                                                {column.name}
                                            </span>
                                        )}
                                    </th>
                                );
                            })}
                        </tr>
                    </thead>
                    <tbody>
                        {rows.map((row, index) => (
                            <tr key={rowKeys[index]} className='group'>
                                <td className='sticky left-0 border-b border-border/60 bg-card/95 px-2 py-1.5 text-right font-sans text-xs text-muted-foreground tabular-nums'>
                                    {firstRow + index}
                                </td>
                                {columns.map((column, at) => {
                                    const cell = row[at];

                                    return (
                                        <td
                                            key={column.name}
                                            className='max-w-[22rem] border-b border-border/60 p-0 group-hover:bg-muted/30'
                                        >
                                            <button
                                                type='button'
                                                onClick={() => cell && setOpen({ column: column.name, cell })}
                                                className='block w-full truncate px-3 py-1.5 text-left text-foreground/90'
                                            >
                                                <CellText cell={cell} />
                                                {cell?.t === 'truncated' && (
                                                    <span className='text-muted-foreground'>…</span>
                                                )}
                                            </button>
                                        </td>
                                    );
                                })}
                            </tr>
                        ))}
                    </tbody>
                </table>
            </div>

            <Dialog open={open !== null} onClose={() => setOpen(null)} title={open?.column}>
                {open && (
                    <>
                        {open.cell.t === 'truncated' && (
                            <p className='mb-2 text-xs text-muted-foreground'>
                                {__('Only the first 2,000 characters are shown. Run a query to read the rest.')}
                            </p>
                        )}
                        <pre className='max-h-[60vh] overflow-auto rounded-md bg-terminal p-3 font-mono text-xs whitespace-pre-wrap break-all text-terminal-foreground'>
                            {open.cell.v ?? 'NULL'}
                        </pre>
                        <Dialog.Footer>
                            <Button.Text
                                type='button'
                                onClick={() => {
                                    navigator.clipboard
                                        ?.writeText(open.cell.v ?? '')
                                        .then(() => toast.success(__('Copied to clipboard')))
                                        .catch(() => {});
                                }}
                            >
                                <Copy className='mr-1.5 inline size-3.5' />
                                {__('Copy')}
                            </Button.Text>
                            <Button type='button' onClick={() => setOpen(null)}>
                                {__('Close')}
                            </Button>
                        </Dialog.Footer>
                    </>
                )}
            </Dialog>
        </>
    );
}

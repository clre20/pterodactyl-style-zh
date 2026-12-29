import { useMemo, useState, type KeyboardEvent } from 'react';
import { useQueryClient } from '@tanstack/react-query';
import { toast } from 'sonner';
import {
    ChevronLeft,
    ChevronRight,
    Code2,
    Download,
    Eye,
    FileUp,
    Play,
    RefreshCw,
    Rows3,
    Search,
    Table2,
    TableProperties,
} from 'lucide-react';
import http, { httpErrorToHuman } from '@/api/http';
import { useCurrentServer } from '@/api/server/queries';
import {
    databaseExportUrl,
    databaseTableQueryKey,
    databaseTablesQueryKey,
    importDatabase,
    runDatabaseQuery,
    useDatabaseTable,
    useDatabaseTables,
    type DatabaseImportResult,
    type DatabaseQueryResult,
    type DatabaseTableSummary,
    type TableSort,
} from '@/api/server/glass';
import Button from '@/components/elements/Button';
import Spinner from '@/components/elements/Spinner';
import { Alert } from '@/components/elements/alert';
import { Dialog } from '@/components/elements/dialog';
import { TextArea, TextInput } from '@/components/form/controls';
import Select from '@/components/ui/Select';
import Switch from '@/components/ui/Switch';
import { __ } from '@/i18n';
import { cn } from '@/lib/cn';
import { bytesToString } from '@/lib/formatters';
import { usePermissions } from '@/plugins/usePermissions';
import DataGrid from './DataGrid';

const PER_PAGE_OPTIONS = [25, 50, 100, 200];

/** Downloads the dump through the API client, which signs the request as the page's own requests are. */
async function downloadDump(uuid: string, database: string, name: string) {
    const toastId = toast.loading(__('Preparing {{name}}.sql…', { name }));

    try {
        const response = await http.get<Blob>(databaseExportUrl(uuid, database), { responseType: 'blob', timeout: 0 });
        const disposition = String(response.headers['content-disposition'] ?? '');
        const filename = /filename="([^"]+)"/.exec(disposition)?.[1] ?? `${name}.sql`;
        const url = URL.createObjectURL(response.data);
        const link = document.createElement('a');

        link.href = url;
        link.download = filename;
        document.body.appendChild(link);
        link.click();
        link.remove();
        setTimeout(() => URL.revokeObjectURL(url), 1000);
        toast.success(__('Downloaded {{file}}', { file: filename }), { id: toastId });
    } catch (error) {
        toast.error(httpErrorToHuman(error), { id: toastId });
    }
}

const quote = (name: string) => `\`${name.replaceAll('`', '``')}\``;

const tabClass = (active: boolean) =>
    cn(
        'inline-flex h-10 shrink-0 items-center gap-1.5 rounded-md px-3 text-sm transition-colors sm:h-9',
        active ? 'bg-muted text-foreground' : 'text-muted-foreground hover:bg-muted/60 hover:text-foreground'
    );

function TableList({
    tables,
    selected,
    onSelect,
}: {
    tables: readonly DatabaseTableSummary[];
    selected: string | null;
    onSelect: (table: string) => void;
}) {
    const [filter, setFilter] = useState('');
    const needle = filter.trim().toLowerCase();
    const shown = needle ? tables.filter((table) => table.name.toLowerCase().includes(needle)) : tables;

    return (
        <div className='flex min-h-0 flex-col'>
            {tables.length > 8 && (
                <div className='relative mb-2'>
                    <Search
                        aria-hidden
                        className='pointer-events-none absolute top-1/2 left-2.5 size-3.5 -translate-y-1/2 text-muted-foreground'
                    />
                    <TextInput
                        value={filter}
                        onChange={(event) => setFilter(event.currentTarget.value)}
                        placeholder={__('Find a table')}
                        aria-label={__('Find a table')}
                        className='pl-8'
                    />
                </div>
            )}
            <ul className='-mx-1 max-h-[32rem] overflow-y-auto px-1'>
                {shown.map((table) => (
                    <li key={table.name}>
                        <button
                            type='button'
                            onClick={() => onSelect(table.name)}
                            aria-current={selected === table.name ? 'true' : undefined}
                            className={cn(
                                'flex w-full items-center gap-2 rounded-md px-2.5 py-2 text-left text-sm transition-colors',
                                selected === table.name
                                    ? 'bg-primary/15 text-foreground'
                                    : 'text-muted-foreground hover:bg-muted/60 hover:text-foreground'
                            )}
                        >
                            {table.type === 'view' ? (
                                <Eye aria-hidden className='size-3.5 shrink-0' />
                            ) : (
                                <Table2 aria-hidden className='size-3.5 shrink-0' />
                            )}
                            <span className='min-w-0 flex-1 truncate font-mono text-xs'>{table.name}</span>
                            {table.type === 'table' && (
                                <span className='shrink-0 text-xs text-muted-foreground tabular-nums'>
                                    {table.rows.toLocaleString()}
                                </span>
                            )}
                        </button>
                    </li>
                ))}
            </ul>
        </div>
    );
}

function TableViewer({ uuid, database, table }: { uuid: string; database: string; table: string }) {
    const [view, setView] = useState<'rows' | 'structure' | 'create'>('rows');
    const [page, setPage] = useState(1);
    const [perPage, setPerPage] = useState(50);
    const [sort, setSort] = useState<TableSort | null>(null);
    const query = useDatabaseTable(uuid, database, table, page, perPage, sort);
    const data = query.data?.name === table ? query.data : undefined;
    const pages = data ? Math.max(1, Math.ceil(data.total / data.per_page)) : 1;

    const toggleSort = (column: string) => {
        setPage(1);
        setSort((current) => {
            if (current?.column !== column) {
                return { column, direction: 'asc' };
            }

            return current.direction === 'asc' ? { column, direction: 'desc' } : null;
        });
    };

    if (query.error && !data) {
        return <Alert type='danger'>{httpErrorToHuman(query.error)}</Alert>;
    }

    if (!data) {
        return <Spinner centered />;
    }

    return (
        <div className='min-w-0'>
            <div className='mb-3 flex flex-wrap items-center gap-2'>
                <h3 className='mr-auto min-w-0 truncate font-mono text-sm font-semibold text-foreground'>
                    {data.name}
                </h3>
                <div role='tablist' className='flex gap-1'>
                    <button
                        type='button'
                        role='tab'
                        aria-selected={view === 'rows'}
                        onClick={() => setView('rows')}
                        className={tabClass(view === 'rows')}
                    >
                        <Rows3 aria-hidden className='size-4' />
                        {__('Rows')}
                    </button>
                    <button
                        type='button'
                        role='tab'
                        aria-selected={view === 'structure'}
                        onClick={() => setView('structure')}
                        className={tabClass(view === 'structure')}
                    >
                        <TableProperties aria-hidden className='size-4' />
                        {__('Structure')}
                    </button>
                    <button
                        type='button'
                        role='tab'
                        aria-selected={view === 'create'}
                        onClick={() => setView('create')}
                        className={tabClass(view === 'create')}
                    >
                        <Code2 aria-hidden className='size-4' />
                        SQL
                    </button>
                </div>
            </div>

            {view === 'rows' && (
                <div key='rows' data-motion='panel'>
                    {data.rows.length === 0 ? (
                        <p className='rounded-lg border border-dashed border-border py-10 text-center text-sm text-muted-foreground'>
                            {__('This table has no rows.')}
                        </p>
                    ) : (
                        <DataGrid
                            columns={data.columns.map((column) => ({ name: column.name, hint: column.type }))}
                            rows={data.rows}
                            sort={sort}
                            onSort={toggleSort}
                            firstRow={(data.page - 1) * data.per_page + 1}
                            className={cn('max-h-[60vh]', query.isFetching && 'opacity-70')}
                        />
                    )}
                    <div className='mt-3 flex flex-wrap items-center gap-2 text-sm'>
                        <span className='mr-auto text-muted-foreground'>
                            {data.estimated
                                ? __('About {{count}} rows', { count: data.total.toLocaleString() })
                                : __('{{count}} rows', { count: data.total.toLocaleString() })}
                        </span>
                        <div className='w-36'>
                            <Select
                                value={perPage}
                                aria-label={__('Rows per page')}
                                options={PER_PAGE_OPTIONS.map((value) => ({
                                    value,
                                    label: __('{{count}} / page', { count: value }),
                                }))}
                                onChange={(value) => {
                                    setPerPage(Number(value));
                                    setPage(1);
                                }}
                            />
                        </div>
                        <div className='flex items-center gap-1'>
                            <Button.Text
                                size='small'
                                disabled={page <= 1}
                                onClick={() => setPage(page - 1)}
                                aria-label={__('Previous page')}
                                className='h-10 sm:h-9'
                            >
                                <ChevronLeft className='size-4' />
                            </Button.Text>
                            <span className='min-w-14 text-center text-muted-foreground tabular-nums'>
                                {page} / {pages}
                            </span>
                            <Button.Text
                                size='small'
                                disabled={page >= pages}
                                onClick={() => setPage(page + 1)}
                                aria-label={__('Next page')}
                                className='h-10 sm:h-9'
                            >
                                <ChevronRight className='size-4' />
                            </Button.Text>
                        </div>
                    </div>
                </div>
            )}

            {view === 'structure' && (
                <DataGrid
                    columns={[
                        { name: __('Column') },
                        { name: __('Type') },
                        { name: __('Null') },
                        { name: __('Key') },
                        { name: __('Default') },
                        { name: __('Extra') },
                    ]}
                    rows={data.columns.map((column) => [
                        { v: column.name },
                        { v: column.type },
                        { v: column.nullable ? 'YES' : 'NO' },
                        { v: column.key },
                        { v: column.default },
                        { v: column.extra },
                    ])}
                    className='max-h-[60vh]'
                />
            )}

            {view === 'create' && (
                <pre className='max-h-[60vh] overflow-auto rounded-lg bg-terminal p-3 font-mono text-xs whitespace-pre-wrap text-terminal-foreground'>
                    {data.create}
                </pre>
            )}
        </div>
    );
}

/** What a statement did, in a line: the rows it returned, or how many it changed. */
function resultSummary(result: DatabaseQueryResult): string {
    const ms = result.duration;

    if (!result.columns?.length) {
        return __('Done. {{count}} rows changed ({{ms}} ms).', { count: result.affected ?? 0, ms });
    }

    const count = result.rows?.length ?? 0;

    return result.truncated
        ? __('Showing the first {{count}} rows ({{ms}} ms).', { count, ms })
        : __('{{count}} rows ({{ms}} ms).', { count, ms });
}

function QueryResult({ result }: { result: DatabaseQueryResult }) {
    if (result.error) {
        return (
            <Alert type='danger' className='mt-4'>
                <span className='font-mono text-xs break-all'>{result.error}</span>
            </Alert>
        );
    }

    return (
        <div data-motion='panel' className='mt-4'>
            <p className='mb-2 text-sm text-muted-foreground'>{resultSummary(result)}</p>
            {result.columns && result.columns.length > 0 && (
                <DataGrid
                    columns={result.columns.map((name) => ({ name }))}
                    rows={result.rows ?? []}
                    className='max-h-[60vh]'
                />
            )}
        </div>
    );
}

/** Ready-made queries, one per table, to start from. */
function TableShortcuts({
    tables,
    onPick,
}: {
    tables: readonly DatabaseTableSummary[];
    onPick: (sql: string) => void;
}) {
    if (tables.length === 0) {
        return null;
    }

    return (
        <div className='mt-2 flex gap-1.5 overflow-x-auto pb-1 [scrollbar-width:thin]'>
            {tables.slice(0, 30).map((table) => (
                <button
                    key={table.name}
                    type='button'
                    onClick={() => onPick(`SELECT * FROM ${quote(table.name)} LIMIT 50;`)}
                    className='shrink-0 rounded-md border border-border bg-background/40 px-2 py-1 font-mono text-xs text-muted-foreground hover:border-primary/60 hover:text-foreground'
                >
                    {table.name}
                </button>
            ))}
        </div>
    );
}

/** Runs the statement, and refreshes the tables when it may have changed them. */
function useQueryRun(uuid: string, database: string) {
    const queryClient = useQueryClient();
    const [result, setResult] = useState<DatabaseQueryResult | null>(null);
    const [runs, setRuns] = useState(0);
    const [running, setRunning] = useState(false);

    const run = async (sql: string) => {
        if (!sql.trim() || running) {
            return;
        }

        setRunning(true);

        try {
            const answer = await runDatabaseQuery(uuid, database, sql);

            setResult(answer);
            setRuns((count) => count + 1);
            if (!answer.error && !answer.columns?.length) {
                // A change may have added, dropped or filled tables.
                await queryClient.invalidateQueries({ queryKey: databaseTablesQueryKey(uuid, database) });
                await queryClient.invalidateQueries({ queryKey: databaseTableQueryKey(uuid, database) });
            }
        } catch (error) {
            setResult({ error: httpErrorToHuman(error) });
            setRuns((count) => count + 1);
        } finally {
            setRunning(false);
        }
    };

    return { result, runs, running, run };
}

function QueryRunner({
    uuid,
    database,
    tables,
    canWrite,
}: {
    uuid: string;
    database: string;
    tables: readonly DatabaseTableSummary[];
    canWrite: boolean;
}) {
    const first = tables[0]?.name;
    const [sql, setSql] = useState(first ? `SELECT * FROM ${quote(first)} LIMIT 50;` : 'SHOW TABLES;');
    const { result, runs, running, run } = useQueryRun(uuid, database);

    const onKey = (event: KeyboardEvent<HTMLTextAreaElement>) => {
        if (event.key === 'Enter' && (event.ctrlKey || event.metaKey)) {
            event.preventDefault();
            void run(sql);
        }
    };

    if (!canWrite) {
        return <Alert type='info'>{__('Running SQL needs the permission to update databases.')}</Alert>;
    }

    return (
        <div className='min-w-0'>
            <TextArea
                value={sql}
                rows={6}
                spellCheck={false}
                autoCapitalize='none'
                autoCorrect='off'
                aria-label={__('SQL query')}
                onChange={(event) => setSql(event.currentTarget.value)}
                onKeyDown={onKey}
                className='w-full resize-y font-mono text-sm leading-relaxed'
            />
            <TableShortcuts tables={tables} onPick={setSql} />
            <div className='mt-3 flex flex-wrap items-center gap-3'>
                <p className='mr-auto text-xs text-muted-foreground'>
                    {__(
                        'One statement at a time; Ctrl+Enter runs it. Statements that change data are recorded in the activity log.'
                    )}
                </p>
                <Button type='button' onClick={() => void run(sql)} isLoading={running} disabled={!sql.trim()}>
                    <Play className='mr-1.5 inline size-4' />
                    {__('Run')}
                </Button>
            </div>
            {result && <QueryResult key={runs} result={result} />}
        </div>
    );
}

function ImportDialog({
    uuid,
    database,
    name,
    open,
    onClose,
}: {
    uuid: string;
    database: string;
    name: string;
    open: boolean;
    onClose: () => void;
}) {
    const queryClient = useQueryClient();
    const [file, setFile] = useState<File | null>(null);
    const [wipe, setWipe] = useState(true);
    const [progress, setProgress] = useState<number | null>(null);
    const [result, setResult] = useState<DatabaseImportResult | null>(null);
    const [error, setError] = useState<string | null>(null);
    const busy = progress !== null;

    const close = () => {
        if (busy) {
            return;
        }

        setFile(null);
        setResult(null);
        setError(null);
        onClose();
    };

    const start = async () => {
        if (!file) {
            return;
        }

        setError(null);
        setResult(null);
        setProgress(0);

        try {
            const answer = await importDatabase(uuid, database, file, wipe, setProgress);

            setResult(answer);
            await queryClient.invalidateQueries({ queryKey: databaseTablesQueryKey(uuid, database) });
            await queryClient.invalidateQueries({ queryKey: databaseTableQueryKey(uuid, database) });

            if (!answer.error) {
                toast.success(__('Import finished'), {
                    description: __('{{count}} statements were run.', { count: answer.executed }),
                });
            }
        } catch (cause) {
            setError(httpErrorToHuman(cause));
        } finally {
            setProgress(null);
        }
    };

    return (
        <Dialog
            open={open}
            onClose={close}
            title={__('Import an SQL file')}
            preventExternalClose={busy}
            hideCloseIcon={busy}
        >
            <div className='space-y-4'>
                <label className='block'>
                    <span className='mb-1.5 block text-sm font-medium'>{__('SQL file')}</span>
                    <input
                        type='file'
                        accept='.sql,.gz,application/sql,application/gzip'
                        disabled={busy}
                        onChange={(event) => {
                            setFile(event.currentTarget.files?.[0] ?? null);
                            setResult(null);
                            setError(null);
                        }}
                        className='block w-full rounded-md border border-border bg-background/40 p-2 text-sm file:mr-3 file:rounded-md file:border-0 file:bg-primary/20 file:px-3 file:py-1.5 file:text-sm file:text-foreground'
                    />
                    <span className='mt-1 block text-xs text-muted-foreground'>
                        {file
                            ? `${file.name} · ${bytesToString(file.size)}`
                            : __('A dump made by mysqldump, phpMyAdmin or this page. .sql.gz works too.')}
                    </span>
                </label>
                <Switch
                    controlPosition='end'
                    label={__('Replace the database')}
                    description={__(
                        'Drops every table and view first, so the database ends up exactly as the file has it.'
                    )}
                    checked={wipe}
                    disabled={busy}
                    onChange={setWipe}
                />
                {wipe && (
                    <Alert type='danger'>
                        {__(
                            'Everything in {{name}} is deleted before the file is loaded. Download a copy first if you may need it.',
                            {
                                name,
                            }
                        )}
                    </Alert>
                )}
                {progress !== null && (
                    <div>
                        <div className='h-2 overflow-hidden rounded-full bg-muted'>
                            <div
                                className='h-full rounded-full bg-primary transition-[width]'
                                style={{ width: `${Math.round(progress * 100)}%` }}
                            />
                        </div>
                        <p className='mt-1.5 text-xs text-muted-foreground'>
                            {progress < 1
                                ? __('Uploading… {{percent}}%', { percent: Math.round(progress * 100) })
                                : __('Running the statements…')}
                        </p>
                    </div>
                )}
                {error && <Alert type='danger'>{error}</Alert>}
                {result?.error && (
                    <Alert type='danger'>
                        <p>
                            {__('Statement {{number}} failed after {{count}} ran:', {
                                number: result.error.statement,
                                count: result.executed,
                            })}
                        </p>
                        <p className='mt-1 font-mono text-xs break-all'>{result.error.message}</p>
                        <pre className='mt-2 max-h-32 overflow-auto rounded-sm bg-terminal p-2 font-mono text-xs whitespace-pre-wrap text-terminal-foreground'>
                            {result.error.sql}
                        </pre>
                    </Alert>
                )}
                {result && !result.error && (
                    <Alert type='success'>{__('{{count}} statements were run.', { count: result.executed })}</Alert>
                )}
            </div>
            <Dialog.Footer>
                <Button.Text type='button' disabled={busy} onClick={close}>
                    {result ? __('Close') : __('Cancel')}
                </Button.Text>
                <Button.Danger type='button' disabled={!file || busy} isLoading={busy} onClick={() => void start()}>
                    <FileUp className='mr-1.5 inline size-4' />
                    {wipe ? __('Replace and import') : __('Import')}
                </Button.Danger>
            </Dialog.Footer>
        </Dialog>
    );
}

const tableLabel = (entry: DatabaseTableSummary) =>
    entry.type === 'view' ? `${entry.name} (view)` : `${entry.name} · ${entry.rows.toLocaleString()}`;

/** The two tabs, reloading, downloading and importing. */
function ExplorerToolbar({
    name,
    tab,
    setTab,
    count,
    fetching,
    canWrite,
    onReload,
    onDownload,
    onImport,
}: {
    name: string;
    tab: 'tables' | 'query';
    setTab: (tab: 'tables' | 'query') => void;
    count: number | null;
    fetching: boolean;
    canWrite: boolean;
    onReload: () => void;
    onDownload: () => void;
    onImport: () => void;
}) {
    return (
        <div className='mb-4 flex flex-wrap items-center gap-2'>
            <div role='tablist' aria-label={name} className='mr-auto flex gap-1'>
                <button
                    type='button'
                    role='tab'
                    aria-selected={tab === 'tables'}
                    onClick={() => setTab('tables')}
                    className={tabClass(tab === 'tables')}
                >
                    <Table2 aria-hidden className='size-4' />
                    {__('Tables')}
                    {count !== null && (
                        <span className='rounded-sm bg-muted px-1.5 font-mono text-xs text-muted-foreground'>
                            {count}
                        </span>
                    )}
                </button>
                <button
                    type='button'
                    role='tab'
                    aria-selected={tab === 'query'}
                    onClick={() => setTab('query')}
                    className={tabClass(tab === 'query')}
                >
                    <Code2 aria-hidden className='size-4' />
                    {__('SQL query')}
                </button>
            </div>
            <Button.Text
                size='small'
                onClick={onReload}
                aria-label={__('Reload')}
                title={__('Reload')}
                className='h-10 sm:h-9'
            >
                <RefreshCw className={cn('size-4', fetching && 'animate-spin')} />
            </Button.Text>
            <Button.Text size='small' onClick={onDownload} className='h-10 sm:h-9'>
                <Download aria-hidden className='mr-1.5 inline size-4' />
                {__('Download .sql')}
            </Button.Text>
            {canWrite && (
                <Button size='small' onClick={onImport} className='h-10 sm:h-9'>
                    <FileUp className='mr-1.5 inline size-4' />
                    {__('Import .sql')}
                </Button>
            )}
        </div>
    );
}

/** The tables tab: a list of tables beside the picked one's rows, or a way in when there are none. */
function TablesTab({
    uuid,
    database,
    list,
    canWrite,
    onImport,
}: {
    uuid: string;
    database: string;
    list: readonly DatabaseTableSummary[];
    canWrite: boolean;
    onImport: () => void;
}) {
    const [selected, setSelected] = useState<string | null>(null);
    const table = selected && list.some((entry) => entry.name === selected) ? selected : (list[0]?.name ?? null);
    const totalSize = list.reduce((sum, entry) => sum + entry.size, 0);

    if (list.length === 0) {
        return (
            <div className='rounded-xl border border-dashed border-border px-4 py-12 text-center'>
                <p className='text-sm text-muted-foreground'>{__('This database has no tables yet.')}</p>
                {canWrite && (
                    <Button size='small' className='mt-4' onClick={onImport}>
                        <FileUp className='mr-1.5 inline size-4' />
                        {__('Import .sql')}
                    </Button>
                )}
            </div>
        );
    }

    return (
        <div className='grid grid-cols-1 gap-4 lg:grid-cols-[15rem_minmax(0,1fr)]'>
            <aside className='min-w-0 rounded-xl border border-border bg-card/60 p-2'>
                {/* Phones pick the table from a list that stays out of the way. */}
                <div className='lg:hidden'>
                    <Select
                        value={table ?? ''}
                        aria-label={__('Table')}
                        options={list.map((entry) => ({ value: entry.name, label: tableLabel(entry) }))}
                        onChange={(value) => setSelected(String(value))}
                    />
                </div>
                <div className='hidden lg:block'>
                    <TableList tables={list} selected={table} onSelect={setSelected} />
                    <p className='mt-2 border-t border-border px-2 pt-2 text-xs text-muted-foreground'>
                        {__('{{count}} tables · {{size}}', { count: list.length, size: bytesToString(totalSize) })}
                    </p>
                </div>
            </aside>
            <section className='min-w-0 rounded-xl border border-border bg-card/60 p-3'>
                {table && <TableViewer key={table} uuid={uuid} database={database} table={table} />}
            </section>
        </div>
    );
}

/**
 * The contents of one of the server's databases (pterodactyl-style-zh): its tables with their rows
 * and structure, a place to run SQL, downloading it as a dump, and loading a dump into it.
 */
export default function DatabaseExplorer({ databaseId, name }: { databaseId: string; name: string }) {
    const server = useCurrentServer();
    const uuid = server?.attributes.uuid ?? '';
    const [canUpdate, canWriteTool] = usePermissions(['database.update', 'tools.database-write']);
    const canWrite = canUpdate && canWriteTool;
    const tables = useDatabaseTables(uuid, databaseId);
    const [tab, setTab] = useState<'tables' | 'query'>('tables');
    const [importing, setImporting] = useState(false);
    const list = useMemo(() => tables.data ?? [], [tables.data]);

    return (
        <div data-ui='database-explorer' className='glass-panel min-w-0'>
            <ExplorerToolbar
                name={name}
                tab={tab}
                setTab={setTab}
                count={tables.data ? list.length : null}
                fetching={tables.isFetching}
                canWrite={canWrite}
                onReload={() => void tables.refetch()}
                onDownload={() => void downloadDump(uuid, databaseId, name)}
                onImport={() => setImporting(true)}
            />

            {tables.error && <Alert type='danger'>{httpErrorToHuman(tables.error)}</Alert>}
            {tables.isLoading && <Spinner centered size='large' />}

            {tables.data && tab === 'tables' && (
                <div key='tables' data-motion='panel'>
                    <TablesTab
                        uuid={uuid}
                        database={databaseId}
                        list={list}
                        canWrite={canWrite}
                        onImport={() => setImporting(true)}
                    />
                </div>
            )}

            {tables.data && tab === 'query' && (
                <section key='query' data-motion='panel' className='rounded-xl border border-border bg-card/60 p-3'>
                    <QueryRunner uuid={uuid} database={databaseId} tables={list} canWrite={canWrite} />
                </section>
            )}

            <ImportDialog
                uuid={uuid}
                database={databaseId}
                name={name}
                open={importing}
                onClose={() => setImporting(false)}
            />
        </div>
    );
}

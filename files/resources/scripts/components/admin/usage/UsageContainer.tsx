import { useCallback, useEffect, useMemo, useState } from 'react';
import { Link, useLocation, useNavigate, useSearch } from '@tanstack/react-router';
import { Download, ExternalLink, Server, Network as NodeIcon } from 'lucide-react';
import { httpErrorToHuman } from '@/api/http';
import {
    downloadUsageCsv,
    httpStatus,
    useAdminUsageOverview,
    useAdminUsageRanking,
    type UsageOverview,
    type UsageRangeInput,
    type UsageRankingType,
    type UsageSortKey,
    type UsageSubject,
    type UsageSubjectFilter,
} from '@/api/admin/usage/queries';
import AdminContentBlock from '@/components/admin/AdminContentBlock';
import UsageDataDialog from '@/components/admin/usage/UsageDataDialog';
import UsageRangePicker from '@/components/admin/usage/UsageRangePicker';
import type { UsageChartSubject } from '@/components/admin/usage/export/usageChartSpec';
import UsageRankingTable, { type UsageSubjectSelect } from '@/components/admin/usage/UsageRankingTable';
import UsageSubjectPicker from '@/components/admin/usage/UsageSubjectPicker';
import {
    hasRejectedSubject,
    parseUsageSearch,
    toUsageSearch,
    usageFilterOf,
    usageRangeOf,
} from '@/components/admin/usage/usageSearch';
import Badge from '@/components/elements/Badge';
import {
    USAGE_TILE_GRID,
    UsageChartGrid,
    UsageRangeNote,
    UsageSummary,
    formatHours,
    hasTemperature,
} from '@/components/admin/usage/UsageCharts';
import Button from '@/components/elements/Button';
import Card from '@/components/elements/Card';
import Icon from '@/components/elements/Icon';
import Stat from '@/components/elements/Stat';
import Spinner from '@/components/elements/Spinner';
import { ServerError } from '@/components/elements/ScreenBlock';
import { notifyHttpError, notifyServerError } from '@/plugins/notifications';
import { __ } from '@/i18n';

const RANKING_LIMIT = 100;

const isTemperatureSort = (key: UsageSortKey): boolean => key === 'temperature_avg' || key === 'temperature_max';

/** One toast however many times the fallback runs. */
const FALLBACK_TOAST = 'usage-subject-fallback';

/** The node or server a filtered view shows: its name, a deleted badge, and a link to its page. */
function SubjectHeading({ kind, subject }: { kind: 'node' | 'server'; subject: UsageSubject }) {
    const Icon = kind === 'node' ? NodeIcon : Server;

    return (
        <div className='mb-4 flex min-w-0 flex-wrap items-center gap-2'>
            <Icon aria-hidden className='size-5 shrink-0 text-muted-foreground' />
            <h2 className='min-w-0 truncate text-lg font-semibold text-foreground' title={subject.name}>
                {subject.name}
            </h2>
            {subject.uuid && (
                <code className='hidden text-xs text-muted-foreground sm:inline'>{subject.uuid.slice(0, 8)}</code>
            )}
            {subject.deleted ? (
                <Badge size='sm' variant='soft'>
                    {__('Deleted')}
                </Badge>
            ) : (
                <Link
                    to={kind === 'server' ? '/panel/servers/$id/usage' : '/panel/nodes/$id/usage'}
                    params={{ id: subject.id }}
                    title={kind === 'server' ? __('Open the server') : __('Open the node')}
                    aria-label={kind === 'server' ? __('Open the server') : __('Open the node')}
                    className='text-muted-foreground hover:text-accent'
                >
                    <ExternalLink aria-hidden className='size-4' />
                </Link>
            )}
        </div>
    );
}

/** Whether an overview is of the node or server (or everything) a filter asks for. */
const isOverviewOf = (data: UsageOverview, filter: UsageSubjectFilter): boolean =>
    data.node?.id === filter.node && data.server?.id === filter.server;

const onlineLabel = (data: UsageOverview): string => {
    if (data.server) {
        return __('Running time');
    }

    return data.node ? __('Reachable time') : __('Node reachable time');
};

/** The counts, totals and charts of everything, one node, or one server. */
function OverviewSummary({ data }: { data: UsageOverview }) {
    const { counts, totals, series, range } = data;
    // Containers have no temperature: only everything or a node, once a host agent reported one.
    const temperature = !data.server && hasTemperature(totals, series);
    const chartSubject = useMemo<UsageChartSubject>(() => {
        const subject = data.server ?? data.node;

        return subject
            ? { kind: data.server ? 'server' : 'node', id: subject.id, name: subject.name, deleted: subject.deleted }
            : { kind: 'all' };
    }, [data.server, data.node]);

    return (
        <>
            {data.node && <SubjectHeading kind='node' subject={data.node} />}
            {data.server && <SubjectHeading kind='server' subject={data.server} />}
            {!data.server && (
                <div data-motion='stagger' className={USAGE_TILE_GRID}>
                    <Stat icon={Server} label={__('Servers with usage')} value={counts.servers.toLocaleString()} />
                    {!data.node && (
                        <Stat icon={NodeIcon} label={__('Nodes reporting')} value={counts.nodes.toLocaleString()} />
                    )}
                    <Stat icon={Server} label={__('Server running time')} value={formatHours(counts.server_hours)} />
                </div>
            )}
            <UsageSummary totals={totals} onlineLabel={onlineLabel(data)} temperature={temperature} />
            <UsageChartGrid
                series={series}
                range={range}
                temperature={temperature}
                totals={totals}
                subject={chartSubject}
            />
            <UsageRangeNote range={range} />
        </>
    );
}

export default function UsageContainer() {
    const navigate = useNavigate();
    const { searchStr } = useLocation();
    const search = parseUsageSearch(useSearch({ strict: false }));
    const range = usageRangeOf(search);
    const filter = usageFilterOf(search);
    const [type, setType] = useState<UsageRankingType>('servers');
    const [sort, setSort] = useState<{ key: UsageSortKey; desc: boolean }>({ key: 'cpu_avg', desc: true });
    const [exporting, setExporting] = useState(false);

    const show = useCallback(
        (nextRange: UsageRangeInput, nextFilter: UsageSubjectFilter) =>
            void navigate({
                to: '.',
                search: toUsageSearch(nextRange, nextFilter),
                replace: true,
                viewTransition: false,
            }),
        [navigate]
    );
    const setRange = (next: UsageRangeInput) => show(next, filter);
    const setFilter = (next: UsageSubjectFilter) => show(range, next);
    const { range: preset, from, to } = range;
    const selectSubject = useCallback<UsageSubjectSelect>(
        (subject) => {
            show({ range: preset, from, to }, subject);

            // The summary the click changed is at the top of the page.
            const reduce = window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;

            window.scrollTo({ top: 0, behavior: reduce ? 'auto' : 'smooth' });
        },
        [show, preset, from, to]
    );

    // A node or server that is no id at all, or that has never reported, falls back to everything.
    const fallBack = useCallback(() => {
        notifyServerError(__('That node or server could not be found. Showing all usage instead.'), {
            id: FALLBACK_TOAST,
        });
        show({ range: preset, from, to }, {});
    }, [show, preset, from, to]);

    useEffect(() => {
        const raw = Object.fromEntries(new URLSearchParams(searchStr));

        if (hasRejectedSubject(raw, parseUsageSearch(raw))) {
            fallBack();
        }
    }, [searchStr, fallBack]);

    // Ranking a node's usage lists its servers; one server's usage has no ranking.
    const rankingType: UsageRankingType = filter.node ? 'servers' : type;
    // Only nodes have a temperature; a server ranking falls back to CPU rather than an order the panel refuses.
    const sortKey: UsageSortKey = rankingType === 'servers' && isTemperatureSort(sort.key) ? 'cpu_avg' : sort.key;
    const overview = useAdminUsageOverview({ ...range, ...filter });
    const rankingInput = {
        ...range,
        ...filter,
        type: rankingType,
        sort: sortKey,
        desc: sort.desc,
        limit: RANKING_LIMIT,
    };
    const ranking = useAdminUsageRanking(rankingInput, !filter.server);
    const missing = Boolean(filter.node || filter.server) && httpStatus(overview.error) === 404;

    useEffect(() => {
        if (missing) {
            fallBack();
        }
    }, [missing, fallBack]);

    // Data kept from another subject waits for this one's, rather than being shown under its name.
    const stale = !overview.data || (!isOverviewOf(overview.data, filter) && !missing);
    const current = overview.data?.node ?? overview.data?.server;

    const exportCsv = async () => {
        setExporting(true);

        try {
            await downloadUsageCsv(rankingInput);
        } catch (error) {
            notifyHttpError(error, __('Unable to export usage statistics'));
        } finally {
            setExporting(false);
        }
    };

    const content = () => {
        if (overview.error && !overview.data) {
            return <ServerError message={httpErrorToHuman(overview.error)} onRetry={() => overview.refetch()} />;
        }

        if (!overview.data || stale) {
            return <Spinner size='large' centered />;
        }

        return <OverviewSummary data={overview.data} />;
    };

    const exportButton = (
        <Button size='xsmall' isSecondary isLoading={exporting} onClick={exportCsv}>
            <Icon icon={Download} className='mr-1 h-3.5 w-3.5' />
            {__('Export CSV')}
        </Button>
    );

    const rankingBody = () => {
        if (ranking.error && !ranking.data) {
            return <ServerError message={httpErrorToHuman(ranking.error)} onRetry={() => ranking.refetch()} />;
        }

        if (!ranking.data) {
            return <Spinner size='large' centered />;
        }

        return (
            <div>
                <UsageRankingTable
                    type={ranking.data.type}
                    rows={ranking.data.data}
                    sort={sortKey}
                    desc={sort.desc}
                    onSortChange={(key, desc) => setSort({ key, desc })}
                    onSelect={selectSubject}
                    isFetching={ranking.isFetching}
                />
                {ranking.data.data.length >= RANKING_LIMIT && (
                    <p className='mt-3 text-xs text-muted-foreground'>
                        {__('Showing the top {{count}}. Export CSV for the full list.', {
                            count: RANKING_LIMIT,
                        })}
                    </p>
                )}
            </div>
        );
    };

    return (
        <AdminContentBlock
            title={__('Admin · Usage Statistics')}
            heading={__('Usage Statistics')}
            description={__('Resource usage of every server and node, sampled once a minute.')}
        >
            <div className='mb-4 flex flex-wrap items-center gap-x-4 gap-y-2'>
                <UsageRangePicker value={range} onChange={setRange} />
                <UsageSubjectPicker value={filter} current={current} onChange={setFilter} />
                <div className='ml-auto flex flex-wrap items-center gap-2'>
                    {filter.server && exportButton}
                    <UsageDataDialog filter={filter} current={current} />
                </div>
            </div>
            {content()}
            {!filter.server && (
                <Card
                    className='mt-6'
                    title={filter.node ? __('Servers on this node') : __('Ranking')}
                    actions={
                        <div className='flex flex-wrap items-center gap-2'>
                            {!filter.node && (
                                <div role='group' aria-label={__('Rank by')} className='flex gap-1'>
                                    {(['servers', 'nodes'] as const).map((value) => (
                                        <Button
                                            key={value}
                                            size='xsmall'
                                            color={type === value ? 'primary' : 'grey'}
                                            isSecondary={type !== value}
                                            aria-pressed={type === value}
                                            onClick={() => setType(value)}
                                        >
                                            {value === 'servers' ? __('Servers') : __('Nodes')}
                                        </Button>
                                    ))}
                                </div>
                            )}
                            {exportButton}
                        </div>
                    }
                >
                    {rankingBody()}
                </Card>
            )}
        </AdminContentBlock>
    );
}
